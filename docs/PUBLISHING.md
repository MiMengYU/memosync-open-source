# 发布到 GitHub

当前仓库已发布到 <https://github.com/MiMengYU/memosync-open-source>（公开仓库，`main` 分支）。以下步骤用于迁移、重新发布或从 fork 发布；下面两种方式任选其一。建议先建私有仓库确认内容，再改为公开。

## 方式 A：GitHub 网页 + Git 命令（无需安装 gh）

1. 登录 GitHub，点击 **New repository**；
2. 仓库名示例：`memosync`；
3. **不要勾选** “Add a README file”、“Add .gitignore”、“Choose a license”，保持空仓库；
4. 创建后复制仓库地址（HTTPS 或 SSH）；
5. 在本仓库根目录执行：

```powershell
cd memosync-open-source

# 确认本地提交和远程状态
git status
git log --oneline -3
git remote -v

# 添加远程并首次推送（把 URL 换成你的仓库地址）
git remote add origin https://github.com/<你的 GitHub 用户名>/<仓库名>.git
git push -u origin main
```

推送后，在 GitHub 仓库页面确认默认分支是 `main`。首次推送前建议先设为 Private，检查无误后再在 **Settings → General → Danger Zone** 改为 Public。

## 方式 B：GitHub CLI（已安装并登录 gh 时）

```powershell
cd memosync-open-source
gh auth status
gh repo create <仓库名> --public --source=. --remote=origin --push
```

想先私有仓库：

```powershell
gh repo create <仓库名> --private --source=. --remote=origin --push
```

检查后再在 GitHub 网页把仓库改为 Public。

## 推送前最后核对

```powershell
# 1) 是否仍有远程或未提交文件
git remote -v
git status

# 2) 是否包含不该提交的文件
git ls-files | Select-String -Pattern 'research|vendor|\.fpk$|\.mp4$|\.wav$|tokens\.json|device_credentials|sync_jobs|node_modules|remotion|promo'

# 3) 是否残留个人路径、昵称、设备号、密钥（按你自己的关键词补充检查）
git grep -n -I -E 'OAUTH_CLIENT_SECRET =|C:\\Users|Downloads\\'
```

`git grep` 中 `refresh_token`/`access_token` 字段名是协议代码的一部分，不是凭据。若发现真实密钥或个人信息，请先处理并轮换凭据，再推送。

不要在开源文档、Issue 或提交说明中写入真实的昵称、设备序列号、本地路径或账号标识；检查和脱敏时也请使用占位符。

## 注意事项

- 不要把旧工作区中的 `research/`、原始安装包、旧截图、视频成片、`memosync-video-kit-*.zip`、`*.fpk` 或预览数据目录加入仓库；
- 不要在 GitHub Release 中上传含个人信息或密钥的截图/压缩包；
- 如果以后添加 GitHub Actions 或 Release，请先在私有仓库确认构建产物不含 `.env`、`tokens.json`、`device_credentials.json`。
- 远端认证由本机 Git 凭据管理器、SSH key 或 `gh auth login` 处理；本项目不会也不应保存你的 GitHub token。
