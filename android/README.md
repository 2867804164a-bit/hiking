# Ridgefold 安卓端 · 应用工程

[下载安卓测试 APK](https://github.com/2867804164a-bit/hiking/releases/download/v1.1.0/Ridgefold-Android-1.1.0-debug.apk) · [下载安卓源码](https://github.com/2867804164a-bit/hiking/releases/download/v1.1.0/Ridgefold-Android-1.1.0-Source.zip)

自动构建使用临时调试证书，若与已安装版本签名不同不能直接覆盖。请先同步账号并导出本机方案，再决定是否卸载旧版。此 APK 供测试使用，已验证调试签名，尚未做真机测试。

版本 1.1.0，Android 8.0 及以上。用 Android Studio 打开本目录，入口为 `app/src/main/java/com/ridgefold/hiking/MainActivity.java`。这是使用 Android 系统 WebView 的联网客户端。仅申请联网权限。头像、照片、GPX 和备份通过系统文件选择器读写。

## 运行

1. 安装 JDK 17、Android SDK 36 和 Gradle 8.11.1。Android Studio 可以使用本机 Gradle，项目没有附带 Gradle 二进制文件。
2. 在 Android Studio 选择设备并运行 `app`，或在此目录执行 `gradle :app:assembleDebug`。
3. 调试包位于 `app/build/outputs/apk/debug/app-debug.apk`，分发测试时命名为 `Ridgefold-Android-1.1.0-debug.apk`。正式分发需配置自己的签名。
4. 登录后在「个人中心」底部确认显示「安卓端 · 应用版」。当前服务器在 `app/src/main/res/values/strings.xml` 的 `service_origin` 中配置，值为不带尾部斜线的 HTTPS 地址。

应用只在内置浏览器中打开同源页面，外部 HTTPS 链接交给系统浏览器。系统返回键优先关闭弹窗，然后返回上一页。请保持系统 WebView 为可用的新版。

直接使用手机浏览器可打开 [安卓端 · 网页版](https://composite-plausibly-system.ngrok-free.dev/?platform=android)。[查看三端入口](https://github.com/2867804164a-bit/hiking#选择你的平台)
