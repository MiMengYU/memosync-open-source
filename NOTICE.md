# 来源、许可与独立性声明

本项目（MemoSync / 家庭存储管家）是**第三方非官方**工具，与华为公司没有隶属、合作或背书关系。

## 代码来源

### 云端与设备 API

`fnos-app/memosync/app/server/memo_native/cloud_client.py` 与 `local_device.py` 是依据协议观察独立实现的：前者负责 OAuth 设备码、smarthome 设备发现与 MQTT `startService`，后者负责局域网控制面/数据面的文件、相册、回收站、上传下载等操作。

本项目移除了 Home Assistant 依赖，增加独立 Web 服务、fnOS 打包配置与前端界面。按 GPL-3.0，本仓库整体以 GPL-3.0 分发，完整许可证见 [LICENSE](LICENSE)。

### 账号登录实现

`api/auth/`、`api/domain/`、`api/storage/` 与 `api/_smarthome_const.py` 下的账号登录与会话辅助实现移植自：

- 仓库：<https://github.com/xiasi0/ha-huawei-smarthome>
- 作者：xiasi0
- 许可：GPL-3.0
- 上游引用 commit：`04fd6e8115c3d7bb30e5866b138b30fba7379b36`（该上游当前仅提供账号密码/验证码登录，不含本应用的设备码扫码与家庭存储 `startService`）
- 来源与许可声明保留在各文件头部

### 前端界面

前端界面壳与样式由项目作者使用 Codex 生成并改造，属于本项目代码，按 GPL-3.0 分发；页面通过真实 API 读取设备和文件数据。

## 图片与图标

- 概览页的示例封面与智能相册缩略图来自 Unsplash；来源链接保留在 `app/server/memo_native/web/assets/covers/sources.js` 与 `homecloud/samples/sources.js`。这些图片仅作界面分类封面/公开示例，不代表用户的真实照片或账户数据。
- 应用图标为本项目原创的文件夹与双向同步箭头设计，未使用华为或 MemoSpace 官方客户端图标资源。
- `docs/screenshots/` 是使用演示账号、演示文件名与公开示例图片生成的界面截图，不含真实账号或私人照片。
- 截图中的 `演示账号`、`演示成员`、`DEMO-0001`、`旅行相册`、`示例照片_XX.jpg` 等均为演示占位数据。

## 第三方库

- `qrcode 8.3.1`（BSD-3-Clause，Lincoln Loop）
- `colorama 0.4.6`（BSD-3-Clause）
- `rawpy 0.25.1`（MIT，Maik Riechert / letmaik）及内置 LibRaw（Lars Ulewicz / LibRaw LLC，LGPL-2.1 或 CDDL）
- `numpy 2.2.6`（BSD-3-Clause，NumPy Developers）
- `aiohttp`、`cryptography`、`paho-mqtt` 等及其依赖

这些依赖的许可证文本随其发行包保留。开源仓库不提交打包用的 `app/server/vendor` 二进制轮子，运行前按 `requirements.txt` 安装；各依赖许可证可由安装包元数据查看。

## 安全与开源仓库说明

- 上游代码中硬编码的华为 OAuth `client_secret` 已从本仓库移除；本仓库只保留占位符，运行时通过环境变量 `HUAWEI_OAUTH_CLIENT_SECRET` 提供。
- 本仓库不包含任何真实账号 token、refresh_token、设备凭据、个人路径、设备序列号或用户照片。
- 本仓库只包含代码与界面截图，不包含视频成片、Remotion 工程、视频素材包、原始华为安装包、`research/` 逆向与测试资料，或临时预览数据。
- `app/server/memo_native/api/` 中仍可能出现 `refresh_token`、`access_token` 等字段名；它们只是协议字段名，不是实际凭据。

## 独立性

本仓库没有包含或分发华为 Windows 客户端二进制文件，也未使用华为或 MemoSpace 官方图标资源。华为、Home Storage、MemoSpace 等名称仅用于说明兼容对象，相关商标归其各自权利人所有。
