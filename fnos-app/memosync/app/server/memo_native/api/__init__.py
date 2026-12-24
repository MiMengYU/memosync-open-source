"""Cloud/auth API package.

The LAN device layer now lives in ``memo_native.local_device`` and is imported
directly by the server and transfer modules; this package no longer re-exports
the old device module.
"""
from . import huawei_account
from .huawei_account import HuaweiAccountError
from ..cloud_client import (
    DeviceCredentials,
    HuaweiCloudAuthError,
    HuaweiCloudClient,
    HuaweiCloudError,
    decode_uid,
)

__all__ = [
    "DeviceCredentials",
    "HuaweiAccountError",
    "HuaweiCloudAuthError",
    "HuaweiCloudClient",
    "HuaweiCloudError",
    "decode_uid",
    "huawei_account",
]
