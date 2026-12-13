# Ridgefold · 户外徒步

[![下载最新稳定版](https://img.shields.io/badge/下载-最新稳定版-5b7e32?style=for-the-badge)](https://github.com/2867804164a-bit/hiking/releases/latest)
[![Windows](https://img.shields.io/badge/Windows-x64-171717?style=for-the-badge)](https://github.com/2867804164a-bit/hiking/releases/latest/download/Ridgefold-Windows-x64.zip)
[![Android](https://img.shields.io/badge/Android-APK-171717?style=for-the-badge)](https://github.com/2867804164a-bit/hiking/releases/latest/download/Ridgefold-Android.apk)
[![Web](https://img.shields.io/badge/Web-在线使用-171717?style=for-the-badge)](https://composite-plausibly-system.ngrok-free.dev/)

规划行囊、查找路线、记录轨迹，和同路山友组队。各端连接同一服务器，用同一账号继续使用。

| 平台 | 使用或下载 | 开发与维护 |
| --- | --- | --- |
| Windows 10/11 x64 | [便携版 ZIP](https://github.com/2867804164a-bit/hiking/releases/latest/download/Ridgefold-Windows-x64.zip) · 解压后双击「打开 Ridgefold.cmd」 | [部署说明](deploy/) |
| Android 8+ | [签名 APK](https://github.com/2867804164a-bit/hiking/releases/latest/download/Ridgefold-Android.apk) | [源码](https://github.com/2867804164a-bit/hiking/releases/latest/download/Ridgefold-Android-Source.zip) · [构建](android/) |
| iPhone / iPad | [使用 Safari 打开](https://composite-plausibly-system.ngrok-free.dev/?platform=ios)并添加到主屏幕 | [Xcode 源码](https://github.com/2867804164a-bit/hiking/releases/latest/download/Ridgefold-iOS-Source.zip) · [仅限 Mac 模拟器](https://github.com/2867804164a-bit/hiking/releases/latest/download/Ridgefold-iOS-Simulator.zip) |
| Web | [直接访问](https://composite-plausibly-system.ngrok-free.dev/) · [网页资源](https://github.com/2867804164a-bit/hiking/releases/latest/download/Ridgefold-Web.zip) | [网页和服务端源码](https://github.com/2867804164a-bit/hiking/releases/latest/download/Ridgefold-Web-Source.zip) |
| Windows 服务端 | [服务端更新包](https://github.com/2867804164a-bit/hiking/releases/latest/download/Ridgefold-Server-Windows-x64.zip) | 首次自建请解压 Windows 便携版，按[主机指南](deploy/)操作 |

[全部稳定版下载](https://github.com/2867804164a-bit/hiking/releases/latest) · [SHA-256 校验清单](https://github.com/2867804164a-bit/hiking/releases/latest/download/SHA256SUMS.txt) · [历史版本](https://github.com/2867804164a-bit/hiking/releases)

**升级提醒**　旧版 Android 调试包不能直接覆盖。先确认账号和云端数据，导出本地方案后再迁移。iOS 未提供签名 IPA。公网网页需要主机在线，首次访问如有提示请核对域名后点 Visit Site。

## 仓库结构

[更新日志](CHANGELOG.md) · [自动构建记录](https://github.com/2867804164a-bit/hiking/actions/workflows/ridgefold.yml)

网页端构建入口在 [web/](web/)，各端共用的界面和数据在 [public/](public/)，账号及同步服务在 [server/](server/) 和 [business.js](business.js)。

```text
hiking/
├── ci/                  # 版本、静态检查、打包和发布
├── deploy/              # Windows 主机自动更新与回滚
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

合并至 `main` 后，GitHub Actions 自动检查、构建、测试、签名并发布。任何必需检查失败，原有稳定版保持可下载。正式包文件名不含版本号。各端实际版本以最新发布页和应用「设置与离线备份 → 软件更新」为准。

- [发布、下载与升级手册](docs/DELIVERY.md)
- [Windows 服务器自动部署、数据库备份与回滚](deploy/README.md)
- [构建记录](https://github.com/2867804164a-bit/hiking/actions/workflows/ridgefold.yml) · [更新日志](CHANGELOG.md)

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
