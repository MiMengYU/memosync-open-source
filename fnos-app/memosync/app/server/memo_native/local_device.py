"""Independent LAN client for Huawei Home Storage.

This is an independent implementation written against the locally observed HTTP
protocol, replacing the legacy device module.  Cloud credential acquisition
is deliberately kept outside this module: the caller supplies a creds_provider
that returns DeviceCredentials from the existing cloud/auth layer.
"""
from __future__ import annotations

import asyncio
import hashlib
import http.client as _http_client
import json
import logging
import mimetypes
import random
import ssl
import time
import urllib.parse
from collections.abc import Awaitable, Callable
from typing import Any

import aiohttp

from .const import (
    ALBUM_PAGE_SIZE,
    API_ALBUM_INFO,
    API_ALBUM_LIST,
    API_BATCH_OPERATION,
    API_DEVICE_INFO,
    API_DEVICE_STATUS,
    API_DEL_MEDIA,
    API_DISK_CHANGE,
    API_FILES,
    API_FILES_RECENT,
    API_FILE_SEARCH,
    API_HEARTBEAT,
    API_MKDIR,
    API_ONLINE_STATE,
    API_PHOTOS_INC,
    API_PHOTOS_FULL,
    API_PREPARE_UPLOAD,
    API_QUERY_BIN,
    API_RECOVER_MEDIA,
    API_RECYCLE,
    API_RECYCLE_OPERATE,
    API_RENAME,
    API_SELECTED_PHOTOS_INFO,
    API_USER_DATA,
    API_USER_MANAGE,
    API_USB_STATUS,
    DATA_PORT,
    DATA_UA,
    DEVICE_CLIENT_TYPE,
    DEVICE_PORT,
    DEVICE_UA,
    FILE_FILES_CATEGORY,
    FILE_FILES_DIR_TYPE,
    FILE_FILES_SORT,
    FILE_ROOT_PATH,
    FILES_PAGE_SIZE,
)

_LOGGER = logging.getLogger("memo_native.local_device")
_REQUEST_TIMEOUT = 30.0
_STALE_SESSION_CODES = {16106, 12009, "16106", "12009"}


class LocalDeviceError(Exception):
    """LAN device API error."""


class LocalDeviceAuthError(LocalDeviceError):
    """Device rejected the session credentials (HTTP 401)."""


def encode_device_path(path: str) -> str:
    """Percent-encode every byte of a device path."""
    return "".join("%%%02X" % b for b in path.encode("utf-8"))


def derive_dev_mac(seed: str) -> str:
    """Derive a stable locally-administered pseudo MAC from a seed."""
    digest = hashlib.sha256(f"huawei_home_storage:{seed}".encode()).hexdigest()
    first = (int(digest[:2], 16) | 0x02) & 0xFE
    return f"{first:02x}{digest[2:12]}"


class LocalDeviceClient:
    """Drop-in LAN device client for the fnOS app's existing server interface."""

    def __init__(
        self,
        session: aiohttp.ClientSession,
        host: str,
        creds_provider: Callable[[], Awaitable[Any]],
        control_port: int = DEVICE_PORT,
        data_port: int = DATA_PORT,
        creds_invalidator: Callable[[], None] | None = None,
        account_session_validator: Callable[[], bool] | None = None,
    ) -> None:
        self._session = session
        self.host = host
        self._control_port = control_port
        self._data_port = data_port
        self._creds_provider = creds_provider
        self._creds_invalidator = creds_invalidator
        self._account_session_validator = account_session_validator
        self._creds: Any | None = None
        self._creds_at: float = 0.0
        self._lock = asyncio.Lock()
        self._control_url: str | None = None
        self._data_url: str | None = None
        self._upload_retried = False
        self._full_photos_cache: list[dict[str, Any]] | None = None
        self._full_photos_at = 0.0

    @property
    def credentials(self) -> Any | None:
        return self._creds

    @property
    def user(self) -> str:
        return str(getattr(self._creds, "user", "") or "")

    async def async_refresh_credentials(self) -> Any:
        async with self._lock:
            creds = await self._creds_provider()
            if creds is None:
                raise LocalDeviceAuthError("未能取得设备会话凭据")
            self._creds = creds
            self._control_url = (getattr(creds, "https_url", "") or "").rstrip("/") or None
            self._data_url = (getattr(creds, "data_https_url", "") or "").rstrip("/") or None
            self._creds_at = time.monotonic()
            return creds

    async def async_ensure_credentials(self) -> Any:
        if self._creds is None:
            return await self.async_refresh_credentials()
        return self._creds

    async def async_ensure_fresh_credentials(self, max_age: float = 45.0) -> Any:
        if self._creds is None:
            return await self.async_refresh_credentials()
        if self._creds_at and (time.monotonic() - self._creds_at) < max_age:
            return self._creds
        return await self.async_refresh_credentials()

    def _control_base(self) -> str:
        return self._control_url or f"https://{self.host}:{self._control_port}"

    def _data_base(self) -> str:
        return self._data_url or f"https://{self.host}:{self._data_port}"

    def _control_headers(self) -> dict[str, str]:
        creds = self._creds
        if creds is None:
            raise LocalDeviceAuthError("设备会话尚未初始化")
        return {
            "User-Agent": DEVICE_UA,
            "Accept": "*/*",
            "Token": str(getattr(creds, "token", "") or ""),
            "Cookie": f"ID={getattr(creds, 'session', '')}",
        }

    def _data_headers(self) -> dict[str, str]:
        creds = self._creds
        if creds is None:
            raise LocalDeviceAuthError("设备会话尚未初始化")
        token = str(getattr(creds, "data_token", "") or getattr(creds, "token", "") or "")
        session = str(getattr(creds, "data_session", "") or getattr(creds, "session", "") or "")
        return {
            "User-Agent": DATA_UA,
            "Accept": "*/*",
            "Token": token,
            "Cookie": f"ID={session}",
        }

    @staticmethod
    def _common_params(device_id: str) -> dict[str, str]:
        return {"clientType": str(DEVICE_CLIENT_TYPE), "deviceId": device_id}

    async def _request(
        self,
        path: str,
        params: dict[str, Any] | None = None,
        *,
        method: str = "GET",
        json_body: dict[str, Any] | None = None,
        extra_headers: dict[str, str] | None = None,
        retry_auth: bool = True,
    ) -> Any:
        creds = await self.async_ensure_credentials()
        merged = {**self._common_params(str(getattr(creds, "cloud_dev_id", "") or "")), **(params or {})}
        url = f"{self._control_base()}{path}"
        headers = {**self._control_headers(), **(extra_headers or {})}
        try:
            async with self._session.request(
                method,
                url,
                params=merged,
                headers=headers,
                json=json_body,
                timeout=aiohttp.ClientTimeout(total=_REQUEST_TIMEOUT),
                ssl=False,
            ) as resp:
                status = resp.status
                text = await resp.text()
        except (aiohttp.ClientError, asyncio.TimeoutError) as err:
            if retry_auth:
                await self.async_refresh_credentials()
                return await self._request(
                    path,
                    params,
                    method=method,
                    json_body=json_body,
                    extra_headers=extra_headers,
                    retry_auth=False,
                )
            raise LocalDeviceError(f"请求 {path} 失败: {err}") from err

        if status == 401:
            if retry_auth:
                await self.async_refresh_credentials()
                return await self._request(
                    path,
                    params,
                    method=method,
                    json_body=json_body,
                    extra_headers=extra_headers,
                    retry_auth=False,
                )
            raise LocalDeviceAuthError(f"{path} 拒绝会话凭据 (401)")
        if status != 200:
            raise LocalDeviceError(f"{path} 返回 HTTP {status}")

        try:
            payload = json.loads(text)
        except ValueError as err:
            raise LocalDeviceError(f"{path} 返回非 JSON") from err

        if isinstance(payload, dict):
            for field in ("code", "errorCode"):
                if field in payload:
                    value = payload.get(field)
                    if value not in (0, "0", None):
                        if value in _STALE_SESSION_CODES and retry_auth:
                            await self.async_refresh_credentials()
                            return await self._request(
                                path,
                                params,
                                method=method,
                                json_body=json_body,
                                extra_headers=extra_headers,
                                retry_auth=False,
                            )
                        raise LocalDeviceError(f"{path} 返回错误 {field}={value}")
                    break
        return payload

    # ------------------------------------------------------------------
    # System / status
    # ------------------------------------------------------------------
    async def async_heartbeat(self) -> bool:
        data = await self._request(API_HEARTBEAT)
        return str(data.get("code", 0)) == "0"

    async def async_get_device_info(self) -> dict[str, Any]:
        return await self._request(API_DEVICE_INFO)

    async def async_get_device_status(self) -> dict[str, Any]:
        return await self._request(API_DEVICE_STATUS)

    async def async_get_disk_info(self) -> dict[str, Any]:
        return await self._request(API_DISK_CHANGE)

    async def async_get_user_data(self) -> dict[str, Any]:
        return await self._request(API_USER_DATA)

    async def async_get_online_state(self) -> dict[str, Any]:
        return await self._request(API_ONLINE_STATE)

    async def async_get_device_users(self) -> list[dict[str, Any]]:
        data = await self._request(API_USER_MANAGE)
        return data if isinstance(data, list) else []

    async def async_get_usb_status(self) -> dict[str, Any]:
        data = await self._request(API_USB_STATUS)
        return data.get("data") or {}

    # ------------------------------------------------------------------
    # Albums / photos
    # ------------------------------------------------------------------
    async def async_get_album_list(self, album_type: int = 0) -> list[dict[str, Any]]:
        data = await self._request(API_ALBUM_LIST, {"albumType": album_type})
        return data.get("albumlist") or []

    async def async_get_album_photos(
        self,
        album_id: int,
        album_type: int,
        device_id: str,
        last_cre_time: int = 0,
        last_row_id: int = 0,
        num: int = ALBUM_PAGE_SIZE,
    ) -> dict[str, Any]:
        if int(album_type) == 1:
            # "所有照片" is rejected by getAlbumInfo (30109); the old fallback
            # to albumType=2 silently returned only the 120 videos.  Use the
            # full gallery table, newest first, and page by (createTime, fileId).
            all_rows = await self.async_get_full_photos()
            if last_cre_time or last_row_id:
                cursor_time = int(last_cre_time or 0)
                cursor_id = int(last_row_id or 0)
                all_rows = [
                    row for row in all_rows
                    if (int(row.get("createTime") or 0), int(row.get("fileId") or 0))
                    < (cursor_time, cursor_id)
                ]
            page_rows = all_rows[: max(1, int(num))]
            if page_rows:
                last = page_rows[-1]
                next_cre = int(last.get("createTime") or 0)
                next_row = int(last.get("fileId") or 0)
            else:
                next_cre, next_row = 0, 0
            return {"photos": page_rows, "lastCreTime": next_cre, "lastRowId": next_row}
        req = {
            "albumId": album_id,
            "albumType": album_type,
            "clientType": DEVICE_CLIENT_TYPE,
            "dataType": 1,
            "deviceId": device_id,
            "lastCreTime": last_cre_time,
            "lastRowId": last_row_id,
            "num": num,
        }
        try:
            data = await self._request(API_ALBUM_INFO, req)
        except LocalDeviceError as err:
            if "30109" not in str(err):
                raise
            data = await self._request(API_ALBUM_INFO, {**req, "albumType": 2})
        photos = data.get("data") or []
        if not isinstance(photos, list):
            photos = []
        next_cre, next_row = last_cre_time, last_row_id
        if photos:
            times = [int(p.get("createTime") or 0) for p in photos]
            if times:
                next_cre = max(times) or next_cre
            rows = [int(p.get("rowId") or 0) for p in photos]
            if rows:
                next_row = max(rows) or next_row
        return {"photos": photos, "lastCreTime": next_cre, "lastRowId": next_row}

    async def async_get_photos_table(self, pre_row_id: int = 0) -> dict[str, Any]:
        return await self._request(API_PHOTOS_INC, {"preRowId": pre_row_id})

    async def async_get_full_photos(self) -> list[dict[str, Any]]:
        """Read the full gallery table, newest first.

        ``getAlbumInfo`` rejects the system "all photos" album with 30109;
        the full table is the authoritative source and includes metadata needed
        by the album grid. Pagination is driven by the last fileId.
        """
        now = time.monotonic()
        if self._full_photos_cache is not None and (now - self._full_photos_at) < 15.0:
            return list(self._full_photos_cache)
        rows: list[dict[str, Any]] = []
        seen: set[str] = set()
        start_file_id = 0
        for _ in range(50):
            page = await self._request(
                API_PHOTOS_FULL,
                {
                    "offset": 0,
                    "num": 500,
                    "maxRowId": 0,
                    "startFileId": start_file_id,
                },
            )
            batch = page.get("data") or []
            if not isinstance(batch, list) or not batch:
                break
            for row in batch:
                if not isinstance(row, dict):
                    continue
                if str(row.get("recycleFlag") or "0") not in ("0", "False", ""):
                    continue
                fid = str(row.get("fileId") or "")
                if fid and fid not in seen:
                    seen.add(fid)
                    rows.append(row)
            next_start = int(batch[-1].get("fileId") or 0)
            if str(page.get("finish") or "0") in ("0", "False") or next_start <= start_file_id:
                break
            start_file_id = next_start
        rows.sort(
            key=lambda row: (int(row.get("createTime") or 0), int(row.get("fileId") or 0)),
            reverse=True,
        )
        self._full_photos_cache = rows
        self._full_photos_at = now
        return rows

    async def async_get_photos_info(self, file_ids: list[int] | list[str]) -> list[dict[str, Any]]:
        data = await self._request(
            API_SELECTED_PHOTOS_INFO,
            method="POST",
            json_body={
                "clientType": DEVICE_CLIENT_TYPE,
                "fileIds": [{"fileId": f} for f in file_ids],
            },
        )
        rows = data.get("data") or []
        return rows if isinstance(rows, list) else []

    async def async_query_bin(self, offset: int = 0, num: int = 100) -> list[dict[str, Any]]:
        data = await self._request(
            API_QUERY_BIN,
            method="POST",
            json_body={"offset": offset, "num": num},
        )
        return data.get("data") or []

    async def _media_body(self, file_ids: list[str] | list[int]) -> dict[str, Any]:
        creds = await self.async_ensure_credentials()
        return {
            "membs": [{"fileId": int(fid)} for fid in file_ids],
            "clientType": DEVICE_CLIENT_TYPE,
            "deviceId": getattr(creds, "cloud_dev_id", ""),
            "userId": "1",
            "empty": 0,
        }

    async def async_delete_media(self, file_ids: list[str]) -> dict[str, Any]:
        return await self._request(
            API_DEL_MEDIA,
            method="POST",
            json_body=await self._media_body(file_ids),
        )

    async def async_recover_media(self, file_ids: list[str]) -> dict[str, Any]:
        return await self._request(
            API_RECOVER_MEDIA,
            method="POST",
            json_body=await self._media_body(file_ids),
        )

    # ------------------------------------------------------------------
    # File space
    # ------------------------------------------------------------------
    async def async_list_files(
        self,
        dir_path: str = FILE_ROOT_PATH,
        offset: int = 0,
        limit: int = FILES_PAGE_SIZE,
        category: str = FILE_FILES_CATEGORY,
    ) -> dict[str, Any]:
        dir_path = dir_path if dir_path.endswith("/") else dir_path + "/"
        data = await self._request(
            API_FILES,
            {
                "category": category,
                "dirType": FILE_FILES_DIR_TYPE,
                "limit": limit,
                "offset": offset,
                "sortType": FILE_FILES_SORT,
            },
            extra_headers={"Dest-File": encode_device_path(dir_path)},
        )
        inner = data.get("data") or {}
        files = inner.get("files") or []
        count = inner.get("count", inner.get("total"))
        return {"files": files, "count": int(count) if count is not None else None}

    async def async_mkdir(self, path: str, category: str = FILE_FILES_CATEGORY) -> dict[str, Any]:
        path = path if path.endswith("/") else path + "/"
        data = await self._request(
            API_MKDIR,
            method="POST",
            params={"category": category},
            json_body={"path": path, "redundancy": 0},
        )
        return data.get("data") or {}

    async def async_resolve_id(self, path: str, category: str = FILE_FILES_CATEGORY) -> Any:
        clean = path.rstrip("/")
        parent = clean.rsplit("/", 1)[0] + "/"
        name = clean.rsplit("/", 1)[-1]
        listing = await self.async_list_files(parent, limit=FILES_PAGE_SIZE, category=category)
        for item in listing.get("files") or []:
            if item.get("name") == name:
                return item.get("id")
        return None

    async def async_rename(
        self,
        old_path: str,
        new_path: str,
        category: str = FILE_FILES_CATEGORY,
        file_id: int | str | None = None,
    ) -> dict[str, Any]:
        if file_id is None:
            file_id = await self.async_resolve_id(old_path, category=category)
        if file_id is None:
            raise LocalDeviceError(f"找不到路径对应的 id，无法重命名: {old_path}")
        return await self._request(
            API_RENAME,
            method="POST",
            params={"category": category, "id": str(file_id)},
            json_body={"newpath": new_path, "oldpath": old_path},
        )

    async def async_delete_paths(
        self,
        paths: list[str],
        device_id: str,
        to_recycle: bool = True,
        category: str = "user",
    ) -> dict[str, Any]:
        await self.async_ensure_credentials()
        body = {
            "tasks": [{
                "clientType": DEVICE_CLIENT_TYPE,
                "deviceId": device_id,
                "name": "",
                "srcPath": list(paths),
                "subTaskId": 1,
                "transId": str(random.randint(10**11, 10**12 - 1)),
                "type": 0,
            }],
            "operationType": "recycle" if to_recycle else "force",
        }
        return await self._request(
            API_BATCH_OPERATION,
            method="POST",
            params={
                "category": category,
                "operation": "remove",
                "type": "recycle" if to_recycle else "force",
            },
            json_body=body,
        )

    async def async_search_files(
        self,
        keyword: str,
        category: str = FILE_FILES_CATEGORY,
        limit: int = 20,
        offset: int = 0,
    ) -> dict[str, Any]:
        creds = await self.async_ensure_credentials()
        data = await self._request(
            API_FILE_SEARCH,
            method="POST",
            json_body={
                "clientType": DEVICE_CLIENT_TYPE,
                "deviceId": getattr(creds, "cloud_dev_id", ""),
                "query": keyword,
                "limit": int(limit),
                "offset": int(offset),
            },
        )
        return data.get("data") or {}

    async def async_get_recent_files(self, offset: int = 0, limit: int = 20) -> dict[str, Any]:
        return await self._request(API_FILES_RECENT, {"offset": offset, "limit": limit})

    async def async_list_recycle(
        self,
        category: str = "public",
        limit: int = 100,
        offset: int = 0,
    ) -> list[dict[str, Any]]:
        data = await self._request(
            API_RECYCLE,
            {"category": category, "limit": limit, "offset": offset},
        )
        return (data.get("data") or {}).get("files") or []

    async def async_recycle_recover(
        self,
        rid: int | str,
        name: str = "",
        device_id: str = "",
        category: str = "public",
        item_type: int = 4,
    ) -> dict[str, Any]:
        body = {"tasks": [{
            "clientType": DEVICE_CLIENT_TYPE,
            "deviceId": device_id,
            "name": name,
            "rid": [str(rid)],
            "subTaskId": 1,
            "transId": str(random.randint(10**11, 10**12 - 1)),
            "type": item_type,
        }]}
        return await self._request(
            API_BATCH_OPERATION,
            method="POST",
            params={"category": category, "operation": "recycle", "type": "recover"},
            json_body=body,
        )

    async def async_recycle_operate(
        self,
        action: str,
        rids: list[int | str] | None = None,
        category: str = "public",
    ) -> dict[str, Any]:
        if action not in ("remove", "restore", "clear"):
            raise ValueError(f"action 必须是 remove / restore / clear，收到 {action!r}")
        if action == "clear":
            if not rids:
                raise ValueError("clear 需要至少 1 个 rid")
            files_body = [int(rids[0])]
        else:
            if not rids:
                raise ValueError(f"{action} 需要 rids 列表")
            files_body = [int(r) for r in rids]
        cat_param = category if category == "public" else ""
        return await self._request(
            API_RECYCLE_OPERATE,
            method="POST",
            params={"category": cat_param},
            json_body={"action": action, "files": files_body},
        )

    # ------------------------------------------------------------------
    # Data plane: images / download / upload
    # ------------------------------------------------------------------
    async def async_fetch_image(
        self,
        device_path: str,
        service: str = "gallery",
        category: str = "",
    ) -> bytes | None:
        if not device_path:
            return None
        await self.async_ensure_credentials()
        query = (
            f"type=download&fileVer=&category={category}"
            f"&service={service}&usb=false"
        )
        for attempt in range(2):
            try:
                url = f"{self._data_base()}/download{encode_device_path(device_path)}?{query}"
                async with self._session.get(
                    url,
                    headers=self._data_headers(),
                    timeout=aiohttp.ClientTimeout(total=60),
                    ssl=False,
                ) as resp:
                    if resp.status == 401 and attempt == 0:
                        await self.async_refresh_credentials()
                        continue
                    if resp.status != 200:
                        _LOGGER.debug("取图失败 %s -> HTTP %s", device_path, resp.status)
                        return None
                    return await resp.read()
            except (aiohttp.ClientError, asyncio.TimeoutError) as err:
                _LOGGER.debug("取图异常 %s: %s", device_path, err)
                return None
        return None

    async def async_upload_file(
        self,
        dest_path: str,
        payload: bytes,
        device_id: str,
        category: str = "public",
        src_path: str = "",
        view_path: str = "",
        mtime_ms: int | None = None,
    ) -> dict[str, Any]:
        await self.async_ensure_fresh_credentials()
        fname = dest_path.rstrip("/").rsplit("/", 1)[-1]
        now = mtime_ms or int(time.time() * 1000)
        mime, _ = mimetypes.guess_type(fname.replace("#", ""))
        media_type = "1" if (mime or "").startswith("image/") else "0"
        src = src_path or f"/win/C/tmp/{fname}"
        view = view_path or f"Pictures/MemoSpace/{fname}"
        prep = await self._request(
            API_PREPARE_UPLOAD,
            method="POST",
            params={"category": category},
            json_body={
                "deviceId": device_id,
                "uploadType": 1,
                "files": [{
                    "viewPath": view,
                    "srcPath": src,
                    "path": dest_path,
                    "sessionId": "",
                    "fileId": 0,
                    "fileSize": len(payload),
                    "orientation": 0,
                    "taskId": 0,
                }],
            },
        )
        items = (prep.get("data") or {}).get("fileList") or []
        if not items:
            raise LocalDeviceError(f"prepareUpload 无 fileList: {prep}")
        fid = str(items[0].get("fileId"))
        sid = str(items[0].get("sessionId"))
        durl = self._data_base()
        dh = self._data_headers()
        query = {
            "category": category,
            "clientType": str(DEVICE_CLIENT_TYPE),
            "comment": "",
            "ctime": str(now),
            "deviceId": device_id,
            "fileId": fid,
            "fileVer": "",
            "mediaType": media_type,
            "mtime": str(now),
            "orientation": "0",
            "service": "filesvc",
            "size": str(len(payload)),
            "sourceAlbum": "0",
            "srcPath": src,
            "takenTime": "0",
            "uploadType": "1",
            "usb": "false",
            "viewPath": view,
        }
        content_type = mimetypes.guess_type(fname.replace("#", ""))[0] or "application/octet-stream"
        headers = {
            **dh,
            "Content-Disposition": f'attachment;filename="{urllib.parse.quote(fname)}"',
            "Content-Type": content_type,
            "Dest-File": encode_device_path(dest_path),
            "X-Session-ID": sid,
        }

        def _do_upload() -> tuple[int, str]:
            parsed = urllib.parse.urlparse(durl)
            host = parsed.hostname or self.host
            port = parsed.port or 443
            path = "/upload?" + urllib.parse.urlencode(query)
            ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
            ctx.check_hostname = False
            ctx.verify_mode = ssl.CERT_NONE
            conn = _http_client.HTTPSConnection(host, port, timeout=300, context=ctx)
            try:
                conn.request("POST", path, body=payload, headers=headers)
                resp = conn.getresponse()
                return resp.status, resp.read().decode("utf-8", "replace")
            finally:
                try:
                    conn.close()
                except Exception:
                    pass

        status, text = await asyncio.to_thread(_do_upload)
        if status in (401, 403) and not self._upload_retried:
            self._upload_retried = True
            try:
                await self.async_refresh_credentials()
                return await self.async_upload_file(
                    dest_path,
                    payload,
                    device_id,
                    category=category,
                    src_path=src_path,
                    view_path=view_path,
                    mtime_ms=mtime_ms,
                )
            finally:
                self._upload_retried = False
        try:
            body = json.loads(text)
        except ValueError as err:
            raise LocalDeviceError(f"/upload 非 JSON 响应: HTTP {status} {text[:120]}") from err
        if str(body.get("code")) != "0":
            raise LocalDeviceError(f"/upload 失败: {text[:200]}")
        if isinstance(body, dict):
            body.setdefault("data", {})
            if isinstance(body.get("data"), dict):
                body["data"].setdefault("fileId", fid)
            body.setdefault("fileId", fid)
        return body
