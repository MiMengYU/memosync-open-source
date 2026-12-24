# 参与贡献

感谢你愿意改进 MemoSync / 家庭存储管家。提交前请阅读以下约定。

## 许可

本项目以 GPL-3.0 分发。提交贡献即表示你同意以 GPL-3.0 许可你的贡献，并确认你拥有相应代码的提交权利。来自其他项目的代码请保留其原始版权与许可声明，并在 `NOTICE.md` 中补充来源。

## 不要提交的内容

- 真实华为账号、手机号、邮箱、昵称、头像、设备序列号或 MAC 地址；
- `tokens.json`、`device_credentials.json`、`sync_jobs.json`、Cookie、二维码登录链接；
- 真实 `HUAWEI_OAUTH_CLIENT_SECRET`；本地请使用 `.env` 或环境变量，仓库只保留 `.env.example`；
- 私人照片、截图或录屏；公开示例请确认有可再分发许可；
- 原始华为安装包、`research/` 逆向文件、第三方 wheel/二进制包、`*.fpk`、`node_modules`、`out`、视频成片或音视频工程；
- 本地绝对路径（如 Windows 用户目录）或只适用于某台机器的日志。

## 提交前检查

```powershell
# 在仓库根目录
git status
git diff --check
git diff --cached --check
```

如修改 Python 代码，建议至少运行语法检查：

```powershell
python -m compileall fnos-app/memosync/app/server/memo_native
```

如果进入 `fnos-app/memosync/app/server` 运行本地预览，请使用独立的临时 `--data-dir`，不要把该目录提交。

## 代码风格

- 保持与现有代码一致的风格；不要无必要地重排上游文件；
- UI 变更请同时确认浅色/暗色主题和窄窗口布局；
- 涉及云授权/设备协议时，优先在说明中给出脱敏后的请求与响应示例；
- 不要提交与本次改动无关的格式化或重命名。

## 问题反馈

Bug 报告请提供：版本、fnOS 版本、设备型号/固件版本（可隐藏序列号）、最小复现步骤、脱敏后的日志。安全漏洞请按 [SECURITY.md](SECURITY.md) 私下报告。
