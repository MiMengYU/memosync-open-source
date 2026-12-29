"""MemoSync - native fnOS web service for Huawei Home Storage.

The app uses the Huawei cloud only for account authorization and for obtaining
the per-session LAN credentials (startService).  File operations then go
directly to the storage device on the local network through the device's
session-specific HTTPS ports.

Besides browsing and downloading files, the service supports:
  * browser file upload to the device;
  * one-way scheduled sync jobs (fnOS -> device, and device -> fnOS);
  * manual one-shot runs of those jobs.

The cloud client and LAN device layer are independent implementations in
``cloud_client.py`` and ``local_device.py``.  Account-login helpers in
``api/auth`` remain derived from xiasi0/ha-huawei-smarthome (GPL-3.0).
"""
from __future__ import annotations

import argparse
import asyncio
import base64
import functools
import io
import json
import logging
import mimetypes
import os
import re
import secrets
import struct
import time
import uuid
import zlib
from collections.abc import AsyncIterator
from pathlib import Path
from typing import Any
from urllib.parse import quote, urlparse

import aiohttp
from aiohttp import web

from . import transfer
from .cloud_client import (
    HuaweiCloudAuthError,
    HuaweiCloudClient,
    HuaweiCloudError,
    decode_uid,
)
from .access_auth import (
    AccessAuth,
    access_auth_middleware,
    api_auth_login,
    api_auth_logout,
    api_auth_password,
    api_auth_setup,
    api_auth_status,
)
from .local_device import (
    LocalDeviceAuthError as HuaweiDeviceAuthError,
    LocalDeviceClient as HuaweiDeviceClient,
    LocalDeviceError as HuaweiDeviceError,
    derive_dev_mac,
)
from .const import (
    ALBUM_TYPE_FACE,
    ALBUM_TYPE_PLACE,
    ALBUM_TYPE_SCENE,
    ALBUM_TYPE_SYS_ALL,
    ALBUM_TYPE_SYS_VIDEO,
    ALBUM_TYPE_TRASH,
    ALBUM_TYPE_USER,
    CLOUD_PROD_ID,
    DEFAULT_PRODUCT,
    OAUTH_VERIFY_URL,
)

_LOGGER = logging.getLogger("memo_native.server")
_VERSION = "0.6.6"
_APP_NAME = "memosync"
_MAX_LIMIT = 200
_UPLOAD_CHUNK = 8 * 1024 * 1024
_VOLUME_RE = re.compile(r"^/vol[0-9]+(?:/|$)")
_DEFAULT_PRODUCT = DEFAULT_PRODUCT
# Development-only escape hatch for previewing the UI on a Windows desktop.
# The packaged fnOS application does not set this variable.
_ALLOW_ANY_LOCAL = os.environ.get("MEMOSYNC_ALLOW_ANY_LOCAL") == "1"

# Album grouping used by the management UI.  The device uses albumType 6 for
# user/shared albums and does not include those in the albumType=0 listing.
_ALBUM_GROUPS: tuple[tuple[str, str, tuple[int, ...]], ...] = (
    ("photos", "照片与视频", (ALBUM_TYPE_SYS_ALL, ALBUM_TYPE_SYS_VIDEO)),
    ("system", "系统相册", (3, 4, 5)),
    ("face", "人物", (ALBUM_TYPE_FACE,)),
    ("place", "地点", (ALBUM_TYPE_PLACE,)),
    ("scene", "场景", (ALBUM_TYPE_SCENE,)),
    ("shared", "共享相册", (ALBUM_TYPE_USER,)),
    ("trash", "最近删除", (ALBUM_TYPE_TRASH,)),
)


# ---------------------------------------------------------------------------
# Small helpers
# ---------------------------------------------------------------------------
def _write_private_json(path: Path, payload: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True, mode=0o700)
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")
    try:
        os.chmod(tmp, 0o600)
    except OSError:
        pass
    os.replace(tmp, path)


def _read_json(path: Path) -> Any:
    if not path.is_file():
        return {}
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except Exception:  # noqa: BLE001
        return {}


def _mask(value: Any, keep: int = 4) -> str:
    value = str(value or "")
    if len(value) <= keep * 2:
        return "***"
    return f"{value[:keep]}***{value[-keep:]}"


def _id_token_claims(id_token: Any) -> dict[str, Any]:
    """Return the unverified payload claims from the Huawei ID token.

    The token is only read from the local authenticated session store for
    display data (nickname / avatar).  Signature validation is not needed for
    this non-security purpose, and no token value is ever sent to the browser.
    """
    try:
        payload = str(id_token or "").split(".")[1]
        payload += "=" * (-len(payload) % 4)
        claims = json.loads(base64.urlsafe_b64decode(payload))
        return claims if isinstance(claims, dict) else {}
    except Exception:  # noqa: BLE001
        return {}


def _json(payload: dict[str, Any], status: int = 200) -> web.Response:
    return web.json_response(
        payload,
        status=status,
        dumps=lambda obj: json.dumps(obj, ensure_ascii=False),
    )


def _err(message: str, *, code: str = "", auth_required: bool = False) -> web.Response:
    body: dict[str, Any] = {"ok": False, "error": message}
    if code:
        body["code"] = code
    if auth_required:
        body["auth_required"] = True
    return _json(body)


async def _body(request: web.Request) -> dict[str, Any]:
    try:
        data = await request.json()
    except Exception:  # noqa: BLE001
        return {}
    return data if isinstance(data, dict) else {}


class LoginRequired(Exception):
    pass


class DeviceSelectionRequired(Exception):
    pass


# ---------------------------------------------------------------------------
# Path helpers
# ---------------------------------------------------------------------------
def _safe_remote_path(value: Any, *, want_dir: bool) -> str:
    """Normalize a Huawei file-space path (root ``/file/``).

    The device has two namespaces, selected by category in the API requests.
    Both use the ``/file/`` path prefix.  Paths are validated so that a
    request can never escape the file-space namespace.
    """
    if not isinstance(value, str):
        raise ValueError("华为存储路径无效")
    raw = value.strip() or "/file/"
    if not raw.startswith("/file"):
        raise ValueError("华为存储路径必须以 /file/ 开头")
    if not want_dir and raw.endswith("/"):
        raise ValueError("文件路径不能以 / 结尾")
    raw = raw.rstrip("/")
    parts = [p for p in raw.split("/") if p]
    if not parts or parts[0] != "file":
        raise ValueError("华为存储路径必须以 /file/ 开头")
    for seg in parts[1:]:
        if seg in (".", ".."):
            raise ValueError("路径中不能包含 . 或 ..")
    base = "/file/"
    if len(parts) == 1:
        if not want_dir:
            raise ValueError("文件路径不能指向文件空间根目录")
        return base
    normalized = base + "/".join(parts[1:])
    return normalized + "/" if want_dir else normalized


def _safe_remote_file(dir_path: str, name: str) -> str:
    if not name or name in (".", "..") or "/" in name or "\\" in name or "\x00" in name:
        raise ValueError(f"非法文件名: {name!r}")
    parent = _safe_remote_path(dir_path, want_dir=True)
    return parent + name


def _safe_remote_any(value: Any) -> str:
    if not isinstance(value, str):
        raise ValueError("华为存储路径无效")
    return _safe_remote_path(value, want_dir=value.strip().endswith("/"))


def _safe_entry_name(name: Any) -> str:
    if not isinstance(name, str) or not name or name in (".", "..") or "/" in name or "\\" in name:
        raise ValueError(f"非法目录项名称: {name!r}")
    return name


def _mb_to_bytes(value: Any) -> int | None:
    if value is None:
        return None
    try:
        return int(value) * 1024 * 1024
    except (TypeError, ValueError):
        return None


def _device_body(payload: Any) -> dict[str, Any]:
    if isinstance(payload, dict):
        body = payload.get("body")
        if isinstance(body, dict):
            return body
        return payload
    return {}


def _album_cover(album: dict[str, Any]) -> str:
    for item in album.get("coverInfo") or []:
        if isinstance(item, dict):
            path = item.get("thumbFilePath") or item.get("lcdFilePath")
            if path:
                return str(path)
    return ""


def _media_url(path: Any, *, download: bool = False) -> str:
    if not isinstance(path, str) or not path:
        return ""
    url = "/api/media?path=" + quote(path, safe="")
    if download:
        url += "&download=1"
    return url


def _media_filename(path: str) -> str:
    name = path.rstrip("/").rsplit("/", 1)[-1] or "media"
    return name


def _is_raw_image_name(name: Any) -> bool:
    return str(name or "").lower().endswith(".dng")


def _raw_preview_url(path: Any) -> str:
    if not isinstance(path, str) or not path:
        return ""
    return "/api/raw-preview?path=" + quote(path, safe="")


def _rgb_to_png(rgb: Any) -> bytes:
    """Encode an HxWx3 uint8 RGB array as PNG without an extra image library."""
    import numpy as np  # imported lazily with rawpy

    arr = np.ascontiguousarray(np.asarray(rgb, dtype=np.uint8)[:, :, :3])
    height, width = arr.shape[:2]
    rows = b"".join(b"\x00" + arr[y].tobytes() for y in range(height))

    def chunk(kind: bytes, data: bytes) -> bytes:
        body = kind + data
        return struct.pack(">I", len(data)) + body + struct.pack(">I", zlib.crc32(body) & 0xFFFFFFFF)

    header = struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", header) + chunk(b"IDAT", zlib.compress(rows, 6)) + chunk(b"IEND", b"")


def _decode_dng_preview(raw_bytes: bytes) -> tuple[bytes, str]:
    """Return a browser-friendly preview for a DNG file (JPEG thumb or PNG decode)."""
    try:
        import rawpy
    except Exception as exc:  # noqa: BLE001
        raise ValueError("DNG 解码组件不可用，请确认 rawpy / LibRaw 已安装") from exc

    try:
        with rawpy.imread(io.BytesIO(raw_bytes)) as raw:
            try:
                thumb = raw.extract_thumb()
                if getattr(thumb, "format", None) == rawpy.ThumbFormat.JPEG and isinstance(thumb.data, (bytes, bytearray)):
                    return bytes(thumb.data), "image/jpeg"
            except Exception:  # noqa: BLE001
                pass
            rgb = raw.postprocess(use_camera_wb=True, half_size=True, output_bps=8, no_auto_bright=False)
            height, width = rgb.shape[:2]
            step = (max(height, width) + 1599) // 1600
            if step > 1:
                rgb = rgb[::step, ::step, :3]
            return _rgb_to_png(rgb), "image/png"
    except ValueError:
        raise
    except Exception as exc:  # noqa: BLE001
        raise ValueError(f"DNG 解码失败: {exc}") from exc


def _media_content_type(path: str) -> str:
    lower = path.lower()
    if lower.endswith(".png"):
        return "image/png"
    if lower.endswith((".heic", ".heif")):
        return "image/heic"
    if lower.endswith(".gif"):
        return "image/gif"
    if lower.endswith(".webp"):
        return "image/webp"
    if lower.endswith(".bmp"):
        return "image/bmp"
    if lower.endswith((".mp4", ".m4v", ".mov", ".webm")):
        return "video/mp4"
    return "image/jpeg"


def _album_summary(album: dict[str, Any], default_type: int = 0) -> dict[str, Any]:
    album_type = int(album.get("albumType") or default_type or 0)
    thumb = _album_cover(album)
    return {
        "id": int(album.get("albumId") or 0),
        "type": album_type,
        "name": str(album.get("albumName") or "未命名相册"),
        "count": int(album.get("num") or 0),
        "hidden": int(album.get("hiddenStatus") or 0) == 1,
        "owner_id": album.get("ownerId"),
        "thumb_url": _media_url(thumb) if thumb else "",
    }


def _album_counts(albums0: list[dict[str, Any]], albums6: list[dict[str, Any]]) -> dict[str, int]:
    albums = list(albums0 or []) + list(albums6 or [])

    def total_for(album_type: int) -> int:
        for album in albums:
            if int(album.get("albumType") or 0) == album_type:
                return int(album.get("num") or 0)
        return 0

    def count_type(album_type: int) -> int:
        return sum(1 for album in albums if int(album.get("albumType") or 0) == album_type)

    return {
        "photos": total_for(ALBUM_TYPE_SYS_ALL),
        "videos": total_for(ALBUM_TYPE_SYS_VIDEO),
        "trash": total_for(ALBUM_TYPE_TRASH),
        "shared_albums": count_type(ALBUM_TYPE_USER),
        "face_albums": count_type(ALBUM_TYPE_FACE),
        "place_albums": count_type(ALBUM_TYPE_PLACE),
        "scene_albums": count_type(ALBUM_TYPE_SCENE),
        "system_albums": sum(1 for album in albums if int(album.get("albumType") or 0) in (3, 4, 5)),
        "all_albums": len(albums),
    }


def _photo_public(photo: dict[str, Any]) -> dict[str, Any]:
    thumb = photo.get("thumbFilePath") or ""
    if not thumb:
        for asset in photo.get("assets") or []:
            if isinstance(asset, dict) and "thumb" in str(asset.get("name") or ""):
                thumb = str(asset.get("path") or "")
                if thumb:
                    break
    hdc = str(photo.get("hdcFilePath") or "")
    lcd = str(photo.get("lcdFilePath") or "")
    media_type = int(photo.get("mediaType") or 0)
    mime = str(photo.get("mimeType") or photo.get("mime") or "")
    is_video = media_type == 3 or mime.startswith("video/")
    name = str(photo.get("fileName") or photo.get("name") or "")
    if not name:
        source_path = str(photo.get("fileSrcPath") or photo.get("viewPath") or "")
        name = source_path.rstrip("/").rsplit("/", 1)[-1]
    if not name:
        name = str(photo.get("fileId") or "未命名")
    is_raw = _is_raw_image_name(name)
    return {
        "id": photo.get("fileId"),
        "file_id": photo.get("fileId"),
        "name": name,
        "size": photo.get("size") or photo.get("fileSize"),
        "mtime": photo.get("mtime") or photo.get("createTime"),
        "is_video": is_video,
        "media_type": media_type,
        "mime": mime,
        "width": photo.get("width"),
        "height": photo.get("height"),
        "duration": photo.get("duration"),
        "thumb_url": _media_url(thumb) if thumb else "",
        "view_url": "" if is_video else _media_url(lcd or hdc),
        "download_url": _media_url(hdc or lcd, download=True) if (hdc or lcd) else "",
        "is_raw": is_raw,
        "raw_preview_url": _raw_preview_url(hdc or lcd) if is_raw and _is_raw_image_name(hdc or lcd) else "",
    }


def _resolve_local_path(value: Any, *, allow_missing: bool = False) -> str:
    if not isinstance(value, str) or not value.strip():
        raise ValueError("本地路径不能为空")
    raw = value.strip()
    if _ALLOW_ANY_LOCAL:
        if not os.path.isabs(raw):
            raise ValueError("本地路径必须是绝对路径")
        resolved = os.path.realpath(raw)
    else:
        if not raw.startswith("/"):
            raise ValueError("本地路径必须是绝对路径")
        resolved = os.path.realpath(raw)
        if not _VOLUME_RE.match(resolved):
            raise ValueError("只允许访问 /volN 下的 fnOS 路径")
    if not allow_missing and not os.path.exists(resolved):
        raise ValueError(f"本地路径不存在: {resolved}")
    return resolved


def _nearest_existing(path: str) -> str:
    current = path
    while current and current != "/" and not os.path.exists(current):
        parent = os.path.dirname(current)
        if parent == current:
            break
        current = parent
    return current


def _check_local_readable(path: str, *, is_dir: bool | None = None) -> None:
    if is_dir is None:
        is_dir = os.path.isdir(path)
    wanted = os.R_OK | (os.X_OK if is_dir else 0)
    if not os.access(path, wanted):
        raise ValueError(
            "当前应用用户没有访问该 fnOS 路径的权限。请在 fnOS 中通过目录选择器授权该目录，"
            "或检查目录权限。"
        )


async def _file_chunks(path: str, chunk_size: int = _UPLOAD_CHUNK) -> AsyncIterator[bytes]:
    file_obj = open(path, "rb")  # noqa: SIM115 - closed in finally
    try:
        while True:
            data = await asyncio.to_thread(file_obj.read, chunk_size)
            if not data:
                break
            yield data
    finally:
        file_obj.close()


# ---------------------------------------------------------------------------
# Remote listing cache
# ---------------------------------------------------------------------------
class _RemoteListing:
    """Small per-job cache for directory listings on the storage device."""

    def __init__(self, client: HuaweiDeviceClient, category: str) -> None:
        self.client = client
        self.category = category
        self.cache: dict[str, list[dict[str, Any]]] = {}

    async def files(self, dir_path: str) -> list[dict[str, Any]]:
        dir_path = _safe_remote_path(dir_path, want_dir=True)
        if dir_path in self.cache:
            return self.cache[dir_path]
        collected: list[dict[str, Any]] = []
        offset = 0
        while True:
            result = await self.client.async_list_files(
                dir_path,
                offset=offset,
                limit=_MAX_LIMIT,
                category=self.category,
            )
            page = result.get("files") or []
            if not isinstance(page, list):
                page = []
            collected.extend(page)
            if len(page) < _MAX_LIMIT:
                break
            offset += len(page)
            if offset > 200000:
                break
        self.cache[dir_path] = collected
        return collected

    async def find(self, dir_path: str, name: str) -> dict[str, Any] | None:
        for item in await self.files(dir_path):
            if str(item.get("name")) == name:
                return item
        return None


# ---------------------------------------------------------------------------
# Sync jobs
# ---------------------------------------------------------------------------
class SyncManager:
    """Stores sync jobs and runs at most one job at a time."""

    def __init__(self, state: "State") -> None:
        self.state = state
        self.jobs: dict[str, dict[str, Any]] = {}
        self.runtime: dict[str, dict[str, Any]] = {}
        self._scheduler_task: asyncio.Task[None] | None = None
        self._job_task: asyncio.Task[None] | None = None
        self._pending_job_id: str | None = None
        self._load()

    # -- persistence -----------------------------------------------------
    def _load(self) -> None:
        raw = _read_json(self.state.jobs_path)
        items = raw.get("jobs") if isinstance(raw, dict) else None
        if isinstance(items, list):
            for item in items:
                if isinstance(item, dict) and item.get("id"):
                    self.jobs[str(item["id"])] = item
        for job in self.jobs.values():
            job.setdefault("direction", "push")
            job.setdefault("source_type", "files")
            job.setdefault("category", "user")
            job.setdefault("interval_minutes", 0)
            job.setdefault("enabled", True)
            job.setdefault("last_status", "idle")
            job.setdefault("last_error", "")
            job.setdefault("last_run_at", job.get("created_at", 0.0))
            job.setdefault("last_finish_at", 0.0)

    def _save(self) -> None:
        _write_private_json(self.state.jobs_path, {"jobs": list(self.jobs.values())})

    # -- serialization ---------------------------------------------------
    def _is_running(self, job_id: str) -> bool:
        task = self._job_task
        return bool(
            self._pending_job_id == job_id and task is not None and not task.done()
        )

    def is_running(self) -> bool:
        task = self._job_task
        return bool(task is not None and not task.done())

    def list_jobs(self) -> list[dict[str, Any]]:
        now = time.time()
        result: list[dict[str, Any]] = []
        for job in self.jobs.values():
            item = dict(job)
            running = self._is_running(str(job["id"]))
            item["running"] = running
            item["runtime"] = dict(self.runtime.get(str(job["id"]), {})) if running else {}
            interval = int(job.get("interval_minutes") or 0)
            last_run = job.get("last_run_at") or job.get("created_at") or now
            item["next_run_at"] = (
                float(last_run) + interval * 60.0
                if job.get("enabled") and interval > 0
                else None
            )
            result.append(item)
        result.sort(key=lambda x: (float(x.get("created_at") or 0), str(x.get("id"))))
        return result

    # -- validation ------------------------------------------------------
    @staticmethod
    def _validate_local(job: dict[str, Any], *, direction: str) -> str:
        raw = job.get("local_path")
        if not isinstance(raw, str) or not raw.strip():
            if direction == "push":
                raise ValueError("请选择要上传的 fnOS 文件或目录")
            raise ValueError("请选择保存到 fnOS 的目标目录")
        path = _resolve_local_path(raw, allow_missing=(direction == "pull"))
        if direction == "push":
            if not os.path.exists(path):
                raise ValueError(f"本地源路径不存在: {path}")
            if not (os.path.isfile(path) or os.path.isdir(path)):
                raise ValueError(f"不支持的本地源路径: {path}")
            _check_local_readable(path)
        else:
            if os.path.exists(path):
                if not os.path.isdir(path):
                    raise ValueError(f"本地目标必须是一个目录: {path}")
                _check_local_readable(path, is_dir=True)
                if not os.access(path, os.W_OK | os.X_OK):
                    raise ValueError(
                        "当前应用用户没有写入该 fnOS 目录的权限。请在 fnOS 中通过目录选择器授权该目录。"
                    )
            else:
                ancestor = _nearest_existing(path)
                if not ancestor or ancestor == "/":
                    raise ValueError(f"本地目标路径无效: {path}")
                if not os.path.isdir(ancestor):
                    raise ValueError(f"本地目标的上级不是目录: {ancestor}")
                _check_local_readable(ancestor, is_dir=True)
                if not os.access(ancestor, os.W_OK | os.X_OK):
                    raise ValueError(
                        "当前应用用户没有在目标 fnOS 目录下创建文件的权限。请在 fnOS 中通过目录选择器授权该目录。"
                    )
        return path

    def save_job(self, payload: dict[str, Any]) -> dict[str, Any]:
        job_id = str(payload.get("id") or "").strip()
        if job_id and job_id not in self.jobs:
            raise ValueError("同步任务不存在")
        if job_id and self._is_running(job_id):
            raise ValueError("任务正在运行，请稍后再修改")

        existing = self.jobs.get(job_id) if job_id else None
        merged: dict[str, Any] = dict(existing or {})
        for key in ("name", "direction", "source_type", "local_path", "remote_path", "category",
                    "interval_minutes", "enabled"):
            if key in payload:
                merged[key] = payload[key]

        direction = str(merged.get("direction") or "push").strip().lower()
        if direction not in ("push", "pull"):
            raise ValueError("direction 必须是 push 或 pull")
        merged["direction"] = direction

        source_type = str(merged.get("source_type") or "files").strip().lower()
        if source_type not in ("files", "photos"):
            raise ValueError("source_type 必须是 files 或 photos")
        if direction == "push":
            source_type = "files"
        merged["source_type"] = source_type

        category = str(merged.get("category") or "user").strip().lower()
        if category not in ("user", "public"):
            raise ValueError("category 必须是 user 或 public")
        merged["category"] = category

        merged["local_path"] = self._validate_local(merged, direction=direction)
        if source_type == "photos":
            merged["remote_path"] = "/picture/all"
        else:
            merged["remote_path"] = _safe_remote_path(merged.get("remote_path"), want_dir=True)

        try:
            interval = int(merged.get("interval_minutes") or 0)
        except (TypeError, ValueError) as exc:
            raise ValueError("同步间隔必须是整数分钟") from exc
        if interval < 0 or interval > 10080:
            raise ValueError("同步间隔必须在 0 到 10080 分钟之间（0 表示仅手动）")
        merged["interval_minutes"] = interval

        enabled = merged.get("enabled", True)
        if isinstance(enabled, str):
            enabled = enabled.strip().lower() not in ("", "0", "false", "no", "off")
        merged["enabled"] = bool(enabled)

        name = str(merged.get("name") or "").strip()
        if not name:
            local_name = os.path.basename(merged["local_path"].rstrip("/")) or merged["local_path"]
            if source_type == "photos":
                name = f"下载 华为相册 → {local_name}"
            else:
                action = "上传" if direction == "push" else "下载"
                name = f"{action} {local_name} → {merged['remote_path']}"
        merged["name"] = name[:120]

        now = time.time()
        if existing:
            if not existing.get("enabled") and merged.get("enabled"):
                merged["last_run_at"] = now
            merged["updated_at"] = now
            self.jobs[job_id] = merged
            job = merged
        else:
            job_id = uuid.uuid4().hex[:12]
            merged.update({
                "id": job_id,
                "created_at": now,
                "updated_at": now,
                # By default the first automatic run happens after one interval;
                # the user can press "立即同步" for an immediate run.
                "last_run_at": now,
                "last_finish_at": 0.0,
                "last_status": "idle",
                "last_error": "",
            })
            self.jobs[job_id] = merged
            job = merged
        self._save()
        return job

    def delete_job(self, job_id: str) -> None:
        if job_id not in self.jobs:
            raise ValueError("同步任务不存在")
        if self._is_running(job_id):
            raise ValueError("任务正在运行，无法删除")
        self.jobs.pop(job_id, None)
        self.runtime.pop(job_id, None)
        self._save()

    def set_enabled(self, job_id: str, enabled: bool) -> dict[str, Any]:
        if job_id not in self.jobs:
            raise ValueError("同步任务不存在")
        if self._is_running(job_id) and not enabled:
            # Let the current run finish, just prevent future automatic runs.
            pass
        job = self.jobs[job_id]
        was_enabled = bool(job.get("enabled"))
        job["enabled"] = bool(enabled)
        if bool(enabled) and not was_enabled:
            job["last_run_at"] = time.time()
        job["updated_at"] = time.time()
        self._save()
        return job

    # -- scheduling ------------------------------------------------------
    def start(self) -> None:
        if self._scheduler_task is None or self._scheduler_task.done():
            self._scheduler_task = asyncio.create_task(self._scheduler_loop())

    async def stop(self) -> None:
        for task in (self._scheduler_task, self._job_task):
            if task is not None and not task.done():
                task.cancel()
        tasks = [t for t in (self._scheduler_task, self._job_task) if t is not None]
        for task in tasks:
            try:
                await task
            except (asyncio.CancelledError, Exception):  # noqa: BLE001
                pass

    async def _scheduler_loop(self) -> None:
        while True:
            try:
                self._maybe_start_due_job()
            except Exception:  # noqa: BLE001
                _LOGGER.exception("同步任务调度失败")
            await asyncio.sleep(15)

    def _maybe_start_due_job(self) -> None:
        if self.is_running() or not self.state.is_logged_in():
            return
        if not self.state.load_selection():
            return
        now = time.time()
        for job in sorted(self.jobs.values(), key=lambda j: float(j.get("created_at") or 0)):
            if not job.get("enabled"):
                continue
            interval = int(job.get("interval_minutes") or 0)
            if interval <= 0:
                continue
            last = float(job.get("last_run_at") or job.get("created_at") or 0)
            if now - last < interval * 60:
                continue
            if now - float(job.get("last_finish_at") or 0) < 30:
                continue
            self.start_job(str(job["id"]))
            return

    def start_job(self, job_id: str) -> bool:
        """Start a job in the background. Returns False if one is already active."""
        if job_id not in self.jobs:
            raise ValueError("同步任务不存在")
        if self.is_running():
            return False
        if not self.state.is_logged_in():
            raise LoginRequired()
        self._pending_job_id = job_id
        self._job_task = asyncio.create_task(self._run_job(job_id))
        return True

    def _set_runtime(self, job_id: str, **values: Any) -> dict[str, Any]:
        runtime = self.runtime.setdefault(job_id, {})
        runtime.update(values)
        return runtime

    async def _run_job(self, job_id: str) -> None:
        job = self.jobs.get(job_id)
        if not job:
            return
        runtime = self._set_runtime(
            job_id,
            status="running",
            phase="scan",
            current_file="",
            total_files=0,
            done_files=0,
            total_bytes=0,
            done_bytes=0,
            started_at=time.time(),
            message="",
        )
        job["last_run_at"] = time.time()
        job["last_status"] = "running"
        job["last_error"] = ""
        self._save()
        try:
            if not self.state.is_logged_in():
                raise LoginRequired()
            device = await self.state.get_device()
            if job.get("direction") == "pull":
                await self._run_pull(job, device, runtime)
            else:
                await self._run_push(job, device, runtime)
            job["last_status"] = "ok"
            job["last_error"] = ""
            runtime["message"] = "同步完成"
        except asyncio.CancelledError:
            job["last_status"] = "error"
            job["last_error"] = "任务被取消"
            runtime["message"] = "任务被取消"
            raise
        except (LoginRequired, DeviceSelectionRequired) as exc:
            job["last_status"] = "error"
            job["last_error"] = "请先登录华为账号并选择家庭存储设备"
            runtime["message"] = job["last_error"]
            _LOGGER.warning("同步任务 %s 无法开始: %s", job.get("name"), exc)
        except Exception as exc:  # noqa: BLE001
            job["last_status"] = "error"
            job["last_error"] = str(exc)
            runtime["message"] = str(exc)
            _LOGGER.warning("同步任务 %s 失败: %s", job.get("name"), exc)
        finally:
            now = time.time()
            job["last_finish_at"] = now
            runtime["status"] = "idle"
            runtime["finished_at"] = now
            runtime["current_file"] = ""
            self.runtime[job_id] = runtime
            self._pending_job_id = None
            self._save()

    # -- remote helpers --------------------------------------------------
    @staticmethod
    async def _ensure_remote_dir(
        client: HuaweiDeviceClient,
        remote_dir: str,
        category: str,
        known: set[str],
    ) -> None:
        remote_dir = _safe_remote_path(remote_dir, want_dir=True)
        if remote_dir == "/file/":
            return
        parts = [p for p in remote_dir.strip("/").split("/") if p]
        if parts and parts[0] == "file":
            parts = parts[1:]
        current = "/file"
        for segment in parts:
            current = current + "/" + segment
            current_dir = current + "/"
            if current_dir in known:
                continue
            ok = await transfer.ensure_dir(client, current_dir, category)
            if not ok:
                raise ValueError(f"无法在华为存储创建设备目录: {current_dir}")
            known.add(current_dir)

    # -- push fnOS -> device ---------------------------------------------
    async def _run_push(
        self,
        job: dict[str, Any],
        device: "DeviceRuntime",
        runtime: dict[str, Any],
    ) -> None:
        local_root = _resolve_local_path(job["local_path"])
        remote_root = _safe_remote_path(job["remote_path"], want_dir=True)
        category = job["category"]
        client = device.client
        known_dirs: set[str] = set()
        await self._ensure_remote_dir(client, remote_root, category, known_dirs)

        files: list[tuple[str, str]] = []
        relative_dirs: list[str] = []
        if os.path.isfile(local_root):
            files.append((os.path.basename(local_root), local_root))
        elif os.path.isdir(local_root):
            for root, dirnames, filenames in os.walk(local_root, followlinks=False):
                dirnames[:] = sorted(
                    d for d in dirnames if not os.path.islink(os.path.join(root, d))
                )
                rel_dir = os.path.relpath(root, local_root)
                if rel_dir == ".":
                    rel_dir = ""
                for dirname in dirnames:
                    relative_dirs.append(
                        os.path.join(rel_dir, dirname).replace(os.sep, "/")
                    )
                for filename in sorted(filenames):
                    full = os.path.join(root, filename)
                    if os.path.islink(full) or not os.path.isfile(full):
                        continue
                    rel = os.path.relpath(full, local_root).replace(os.sep, "/")
                    files.append((rel, full))
        else:
            raise ValueError(f"本地源路径不存在: {local_root}")

        # Directories first, shallow parents before their children.
        for rel_dir in sorted(relative_dirs, key=lambda x: x.count("/")):
            await self._ensure_remote_dir(
                client, remote_root + rel_dir + "/", category, known_dirs
            )

        total_bytes = sum(os.path.getsize(path) for _, path in files)
        runtime.update({
            "phase": "upload",
            "total_files": len(files),
            "done_files": 0,
            "total_bytes": total_bytes,
            "done_bytes": 0,
        })

        listing = _RemoteListing(client, category)
        done_bytes = 0
        done_files = 0
        for rel_path, local_file in files:
            remote_file = remote_root + rel_path
            parent = remote_file.rsplit("/", 1)[0] + "/"
            await self._ensure_remote_dir(client, parent, category, known_dirs)
            file_name = os.path.basename(remote_file)
            size = os.path.getsize(local_file)
            runtime["current_file"] = rel_path

            existing = await listing.find(parent, file_name)
            if existing is not None and existing.get("type") != 8:
                raise ValueError(f"远端已存在同名目录，无法上传文件: {remote_file}")
            if (
                existing is not None
                and existing.get("type") == 8
                and int(existing.get("size") or 0) == size
            ):
                done_bytes += size
                done_files += 1
                runtime.update(done_bytes=done_bytes, done_files=done_files)
                continue

            if size == 0:
                async with self.state.upload_lock:
                    await client.async_upload_file(
                        remote_file,
                        b"",
                        device.dev_id,
                        category=category,
                        mtime_ms=int(os.path.getmtime(local_file) * 1000),
                    )
                done_files += 1
                runtime.update(done_bytes=done_bytes, done_files=done_files)
                continue

            base_bytes = done_bytes

            def _progress(sent: int, base: int = base_bytes) -> None:
                runtime["done_bytes"] = base + sent

            async with self.state.upload_lock:
                await transfer.upload_stream(
                    client,
                    remote_file,
                    size,
                    _file_chunks(local_file),
                    device_id=device.dev_id,
                    category=category,
                    mtime_ms=int(os.path.getmtime(local_file) * 1000),
                    on_progress=_progress,
                )
            done_bytes += size
            done_files += 1
            runtime.update(done_bytes=done_bytes, done_files=done_files)

        runtime["done_bytes"] = total_bytes
        runtime["done_files"] = len(files)

    # -- pull device -> fnOS ---------------------------------------------
    async def _run_pull(
        self,
        job: dict[str, Any],
        device: "DeviceRuntime",
        runtime: dict[str, Any],
    ) -> None:
        if job.get("source_type") == "photos":
            await self._run_photo_pull(job, device, runtime)
            return
        local_root = _resolve_local_path(job["local_path"], allow_missing=True)
        remote_root = _safe_remote_path(job["remote_path"], want_dir=True)
        category = job["category"]
        client = device.client
        listing = _RemoteListing(client, category)
        runtime.update({"phase": "download"})
        visited: set[str] = set()

        if os.path.exists(local_root) and not os.path.isdir(local_root):
            raise ValueError(f"本地目标必须是一个目录: {local_root}")
        os.makedirs(local_root, exist_ok=True)

        async def walk(remote_dir: str, local_dir: str, depth: int) -> None:
            if depth > 40:
                raise ValueError("远端目录层级过深，已停止同步")
            if remote_dir in visited:
                return
            visited.add(remote_dir)
            entries = await listing.files(remote_dir)
            for entry in sorted(entries, key=lambda x: (x.get("type") == 8, str(x.get("name") or ""))):
                name = _safe_entry_name(entry.get("name"))
                is_dir = entry.get("type") != 8
                if is_dir:
                    local_sub = os.path.join(local_dir, name)
                    if os.path.exists(local_sub) and not os.path.isdir(local_sub):
                        raise ValueError(f"本地已存在同名文件，无法创建目录: {local_sub}")
                    os.makedirs(local_sub, exist_ok=True)
                    await walk(remote_dir + name + "/", local_sub, depth + 1)
                    continue

                remote_file = remote_dir + name
                local_file = os.path.join(local_dir, name)
                size = int(entry.get("size") or 0)
                runtime["total_files"] = int(runtime.get("total_files") or 0) + 1
                runtime["total_bytes"] = int(runtime.get("total_bytes") or 0) + size
                runtime["current_file"] = remote_file
                if os.path.isdir(local_file):
                    raise ValueError(f"本地已存在同名目录，无法写入文件: {local_file}")
                if os.path.isfile(local_file) and os.path.getsize(local_file) == size:
                    runtime["done_files"] = int(runtime.get("done_files") or 0) + 1
                    runtime["done_bytes"] = int(runtime.get("done_bytes") or 0) + size
                    continue

                tmp_file = local_file + ".part-" + secrets.token_hex(4)
                written = 0
                try:
                    async with self.state.upload_lock:
                        await client.async_ensure_fresh_credentials()
                        with open(tmp_file, "wb") as handler:
                            async for chunk in transfer.download_stream(
                                client, remote_file, category=category
                            ):
                                handler.write(chunk)
                                written += len(chunk)
                                runtime["done_bytes"] = int(runtime.get("done_bytes") or 0) + len(chunk)
                    if written != size:
                        raise ValueError(
                            f"下载字节数不一致: {remote_file}，设备声明 {size}，实际 {written}"
                        )
                    os.replace(tmp_file, local_file)
                    runtime["done_files"] = int(runtime.get("done_files") or 0) + 1
                finally:
                    try:
                        if os.path.exists(tmp_file):
                            os.remove(tmp_file)
                    except OSError:
                        pass

        await walk(remote_root, local_root, 0)

    # -- photo-library -> fnOS -------------------------------------------
    async def _run_photo_pull(
        self,
        job: dict[str, Any],
        device: "DeviceRuntime",
        runtime: dict[str, Any],
    ) -> None:
        """Back up the Huawei gallery's all-photos view to a fnOS folder.

        Huawei's file space (``/file/``) and photo library (``/picture/``) are
        separate namespaces.  The gallery's ``/gallery/getIncPhotosInfoTable``
        gives the active gallery file IDs; getSelectedPhotosInfo turns those
        into metadata with downloadable paths.  We keep the original
        fileSrcPath folder layout (e.g. ``Pictures/Screenshots``) below the
        chosen fnOS folder.
        """
        local_root = _resolve_local_path(job["local_path"], allow_missing=True)
        client = device.client
        if os.path.exists(local_root) and not os.path.isdir(local_root):
            raise ValueError(f"本地目标必须是一个目录: {local_root}")
        os.makedirs(local_root, exist_ok=True)
        runtime.update({
            "phase": "scan",
            "current_file": "正在读取华为相册…",
            "total_files": 0,
            "done_files": 0,
            "total_bytes": 0,
            "done_bytes": 0,
        })

        # The incremental photo table is the authoritative list of gallery
        # file IDs.  Operation 2 marks recycle-bin history; keep operation 1/3.
        photo_ids: list[Any] = []
        seen_ids: set[str] = set()
        pre_row_id = 0
        for _ in range(200):
            await client.async_ensure_fresh_credentials()
            page_result = await client.async_get_photos_table(pre_row_id=pre_row_id)
            page = page_result.get("data") or []
            if not isinstance(page, list):
                page = []
            for row in page:
                if not isinstance(row, dict) or str(row.get("operation")) == "2":
                    continue
                file_id = row.get("fileId")
                key = str(file_id or "")
                if not key or key in seen_ids:
                    continue
                seen_ids.add(key)
                photo_ids.append(file_id)
            if not page:
                break
            next_row_id = max((int(row.get("rowId") or 0) for row in page if isinstance(row, dict)), default=0)
            finish = page_result.get("finish")
            if next_row_id <= pre_row_id or len(page) < 500 or finish in (0, "0", False):
                break
            pre_row_id = next_row_id

        metas: list[dict[str, Any]] = []
        for offset in range(0, len(photo_ids), 100):
            await client.async_ensure_fresh_credentials()
            batch = await client.async_get_photos_info(photo_ids[offset:offset + 100])
            if isinstance(batch, list):
                metas.extend(item for item in batch if isinstance(item, dict))
        if not metas:
            raise ValueError("华为相册里没有可备份的照片")

        items: list[dict[str, Any]] = []
        used_rel: set[str] = set()
        for meta in metas:
            remote_path = str(meta.get("hdcFilePath") or meta.get("lcdFilePath") or meta.get("viewPath") or "").strip()
            if not remote_path.startswith("/picture/"):
                continue
            source_path = str(meta.get("fileSrcPath") or "").strip().replace("\\", "/")
            parts = [part for part in source_path.split("/") if part]
            if not parts or len(parts) > 20 or any(part in (".", "..") for part in parts):
                parts = [remote_path.rstrip("/").rsplit("/", 1)[-1] or str(meta.get("fileId") or "photo")]
            relative = "/".join(parts)
            if relative in used_rel:
                stem, ext = os.path.splitext(relative)
                relative = f"{stem}_{meta.get('fileId') or len(items)}{ext}"
            used_rel.add(relative)
            try:
                size = int(meta.get("size") or meta.get("fileSize") or 0)
            except (TypeError, ValueError):
                size = 0
            items.append({
                "relative": relative,
                "remote_path": remote_path,
                "size": size,
            })
        if not items:
            raise ValueError("华为相册里没有可下载的照片")

        items.sort(key=lambda item: item["relative"])
        total_bytes = sum(item["size"] for item in items)
        runtime.update({
            "phase": "download",
            "total_files": len(items),
            "total_bytes": total_bytes,
            "done_files": 0,
            "done_bytes": 0,
            "current_file": "",
        })
        done_files = 0
        done_bytes = 0

        for item in items:
            relative = item["relative"]
            segments = relative.split("/")
            local_file = os.path.join(local_root, *segments)
            os.makedirs(os.path.dirname(local_file), exist_ok=True)
            if os.path.isdir(local_file):
                raise ValueError(f"本地已存在同名目录，无法写入照片: {local_file}")
            size = int(item["size"] or 0)
            runtime["current_file"] = relative
            if os.path.isfile(local_file):
                local_size = os.path.getsize(local_file)
                if local_size == size or (size == 0 and local_size > 0):
                    done_files += 1
                    done_bytes += local_size
                    runtime.update(done_files=done_files, done_bytes=done_bytes)
                    continue

            tmp_file = local_file + ".part-" + secrets.token_hex(4)
            written = 0
            base_done = done_bytes
            try:
                async with self.state.upload_lock:
                    await client.async_ensure_fresh_credentials()
                    with open(tmp_file, "wb") as handler:
                        async for chunk in transfer.download_stream(client, item["remote_path"], category=""):
                            handler.write(chunk)
                            written += len(chunk)
                            runtime["done_bytes"] = base_done + written
                if size and written != size:
                    raise ValueError(
                        f"下载字节数不一致: {relative}，设备声明 {size}，实际 {written}"
                    )
                os.replace(tmp_file, local_file)
                done_bytes = base_done + written
                done_files += 1
                runtime.update(done_files=done_files, done_bytes=done_bytes)
            finally:
                try:
                    if os.path.exists(tmp_file):
                        os.remove(tmp_file)
                except OSError:
                    pass

        runtime.update({
            "done_files": done_files,
            "done_bytes": done_bytes,
            "total_files": len(items),
            "total_bytes": max(total_bytes, done_bytes),
        })


# ---------------------------------------------------------------------------
# Device runtime / state
# ---------------------------------------------------------------------------
class DeviceRuntime:
    def __init__(
        self,
        *,
        dev_id: str,
        uid: str,
        dev_mac: str,
        name: str,
        client: HuaweiDeviceClient,
    ) -> None:
        self.dev_id = dev_id
        self.uid = uid
        self.dev_mac = dev_mac
        self.name = name
        self.client = client


class State:
    def __init__(self, data_dir: Path) -> None:
        self.data_dir = data_dir
        self.data_dir.mkdir(parents=True, exist_ok=True, mode=0o700)
        self.http: aiohttp.ClientSession | None = None
        self.pending_login: dict[str, Any] | None = None
        self.pending_lock = asyncio.Lock()
        self.tokens_lock = asyncio.Lock()
        self.device_ctx_lock = asyncio.Lock()
        self.upload_lock = asyncio.Lock()
        self.device_ctx: DeviceRuntime | None = None
        self.access = AccessAuth(self.data_dir)
        self.sync = SyncManager(self)
        self._seed_selection()

    # -- paths -----------------------------------------------------------
    @property
    def tokens_path(self) -> Path:
        return self.data_dir / "tokens.json"

    @property
    def clients_path(self) -> Path:
        return self.data_dir / "clients.json"

    @property
    def devices_path(self) -> Path:
        return self.data_dir / "last_devices.json"

    @property
    def credentials_path(self) -> Path:
        return self.data_dir / "device_credentials.json"

    @property
    def selection_path(self) -> Path:
        return self.data_dir / "device_selection.json"

    @property
    def jobs_path(self) -> Path:
        return self.data_dir / "sync_jobs.json"

    # -- token helpers ---------------------------------------------------
    def load_tokens(self) -> dict[str, Any]:
        tokens = _read_json(self.tokens_path)
        if not isinstance(tokens, dict) or not tokens.get("refresh_token"):
            raise LoginRequired()
        return tokens

    def is_logged_in(self) -> bool:
        try:
            self.load_tokens()
            return True
        except LoginRequired:
            return False

    def save_tokens(self, tokens: dict[str, Any], client: HuaweiCloudClient) -> None:
        if client.access_token:
            tokens["access_token"] = client.access_token
        if client.refresh_token:
            tokens["refresh_token"] = client.refresh_token
        tokens["saved_at"] = int(time.time())
        _write_private_json(self.tokens_path, tokens)

    async def _merge_cloud_tokens(self, client: HuaweiCloudClient) -> None:
        if not (client.access_token or client.refresh_token):
            return
        async with self.tokens_lock:
            current = _read_json(self.tokens_path)
            if not isinstance(current, dict) or not current.get("refresh_token"):
                return
            if client.access_token:
                current["access_token"] = client.access_token
            if client.refresh_token:
                current["refresh_token"] = client.refresh_token
            current["saved_at"] = int(time.time())
            _write_private_json(self.tokens_path, current)

    # -- selection helpers ----------------------------------------------
    def load_selection(self) -> dict[str, Any] | None:
        raw = _read_json(self.selection_path)
        return raw if isinstance(raw, dict) and raw.get("dev_id") else None

    def _seed_selection(self) -> None:
        """Migrate the old single-device setup without forcing a new login."""
        if self.load_selection():
            return
        tokens = _read_json(self.tokens_path)
        if not isinstance(tokens, dict) or not tokens.get("refresh_token"):
            return
        legacy = _read_json(self.credentials_path)
        if not isinstance(legacy, dict):
            return
        dev_id = str(legacy.get("dev_id") or "")
        uid = str(tokens.get("uid") or "")
        if not dev_id or (legacy.get("uid") and str(legacy.get("uid")) != uid):
            return
        devices = (_read_json(self.devices_path).get("devices") or [])
        dev = next(
            (d for d in devices if str(d.get("devId") or "") == dev_id),
            None,
        )
        if dev is None:
            return
        clients = _read_json(self.clients_path)
        entry = clients.get(dev_id) if isinstance(clients, dict) else None
        dev_mac = entry.get("dev_mac") if isinstance(entry, dict) else None
        if not dev_mac:
            dev_mac = derive_dev_mac(f"memosync|{dev_id}|{uid}|legacy")
        self._write_selection(dev, dev_id, uid, str(dev_mac), str(legacy.get("product") or _DEFAULT_PRODUCT))

    def _write_selection(
        self,
        dev: dict[str, Any],
        dev_id: str,
        uid: str,
        dev_mac: str,
        product: str,
    ) -> dict[str, Any]:
        info = dev.get("devInfo") or {}
        selection = {
            "dev_id": dev_id,
            "uid": uid,
            "dev_mac": dev_mac,
            "product": product,
            "name": str(dev.get("devName") or info.get("deviceName") or "华为家庭存储"),
            "model": str(info.get("hwv") or info.get("model") or ""),
            "fwv": str(info.get("fwv") or ""),
            "sn_masked": _mask(info.get("sn")),
            "mac_masked": _mask(info.get("mac")),
            "saved_at": int(time.time()),
        }
        _write_private_json(self.selection_path, selection)
        self.device_ctx = None
        return selection

    @staticmethod
    def _device_public(dev: dict[str, Any]) -> dict[str, Any]:
        info = dev.get("devInfo") or {}
        return {
            "dev_id": str(dev.get("devId") or ""),
            "name": str(dev.get("devName") or info.get("deviceName") or "华为家庭存储"),
            "model": str(info.get("hwv") or info.get("model") or ""),
            "fwv": str(info.get("fwv") or ""),
            "sn": _mask(info.get("sn")),
            "mac": _mask(info.get("mac")),
        }

    def selection_public(self) -> dict[str, Any] | None:
        selection = self.load_selection()
        if not selection:
            return None
        return {
            "dev_id": selection.get("dev_id"),
            "name": selection.get("name") or "华为家庭存储",
            "model": selection.get("model") or "",
            "fwv": selection.get("fwv") or "",
            "sn": selection.get("sn_masked") or "",
            "mac": selection.get("mac_masked") or "",
        }

    def _legacy_host(self, dev_id: str) -> str:
        legacy = _read_json(self.credentials_path)
        if not isinstance(legacy, dict) or str(legacy.get("dev_id") or "") != dev_id:
            return ""
        raw = legacy.get("credentials") or {}
        url = str(raw.get("httpsUrl") or "")
        try:
            return urlparse(url).hostname or ""
        except Exception:  # noqa: BLE001
            return ""

    # -- cloud / device helpers -----------------------------------------
    async def async_fetch_devices(self) -> list[dict[str, Any]]:
        tokens = self.load_tokens()
        assert self.http is not None
        cloud = HuaweiCloudClient(
            self.http,
            refresh_token=str(tokens.get("refresh_token") or ""),
        )
        try:
            devices = await cloud.async_list_devices()
        finally:
            self.save_tokens(tokens, cloud)
        storage = [
            d for d in devices if (d.get("devInfo") or {}).get("prodId") == CLOUD_PROD_ID
        ]
        _write_private_json(
            self.devices_path,
            {"devices": storage, "saved_at": int(time.time())},
        )
        return storage

    def cached_devices(self) -> list[dict[str, Any]]:
        raw = _read_json(self.devices_path)
        devices = raw.get("devices") if isinstance(raw, dict) else None
        return devices if isinstance(devices, list) else []

    def _find_cached_device(self, dev_id: str) -> dict[str, Any] | None:
        for dev in self.cached_devices():
            if str(dev.get("devId") or "") == dev_id:
                return dev
        return None

    async def select_device(self, dev_id: str) -> dict[str, Any]:
        tokens = self.load_tokens()
        uid = str(tokens.get("uid") or decode_uid(tokens.get("id_token") or "") or "")
        if not uid:
            raise ValueError("账号缺少 uid，请重新登录")
        dev = self._find_cached_device(dev_id)
        if dev is None:
            storage = await self.async_fetch_devices()
            dev = next((d for d in storage if str(d.get("devId") or "") == dev_id), None)
        if dev is None:
            raise ValueError(f"账号下找不到设备: {dev_id}")
        if self.sync.is_running():
            raise ValueError("同步任务运行期间不能切换设备")
        clients = _read_json(self.clients_path)
        if not isinstance(clients, dict):
            clients = {}
        entry = clients.get(dev_id)
        if not isinstance(entry, dict) or not entry.get("dev_mac"):
            entry = {
                "dev_mac": derive_dev_mac(
                    f"memosync|{dev_id}|{uid}|{secrets.token_hex(8)}"
                ),
                "created_at": int(time.time()),
            }
            clients[dev_id] = entry
            _write_private_json(self.clients_path, clients)
        selection = self._write_selection(
            dev,
            dev_id,
            uid,
            str(entry["dev_mac"]),
            str(entry.get("product") or _DEFAULT_PRODUCT),
        )
        return selection

    async def ensure_selection(self) -> dict[str, Any]:
        selection = self.load_selection()
        if selection:
            return selection
        storage = self.cached_devices()
        if not storage:
            storage = await self.async_fetch_devices()
        if len(storage) == 1:
            dev_id = str(storage[0].get("devId") or "")
            if dev_id:
                return await self.select_device(dev_id)
        raise DeviceSelectionRequired()

    async def get_device(self) -> DeviceRuntime:
        async with self.device_ctx_lock:
            tokens = self.load_tokens()
            uid = str(tokens.get("uid") or decode_uid(tokens.get("id_token") or "") or "")
            if not uid:
                raise LoginRequired()
            selection = self.load_selection()
            if selection and str(selection.get("uid") or "") != uid:
                # The logged-in account changed; the old device selection is stale.
                self.selection_path.unlink(missing_ok=True)
                selection = None
                self.device_ctx = None
            if not selection:
                selection = await self.ensure_selection()
            if not selection:
                raise DeviceSelectionRequired()
            dev_id = str(selection.get("dev_id") or "")
            dev_mac = str(selection.get("dev_mac") or "")
            product = str(selection.get("product") or _DEFAULT_PRODUCT)
            if not dev_mac:
                raise ValueError("设备选择信息不完整，请重新选择设备")
            existing = self.device_ctx
            if (
                existing is not None
                and existing.dev_id == dev_id
                and existing.uid == uid
                and existing.dev_mac == dev_mac
            ):
                return existing

            async def provider() -> Any:
                tokens_now = self.load_tokens()
                uid_now = str(
                    tokens_now.get("uid")
                    or decode_uid(tokens_now.get("id_token") or "")
                    or uid
                )
                cloud = HuaweiCloudClient(
                    self.http,
                    refresh_token=str(tokens_now.get("refresh_token") or ""),
                )
                try:
                    return await cloud.async_fetch_device_credentials(
                        dev_id, uid_now, dev_mac, product
                    )
                finally:
                    await self._merge_cloud_tokens(cloud)

            assert self.http is not None
            client = HuaweiDeviceClient(
                self.http,
                host=self._legacy_host(dev_id),
                creds_provider=provider,
            )
            await client.async_ensure_credentials()
            runtime = DeviceRuntime(
                dev_id=dev_id,
                uid=uid,
                dev_mac=dev_mac,
                name=str(selection.get("name") or ""),
                client=client,
            )
            self.device_ctx = runtime
            return runtime

    def forget_device(self) -> None:
        self.device_ctx = None

    def clear_account_state(self) -> None:
        self.selection_path.unlink(missing_ok=True)
        self.credentials_path.unlink(missing_ok=True)
        self.device_ctx = None


# ---------------------------------------------------------------------------
# API decorator / errors
# ---------------------------------------------------------------------------
def _api_handler(func: Any) -> Any:
    @functools.wraps(func)
    async def wrapped(request: web.Request) -> web.StreamResponse:
        try:
            return await func(request)
        except LoginRequired:
            return _err("请先登录华为账号", code="login_required", auth_required=True)
        except DeviceSelectionRequired:
            return _err("请先选择一台家庭存储设备", code="device_required")
        except (HuaweiCloudAuthError, HuaweiDeviceAuthError) as exc:
            _LOGGER.info("华为账号授权失效: %s", exc)
            return _err("华为账号授权已失效，请重新登录", code="login_required", auth_required=True)
        except (HuaweiCloudError, HuaweiDeviceError, transfer.TransferError) as exc:
            _LOGGER.info("设备/云请求失败: %s", exc)
            return _err(str(exc))
        except (ValueError, PermissionError, FileNotFoundError) as exc:
            return _err(str(exc))
        except asyncio.CancelledError:
            raise
        except Exception as exc:  # noqa: BLE001
            _LOGGER.exception("接口处理失败: %s", request.path)
            return _err(f"内部错误: {exc}")

    return wrapped


# ---------------------------------------------------------------------------
# HTTP handlers
# ---------------------------------------------------------------------------
async def index(request: web.Request) -> web.StreamResponse:
    page = Path(__file__).resolve().parent / "web" / "assets" / "homecloud" / "index.html"
    if not page.is_file():
        return web.Response(text="UI missing", status=500)
    return web.FileResponse(page, headers={"Cache-Control": "no-store"})


async def trim_app_js(request: web.Request) -> web.StreamResponse:
    path = Path(__file__).resolve().parent / "web" / "trim-app.js"
    if not path.is_file():
        return web.Response(text="SDK missing", status=404)
    return web.FileResponse(
        path,
        headers={"Content-Type": "application/javascript; charset=utf-8",
                 "Cache-Control": "max-age=86400"},
    )


async def app_js(request: web.Request) -> web.StreamResponse:
    path = Path(__file__).resolve().parent / "web" / "app.js"
    if not path.is_file():
        return web.Response(text="UI script missing", status=404)
    return web.FileResponse(
        path,
        headers={"Content-Type": "application/javascript; charset=utf-8",
                 "Cache-Control": "no-store"},
    )


async def app_icon(request: web.Request) -> web.StreamResponse:
    path = Path(__file__).resolve().parent / "web" / "icon.png"
    if not path.is_file():
        return web.Response(text="icon missing", status=404)
    return web.FileResponse(
        path,
        headers={"Content-Type": "image/png", "Cache-Control": "max-age=86400"},
    )


def _login_pending_public(pending: dict[str, Any] | None) -> dict[str, Any] | None:
    if not isinstance(pending, dict):
        return None
    now = time.time()
    return {
        "user_code": str(pending.get("user_code") or ""),
        "verify_url": str(pending.get("verify_url") or ""),
        "full_url": str(pending.get("full_url") or ""),
        "expire_in": max(0, int(float(pending.get("deadline") or 0) - now)),
        "scan_expire_in": int(pending.get("scan_expire_in") or 0),
        "scan_remaining": max(0, int(float(pending.get("scan_expire_at") or 0) - now)),
        "interval": int(pending.get("interval") or 5),
    }


@_api_handler
async def api_status(request: web.Request) -> web.StreamResponse:
    state: State = request.app["state"]
    tokens = _read_json(state.tokens_path)
    logged_in = bool(isinstance(tokens, dict) and tokens.get("refresh_token"))
    claims = _id_token_claims(tokens.get("id_token")) if logged_in else {}
    avatar_url = str(claims.get("picture") or "")
    if urlparse(avatar_url).scheme not in ("http", "https"):
        avatar_url = ""
    return _json({
        "ok": True,
        "version": _VERSION,
        "logged_in": logged_in,
        "uid": _mask(tokens.get("uid", "")) if logged_in else "",
        "nickname": str(claims.get("nickname") or claims.get("display_name") or ""),
        "avatar_url": avatar_url,
        "device": state.selection_public(),
        "pending_login": bool(state.pending_login),
        "login": _login_pending_public(state.pending_login),
        "label": "家庭存储管家",
    })


@_api_handler
async def api_login_start(request: web.Request) -> web.StreamResponse:
    state: State = request.app["state"]
    async with state.pending_lock:
        assert state.http is not None
        try:
            code = await HuaweiCloudClient.async_request_device_code(state.http)
        except HuaweiCloudError as exc:
            return _err(f"申请登录设备码失败: {exc}")
        verify_url = str(
            code.get("verification_url") or code.get("verification_uri") or OAUTH_VERIFY_URL
        )
        user_code = str(code.get("user_code") or "")
        expire_in = int(code.get("expire_in") or code.get("expires_in") or 1800)
        scan_expire_in = int(code.get("scan_expire_in") or min(expire_in, 120))
        interval = max(3, int(code.get("interval") or 5))
        now = time.time()
        state.pending_login = {
            "device_code": str(code.get("device_code") or ""),
            "user_code": user_code,
            "verify_url": verify_url,
            "full_url": f"{verify_url}?user_code={user_code}",
            "deadline": now + expire_in,
            "expire_in": expire_in,
            "scan_expire_at": now + scan_expire_in,
            "scan_expire_in": scan_expire_in,
            "interval": interval,
            "started_at": int(now),
        }
        return _json({
            "ok": True,
            "status": "pending",
            "user_code": user_code,
            "verify_url": verify_url,
            "full_url": state.pending_login["full_url"],
            "expire_in": expire_in,
            "scan_expire_in": scan_expire_in,
            "scan_expire_at": state.pending_login["scan_expire_at"],
            "interval": interval,
            "login": _login_pending_public(state.pending_login),
        })


@_api_handler
async def api_login_status(request: web.Request) -> web.StreamResponse:
    state: State = request.app["state"]
    async with state.pending_lock:
        pending = state.pending_login
        if not pending:
            return _json({"ok": True, "status": "idle"})
        if time.time() > float(pending.get("deadline") or 0):
            state.pending_login = None
            return _json({"ok": False, "status": "expired", "error": "设备码已过期，请重新开始登录"})
        assert state.http is not None
        try:
            tokens = await HuaweiCloudClient.async_poll_device_code(
                state.http, str(pending.get("device_code") or "")
            )
        except HuaweiCloudError as exc:
            return _json({"ok": False, "status": "error", "error": str(exc)})
        if not tokens:
            return _json({
                "ok": True,
                "status": "pending",
                "expires_in": max(0, int(float(pending["deadline"]) - time.time())),
                "login": _login_pending_public(pending),
            })
        if not tokens.get("refresh_token"):
            return _json({
                "ok": False,
                "status": "error",
                "error": "华为没有返回 refresh_token，无法保存会话",
            })
        new_uid = decode_uid(tokens.get("id_token") or "") or ""
        old_tokens = _read_json(state.tokens_path)
        old_uid = str(old_tokens.get("uid") or "") if isinstance(old_tokens, dict) else ""
        data = {
            "access_token": tokens.get("access_token") or "",
            "refresh_token": tokens.get("refresh_token") or "",
            "id_token": tokens.get("id_token") or "",
            "uid": new_uid,
            "saved_at": int(time.time()),
        }
        _write_private_json(state.tokens_path, data)
        state.pending_login = None
        state.forget_device()
        if old_uid and new_uid and old_uid != new_uid:
            state.clear_account_state()
        return _json({"ok": True, "status": "authorized", "uid": _mask(new_uid)})


async def api_login_qr_svg(request: web.Request) -> web.StreamResponse:
    state: State = request.app["state"]
    pending = state.pending_login
    if not pending:
        raise web.HTTPNotFound(text="no pending login")
    if time.time() > float(pending.get("scan_expire_at") or 0):
        raise web.HTTPGone(text="login QR expired")
    url = str(pending.get("full_url") or "")
    if not url:
        raise web.HTTPGone(text="login QR unavailable")
    try:
        from qrcode import QRCode, constants as qr_constants  # noqa: PLC0415
    except ImportError:
        return web.Response(text="QR generator unavailable", status=500)
    qr = QRCode(
        version=None,
        error_correction=qr_constants.ERROR_CORRECT_M,
        box_size=1,
        border=4,
    )
    qr.add_data(url)
    qr.make(fit=True)
    matrix = qr.get_matrix()
    size = len(matrix)
    parts: list[str] = []
    for y, row in enumerate(matrix):
        x = 0
        width = len(row)
        while x < width:
            if not row[x]:
                x += 1
                continue
            start = x
            while x < width and row[x]:
                x += 1
            parts.append(f"M{start},{y}h{x - start}v1h{start - x}z")
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {size} {size}" '
        f'shape-rendering="crispEdges">'
        f'<rect width="{size}" height="{size}" fill="#ffffff"/>'
        f'<path d="{"".join(parts)}" fill="#111827"/>'
        f"</svg>"
    )
    return web.Response(
        text=svg,
        content_type="image/svg+xml",
        headers={"Cache-Control": "no-store"},
    )


@_api_handler
async def api_logout(request: web.Request) -> web.StreamResponse:
    state: State = request.app["state"]
    state.tokens_path.unlink(missing_ok=True)
    state.pending_login = None
    state.clear_account_state()
    return _json({"ok": True})


@_api_handler
async def api_devices(request: web.Request) -> web.StreamResponse:
    state: State = request.app["state"]
    tokens = state.load_tokens()
    uid = str(tokens.get("uid") or decode_uid(tokens.get("id_token") or "") or "")
    storage = await state.async_fetch_devices()
    selection = state.load_selection()
    if selection and str(selection.get("uid") or "") != uid:
        state.selection_path.unlink(missing_ok=True)
        selection = None
        state.forget_device()
    if selection:
        dev_id = str(selection.get("dev_id") or "")
        if not any(str(d.get("devId") or "") == dev_id for d in storage):
            state.selection_path.unlink(missing_ok=True)
            selection = None
            state.forget_device()
    if not selection and len(storage) == 1:
        try:
            await state.select_device(str(storage[0].get("devId") or ""))
        except ValueError:
            pass
        selection = state.load_selection()
    return _json({
        "ok": True,
        "devices": [state._device_public(d) for d in storage],
        "selected": str(selection.get("dev_id")) if selection else "",
        "uid": _mask(uid),
    })


@_api_handler
async def api_device_select(request: web.Request) -> web.StreamResponse:
    state: State = request.app["state"]
    body = await _body(request)
    dev_id = str(body.get("dev_id") or "").strip()
    if not dev_id:
        return _err("缺少 dev_id")
    selection = await state.select_device(dev_id)
    return _json({"ok": True, "device": state.selection_public(), "selection": selection})


@_api_handler
async def api_overview(request: web.Request) -> web.StreamResponse:
    state: State = request.app["state"]
    device = await state.get_device()
    client = device.client

    async def safe(coro: Any) -> tuple[Any, str | None]:
        try:
            return await coro, None
        except Exception as exc:  # noqa: BLE001
            return None, f"{type(exc).__name__}: {exc}"

    (
        (heartbeat, err_heartbeat),
        (device_info, err_info),
        (device_status, err_status),
        (disk, err_disk),
        (user_data, err_user_data),
        (usb, err_usb),
        (users, err_users),
        (albums0, err_albums0),
        (albums6, err_albums6),
        (online_state, err_online),
    ) = await asyncio.gather(
        safe(client.async_heartbeat()),
        safe(client.async_get_device_info()),
        safe(client.async_get_device_status()),
        safe(client.async_get_disk_info()),
        safe(client.async_get_user_data()),
        safe(client.async_get_usb_status()),
        safe(client.async_get_device_users()),
        safe(client.async_get_album_list(0)),
        safe(client.async_get_album_list(ALBUM_TYPE_USER)),
        safe(client.async_get_online_state()),
    )

    errors: list[dict[str, str]] = []
    for label, message in (
        ("heartbeat", err_heartbeat),
        ("device_info", err_info),
        ("device_status", err_status),
        ("disk", err_disk),
        ("user_data", err_user_data),
        ("usb", err_usb),
        ("device_users", err_users),
        ("albums", err_albums0 or err_albums6),
        ("online_state", err_online),
    ):
        if message:
            errors.append({"section": label, "error": message})

    info_body = _device_body(device_info)
    status_body = _device_body(device_status)
    total_kb = status_body.get("MemTotal")
    free_kb = status_body.get("MemFree")
    mem_total = int(total_kb) * 1024 if isinstance(total_kb, (int, float)) else None
    mem_free = int(free_kb) * 1024 if isinstance(free_kb, (int, float)) else None
    mem_used = max(mem_total - mem_free, 0) if mem_total is not None and mem_free is not None else None

    disk_info = disk if isinstance(disk, dict) else {}
    slot_list = disk_info.get("diskChangeInfo") or (
        (disk_info.get("disk") or {}).get("diskChangeInfo")
        if isinstance(disk_info.get("disk"), dict)
        else []
    )
    slots: list[dict[str, Any]] = []
    disk_total = 0
    disk_used = 0
    for slot in slot_list or []:
        if not isinstance(slot, dict):
            continue
        total = _mb_to_bytes(slot.get("totalSize")) or 0
        used = _mb_to_bytes(slot.get("usedSize")) or 0
        exists = bool(slot.get("isExist"))
        if exists:
            disk_total += total
            disk_used += used
        slots.append({
            "slot": slot.get("slot"),
            "exists": exists,
            "serial": slot.get("sn") or "",
            "total_bytes": total if exists else 0,
            "used_bytes": used if exists else 0,
            "available_state": slot.get("availableState"),
        })

    usage = user_data if isinstance(user_data, dict) else {}
    account_used = _mb_to_bytes(usage.get("usedSize"))
    account_total = _mb_to_bytes(usage.get("totalSize"))
    usage_dict = {
        "used_bytes": account_used,
        "total_bytes": account_total,
        "sys_bytes": _mb_to_bytes(usage.get("sysUsage")),
        "user_bytes": _mb_to_bytes(usage.get("userUsage")),
        "public_bytes": _mb_to_bytes(usage.get("publicUsage")),
        "members_bytes": _mb_to_bytes(usage.get("membersUsage")),
    }
    usage_percent = (
        round(disk_used / disk_total * 100, 1) if disk_total > 0 else None
    )

    usb_info = usb if isinstance(usb, dict) else {}
    users_out: list[dict[str, Any]] = []
    if isinstance(users, list):
        for user in users:
            if not isinstance(user, dict):
                continue
            users_out.append({
                "nick": str(user.get("nick") or user.get("name") or "家庭成员"),
                "level": user.get("level"),
                "is_admin": int(user.get("level") or 0) == 1,
                "state": user.get("state"),
                "usage_bytes": _mb_to_bytes(user.get("usage")),
            })

    albums_a = albums0 if isinstance(albums0, list) else []
    albums_b = albums6 if isinstance(albums6, list) else []
    firmware = online_state if isinstance(online_state, dict) else {}

    return _json({
        "ok": True,
        "online": bool(heartbeat) if heartbeat is not None else None,
        "device": {
            "name": info_body.get("FriendlyName") or info_body.get("DeviceName") or device.name,
            "model": info_body.get("DeviceName") or "",
            "software_version": info_body.get("SoftwareVersion") or "",
            "serial": _mask(info_body.get("SerialNumber")),
            "cpu": info_body.get("CpuName") or "",
            "cpu_cores": info_body.get("CpuCores"),
            "frequency_mhz": (
                int(info_body.get("Frequency") or 0) // 1_000
                if info_body.get("Frequency")
                else None
            ),
        },
        "status": {
            "cpu_usage": status_body.get("Cpuusage"),
            "cpu_temp": status_body.get("Cputemp"),
            "mem_total_bytes": mem_total,
            "mem_free_bytes": mem_free,
            "mem_used_bytes": mem_used,
        },
        "storage": {
            "total_bytes": disk_total,
            "used_bytes": disk_used,
            "free_bytes": max(disk_total - disk_used, 0),
            "usage_percent": usage_percent,
            "slots": slots,
        },
        "account_usage": usage_dict,
        "usb": {
            "connected": bool(usb_info.get("status")),
            "count": len(usb_info.get("info") or []),
            "items": usb_info.get("info") or [],
            "mount_path": usb_info.get("mountPath") or "",
        },
        "users": users_out,
        "albums": _album_counts(albums_a, albums_b),
        "firmware": {
            "version": firmware.get("Version") or "",
            "update_state": firmware.get("UpdateState"),
            "current_upgrade_time": firmware.get("CurrentUpgradeTime") or "",
        },
        "errors": errors,
    })


@_api_handler
async def api_albums(request: web.Request) -> web.StreamResponse:
    state: State = request.app["state"]
    device = await state.get_device()
    client = device.client
    albums0 = await client.async_get_album_list(0)
    albums6 = await client.async_get_album_list(ALBUM_TYPE_USER)

    grouped: dict[int, list[dict[str, Any]]] = {}
    seen: set[tuple[int, int]] = set()
    for default_type, items in ((0, albums0), (ALBUM_TYPE_USER, albums6)):
        for album in items or []:
            if not isinstance(album, dict):
                continue
            summary = _album_summary(album, default_type)
            if not summary["id"]:
                continue
            key = (summary["type"], summary["id"])
            if key in seen:
                continue
            seen.add(key)
            grouped.setdefault(summary["type"], []).append(summary)

    known_types = {album_type for _, _, types in _ALBUM_GROUPS for album_type in types}
    groups: list[dict[str, Any]] = []
    for key, title, types in _ALBUM_GROUPS:
        albums: list[dict[str, Any]] = []
        for album_type in types:
            albums.extend(grouped.get(album_type, []))
        if albums:
            albums.sort(key=lambda a: (-int(a.get("count") or 0), str(a.get("name") or "")))
            groups.append({"key": key, "title": title, "albums": albums})
    leftovers: list[dict[str, Any]] = []
    for album_type, albums in grouped.items():
        if album_type not in known_types:
            leftovers.extend(albums)
    if leftovers:
        leftovers.sort(key=lambda a: (-int(a.get("count") or 0), str(a.get("name") or "")))
        groups.append({"key": "other", "title": "其他相册", "albums": leftovers})

    return _json({
        "ok": True,
        "groups": groups,
        "counts": _album_counts(
            albums0 if isinstance(albums0, list) else [],
            albums6 if isinstance(albums6, list) else [],
        ),
    })


@_api_handler
async def api_album_photos(request: web.Request) -> web.StreamResponse:
    state: State = request.app["state"]
    device = await state.get_device()
    try:
        album_id = int(request.query.get("album_id") or 0)
        album_type = int(request.query.get("album_type") or 0)
        last_cre_time = int(request.query.get("last_cre_time") or 0)
        last_row_id = int(request.query.get("last_row_id") or 0)
        num = int(request.query.get("num") or 100)
    except ValueError as exc:
        raise ValueError("相册分页参数无效") from exc
    # "最近删除" is albumId=-1 / albumType=7; only zero means missing here.
    if album_id == 0 or num <= 0:
        raise ValueError("缺少 album_id 或相册类型")
    num = min(num, 500)
    result = await device.client.async_get_album_photos(
        album_id,
        album_type,
        device.dev_id,
        last_cre_time=last_cre_time,
        last_row_id=last_row_id,
        num=num,
    )
    photos = [
        _photo_public(photo)
        for photo in (result.get("photos") or [])
        if isinstance(photo, dict)
    ]
    return _json({
        "ok": True,
        "count": len(photos),
        "photos": photos,
        "next": {
            "last_cre_time": int(result.get("lastCreTime") or 0),
            "last_row_id": int(result.get("lastRowId") or 0),
        },
    })


@_api_handler
async def api_photo_trash(request: web.Request) -> web.StreamResponse:
    state: State = request.app["state"]
    try:
        offset = int(request.query.get("offset") or 0)
        num = int(request.query.get("num") or 100)
    except ValueError as exc:
        raise ValueError("分页参数无效") from exc
    offset = max(0, offset)
    num = max(1, min(100, num))
    device = await state.get_device()
    items = await device.client.async_query_bin(offset=offset, num=num)
    if not isinstance(items, list):
        items = []
    photos = [
        _photo_public(item)
        for item in items
        if isinstance(item, dict)
    ]
    return _json({
        "ok": True,
        "photos": photos,
        "count": len(photos),
        "offset": offset,
        "next_offset": offset + len(items),
        "has_more": len(items) >= num,
    })


@_api_handler
async def api_photo_trash_recover(request: web.Request) -> web.StreamResponse:
    state: State = request.app["state"]
    body = await _body(request)
    raw_ids = body.get("file_ids")
    if not isinstance(raw_ids, list) or not raw_ids:
        raise ValueError("缺少要恢复的照片 file_ids")
    try:
        file_ids = [int(value) for value in raw_ids]
    except (TypeError, ValueError) as exc:
        raise ValueError("file_ids 必须是照片的 fileId 列表") from exc
    device = await state.get_device()
    result = await device.client.async_recover_media(file_ids)
    return _json({"ok": True, "file_ids": file_ids, "result": result})


@_api_handler
async def api_photo_delete(request: web.Request) -> web.StreamResponse:
    state: State = request.app["state"]
    body = await _body(request)
    raw_ids = body.get("file_ids")
    if not isinstance(raw_ids, list) or not raw_ids:
        raise ValueError("缺少要删除的照片 file_ids")
    try:
        file_ids = [int(value) for value in raw_ids]
    except (TypeError, ValueError) as exc:
        raise ValueError("file_ids 必须是照片的 fileId 列表") from exc
    device = await state.get_device()
    result = await device.client.async_delete_media(file_ids)
    return _json({"ok": True, "file_ids": file_ids, "result": result})


async def api_media(request: web.Request) -> web.StreamResponse:
    """Proxy an album/file-space image through the authenticated device session."""
    state: State = request.app["state"]
    path = request.query.get("path") or ""
    if (
        not isinstance(path, str)
        or not path.startswith("/")
        or not path.startswith(("/picture/", "/file/"))
        or any(segment == ".." for segment in path.split("/"))
    ):
        raise web.HTTPBadRequest(text="invalid media path")
    try:
        device = await state.get_device()
    except Exception as exc:  # noqa: BLE001
        _LOGGER.info("取图时无法获取设备会话: %s", exc)
        return web.Response(text="device session unavailable", status=502)
    image: bytes | None = None
    try:
        for category in ("", "public"):
            image = await device.client.async_fetch_image(path, category=category)
            if image:
                break
    except Exception as exc:  # noqa: BLE001
        _LOGGER.info("取图失败 %s: %s", path, exc)
        return web.Response(text="media fetch failed", status=502)
    if not image:
        raise web.HTTPNotFound()
    headers = {"Cache-Control": "private, max-age=3600"}
    if request.query.get("download") == "1":
        filename = _media_filename(path)
        headers["Content-Disposition"] = (
            f'attachment; filename="media"; filename*=UTF-8\'\'{quote(filename)}'
        )
    return web.Response(body=image, content_type=_media_content_type(path), headers=headers)


@_api_handler
async def api_raw_preview(request: web.Request) -> web.StreamResponse:
    """Decode a DNG raw file into a small JPEG/PNG preview for the browser."""
    state: State = request.app["state"]
    path = str(request.query.get("path") or "")
    if (
        not path.startswith(("/file/", "/picture/"))
        or any(segment == ".." for segment in path.split("/"))
        or not _is_raw_image_name(path)
    ):
        raise ValueError("仅支持 DNG 原始文件的预览")
    category = str(request.query.get("category") or "user")
    if category not in ("user", "public"):
        raise ValueError("category 必须是 user 或 public")
    device = await state.get_device()
    raw_data: bytes | None = None
    if path.startswith("/picture/"):
        for cat in ("", "public"):
            raw_data = await device.client.async_fetch_image(path, category=cat)
            if raw_data:
                break
    else:
        chunks: list[bytes] = []
        async for chunk in transfer.download_stream(device.client, path, category=category):
            chunks.append(chunk)
        raw_data = b"".join(chunks)
    if not raw_data:
        raise ValueError("未能从设备读取 DNG 原始文件")
    preview, mime = await asyncio.to_thread(_decode_dng_preview, raw_data)
    return web.Response(
        body=preview,
        content_type=mime,
        headers={"Cache-Control": "private, max-age=600"},
    )


@_api_handler
async def api_files(request: web.Request) -> web.StreamResponse:
    state: State = request.app["state"]
    path = _safe_remote_path(request.query.get("path") or "/file/", want_dir=True)
    category = str(request.query.get("category") or "user")
    if category not in ("user", "public"):
        raise ValueError("category 必须是 user 或 public")
    try:
        limit = int(request.query.get("limit") or _MAX_LIMIT)
        offset = int(request.query.get("offset") or 0)
    except ValueError as exc:
        raise ValueError("分页参数无效") from exc
    limit = max(1, min(_MAX_LIMIT, limit))
    offset = max(0, offset)
    device = await state.get_device()
    result = await device.client.async_list_files(
        path, offset=offset, limit=limit, category=category
    )
    rows = result.get("files") or []
    out: list[dict[str, Any]] = []
    for item in rows:
        if not isinstance(item, dict):
            continue
        name = item.get("name")
        if not isinstance(name, str) or not name:
            continue
        is_dir = item.get("type") != 8
        out.append({
            "name": name,
            "path": path + name + ("/" if is_dir else ""),
            "is_dir": is_dir,
            "size": item.get("size"),
            "mtime": item.get("mtime"),
            "type": item.get("type"),
            "id": item.get("id"),
            "fid": item.get("fid"),
            "mime": item.get("mime") or "",
            "thumb": item.get("thumb") or "",
        })
    count = result.get("count")
    return _json({
        "ok": True,
        "path": path,
        "category": category,
        "items": out,
        "count": count,
        "has_more": len(rows) >= limit,
    })


@_api_handler
async def api_mkdir(request: web.Request) -> web.StreamResponse:
    state: State = request.app["state"]
    body = await _body(request)
    path = _safe_remote_path(body.get("path"), want_dir=True)
    category = str(body.get("category") or "user")
    if category not in ("user", "public"):
        raise ValueError("category 必须是 user 或 public")
    device = await state.get_device()
    ok = await transfer.ensure_dir(device.client, path, category=category)
    if not ok:
        raise ValueError(f"创建目录失败: {path}")
    return _json({"ok": True, "path": path, "category": category})


@_api_handler
async def api_file_rename(request: web.Request) -> web.StreamResponse:
    state: State = request.app["state"]
    body = await _body(request)
    old_raw = body.get("old_path")
    new_raw = body.get("new_path")
    if not isinstance(old_raw, str) or not isinstance(new_raw, str):
        raise ValueError("缺少 old_path 或 new_path")
    category = str(body.get("category") or "user")
    if category not in ("user", "public"):
        raise ValueError("category 必须是 user 或 public")
    is_dir = body.get("is_dir")
    if is_dir is None:
        is_dir = old_raw.strip().endswith("/")
    old_path = _safe_remote_path(old_raw, want_dir=bool(is_dir))
    new_path = _safe_remote_path(new_raw, want_dir=bool(is_dir))
    device = await state.get_device()
    result = await device.client.async_rename(
        old_path, new_path, category=category
    )
    return _json({
        "ok": True,
        "old_path": old_path,
        "new_path": new_path,
        "category": category,
        "result": result,
    })


@_api_handler
async def api_file_delete(request: web.Request) -> web.StreamResponse:
    state: State = request.app["state"]
    body = await _body(request)
    raw_paths = body.get("paths")
    if isinstance(raw_paths, str):
        raw_paths = [raw_paths]
    if not isinstance(raw_paths, list) or not raw_paths:
        raise ValueError("缺少要删除的路径")
    category = str(body.get("category") or "user")
    if category not in ("user", "public"):
        raise ValueError("category 必须是 user 或 public")
    skip_recycle = bool(body.get("skip_recycle"))
    if skip_recycle and body.get("confirm") != "PERMANENT_DELETE":
        raise ValueError('永久删除需要 confirm="PERMANENT_DELETE"')
    paths = [_safe_remote_any(path) for path in raw_paths]
    device = await state.get_device()
    result = await device.client.async_delete_paths(
        paths,
        device.dev_id,
        to_recycle=not skip_recycle,
        category=category,
    )
    return _json({
        "ok": True,
        "paths": paths,
        "to_recycle": not skip_recycle,
        "result": result,
    })


@_api_handler
async def api_file_search(request: web.Request) -> web.StreamResponse:
    state: State = request.app["state"]
    keyword = str(request.query.get("q") or request.query.get("query") or "").strip()
    if not keyword:
        raise ValueError("请输入搜索关键字")
    category = str(request.query.get("category") or "user")
    if category not in ("user", "public"):
        raise ValueError("category 必须是 user 或 public")
    try:
        limit = int(request.query.get("limit") or 50)
        offset = int(request.query.get("offset") or 0)
    except ValueError as exc:
        raise ValueError("分页参数无效") from exc
    limit = max(1, min(200, limit))
    offset = max(0, offset)
    device = await state.get_device()
    data = await device.client.async_search_files(
        keyword, category=category, limit=limit, offset=offset
    )
    return _json({
        "ok": True,
        "query": keyword,
        "category": category,
        "data": data,
    })


@_api_handler
async def api_file_recent(request: web.Request) -> web.StreamResponse:
    state: State = request.app["state"]
    try:
        offset = int(request.query.get("offset") or 0)
        limit = int(request.query.get("limit") or 50)
    except ValueError as exc:
        raise ValueError("分页参数无效") from exc
    limit = max(1, min(200, limit))
    offset = max(0, offset)
    device = await state.get_device()
    data = await device.client.async_get_recent_files(offset=offset, limit=limit)
    return _json({"ok": True, "offset": offset, "limit": limit, "data": data})


@_api_handler
async def api_recycle_list(request: web.Request) -> web.StreamResponse:
    state: State = request.app["state"]
    category = str(request.query.get("category") or "user")
    if category not in ("user", "public"):
        raise ValueError("category 必须是 user 或 public")
    try:
        limit = int(request.query.get("limit") or 100)
        offset = int(request.query.get("offset") or 0)
    except ValueError as exc:
        raise ValueError("分页参数无效") from exc
    limit = max(1, min(500, limit))
    offset = max(0, offset)
    device = await state.get_device()
    items = await device.client.async_list_recycle(
        category=category, limit=limit, offset=offset
    )
    out = []
    for item in items:
        if not isinstance(item, dict):
            continue
        out.append({
            "rid": str(item.get("rid") or item.get("id") or ""),
            "name": item.get("name") or item.get("fileName") or "",
            "path": item.get("path") or "",
            "mtime": item.get("dtime") or item.get("deleteTime") or 0,
            "type": item.get("type"),
        })
    return _json({
        "ok": True,
        "category": category,
        "items": out,
        "count": len(out),
    })


@_api_handler
async def api_recycle_recover(request: web.Request) -> web.StreamResponse:
    state: State = request.app["state"]
    body = await _body(request)
    rid = body.get("rid")
    if rid in (None, ""):
        raise ValueError("缺少回收站条目 rid")
    category = str(body.get("category") or "user")
    if category not in ("user", "public"):
        raise ValueError("category 必须是 user 或 public")
    name = str(body.get("name") or "")
    try:
        item_type = int(body.get("item_type") or 4)
    except (TypeError, ValueError) as exc:
        raise ValueError("item_type 无效") from exc
    device = await state.get_device()
    result = await device.client.async_recycle_recover(
        rid,
        name=name,
        device_id=device.dev_id,
        category=category,
        item_type=item_type,
    )
    return _json({
        "ok": True,
        "rid": rid,
        "name": name,
        "category": category,
        "result": result,
    })


@_api_handler
async def api_recycle_clear(request: web.Request) -> web.StreamResponse:
    state: State = request.app["state"]
    body = await _body(request)
    category = str(body.get("category") or "user")
    if category not in ("user", "public"):
        raise ValueError("category 必须是 user 或 public")
    device = await state.get_device()
    items = await device.client.async_list_recycle(category=category, limit=1, offset=0)
    if not isinstance(items, list) or not items:
        return _json({"ok": True, "cleared": 0, "category": category})
    first = items[0] if isinstance(items[0], dict) else {}
    rid = str(first.get("rid") or first.get("id") or "")
    if not rid:
        raise ValueError("回收站条目缺少 rid，无法清空")
    result = await device.client.async_recycle_operate("clear", [rid], category=category)
    return _json({"ok": True, "cleared": 1, "category": category, "result": result})


@_api_handler
async def api_download(request: web.Request) -> web.StreamResponse:
    state: State = request.app["state"]
    path = _safe_remote_path(request.query.get("path"), want_dir=False)
    category = str(request.query.get("category") or "user")
    if category not in ("user", "public"):
        raise ValueError("category 必须是 user 或 public")
    device = await state.get_device()
    await device.client.async_ensure_fresh_credentials()
    generator = transfer.download_stream(device.client, path, category=category)
    try:
        first = await generator.__anext__()
        empty = False
    except StopAsyncIteration:
        first = b""
        empty = True
    filename = path.rsplit("/", 1)[-1] or "download"
    mime, _ = mimetypes.guess_type(filename)
    headers = {
        "Content-Type": mime or "application/octet-stream",
        "Content-Disposition": (
            f'attachment; filename="download"; filename*=UTF-8\'\'{quote(filename)}'
        ),
        "Cache-Control": "no-store",
    }
    response = web.StreamResponse(status=200, headers=headers)
    await response.prepare(request)
    if not empty:
        await response.write(first)
        async for chunk in generator:
            await response.write(chunk)
    await response.write_eof()
    return response


@_api_handler
async def api_upload(request: web.Request) -> web.StreamResponse:
    state: State = request.app["state"]
    path = _safe_remote_path(request.query.get("dest_path"), want_dir=False)
    category = str(request.query.get("category") or "user")
    if category not in ("user", "public"):
        raise ValueError("category 必须是 user 或 public")
    size_raw = request.headers.get("X-File-Size") or request.content_length
    if size_raw is None:
        raise ValueError("缺少文件大小")
    try:
        total_size = int(size_raw)
    except (TypeError, ValueError) as exc:
        raise ValueError("文件大小无效") from exc
    if total_size < 0:
        raise ValueError("文件大小无效")
    device = await state.get_device()
    if total_size == 0:
        async with state.upload_lock:
            await device.client.async_upload_file(
                path, b"", device.dev_id, category=category
            )
        return _json({"ok": True, "path": path, "bytes": 0})

    async def chunks() -> AsyncIterator[bytes]:
        async for chunk in request.content.iter_chunked(_UPLOAD_CHUNK):
            if chunk:
                yield chunk

    mtime_raw = request.headers.get("X-File-Mtime")
    try:
        mtime_ms = int(mtime_raw) if mtime_raw else int(time.time() * 1000)
    except ValueError:
        mtime_ms = int(time.time() * 1000)
    async with state.upload_lock:
        common = transfer.CHUNK_SIZE
        # upload_stream accepts the chunk size as a keyword; keep the setting
        # explicit so the server and sync engine use the same block size.
        result = await transfer.upload_stream(
            device.client,
            path,
            total_size,
            chunks(),
            device_id=device.dev_id,
            category=category,
            chunk_size=common,
            mtime_ms=mtime_ms,
        )
    return _json({"ok": True, "path": path, "bytes": total_size, "result": result})


@_api_handler
async def api_sync_jobs(request: web.Request) -> web.StreamResponse:
    state: State = request.app["state"]
    return _json({"ok": True, "jobs": state.sync.list_jobs()})


@_api_handler
async def api_sync_save(request: web.Request) -> web.StreamResponse:
    state: State = request.app["state"]
    body = await _body(request)
    job = state.sync.save_job(body)
    return _json({"ok": True, "job": next(j for j in state.sync.list_jobs() if j["id"] == job["id"])})


@_api_handler
async def api_sync_delete(request: web.Request) -> web.StreamResponse:
    state: State = request.app["state"]
    body = await _body(request)
    job_id = str(body.get("id") or "")
    state.sync.delete_job(job_id)
    return _json({"ok": True})


@_api_handler
async def api_sync_toggle(request: web.Request) -> web.StreamResponse:
    state: State = request.app["state"]
    body = await _body(request)
    job_id = str(body.get("id") or "")
    enabled = body.get("enabled", True)
    if isinstance(enabled, str):
        enabled = enabled.strip().lower() not in ("", "0", "false", "no", "off")
    state.sync.set_enabled(job_id, bool(enabled))
    return _json({"ok": True})


@_api_handler
async def api_sync_run(request: web.Request) -> web.StreamResponse:
    state: State = request.app["state"]
    body = await _body(request)
    job_id = str(body.get("id") or "")
    if not state.sync.start_job(job_id):
        return _err("已有同步任务正在运行，请等待完成", code="sync_busy")
    return _json({"ok": True})


# ---------------------------------------------------------------------------
# Application wiring
# ---------------------------------------------------------------------------
async def _on_startup(app: web.Application) -> None:
    state: State = app["state"]
    state.http = aiohttp.ClientSession(
        connector=aiohttp.TCPConnector(ssl=False, limit=24)
    )
    state.sync.start()


async def _on_cleanup(app: web.Application) -> None:
    state: State = app["state"]
    await state.sync.stop()
    if state.http is not None:
        await state.http.close()


def create_app(data_dir: Path) -> web.Application:
    # The upload endpoint uses raw request streaming; do not let aiohttp's
    # default one-megabyte client limit apply to that body.
    app = web.Application(
        client_max_size=1024 ** 4,
        middlewares=[access_auth_middleware],
    )
    app["state"] = State(data_dir)
    app.on_startup.append(_on_startup)
    app.on_cleanup.append(_on_cleanup)
    app.router.add_get("/", index)
    app.router.add_get("/trim-app.js", trim_app_js)
    app.router.add_get("/app.js", app_js)
    app.router.add_get("/icon.png", app_icon)
    app.router.add_get("/favicon.ico", app_icon)
    app.router.add_static(
        "/assets/",
        Path(__file__).resolve().parent / "web" / "assets",
        name="web_assets",
    )
    app.router.add_get("/api/status", api_status)
    app.router.add_get("/api/auth/status", api_auth_status)
    app.router.add_post("/api/auth/setup", api_auth_setup)
    app.router.add_post("/api/auth/login", api_auth_login)
    app.router.add_post("/api/auth/logout", api_auth_logout)
    app.router.add_post("/api/auth/password", api_auth_password)
    app.router.add_post("/api/login/start", api_login_start)
    app.router.add_get("/api/login/status", api_login_status)
    app.router.add_get("/api/login/qr.svg", api_login_qr_svg)
    app.router.add_post("/api/logout", api_logout)
    app.router.add_get("/api/devices", api_devices)
    app.router.add_post("/api/device/select", api_device_select)
    app.router.add_get("/api/overview", api_overview)
    app.router.add_get("/api/albums", api_albums)
    app.router.add_get("/api/album/photos", api_album_photos)
    app.router.add_get("/api/photo-trash", api_photo_trash)
    app.router.add_post("/api/photo-trash/recover", api_photo_trash_recover)
    app.router.add_post("/api/photo/delete", api_photo_delete)
    app.router.add_get("/api/media", api_media)
    app.router.add_get("/api/raw-preview", api_raw_preview)
    app.router.add_get("/api/files", api_files)
    app.router.add_post("/api/files/mkdir", api_mkdir)
    app.router.add_post("/api/files/rename", api_file_rename)
    app.router.add_post("/api/files/delete", api_file_delete)
    app.router.add_get("/api/files/search", api_file_search)
    app.router.add_get("/api/files/recent", api_file_recent)
    app.router.add_get("/api/recycle", api_recycle_list)
    app.router.add_post("/api/recycle/recover", api_recycle_recover)
    app.router.add_post("/api/recycle/clear", api_recycle_clear)
    app.router.add_get("/api/files/download", api_download)
    app.router.add_post("/api/files/upload", api_upload)
    app.router.add_get("/api/sync/jobs", api_sync_jobs)
    app.router.add_post("/api/sync/jobs/save", api_sync_save)
    app.router.add_post("/api/sync/jobs/delete", api_sync_delete)
    app.router.add_post("/api/sync/jobs/toggle", api_sync_toggle)
    app.router.add_post("/api/sync/jobs/run", api_sync_run)
    return app


def main(argv: list[str] | None = None) -> None:
    parser = argparse.ArgumentParser(description="MemoSync native fnOS service")
    parser.add_argument("--host", default="0.0.0.0")
    parser.add_argument("--port", type=int, default=18080)
    parser.add_argument("--data-dir", type=Path, required=True)
    args = parser.parse_args(argv)
    args.data_dir.mkdir(parents=True, exist_ok=True)
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s %(levelname)s %(name)s: %(message)s",
    )
    web.run_app(
        create_app(args.data_dir),
        host=args.host,
        port=args.port,
        print=lambda *a, **k: None,
    )


if __name__ == "__main__":
    main()
