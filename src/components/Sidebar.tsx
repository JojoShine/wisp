import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CaseSensitive,
  ChevronDown,
  ChevronRight,
  FileCode2,
  FileText,
  Folder,
  FolderOpen,
  RefreshCw,
  Regex,
  Replace,
  Search,
  SlidersHorizontal,
  WholeWord,
  X,
} from 'lucide-react';
import { getTranslations } from '../i18n';
import { useWispStore } from '../store/useWispStore';
import type { FileSearchResult, FileTreeNode, SearchLineMatch } from '../types';
import { extractOutlineHeadings, getExtension, getFileName } from '../utils/fileTypes';
import { confirmUnsavedChanges, replaceInDirectory, searchInDirectory } from '../utils/tauriBridge';

const MARKDOWN_EXTS = new Set(['md', 'markdown', 'mdx']);

interface TreeItemProps {
  node: FileTreeNode;
  depth: number;
  activePath: string | null;
  expanded: Set<string>;
  onToggleDir: (path: string) => void;
  onSelectFile: (path: string) => void;
}

const TreeItem: React.FC<TreeItemProps> = ({
  node,
  depth,
  activePath,
  expanded,
  onToggleDir,
  onSelectFile,
}) => {
  const isOpen = expanded.has(node.path);
  const isActive = !node.isDir && activePath === node.path;
  const ext = getExtension(node.name);
  const isMd = MARKDOWN_EXTS.has(ext);

  return (
    <div>
      <button
        type="button"
        onClick={() => (node.isDir ? onToggleDir(node.path) : onSelectFile(node.path))}
        title={node.path}
        className="w-full flex items-center text-left rounded-[6px] transition-colors cursor-pointer"
        style={{
          height: 32,
          marginBottom: 2,
          paddingLeft: 10 + depth * 16,
          paddingRight: 10,
          fontSize: 13,
          lineHeight: 1.4,
          backgroundColor: isActive ? 'var(--bg-active-item)' : 'transparent',
          color: isActive ? 'var(--text-primary)' : 'var(--text-secondary)',
          fontWeight: isActive ? 500 : 400,
        }}
        onMouseEnter={(e) => {
          if (!isActive) e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
        }}
        onMouseLeave={(e) => {
          if (!isActive) e.currentTarget.style.backgroundColor = 'transparent';
        }}
      >
        {node.isDir ? (
          <>
            <span className="flex items-center justify-center shrink-0 mr-1" style={{ width: 14, color: 'var(--text-muted)' }}>
              {isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            </span>
            <span className="flex items-center justify-center shrink-0 mr-2" style={{ color: 'var(--text-muted)' }}>
              {isOpen ? <FolderOpen size={15} strokeWidth={1.7} /> : <Folder size={15} strokeWidth={1.7} />}
            </span>
          </>
        ) : (
          <>
            <span className="shrink-0 mr-1" style={{ width: 14 }} />
            <span
              className="flex items-center justify-center shrink-0 mr-2"
              style={{ color: isActive ? 'var(--icon-active)' : 'var(--icon-muted)' }}
            >
              {isMd ? (
                <FileText size={15} strokeWidth={1.7} />
              ) : (
                <FileCode2 size={15} strokeWidth={1.7} />
              )}
            </span>
          </>
        )}
        <span className="truncate">{node.name}</span>
      </button>

      {node.isDir && isOpen && node.children && node.children.length > 0 && (
        <div>
          {node.children.map((child) => (
            <TreeItem
              key={child.path}
              node={child}
              depth={depth + 1}
              activePath={activePath}
              expanded={expanded}
              onToggleDir={onToggleDir}
              onSelectFile={onSelectFile}
            />
          ))}
        </div>
      )}
    </div>
  );
};

export const Sidebar: React.FC = () => {
  const sidebarOpen = useWispStore((s) => s.sidebarOpen);
  const sidebarTab = useWispStore((s) => s.sidebarTab);
  const sidebarWidth = useWispStore((s) => s.sidebarWidth);
  const folderRoot = useWispStore((s) => s.folderRoot);
  const fileTree = useWispStore((s) => s.fileTree);
  const tabs = useWispStore((s) => s.tabs);
  const activeTabId = useWispStore((s) => s.activeTabId);
  const locale = useWispStore((s) => s.settings.locale);
  const searchFocusTrigger = useWispStore((s) => s.searchFocusTrigger);

  const setSidebarTab = useWispStore((s) => s.setSidebarTab);
  const setSidebarWidth = useWispStore((s) => s.setSidebarWidth);
  const openFolderPrompt = useWispStore((s) => s.openFolderPrompt);
  const openActiveFileFolder = useWispStore((s) => s.openActiveFileFolder);
  const closeFolder = useWispStore((s) => s.closeFolder);
  const refreshFolderTree = useWispStore((s) => s.refreshFolderTree);
  const openFileFromDisk = useWispStore((s) => s.openFileFromDisk);
  const openFileAndJumpToLine = useWispStore((s) => s.openFileAndJumpToLine);
  const reloadModifiedPaths = useWispStore((s) => s.reloadModifiedPaths);
  const showToast = useWispStore((s) => s.showToast);
  const requestJumpToLine = useWispStore((s) => s.requestJumpToLine);
  const findHistory = useWispStore((s) => s.findHistory);
  const pushFindHistory = useWispStore((s) => s.pushFindHistory);

  const t = getTranslations(locale);
  const [expandedDirs, setExpandedDirs] = useState<Set<string>>(() => new Set());

  // TextMate-style Folder Search & Replace state
  const [searchQuery, setSearchQuery] = useState('');
  const [replaceQuery, setReplaceQuery] = useState('');
  const [showFolderReplace, setShowFolderReplace] = useState(false);
  const [showGlobFilters, setShowGlobFilters] = useState(false);
  const [includeGlob, setIncludeGlob] = useState('');
  const [excludeGlob, setExcludeGlob] = useState('');
  const [searchCase, setSearchCase] = useState(false);
  const [searchWord, setSearchWord] = useState(false);
  const [searchRegex, setSearchRegex] = useState(false);
  const [searchResults, setSearchResults] = useState<FileSearchResult[]>([]);
  const [searchTotalMatches, setSearchTotalMatches] = useState(0);
  const [searchTruncated, setSearchTruncated] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const [replacing, setReplacing] = useState(false);
  const [searchNonce, setSearchNonce] = useState(0);
  const [histIdx, setHistIdx] = useState(-1);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const activeTab = tabs.find((item) => item.id === activeTabId) ?? tabs[0];

  const headings = useMemo(() => {
    if (!activeTab || !activeTab.isMarkdown) return [];
    return extractOutlineHeadings(activeTab.content);
  }, [activeTab]);

  // Focus folder search input when triggered via Cmd+Shift+F
  useEffect(() => {
    if (sidebarOpen && sidebarTab === 'search') {
      requestAnimationFrame(() => {
        searchInputRef.current?.focus();
        searchInputRef.current?.select();
      });
    }
  }, [sidebarOpen, sidebarTab, searchFocusTrigger]);

  // Debounced cross-file folder search in Rust
  useEffect(() => {
    if (!folderRoot || sidebarTab !== 'search') return;
    if (!searchQuery.trim()) {
      setSearchResults([]);
      setSearchTotalMatches(0);
      setSearchTruncated(false);
      setSearchError(false);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(() => {
      void (async () => {
        try {
          const res = await searchInDirectory(
            folderRoot,
            searchQuery,
            searchCase,
            searchWord,
            searchRegex,
            includeGlob,
            excludeGlob
          );
          if (!cancelled) {
            setSearchResults(res.results);
            setSearchTotalMatches(res.totalMatches);
            setSearchTruncated(res.truncated);
            setSearchError(false);
          }
        } catch {
          if (!cancelled) {
            setSearchResults([]);
            setSearchTotalMatches(0);
            setSearchTruncated(false);
            setSearchError(true);
          }
        }
      })();
    }, 160);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [
    folderRoot,
    sidebarTab,
    searchQuery,
    searchCase,
    searchWord,
    searchRegex,
    includeGlob,
    excludeGlob,
    searchNonce,
  ]);

  if (!sidebarOpen) return null;

  const handleFolderReplace = async (targetFile?: FileSearchResult) => {
    if (!folderRoot || !searchQuery || replacing) return;
    const targetFiles = targetFile ? [targetFile] : searchResults;
    if (targetFiles.length === 0) return;

    const matchCount = targetFile ? targetFile.matches.length : searchTotalMatches;
    if (!targetFile) {
      const ok = await confirmUnsavedChanges(
        t.confirmFolderReplace(matchCount, targetFiles.length),
        t.confirmFolderReplaceTitle,
        t.replaceAllInFolder,
        t.cancelLabel
      );
      if (!ok) return;
    }

    setReplacing(true);
    try {
      pushFindHistory(searchQuery);
      const res = await replaceInDirectory(
        folderRoot,
        searchQuery,
        replaceQuery,
        searchCase,
        searchWord,
        searchRegex,
        includeGlob,
        excludeGlob,
        targetFile ? [targetFile.path] : undefined
      );
      if (res.modifiedPaths.length > 0) {
        await reloadModifiedPaths(res.modifiedPaths);
      }
      showToast(t.folderReplaceDone(res.replacements, res.filesModified));
      setSearchNonce((n) => n + 1);
    } catch (err) {
      console.error('Folder replace failed:', err);
    } finally {
      setReplacing(false);
    }
  };

  const renderHighlightedMatch = (m: SearchLineMatch) => {
    const start = Math.max(0, Math.min(m.previewMatchStart, m.text.length));
    const end = Math.max(start, Math.min(start + m.previewMatchLen, m.text.length));
    if (end <= start) return m.text;
    return (
      <>
        {m.text.slice(0, start)}
        <mark
          style={{
            backgroundColor: 'var(--match-bg)',
            color: 'var(--text-primary)',
            borderRadius: 2,
            padding: '0 1px',
          }}
        >
          {m.text.slice(start, end)}
        </mark>
        {m.text.slice(end)}
      </>
    );
  };

  const toggleDir = (path: string) => {
    setExpandedDirs((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const handleResizeMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    const startX = e.clientX;
    const startW = sidebarWidth;
    const onMove = (moveEv: MouseEvent) => {
      setSidebarWidth(startW + (moveEv.clientX - startX));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  return (
    <aside
      className="relative flex flex-col shrink-0 select-none h-full"
      style={{
        width: sidebarWidth,
        backgroundColor: 'var(--bg-sidebar)',
        borderRight: '1px solid var(--border-hairline)',
      }}
    >
      {/* Top 3-Tab Pill Switcher (Files / Outline / Search) */}
      <div className="shrink-0" style={{ padding: '10px 12px 8px' }}>
        <div
          className="grid grid-cols-3 rounded-[7px] p-[2px] gap-[2px]"
          style={{
            height: 30,
            backgroundColor: 'var(--bg-pill-track)',
            border: '1px solid var(--border-hairline)',
          }}
        >
          {(
            [
              { id: 'files', label: t.sidebarFiles },
              { id: 'outline', label: t.sidebarOutline },
              { id: 'search', label: t.sidebarSearch },
            ] as const
          ).map((item) => {
            const selected = sidebarTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSidebarTab(item.id)}
                className="flex items-center justify-center rounded-[5px] text-[12px] transition-all cursor-pointer"
                style={{
                  backgroundColor: selected ? 'var(--bg-pill-active)' : 'transparent',
                  color: selected ? 'var(--text-primary)' : 'var(--text-muted)',
                  fontWeight: selected ? 500 : 400,
                  border: selected
                    ? '1px solid var(--border-pill-active)'
                    : '1px solid transparent',
                  boxShadow: selected ? 'var(--shadow-pill-active)' : 'none',
                }}
              >
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Sidebar Body */}
      {sidebarTab === 'files' ? (
        <div className="flex flex-col flex-1 min-h-0">
          {folderRoot ? (
            <>
              <div
                className="flex items-center justify-between px-3 py-1.5 shrink-0"
                style={{ color: 'var(--text-muted)', fontSize: 11.5 }}
              >
                <span className="truncate font-medium uppercase tracking-wide" title={folderRoot}>
                  {getFileName(folderRoot, folderRoot)}
                </span>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => void refreshFolderTree()}
                    title={t.refreshFolder}
                    className="flex items-center justify-center rounded-[4px] p-1 cursor-pointer"
                    style={{ color: 'var(--icon-muted)' }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.color = 'var(--icon-active)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.color = 'var(--icon-muted)';
                    }}
                  >
                    <RefreshCw size={12.5} />
                  </button>
                  <button
                    type="button"
                    onClick={() => void openFolderPrompt()}
                    title={t.switchFolder}
                    className="flex items-center justify-center rounded-[4px] p-1 cursor-pointer"
                    style={{ color: 'var(--icon-muted)' }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.color = 'var(--icon-active)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.color = 'var(--icon-muted)';
                    }}
                  >
                    <FolderOpen size={12.5} />
                  </button>
                  <button
                    type="button"
                    onClick={closeFolder}
                    title={t.closeFolder}
                    aria-label={t.closeFolder}
                    className="flex items-center justify-center rounded-[4px] p-1 cursor-pointer"
                    style={{ color: 'var(--icon-muted)' }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.color = 'var(--icon-active)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.color = 'var(--icon-muted)';
                    }}
                  >
                    <X size={13} />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto px-2 pb-4">
                {fileTree.length === 0 ? (
                  <p className="px-3 py-4 text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
                    {t.emptyFolder}
                  </p>
                ) : (
                  fileTree.map((node) => (
                    <TreeItem
                      key={node.path}
                      node={node}
                      depth={0}
                      activePath={activeTab?.path ?? null}
                      expanded={expandedDirs}
                      onToggleDir={toggleDir}
                      onSelectFile={(p) => void openFileFromDisk(p)}
                    />
                  ))
                )}
              </div>
            </>
          ) : (
            <div className="flex flex-col items-center justify-center flex-1 px-5 text-center gap-2.5">
              <p className="text-[12.5px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                {t.noFolderHint}
              </p>
              {activeTab?.path && (
                <button
                  type="button"
                  onClick={() => void openActiveFileFolder()}
                  className="w-full max-w-[184px] px-3 py-1.5 rounded-[7px] text-[12px] font-medium cursor-pointer transition-opacity"
                  style={{
                    backgroundColor: 'var(--switch-on-bg)',
                    color: 'var(--switch-on-thumb)',
                  }}
                >
                  {t.openCurrentFileFolder}
                </button>
              )}
              <button
                type="button"
                onClick={() => void openFolderPrompt()}
                className="w-full max-w-[184px] px-3 py-1.5 rounded-[7px] text-[12px] font-medium cursor-pointer transition-colors"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                {t.openFolder}
              </button>
            </div>
          )}
        </div>
      ) : sidebarTab === 'outline' ? (
        <div className="flex-1 overflow-y-auto px-2 pb-4 pt-1">
          {!activeTab?.isMarkdown ? (
            <div className="px-3 py-6 text-center text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
              {t.plainTextNoOutline}
            </div>
          ) : headings.length === 0 ? (
            <div className="px-3 py-6 text-center text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
              {t.noHeadings}
            </div>
          ) : (
            headings.map((heading) => (
              <button
                key={heading.id}
                type="button"
                onClick={() => requestJumpToLine(heading.line)}
                title={t.lineTooltip(heading.line, heading.text)}
                className="w-full flex items-center text-left rounded-[6px] transition-colors cursor-pointer"
                style={{
                  height: 32,
                  marginBottom: 2,
                  paddingLeft: 10 + (heading.level - 1) * 12,
                  paddingRight: 10,
                  fontSize: 13,
                  lineHeight: 1.4,
                  color: heading.level <= 2 ? 'var(--text-primary)' : 'var(--text-secondary)',
                  fontWeight: heading.level === 1 ? 600 : heading.level === 2 ? 500 : 400,
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.backgroundColor = 'transparent';
                }}
              >
                <span className="truncate">{heading.text}</span>
              </button>
            ))
          )}
        </div>
      ) : (
        /* TextMate-Style Folder Global Search & Replace Panel (⌘⇧F) */
        <div className="flex flex-col flex-1 min-h-0">
          {!folderRoot ? (
            <div className="flex flex-col items-center justify-center flex-1 px-5 text-center gap-3">
              <p className="text-[12.5px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                {t.openFolderToSearch}
              </p>
              <button
                type="button"
                onClick={() => void openFolderPrompt()}
                className="px-3 py-1.5 rounded-[7px] text-[12.5px] font-medium cursor-pointer transition-colors"
                style={{
                  backgroundColor: 'var(--bg-elevated)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                {t.openFolder}
              </button>
            </div>
          ) : (
            <>
              <div className="px-2.5 pb-2 shrink-0 space-y-1.5">
                {/* Search Input Row */}
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setShowFolderReplace((v) => !v)}
                    title={showFolderReplace ? t.hideReplace : t.showReplace}
                    className="flex items-center justify-center rounded-[4px] shrink-0 cursor-pointer"
                    style={{ width: 18, height: 26, color: 'var(--icon-muted)' }}
                  >
                    {showFolderReplace ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                  </button>

                  <div
                    className="flex items-center flex-1 min-w-0 rounded-[7px] px-1.5 gap-0.5"
                    style={{
                      height: 30,
                      backgroundColor: 'var(--bg-canvas)',
                      border: `1px solid ${searchError ? '#C25B4E' : 'var(--border-subtle)'}`,
                    }}
                  >
                    <Search size={12.5} style={{ color: 'var(--icon-muted)', flexShrink: 0 }} />
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={searchQuery}
                      onChange={(e) => {
                        setHistIdx(-1);
                        setSearchQuery(e.target.value);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && searchQuery) {
                          pushFindHistory(searchQuery);
                        } else if (e.key === 'ArrowUp' && findHistory.length > 0) {
                          e.preventDefault();
                          const next = Math.min(findHistory.length - 1, histIdx + 1);
                          setHistIdx(next);
                          setSearchQuery(findHistory[next]);
                        } else if (e.key === 'ArrowDown' && histIdx >= 0) {
                          e.preventDefault();
                          const next = histIdx - 1;
                          setHistIdx(next);
                          setSearchQuery(next < 0 ? '' : findHistory[next]);
                        }
                      }}
                      placeholder={t.searchFolderPlaceholder}
                      className="flex-1 min-w-0 bg-transparent outline-none text-[12px]"
                      style={{ color: 'var(--text-primary)' }}
                    />
                    <button
                      type="button"
                      onClick={() => setSearchCase((v) => !v)}
                      title={t.caseSensitive}
                      className="flex items-center justify-center rounded-[4px] cursor-pointer shrink-0"
                      style={{
                        width: 19,
                        height: 19,
                        color: searchCase ? 'var(--icon-active)' : 'var(--icon-muted)',
                        backgroundColor: searchCase ? 'var(--bg-active-item)' : 'transparent',
                      }}
                    >
                      <CaseSensitive size={12.5} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSearchWord((v) => !v)}
                      title={t.wholeWord}
                      className="flex items-center justify-center rounded-[4px] cursor-pointer shrink-0"
                      style={{
                        width: 19,
                        height: 19,
                        color: searchWord ? 'var(--icon-active)' : 'var(--icon-muted)',
                        backgroundColor: searchWord ? 'var(--bg-active-item)' : 'transparent',
                      }}
                    >
                      <WholeWord size={12.5} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setSearchRegex((v) => !v)}
                      title={t.regex}
                      className="flex items-center justify-center rounded-[4px] cursor-pointer shrink-0"
                      style={{
                        width: 19,
                        height: 19,
                        color: searchRegex ? 'var(--icon-active)' : 'var(--icon-muted)',
                        backgroundColor: searchRegex ? 'var(--bg-active-item)' : 'transparent',
                      }}
                    >
                      <Regex size={12.5} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowGlobFilters((v) => !v)}
                      title={t.toggleFileFilters}
                      className="flex items-center justify-center rounded-[4px] cursor-pointer shrink-0"
                      style={{
                        width: 19,
                        height: 19,
                        color:
                          showGlobFilters || includeGlob.trim() || excludeGlob.trim()
                            ? 'var(--icon-active)'
                            : 'var(--icon-muted)',
                        backgroundColor:
                          showGlobFilters || includeGlob.trim() || excludeGlob.trim()
                            ? 'var(--bg-active-item)'
                            : 'transparent',
                      }}
                    >
                      <SlidersHorizontal size={11.5} />
                    </button>
                  </div>
                </div>

                {/* Folder Replace Row */}
                {showFolderReplace && (
                  <div className="flex items-center gap-1 pl-[22px]">
                    <div
                      className="flex items-center flex-1 min-w-0 rounded-[7px] px-2"
                      style={{
                        height: 28,
                        backgroundColor: 'var(--bg-canvas)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <input
                        type="text"
                        value={replaceQuery}
                        onChange={(e) => setReplaceQuery(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            void handleFolderReplace();
                          }
                        }}
                        placeholder={t.replaceFolderPlaceholder}
                        className="flex-1 min-w-0 bg-transparent outline-none text-[12px]"
                        style={{ color: 'var(--text-primary)' }}
                      />
                    </div>
                    <button
                      type="button"
                      disabled={replacing || searchResults.length === 0}
                      onClick={() => void handleFolderReplace()}
                      title={t.replaceAllInFolder}
                      className="px-2 rounded-[6px] text-[11px] font-medium shrink-0 cursor-pointer disabled:opacity-40"
                      style={{
                        height: 28,
                        backgroundColor: 'var(--bg-active-item)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      {t.replaceAllInFolder}
                    </button>
                  </div>
                )}

                {/* Glob Include / Exclude Filters */}
                {showGlobFilters && (
                  <div className="space-y-1 pl-[22px]">
                    <input
                      type="text"
                      value={includeGlob}
                      onChange={(e) => setIncludeGlob(e.target.value)}
                      placeholder={t.includeGlobPlaceholder}
                      className="w-full rounded-[6px] px-2 text-[11.5px] outline-none"
                      style={{
                        height: 25,
                        backgroundColor: 'var(--bg-canvas)',
                        color: 'var(--text-primary)',
                        border: '1px solid var(--border-hairline)',
                      }}
                    />
                    <input
                      type="text"
                      value={excludeGlob}
                      onChange={(e) => setExcludeGlob(e.target.value)}
                      placeholder={t.excludeGlobPlaceholder}
                      className="w-full rounded-[6px] px-2 text-[11.5px] outline-none"
                      style={{
                        height: 25,
                        backgroundColor: 'var(--bg-canvas)',
                        color: 'var(--text-primary)',
                        border: '1px solid var(--border-hairline)',
                      }}
                    />
                  </div>
                )}

                {searchQuery.trim() && !searchError && (
                  <div className="text-[11px] px-1" style={{ color: 'var(--text-muted)' }}>
                    {searchResults.length === 0
                      ? t.noSearchResults
                      : t.searchResultCount(searchTotalMatches, searchResults.length, searchTruncated)}
                  </div>
                )}
              </div>

              <div className="flex-1 overflow-y-auto px-2 pb-4 space-y-2">
                {searchResults.map((fileRes) => (
                  <div key={fileRes.path}>
                    <div
                      className="group flex items-center justify-between px-2 py-1 text-[11.5px] font-medium"
                      style={{ color: 'var(--text-primary)' }}
                      title={fileRes.relativePath}
                    >
                      <span className="truncate">{fileRes.relativePath}</span>
                      <div className="flex items-center gap-1 ml-2 shrink-0">
                        {showFolderReplace && (
                          <button
                            type="button"
                            disabled={replacing}
                            onClick={() => void handleFolderReplace(fileRes)}
                            title={t.replaceInFile}
                            className="opacity-0 group-hover:opacity-100 flex items-center justify-center rounded-[4px] p-0.5 cursor-pointer transition-opacity"
                            style={{ color: 'var(--icon-muted)' }}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.color = 'var(--icon-active)';
                              e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.color = 'var(--icon-muted)';
                              e.currentTarget.style.backgroundColor = 'transparent';
                            }}
                          >
                            <Replace size={12} />
                          </button>
                        )}
                        <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                          {fileRes.matches.length}
                        </span>
                      </div>
                    </div>
                    {fileRes.matches.map((m, idx) => (
                      <button
                        key={`${fileRes.path}:${m.line}:${m.col}:${idx}`}
                        type="button"
                        onClick={() =>
                          void openFileAndJumpToLine(fileRes.path, m.line, m.col, m.matchLen)
                        }
                        className="w-full flex items-center gap-2 text-left rounded-[6px] px-2 transition-colors cursor-pointer"
                        style={{
                          height: 30,
                          marginBottom: 1,
                          fontSize: 12,
                          color: 'var(--text-secondary)',
                        }}
                        onMouseEnter={(e) => {
                          e.currentTarget.style.backgroundColor = 'var(--bg-hover)';
                        }}
                        onMouseLeave={(e) => {
                          e.currentTarget.style.backgroundColor = 'transparent';
                        }}
                      >
                        <span
                          className="shrink-0 text-[11px]"
                          style={{
                            minWidth: 26,
                            color: 'var(--text-muted)',
                            fontVariantNumeric: 'tabular-nums',
                          }}
                        >
                          {m.line}
                        </span>
                        <span className="truncate">{renderHighlightedMatch(m)}</span>
                      </button>
                    ))}
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* Right Edge Resize Handle */}
      <div
        onMouseDown={handleResizeMouseDown}
        className="absolute top-0 right-[-3px] w-[6px] h-full cursor-col-resize z-20"
      />
    </aside>
  );
};
