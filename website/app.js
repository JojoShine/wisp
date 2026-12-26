(function () {
  const OSS_BASE = 'https://tbtparent-me.oss-cn-hangzhou.aliyuncs.com/Download/wisp';
  const FALLBACK_VERSION = '0.1.6';

  const I18N = {
    zh: {
      title: 'Wisp — 专为 macOS & Windows 打造的极简纯文本与 Markdown 编辑器',
      navFeatures: '核心特性',
      navShortcuts: '快捷键',
      navDownload: '下载安装',
      navGetWisp: '下载',
      heroEyebrow: 'macOS 11+ & Windows 10/11 · 仅 ~4 MB',
      heroTitle: '轻如薄纸，快如直觉。',
      heroSubtitle:
        '专为 macOS 与 Windows 打造的极简纯文本与 Markdown 编辑器。融合 TextMate 的轻快检索与 MWeb Pro 的优雅阅读排版，双击即开、无建库束缚。',
      dlArm64: '下载 Apple Silicon (M 芯片)',
      dlX64: '下载 Intel Mac',
      dlWinX64: '下载 Windows (x64)',
      heroMeta: '免费开源 · 纯本地离线 · 支持应用内在线升级',
      showcaseHint:
        '试试点击上方窗口的标签页（architecture.md / server.log）与视图图标，体验自适应界面',
      featuresTitle: '克制，但不妥协。',
      featuresSub: '把 TextMate 的速度与 MWeb Pro 的优雅放进同一个 4MB 的原生容器里。',
      f1Title: '按需自适应界面',
      f1Desc:
        '打开 .txt、.log、.yml、.json、.toml 等非 Markdown 文件时隐藏所有渲染控件；打开 .md 即刻浮现分屏同步与导出工具。',
      f2Title: 'TextMate 级文本检索',
      f2Desc:
        '对齐 TextMate 检索体验：单文件正则/全词/选区内查找替换、多行与历史回溯、全选多光标（⌘D / ⌥Enter）、Rust 驱动文件夹全局检索与批量替换（⌘⇧F / Glob 过滤）及快速模糊找文件（⌘T）。',
      f3Title: '原生级预览与公式',
      f3Desc:
        '源码与预览按行号双向同步滚动，完整支持 GFM 表格、可点击复选框、代码高亮、KaTeX 数学公式与本地相对路径图片。',
      f4Title: 'PDF / HTML / 长图导出',
      f4Desc:
        '一键导出原生高质量 PDF、内联本地图片的单文件离线 HTML，以及 2x Retina 高清长图 PNG，分享文档不跑版。',
      f5Title: '极简纸感 & 中英双语',
      f5Desc:
        '暖白纸感与柔炭灰黑白灰美学随系统浅深色自动切换，支持中英文界面与原生菜单栏一键切换，32px 透气侧边栏行高。',
      f6Title: '纯本地离线 & 在线升级',
      f6Desc:
        '基于 Tauri v2 与 Rust 构建，macOS 与 Windows 安装包均仅 ~4MB，零遥测、零云端上传；内置 Ed25519 验签的应用内一键在线更新。',
      shortcutsTitle: '为键盘而生的流畅感。',
      shortcutsSub: '遵循原生直觉（macOS 使用 ⌘，Windows 使用 Ctrl），双手无需离开键盘即可完成一切操作。',
      sk1: '源码 / 分屏 / 纯阅读',
      sk2: '查找 / 替换 / 下一条',
      sk3: '文件夹全局检索与替换',
      sk4: '多光标 / 快速打开文件',
      sk5: '展开 / 收起侧边栏',
      sk6: '新建纯文本 / Markdown',
      sk7: '截图粘贴自动存入 assets/',
      sk8: '打开偏好设置',
      downloadTitle: '开始使用 Wisp',
      downloadSub: '选择对应你的系统与架构下载安装包，完全免费且纯本地运行。',
      armChipDesc: 'M1 / M2 / M3 / M4 系列 Mac',
      intelChipDesc: 'x86_64 架构 Mac',
      winChipDesc: 'Windows 10 / 11 (64 位)',
      recommended: '推荐',
      downloadDmg: '下载 DMG 安装包',
      downloadExe: '下载 EXE 安装包',
      oneLineTitle: 'macOS 终端一键免拦截安装（推荐）',
      oneLineDesc:
        '自动识别 Apple Silicon / Intel 芯片，下载最新 DMG 安装至「应用程序」并直接启动，全程不触发 macOS 隔离拦截：',
      installTipTitle: 'macOS 手动下载 DMG 首次打开提示（macOS 15+）',
      installTipDesc:
        '浏览器下载的未公证 DMG 会被 macOS 标记隔离（可能提示“已损坏”且隐私与安全性中无“仍要打开”），拖入应用程序后执行一次以下命令即可永久解除：',
      winTipTitle: 'Windows 安装与升级说明（Windows 10 / 11 x64）',
      winTipDesc:
        '下载 Wisp_x64-setup.exe 双击即可免管理员安装，系统自动使用内置 WebView2 运行并支持应用内一键在线升级；未签名安装包首次运行如遇 SmartScreen 提示，点击「更多信息」→「仍要运行」即可。',
      copyCmd: '复制',
      copiedCmd: '已复制',
      footerTagline: 'Minimalist Text & Markdown Editor for macOS & Windows',
      releases: '历史版本',
    },
    en: {
      title: 'Wisp — Minimalist Plain-Text & Markdown Editor for macOS & Windows',
      navFeatures: 'Features',
      navShortcuts: 'Shortcuts',
      navDownload: 'Download',
      navGetWisp: 'Download',
      heroEyebrow: 'macOS 11+ & Windows 10/11 · ~4 MB',
      heroTitle: 'Light as paper. Fast as thought.',
      heroSubtitle:
        'A minimalist plain-text and Markdown editor crafted for macOS and Windows. Blending TextMate speed and search with MWeb Pro reading elegance — zero vault lock-in.',
      dlArm64: 'Download for Apple Silicon',
      dlX64: 'Download for Intel Mac',
      dlWinX64: 'Download for Windows (x64)',
      heroMeta: 'Free & Open Source · 100% Local · In-App Auto Updates',
      showcaseHint:
        'Click the tabs (architecture.md / server.log) or view buttons above to try the context-aware UI',
      featuresTitle: 'Restrained, never limited.',
      featuresSub:
        'TextMate agility and MWeb Pro typography unified inside a 4 MB native desktop app.',
      f1Title: 'Context-Aware Interface',
      f1Desc:
        'Opening .txt, .log, .yml, .json, or .toml hides all preview chrome for pure focus; opening .md activates split preview and export.',
      f2Title: 'TextMate-Grade Search',
      f2Desc:
        'Regex / Whole Word / In-Selection find & replace with history, multi-cursor Find All (⌘D / ⌥Enter), Rust-powered folder search & replace with Glob filters (⌘⇧F), and fuzzy Go to File (⌘T).',
      f3Title: 'Native Preview & Math',
      f3Desc:
        'Bidirectional line-synced scrolling, full GFM tables, interactive checkboxes, syntax highlighting, KaTeX equations, and local images.',
      f4Title: 'Export PDF, HTML & Long PNG',
      f4Desc:
        'Export crisp native PDFs, self-contained offline HTML with inlined images, or 2x Retina long PNG images in one click.',
      f5Title: 'Warm Paper & Bilingual',
      f5Desc:
        'Warm paper light mode and soft charcoal dark mode follow your OS theme automatically, with instant Chinese/English UI and native menu switching.',
      f6Title: 'Local-First & Auto Updates',
      f6Desc:
        'Powered by Tauri v2 and Rust for macOS & Windows. ~4 MB installer, zero telemetry, and Ed25519-verified one-click in-app updates via Aliyun OSS.',
      shortcutsTitle: 'Built for keyboard flow.',
      shortcutsSub: 'Native macOS (⌘) & Windows (Ctrl) shortcuts so your hands never leave the home row.',
      sk1: 'Source / Split / Preview',
      sk2: 'Find / Replace / Next',
      sk3: 'Find & Replace in Folder',
      sk4: 'Multi-Cursor / Go to File',
      sk5: 'Toggle Sidebar',
      sk6: 'New Plain Text / Markdown',
      sk7: 'Paste Screenshot to assets/',
      sk8: 'Open Settings',
      downloadTitle: 'Get Wisp',
      downloadSub: 'Choose your platform and architecture. Free, lightweight, and 100% offline.',
      armChipDesc: 'M1 / M2 / M3 / M4 Macs',
      intelChipDesc: 'x86_64 Intel Macs',
      winChipDesc: 'Windows 10 / 11 (64-bit)',
      recommended: 'Recommended',
      downloadDmg: 'Download DMG',
      downloadExe: 'Download Installer',
      oneLineTitle: 'macOS One-Line Terminal Install (Recommended · No Gatekeeper Prompt)',
      oneLineDesc:
        'Auto-detects Apple Silicon or Intel, downloads the latest DMG into Applications, and launches Wisp cleanly without browser quarantine:',
      installTipTitle: 'macOS Manual DMG First-Launch Tip (macOS 15+)',
      installTipDesc:
        'Browser-downloaded unsigned DMGs receive a quarantine flag on macOS 15+ (hiding "Open Anyway"). Drag Wisp.app to Applications and run once:',
      winTipTitle: 'Windows Installation & Auto-Updates (Windows 10 / 11 x64)',
      winTipDesc:
        'Run Wisp_x64-setup.exe for a per-user install (no admin required) with built-in WebView2 and in-app updates. If Windows SmartScreen appears for the unsigned installer, click "More info" → "Run anyway".',
      copyCmd: 'Copy',
      copiedCmd: 'Copied',
      footerTagline: 'Minimalist Text & Markdown Editor for macOS & Windows',
      releases: 'Releases',
    },
  };

  let currentLang = localStorage.getItem('wisp-site-lang') === 'en' ? 'en' : 'zh';

  function applyLang(lang) {
    currentLang = lang;
    localStorage.setItem('wisp-site-lang', lang);
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-CN';
    const dict = I18N[lang];
    document.title = dict.title;
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (dict[key]) el.textContent = dict[key];
    });
    const langBtn = document.getElementById('lang-toggle');
    if (langBtn) langBtn.textContent = lang === 'en' ? '中文' : 'EN';
  }

  // Theme toggle
  const themeToggle = document.getElementById('theme-toggle');
  if (themeToggle) {
    themeToggle.addEventListener('click', () => {
      const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
      const next = isDark ? 'light' : 'dark';
      document.documentElement.setAttribute('data-theme', next);
      localStorage.setItem('wisp-site-theme', next);
    });
  }

  // Language toggle
  const langToggle = document.getElementById('lang-toggle');
  if (langToggle) {
    langToggle.addEventListener('click', () => {
      applyLang(currentLang === 'zh' ? 'en' : 'zh');
    });
  }
  applyLang(currentLang);

  // Interactive macOS Window Preview
  const demoTabs = document.querySelectorAll('[data-demo-tab]');
  const bodyMd = document.getElementById('demo-body-md');
  const bodyTxt = document.getElementById('demo-body-txt');
  const viewPill = document.getElementById('demo-view-pill');
  const statusLeft = document.getElementById('demo-status-left');
  const statusRight = document.getElementById('demo-status-right');

  demoTabs.forEach((btn) => {
    btn.addEventListener('click', () => {
      const target = btn.getAttribute('data-demo-tab');
      demoTabs.forEach((b) => {
        const active = b === btn;
        b.classList.toggle('active', active);
        b.setAttribute('aria-selected', String(active));
      });
      const isMd = target === 'md';
      bodyMd?.classList.toggle('hidden', !isMd);
      bodyTxt?.classList.toggle('hidden', isMd);
      viewPill?.classList.toggle('hidden', !isMd);
      if (statusLeft && statusRight) {
        if (isMd) {
          statusLeft.textContent = 'Ln 12, Col 28  ·  168 词  ·  412 字符';
          statusRight.textContent = 'Markdown  ·  UTF-8  ·  LF';
        } else {
          statusLeft.textContent = 'Ln 3, Col 34  ·  54 词  ·  386 字符';
          statusRight.textContent = 'Log  ·  UTF-8  ·  LF';
        }
      }
    });
  });

  document.querySelectorAll('[data-demo-view]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const mode = btn.getAttribute('data-demo-view');
      document.querySelectorAll('[data-demo-view]').forEach((b) => {
        b.classList.toggle('active', b === btn);
      });
      if (bodyMd && mode) {
        bodyMd.setAttribute('data-mode', mode);
      }
    });
  });

  // Copy helper for Terminal commands
  function bindCopyButton(btnId, codeId) {
    const btn = document.getElementById(btnId);
    const code = document.getElementById(codeId);
    if (!btn || !code) return;
    btn.addEventListener('click', () => {
      navigator.clipboard.writeText(code.textContent || '').then(() => {
        btn.textContent = I18N[currentLang].copiedCmd;
        setTimeout(() => {
          btn.textContent = I18N[currentLang].copyCmd;
        }, 1600);
      });
    });
  }
  bindCopyButton('copy-install-btn', 'install-sh-cmd');
  bindCopyButton('copy-cmd-btn', 'xattr-cmd');

  // Dynamically hydrate latest version & OSS download links from latest.json
  function applyVersion(ver) {
    const clean = String(ver || FALLBACK_VERSION).replace(/^v/, '');
    const armUrl = `${OSS_BASE}/v${clean}/Wisp_${clean}_aarch64.dmg`;
    const x64Url = `${OSS_BASE}/v${clean}/Wisp_${clean}_x64.dmg`;
    const winUrl = `${OSS_BASE}/v${clean}/Wisp_${clean}_x64-setup.exe`;

    ['nav-version', 'hero-version-text', 'card-ver-arm64', 'card-ver-x64', 'card-ver-win64'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.textContent = `v${clean}`;
    });
    ['hero-dl-arm64', 'card-dl-arm64'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.setAttribute('href', armUrl);
    });
    ['hero-dl-x64', 'card-dl-x64'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.setAttribute('href', x64Url);
    });
    ['hero-dl-win64', 'card-dl-win64'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.setAttribute('href', winUrl);
    });
  }

  // Dynamically hydrate latest version from same-origin /wisp/latest.json (proxied to Aliyun OSS)
  fetch('./latest.json', { cache: 'no-cache' })
    .then((res) => (res.ok ? res.json() : null))
    .then((data) => {
      if (data && data.version) {
        applyVersion(data.version);
        return;
      }
      return fetch('https://api.github.com/repos/JojoShine/wisp/releases/latest')
        .then((r) => (r.ok ? r.json() : null))
        .then((gh) => applyVersion(gh && gh.tag_name ? gh.tag_name : FALLBACK_VERSION));
    })
    .catch(() => {
      applyVersion(FALLBACK_VERSION);
    });
})();
