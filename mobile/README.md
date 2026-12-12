# Ridgefold 手机版 · 1.0.0

| 手机系统 | 版本 | 入口 | 使用方式 |
| --- | --- | --- | --- |
| 安卓 | 网页版 | [安卓端 · 网页版](https://composite-plausibly-system.ngrok-free.dev/?platform=android) | 用 Chrome 打开，菜单中选择添加到主屏幕或安装应用 |
| 安卓 | 应用工程 | [安卓端 · Android Studio](android/) | 构建 APK，按安卓端说明安装 |
| iOS | 网页版 | [iOS 端 · 网页版](https://composite-plausibly-system.ngrok-free.dev/?platform=ios) | 用 Safari 打开，点分享后添加到主屏幕 |
| iOS | 应用工程 | [iOS 端 · Xcode](ios/) | 在 Mac 上编译和签名，支持 iPhone 与 iPad |

网页版和应用版均需联网。首次打开网页若出现 ngrok 提示，核对地址后点 Visit Site。登录后从「个人中心」底部核对平台和服务器。不同浏览器与应用各自保存登录状态，使用同一账号即可继续访问云端行囊、路线登记和聊天。

两个应用均使用系统网页组件运行共用界面，设备端工程负责文件选择、下载、网络错误处理和页面导航。网页代码在 [public](../public/)，可通过 [安卓端清单](../public/android.webmanifest) 与 [iOS 端清单](../public/ios.webmanifest) 区分应用入口。修改公网域名时需同步修改两个工程、本文档和仓库首页，再重新构建应用。域名为公开地址，隧道令牌只保存在服务器主机。

## 验证范围

- 网页已在 Chromium 安卓模拟环境和 WebKit iPhone 模拟环境中检查登录、头像、GPX、地球选点及横竖屏。
- 安卓应用已使用 SDK 36 编译测试包并校验调试签名，尚未做安卓真机测试。
- iOS 应用已检查 Swift 语法、项目引用、配置和图标。尚未在 Xcode 编译或签名。
