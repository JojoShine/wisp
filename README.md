# Wisp

专为 macOS 打造的极简纯文本与 Markdown 编辑器，基于 **Tauri v2 + React + TypeScript + CodeMirror 6** 构建。

## 核心特性

- **自适应界面（Context-Aware UI）**：打开 `.txt` / `.log` / `.json` / `.yaml` / `.toml` 等非 Markdown 文件时隐藏所有渲染控件，回归纯粹轻量文本编辑；打开 `.md` / `.markdown` / `.mdx` 自动浮现极简视图切换。
- **暖纸护眼美学**：支持暖白纸感浅色（`#FAF9F5`）与柔炭灰深色（`#1E1E1C`），随 macOS 系统自动切换，搭配融合式 Overlay 标题栏与顶部极简标签页。
- **高效编辑能力**：CodeMirror 6 驱动，支持大文件流畅滚动、多光标（`⌘D` / `⌘Click`）、括号补全、悬浮正则查找替换（`⌘F` / `⌘⌥F`）、外部文件修改监听与自动/提示重载。
- **原生级 Markdown 与公式**：支持源码（`⌘1`）/ 分屏同步（`⌘2`）/ 纯阅读（`⌘3`）三种视图、双向滚动同步、完整 GFM（表格、可点击复选框、代码高亮与一键复制）、**KaTeX 数学公式**、本地相对路径图片渲染及 `⌘V` 粘贴截图自动存入 `assets/`。
- **极简侧边栏与偏好设置**：`⌘⇧L` 呼出 32px 透气行高的文件树与 Markdown 大纲；`⌘,` 打开偏好设置，支持中/英文实时切换、主题与字体字号定制。
- **Markdown 多格式导出**：支持导出 **PDF**、**单文件 HTML**（自动内联本地图片）与 **2x 高清长图 PNG**。
- **在线检查更新**：集成 Tauri Updater + 阿里云 OSS 自动发版与 Ed25519 签名校验，支持应用内一键下载升级重启。

## 本地开发

```bash
npm install
npm run dev          # 仅预览 Web 前端
npm run tauri dev    # 启动 Tauri 桌面端（需本机已安装 Rust）
```

## 通过 GitHub Actions 打包 macOS DMG（免签名）

项目已内置 [.github/workflows/build-macos-dmg.yml](.github/workflows/build-macos-dmg.yml)，无需 Apple Developer 签名证书：

1. **手动触发构建**：在 GitHub 仓库的 **Actions → Build macOS DMG → Run workflow** 中选择架构（Apple Silicon / Intel / Both），构建完成后直接在页面底部 **Artifacts** 下载 `.dmg`。
2. **打 Tag 自动发布 Release**：
   ```bash
   git tag v0.1.0
   git push origin v0.1.0
   ```
   GitHub Actions 会自动构建 `aarch64` 与 `x86_64` 双架构 `.dmg` 并附带到对应 Release。

> **首次打开提示**：由于未签名，拖入 `/Applications` 后若 macOS 提示“无法验证开发者”或“已损坏”，执行一次 `xattr -cr /Applications/Wisp.app` 即可正常使用。
