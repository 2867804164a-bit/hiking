# 网页端 · Ridgefold

[打开网页端](https://composite-plausibly-system.ngrok-free.dev/) · [下载网页与服务端源码](https://github.com/2867804164a-bit/hiking/releases/download/v1.0.0-preview.1/Ridgefold-Web-1.0.0-Source.zip)

电脑、平板和手机都可以使用。首次访问若看到 ngrok 提示，核对网址后点 **Visit Site**。网页版需要联网，登录后在「个人中心」底部可以核对平台和服务器。更换浏览器或切换到应用后，用同一账号登录即可继续查询云端方案。

## 手机添加到主屏幕

- **iOS** 在 Safari 打开 [iOS 网页入口](https://composite-plausibly-system.ngrok-free.dev/?platform=ios)，点分享，选择「添加到主屏幕」。
- **安卓** 在 Chrome 打开 [安卓网页入口](https://composite-plausibly-system.ngrok-free.dev/?platform=android)，从菜单中选择「添加到主屏幕」或「安装应用」。

## 源码位置

| 文件 | 用途 |
| --- | --- |
| [public/index.html](../public/index.html) 和 [public/app.js](../public/app.js) | 浏览器入口与导航 |
| [public/mobile.js](../public/mobile.js) 和 [public/mobile.css](../public/mobile.css) | 手机键盘、触控、安全区和平台标识 |
| [public/ios.webmanifest](../public/ios.webmanifest) 和 [public/android.webmanifest](../public/android.webmanifest) | 两个手机网页的启动入口 |
| [public/](../public/) | 地图、路线、装备、界面脚本和样式 |
| [server/](../server/) 和 [business.js](../business.js) | 多人服务、账号、数据库和同步接口 |
| [Build-WebAssets.ps1](Build-WebAssets.ps1) | 在 Windows 上生成服务程序读取的网页资源包 |

## 构建资源

在仓库根目录或网页源码包的根目录打开 PowerShell，运行以下命令。

```powershell
.\web\Build-WebAssets.ps1
```

生成的 `web/assets.zip` 包含 `public/` 里的网页资源。也可通过 `-OutputPath` 指定一个新文件。脚本会检查入口文件和路线数据，并保留已有压缩包。

网页依赖同源的 `/api/` 服务，单独打开 HTML 无法登录。源码包附带服务端源码，未附 Windows 运行库、用户数据或隧道令牌。已有匹配版本服务程序时，先备份原资源包，关闭服务后将新文件放到 `服务程序/assets.zip`，再启动服务。

## 验证范围

已在 Chromium 安卓模拟环境和 WebKit iPhone 模拟环境中检查登录、上传头像、上传私密 GPX、地球选点及横竖屏。
