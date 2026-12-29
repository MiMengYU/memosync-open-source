# 家庭存储管家 · fnOS 管理应用

适用于华为家庭存储的第三方、非官方 fnOS 应用。用于管理局域网内的华为家庭存储，并在 fnOS 与华为家庭存储之间做主动同步。

## 功能

- **概览**：存储空间环形图、系统状态平滑曲线（CPU / 内存 / 温度）、媒体卡片、智能相册分类、家庭成员卡片；人物/地点/场景相册使用纯图标。相册、智能相册、存储详情、设备详情和家庭成员均使用弹窗预览。照片预览会过滤视频，并合并系统相册图片；分类封面优先提取设备中的对应缩略图并模糊显示，取不到时使用随包附带的 Unsplash 示例封面。
- **文件**：按文件视图浏览“我的文件”，支持搜索、排序、网格/列表切换、多选收藏、上传、下载、新建文件夹、改名、移到回收站以及恢复文件；按文件扩展名显示不同图标。回收站支持单项恢复和“清空回收站”（永久删除，需二次确认）。`.dng` 原始照片可直接预览：服务端用 rawpy / LibRaw 提取内嵌 JPEG 预览，取不到时再解码成 PNG，原文件不会被修改。
- **相册**：独立相册页按“照片与视频 / 系统相册 / 人物 / 地点 / 场景 / 共享相册 / 最近删除”分组展示专辑卡片；点开相册直接在相册页内联加载该项目列表，不再用弹窗展示整个相册；只有点击单张照片后才打开大图（可前后切换）/ 视频播放弹窗。视频可直接在线播放（播放地址通过 `/api/media` 代理设备原视频）；DNG 相册缩略图也会走 raw 预览接口加载。相册右上角支持“批量选择 / 全选 / 取消 / 删除所选”，删除会移到设备“最近删除”，可恢复；支持恢复最近删除的照片。
- **主动同步**：fnOS/本机目录 → 华为存储，或反向；卡片式任务列表，支持全部/自动/手动筛选，新建/编辑使用弹窗，立即同步、暂停、同步记录、编辑、删除；同名同大小文件自动跳过。新建/编辑表单提供 fnOS 本地路径的“选择”按钮（SDK `pickUserFile` 原生目录选择器并自动授权）和华为存储路径的“浏览”文件夹选择器。下载方向新增“华为来源”选择：可备份**华为相册 · 所有照片（照片和视频）**到 fnOS（`source_type=photos`，读取照片表与完整相册元数据，按原 `fileSrcPath` 目录布局保存；注意 `/file/` 是文件空间，不包含相册照片）。长任务中数据通道 token 过期返回 HTTP 401 时，下载会刷新设备凭据，并重建刷新后可能变化的数据通道地址/端口再重试一次；失败后重新“立即同步”会跳过已下载且大小一致的文件继续。任务由 fnOS 后端执行，不再只在浏览器内模拟同步。
- **账号与设备**：华为账号扫码登录（由官方设备码授权接口生成二维码，手机扫码确认）、设备切换、退出登录；登录与 device 会话由真实后端保存。登录后默认自动选择第一台设备，无需先进入设备列表；只有存在多台设备时，才在“账号与设备”里切换。右上角显示华为账号的头像与昵称，数据取自登录 ID token 的 `picture` / `nickname` 声明。
- **其他后端能力**：文件搜索、最近文件、照片回收站等接口已实现；最近使用与收藏的记录保存在当前浏览器，文件操作、相册、同步任务均直连真实设备 API。

## DNG 原始照片

`.dng` 是 Adobe 的开放 RAW 格式（Digital Negative），并非大疆专属，但大疆无人机/相机常用。应用在本机服务端随包附带 `rawpy 0.25.1`、`LibRaw` 和 `numpy 2.2.6`（均为 x86-64 Linux 轮子，路径 `app/server/vendor`）；预览请求 `/api/raw-preview?path=...` 由服务端解码后返回浏览器的 JPEG/PNG，不会上传原文件或修改原件。优先使用 DNG 内嵌 JPEG 预览，否则用 LibRaw 半尺寸解码并缩到最长边约 1600 像素；完整分辨率原文件仍可下载。

## 开发

后端是 Python（aiohttp）服务，前端界面由项目作者使用 Codex 生成并改造，使用原生 JavaScript，无构建步骤。页面位于 `app/server/memo_native/web/assets/homecloud/`，通过 `/api/*` 连接真实后端。同步任务走 `/api/sync/jobs*`，文件、相册、登录与设备均接入真实 API。

本地预览示例（在开发机仓库根目录执行）：

```powershell
$env:PYTHONPATH = "fnos-app/memosync/app/server;vendor"
$env:MEMOSYNC_ALLOW_ANY_LOCAL = "1"
python -m memo_native.server --host 127.0.0.1 --port 18081 --data-dir <预览数据目录>
```

- `MEMOSYNC_ALLOW_ANY_LOCAL=1` 仅用于 Windows 桌面预览，让同步表单可以接受本机路径；fnOS 打包运行时只允许 `/volN` 下的路径。
- 本地独立浏览器中 fnOS 目录选择器不可用，“选择”按钮会提示请在 fnOS 桌面应用中打开，仍可手动填路径；正式 fnOS 宿主中点击“选择”会调用 `sdk.pickUserFile({directory:true, ...})` 拉起系统目录选择器，选中的目录自动授权并填回本地路径输入框。华为存储路径在应用内用 `/api/files` 目录列表“浏览”选择。
- 预览数据目录包含华为账号登录态，不要提交到仓库。

## fnOS 平台适配

已参考飞牛应用开放平台文档：

- [应用入口 / App WebUI 容器](https://developer.fnnas.com/docs/core-concepts/app-entry/)：`app/ui/config` 增加 `feature.app`，移动端使用自定义导航栏并跟随宿主背景色。
- [图标](https://developer.fnnas.com/docs/core-concepts/icon/)：包图标与入口图标均为 64×64、256×256 PNG，圆角主体，文件小于 1 MB。应用图标为本项目原创的文件夹与双向同步箭头设计，未使用华为或 MemoSpace 官方客户端图标资源。
- [平台配置](https://developer.fnnas.com/api/platform-config/) 与 [页面交互](https://developer.fnnas.com/api/page/ui/)：通过 `@trimjs/web-app` 的 `getPlatformConfig()` 和 `$on('os/theme')` 跟随 fnOS 浅色/暗色主题；使用 `setTitle()` 设置页面标题。
- [调用方式](https://developer.fnnas.com/api/calling/)：`manifest` 已声明 `micro_app=true`，`config/resource` 只声明实际需要的 `trim.file.userAccess` Scope。
- [上架应用](https://developer.fnnas.com/docs/quick-started/publish-application/)：正式发布前需使用开发者证书签名，不能用 `--nosign` 的本地调试包上架。

官方开发者文档没有给出独立的完整视觉/配色规范；页面采用卡片式布局与交互，主题色为 fnOS 蓝色系（主色 `#0066ff` / 暗色 `#6b96ff`），同时通过 SDK 读取宿主主题。主题会监听 `os/theme` 实时切换，并以 2.5 秒轮询、窗口聚焦/重新可见时刷新作为兜底，不需要关闭重开应用。

侧边栏针对窗口较窄或较矮的情况做了适配：桌面宽度下加宽到 244px，窄窗口保持至少 232px；窗口高度低于 850px 时自动压缩导航间距，避免滚动条挤压品牌名和导航文字。页面滚动条改为细的透明轨道，侧边栏滚动条隐藏（仍可滚动），不再出现醒目的白色滑块。

## 已知限制

- 华为账号目前仅支持扫码（设备码 OAuth 授权）登录，未接账号密码 + 短信验证码登录。
- 部分仓库能力尚未提供界面入口：移动/复制、任务中心、重复照片扫描、相册新建/删除/分享、插件管理、设备重启/关机/磁盘休眠、USB 弹出等。
- 预览使用的临时登录态与测试文件需要在交付前清理。

## 开源仓库说明

本仓库只收录源代码与公开示例截图，不包含 `memosync.fpk` 构建产物、`app/server/vendor` 第三方轮子、视频成片或预览登录态。运行前请按 `app/server/requirements.txt` 安装依赖；OAuth 凭据不要写入代码，请通过环境变量 `HUAWEI_OAUTH_CLIENT_ID` 与 `HUAWEI_OAUTH_CLIENT_SECRET` 提供。

设备局域网访问由独立实现 `app/server/memo_native/local_device.py` 承担；云端 OAuth/设备发现/MQTT `startService` 由独立实现 `app/server/memo_native/cloud_client.py` 承担。`app/server/memo_native/api/` 只保留来自 xiasi0/ha-huawei-smarthome 的账号登录与会话辅助代码（GPL-3.0）。局域网层使用设备控制面（`httpsUrl`）和数据面（`dataHttpsUrl`）的 `Token` / `Cookie` / `Dest-File` 请求头，支持文件列表、相册、回收站、下载、上传、新建目录、重命名和删除到回收站。

## 访问密码

应用监听局域网端口，除 `/api/auth/status`、`/api/auth/setup`、`/api/auth/login`、`/api/auth/logout` 外，所有 `/api/*` 都需要访问会话。首次打开需要在页面设置访问密码（至少 8 位）；密码以 PBKDF2-HMAC-SHA256 哈希保存在数据目录的 `access_auth.json`（权限 0600）。写操作还要求 `X-Memosync-CSRF: 1` 且同源 Origin。

访问会话在浏览器中保持 7 天，哈希后的会话记录保存在数据目录的 `access_sessions.json`，应用重启不会掉登录。退出、锁定应用（“关于 → 锁定应用”）或修改访问密码（“关于 → 修改访问密码”）后会失效。忘记密码时停止应用并删除 `access_auth.json` 与 `access_sessions.json` 后重新设置。

## 许可

账号登录与会话辅助实现来自 [xiasi0/ha-huawei-smarthome](https://github.com/xiasi0/ha-huawei-smarthome)（GPL-3.0）；云端 OAuth/设备发现/MQTT `startService` 与局域网设备 API 为本项目独立实现，依据对官方客户端与设备接口的协议观察。本应用整体按 GPL-3.0 分发，详见 `LICENSE` 与 `NOTICE.md`。
