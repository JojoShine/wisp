import React, { useEffect, useRef, useState } from 'react';
import {
  CaseSensitive,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Regex,
  X,
} from 'lucide-react';
import {
  SearchQuery,
  findNext,
  findPrevious,
  replaceAll,
  replaceNext,
  setSearchQuery,
} from '@codemirror/search';
import type { EditorView } from '@codemirror/view';

interface FindReplaceBarProps {
  editorView: EditorView | null;
  open: boolean;
  showReplace: boolean;
  onToggleReplace: (show: boolean) => void;
  onClose: () => void;
}

export const FindReplaceBar: React.FC<FindReplaceBarProps> = ({
  editorView,
  open,
  showReplace,
  onToggleReplace,
  onClose,
}) => {
  const [searchText, setSearchText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [regexp, setRegexp] = useState(false);
  const [matchInfo, setMatchInfo] = useState<{ current: number; total: number; invalidRegex: boolean }>({
    current: 0,
    total: 0,
    invalidRegex: false,
  });

  const searchInputRef = useRef<HTMLInputElement>(null);

  // Focus search input when opened and prefill from current selection if single-line
  useEffect(() => {
    if (!open) return;
    if (editorView) {
      const sel = editorView.state.selection.main;
      if (!sel.empty) {
        const selected = editorView.state.sliceDoc(sel.from, sel.to);
        if (!selected.includes('\n') && selected.length <= 120) {
          setSearchText(selected);
        }
      }
    }
    requestAnimationFrame(() => {
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
    });
  }, [open, editorView]);

  // Apply SearchQuery to CodeMirror whenever query params change
  useEffect(() => {
    if (!editorView) return;
    if (!open || !searchText) {
      editorView.dispatch({
        effects: setSearchQuery.of(new SearchQuery({ search: '' })),
      });
      setMatchInfo({ current: 0, total: 0, invalidRegex: false });
      return;
    }

    const query = new SearchQuery({
      search: searchText,
      replace: replaceText,
      caseSensitive,
      regexp,
    });

    if (!query.valid) {
      setMatchInfo({ current: 0, total: 0, invalidRegex: true });
      return;
    }

    editorView.dispatch({ effects: setSearchQuery.of(query) });

    // Count matches & find active match index
    try {
      const cursor = query.getCursor(editorView.state.doc);
      const sel = editorView.state.selection.main;
      let total = 0;
      let current = 0;
      let next = cursor.next();
      while (!next.done && total < 5000) {
        total++;
        if (next.value.from === sel.from && next.value.to === sel.to) {
          current = total;
        }
        next = cursor.next();
      }
      setMatchInfo({ current, total, invalidRegex: false });
    } catch {
      setMatchInfo({ current: 0, total: 0, invalidRegex: true });
    }
  }, [editorView, open, searchText, replaceText, caseSensitive, regexp]);

  // Clear highlight on close
  const handleClose = () => {
    if (editorView) {
      editorView.dispatch({
        effects: setSearchQuery.of(new SearchQuery({ search: '' })),
      });
      editorView.focus();
    }
    onClose();
  };

  const refreshCounts = () => {
    if (!editorView || !searchText) return;
    const query = new SearchQuery({
      search: searchText,
      replace: replaceText,
      caseSensitive,
      regexp,
    });
    if (!query.valid) return;
    const cursor = query.getCursor(editorView.state.doc);
    const sel = editorView.state.selection.main;
    let total = 0;
    let current = 0;
    let next = cursor.next();
    while (!next.done && total < 5000) {
      total++;
      if (next.value.from === sel.from && next.value.to === sel.to) {
        current = total;
      }
      next = cursor.next();
    }
    setMatchInfo({ current, total, invalidRegex: false });
  };

  const handleFindNext = () => {
    if (!editorView || !searchText) return;
    findNext(editorView);
    refreshCounts();
  };

  const handleFindPrev = () => {
    if (!editorView || !searchText) return;
    findPrevious(editorView);
    refreshCounts();
  };

  const handleReplaceNext = () => {
    if (!editorView || !searchText) return;
    replaceNext(editorView);
    refreshCounts();
  };

  const handleReplaceAll = () => {
    if (!editorView || !searchText) return;
    replaceAll(editorView);
    refreshCounts();
  };

  if (!open) return null;

  return (
    <div
      className="absolute z-30 select-none"
      style={{
        top: 12,
        right: 16,
        width: 356,
        backgroundColor: 'var(--bg-elevated)',
        border: '1px solid var(--border-subtle)',
        borderRadius: 10,
        boxShadow: 'var(--shadow-floating)',
        padding: '8px 10px',
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.preventDefault();
          handleClose();
        }
      }}
    >
      {/* Search Row */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onToggleReplace(!showReplace)}
          title={showReplace ? '隐藏替换' : '展开替换'}
          className="flex items-center justify-center rounded-[5px] shrink-0 cursor-pointer"
          style={{ width: 22, height: 24, color: 'var(--text-muted)' }}
        >
          {showReplace ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
        </button>

        <div
          className="flex items-center flex-1 min-w-0 rounded-[6px] px-2"
          style={{
            height: 28,
            backgroundColor: 'var(--bg-canvas)',
            border: `1px solid ${matchInfo.invalidRegex ? '#C25B4E' : 'var(--border-hairline)'}`,
          }}
        >
          <input
            ref={searchInputRef}
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                if (e.shiftKey) handleFindPrev();
                else handleFindNext();
              }
            }}
            placeholder="查找..."
            className="flex-1 min-w-0 bg-transparent outline-none text-[12.5px]"
            style={{ color: 'var(--text-primary)' }}
          />

          <button
            type="button"
            onClick={() => setCaseSensitive((v) => !v)}
            title="区分大小写"
            className="flex items-center justify-center rounded-[4px] ml-0.5 cursor-pointer"
            style={{
              width: 22,
              height: 20,
              color: caseSensitive ? 'var(--accent)' : 'var(--text-muted)',
              backgroundColor: caseSensitive ? 'var(--accent-soft)' : 'transparent',
            }}
          >
            <CaseSensitive size={14} />
          </button>

          <button
            type="button"
            onClick={() => setRegexp((v) => !v)}
            title="正则表达式"
            className="flex items-center justify-center rounded-[4px] ml-0.5 cursor-pointer"
            style={{
              width: 22,
              height: 20,
              color: regexp ? 'var(--accent)' : 'var(--text-muted)',
              backgroundColor: regexp ? 'var(--accent-soft)' : 'transparent',
            }}
          >
            <Regex size={14} />
          </button>
        </div>

        <span
          className="text-[11px] shrink-0 text-right"
          style={{
            minWidth: 42,
            color: matchInfo.invalidRegex ? '#C25B4E' : 'var(--text-muted)',
            fontVariantNumeric: 'tabular-nums',
          }}
        >
          {matchInfo.invalidRegex
            ? '无效'
            : searchText
              ? matchInfo.total === 0
                ? '0 / 0'
                : `${matchInfo.current || 1} / ${matchInfo.total}`
              : ''}
        </span>

        <button
          type="button"
          onClick={handleFindPrev}
          title="上一个 (⇧Enter)"
          className="flex items-center justify-center rounded-[5px] cursor-pointer"
          style={{ width: 22, height: 24, color: 'var(--text-secondary)' }}
        >
          <ChevronUp size={14} />
        </button>
        <button
          type="button"
          onClick={handleFindNext}
          title="下一个 (Enter)"
          className="flex items-center justify-center rounded-[5px] cursor-pointer"
          style={{ width: 22, height: 24, color: 'var(--text-secondary)' }}
        >
          <ChevronDown size={14} />
        </button>
        <button
          type="button"
          onClick={handleClose}
          title="关闭 (Esc)"
          className="flex items-center justify-center rounded-[5px] cursor-pointer"
          style={{ width: 22, height: 24, color: 'var(--text-muted)' }}
        >
          <X size={13.5} />
        </button>
      </div>

      {/* Replace Row */}
      {showReplace && (
        <div className="flex items-center gap-1.5 mt-1.5 pl-[28px]">
          <div
            className="flex items-center flex-1 min-w-0 rounded-[6px] px-2"
            style={{
              height: 28,
              backgroundColor: 'var(--bg-canvas)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            <input
              type="text"
              value={replaceText}
              onChange={(e) => setReplaceText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleReplaceNext();
                }
              }}
              placeholder="替换为..."
              className="flex-1 min-w-0 bg-transparent outline-none text-[12.5px]"
              style={{ color: 'var(--text-primary)' }}
            />
          </div>

          <button
            type="button"
            onClick={handleReplaceNext}
            className="px-2 rounded-[5px] text-[11.5px] shrink-0 cursor-pointer transition-colors"
            style={{
              height: 26,
              backgroundColor: 'var(--bg-hover)',
              color: 'var(--text-primary)',
            }}
          >
            替换
          </button>
          <button
            type="button"
            onClick={handleReplaceAll}
            className="px-2 rounded-[5px] text-[11.5px] shrink-0 cursor-pointer transition-colors"
            style={{
              height: 26,
              backgroundColor: 'var(--accent-soft)',
              color: 'var(--accent)',
              fontWeight: 500,
            }}
          >
            全部
          </button>
        </div>
      )}
    </div>
  );
};
