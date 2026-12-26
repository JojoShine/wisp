import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FileCode2, FileText, Search } from 'lucide-react';
import { getTranslations } from '../i18n';
import { useWispStore } from '../store/useWispStore';
import type { ProjectFileEntry } from '../types';
import { getExtension } from '../utils/fileTypes';
import { listProjectFiles } from '../utils/tauriBridge';

const MARKDOWN_EXTS = new Set(['md', 'markdown', 'mdx']);

interface CandidateItem {
  id: string;
  name: string;
  relativePath: string;
  path: string | null;
  tabId?: string;
  isOpenTab: boolean;
}

interface ScoredItem {
  item: CandidateItem;
  score: number;
  nameIndices: number[];
  pathIndices: number[];
}

function fuzzyScore(query: string, target: string): { score: number; indices: number[] } | null {
  if (!query) return { score: 0, indices: [] };
  const q = query.toLowerCase();
  const t = target.toLowerCase();
  const indices: number[] = [];
  let qi = 0;
  let score = 0;
  let prevMatch = -2;

  for (let ti = 0; ti < t.length && qi < q.length; ti++) {
    if (t[ti] === q[qi]) {
      indices.push(ti);
      let bonus = 1;
      if (ti === prevMatch + 1) bonus += 6;
      if (ti === 0 || '/\\._- '.includes(t[ti - 1])) bonus += 5;
      else if (target[ti] >= 'A' && target[ti] <= 'Z' && target[ti - 1] >= 'a' && target[ti - 1] <= 'z') {
        bonus += 4;
      }
      score += bonus;
      prevMatch = ti;
      qi++;
    }
  }

  if (qi < q.length) return null;
  // Prefer shorter targets when match quality ties
  score -= Math.min(20, target.length * 0.05);
  return { score, indices };
}

function renderHighlighted(text: string, indices: number[]) {
  if (indices.length === 0) return text;
  const set = new Set(indices);
  const parts: React.ReactNode[] = [];
  let buf = '';
  let inMatch = false;

  const flush = (key: number) => {
    if (!buf) return;
    if (inMatch) {
      parts.push(
        <span key={key} style={{ color: 'var(--accent)', fontWeight: 600 }}>
          {buf}
        </span>
      );
    } else {
      parts.push(<React.Fragment key={key}>{buf}</React.Fragment>);
    }
    buf = '';
  };

  for (let i = 0; i < text.length; i++) {
    const matched = set.has(i);
    if (matched !== inMatch) {
      flush(i);
      inMatch = matched;
    }
    buf += text[i];
  }
  flush(text.length);
  return parts;
}

export const QuickOpenModal: React.FC = () => {
  const open = useWispStore((s) => s.quickOpenOpen);
  const setQuickOpenOpen = useWispStore((s) => s.setQuickOpenOpen);
  const tabs = useWispStore((s) => s.tabs);
  const activeTabId = useWispStore((s) => s.activeTabId);
  const folderRoot = useWispStore((s) => s.folderRoot);
  const locale = useWispStore((s) => s.settings.locale);
  const setActiveTab = useWispStore((s) => s.setActiveTab);
  const openFileFromDisk = useWispStore((s) => s.openFileFromDisk);

  const t = getTranslations(locale);
  const [query, setQuery] = useState('');
  const [projectFiles, setProjectFiles] = useState<ProjectFileEntry[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setSelectedIndex(0);
    requestAnimationFrame(() => {
      inputRef.current?.focus();
    });

    if (!folderRoot) {
      setProjectFiles([]);
      return;
    }
    let cancelled = false;
    void listProjectFiles(folderRoot).then((entries) => {
      if (!cancelled) setProjectFiles(entries);
    });
    return () => {
      cancelled = true;
    };
  }, [open, folderRoot]);

  const candidates = useMemo<CandidateItem[]>(() => {
    const list: CandidateItem[] = [];
    const seenPaths = new Set<string>();

    for (const tab of tabs) {
      if (tab.path) seenPaths.add(tab.path);
      list.push({
        id: `tab:${tab.id}`,
        name: tab.title,
        relativePath:
          tab.path && folderRoot && tab.path.startsWith(folderRoot)
            ? tab.path.slice(folderRoot.length).replace(/^[/\\]+/, '')
            : tab.path ?? tab.title,
        path: tab.path,
        tabId: tab.id,
        isOpenTab: true,
      });
    }

    for (const file of projectFiles) {
      if (seenPaths.has(file.path)) continue;
      list.push({
        id: `file:${file.path}`,
        name: file.name,
        relativePath: file.relativePath,
        path: file.path,
        isOpenTab: false,
      });
    }
    return list;
  }, [tabs, projectFiles, folderRoot]);

  const results = useMemo<ScoredItem[]>(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      return candidates.slice(0, 60).map((item) => ({
        item,
        score: item.isOpenTab ? 10 : 0,
        nameIndices: [],
        pathIndices: [],
      }));
    }

    const scored: ScoredItem[] = [];
    for (const item of candidates) {
      const nameMatch = fuzzyScore(trimmed, item.name);
      const pathMatch = fuzzyScore(trimmed, item.relativePath);
      if (!nameMatch && !pathMatch) continue;

      const bestScore = Math.max(
        nameMatch ? nameMatch.score + 12 : -Infinity,
        pathMatch ? pathMatch.score : -Infinity
      ) + (item.isOpenTab ? 3 : 0);

      scored.push({
        item,
        score: bestScore,
        nameIndices: nameMatch?.indices ?? [],
        pathIndices: pathMatch?.indices ?? [],
      });
    }

    scored.sort((a, b) => b.score - a.score);
    return scored.slice(0, 60);
  }, [candidates, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>(`[data-idx="${selectedIndex}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex]);

  if (!open) return null;

  const openSelected = (entry?: ScoredItem) => {
    const target = entry ?? results[selectedIndex];
    if (!target) return;
    setQuickOpenOpen(false);
    if (target.item.tabId) {
      setActiveTab(target.item.tabId);
    } else if (target.item.path) {
      void openFileFromDisk(target.item.path);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[12vh] select-none"
      style={{ backgroundColor: 'rgba(0, 0, 0, 0.24)' }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setQuickOpenOpen(false);
      }}
    >
      <div
        className="w-[520px] max-w-[90vw] rounded-[12px] overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-elevated)',
          border: '1px solid var(--border-subtle)',
          boxShadow: 'var(--shadow-modal)',
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') {
            e.preventDefault();
            setQuickOpenOpen(false);
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            setSelectedIndex((i) => (results.length === 0 ? 0 : (i + 1) % results.length));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setSelectedIndex((i) =>
              results.length === 0 ? 0 : (i - 1 + results.length) % results.length
            );
          } else if (e.key === 'Enter') {
            e.preventDefault();
            openSelected();
          }
        }}
      >
        <div
          className="flex items-center gap-2.5 px-3.5"
          style={{
            height: 44,
            borderBottom: '1px solid var(--border-hairline)',
          }}
        >
          <Search size={15} style={{ color: 'var(--icon-muted)', flexShrink: 0 }} />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.quickOpenPlaceholder}
            className="flex-1 min-w-0 bg-transparent outline-none text-[13.5px]"
            style={{ color: 'var(--text-primary)' }}
          />
        </div>

        <div ref={listRef} className="max-h-[340px] overflow-y-auto p-1.5">
          {results.length === 0 ? (
            <div className="py-8 text-center text-[12.5px]" style={{ color: 'var(--text-muted)' }}>
              {t.quickOpenNoFiles}
            </div>
          ) : (
            results.map((entry, idx) => {
              const selected = idx === selectedIndex;
              const isActive = entry.item.tabId === activeTabId;
              const isMd = MARKDOWN_EXTS.has(getExtension(entry.item.name));
              return (
                <button
                  key={entry.item.id}
                  data-idx={idx}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => openSelected(entry)}
                  className="w-full flex items-center justify-between gap-3 rounded-[7px] px-2.5 text-left cursor-pointer transition-colors"
                  style={{
                    height: 36,
                    backgroundColor: selected ? 'var(--bg-active-item)' : 'transparent',
                    color: 'var(--text-primary)',
                  }}
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="flex items-center justify-center shrink-0"
                      style={{ color: selected ? 'var(--icon-active)' : 'var(--icon-muted)' }}
                    >
                      {isMd ? <FileText size={14} strokeWidth={1.7} /> : <FileCode2 size={14} strokeWidth={1.7} />}
                    </span>
                    <span className="truncate text-[13px] font-medium">
                      {renderHighlighted(entry.item.name, entry.nameIndices)}
                    </span>
                    {entry.item.relativePath !== entry.item.name && (
                      <span
                        className="truncate text-[11.5px]"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {renderHighlighted(entry.item.relativePath, entry.pathIndices)}
                      </span>
                    )}
                  </div>
                  {entry.item.isOpenTab && (
                    <span
                      className="shrink-0 text-[10.5px] px-1.5 py-0.5 rounded-[4px]"
                      style={{
                        backgroundColor: isActive ? 'var(--accent-soft)' : 'var(--bg-hover)',
                        color: isActive ? 'var(--accent)' : 'var(--text-muted)',
                      }}
                    >
                      {t.quickOpenOpenTabs}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>

        <div
          className="flex items-center justify-between px-3.5 text-[11px]"
          style={{
            height: 28,
            borderTop: '1px solid var(--border-hairline)',
            color: 'var(--text-muted)',
            backgroundColor: 'var(--bg-sidebar)',
          }}
        >
          <span>{t.quickOpenHint}</span>
          <span>{results.length}</span>
        </div>
      </div>
    </div>
  );
};
