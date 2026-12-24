# 来源与许可

本应用（家庭存储管家）是第三方非官方应用，与华为公司没有隶属或背书关系。

后端 `memo_native/cloud_client.py`（OAuth 设备码、smarthome 设备发现、MQTT `startService`、凭据解密）与 `memo_native/local_device.py`（局域网控制面/数据面 API）为本项目依据协议观察独立实现。

`memo_native/api/auth/`、`api/domain/`、`api/storage/` 与 `api/_smarthome_const.py` 的账号登录与会话辅助实现移植自：

- 仓库：<https://github.com/xiasi0/ha-huawei-smarthome>
- 作者：xiasi0
- 许可：GNU General Public License v3.0（GPL-3.0）
- 上游引用 commit：`04fd6e8115c3d7bb30e5866b138b30fba7379b36`

本应用去掉了 Home Assistant 依赖，并增加了独立的 Web 服务外壳。按 GPL-3.0，本应用整体以 GPL-3.0 分发；完整许可证见同目录 `LICENSE`。

本应用没有包含或分发华为的 Windows 客户端二进制文件。

应用图标为本项目原创设计的文件夹与双向同步箭头图标，未使用华为或 MemoSpace 官方图标资源。本应用为第三方非官方工具，与华为公司没有隶属或背书关系。

二维码生成使用纯 Python 库 qrcode 8.3.1（BSD-3-Clause，Lincoln Loop）及 colorama 0.4.6（BSD-3-Clause），相关许可证文件保留在 `app/server/vendor` 的发行包元数据目录中。

概览页的示例封面与智能相册缩略图来自 Unsplash，来源链接保留在 `app/server/memo_native/web/assets/covers/sources.js`；这些图片仅作界面分类封面示意，不代表用户的真实照片或账户数据。

前端界面壳与样式由项目作者使用 Codex 生成并改造，属于本项目代码，按 GPL-3.0 分发；页面通过本应用的真实 API 读取设备和文件数据。随包示例图片位于 `app/server/memo_native/web/assets/homecloud/samples/`，原来源记录保留在该目录的 `sources.js`。

DNG 原始文件预览使用 `rawpy 0.25.1`（MIT，Maik Riechert / letmaik）及其内置的 `LibRaw`（Lars Ulewicz / LibRaw LLC，LGPL-2.1 或 CDDL）与 `numpy 2.2.6`（BSD-3-Clause，NumPy Developers）的 x86-64 Linux 轮子；许可证文本随依赖保留在 `app/server/vendor/rawpy-0.25.1.dist-info/licenses/` 和 `app/server/vendor/numpy-2.2.6.dist-info/` 下。
