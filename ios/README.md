# Ridgefold iOS 端 · 应用工程

如首次打开出现 ngrok 访问提示，请先核对域名是否为 `composite-plausibly-system.ngrok-free.dev`，确认后选择 **Visit Site**。不要清除已有网站数据。

[下载 iOS 源码](https://github.com/2867804164a-bit/hiking/releases/latest/download/Ridgefold-iOS-Source.zip)

下载后用 Mac 打开 Xcode 工程。当前未提供已签名的 IPA 安装包。

支持 iPhone 和 iPad，部署目标 iOS 15.4 及以上。Swift、UIKit 和 WKWebView 客户端通过 HTTPS 访问共用服务器。使用系统照片和文件选择器上传，下载时可选「存储到文件」。支持从屏幕左边缘滑动返回。

## 运行

1. 在 Mac 上用 Xcode 16 或更新版本打开 `Ridgefold.xcodeproj`，选择 `Ridgefold` 方案和 iPhone 模拟器。
2. 若用真机，在 Signing & Capabilities 选择自己的开发团队，按需替换 Bundle Identifier 并签名。上传 TestFlight 需使用有效的 Apple 开发者分发配置。
3. 登录后在「个人中心」底部确认显示「iOS 端 · 应用版」。服务器在 `Ridgefold/AppDelegate.swift` 的 `home` 属性中配置，保留结尾的 `/?platform=ios`。
4. [下载 iOS 模拟器应用](https://github.com/2867804164a-bit/hiking/releases/latest/download/Ridgefold-iOS-Simulator.zip)，解压后拖到运行中的 Mac 上的 iOS 模拟器。自动构建使用 Xcode 的 iphonesimulator 目标，未签名、未做真机测试。

可在该目录检查模拟器构建。

```sh
xcodebuild -project Ridgefold.xcodeproj -scheme Ridgefold -configuration Debug -destination 'generic/platform=iOS Simulator' CODE_SIGNING_ALLOWED=NO build
```

直接使用 Safari 可打开 [iOS 端 · 网页版](https://composite-plausibly-system.ngrok-free.dev/?platform=ios)。[查看三端入口](https://github.com/2867804164a-bit/hiking#选择你的平台)
