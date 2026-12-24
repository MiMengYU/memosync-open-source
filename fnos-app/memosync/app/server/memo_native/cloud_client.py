"""Independent cloud client for Huawei Home Storage.

Implements the OAuth device-code flow, SmartHome message-center discovery and
the MQTT startService credential exchange used by the fnOS app.  The LAN device
client lives in ``local_device.py``; account-login/auth code remains in the
xiasi0-derived ``api/auth`` modules.
"""
from __future__ import annotations

import asyncio
import base64
import json
import logging
import os
import ssl
import threading
import time
import uuid
from collections.abc import Awaitable, Callable
from typing import Any

import aiohttp
from cryptography import x509
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec
from cryptography.hazmat.primitives.ciphers import Cipher, algorithms, modes

try:
    import paho.mqtt.client as mqtt

    try:
        from paho.mqtt.enums import CallbackAPIVersion

        _PAHO_KWARGS: dict[str, Any] = {"callback_api_version": CallbackAPIVersion.VERSION1}
    except Exception:
        _PAHO_KWARGS = {}
    _PAHO_AVAILABLE = True
except Exception:  # pragma: no cover
    mqtt = None  # type: ignore[assignment]
    _PAHO_KWARGS = {}
    _PAHO_AVAILABLE = False

from .const import (
    API_CLOUD_DEVICES,
    API_CLOUD_LOGIN,
    CLOUD_APP,
    CLOUD_CURVE,
    CLOUD_PROD_ID,
    MQTT_CMD_TOPIC,
    MQTT_DEFAULT_TOPIC,
    MQTT_HOST,
    MQTT_PORT,
    MQTT_TIMEOUT,
    OAUTH_CLIENT_ID,
    OAUTH_CLIENT_SECRET,
    OAUTH_DEVICE_CODE_URL,
    OAUTH_SCOPE,
    OAUTH_TOKEN_URL,
    OAUTH_UA,
    REQUEST_TIMEOUT,
    SMARTHOME_BASE,
)

_LOGGER = logging.getLogger("memo_native.cloud_client")
_PENDING_ERRORS = {"authorization_pending", "slow_down", "authorization_waiting"}
_PENDING_SUB_ERRORS = {20411, "20411"}
_TOKEN_TTL = 1800.0


class HuaweiCloudError(Exception):
    """Cloud request or credential error."""


class HuaweiCloudAuthError(HuaweiCloudError):
    """OAuth/refresh token was rejected."""


class DeviceCredentials:
    """Device-local session credentials returned by startService."""

    __slots__ = (
        "token",
        "session",
        "data_token",
        "data_session",
        "https_url",
        "data_https_url",
        "cloud_dev_id",
        "user",
        "raw",
        "obtained_at",
    )

    def __init__(self, data: dict[str, Any]) -> None:
        self.token: str = data.get("token") or ""
        self.session: str = data.get("session") or ""
        self.data_token: str = data.get("dataToken") or ""
        self.data_session: str = data.get("dataSession") or ""
        self.https_url: str = (data.get("httpsUrl") or "").rstrip("/")
        self.data_https_url: str = (data.get("dataHttpsUrl") or "").rstrip("/")
        self.cloud_dev_id: str = data.get("devId") or ""
        self.user: str = data.get("user") or ""
        self.raw: dict[str, Any] = data
        self.obtained_at: float = time.time()

    @property
    def is_complete(self) -> bool:
        return bool(self.token and self.session)

    def to_dict(self) -> dict[str, Any]:
        return {
            "cloud_dev_id": self.cloud_dev_id,
            "user": self.user,
            "https_url": self.https_url,
            "data_https_url": self.data_https_url,
            "obtained_at": self.obtained_at,
        }


def decode_uid(id_token: str) -> str | None:
    try:
        payload = id_token.split(".")[1]
        payload += "=" * (-len(payload) % 4)
        return json.loads(base64.urlsafe_b64decode(payload)).get("uid")
    except Exception:
        return None


def _err_text(err: BaseException) -> str:
    return f"{type(err).__name__}: {err}"[:200]


def _is_authorization_pending(payload: Any) -> bool:
    """Return True while the user has not finished scanning/approving yet."""
    if not isinstance(payload, dict):
        return False
    if str(payload.get("error") or "").lower() in _PENDING_ERRORS:
        return True
    if payload.get("sub_error") in _PENDING_SUB_ERRORS:
        return True
    for key in ("error", "error_description", "sub_error", "error_code"):
        text = str(payload.get(key) or "").lower()
        if "not scan" in text or "pending" in text or "waiting" in text:
            return True
    return False


def _ssl_context() -> ssl.SSLContext:
    try:
        import certifi

        return ssl.create_default_context(cafile=certifi.where())
    except Exception:
        return ssl.create_default_context()


def _aes_ctr_plaintext(key: bytes, blob: bytes) -> bytes:
    """Decrypt the device's nonce(12)||ciphertext||tag(16) blob."""
    nonce, rest = blob[:12], blob[12:]
    ciphertext = rest[:-16]

    def block(data: bytes) -> bytes:
        enc = Cipher(algorithms.AES(key), modes.ECB()).encryptor()
        return enc.update(data) + enc.finalize()

    counter = int.from_bytes(nonce + b"\x00\x00\x00\x01", "big")
    stream = bytearray()
    while len(stream) < len(ciphertext):
        counter = (counter + 1) & ((1 << 128) - 1)
        stream.extend(block(counter.to_bytes(16, "big")))
    return bytes(a ^ b for a, b in zip(ciphertext, stream))


def decrypt_credentials(private_key: ec.EllipticCurvePrivateKey, chain_pem: str, encrypted_hex: str) -> dict[str, Any]:
    leaf = x509.load_pem_x509_certificate(chain_pem.encode("utf-8"))
    key = private_key.exchange(ec.ECDH(), leaf.public_key())
    plain = _aes_ctr_plaintext(key, bytes.fromhex(encrypted_hex)).decode("utf-8", "replace")
    start = plain.find("{")
    if start < 0:
        raise HuaweiCloudError("startService 解密结果不是 JSON")
    try:
        value, _ = json.JSONDecoder().raw_decode(plain[start:])
    except json.JSONDecodeError as err:
        raise HuaweiCloudError(f"startService 解密 JSON 解析失败: {_err_text(err)}") from err
    if not isinstance(value, dict):
        raise HuaweiCloudError("startService 解密结果不是对象")
    return value


def start_service_blocking(
    *,
    access_token: str,
    uid: str,
    mqtt_client_id: str | None,
    mqtt_topic: str,
    cloud_dev_id: str,
    dev_mac: str,
    product: str,
    timeout: int = MQTT_TIMEOUT,
) -> dict[str, Any]:
    """Publish startService over Huawei MQTT and decrypt the device response."""
    if not _PAHO_AVAILABLE:
        raise HuaweiCloudError("缺少 paho-mqtt 依赖")
    private_key = ec.generate_private_key(ec.SECP256R1())
    public_pem = private_key.public_key().public_bytes(
        serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo
    ).decode("ascii")
    key_id = "memospace_" + os.urandom(32).hex()
    payload = {
        "body": {
            "app": CLOUD_APP,
            "curve": CLOUD_CURVE,
            "device": dev_mac,
            "filter": "",
            "keyid": key_id,
            "matchId": uuid.uuid4().hex.upper() + str(int(time.time())),
            "product": product,
            "pubKey": public_pem,
            "reserved": "",
        },
        "header": {
            "accessToken": access_token,
            "from": f"/users/{uid}",
            "method": "POST",
            "mode": "ACK",
            "requestId": str(uuid.uuid4()).upper(),
            "timestamp": time.strftime("%Y%m%dT%H%M%SZ", time.gmtime()),
            "to": f"/devices/{cloud_dev_id}/services/startService",
        },
    }
    result: dict[str, Any] = {}
    done = threading.Event()

    def on_connect(client, userdata, flags, rc):  # noqa: ANN001
        if rc == 0:
            client.subscribe(mqtt_topic, qos=1)

    def on_message(client, userdata, msg):  # noqa: ANN001
        try:
            body = json.loads(msg.payload.decode("utf-8", "replace")).get("body", {})
        except Exception:
            return
        if isinstance(body, dict) and body.get("devId") == cloud_dev_id and "services" in body:
            result["data"] = body
            done.set()

    client = mqtt.Client(client_id=mqtt_client_id, **_PAHO_KWARGS)
    client.username_pw_set(uid, access_token)
    client.tls_set_context(_ssl_context())
    client.on_connect = on_connect
    client.on_message = on_message
    client.connect(MQTT_HOST, MQTT_PORT, 60)
    client.loop_start()
    try:
        for _ in range(50):
            if client.is_connected():
                break
            time.sleep(0.2)
        client.publish(MQTT_CMD_TOPIC, json.dumps(payload), qos=1)
        if not done.wait(timeout):
            raise HuaweiCloudError("MQTT 未收到设备 startService 响应（超时）")
    finally:
        try:
            client.loop_stop()
            client.disconnect()
        except Exception:
            pass

    body = result.get("data") or {}
    services = body.get("services") or []
    svc = next((s for s in services if s.get("sid") == "startService"), None)
    info = (svc or {}).get("data") or {}
    chain, encrypted = info.get("chain"), info.get("encrypted")
    if not chain or not encrypted:
        code = info.get("code")
        extra = f"，设备 code={code}" if code is not None else ""
        raise HuaweiCloudError(f"设备返回缺少 chain/encrypted{extra}")
    return decrypt_credentials(private_key, chain, encrypted)


class HuaweiCloudClient:
    """Cloud OAuth + SmartHome discovery + startService client."""

    def __init__(
        self,
        session: aiohttp.ClientSession,
        refresh_token: str | None = None,
        access_token: str | None = None,
        token_provider: Callable[[], Awaitable[str]] | None = None,
    ) -> None:
        self._session = session
        self.refresh_token = refresh_token
        self.access_token = access_token
        self._token_provider = token_provider
        self._token_cache_until = 0.0
        self._lock = asyncio.Lock()

    @staticmethod
    def _cloud_headers(access_token: str) -> dict[str, str]:
        return {
            "Accept": "*/*",
            "Content-Type": "application/json;Charset=UTF-8",
            "Authorization": f"Bearer {access_token}",
            "User-Agent": OAUTH_UA,
        }

    @staticmethod
    async def async_request_device_code(session: aiohttp.ClientSession) -> dict[str, Any]:
        try:
            async with session.post(
                OAUTH_DEVICE_CODE_URL,
                data={"client_id": OAUTH_CLIENT_ID, "scope": OAUTH_SCOPE},
                headers={"Content-Type": "application/x-www-form-urlencoded", "User-Agent": OAUTH_UA},
                timeout=aiohttp.ClientTimeout(total=REQUEST_TIMEOUT),
            ) as resp:
                payload = await resp.json(content_type=None)
        except (aiohttp.ClientError, asyncio.TimeoutError) as err:
            raise HuaweiCloudError(f"申请设备码失败: {_err_text(err)}") from err
        if not isinstance(payload, dict) or "device_code" not in payload:
            raise HuaweiCloudError(f"申请设备码被拒: {str(payload)[:160]}")
        return payload

    @staticmethod
    async def async_poll_device_code(session: aiohttp.ClientSession, device_code: str) -> dict[str, Any] | None:
        data = {
            "grant_type": "device_code",
            "code": device_code,
            "client_id": OAUTH_CLIENT_ID,
            "client_secret": OAUTH_CLIENT_SECRET,
        }
        try:
            async with session.post(
                OAUTH_TOKEN_URL,
                data=data,
                headers={"Content-Type": "application/x-www-form-urlencoded", "User-Agent": OAUTH_UA},
                timeout=aiohttp.ClientTimeout(total=REQUEST_TIMEOUT),
            ) as resp:
                payload = await resp.json(content_type=None)
                status = resp.status
        except (aiohttp.ClientError, asyncio.TimeoutError) as err:
            raise HuaweiCloudError(f"轮询设备码失败: {_err_text(err)}") from err
        if status == 200 and isinstance(payload, dict) and payload.get("access_token"):
            return payload
        if _is_authorization_pending(payload):
            return None
        raise HuaweiCloudError("设备码轮询被拒: " + str((payload or {}).get("error_description") or payload)[:160])

    async def async_ensure_access_token(self) -> str:
        if self._token_provider is not None:
            async with self._lock:
                if self.access_token and time.monotonic() < self._token_cache_until:
                    return self.access_token
                self.access_token = await self._token_provider()
                self._token_cache_until = time.monotonic() + _TOKEN_TTL
                return self.access_token
        async with self._lock:
            if self.access_token:
                return self.access_token
            if not self.refresh_token:
                raise HuaweiCloudAuthError("缺少 refresh_token")
            try:
                async with self._session.post(
                    OAUTH_TOKEN_URL,
                    data={
                        "grant_type": "refresh_token",
                        "refresh_token": self.refresh_token,
                        "client_id": OAUTH_CLIENT_ID,
                        "client_secret": OAUTH_CLIENT_SECRET,
                    },
                    headers={"Content-Type": "application/x-www-form-urlencoded", "User-Agent": OAUTH_UA},
                    timeout=aiohttp.ClientTimeout(total=REQUEST_TIMEOUT),
                ) as resp:
                    payload = await resp.json(content_type=None)
                    status = resp.status
            except (aiohttp.ClientError, asyncio.TimeoutError) as err:
                raise HuaweiCloudError(f"刷新 access_token 失败: {_err_text(err)}") from err
            if status != 200 or not isinstance(payload, dict) or not payload.get("access_token"):
                raise HuaweiCloudAuthError(
                    "refresh_token 已失效，请重新授权: "
                    + str((payload or {}).get("error_description") or payload)[:160]
                )
            self.access_token = payload["access_token"]
            if payload.get("refresh_token"):
                self.refresh_token = payload["refresh_token"]
            return self.access_token

    def invalidate_access_token(self) -> None:
        self.access_token = None
        self._token_cache_until = 0.0

    async def async_cloud_login(self) -> dict[str, Any]:
        access_token = await self.async_ensure_access_token()
        payload = {
            "deviceInfo": {
                "deviceAliasName": "ha_home_storage",
                "deviceID": CLOUD_APP,
                "deviceType": CLOUD_APP,
                "terminalType": "device",
            },
            "language": "ZH",
        }
        last_err: BaseException | None = None
        data: Any = None
        for attempt in range(3):
            try:
                async with self._session.post(
                    SMARTHOME_BASE + API_CLOUD_LOGIN,
                    json=payload,
                    headers=self._cloud_headers(access_token),
                    timeout=aiohttp.ClientTimeout(total=REQUEST_TIMEOUT),
                ) as resp:
                    data = await resp.json(content_type=None)
                last_err = None
                break
            except (aiohttp.ClientError, asyncio.TimeoutError) as err:
                last_err = err
                if attempt < 2:
                    await asyncio.sleep(0.5 * (attempt + 1))
        if last_err is not None:
            raise HuaweiCloudError(f"message-center 登录失败: {_err_text(last_err)}") from last_err
        if not isinstance(data, dict) or ("mqttTopic" not in data and "mqttClientId" not in data):
            raise HuaweiCloudError(f"message-center 登录返回异常: {str(data)[:200]}")
        return data

    async def async_list_devices(self) -> list[dict[str, Any]]:
        access_token = await self.async_ensure_access_token()
        try:
            async with self._session.get(
                SMARTHOME_BASE + API_CLOUD_DEVICES,
                headers=self._cloud_headers(access_token),
                timeout=aiohttp.ClientTimeout(total=REQUEST_TIMEOUT),
            ) as resp:
                data = await resp.json(content_type=None)
        except (aiohttp.ClientError, asyncio.TimeoutError) as err:
            raise HuaweiCloudError(f"获取云设备列表失败: {_err_text(err)}") from err
        if isinstance(data, dict) and data.get("errorCode"):
            raise HuaweiCloudError(f"获取云设备列表失败: {str(data)[:200]}")
        return data if isinstance(data, list) else []

    async def async_fetch_device_credentials(
        self,
        cloud_dev_id: str,
        uid: str,
        dev_mac: str,
        product: str,
    ) -> DeviceCredentials:
        try:
            return await self._fetch_credentials_once(cloud_dev_id, uid, dev_mac, product)
        except HuaweiCloudError as err:
            text = str(err).lower()
            if not isinstance(err, HuaweiCloudAuthError) and not any(k in text for k in ("token", "401", "expired", "认证", "凭据失效")):
                raise
            self.invalidate_access_token()
            return await self._fetch_credentials_once(cloud_dev_id, uid, dev_mac, product)

    async def _fetch_credentials_once(
        self,
        cloud_dev_id: str,
        uid: str,
        dev_mac: str,
        product: str,
    ) -> DeviceCredentials:
        login = await self.async_cloud_login()
        topic = login.get("mqttTopic") or MQTT_DEFAULT_TOPIC
        client_id = login.get("mqttClientId")
        access_token = self.access_token or ""
        data = await asyncio.to_thread(
            start_service_blocking,
            access_token=access_token,
            uid=uid,
            mqtt_client_id=client_id,
            mqtt_topic=topic,
            cloud_dev_id=cloud_dev_id,
            dev_mac=dev_mac,
            product=product,
        )
        creds = DeviceCredentials(data)
        if not creds.is_complete:
            raise HuaweiCloudError(f"下发的凭据不完整: {sorted(data.keys())}")
        return creds
