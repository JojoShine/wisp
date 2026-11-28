import React, { useEffect, useRef, useState } from 'react';
import {
  CaseSensitive,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Regex,
  WholeWord,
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
import { getTranslations } from '../i18n';
import { useWispStore } from '../store/useWispStore';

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
  const locale = useWispStore((s) => s.settings.locale);
  const t = getTranslations(locale);
  const [searchText, setSearchText] = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [wholeWord, setWholeWord] = useState(false);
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
      wholeWord,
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
  }, [editorView, open, searchText, replaceText, caseSensitive, wholeWord, regexp]);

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
      wholeWord,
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
        width: 378,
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
          title={showReplace ? t.hideReplace : t.showReplace}
          className="flex items-center justify-center rounded-[5px] shrink-0 cursor-pointer"
          style={{ width: 22, height: 24, color: 'var(--icon-muted)' }}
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
            placeholder={t.findPlaceholder}
            className="flex-1 min-w-0 bg-transparent outline-none text-[12.5px]"
            style={{ color: 'var(--text-primary)' }}
          />

          <button
            type="button"
            onClick={() => setCaseSensitive((v) => !v)}
            title={t.caseSensitive}
            className="flex items-center justify-center rounded-[4px] ml-0.5 cursor-pointer"
            style={{
              width: 22,
              height: 20,
              color: caseSensitive ? 'var(--icon-active)' : 'var(--icon-muted)',
              backgroundColor: caseSensitive ? 'var(--bg-active-item)' : 'transparent',
            }}
          >
            <CaseSensitive size={14} />
          </button>

          <button
            type="button"
            onClick={() => setWholeWord((v) => !v)}
            title={t.wholeWord}
            className="flex items-center justify-center rounded-[4px] ml-0.5 cursor-pointer"
            style={{
              width: 22,
              height: 20,
              color: wholeWord ? 'var(--icon-active)' : 'var(--icon-muted)',
              backgroundColor: wholeWord ? 'var(--bg-active-item)' : 'transparent',
            }}
          >
            <WholeWord size={14} />
          </button>

          <button
            type="button"
            onClick={() => setRegexp((v) => !v)}
            title={t.regex}
            className="flex items-center justify-center rounded-[4px] ml-0.5 cursor-pointer"
            style={{
              width: 22,
              height: 20,
              color: regexp ? 'var(--icon-active)' : 'var(--icon-muted)',
              backgroundColor: regexp ? 'var(--bg-active-item)' : 'transparent',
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
            ? t.invalidRegex
            : searchText
              ? matchInfo.total === 0
                ? '0 / 0'
                : `${matchInfo.current || 1} / ${matchInfo.total}`
              : ''}
        </span>

        <button
          type="button"
          onClick={handleFindPrev}
          title={t.prevMatch}
          className="flex items-center justify-center rounded-[5px] cursor-pointer"
          style={{ width: 22, height: 24, color: 'var(--text-secondary)' }}
        >
          <ChevronUp size={14} />
        </button>
        <button
          type="button"
          onClick={handleFindNext}
          title={t.nextMatch}
          className="flex items-center justify-center rounded-[5px] cursor-pointer"
          style={{ width: 22, height: 24, color: 'var(--text-secondary)' }}
        >
          <ChevronDown size={14} />
        </button>
        <button
          type="button"
          onClick={handleClose}
          title={t.close}
          className="flex items-center justify-center rounded-[5px] cursor-pointer"
          style={{ width: 22, height: 24, color: 'var(--icon-muted)' }}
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
              placeholder={t.replacePlaceholder}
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
            {t.replaceOne}
          </button>
          <button
            type="button"
            onClick={handleReplaceAll}
            className="px-2 rounded-[5px] text-[11.5px] shrink-0 cursor-pointer transition-colors"
            style={{
              height: 26,
              backgroundColor: 'var(--bg-active-item)',
              color: 'var(--text-primary)',
              fontWeight: 500,
            }}
          >
            {t.replaceAll}
          </button>
        </div>
      )}
    </div>
  );
};
