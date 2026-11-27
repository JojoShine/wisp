# Wisp — UI / UX 设计规范 (Design Specification)

> 本文档基于 [wisp_prd.md](file:///Users/jojoshine/Projects/wisp/wisp_prd.md) 与视觉概念图确认结果制定，作为后续 **Tauri v2 + React + TypeScript + Tailwind CSS** 开发的唯一视觉与交互基准。

---

## 1. 设计原则

- **极简纸感、柔和护眼**：浅色如温润书纸（Warm Paper），深色如哑光炭墨（Soft Charcoal），避免刺眼纯白（`#FFFFFF`）与纯黑（`#000000`）。
- **按需浮现（Context-Aware）**：非 Markdown 文件零渲染控件；侧边栏默认隐藏；查找栏按需浮出。
- **macOS 原生融合**：Overlay 透明标题栏与顶部极简标签页一体化融合，支持跟随系统自动切换浅/深色模式。

---

## 2. 色彩系统（Design Tokens）

通过 CSS Custom Properties 挂载于 `:root` 与 `[data-theme="dark"]`（默认响应 `prefers-color-scheme`，支持设置面板手动覆写）。

| Token | 浅色模式 (Warm Paper) | 深色模式 (Soft Charcoal) | 用途说明 |
| :--- | :--- | :--- | :--- |
| `--bg-canvas` | `#FAF9F5` | `#1E1E1C` | 编辑区、预览区、活动标签页主画布 |
| `--bg-titlebar` | `#F2F0EA` | `#171716` | 顶部标题栏与非活动标签页底色 |
| `--bg-sidebar` | `#F3F1EB` | `#1A1A18` | 左侧文件树 / 大纲侧边栏底色 |
| `--bg-elevated` | `#FDFCF9` | `#252422` | 设置弹窗、悬浮查找替换框 |
| `--bg-code` | `#F2EFE8` | `#262523` | 预览区代码块、行内代码底色 |
| `--bg-hover` | `#EAE7DF` | `#2A2926` | 按钮/菜单/侧边栏条目悬停态 |
| `--bg-active-item` | `#E4E0D6` | `#32312D` | 侧边栏当前选中文件/大纲项底色 |
| `--border-hairline` | `#E6E2D9` | `#2D2C29` | 分屏中缝、状态栏顶边、侧边栏右边（1px） |
| `--border-subtle` | `#DAD5C9` | `#3B3935` | 弹窗边框、输入框边框、分段控件描边 |
| `--text-primary` | `#2B2A28` | `#E4E2DA` | 正文、标题、活动标签文件名 |
| `--text-secondary` | `#5E5B54` | `#A8A49B` | 引用正文、非活动标签、次要控件文字 |
| `--text-muted` | `#8A857C` | `#7E7A72` | 行号、状态栏、占位符、弱图标 |
| `--accent` | `#4B6E8C` | `#7BA2C6` | 沉静墨蓝：链接、选中图标、复选框、引用竖线 |
| `--accent-soft` | `rgba(75, 110, 140, 0.12)` | `rgba(123, 162, 198, 0.16)` | 焦点环、选中态微染色 |
| `--dirty-dot` | `#D9822B` | `#E09B4B` | 暖琥珀色：标签页未保存（Dirty State）圆点 |
| `--match-bg` | `rgba(217, 130, 43, 0.22)` | `rgba(224, 155, 75, 0.24)` | 查找匹配项高亮底色 |
| `--match-active-bg` | `rgba(217, 130, 43, 0.48)` | `rgba(224, 155, 75, 0.52)` | 当前聚焦匹配项高亮底色 |

### 源码区语法高亮色（低眩光纸感配色）

| 语法元素 | 浅色模式 | 深色模式 |
| :--- | :--- | :--- |
| Markdown 标题 / 关键字 | `#3D5E7A` | `#8BB1D4` |
| 语法标记（`#`, `*`, `` ` ``, `>`） | `#9C968A` | `#6E6A62` |
| 字符串 / 链接地址 | `#4F7659` | `#8EB597` |
| 数字 / 常量 / 公式命令 | `#9E6338` | `#D49C6A` |
| 注释 | `#959086`（斜体） | `#6F6B63`（斜体） |

---

## 3. 字体与排版规范

### 3.1 字体族
- **界面 UI**：`-apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", sans-serif`
- **源码编辑区（CodeMirror 6）**：`"SF Mono", "JetBrains Mono", ui-monospace, Menlo, monospace`
- **Markdown 预览区**：`-apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Hiragino Sans GB", sans-serif`

### 3.2 字号与行高阶梯

| 区域 | 默认字号 | 行高 | 备注 |
| :--- | :--- | :--- | :--- |
| 源码编辑区 | `14px`（支持 `11px–24px` 缩放） | `1.65` | `Cmd + +` / `Cmd + -` / `Cmd + 0` 步进 `1px` |
| 源码行号 | `12px` | 与源码行高一致 | `font-variant-numeric: tabular-nums` |
| 预览正文 | `15px`（随缩放比例联动） | `1.72` | 强调中文与英文混排阅读呼吸感 |
| 预览 H1 / H2 / H3 | `26px` / `21px` / `17px` | `1.3` / `1.35` / `1.4` | H2 底部保留 `1px` `--border-hairline` |
| 预览代码块 | `13px` | `1.6` | 内边距 `14px 16px`，圆角 `8px` |
| 顶部标签页文字 | `12.5px` | `1.2` | 单行截断 `text-overflow: ellipsis` |
| 侧边栏树形/大纲 | `13px` | `1.4` | 配合 `32px` 行高（详见 4.2） |
| 底部状态栏 | `11.5px` | `1.2` | `tabular-nums`，避免光标移动时数字抖动 |

---

## 4. 界面布局与组件尺寸规范

### 4.1 顶部融合标题栏（Overlay Titlebar）
- **总高度**：`38px`，背景 `--bg-titlebar`，底部 `1px` `--border-hairline`（活动标签页底边覆盖掉该细线，实现与画布无缝融合）。
- **左侧安全区**：
  - macOS 红黄绿交通灯预留宽度：`76px`（与 `titleBarStyle: "Overlay"` 精确对齐）。
  - 侧边栏切换图标按钮：`28px × 28px`，圆角 `6px`，图标 `15px`。
- **中部极简标签页（Tabs）**：
  - 标签栏贴底对齐，单个标签高度 `31px`，顶部左右圆角 `7px`，`min-width: 100px`，`max-width: 190px`，横向内边距 `12px`。
  - **活动标签**：背景 `--bg-canvas`，文字 `--text-primary`（`font-weight: 500`），左右极细描边 `--border-hairline`，底边无描边直通画布。
  - **非活动标签**：透明底，文字 `--text-secondary`，标签间以 `14px` 高极细竖线分隔；悬停时背景微亮。
  - **未保存与关闭交互**：未保存文档右侧显示 `6px` `--dirty-dot` 圆点；鼠标悬停标签时，圆点切换为 `×` 关闭按钮；中键点击或 `Cmd + W` 可直接关闭标签。
  - 末尾提供 `26px × 26px` 的 `+` 新建空白文档按钮，右侧空白区绑定 `data-tauri-drag-region` 支持拖动窗口。
- **右侧视图切换控件（Context-Aware）**：
  - **纯文本模式**：完全不渲染，保持标题栏右侧纯净留白。
  - **Markdown 模式**：渲染紧凑三段式纯图标胶囊（总高 `26px`，圆角 `7px`，内边距 `2px`，三枚 `26px × 22px` 图标段：纯编辑 / 左右分屏 / 纯预览），悬停显示原生 Tooltip（如 `分屏预览 ⌘2`）。

### 4.2 可折叠极简侧边栏（默认隐藏，`Cmd + Shift + L`）
- **宽度**：默认 `240px`，支持右边缘拖拽调整（范围 `180px – 360px`），背景 `--bg-sidebar`，右侧 `1px` `--border-hairline`。
- **顶部模式切换**：二段式轻量切换器（`Files` | `Outline`），容器内边距 `10px 12px`，切换条高度 `28px`，圆角 `7px`。
- **树形结构（Files）与大纲（Outline）行高规范**（按反馈加高）：
  - **单行高度**：**`32px`**（原紧凑高度 26px → 提升至 `32px`，视觉更疏朗、点击命中区更舒适）。
  - **行间纵向间距**：`2px`（树列表外边距左右 `8px`）。
  - **横向内边距**：基础 `10px`，每深入一级目录缩进 **`16px`**（大纲每级标题缩进 `12px`）。
  - **圆角与状态**：行圆角 `6px`；图标尺寸 `15px`（图标与文字间距 `8px`）；当前打开文件使用 `--bg-active-item` 背景 + `--text-primary` 中粗字重。
  - 文件夹未打开时，在 `Files` 视图下提供极简的「打开文件夹」操作入口；打开单文件时默认展示 `Outline` 视图（Markdown 文件）。

### 4.3 主编辑与预览工作区
- **纯文本模式 / Markdown 源码模式（`Cmd + 1`）**：
  - 全宽 CodeMirror 6 画布，内边距 `20px 32px`（大屏下保持舒适左边距），默认开启自动折行（Word Wrap，可在设置中关闭）。
- **Markdown 左右分屏模式（`Cmd + 2`，默认）**：
  - 默认 `50% / 50%` 分布，中间 `1px` `--border-hairline` 分割线，附带 `6px` 透明拖拽热区支持自由调节左右比例（`25% – 75%`），双击中缝恢复 `50/50`。
  - **双向滚动同步**：基于 Markdown AST 源行号（`data-source-line`）插值映射，左滚同步右、右滚同步左，带防回环锁避免抖动。
- **Markdown 纯阅读模式（`Cmd + 3`）**：
  - 居中单栏阅读容器，`max-width: 760px`，内边距 `36px 48px 80px`，呈现书页级阅读质感。

### 4.4 Markdown 预览区专项样式
- **引用块**：左侧 `3px solid var(--accent)`，背景极微着色或透明，文字 `--text-secondary`。
- **任务列表（GFM Checkbox）**：使用自定义 `--accent` 圆角复选框；支持在预览区直接点击勾选并反向写回源码 `- [ ]` / `- [x]`。
- **表格**：极简三线表美学（无厚重外框，表头底线 `1.5px`，行间 `1px` `--border-hairline`，单元内边距 `8px 12px`）。
- **代码块**：`--bg-code` 底色 + `8px` 圆角 + `Shiki / highlight.js` 低眩光高亮，右上角悬停显示语言标签与一键复制按钮。
- **数学公式（KaTeX）**：支持行内 `$...$` 与块级 `$$...$$`；块级公式居中展示、上下留白 `1.2em`，超宽公式支持局部横向平滑滚动而不撑破页面。
- **本地图片**：相对路径通过 Tauri `convertFileSrc`（`assetProtocol`）实时加载，最大宽度 `100%`，圆角 `6px`；支持 `Cmd + V` 粘贴剪贴板图片自动写入当前文件同级 `assets/` 目录并插入相对路径。

### 4.5 悬浮查找与替换条（`Cmd + F` / `Cmd + Option + F`）
- 浮于编辑区右上角（`top: 12px; right: 16px`），宽 `340px`，背景 `--bg-elevated`，`1px` `--border-subtle` 描边，柔和阴影，圆角 `10px`。
- 默认单行搜索模式：输入框 + `Aa`（大小写敏感）+ `.*`（正则）+ 匹配计数（如 `2 / 5`）+ 上/下一个箭头 + 关闭按钮。
- 按 `Cmd + Option + F` 或点击左侧折叠箭头展开第二行替换栏（替换输入框 + `替换` / `全部替换`）。

### 4.6 底部极简状态栏
- **高度**：`26px`，背景 `--bg-canvas`（或极微弱差 `--bg-titlebar` 40% 混合），顶边 `1px` `--border-hairline`，左右内边距 `14px`。
- **左侧信息**：`Ln 24, Col 16` · `342 词` · `2,108 字符`
- **右侧信息**：文档模式（`Markdown` / `Plain Text` / `JSON` 等）· `UTF-8` · `LF`（或 `CRLF`）

### 4.7 原生风格设置面板（`Cmd + ,`）
- 居中模态窗口，宽 `460px`，圆角 `12px`，背景 `--bg-elevated`，浅色遮罩 `rgba(0,0,0,0.18)`，按 `Esc` 或点击遮罩关闭。
- 分组设置项（严格克制无冗余）：
  1. **外观（Appearance）**：主题分段选择（`跟随系统` / `浅色` / `深色`）
  2. **编辑器（Editor）**：字体选择（`SF Mono` / `JetBrains Mono` / `Menlo`）、默认字号步进器、Tab 宽度（`2` / `4`）、显示行号开关、自动折行开关
  3. **Markdown**：打开 `.md` 默认视图（`源码编辑` / `分屏预览` / `纯阅读`）、KaTeX 数学公式渲染开关
  4. **保存（Saving）**：窗口失焦自动保存开关

---

## 5. 快捷键矩阵（macOS）

| 功能 | 快捷键 |
| :--- | :--- |
| 新建空白标签页 | `Cmd + N` |
| 打开文件 / 文件夹 | `Cmd + O` / `Cmd + Shift + O` |
| 保存 / 另存为 | `Cmd + S` / `Cmd + Shift + S` |
| 关闭当前标签页 | `Cmd + W` |
| 切换标签页 | `Cmd + Shift + [` / `Cmd + Shift + ]`（及 `Ctrl + Tab`） |
| 源码 / 分屏 / 纯预览视图 | `Cmd + 1` / `Cmd + 2` / `Cmd + 3` |
| 编辑与预览快速切换 | `Cmd + E` |
| 展开 / 收起侧边栏 | `Cmd + Shift + L` |
| 查找 / 查找与替换 | `Cmd + F` / `Cmd + Option + F` |
| 多光标（添加下一匹配 / 点击） | `Cmd + D` / `Cmd + Click` |
| 字号放大 / 缩小 / 重置 | `Cmd + =` / `Cmd + -` / `Cmd + 0` |
| 打开偏好设置 | `Cmd + ,` |

---

## 6. 技术落地方案确认

- **桌面端**：Tauri v2（Rust），启用 `tauri-plugin-fs`、`tauri-plugin-dialog`、`tauri-plugin-window-state`、`tauri-plugin-clipboard-manager`、`assetProtocol`、macOS `fileAssociations` 与 `RunEvent::Opened` 文件打开事件、外部文件变更监听（`notify` crate）。
- **前端**：React 19 + TypeScript + Vite + Tailwind CSS v4 + Zustand。
- **核心引擎**：CodeMirror 6 + `markdown-it` + `katex`（含公式插件）+ `highlight.js`（轻量按需语言包，严控安装包 `< 15MB` 与冷启动 `< 500ms`）。
