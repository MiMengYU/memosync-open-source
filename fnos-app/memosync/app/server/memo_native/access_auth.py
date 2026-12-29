"""Access-password authentication and CSRF protection for the LAN service.

The fnOS app listens on a LAN port, so every API other than the small auth
endpoints must require a browser session obtained by entering an app-specific
password.  Passwords are stored as PBKDF2-HMAC-SHA256 hashes; sessions are
random server-side tokens carried in an HttpOnly, SameSite=Strict cookie.
State-changing requests additionally require a custom header and a matching
Origin (when the browser sends one).
"""
from __future__ import annotations

import asyncio
import base64
import hashlib
import hmac
import json
import os
import secrets
import time
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

from aiohttp import web

COOKIE_NAME = "memosync_session"
SESSION_TTL = 7 * 24 * 3600
PBKDF2_ITERATIONS = 310_000
MIN_PASSWORD_LEN = 8
MAX_PASSWORD_LEN = 128
MAX_FAILURES = 10
FAILURE_WINDOW = 60.0
CSRF_HEADER = "X-Memosync-CSRF"
PUBLIC_API_PATHS = frozenset({
    "/api/auth/status",
    "/api/auth/setup",
    "/api/auth/login",
    "/api/auth/logout",
})
UNSAFE_METHODS = frozenset({"POST", "PUT", "PATCH", "DELETE"})


class AccessAuthError(ValueError):
    """Invalid password, uninitialized auth, or rate limit."""


def _json(payload: dict[str, Any], status: int = 200) -> web.Response:
    return web.json_response(
        payload,
        status=status,
        headers={"Cache-Control": "no-store"},
        dumps=lambda obj: json.dumps(obj, ensure_ascii=False),
    )


def _b64(data: bytes) -> str:
    return base64.b64encode(data).decode("ascii")


def _unb64(text: str) -> bytes:
    return base64.b64decode(text.encode("ascii"))


class AccessAuth:
    def __init__(self, data_dir: Path) -> None:
        self.path = data_dir / "access_auth.json"
        self.sessions_path = data_dir / "access_sessions.json"
        self._lock = asyncio.Lock()
        self._sessions: dict[str, float] = {}
        self._failures: dict[str, list[float]] = {}
        self._record: dict[str, Any] | None = self._read_record()
        self._sessions = self._read_sessions()
        env_password = os.environ.get("MEMOSYNC_ACCESS_PASSWORD", "")
        if self._record is None and len(env_password) >= MIN_PASSWORD_LEN:
            self._record = self._make_record(env_password)
            self._write_record(self._record)

    # -- persistence -----------------------------------------------------
    def _read_record(self) -> dict[str, Any] | None:
        try:
            raw = json.loads(self.path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return None
        if not isinstance(raw, dict) or raw.get("algorithm") != "pbkdf2_sha256":
            return None
        if not (isinstance(raw.get("salt"), str) and isinstance(raw.get("digest"), str)):
            return None
        try:
            _unb64(raw["salt"])
            _unb64(raw["digest"])
        except Exception:
            return None
        return raw

    @staticmethod
    def _derive(password: str, salt: bytes, iterations: int) -> bytes:
        return hashlib.pbkdf2_hmac(
            "sha256", password.encode("utf-8"), salt, iterations
        )

    def _make_record(self, password: str) -> dict[str, Any]:
        salt = secrets.token_bytes(16)
        iterations = PBKDF2_ITERATIONS
        digest = self._derive(password, salt, iterations)
        return {
            "version": 1,
            "algorithm": "pbkdf2_sha256",
            "iterations": iterations,
            "salt": _b64(salt),
            "digest": _b64(digest),
            "updated_at": int(time.time()),
        }

    def _write_record(self, record: dict[str, Any]) -> None:
        self.path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
        tmp = self.path.with_name(f".{self.path.name}.{secrets.token_hex(4)}.tmp")
        tmp.write_text(json.dumps(record, ensure_ascii=False, indent=2), encoding="utf-8")
        try:
            os.chmod(tmp, 0o600)
        except OSError:
            pass
        os.replace(tmp, self.path)
        try:
            os.chmod(self.path, 0o600)
        except OSError:
            pass

    # -- password flow ---------------------------------------------------
    @property
    def initialized(self) -> bool:
        return self._record is not None

    @staticmethod
    def _validate_password(password: str) -> None:
        if not isinstance(password, str) or len(password) < MIN_PASSWORD_LEN:
            raise AccessAuthError(f"访问密码至少需要 {MIN_PASSWORD_LEN} 位")
        if len(password) > MAX_PASSWORD_LEN:
            raise AccessAuthError(f"访问密码不能超过 {MAX_PASSWORD_LEN} 位")

    async def async_setup(self, password: str) -> None:
        async with self._lock:
            if self._record is not None:
                raise AccessAuthError("访问密码已经设置，请直接登录")
            self._validate_password(password)
            self._record = self._make_record(password)
            self._write_record(self._record)

    def _prune_failures(self, ip: str, now: float) -> list[float]:
        failures = [t for t in self._failures.get(ip, []) if now - t < FAILURE_WINDOW]
        if failures:
            self._failures[ip] = failures
        else:
            self._failures.pop(ip, None)
        return failures

    def verify(self, password: str, ip: str) -> None:
        now = time.monotonic()
        if len(self._prune_failures(ip, now)) >= MAX_FAILURES:
            raise AccessAuthError("密码尝试次数过多，请稍后再试")
        record = self._record
        if record is None:
            raise AccessAuthError("访问密码尚未设置")
        if not isinstance(password, str) or len(password) > MAX_PASSWORD_LEN:
            self._record_failure(ip, now)
            raise AccessAuthError("访问密码错误")
        try:
            salt = _unb64(str(record["salt"]))
            expected = _unb64(str(record["digest"]))
            iterations = int(record.get("iterations") or PBKDF2_ITERATIONS)
        except Exception as exc:
            raise AccessAuthError("访问密码配置损坏，请重置登录凭据") from exc
        actual = self._derive(password, salt, iterations)
        if not hmac.compare_digest(actual, expected):
            self._record_failure(ip, now)
            raise AccessAuthError("访问密码错误")
        self._failures.pop(ip, None)

    def _record_failure(self, ip: str, now: float) -> None:
        failures = self._prune_failures(ip, now)
        failures.append(now)
        self._failures[ip] = failures

    # -- sessions --------------------------------------------------------
    @staticmethod
    def _session_key(token: str) -> str:
        return hashlib.sha256(token.encode("utf-8")).hexdigest()

    def _read_sessions(self) -> dict[str, float]:
        try:
            raw = json.loads(self.sessions_path.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return {}
        if not isinstance(raw, dict):
            return {}
        now = time.time()
        sessions: dict[str, float] = {}
        for key, value in raw.items():
            try:
                expiry = float(value)
            except (TypeError, ValueError):
                continue
            if isinstance(key, str) and expiry > now:
                sessions[key] = expiry
        return sessions

    def _save_sessions(self) -> None:
        tmp = self.sessions_path.with_name(f".{self.sessions_path.name}.{secrets.token_hex(4)}.tmp")
        try:
            self.sessions_path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
            tmp.write_text(json.dumps(self._sessions, ensure_ascii=False), encoding="utf-8")
            try:
                os.chmod(tmp, 0o600)
            except OSError:
                pass
            os.replace(tmp, self.sessions_path)
            try:
                os.chmod(self.sessions_path, 0o600)
            except OSError:
                pass
        except OSError:
            try:
                tmp.unlink(missing_ok=True)
            except OSError:
                pass

    def _prune_sessions(self, now: float | None = None) -> None:
        now = time.time() if now is None else now
        before = len(self._sessions)
        for token, expires in list(self._sessions.items()):
            if expires <= now:
                self._sessions.pop(token, None)
        if len(self._sessions) != before:
            self._save_sessions()

    def create_session(self) -> str:
        now = time.time()
        self._prune_sessions(now)
        token = secrets.token_urlsafe(32)
        self._sessions[self._session_key(token)] = now + SESSION_TTL
        self._save_sessions()
        return token

    def is_authenticated(self, request: web.Request) -> bool:
        token = request.cookies.get(COOKIE_NAME, "")
        if not token:
            return False
        now = time.time()
        key = self._session_key(token)
        expires = self._sessions.get(key)
        if expires is None:
            return False
        if expires <= now:
            self._sessions.pop(key, None)
            self._save_sessions()
            return False
        return True

    def set_cookie(self, response: web.Response, request: web.Request) -> None:
        response.set_cookie(
            COOKIE_NAME,
            self.create_session(),
            max_age=SESSION_TTL,
            path="/",
            httponly=True,
            samesite="Strict",
            secure=request.secure,
        )

    def clear_cookie(self, response: web.Response, request: web.Request) -> None:
        token = request.cookies.get(COOKIE_NAME, "")
        if token:
            self._sessions.pop(self._session_key(token), None)
            self._save_sessions()
        response.del_cookie(COOKIE_NAME, path="/", samesite="Strict")
        response.set_cookie(
            COOKIE_NAME,
            "",
            max_age=0,
            path="/",
            httponly=True,
            samesite="Strict",
            secure=request.secure,
        )

    def revoke(self, request: web.Request) -> None:
        token = request.cookies.get(COOKIE_NAME, "")
        if token:
            if self._sessions.pop(self._session_key(token), None) is not None:
                self._save_sessions()

    async def async_change_password(self, current: str, new: str, ip: str) -> None:
        async with self._lock:
            self.verify(current, ip)
            self._validate_password(new)
            self._record = self._make_record(new)
            self._write_record(self._record)
            self._sessions.clear()
            self._save_sessions()


def _client_ip(request: web.Request) -> str:
    return str(request.remote or "unknown")


def _access_error(message: str, *, code: str, status: int) -> web.Response:
    return _json(
        {"ok": False, "error": message, "code": code, "access_auth_required": True},
        status=status,
    )


@web.middleware
async def access_auth_middleware(
    request: web.Request, handler: Any
) -> web.StreamResponse:
    """Require an access session for every non-auth API and guard mutations."""
    if not request.path.startswith("/api/") or request.path in PUBLIC_API_PATHS:
        return await handler(request)
    auth: AccessAuth = request.app["state"].access
    if not auth.is_authenticated(request):
        return _access_error(
            "需要输入访问密码", code="access_auth_required", status=401
        )
    if request.method in UNSAFE_METHODS:
        if request.headers.get(CSRF_HEADER) != "1":
            return _json(
                {"ok": False, "error": "缺少请求校验头", "code": "access_csrf_required"},
                status=403,
            )
        origin = request.headers.get("Origin")
        if origin:
            if urlsplit(origin).netloc != request.host:
                return _json(
                    {"ok": False, "error": "来源校验失败", "code": "access_origin_denied"},
                    status=403,
                )
    return await handler(request)


async def api_auth_status(request: web.Request) -> web.StreamResponse:
    auth: AccessAuth = request.app["state"].access
    return _json({
        "ok": True,
        "initialized": auth.initialized,
        "authenticated": auth.is_authenticated(request),
    })


async def api_auth_setup(request: web.Request) -> web.StreamResponse:
    auth: AccessAuth = request.app["state"].access
    if auth.initialized:
        return _json(
            {"ok": False, "error": "访问密码已经设置，请直接登录", "code": "access_already_initialized"},
            status=409,
        )
    data = await _request_json(request)
    password = str(data.get("password") or "")
    try:
        await auth.async_setup(password)
    except AccessAuthError as exc:
        return _json({"ok": False, "error": str(exc), "code": "access_setup_invalid"}, status=400)
    response = _json({"ok": True, "initialized": True, "authenticated": True})
    auth.set_cookie(response, request)
    return response


async def api_auth_login(request: web.Request) -> web.StreamResponse:
    auth: AccessAuth = request.app["state"].access
    if not auth.initialized:
        return _json(
            {"ok": False, "error": "访问密码尚未设置", "code": "access_setup_required"},
            status=409,
        )
    data = await _request_json(request)
    password = str(data.get("password") or "")
    try:
        auth.verify(password, _client_ip(request))
    except AccessAuthError as exc:
        status = 429 if "尝试次数过多" in str(exc) else 401
        return _json({"ok": False, "error": str(exc), "code": "access_auth_failed"}, status=status)
    response = _json({"ok": True, "authenticated": True})
    auth.set_cookie(response, request)
    return response


async def api_auth_logout(request: web.Request) -> web.StreamResponse:
    auth: AccessAuth = request.app["state"].access
    auth.revoke(request)
    response = _json({"ok": True})
    auth.clear_cookie(response, request)
    return response


async def api_auth_password(request: web.Request) -> web.StreamResponse:
    """Change the access password; requires a valid session and CSRF header."""
    auth: AccessAuth = request.app["state"].access
    data = await _request_json(request)
    current = str(data.get("current_password") or "")
    new = str(data.get("new_password") or "")
    try:
        await auth.async_change_password(current, new, _client_ip(request))
    except AccessAuthError as exc:
        message = str(exc)
        status = 401 if message == "访问密码错误" else 400
        return _json({"ok": False, "error": message, "code": "access_password_change_failed"}, status=status)
    response = _json({"ok": True, "authenticated": True})
    auth.set_cookie(response, request)
    return response


async def _request_json(request: web.Request) -> dict[str, Any]:
    try:
        data = await request.json()
    except Exception:
        return {}
    return data if isinstance(data, dict) else {}
