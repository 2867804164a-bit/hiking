<!-- RIDGEFOLD-UI-HANDOFF-BEGIN PH-20261211-ridgefold-01 -->
## 山径行囊 Ridgefold · 手机端 UI 设计方案与交接（2026-12-11）

### 交接区

- 交接编号：PH-20261211-ridgefold-01
- 源对话编号：v1/default/jetski_remote_agents_3p_devbox/7ac99d4f-de31-4625-8bb9-5d1e003a9d41
- 用户确认范围：将交接文档、交互原型与视觉素材收入 `hiking` 仓库并推送至远端，以便在下个窗口直接读取接续工作（「你把它下载到这个 hiking 这个文档里面，交接的东西，然后我在下个窗口直接读取就好了。」「我不知道放在哪个文件夹好呀，你推荐一个，然后帮我放进去。」）；不改动仓库任何业务与前端代码
- 项目目录：/home/antigravity/2867804164a-bit/hiking
- 交接状态：材料已核对
- 更新时间：2026-12-11 09:03 -08:00

### 任务与版本

- 目标：为「山径行囊 Ridgefold」（仓库 `2867804164a-bit/hiking`）打磨并定稿「画廊白极简自然主义（Organic Gallery Minimalism / Hover Mask Effect）」风格的手机端 UI 方案，待用户在新窗口进一步细化或拍板后，按 AM（`dev-ui`）分工落地到前端代码。
- 范围与完成标准：
  - 当前阶段（手机端设计）：完成视觉风格定义、信息架构、白昼磨砂玻璃光学规范与高保真可交互原型（已完成并经 Chromium 逐屏视觉核验）。
  - 当前不做：网页端设计（用户明确「先设计手机端的、网页端的，到时候再设计」）；不修改 JY 专属的后端与数据文件。
- 版本位置：
  - 仓库分支：`main`，基于 `a6a52fa`（PR #7 `feat: 取消审查流程，改为用户自主控制记录可见范围`），已将本 `PROJECT_STATE.md` 与 `docs/mobile-ui-handoff/` 提交推送至 `origin/main`，新窗口克隆后可直接读取；仓库原有业务与前端代码零改动。
  - 已收入仓库 `docs/mobile-ui-handoff/` 的定稿交付物：
    - `docs/mobile-ui-handoff/ridgefold_gallery_app.html`（420.6 KB，完整自包含交互原型，内嵌压缩 WebP 摄影与双态山脊素材）
    - `docs/mobile-ui-handoff/ridgefold_gallery_proposal.md`（6.9 KB，设计方案与白昼磨砂光学规范）
    - `docs/mobile-ui-handoff/ridgefold_gallery_mobile4.jpg`、`docs/mobile-ui-handoff/ridgefold_gallery_drawer_pub.jpg`（两张定稿手机端概念图板）
    - `docs/mobile-ui-handoff/rock_ridge_base.jpg`、`docs/mobile-ui-handoff/moss_ridge_bloom.jpg`（像素级对齐的玄武黑岩与日光青苔野花山脊素材）

### 权威资料

- `/home/antigravity/2867804164a-bit/hiking/PROJECT_STATE.md`：本交接主记录。
- `/home/antigravity/2867804164a-bit/hiking/docs/mobile-ui-handoff/`：定稿设计方案、可交互 HTML 原型、视觉图板与双态山脊原图。
- `/home/antigravity/2867804164a-bit/hiking/README.md`：两人防冲突分工红线（AM `dev-ui` vs JY `dev-data`）。
- `/home/antigravity/2867804164a-bit/hiking/public/index.html`、`style.css`、`home.css`、`summit.css`、`wilderness.css`、`app.js`、`ui.js`、`home.js`、`packs.js`、`atlas.js`、`globe.js`、`community.js`、`summit.js`、`summit-chat.js`、`center.js`、`wilderness.js`、`wilderness.html`、`trail-rules.js`：AM（`dev-ui`）后续落地时的可修改前端文件。
- `/home/antigravity/2867804164a-bit/hiking/business.js`、`public/catalog.json`（86 品牌 2,314 件实称装备）、`public/routes.json`（121 山域 200 条路线）、`public/photo-sources.json`：JY 专属只读参考，**绝对不可修改**。
- **跨对话同步状态**：本文件及 `docs/mobile-ui-handoff/` 全部 6 份定稿素材已推送到 GitHub `origin/main`，新窗口一打开即可直接读取，无需重复上传。

### 决定与限制

- **用户已确认**：
  1. **只做手机端优先**：网页端延后单独设计。
  2. **整体美学风格（对齐用户参考图「Hover Mask Effect」）**：画廊纯白底 `#FFFFFF`（55%–65% 干净负空间）+ 瑞士紧字距粗黑字体（`letter-spacing: -0.045em`，数字 `tabular-nums`）+ 极小实心纯黑胶囊徽章（`#0A0A0A` 底白字）+ 超写实玄武黑岩与日光翠绿苔藓野花直出白底 + 触控/悬停实时黑岩生苔 Mask 动效 + 真·白昼半透明磨砂玻璃。
  3. **底部主导航严格 5 个纯粹槽位（无文字纯图标悬浮白昼磨砂胶囊）**：
     - 槽位 1：`首页`（黑岩生苔交互首屏 + 下滑直出整合后的 `山友社区` 频道流）
     - 槽位 2：`消息`（极简活跃头像行 + 私信会话列表 + 可交互聊天页）
     - 槽位 3：居中 `+` 发布按钮——**必须使用极简细圆环 `+`**（点击旋转 45° 变实心黑关闭钮），弹出白昼磨砂四格材质发布面板（苔绿磨砂「发山野动态」/ 纯白磨砂「上传 GPX 轨迹」「发起匹配意向」/ 全出血真实玄武黑岩肌理「记录装备克重」）
     - 槽位 4：`匹配`（暂定名，找队友 + 纯白画廊悬浮 3D 雕塑地球 + 同频山友滑动卡片）
     - 槽位 5：`我的`（居中对称护照 + 三列里程/爬升/完成路线数据 + `3.23 kg` 实时黑岩生苔克重卡）
  4. **左上角无边框 `☰` 白昼磨砂侧滑抽屉仅保留 4 个核心工具**（加底部「设置与离线备份」「切换账号」）：
     - `我的行囊`（`3.23kg UL` 胶囊，勾选装备实时驱动山脊生苔）
     - `公共装备库`（`2,314` 胶囊，白底真实装备摄影 `mix-blend-mode: multiply` 陈列）
     - `徒步轨迹 GPX`（交互式高程剖面划动查看）
     - `雾线来信`（`邮路` 胶囊，16 kg 负重滑杆模拟）
  5. **明确删减与合并**：
     - **彻底去掉「山野记录核验」**（抽屉、首页、子页与文案中全部移除）。
     - **「山友社区」直接放在首页**（不再在抽屉中单独开「山友社区频道」入口；首页山脊下方直接提供 `全部` / `高山徒步` / `路线实测` / `轻量装备` 频道切换与 `+ 发动态` 入口）。
- **Agent 建议或自行选择（非强制要求，新窗口可按需微调）**：
  - 白昼磨砂玻璃光学参数：
    - 底部悬浮胶囊 `.daylight-dock`：`rgba(255,255,255,0.50)` + `backdrop-filter: blur(26px) saturate(190%)` + 顶部 `1px` 白高光 + SVG `feTurbulence` 细雾颗粒（opacity `0.045`）。
    - 左侧抽屉 `.drawer-sheet`：`80%` 宽（max `308px`），`rgba(255,255,255,0.70 → 0.58)` + `blur(30px) saturate(185%)`，展开时渐隐首页标题/胶囊，让右侧 20% 露出的青苔山峰清晰折射透出玻璃。
    - 发布面板 `.pub-sheet`：`rgba(248,248,246,0.68 → 0.78)` + `blur(30px) saturate(185%)`，打开时背景山脊保持锐利并轻柔上移（`translateY(-255px) scale(1.10)`），使青苔峰顶紧贴面板玻璃上沿产生真实折射。
  - 3D 雕塑地球采用苔藓山地高程着色 + 深玄武岩海洋高光 + 纯白底地面投影 + 防重叠坐标黑胶囊。
  - 打包进度联动双峰生苔动效：`.mini-ridge-img` 通过 `linear-gradient` 遮罩按打包百分比在黑岩与青苔图之间实时过渡。
- **未决**：
  - 底部第 4 槽位「匹配」的最终中文命名（用户提到「暂时叫匹配」）。
  - 新窗口是先继续做手机端细节微调（例如消息页/匹配页/某子页视觉深化），还是直接切出 `dev-ui` 分支开始改仓库 `public/` 前端源码。
  - 网页端重构何时启动。
- **已否决路线**：
  - v1 米白 SaaS/后台风 + 开发者顶部控制条 + 粗糙内联 SVG 矢量插画 → 用户否决（「不要，你这个太丑了」）。
  - 第二张概念图中的白底蓝橙阴影抖音矩形 `+` 按钮 → 用户否决（「第二张图的按钮太丑了，用第一张」）。
  - v3 高不透明度（`0.84–0.92`）深灰面板 + 暗黑遮罩挡住背景光源 → 失去磨砂玻璃物理通透感，用户明确指出「明明你的设计图是磨砂玻璃质感，但是你做出来的却不是这样的」，已通过降透明度、去暗遮罩、加噪点与 Fresnel 亮边彻底修正。
  - 深色黑曜石风格 → 已被用户选定的「Hover Mask Effect」画廊白极简自然主义全面取代。
  - 抽屉中的「山野记录核验」与独立「山友社区频道」 → 用户明确移除前者、后者直接放首页。
- **授权边界**：
  - 已授权：保存交接文档与定稿设计素材到 `hiking/PROJECT_STATE.md` 和 `hiking/docs/mobile-ui-handoff/` 并推送至远端以便新窗口直接读取。
  - 未授权（须新窗口另行确认）：修改 `hiking/public/` 正式前端代码、创建 `dev-ui` 分支实施代码改动、或修改任何 JY 专属后端/JSON 数据文件。

### 进展与运行状态

- **已完成**：
  1. 完整调研 `2867804164a-bit/hiking` 全部前端结构、真实数据规模（2,314 装备 / 200 路线 / 默认武功山 3.23kg 行囊）与真实摄影素材路径；已同步上游最新提交 `a6a52fa`（PR #7 取消审查流程，改为用户自主控制记录可见范围）。
  2. 生成画廊白风格定稿概念图板（`docs/mobile-ui-handoff/ridgefold_gallery_mobile4.jpg`、`docs/mobile-ui-handoff/ridgefold_gallery_drawer_pub.jpg`）及像素级对齐的双态玄武黑岩/青苔野花山脊素材（`rock_ridge_base.jpg`、`moss_ridge_bloom.jpg`）。
  3. 完成高保真可交互手机端原型 `docs/mobile-ui-handoff/ridgefold_gallery_app.html` 与设计方案文档 `docs/mobile-ui-handoff/ridgefold_gallery_proposal.md`，已按最新反馈删除「山野记录核验」并将「山友社区」整合至首页。
  4. 通过 `node --check` 语法检查与 Playwright Chromium 无头真机截图逐屏验证（零 console/page 错误）。
- **进行中**：无。
- **未做**：
  - 将定稿手机端方案正式写入 `2867804164a-bit/hiking/public/`（须用户在新窗口确认后切出 `dev-ui` 分支实施）。
  - 网页端响应式设计（排在手机端之后）。
- **未验证**：在 `hiking` 真实本地服务下联调 `business.js` API 接口与真实移动端手势（尚未开始源码落地）。

### 接续动作

1. **第一步**：在新对话中先只读核对 `PROJECT_STATE.md`、`docs/mobile-ui-handoff/ridgefold_gallery_proposal.md`、`docs/mobile-ui-handoff/ridgefold_gallery_app.html`、两张视觉概念图板及 `README.md`，简短汇报已接手内容，并向用户确认：① 要继续细调哪些手机端设计细节（如「匹配」改名、某页面微调）；② 还是直接切出 `dev-ui` 分支落地到 `public/` 正式代码。
2. **验收**：
   - 若继续设计微调：修改后必须经 Playwright Chromium 截图实测确认磨砂光学、留白比例与交互零报错。
   - 若启动仓库落地：仅修改 `public/` 下 AM 负责的 `.html`/`.css`/`.js` UI 层，`git diff --name-only` 确认零触碰 `business.js`、`catalog.json`、`routes.json`、`photo-sources.json`，并在移动端视口（`390×824`）通过浏览器视觉与交互验收。
3. **前置条件与阻塞**：无（全部交接文档、交互原型与对齐视觉素材均已随 `main` 同步至仓库 `docs/mobile-ui-handoff/`）。

开场白（复制到 Antigravity 新对话）：

```
使用 project-handoff 恢复。项目 /home/antigravity/2867804164a-bit/hiking；来源 PROJECT_STATE.md 交接区 PH-20261211-ridgefold-01（设计稿、交互原型与双态山脊素材均已保存在 docs/mobile-ui-handoff/）。目标：继续打磨「山径行囊 Ridgefold」画廊白极简自然主义手机端 UI，确认后按 README.md AM(dev-ui) 分工落地到 public/；限制：先不改仓库代码、绝不动 JY 的 business.js 与 JSON 数据；第一步：先只读核对 PROJECT_STATE.md 与 docs/mobile-ui-handoff/ 内的方案和概念图，简短汇报后等我指示继续微调还是开工写代码。
```
<!-- RIDGEFOLD-UI-HANDOFF-END PH-20261211-ridgefold-01 -->
