import type { Locale } from '../types';
import { isMacOS } from '../utils/fileTypes';

const MOD = isMacOS() ? '⌘' : 'Ctrl+';
const SHIFT = isMacOS() ? '⇧' : 'Shift+';

export interface Translations {
  // TitleBar
  toggleSidebar: string;
  newTabTitle: string;
  closeTab: (title: string) => string;
  viewEdit: string;
  viewSplit: string;
  viewPreview: string;
  exportTitle: string;
  exportPdf: string;
  exportHtml: string;
  exportPng: string;
  exporting: string;
  exportSuccess: (format: string) => string;
  exportFailed: string;

  // Sidebar
  sidebarFiles: string;
  sidebarOutline: string;
  sidebarSearch: string;
  refreshFolder: string;
  switchFolder: string;
  closeFolder: string;
  emptyFolder: string;
  noFolderHint: string;
  openFolder: string;
  openCurrentFileFolder: string;
  plainTextNoOutline: string;
  noHeadings: string;
  lineTooltip: (line: number, text: string) => string;
  searchFolderPlaceholder: string;
  replaceFolderPlaceholder: string;
  includeGlobPlaceholder: string;
  excludeGlobPlaceholder: string;
  toggleFileFilters: string;
  replaceAllInFolder: string;
  replaceInFile: string;
  confirmFolderReplaceTitle: string;
  confirmFolderReplace: (matches: number, files: number) => string;
  folderReplaceDone: (replacements: number, files: number) => string;
  openFolderToSearch: string;
  noSearchResults: string;
  searchResultCount: (matches: number, files: number, truncated?: boolean) => string;

  // Quick Open (Go to File)
  quickOpenPlaceholder: string;
  quickOpenNoFiles: string;
  quickOpenOpenTabs: string;
  quickOpenProjectFiles: string;
  quickOpenHint: string;

  // StatusBar
  wordsUnit: string;
  charsUnit: string;
  switchFormatTitle: string;
  switchFormatHeader: string;

  // Find & Replace
  showReplace: string;
  hideReplace: string;
  findPlaceholder: string;
  replacePlaceholder: string;
  caseSensitive: string;
  wholeWord: string;
  regex: string;
  inSelection: string;
  selectAllMatches: string;
  useSelectionForFindToast: (term: string) => string;
  invalidRegex: string;
  prevMatch: string;
  nextMatch: string;
  close: string;
  replaceOne: string;
  replaceAll: string;

  // External change & confirm dialogs
  externalChangeNotice: string;
  reloadFromDisk: string;
  keepCurrent: string;
  unsavedTitle: string;
  unsavedCloseTab: (title: string) => string;
  unsavedCloseWindowTitle: string;
  unsavedCloseWindow: (names: string) => string;
  discardLabel: string;
  cancelLabel: string;
  openFileTitle: string;
  openFolderTitle: string;
  saveFileTitle: string;
  copyCode: string;
  copiedCode: string;

  // Settings Modal
  settingsTitle: string;
  sectionAppearance: string;
  themeMode: string;
  themeSystem: string;
  themeLight: string;
  themeDark: string;
  languageLabel: string;
  sectionEditor: string;
  monoFont: string;
  fontSize: string;
  tabWidth: string;
  spacesUnit: (n: number) => string;
  defaultNewFile: string;
  plainTextOption: string;
  markdownOption: string;
  showLineNumbers: string;
  wordWrap: string;
  sectionMarkdown: string;
  defaultView: string;
  katexRender: string;
  sectionSaving: string;
  autoSaveOnBlur: string;
  autoSaveHint: string;
  sectionUpdates: string;
  currentVersion: string;
  checkUpdates: string;
  checkingUpdates: string;
  upToDate: string;
  updateAvailable: (version: string) => string;
  downloadAndInstall: string;
  downloadingUpdate: (pct: number) => string;
  installingUpdate: string;
  updateError: string;
  updateNotInDesktop: string;
  poweredBy: string;

  // Split handle
  splitDividerTitle: string;
}

const zh: Translations = {
  toggleSidebar: `切换侧边栏 (${MOD}${SHIFT}L)`,
  newTabTitle: `新建文档 (${MOD}N 纯文本 · ${MOD}${SHIFT}N Markdown)`,
  closeTab: (title) => `关闭 ${title}`,
  viewEdit: '源码编辑',
  viewSplit: '分屏同步',
  viewPreview: '纯阅读',
  exportTitle: '导出 Markdown',
  exportPdf: '导出为 PDF...',
  exportHtml: '导出为单文件 HTML...',
  exportPng: '导出为长图 PNG...',
  exporting: '正在导出...',
  exportSuccess: (fmt) => `已导出 ${fmt}`,
  exportFailed: '导出失败，请重试',

  sidebarFiles: '文件',
  sidebarOutline: '大纲',
  sidebarSearch: '搜索',
  refreshFolder: '刷新目录',
  switchFolder: `切换文件夹 (${MOD}${SHIFT}O)`,
  closeFolder: '关闭文件夹',
  emptyFolder: '文件夹为空',
  noFolderHint: '尚未打开文件夹，可直接拖入目录或点击下方按钮浏览本地文件。',
  openFolder: '打开文件夹',
  openCurrentFileFolder: '打开当前文件所在目录',
  plainTextNoOutline: '当前为纯文本模式，无大纲结构',
  noHeadings: '暂无 Markdown 标题',
  lineTooltip: (line, text) => `第 ${line} 行：${text}`,
  searchFolderPlaceholder: '在文件夹中搜索...',
  replaceFolderPlaceholder: '全部替换为...',
  includeGlobPlaceholder: '包含文件，如 *.md, src/**',
  excludeGlobPlaceholder: '排除文件，如 dist/**, *.min.js',
  toggleFileFilters: '文件通配符过滤 (Glob)',
  replaceAllInFolder: '全部替换',
  replaceInFile: '替换此文件',
  confirmFolderReplaceTitle: '确认跨文件替换',
  confirmFolderReplace: (m, f) => `将在 ${f} 个文件中替换约 ${m} 处匹配并直接写入磁盘，确定继续吗？`,
  folderReplaceDone: (r, f) => `已在 ${f} 个文件中替换 ${r} 处`,
  openFolderToSearch: '请先打开一个文件夹以启用跨文件全局检索。',
  noSearchResults: '未找到匹配内容',
  searchResultCount: (m, f, truncated) =>
    `${m}${truncated ? '+' : ''} 处匹配（${f} 个文件${truncated ? ' · 已截断' : ''}）`,

  quickOpenPlaceholder: '快速打开文件（支持模糊匹配）...',
  quickOpenNoFiles: '未找到匹配文件',
  quickOpenOpenTabs: '已打开标签',
  quickOpenProjectFiles: '项目文件',
  quickOpenHint: '↑↓ 选择 · Enter 打开 · Esc 关闭',

  wordsUnit: '词',
  charsUnit: '字符',
  switchFormatTitle: '点击切换文档格式（支持 txt / md / log / yml / json / toml 等）',
  switchFormatHeader: '切换格式 / 语法',

  showReplace: '展开替换',
  hideReplace: '隐藏替换',
  findPlaceholder: '查找...',
  replacePlaceholder: '替换为...',
  caseSensitive: '区分大小写',
  wholeWord: '全词匹配',
  regex: '正则表达式（支持 $1 捕获组与 \\n）',
  inSelection: '仅在选区内查找/替换',
  selectAllMatches: `全选所有匹配 (${isMacOS() ? '⌥Enter' : 'Alt+Enter'})`,
  useSelectionForFindToast: (term) => `查找词已设为「${term.length > 24 ? `${term.slice(0, 24)}…` : term}」`,
  invalidRegex: '无效',
  prevMatch: `上一个 (${SHIFT}Enter)`,
  nextMatch: '下一个 (Enter)',
  close: '关闭 (Esc)',
  replaceOne: '替换',
  replaceAll: '全部',

  externalChangeNotice: '此文件已在外部被修改，当前窗口包含未保存的更改。',
  reloadFromDisk: '重新加载',
  keepCurrent: '保留当前',
  unsavedTitle: '未保存的更改',
  unsavedCloseTab: (title) => `「${title}」有尚未保存的更改，确定要放弃更改并关闭吗？`,
  unsavedCloseWindowTitle: '确认关闭窗口',
  unsavedCloseWindow: (names) => `以下文档有未保存的更改：${names}。\n确定要放弃更改并退出 Wisp 吗？`,
  discardLabel: '放弃更改',
  cancelLabel: '取消',
  openFileTitle: '打开文件',
  openFolderTitle: '打开文件夹',
  saveFileTitle: '保存文件',
  copyCode: '复制',
  copiedCode: '已复制',

  settingsTitle: '偏好设置',
  sectionAppearance: '外观',
  themeMode: '主题模式',
  themeSystem: '跟随系统',
  themeLight: '浅色',
  themeDark: '深色',
  languageLabel: '界面语言',
  sectionEditor: '编辑器',
  monoFont: '等宽字体',
  fontSize: '字号大小',
  tabWidth: 'Tab 缩进宽度',
  spacesUnit: (n) => `${n} 空格`,
  defaultNewFile: '新建文档默认格式',
  plainTextOption: '纯文本 (.txt)',
  markdownOption: 'Markdown (.md)',
  showLineNumbers: '显示行号',
  wordWrap: '自动折行',
  sectionMarkdown: 'Markdown',
  defaultView: '打开时默认视图',
  katexRender: '数学公式渲染（KaTeX）',
  sectionSaving: '保存',
  autoSaveOnBlur: '失焦自动保存',
  autoSaveHint: '窗口失去焦点时自动保存已有路径的已修改文档',
  sectionUpdates: '版本与更新',
  currentVersion: '当前版本',
  checkUpdates: '检查更新',
  checkingUpdates: '检查中...',
  upToDate: '已是最新版本',
  updateAvailable: (v) => `发现新版本 v${v}`,
  downloadAndInstall: '下载并重启更新',
  downloadingUpdate: (pct) => `正在下载 ${pct}%...`,
  installingUpdate: '正在安装并重启...',
  updateError: '暂无法连接更新源，请稍后再试',
  updateNotInDesktop: '请在桌面端使用在线更新',
  poweredBy: 'Powered by',

  splitDividerTitle: '拖动调整分屏比例，双击恢复 50/50',
};

const en: Translations = {
  toggleSidebar: `Toggle Sidebar (${MOD}${SHIFT}L)`,
  newTabTitle: `New Document (${MOD}N Plain Text · ${MOD}${SHIFT}N Markdown)`,
  closeTab: (title) => `Close ${title}`,
  viewEdit: 'Source',
  viewSplit: 'Split',
  viewPreview: 'Preview',
  exportTitle: 'Export Markdown',
  exportPdf: 'Export as PDF...',
  exportHtml: 'Export as Standalone HTML...',
  exportPng: 'Export as Long PNG...',
  exporting: 'Exporting...',
  exportSuccess: (fmt) => `Exported ${fmt}`,
  exportFailed: 'Export failed, please try again',

  sidebarFiles: 'Files',
  sidebarOutline: 'Outline',
  sidebarSearch: 'Search',
  refreshFolder: 'Refresh Folder',
  switchFolder: `Switch Folder (${MOD}${SHIFT}O)`,
  closeFolder: 'Close Folder',
  emptyFolder: 'Folder is empty',
  noFolderHint: 'No folder open yet. Drop a folder here or browse local files below.',
  openFolder: 'Open Folder',
  openCurrentFileFolder: 'Open Current File Folder',
  plainTextNoOutline: 'No outline in Plain Text mode',
  noHeadings: 'No Markdown headings yet',
  lineTooltip: (line, text) => `Line ${line}: ${text}`,
  searchFolderPlaceholder: 'Search in folder...',
  replaceFolderPlaceholder: 'Replace across files...',
  includeGlobPlaceholder: 'Include globs, e.g. *.md, src/**',
  excludeGlobPlaceholder: 'Exclude globs, e.g. dist/**, *.min.js',
  toggleFileFilters: 'File Glob Filters',
  replaceAllInFolder: 'Replace All',
  replaceInFile: 'Replace in File',
  confirmFolderReplaceTitle: 'Confirm Replace in Folder',
  confirmFolderReplace: (m, f) =>
    `Replace ~${m} matches across ${f} files directly on disk?`,
  folderReplaceDone: (r, f) => `Replaced ${r} matches in ${f} files`,
  openFolderToSearch: 'Open a folder first to search across files.',
  noSearchResults: 'No matches found',
  searchResultCount: (m, f, truncated) =>
    `${m}${truncated ? '+' : ''} matches in ${f} files${truncated ? ' (truncated)' : ''}`,

  quickOpenPlaceholder: 'Go to file (fuzzy search)...',
  quickOpenNoFiles: 'No matching files',
  quickOpenOpenTabs: 'Open Tabs',
  quickOpenProjectFiles: 'Project Files',
  quickOpenHint: '↑↓ Navigate · Enter Open · Esc Close',

  wordsUnit: 'words',
  charsUnit: 'chars',
  switchFormatTitle: 'Click to switch format (txt / md / log / yml / json / toml...)',
  switchFormatHeader: 'Format / Syntax',

  showReplace: 'Show Replace',
  hideReplace: 'Hide Replace',
  findPlaceholder: 'Find...',
  replacePlaceholder: 'Replace with...',
  caseSensitive: 'Match Case',
  wholeWord: 'Match Whole Word',
  regex: 'Regular Expression (supports $1 & \\n)',
  inSelection: 'Find / Replace in Selection',
  selectAllMatches: `Select All Matches (${isMacOS() ? '⌥Enter' : 'Alt+Enter'})`,
  useSelectionForFindToast: (term) => `Find set to "${term.length > 24 ? `${term.slice(0, 24)}…` : term}"`,
  invalidRegex: 'Invalid',
  prevMatch: `Previous (${SHIFT}Enter)`,
  nextMatch: 'Next (Enter)',
  close: 'Close (Esc)',
  replaceOne: 'Replace',
  replaceAll: 'All',

  externalChangeNotice: 'This file was modified externally and has unsaved changes.',
  reloadFromDisk: 'Reload',
  keepCurrent: 'Keep Current',
  unsavedTitle: 'Unsaved Changes',
  unsavedCloseTab: (title) => `"${title}" has unsaved changes. Discard and close?`,
  unsavedCloseWindowTitle: 'Confirm Close',
  unsavedCloseWindow: (names) => `Unsaved changes in: ${names}.\nDiscard changes and quit Wisp?`,
  discardLabel: 'Discard',
  cancelLabel: 'Cancel',
  openFileTitle: 'Open File',
  openFolderTitle: 'Open Folder',
  saveFileTitle: 'Save File',
  copyCode: 'Copy',
  copiedCode: 'Copied',

  settingsTitle: 'Settings',
  sectionAppearance: 'Appearance',
  themeMode: 'Theme',
  themeSystem: 'System',
  themeLight: 'Light',
  themeDark: 'Dark',
  languageLabel: 'Language',
  sectionEditor: 'Editor',
  monoFont: 'Monospace Font',
  fontSize: 'Font Size',
  tabWidth: 'Tab Width',
  spacesUnit: (n) => `${n} spaces`,
  defaultNewFile: 'Default New Document',
  plainTextOption: 'Plain Text (.txt)',
  markdownOption: 'Markdown (.md)',
  showLineNumbers: 'Line Numbers',
  wordWrap: 'Word Wrap',
  sectionMarkdown: 'Markdown',
  defaultView: 'Default View',
  katexRender: 'Math Equations (KaTeX)',
  sectionSaving: 'Saving',
  autoSaveOnBlur: 'Auto-save on Blur',
  autoSaveHint: 'Automatically save modified files with a disk path when window loses focus',
  sectionUpdates: 'Updates',
  currentVersion: 'Current Version',
  checkUpdates: 'Check for Updates',
  checkingUpdates: 'Checking...',
  upToDate: 'You are up to date',
  updateAvailable: (v) => `Version v${v} available`,
  downloadAndInstall: 'Update & Restart',
  downloadingUpdate: (pct) => `Downloading ${pct}%...`,
  installingUpdate: 'Installing & restarting...',
  updateError: 'Could not reach update server',
  updateNotInDesktop: 'Updates are available in the desktop app',
  poweredBy: 'Powered by',

  splitDividerTitle: 'Drag to resize split, double-click to reset 50/50',
};

export function getTranslations(locale: Locale): Translations {
  return locale === 'en' ? en : zh;
}
