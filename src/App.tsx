import React, { useCallback, useEffect, useRef, useState } from 'react';
import type { EditorView } from '@codemirror/view';
import { CodeEditor, type CodeEditorHandle } from './components/CodeEditor';
import { FindReplaceBar } from './components/FindReplaceBar';
import { MarkdownPreview, type MarkdownPreviewHandle } from './components/MarkdownPreview';
import { QuickOpenModal } from './components/QuickOpenModal';
import { SettingsModal } from './components/SettingsModal';
import { Sidebar } from './components/Sidebar';
import { StatusBar } from './components/StatusBar';
import { TitleBar } from './components/TitleBar';
import { getTranslations } from './i18n';
import { useWispStore } from './store/useWispStore';
import type { ExportFormat } from './types';
import { exportMarkdown } from './utils/exportMarkdown';
import { isImageFilePath } from './utils/fileTypes';
import { setCachedLocalImageUri } from './utils/markdownRenderer';
import {
  confirmUnsavedChanges,
  copyImageToAssets,
  readFileDataUri,
  setMenuLocale,
  setWindowTitle,
  subscribeCloseRequested,
  subscribeDragDrop,
  subscribeFileChanged,
  subscribeMenuAction,
  subscribeOpenPaths,
  takePendingOpenedPaths,
} from './utils/tauriBridge';

export const App: React.FC = () => {
  const tabs = useWispStore((s) => s.tabs);
  const activeTabId = useWispStore((s) => s.activeTabId);
  const settings = useWispStore((s) => s.settings);
  const findBarOpen = useWispStore((s) => s.findBarOpen);
  const findBarShowReplace = useWispStore((s) => s.findBarShowReplace);
  const splitRatio = useWispStore((s) => s.splitRatio);
  const jumpToLineRequest = useWispStore((s) => s.jumpToLineRequest);
  const toastMessage = useWispStore((s) => s.toastMessage);

  const updateTabContent = useWispStore((s) => s.updateTabContent);
  const updateTabCursor = useWispStore((s) => s.updateTabCursor);
  const openFindBar = useWispStore((s) => s.openFindBar);
  const closeFindBar = useWispStore((s) => s.closeFindBar);
  const setSplitRatio = useWispStore((s) => s.setSplitRatio);
  const reloadTabFromDisk = useWispStore((s) => s.reloadTabFromDisk);
  const dismissExternalChange = useWispStore((s) => s.dismissExternalChange);
  const showToast = useWispStore((s) => s.showToast);

  const t = getTranslations(settings.locale);
  const activeTab = tabs.find((tItem) => tItem.id === activeTabId) ?? tabs[0];

  const editorRef = useRef<CodeEditorHandle>(null);
  const previewRef = useRef<MarkdownPreviewHandle>(null);
  const workspaceRef = useRef<HTMLDivElement>(null);
  const [editorView, setEditorView] = useState<EditorView | null>(null);
  const [editorVersion, setEditorVersion] = useState(0);
  const [exporting, setExporting] = useState(false);

  const handleUseSelectionForFind = useCallback(() => {
    const store = useWispStore.getState();
    const tr = getTranslations(store.settings.locale);
    const chosen = editorRef.current?.useSelectionForFind();
    if (chosen) {
      showToast(tr.useSelectionForFindToast(chosen));
    }
  }, [showToast]);

  const handleExportMarkdown = useCallback(
    async (format: ExportFormat) => {
      const store = useWispStore.getState();
      const tab = store.tabs.find((item) => item.id === store.activeTabId);
      const tr = getTranslations(store.settings.locale);
      if (!tab || !tab.isMarkdown) return;
      setExporting(true);
      try {
        const ok = await exportMarkdown(
          format,
          tab,
          store.settings.enableKatex,
          store.settings.fontSize
        );
        if (ok && format !== 'pdf') {
          showToast(tr.exportSuccess(format.toUpperCase()));
        }
      } catch (err) {
        console.error('Export failed:', err);
        showToast(tr.exportFailed);
      } finally {
        setExporting(false);
      }
    },
    [showToast]
  );

  // Sync macOS native menu bar language whenever locale changes
  useEffect(() => {
    document.documentElement.lang = settings.locale === 'en' ? 'en' : 'zh-CN';
    void setMenuLocale(settings.locale);
  }, [settings.locale]);

  // Sync theme to <html data-theme="...">
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    const applyTheme = () => {
      const resolved =
        settings.theme === 'system'
          ? media.matches
            ? 'dark'
            : 'light'
          : settings.theme;
      document.documentElement.setAttribute('data-theme', resolved);
    };
    applyTheme();
    media.addEventListener('change', applyTheme);
    return () => media.removeEventListener('change', applyTheme);
  }, [settings.theme]);

  // Sync window title with active document & dirty marker
  useEffect(() => {
    if (!activeTab) return;
    const prefix = activeTab.isDirty ? '• ' : '';
    void setWindowTitle(`${prefix}${activeTab.title} — Wisp`);
  }, [activeTab?.title, activeTab?.isDirty, activeTab]);

  // Handle Outline heading jump requests (run exactly once per request nonce)
  const lastJumpNonceRef = useRef<number>(0);
  useEffect(() => {
    if (!jumpToLineRequest) return;
    if (jumpToLineRequest.nonce === lastJumpNonceRef.current) return;
    if (jumpToLineRequest.tabId !== activeTabId) return;
    lastJumpNonceRef.current = jumpToLineRequest.nonce;
    editorRef.current?.jumpToLine(
      jumpToLineRequest.line,
      jumpToLineRequest.col,
      jumpToLineRequest.matchLen
    );
    previewRef.current?.scrollToLine(jumpToLineRequest.line);
  }, [jumpToLineRequest, activeTabId]);

  // Wire up Tauri v2 OS events (Finder open, drag-drop, file watch, menu bar, window close)
  useEffect(() => {
    const unlisteners: (() => void)[] = [];
    let active = true;

    const handleMenuAction = (action: string) => {
      const store = useWispStore.getState();
      switch (action) {
        case 'open-settings':
          store.setSettingsOpen(true);
          break;
        case 'check-updates':
          store.triggerCheckUpdates();
          break;
        case 'export-pdf':
          void handleExportMarkdown('pdf');
          break;
        case 'export-html':
          void handleExportMarkdown('html');
          break;
        case 'export-png':
          void handleExportMarkdown('png');
          break;
        case 'new-plain-tab':
          store.createNewTab('plain');
          break;
        case 'new-md-tab':
          store.createNewTab('markdown');
          break;
        case 'new-tab':
          store.createNewTab();
          break;
        case 'open-file':
          void store.openFilePrompt();
          break;
        case 'open-folder':
          void store.openFolderPrompt();
          break;
        case 'go-to-file':
          store.setQuickOpenOpen(true);
          break;
        case 'close-folder':
          store.closeFolder();
          break;
        case 'save-file':
          void store.saveTab(undefined, false);
          break;
        case 'save-as':
          void store.saveTab(undefined, true);
          break;
        case 'close-tab':
          void store.closeTab(store.activeTabId);
          break;
        case 'find':
          store.openFindBar(false);
          break;
        case 'find-replace':
          store.openFindBar(true);
          break;
        case 'use-selection-for-find':
          handleUseSelectionForFind();
          break;
        case 'find-in-folder':
          store.openFolderSearch();
          break;
        case 'toggle-sidebar':
          store.toggleSidebar();
          break;
        case 'view-edit':
          store.setTabViewMode('edit');
          break;
        case 'view-split':
          store.setTabViewMode('split');
          break;
        case 'view-preview':
          store.setTabViewMode('preview');
          break;
        case 'view-toggle':
          store.toggleEditPreview();
          break;
        case 'zoom-in':
          store.zoomFont(1);
          break;
        case 'zoom-out':
          store.zoomFont(-1);
          break;
        case 'zoom-reset':
          store.zoomFont('reset');
          break;
      }
    };

    void (async () => {
      // Cold-start files opened via Finder double-click
      const pending = await takePendingOpenedPaths();
      if (active && pending.length > 0) {
        await useWispStore.getState().openPaths(pending);
      }

      const u1 = await subscribeOpenPaths((paths) => {
        void useWispStore.getState().openPaths(paths);
      });
      const u2 = await subscribeDragDrop((paths) => {
        void (async () => {
          const store = useWispStore.getState();
          const current = store.tabs.find((tItem) => tItem.id === store.activeTabId);
          const imagePaths: string[] = [];
          const otherPaths: string[] = [];

          for (const p of paths) {
            if (current?.isMarkdown && isImageFilePath(p)) {
              imagePaths.push(p);
            } else {
              otherPaths.push(p);
            }
          }

          if (imagePaths.length > 0 && current) {
            const snippets: string[] = [];
            for (const imgPath of imagePaths) {
              const saved = await copyImageToAssets(current.path, imgPath);
              if (saved) {
                const dataUri = await readFileDataUri(saved.absolutePath);
                if (dataUri) {
                  setCachedLocalImageUri(saved.absolutePath, dataUri);
                }
                snippets.push(`![](${saved.markdownRef})`);
              }
            }
            if (snippets.length > 0) {
              editorRef.current?.insertText(snippets.join('\n'));
              void store.refreshFolderTree();
            }
          }

          if (otherPaths.length > 0) {
            await store.openPaths(otherPaths);
          }
        })();
      });
      const u3 = await subscribeFileChanged((path) => {
        void useWispStore.getState().handleExternalFileChanged(path);
      });
      const u4 = await subscribeMenuAction(handleMenuAction);
      const u5 = await subscribeCloseRequested(async () => {
        const dirtyTabs = useWispStore.getState().tabs.filter((t) => t.isDirty);
        if (dirtyTabs.length === 0) return true;
        const names = dirtyTabs.map((t) => `「${t.title}」`).join('、');
        return confirmUnsavedChanges(
          `以下文档有未保存的更改：${names}。\n确定要放弃更改并退出 Wisp 吗？`,
          '确认关闭窗口'
        );
      });

      if (!active) {
        u1();
        u2();
        u3();
        u4();
        u5();
      } else {
        unlisteners.push(u1, u2, u3, u4, u5);
      }
    })();

    const handleBlur = () => {
      void useWispStore.getState().saveAllDirtyOnBlur();
    };
    window.addEventListener('blur', handleBlur);

    return () => {
      active = false;
      window.removeEventListener('blur', handleBlur);
      unlisteners.forEach((fn) => fn());
    };
  }, []);

  // Keyboard shortcuts (Tab switching + browser-dev parity with macOS native menu accelerators)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      const store = useWispStore.getState();

      // Ctrl + Tab / Ctrl + Shift + Tab
      if (e.ctrlKey && e.key === 'Tab') {
        e.preventDefault();
        store.cycleTab(e.shiftKey ? -1 : 1);
        return;
      }

      if (!mod) return;

      const key = e.key.toLowerCase();
      if (e.shiftKey && (e.key === '[' || e.key === '{')) {
        e.preventDefault();
        store.cycleTab(-1);
      } else if (e.shiftKey && (e.key === ']' || e.key === '}')) {
        e.preventDefault();
        store.cycleTab(1);
      } else if (key === ',' && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        store.setSettingsOpen(!store.settingsOpen);
      } else if (key === 'n' && e.shiftKey) {
        e.preventDefault();
        store.createNewTab('markdown');
      } else if (key === 'n' && !e.shiftKey) {
        e.preventDefault();
        store.createNewTab('plain');
      } else if (key === 'o' && e.shiftKey) {
        e.preventDefault();
        void store.openFolderPrompt();
      } else if (key === 'o' && !e.shiftKey) {
        e.preventDefault();
        void store.openFilePrompt();
      } else if (key === 's' && e.shiftKey) {
        e.preventDefault();
        void store.saveTab(undefined, true);
      } else if (key === 's' && !e.shiftKey) {
        e.preventDefault();
        void store.saveTab(undefined, false);
      } else if (key === 'w' && !e.shiftKey) {
        e.preventDefault();
        void store.closeTab(store.activeTabId);
      } else if (key === 'l' && e.shiftKey) {
        e.preventDefault();
        store.toggleSidebar();
      } else if (key === 'f' && e.shiftKey && !e.altKey) {
        e.preventDefault();
        store.openFolderSearch();
      } else if (key === 'f' && e.altKey && !e.shiftKey) {
        e.preventDefault();
        store.openFindBar(true);
      } else if (key === 'f' && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        store.openFindBar(false);
      } else if (key === 't' && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        store.setQuickOpenOpen(!store.quickOpenOpen);
      } else if (key === 'g' && !e.altKey) {
        e.preventDefault();
        const currentTab = store.tabs.find((item) => item.id === store.activeTabId);
        const isPreviewOnly = !!currentTab?.isMarkdown && currentTab.viewMode === 'preview';
        if (isPreviewOnly) {
          previewRef.current?.stepSearchMatch(e.shiftKey ? -1 : 1);
        } else if (e.shiftKey) {
          editorRef.current?.findPrevWithStoredQuery();
        } else {
          editorRef.current?.findNextWithStoredQuery();
        }
      } else if (key === 'e' && e.shiftKey && !e.altKey) {
        e.preventDefault();
        handleUseSelectionForFind();
      } else if (key === '1' && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        store.setTabViewMode('edit');
      } else if (key === '2' && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        store.setTabViewMode('split');
      } else if (key === '3' && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        store.setTabViewMode('preview');
      } else if (key === 'e' && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        store.toggleEditPreview();
      } else if ((e.key === '=' || e.key === '+') && !e.altKey) {
        e.preventDefault();
        store.zoomFont(1);
      } else if (e.key === '-' && !e.altKey) {
        e.preventDefault();
        store.zoomFont(-1);
      } else if (e.key === '0' && !e.altKey) {
        e.preventDefault();
        store.zoomFont('reset');
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Interactive checkbox toggle in Markdown preview -> writes back to source line
  const handleToggleCheckbox = useCallback(
    (lineNum: number, checked: boolean) => {
      if (!activeTab) return;
      const lines = activeTab.content.split('\n');
      const idx = lineNum - 1;
      if (idx < 0 || idx >= lines.length) return;
      const updated = lines[idx].replace(
        /^(\s*(?:[-*+]|\d+\.)\s+)\[(?: |x|X)\]/,
        `$1[${checked ? 'x' : ' '}]`
      );
      if (updated !== lines[idx]) {
        lines[idx] = updated;
        updateTabContent(activeTab.id, lines.join('\n'));
      }
    },
    [activeTab, updateTabContent]
  );

  // Draggable Split Divider
  const handleSplitDividerMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    const container = workspaceRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();

    const onMove = (moveEv: MouseEvent) => {
      const ratio = (moveEv.clientX - rect.left) / rect.width;
      setSplitRatio(ratio);
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  if (!activeTab) return null;

  const showEditor = !activeTab.isMarkdown || activeTab.viewMode !== 'preview';
  const showPreview = activeTab.isMarkdown && activeTab.viewMode !== 'edit';
  const isSplit = showEditor && showPreview;

  return (
    <div
      className="flex flex-col w-screen h-screen overflow-hidden"
      style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-primary)' }}
    >
      <TitleBar onExportMarkdown={(fmt) => void handleExportMarkdown(fmt)} exporting={exporting} />

      <div className="flex flex-1 min-h-0 overflow-hidden">
        <Sidebar />

        <main className="relative flex flex-col flex-1 min-w-0 min-h-0 overflow-hidden">
          {/* External Modification Conflict Banner */}
          {activeTab.externalChangePending && (
            <div
              className="flex items-center justify-between px-4 py-1.5 text-[12px] shrink-0"
              style={{
                backgroundColor: 'var(--bg-code)',
                borderBottom: '1px solid var(--border-hairline)',
                color: 'var(--text-secondary)',
              }}
            >
              <span>{t.externalChangeNotice}</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void reloadTabFromDisk(activeTab.id)}
                  className="px-2.5 py-0.5 rounded-[5px] font-medium cursor-pointer"
                  style={{
                    backgroundColor: 'var(--bg-active-item)',
                    color: 'var(--text-primary)',
                  }}
                >
                  {t.reloadFromDisk}
                </button>
                <button
                  type="button"
                  onClick={() => dismissExternalChange(activeTab.id)}
                  className="px-2 py-0.5 rounded-[5px] cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {t.keepCurrent}
                </button>
              </div>
            </div>
          )}

          {/* Editor / Split / Preview Canvas */}
          <div ref={workspaceRef} className="relative flex flex-1 min-h-0 overflow-hidden">
            <FindReplaceBar
              editorView={editorView}
              editorVersion={editorVersion}
              previewMode={!showEditor}
              previewRef={previewRef}
              open={findBarOpen}
              showReplace={findBarShowReplace}
              onToggleReplace={(show) => openFindBar(show)}
              onClose={closeFindBar}
            />

            {showEditor && (
              <div
                className="relative h-full min-w-0 overflow-hidden"
                style={{ width: isSplit ? `${splitRatio * 100}%` : '100%' }}
              >
                <CodeEditor
                  ref={editorRef}
                  tab={activeTab}
                  settings={settings}
                  onContentChange={(content, line, col) =>
                    updateTabContent(activeTab.id, content, { line, col })
                  }
                  onCursorChange={(line, col) => updateTabCursor(activeTab.id, line, col)}
                  onScrollLine={
                    isSplit ? (line) => previewRef.current?.scrollToLine(line) : undefined
                  }
                  onOpenFind={openFindBar}
                  onEditorActivity={() => setEditorVersion((v) => v + 1)}
                  onImageSaved={() => void useWispStore.getState().refreshFolderTree()}
                  onViewReady={setEditorView}
                />
              </div>
            )}

            {isSplit && (
              <div
                onMouseDown={handleSplitDividerMouseDown}
                onDoubleClick={() => setSplitRatio(0.5)}
                title={t.splitDividerTitle}
                className="relative shrink-0 cursor-col-resize z-10"
                style={{ width: 1, backgroundColor: 'var(--border-hairline)' }}
              >
                <div className="absolute inset-y-0 -left-[3px] w-[7px]" />
              </div>
            )}

            {showPreview && (
              <div
                className="h-full min-w-0 overflow-hidden"
                style={{ width: isSplit ? `${(1 - splitRatio) * 100}%` : '100%' }}
              >
                <MarkdownPreview
                  ref={previewRef}
                  content={activeTab.content}
                  docPath={activeTab.path}
                  enableKatex={settings.enableKatex}
                  fontSize={settings.fontSize}
                  centered={!isSplit}
                  onScrollLine={
                    isSplit ? (line) => editorRef.current?.scrollToLine(line) : undefined
                  }
                  onToggleCheckbox={handleToggleCheckbox}
                />
              </div>
            )}
          </div>
        </main>
      </div>

      <StatusBar />
      <SettingsModal />
      <QuickOpenModal />

      {toastMessage && (
        <div
          className="fixed bottom-10 left-1/2 -translate-x-1/2 z-50 px-3.5 py-1.5 rounded-[8px] text-[12px] select-none"
          style={{
            backgroundColor: 'var(--bg-elevated)',
            color: 'var(--text-primary)',
            border: '1px solid var(--border-subtle)',
            boxShadow: 'var(--shadow-floating)',
          }}
        >
          {toastMessage}
        </div>
      )}
    </div>
  );
};

export default App;
