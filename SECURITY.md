# 安全说明

## 报告漏洞

如果你发现本仓库存在凭据泄露、个人信息残留、权限绕过、任意文件访问或设备凭据泄露等问题：

1. 不要公开提交包含真实 token、账号、设备序列号或私人截图的 issue；
2. 优先使用 GitHub 仓库的 **Security → Report a vulnerability** 私下报告；
3. 或在联系仓库维护者时只提供脱敏后的描述与复现步骤。

不要在报告里发送 `refresh_token`、`access_token`、`device_credentials.json`、`tokens.json`、二维码登录链接或真实设备地址。

## 仓库中的凭据策略

- 不提交真实 OAuth `client_secret`、账号密码、短信验证码、token、设备 session 或 Cookie。
- OAuth 凭据通过环境变量提供：
  - `HUAWEI_OAUTH_CLIENT_ID`（可选，默认 `105739747`）
  - `HUAWEI_OAUTH_CLIENT_SECRET`（必填，用户自行提供）
- `.env`、`.env.*`（`.env.example` 除外）、`tokens.json`、`device_credentials.json`、`sync_jobs.json` 等已在 `.gitignore` 中忽略。
- 运行时数据应放在 `--data-dir` 指定的私有目录；不要将预览数据目录打包、上传或提交。
- 如果曾经误提交过凭据，请先撤销/轮换对应凭据，再考虑清理 Git 历史；仅删除文件不能使已经公开的 token 失效。

## 运行注意事项

- 本项目为非官方实现，设备本地 API 未公开，固件升级可能导致行为变化或失效。
- 正式 fnOS 应用运行时只允许 `/volN` 下的同步路径；`MEMOSYNC_ALLOW_ANY_LOCAL=1` 仅用于本地预览。
- 二维码登录使用华为官方设备码授权流程；请确认扫码设备与授权页面属于你本人。
- 使用前备份重要数据；不要将服务暴露到不受信任的公网环境。
- 仅在你拥有或获准管理的设备与账号上使用；请自行评估厂商条款与合规风险。

## 支持的版本

安全修复优先针对仓库默认分支的最新代码。旧提交、旧发布包或第三方 fork 不在维护范围内。
