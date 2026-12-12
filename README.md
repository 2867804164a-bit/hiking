# Ridgefold · 户外徒步

规划行囊、查看路线、记录徒步经历，或在同一路线上寻找队友。网页端、iOS 端和安卓端共用服务器。用同一账号登录，即可在不同设备上继续使用。

## 1.1.0 画廊版

首页滑过黑岩山脊可以唤醒青苔，下滑进入广场。左上菜单打开行囊、装备库、轨迹和雾线来信。底栏依次为首页、消息、发布、匹配、我的。所有入口共用同一套账号与联网数据。

## 选择你的平台

| 平台 | 直接使用 | 源码与构建 |
| --- | --- | --- |
| **Windows x64** | [下载便携 ZIP](https://github.com/2867804164a-bit/hiking/releases/download/v1.1.0/Ridgefold-Windows-1.1.0.zip)，完整解压后双击「打开 Ridgefold.cmd」 | [构建及自建服务](windows/) |
| **网页端** | [浏览器打开](https://composite-plausibly-system.ngrok-free.dev/) · [手机添加到主屏幕](web/#手机添加到主屏幕) | [网页端目录](web/) · [下载网页与服务端源码](https://github.com/2867804164a-bit/hiking/releases/download/v1.1.0/Ridgefold-Web-1.1.0-Source.zip) |
| **iOS 端** | [iPhone / iPad 用 Safari 打开](https://composite-plausibly-system.ngrok-free.dev/?platform=ios) | [iOS 工程](ios/) · [下载 Xcode 源码](https://github.com/2867804164a-bit/hiking/releases/download/v1.1.0/Ridgefold-iOS-1.1.0-Source.zip) |
| **安卓端** | [下载安卓测试 APK](https://github.com/2867804164a-bit/hiking/releases/download/v1.1.0/Ridgefold-Android-1.1.0-debug.apk) · [用浏览器打开](https://composite-plausibly-system.ngrok-free.dev/?platform=android) | [安卓工程](android/) · [下载 Android Studio 源码](https://github.com/2867804164a-bit/hiking/releases/download/v1.1.0/Ridgefold-Android-1.1.0-Source.zip) |

[查看 1.1.0 发布文件和校验值](https://github.com/2867804164a-bit/hiking/releases/tag/v1.1.0)

安卓 APK 使用调试签名，尚未做真机测试。iOS 提供 Xcode 工程，[模拟器应用](https://github.com/2867804164a-bit/hiking/releases/download/v1.1.0/Ridgefold-iOS-1.1.0-Simulator.zip) 供 Mac 上的 iOS 模拟器使用，未签名，无法直接安装到 iPhone。手机网页无需安装应用。首次打开网页若出现 ngrok 提示，确认地址后点 **Visit Site**。

## 仓库结构

[更新日志](CHANGELOG.md) · [自动构建记录](https://github.com/2867804164a-bit/hiking/actions/workflows/ridgefold.yml)

网页端构建入口在 [web/](web/)，各端共用的界面和数据在 [public/](public/)，账号及同步服务在 [server/](server/) 和 [business.js](business.js)。

```text
hiking/
├── windows/             # Windows 便携包构建和管理脚本
├── web/                 # 网页端说明与资源打包脚本
├── ios/                 # iOS 端 Xcode 工程
├── android/             # 安卓端 Android Studio 工程
├── server/              # 各端共用的联网服务
├── business.js          # 后端业务规则、SQLite 数据库与 /api/* 接口
├── public/              # 前端页面、脚本、样式与静态资源（原 assets.zip 内容）
│   ├── index.html       # 主入口页面
│   ├── gallery.js       # 正式画廊组件，与 gallery.css 和双层 WebP 一起加载
│   ├── style.css        # 全局样式表
│   ├── ui.js            # 公共图标、状态与基础工具函数
│   ├── app.js           # 多人版入口与导航
│   ├── packs.js         # 【我的行囊】方案管理、克重计算与本地备份
│   ├── catalog.json     # 【装备库】86 品牌 2,314 件装备数据
│   ├── community.js     # 【山野记录】经历/路线/交通/装备发布与可见范围管理
│   ├── globe.js         # 【PARTNERS】3D 地球渲染
│   ├── atlas.js         # 【PARTNERS】目的地路线面板与组队匹配
│   ├── routes.json      # 【PARTNERS】400 条内置徒步路线
│   ├── earth-detail.json # 放大地球时使用的 Natural Earth 陆地与水系
│   └── center.js        # 【个人中心】账号登录、云端方案同步、我的记录与邀请
├── docs/
│   └── 使用说明.txt     # 运行与部署说明
└── .gitignore           # 忽略 exe / dll / 本地数据库 / 压缩包
```

> **提示**：`Trailpack.exe`、`*.dll`、`connector.tar.xz` 等 Windows 运行环境文件体积较大且无需多人改代码，建议放在 GitHub 右侧的 **Releases** 中供下载，不要直接传进代码分支。

## 构建和发布

Windows 10/11 x64 安装 PowerShell 7、Node.js 24 和 Git。在仓库根目录执行以下命令。构建会验证旧发行包的 SHA-256，仅复用运行库、许可证和隧道组件，再从当前代码编译服务和打包资源。已有 dist/Ridgefold-Windows 时先将其移出并保留其中的用户数据。

```powershell
./windows/build.ps1
npm install --no-save --no-package-lock playwright@1.56.1
node tests/browser.cjs --globe
node tests/browser.cjs
```

本机测试默认使用 Edge。测试创建隔离数据库。已有部署升级前请停服并备份整个目录，保留「用户数据」和「联网设置」。详见 [Windows 使用说明](windows/使用说明.txt)。

合并请求与 main 推送会构建 Windows、Web、Android 和 iOS 模拟器。发布前同步 VERSION、应用版本和更新日志，在通过验证的提交上推送与 VERSION 相符的 v 版本标签。只有三个构建任务均通过才会生成 GitHub Release 和 SHA256SUMS.txt。不要上传真实数据库、配置令牌或签名材料。

## 两人防冲突分工（UI 界面 vs 数据后端）

| 负责人 | 负责方向 | 专属修改文件（互不交叉） |
| :--- | :--- | :--- |
| **AM** | **UI 与前端交互**：页面排版、配色字体、按钮/弹窗/卡片样式、动画与响应式适配 | `public/index.html`、`public/style.css`、`public/ui.js`、`public/app.js`、各页面渲染模板（`packs.js` / `center.js` / `atlas.js` / `community.js` / `globe.js` 的界面部分） |
| **JY** | **数据与后端逻辑**：数据库表结构、`/api/*` 接口、GPX/照片解析、记录可见范围、装备库与路线数据维护 | `business.js`、`public/catalog.json`、`public/routes.json`、`public/photo-sources.json` |

> **协作小约定**：UI 需要新数据时，先由成员 JY 在 `business.js` 或 JSON 里加好接口/字段并告知字段名，成员 AM 再去前端页面里渲染展示，避免两人同时改同一个 `.js` 文件导致冲突。

## 新手防打架协作流程（GitHub Desktop）

1. **各自建分支，不直接改 `main`**：AM `dev-ui`，JY建 `dev-data`。
2. **每次开始前先点 `Fetch origin` / `Pull`**：确保自己手上是最新代码。
3. **只改自己分工表里的文件**：改完后在 GitHub Desktop 写一句改动说明，点 **Commit** → **Push**。
4. **合并到 `main`**：在 GitHub 网页端发起 **Pull Request (PR)**，双方确认无误后再点合并。
