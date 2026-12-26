import { create } from 'zustand';
import type {
  AppSettings,
  CursorStats,
  FileLanguage,
  FileTreeNode,
  MarkdownViewMode,
  SidebarTab,
  TabDocument,
} from '../types';
import {
  computeTextStats,
  detectFileType,
  getDirName,
  getFileName,
  getLanguageOption,
} from '../utils/fileTypes';
import {
  confirmUnsavedChanges,
  isDirectoryPath,
  openFileDialog,
  openFolderDialog,
  readDirectoryTree,
  readTextFile,
  saveFileDialog,
  unwatchFile,
  watchFile,
  writeTextFile,
} from '../utils/tauriBridge';

const SETTINGS_STORAGE_KEY = 'wisp:settings:v1';
const SEARCH_HISTORY_STORAGE_KEY = 'wisp:search-history:v1';

interface PersistedSearchHistory {
  findHistory: string[];
  replaceHistory: string[];
}

function loadSearchHistory(): PersistedSearchHistory {
  try {
    const raw = localStorage.getItem(SEARCH_HISTORY_STORAGE_KEY);
    if (!raw) return { findHistory: [], replaceHistory: [] };
    const parsed = JSON.parse(raw) as Partial<PersistedSearchHistory>;
    return {
      findHistory: Array.isArray(parsed.findHistory)
        ? parsed.findHistory.filter((s): s is string => typeof s === 'string').slice(0, 25)
        : [],
      replaceHistory: Array.isArray(parsed.replaceHistory)
        ? parsed.replaceHistory.filter((s): s is string => typeof s === 'string').slice(0, 25)
        : [],
    };
  } catch {
    return { findHistory: [], replaceHistory: [] };
  }
}

function persistSearchHistory(history: PersistedSearchHistory): void {
  try {
    localStorage.setItem(SEARCH_HISTORY_STORAGE_KEY, JSON.stringify(history));
  } catch {
    // Ignore storage errors
  }
}

function pushUniqueHistory(list: string[], value: string): string[] {
  if (!value) return list;
  const next = [value, ...list.filter((item) => item !== value)].slice(0, 25);
  return next;
}

const DEFAULT_SETTINGS: AppSettings = {
  theme: 'system',
  locale: 'zh',
  fontFamily: '"SF Mono", "JetBrains Mono", "Cascadia Mono", Consolas, ui-monospace, Menlo, monospace',
  fontSize: 14,
  tabSize: 2,
  showLineNumbers: true,
  wordWrap: true,
  defaultMarkdownView: 'split',
  defaultNewFileType: 'plain',
  enableKatex: true,
  autoSaveOnBlur: false,
};

function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

function persistSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors
  }
}

let tabCounter = 1;
function nextTabId(): string {
  return `tab-${Date.now()}-${tabCounter++}`;
}

const WELCOME_CONTENT = `# 欢迎使用 Wisp

一款专为 macOS 打造的极简纯文本与 Markdown 编辑器。

> 克制带来专注，让工具隐于纸面之后。

## 快速上手

- [x] 自适应界面：打开 \`.txt\` / \`.json\` / \`.log\` 自动回归零干扰纯文本模式
- [x] 视图切换：\`⌘1\` 源码 · \`⌘2\` 分屏同步 · \`⌘3\` 纯阅读 · \`⌘E\` 快速切换
- [x] 极简侧边栏：\`⌘⇧L\` 呼出文件树与大纲，\`⌘,\` 打开偏好设置
- [ ] 直接拖入文件或文件夹，或按 \`⌘O\` 开始写作

## 代码与公式预览

\`\`\`rust
fn main() {
    println!("Hello, Wisp!");
}
\`\`\`

行内公式 $E = mc^2$ 与块级公式：

$$
\\int_0^\\infty e^{-x^2} \\, dx = \\frac{\\sqrt{\\pi}}{2}
$$
`;

const WELCOME_SCRATCH_CONTENT = `Wisp 纯文本模式示例（.txt / .log / .yml / .json / .toml / .csv 等均原生支持）

- 打开非 Markdown 文件时，右上角自动隐藏所有渲染控件，回归零干扰极简编辑。
- 点击右下角状态栏的「Plain Text」可随时切换语法高亮与文档模式。
- 快捷键：⌘N 新建纯文本 · ⌘⇧N 新建 Markdown · ⌘O 打开任意本地文件 · ⌘F 查找替换。
`;

function createEmptyTab(
  defaultMarkdownView: MarkdownViewMode,
  initialContent = '',
  title = 'Untitled.txt'
): TabDocument {
  const typeInfo = detectFileType(title);
  return {
    id: nextTabId(),
    title,
    path: null,
    content: initialContent,
    savedContent: initialContent,
    isDirty: false,
    isMarkdown: typeInfo.isMarkdown,
    language: typeInfo.language,
    languageLabel: typeInfo.label,
    lineEnding: 'LF',
    viewMode: typeInfo.isMarkdown ? defaultMarkdownView : 'edit',
    cursor: computeTextStats(initialContent, 1, 1),
    externalChangePending: false,
    revision: 0,
  };
}

interface WispState {
  tabs: TabDocument[];
  activeTabId: string;
  settings: AppSettings;
  sidebarOpen: boolean;
  sidebarTab: SidebarTab;
  sidebarWidth: number;
  folderRoot: string | null;
  fileTree: FileTreeNode[];
  settingsOpen: boolean;
  updateCheckTrigger: number;
  toastMessage: string | null;
  findBarOpen: boolean;
  findBarShowReplace: boolean;
  findFocusTrigger: number;
  findQuery: string;
  replaceQuery: string;
  findCaseSensitive: boolean;
  findWholeWord: boolean;
  findRegexp: boolean;
  findInSelection: boolean;
  findHistory: string[];
  replaceHistory: string[];
  quickOpenOpen: boolean;
  splitRatio: number;
  jumpToLineRequest: {
    tabId: string;
    line: number;
    col?: number;
    matchLen?: number;
    nonce: number;
  } | null;

  // Tab operations
  setActiveTab: (id: string) => void;
  cycleTab: (direction: 1 | -1) => void;
  createNewTab: (language?: FileLanguage) => void;
  setTabLanguage: (id: string, language: FileLanguage) => void;
  openPaths: (paths: string[]) => Promise<void>;
  openFileFromDisk: (path: string) => Promise<void>;
  openFileAndJumpToLine: (path: string, line: number, col?: number, matchLen?: number) => Promise<void>;
  reloadModifiedPaths: (paths: string[]) => Promise<void>;
  openFilePrompt: () => Promise<void>;
  openFolderFromDisk: (folderPath: string) => Promise<void>;
  openFolderPrompt: () => Promise<void>;
  openActiveFileFolder: () => Promise<void>;
  closeFolder: () => void;
  refreshFolderTree: () => Promise<void>;
  closeTab: (id: string) => Promise<void>;
  saveTab: (id?: string, forceDialog?: boolean) => Promise<boolean>;
  saveAllDirtyOnBlur: () => Promise<void>;
  updateTabContent: (id: string, content: string, cursor?: Partial<CursorStats>) => void;
  updateTabCursor: (id: string, line: number, col: number) => void;
  setTabViewMode: (mode: MarkdownViewMode) => void;
  toggleEditPreview: () => void;
  handleExternalFileChanged: (path: string) => Promise<void>;
  reloadTabFromDisk: (id: string) => Promise<void>;
  dismissExternalChange: (id: string) => void;

  // UI & Settings operations
  toggleSidebar: () => void;
  setSidebarOpen: (open: boolean) => void;
  setSidebarTab: (tab: SidebarTab) => void;
  setSidebarWidth: (width: number) => void;
  setSettingsOpen: (open: boolean) => void;
  triggerCheckUpdates: () => void;
  showToast: (message: string) => void;
  updateSettings: (partial: Partial<AppSettings>) => void;
  zoomFont: (delta: number | 'reset') => void;
  openFindBar: (showReplace: boolean) => void;
  closeFindBar: () => void;
  setFindState: (
    partial: Partial<{
      findQuery: string;
      replaceQuery: string;
      findCaseSensitive: boolean;
      findWholeWord: boolean;
      findRegexp: boolean;
      findInSelection: boolean;
    }>
  ) => void;
  pushFindHistory: (term: string) => void;
  pushReplaceHistory: (term: string) => void;
  setQuickOpenOpen: (open: boolean) => void;
  openFolderSearch: () => void;
  searchFocusTrigger: number;
  setSplitRatio: (ratio: number) => void;
  requestJumpToLine: (line: number, col?: number, matchLen?: number) => void;
}

const initialSettings = loadSettings();
const initialSearchHistory = loadSearchHistory();
const initialWelcomeMd = createEmptyTab(
  initialSettings.defaultMarkdownView,
  WELCOME_CONTENT,
  'Welcome.md'
);
const initialScratchTxt = createEmptyTab(
  initialSettings.defaultMarkdownView,
  WELCOME_SCRATCH_CONTENT,
  'scratch.txt'
);

export const useWispStore = create<WispState>((set, get) => ({
  tabs: [initialWelcomeMd, initialScratchTxt],
  activeTabId: initialWelcomeMd.id,
  settings: initialSettings,
  sidebarOpen: false,
  sidebarTab: 'outline',
  sidebarWidth: 240,
  folderRoot: null,
  fileTree: [],
  settingsOpen: false,
  updateCheckTrigger: 0,
  toastMessage: null,
  findBarOpen: false,
  findBarShowReplace: false,
  findFocusTrigger: 0,
  findQuery: '',
  replaceQuery: '',
  findCaseSensitive: false,
  findWholeWord: false,
  findRegexp: false,
  findInSelection: false,
  findHistory: initialSearchHistory.findHistory,
  replaceHistory: initialSearchHistory.replaceHistory,
  quickOpenOpen: false,
  searchFocusTrigger: 0,
  splitRatio: 0.5,
  jumpToLineRequest: null,

  setActiveTab: (id) => {
    const exists = get().tabs.some((t) => t.id === id);
    if (exists) {
      set({ activeTabId: id });
    }
  },

  cycleTab: (direction) => {
    const { tabs, activeTabId } = get();
    if (tabs.length <= 1) return;
    const idx = tabs.findIndex((t) => t.id === activeTabId);
    const nextIdx = (idx + direction + tabs.length) % tabs.length;
    set({ activeTabId: tabs[nextIdx].id });
  },

  createNewTab: (language) => {
    const { settings, tabs } = get();
    const targetLang = language ?? settings.defaultNewFileType;
    const langOpt = getLanguageOption(targetLang);
    const untitledCount = tabs.filter((t) => t.path === null && t.title.startsWith('Untitled')).length;
    const title =
      untitledCount === 0
        ? `Untitled.${langOpt.ext}`
        : `Untitled-${untitledCount + 1}.${langOpt.ext}`;
    const tab = createEmptyTab(settings.defaultMarkdownView, '', title);
    set({ tabs: [...tabs, tab], activeTabId: tab.id });
  },

  setTabLanguage: (id, language) => {
    const langOpt = getLanguageOption(language);
    set((state) => ({
      tabs: state.tabs.map((t) => {
        if (t.id !== id) return t;
        let nextTitle = t.title;
        if (t.path === null && /^Untitled(-\d+)?(\.[^.]+)?$/.test(t.title)) {
          const base = t.title.replace(/\.[^.]+$/, '');
          nextTitle = `${base}.${langOpt.ext}`;
        }
        return {
          ...t,
          title: nextTitle,
          isMarkdown: langOpt.isMarkdown,
          language: langOpt.language,
          languageLabel: langOpt.label,
          viewMode: langOpt.isMarkdown
            ? t.isMarkdown
              ? t.viewMode
              : state.settings.defaultMarkdownView
            : 'edit',
        };
      }),
    }));
  },

  openPaths: async (paths) => {
    for (const p of paths) {
      const isDir = await isDirectoryPath(p);
      if (isDir) {
        await get().openFolderFromDisk(p);
      } else {
        await get().openFileFromDisk(p);
      }
    }
  },

  openFileFromDisk: async (path) => {
    const existing = get().tabs.find((t) => t.path === path);
    if (existing) {
      set({ activeTabId: existing.id });
      return;
    }

    try {
      const result = await readTextFile(path);
      const title = getFileName(path);
      const typeInfo = detectFileType(path);
      const { settings, tabs } = get();

      const newTab: TabDocument = {
        id: nextTabId(),
        title,
        path: result.path,
        content: result.content,
        savedContent: result.content,
        isDirty: false,
        isMarkdown: typeInfo.isMarkdown,
        language: typeInfo.language,
        languageLabel: typeInfo.label,
        lineEnding: result.lineEnding,
        viewMode: typeInfo.isMarkdown ? settings.defaultMarkdownView : 'edit',
        cursor: computeTextStats(result.content, 1, 1),
        externalChangePending: false,
        revision: 0,
      };

      // Replace unmodified initial welcome/empty tabs for a clean single-file open experience
      const shouldReplaceInitial =
        tabs.every(
          (t) =>
            t.path === null &&
            !t.isDirty &&
            (t.title === 'Welcome.md' || t.title === 'scratch.txt' || t.content.trim() === '')
        );

      const nextTabs = shouldReplaceInitial ? [newTab] : [...tabs, newTab];
      set({ tabs: nextTabs, activeTabId: newTab.id });
      await watchFile(result.path);
    } catch (err) {
      console.error('Failed to open file:', path, err);
    }
  },

  openFileAndJumpToLine: async (path, line, col, matchLen) => {
    await get().openFileFromDisk(path);
    const activeTabId = get().activeTabId;
    set({
      jumpToLineRequest: { tabId: activeTabId, line, col, matchLen, nonce: Date.now() },
    });
  },

  reloadModifiedPaths: async (paths) => {
    if (paths.length === 0) return;
    const pathSet = new Set(paths);
    const openTabs = get().tabs.filter((t) => t.path && pathSet.has(t.path));
    for (const tab of openTabs) {
      await get().reloadTabFromDisk(tab.id);
    }
  },

  openFilePrompt: async () => {
    const selected = await openFileDialog();
    if (!selected) return;
    for (const path of selected) {
      await get().openFileFromDisk(path);
    }
  },

  openFolderFromDisk: async (folderPath) => {
    try {
      const tree = await readDirectoryTree(folderPath, 5);
      set({
        folderRoot: folderPath,
        fileTree: tree,
        sidebarOpen: true,
        sidebarTab: 'files',
      });
    } catch (err) {
      console.error('Failed to open folder:', folderPath, err);
    }
  },

  openFolderPrompt: async () => {
    const folder = await openFolderDialog();
    if (!folder) return;
    await get().openFolderFromDisk(folder);
  },

  openActiveFileFolder: async () => {
    const { tabs, activeTabId } = get();
    const activeTab = tabs.find((t) => t.id === activeTabId);
    const dir = getDirName(activeTab?.path ?? null);
    if (!dir) return;
    await get().openFolderFromDisk(dir);
  },

  closeFolder: () => {
    set({
      folderRoot: null,
      fileTree: [],
    });
  },

  refreshFolderTree: async () => {
    const { folderRoot } = get();
    if (!folderRoot) return;
    try {
      const tree = await readDirectoryTree(folderRoot, 5);
      set({ fileTree: tree });
    } catch {
      // Ignore
    }
  },

  closeTab: async (id) => {
    const { tabs, activeTabId, settings } = get();
    const target = tabs.find((t) => t.id === id);
    if (!target) return;

    if (target.isDirty) {
      const discard = await confirmUnsavedChanges(
        `「${target.title}」有尚未保存的更改，确定要放弃更改并关闭吗？`
      );
      if (!discard) return;
    }

    if (target.path) {
      await unwatchFile(target.path);
    }

    const idx = tabs.findIndex((t) => t.id === id);
    const remaining = tabs.filter((t) => t.id !== id);

    if (remaining.length === 0) {
      const ext = settings.defaultNewFileType === 'markdown' ? 'md' : 'txt';
      const fresh = createEmptyTab(settings.defaultMarkdownView, '', `Untitled.${ext}`);
      set({ tabs: [fresh], activeTabId: fresh.id });
      return;
    }

    let nextActive = activeTabId;
    if (activeTabId === id) {
      const nextIdx = Math.min(idx, remaining.length - 1);
      nextActive = remaining[nextIdx].id;
    }
    set({ tabs: remaining, activeTabId: nextActive });
  },

  saveTab: async (id, forceDialog = false) => {
    const state = get();
    const targetId = id ?? state.activeTabId;
    const target = state.tabs.find((t) => t.id === targetId);
    if (!target) return false;

    let savePath = target.path;
    if (!savePath || forceDialog) {
      const chosen = await saveFileDialog(savePath ?? target.title);
      if (!chosen) return false;
      savePath = chosen;
    }

    try {
      await writeTextFile(savePath, target.content);
      const oldPath = target.path;
      const newTitle = getFileName(savePath);
      const typeInfo = detectFileType(savePath);

      set((s) => ({
        tabs: s.tabs.map((t) =>
          t.id === targetId
            ? {
                ...t,
                path: savePath,
                title: newTitle,
                savedContent: t.content,
                isDirty: false,
                isMarkdown: typeInfo.isMarkdown,
                language: typeInfo.language,
                languageLabel: typeInfo.label,
                viewMode: typeInfo.isMarkdown
                  ? t.isMarkdown
                    ? t.viewMode
                    : s.settings.defaultMarkdownView
                  : 'edit',
                externalChangePending: false,
              }
            : t
        ),
      }));

      if (oldPath && oldPath !== savePath) {
        await unwatchFile(oldPath);
      }
      await watchFile(savePath);
      if (state.folderRoot && savePath.startsWith(state.folderRoot)) {
        await get().refreshFolderTree();
      }
      return true;
    } catch (err) {
      console.error('Failed to save file:', err);
      return false;
    }
  },

  saveAllDirtyOnBlur: async () => {
    const { settings, tabs } = get();
    if (!settings.autoSaveOnBlur) return;
    for (const tab of tabs) {
      if (tab.isDirty && tab.path) {
        await get().saveTab(tab.id, false);
      }
    }
  },

  updateTabContent: (id, content, cursor) => {
    set((state) => ({
      tabs: state.tabs.map((t) => {
        if (t.id !== id) return t;
        const nextLine = cursor?.line ?? t.cursor.line;
        const nextCol = cursor?.col ?? t.cursor.col;
        return {
          ...t,
          content,
          isDirty: content !== t.savedContent,
          cursor: computeTextStats(content, nextLine, nextCol),
        };
      }),
    }));
  },

  updateTabCursor: (id, line, col) => {
    const existing = get().tabs.find((t) => t.id === id);
    if (!existing || (existing.cursor.line === line && existing.cursor.col === col)) {
      return;
    }
    set((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === id ? { ...t, cursor: { ...t.cursor, line, col } } : t
      ),
    }));
  },

  setTabViewMode: (mode) => {
    set((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === state.activeTabId && t.isMarkdown ? { ...t, viewMode: mode } : t
      ),
    }));
  },

  toggleEditPreview: () => {
    set((state) => ({
      tabs: state.tabs.map((t) => {
        if (t.id !== state.activeTabId || !t.isMarkdown) return t;
        const nextMode: MarkdownViewMode = t.viewMode === 'edit' ? 'split' : 'edit';
        return { ...t, viewMode: nextMode };
      }),
    }));
  },

  handleExternalFileChanged: async (path) => {
    const target = get().tabs.find((t) => t.path === path);
    if (!target) return;

    if (!target.isDirty) {
      // Silent auto-refresh when there are no unsaved conflicts
      await get().reloadTabFromDisk(target.id);
    } else {
      set((state) => ({
        tabs: state.tabs.map((t) =>
          t.id === target.id ? { ...t, externalChangePending: true } : t
        ),
      }));
    }
  },

  reloadTabFromDisk: async (id) => {
    const target = get().tabs.find((t) => t.id === id);
    if (!target || !target.path) return;
    try {
      const result = await readTextFile(target.path);
      set((state) => ({
        tabs: state.tabs.map((t) =>
          t.id === id
            ? {
                ...t,
                content: result.content,
                savedContent: result.content,
                isDirty: false,
                lineEnding: result.lineEnding,
                cursor: computeTextStats(result.content, t.cursor.line, t.cursor.col),
                externalChangePending: false,
                revision: t.revision + 1,
              }
            : t
        ),
      }));
    } catch {
      // Ignore if file was temporarily unavailable
    }
  },

  dismissExternalChange: (id) => {
    set((state) => ({
      tabs: state.tabs.map((t) =>
        t.id === id ? { ...t, externalChangePending: false } : t
      ),
    }));
  },

  toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
  setSidebarOpen: (open) => set({ sidebarOpen: open }),
  setSidebarTab: (tab) => set({ sidebarTab: tab }),
  setSidebarWidth: (width) =>
    set({ sidebarWidth: Math.max(180, Math.min(360, Math.round(width))) }),
  setSettingsOpen: (open) => set({ settingsOpen: open }),
  triggerCheckUpdates: () =>
    set((s) => ({ settingsOpen: true, updateCheckTrigger: s.updateCheckTrigger + 1 })),
  showToast: (message) => {
    set({ toastMessage: message });
    setTimeout(() => {
      if (get().toastMessage === message) {
        set({ toastMessage: null });
      }
    }, 2400);
  },

  updateSettings: (partial) => {
    set((state) => {
      const next = { ...state.settings, ...partial };
      persistSettings(next);
      return { settings: next };
    });
  },

  zoomFont: (delta) => {
    const { settings, updateSettings } = get();
    if (delta === 'reset') {
      updateSettings({ fontSize: 14 });
    } else {
      const next = Math.max(11, Math.min(24, settings.fontSize + delta));
      updateSettings({ fontSize: next });
    }
  },

  openFindBar: (showReplace) =>
    set((s) => ({
      findBarOpen: true,
      findBarShowReplace: showReplace,
      findFocusTrigger: s.findFocusTrigger + 1,
    })),
  closeFindBar: () => set({ findBarOpen: false }),
  setFindState: (partial) => set(partial),
  pushFindHistory: (term) =>
    set((s) => {
      const findHistory = pushUniqueHistory(s.findHistory, term);
      persistSearchHistory({ findHistory, replaceHistory: s.replaceHistory });
      return { findHistory };
    }),
  pushReplaceHistory: (term) =>
    set((s) => {
      const replaceHistory = pushUniqueHistory(s.replaceHistory, term);
      persistSearchHistory({ findHistory: s.findHistory, replaceHistory });
      return { replaceHistory };
    }),
  setQuickOpenOpen: (open) => set({ quickOpenOpen: open }),
  openFolderSearch: () =>
    set((s) => ({
      sidebarOpen: true,
      sidebarTab: 'search',
      searchFocusTrigger: s.searchFocusTrigger + 1,
    })),
  setSplitRatio: (ratio) => set({ splitRatio: Math.max(0.25, Math.min(0.75, ratio)) }),

  requestJumpToLine: (line, col, matchLen) => {
    const activeTabId = get().activeTabId;
    set({
      jumpToLineRequest: { tabId: activeTabId, line, col, matchLen, nonce: Date.now() },
    });
  },
}));
