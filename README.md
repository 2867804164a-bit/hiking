# Ridgefold · 户外徒步

规划行囊、查看路线、记录徒步经历，或在同一路线上寻找队友。网页端、iOS 端和安卓端共用服务器。用同一账号登录，即可在不同设备上继续使用。

## 选择你的平台

| 平台 | 直接使用 | 源码与构建 |
| --- | --- | --- |
| **网页端** | [浏览器打开](https://composite-plausibly-system.ngrok-free.dev/) · [手机添加到主屏幕](web/#手机添加到主屏幕) | [网页端目录](web/) · [下载网页与服务端源码](https://github.com/2867804164a-bit/hiking/releases/download/v1.0.0-preview.1/Ridgefold-Web-1.0.0-Source.zip) |
| **iOS 端** | [iPhone / iPad 用 Safari 打开](https://composite-plausibly-system.ngrok-free.dev/?platform=ios) | [iOS 工程](ios/) · [下载 Xcode 源码](https://github.com/2867804164a-bit/hiking/releases/download/v1.0.0-preview.1/Ridgefold-iOS-1.0.0-Source.zip) |
| **安卓端** | [下载安卓测试 APK](https://github.com/2867804164a-bit/hiking/releases/download/v1.0.0-preview.1/Ridgefold-Android-1.0.0-debug.apk) · [用浏览器打开](https://composite-plausibly-system.ngrok-free.dev/?platform=android) | [安卓工程](android/) · [下载 Android Studio 源码](https://github.com/2867804164a-bit/hiking/releases/download/v1.0.0-preview.1/Ridgefold-Android-1.0.0-Source.zip) |

[查看 1.0.0 预发布文件和测试范围](https://github.com/2867804164a-bit/hiking/releases/tag/v1.0.0-preview.1)

安卓 APK 使用调试签名，尚未做真机测试。iOS 提供 Xcode 工程，尚未在 Mac 上编译签名，暂无可直接安装的 IPA。手机网页无需安装应用。首次打开网页若出现 ngrok 提示，确认地址后点 **Visit Site**。

## 仓库结构

网页端构建入口在 [web/](web/)，三端共用的界面和数据在 [public/](public/)，账号及同步服务在 [server/](server/) 和 [business.js](business.js)。

```text
hiking/
├── web/                 # 网页端说明与资源打包脚本
├── ios/                 # iOS 端 Xcode 工程
├── android/             # 安卓端 Android Studio 工程
├── server/              # 三端共用的联网服务
├── business.js          # 后端业务规则、SQLite 数据库与 /api/* 接口
├── public/              # 前端页面、脚本、样式与静态资源（原 assets.zip 内容）
│   ├── index.html       # 主入口页面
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
│   └── 使用说明.txt     # 原版运行与部署说明
└── .gitignore           # 忽略 exe / dll / 本地数据库 / 压缩包
```

> **提示**：`Trailpack.exe`、`*.dll`、`connector.tar.xz`、`*.cmd` 等 Windows 运行环境文件体积较大且无需多人改代码，建议放在 GitHub 右侧的 **Releases** 中供下载，不要直接传进代码分支。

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
