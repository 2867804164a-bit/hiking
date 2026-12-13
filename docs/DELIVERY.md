# Ridgefold 正式发布与更新指南

如首次打开出现 ngrok 访问提示，请先核对域名是否为 `composite-plausibly-system.ngrok-free.dev`，确认后选择 **Visit Site**。不要清除已有网站数据。

[最新稳定版](https://github.com/2867804164a-bit/hiking/releases/latest) · [固定下载入口](../README.md) · [主机运维](../deploy/README.md)

## 普通用户

1. 连接自己原来使用的服务器。左上角菜单打开「设置与离线备份 → 软件更新」。界面显示当前网页版本，原生客户端另显示应用版本。
2. 页面打开、重新可见及前台每 5 分钟检查当前服务器。点「检查更新」会额外读取 GitHub 的最新正式版本。若 GitHub 暂不可用，仍能检查本站。若服务器尚未部署新版，请等待主机更新。
3. 有网页更新时，先完成表单编辑、同步行囊，再点「刷新并更新」，保持原网址、页面和账号。首次从 1.1.0 过渡需手动刷新一次。备份入口可导出本机方案。
4. Windows 客户端用浏览器访问同一网址即可。更换便携包时请解压到新目录，避免覆盖旧数据。普通用户点「打开 Ridgefold.cmd」，「启动.cmd」用于自建主机。
5. Android 在设置中下载正式 APK，通过系统安装器确认升级。从 1.2.0 起使用同一签名和递增版本代码。1.1.0 调试版不能覆盖安装。换版前先在浏览器用同一账号核实云端内容，导出本机方案并保留账号凭据，确认本机没有未同步内容后再考虑卸载旧调试包。升级不会主动卸载旧版。
6. iPhone 用 Safari 打开网站并添加到主屏幕。Simulator.zip 仅供 Mac 上的 Xcode 模拟器。真机安装、TestFlight 仍需开发团队在 Xcode 中配置 Apple 签名。

下载前缀为 `https://github.com/2867804164a-bit/hiking/releases/latest/download/`。在同一发布页取得下载包和 SHA256SUMS.txt，使用 `Get-FileHash -Algorithm SHA256 文件名` 对照。若下载期间恰好发布新版本，使用该版本发布页中带标签的链接重新获取，避免混用。

## 维护人员

- 正式网页在 public/，由 Windows .NET Framework 宿主读取 assets.zip，并通过 Jint 运行 business.js、用系统 SQLite 存取数据。Web.zip 内是网页资源，不能代替同源 API 服务。
- Windows 10/11 x64 便携包提供浏览器入口和主机管理工具。服务端更新包只含 VERSION 及「服务程序」，由独立更新器使用。保留「用户数据」「联网设置」、旧配置和全部上传内容。
- 安卓原生壳使用 JDK 17、Gradle 8.11.1、Android SDK 36。iOS 使用 UIKit 和 WKWebView。各端共用网页和同源服务。网址变更时需同步两个移动工程及 Windows 打开脚本。
- 服务主机按[部署指南](../deploy/README.md)配置固定 HTTPS、备份和 Watch。公网必须保持主机和隧道在线。主机本地拉取已发布包，不向 CI 提供数据库、服务器令牌或桌面登录权限。请限制 main 合并、仓库写入和发布权限，审核更改工作流、更新器及依赖的提交。

## 自动构建

1. 从最新 main 建分支，检查变更没有密码、凭据、用户资料或构建缓存，发起合并请求。PR 运行静态检查、版本保护测试和平台构建，不使用发布签名或发布权限。
2. 推送或合并到 main 后再对合并提交执行完整构建。同一分支的流程串行，发布前确认主分支仍指向本次提交。快速连续合并时只发布包含全部变更的最新提交。Actions 页手动选择 main 运行可重试。已经发布的提交不会重复发版。
3. VERSION 表示目标版本下限。首次升级到 1.2.0，之后默认用上一个稳定版本的补丁号加一。大版本或次版本由开发者提高 VERSION。使用 X.Y.Z，X 在 1 至 2099 之间，Y 和 Z 各 0 至 999。构建号为 X × 1000000 + Y × 1000 + Z。构建时同步安卓、iOS、网页和 Windows，不需要提交机器生成的版本提交或手动打标签。
4. 可在 CHANGELOG.md 增加对应版本标题和面向用户的摘要。系统自动收集自上一稳定标签以来的提交、对比与构建链接。操作记录在 GitHub Actions，动态日志在对应 Release。
5. Windows 构建会按固定 SHA-256 校验旧版依赖包 v1.0-windows-bundle。保留此历史发布。检查数据库升级、WAL 备份、异常中止、恢复、浏览器跨账号交互、服务切换与回滚。另两个任务构建 Android 和 iOS 模拟器，随后核验八个包的名称、内容、版本、完整性和敏感文件。
6. 仅在 main 全部成功后，单独签名 APK，校验证书指纹，生成散列清单，创建草稿。逐文件对比 GitHub 返回的 SHA-256 后才将草稿设为最新稳定版。失败时保留上一个正式版。未通过检查的构建产物不可分发，开发构建中的未签名 APK 不可安装。

## 凭据与恢复

签名配置保存在 GitHub Actions 加密 Secret `RIDGEFOLD_ANDROID_SIGNING`。内容为单行 JSON，字段 store 为 PKCS#12 的 Base64，password 为密码，别名 ridgefold。签名步骤只在受信任的 main 上使用，私钥文件在临时目录，任务退出时清理。不要将密钥、密码、令牌、生产数据、调试转储或含凭据的备份提交到 Git。请在受控离线位置保管私钥及其解密材料，遗失后无法沿用原签名。不可随意更换工作流中的证书指纹。

若发布失败，先看失败任务日志，修复后重新运行。相同提交可继续其草稿。若旧提交遗留同名草稿，先核实没有对应正式发布，再由维护者在 Releases 整理该草稿。绝不覆盖已发布的版本。发布后若出现业务回归，服务器可先执行 Rollback，客户端通过修复或还原代码并合并 main 发布更高版本。回滚不应覆盖新增用户记录。

## Windows 本地复测

使用干净的 Git 克隆，安装 PowerShell 7.2+、Python 3.10+、Node.js 24、Edge 和 .NET Framework 4.8。下列命令在项目根目录执行。本地 stamp 会修改工作副本，版本号请换为要验证的版本。旧 dist 如有用户数据须先完整备份并移出。

```powershell
python ci/release.py lint
python ci/test_delivery.py
python ci/version.py stamp 1.2.0 (git rev-parse HEAD)
./windows/build.ps1
pwsh -NoProfile -File tests/database.ps1
pwsh -NoProfile -File tests/deploy.ps1 -LiveSmoke
npm install --no-save --no-package-lock --ignore-scripts playwright@1.56.1
node tests/browser.cjs --globe
node tests/browser.cjs
```

Android 和 iOS 本机构建分别见 [Android](../android/) 和 [iOS](../ios/)。浏览器模拟和模拟器编译不代表已经通过真机验收。
