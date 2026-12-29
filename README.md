# MemoSync · 家庭存储管家

一个**第三方、非官方**的 [fnOS](https://www.fnnas.com/) 应用：在局域网内访问和管理华为家庭存储（Huawei Home Storage），并在 fnOS 与华为家庭存储之间执行双向同步。

[![License](https://img.shields.io/badge/license-GPL--3.0-blue.svg)](LICENSE)
[![Python](https://img.shields.io/badge/python-3.10%2B-3776AB.svg)](https://www.python.org/)
[![fnOS](https://img.shields.io/badge/fnOS-micro--app-0066ff.svg)](https://www.fnnas.com/)

> 本项目与华为公司没有隶属、合作或背书关系。接口基于对设备本地 API 的协议观察与独立实现，固件升级后可能失效。请仅用于你拥有或获准管理的自有设备，并自行评估合规风险。

**仓库地址：** <https://github.com/MiMengYU/memosync-open-source>

---

## 界面截图

截图使用演示账号、演示文件名和公开示例图片，不含真实账号信息或私人照片。仓库只收录代码与截图，不包含视频成片、Remotion 工程或视频素材。

| 设备概览 | 文件管理 |
|---|---|
| ![设备概览](docs/screenshots/01-overview.png) | ![文件管理](docs/screenshots/02-files.png) |
| **同步任务** | **相册** |
| ![同步任务](docs/screenshots/03-sync.png) | ![相册](docs/screenshots/04-albums.png) |

更多截图：[相册详情](docs/screenshots/05-album-detail.png) · [批量选择](docs/screenshots/06-album-batch-select.png) · [视频播放](docs/screenshots/07-video-player.png) · [窄窗口布局](docs/screenshots/08-narrow-window.png)

---

## 这是什么

家庭存储管家不是一个简单的文件列表套壳。它把华为家庭存储的常用操作接入了 fnOS 的原生应用体验：

- 扫码登录华为账号，自动发现账号下的家庭存储设备；
- 文件、相册、回收站、最近删除均通过**局域网 HTTPS 直连**设备；
- 在 fnOS 与设备之间建立主动同步任务，支持手动执行与定时执行；
- 前端使用原生 JavaScript，无构建步骤，直接作为 fnOS micro-app 运行；
- 后端使用 Python `aiohttp`，无 Home Assistant 依赖。

云端只在登录授权和获取局域网会话凭据时使用；浏览、上传、下载、删除、相册和同步数据不经过华为云端转发。

---

## 功能

### 设备概览
存储空间、CPU/内存/温度、系统状态、媒体数量、智能相册分类和家庭成员卡片；支持浅色/暗色主题，并跟随 fnOS 宿主主题切换。

### 文件管理
浏览“我的文件”和共享空间；支持搜索、排序（名称/大小/修改时间）、网格/列表视图、多选收藏、上传、下载、新建文件夹、重命名、移入回收站与恢复；回收站支持恢复和清空。

### 相册
照片与视频、系统相册、人物、地点、场景、共享相册、最近删除；支持相册内联浏览、按名称/大小/拍摄时间排序、批量选择删除、恢复最近删除、图片大图预览与视频在线播放。

> “所有照片”从完整照片表读取，包含照片与视频，默认按拍摄时间倒序展示，并分页加载全部项目。

### DNG 原始照片
服务端使用 `rawpy` / LibRaw 提取内嵌 JPEG 预览；取不到时解码为 PNG。原始 DNG 文件不会被修改。

### 主动同步
- 方向：fnOS/本机目录 → 华为存储，或华为存储 → fnOS；
- 模式：手动立即同步、定时同步；支持编辑、暂停、记录与删除；
- 跳过策略：同名且同大小的文件跳过；
- 下载源：文件空间，或“相册 · 所有照片”；
- 长任务遇到数据通道 401 时，会刷新设备凭据并重建数据通道后重试一次。

### 账号与设备
华为账号扫码登录（设备码 OAuth），多设备切换、退出登录；右上角显示华为账号头像与昵称。

### fnOS 适配
使用 SDK `pickUserFile` 原生目录选择器；跟随平台主题；适配窄窗口侧边栏；`manifest` 声明 `micro_app=true`，`config/resource` 只申请实际需要的 `trim.file.userAccess`。

---

## 工作方式

```text
fnOS 前端（原生 JS）
        │
        ▼
Python aiohttp 服务  /api/*
        │
        ├── cloud_client.py ── OAuth 设备码 / 设备发现 / MQTT startService
        │                         └─ 仅用于登录授权与换取局域网会话凭据
        │
        └── local_device.py ── 局域网 HTTPS
                                  ├─ 控制面：文件 / 相册 / 回收站
                                  └─ 数据面：上传 / 下载 / 媒体
```

- `cloud_client.py`：独立实现的 OAuth 设备码流程、`smarthome` 设备列表、`message-center` 登录、MQTT `startService` 和 ECDH/AES 凭据解密；
- `local_device.py`：独立实现的设备控制面/数据面客户端，使用 `Token`、`Cookie`、`Dest-File` 等请求头完成文件、相册、回收站、上传下载、建目录、重命名和删除操作；
- 账号登录与会话辅助代码位于 `app/server/memo_native/api/`，来自 `xiasi0/ha-huawei-smarthome`；
- 前端界面壳与样式由项目作者使用 Codex 生成并改造，属于本项目代码。

---

## 快速开始（本地预览）

环境：Python 3.10+（fnOS 运行时使用 Python 3.12）。

```powershell
cd fnos-app/memosync/app/server

# 安装依赖（源码仓库不提交第三方 vendor 轮子）
python -m pip install -r requirements.txt

# 启动本地预览服务
$env:PYTHONPATH = (Get-Location).Path
$env:MEMOSYNC_ALLOW_ANY_LOCAL = "1"          # 仅 Windows 桌面预览使用
$env:HUAWEI_OAUTH_CLIENT_SECRET = "<你自己的 OAuth client secret>"
python -m memo_native.server --host 127.0.0.1 --port 18081 --data-dir "$env:TEMP\memosync-preview"
```

浏览器访问 <http://127.0.0.1:18081>。

说明：

- 首次打开会要求设置**访问密码**（至少 8 位）。除 `/api/auth/*` 外，所有 API 都需要登录后的会话 Cookie；写操作还要求 `X-Memosync-CSRF: 1` 并校验同源 Origin。访问密码只以 PBKDF2-HMAC-SHA256 哈希保存在 `--data-dir/access_auth.json`。
- 访问会话在浏览器中保持 **7 天**，并持久化在 `--data-dir/access_sessions.json`；应用重启不会掉登录。退出、锁定应用或修改密码后会失效。可在“关于 → 修改访问密码”中修改密码，在“关于 → 锁定应用”立即锁定。
- 忘记访问密码时，可在应用停止后删除 `--data-dir/access_auth.json` 与 `access_sessions.json`，下次打开重新设置；这不会删除华为账号登录态或同步任务，但会注销当前访问会话。
- `MEMOSYNC_ALLOW_ANY_LOCAL=1` 只用于本地预览；正式 fnOS 运行时仅允许 `/volN` 下的同步路径。
- 预览数据目录包含登录态，**不要提交到仓库或分享给他人**。
- 本地独立浏览器无法调用 fnOS 的 `pickUserFile`；在正式应用宿主中，该按钮会自动授权并回填目录。
- 打包 fnOS 应用时，`cmd/main` 会从 `app/server/vendor` 加载依赖，可用 `python -m pip install -r requirements.txt --target vendor` 生成该目录（`vendor` 不提交）。
- 使用 fnOS 官方 `fnpack` 构建 `.fpk`；构建产物不提交到仓库。

### OAuth 凭据

出于安全考虑，仓库**不包含**任何真实的 OAuth `client_secret`、账号 token 或设备凭据。请通过环境变量提供：

| 变量 | 说明 |
|---|---|
| `HUAWEI_OAUTH_CLIENT_ID` | 可选，默认 `105739747` |
| `HUAWEI_OAUTH_CLIENT_SECRET` | **必填**（登录时需要）；由你自行提供，仓库只保留占位符 |

复制 `.env.example` 为 `.env` 并填入自己的值，或在运行环境中设置。不要提交 `.env`。

---

## 仓库结构

```text
memosync-open-source/
├── fnos-app/memosync/                    # fnOS 应用主体
│   ├── app/server/memo_native/           # Python 后端（aiohttp）
│   │   ├── cloud_client.py               # 云端登录 / 设备发现 / startService
│   │   ├── local_device.py               # 局域网设备 API
│   │   ├── server.py                     # Web 服务与业务接口
│   │   ├── transfer.py                   # 流式上传 / 下载
│   │   ├── api/                          # 账号登录与会话辅助（xiasi0 来源）
│   │   └── web/                          # 前端页面与静态资源
│   ├── cmd/                              # fnOS 启停脚本
│   ├── manifest                          # fnOS 应用清单
│   └── config/                           # fnOS 权限与资源声明
├── docs/screenshots/                     # 8 张脱敏后的公开示例截图
├── docs/PUBLISHING.md                    # 发布与迁移说明
├── .env.example                          # OAuth 环境变量示例（无真实密钥）
├── NOTICE.md                             # 来源、许可与独立性声明
├── CONTRIBUTING.md                       # 参与贡献约定
├── SECURITY.md                           # 安全与漏洞报告说明
└── LICENSE                               # GPL-3.0
```

---

## 隐私与安全

- **不包含个人数据**：仓库内没有真实华为账号、昵称、头像、设备序列号、个人路径、照片或登录 token。
- **运行时敏感文件**：`tokens.json`、`device_credentials.json`、`sync_jobs.json` 等只应保存在 `--data-dir` 指定的本地目录，已在 `.gitignore` 中忽略。
- **公开示例图片**：`app/server/memo_native/web/assets/homecloud/samples/`、`covers/` 与 `docs/screenshots/` 仅使用公开演示数据；界面截图使用“演示账号”和公开 Unsplash 示例图片。
- **不包含**：原始华为 Windows 安装包、`research/` 逆向与测试资料、`vendor/` 本地依赖、`*.fpk` 构建产物、临时预览数据，以及所有视频/音视频生成工程。
- **仅局域网访问设备**：文件与媒体操作不经过第三方中转服务。
- **访问鉴权**：应用监听局域网端口时，除访问密码设置/登录/状态接口外，所有数据与配置接口均要求 HttpOnly、SameSite=Strict 会话 Cookie；创建/修改/删除/同步等写操作额外要求 CSRF 请求头与同源校验。
- 若发现仓库中意外包含敏感信息，请按 [SECURITY.md](SECURITY.md) 私下报告，不要在公开 issue 中贴出 token 或截图。

---

## 已知限制

- 华为账号目前仅支持扫码（设备码 OAuth）登录，未接入账号密码 + 短信验证码登录。
- 部分能力尚未提供界面入口：移动/复制、任务中心、重复照片扫描、相册新建/删除/分享、插件管理、设备重启/关机/磁盘休眠、USB 弹出等。
- 设备固件升级后 API 可能变化；请先在测试环境验证并备份设备配置。
- DNG 预览依赖 `rawpy`/`numpy` 的 Linux x86-64 轮子；其他平台需自行安装匹配版本。
- 当前源码版本：`0.6.6`。

---

## 许可与来源

本项目按 **GNU General Public License v3.0（GPL-3.0）** 分发，详见 [LICENSE](LICENSE) 与 [NOTICE.md](NOTICE.md)。

- **账号登录与会话辅助**：[xiasi0/ha-huawei-smarthome](https://github.com/xiasi0/ha-huawei-smarthome)，GPL-3.0；
- **云端 OAuth / 设备发现 / MQTT `startService`**：本项目独立实现，依据对官方客户端与设备接口的协议观察；
- **局域网设备 API**：本项目独立实现，依据对设备本地接口的协议观察；
- **前端界面壳与样式**：项目作者使用 Codex 生成并改造，属于本项目代码；
- **公开示例图片**：Unsplash，来源链接保留在对应的 `sources.js` 中。

本仓库不包含或分发华为 Windows 客户端二进制文件。第三方库及其许可证随依赖安装包保留。

---

## 参与贡献

欢迎提交问题和改进。提交前请阅读 [CONTRIBUTING.md](CONTRIBUTING.md) 和 [SECURITY.md](SECURITY.md)。

## 免责声明

本项目是非官方工具，不保证与所有华为家庭存储型号或固件兼容，也不保证不会触发厂商服务限制。作者与贡献者不对数据丢失、账号风险、合规风险或设备损坏承担责任。使用前请评估风险并备份重要数据。
