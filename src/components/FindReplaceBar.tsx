import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  CaseSensitive,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  ListChecks,
  Regex,
  TextSelect,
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
import { EditorSelection } from '@codemirror/state';
import { EditorView } from '@codemirror/view';
import { getTranslations } from '../i18n';
import { useWispStore } from '../store/useWispStore';
import type { MarkdownPreviewHandle } from './MarkdownPreview';

interface FindReplaceBarProps {
  editorView: EditorView | null;
  editorVersion: number;
  previewMode: boolean;
  previewRef: React.RefObject<MarkdownPreviewHandle | null>;
  open: boolean;
  showReplace: boolean;
  onToggleReplace: (show: boolean) => void;
  onClose: () => void;
}

interface SelectionBounds {
  from: number;
  to: number;
}

interface MatchRange {
  from: number;
  to: number;
}

function unescapeReplacement(raw: string): string {
  return raw.replace(/\\([nrt\\])/g, (_, ch: string) => {
    switch (ch) {
      case 'n':
        return '\n';
      case 'r':
        return '\r';
      case 't':
        return '\t';
      case '\\':
        return '\\';
      default:
        return ch;
    }
  });
}

function computeReplacementText(
  matchedText: string,
  query: SearchQuery,
  replaceText: string
): string {
  if (!query.regexp) return replaceText;
  const unescaped = unescapeReplacement(replaceText);
  try {
    const flags = query.caseSensitive ? '' : 'i';
    const pattern = query.wholeWord ? `\\b(?:${query.search})\\b` : query.search;
    const re = new RegExp(pattern, flags);
    return matchedText.replace(re, unescaped);
  } catch {
    return unescaped;
  }
}

function collectMatches(
  view: EditorView,
  query: SearchQuery,
  bounds: SelectionBounds | null,
  maxMatches = 10000
): MatchRange[] {
  const from = bounds ? Math.max(0, Math.min(bounds.from, view.state.doc.length)) : 0;
  const to = bounds
    ? Math.max(from, Math.min(bounds.to, view.state.doc.length))
    : view.state.doc.length;
  const cursor = query.getCursor(view.state.doc, from, to);
  const ranges: MatchRange[] = [];
  let next = cursor.next();
  while (!next.done && ranges.length < maxMatches) {
    if (next.value.to > next.value.from) {
      ranges.push({ from: next.value.from, to: next.value.to });
    }
    next = cursor.next();
  }
  return ranges;
}

export const FindReplaceBar: React.FC<FindReplaceBarProps> = ({
  editorView,
  editorVersion,
  previewMode,
  previewRef,
  open,
  showReplace,
  onToggleReplace,
  onClose,
}) => {
  const locale = useWispStore((s) => s.settings.locale);
  const findFocusTrigger = useWispStore((s) => s.findFocusTrigger);
  const searchText = useWispStore((s) => s.findQuery);
  const replaceText = useWispStore((s) => s.replaceQuery);
  const caseSensitive = useWispStore((s) => s.findCaseSensitive);
  const wholeWord = useWispStore((s) => s.findWholeWord);
  const regexp = useWispStore((s) => s.findRegexp);
  const inSelection = useWispStore((s) => s.findInSelection);
  const findHistory = useWispStore((s) => s.findHistory);
  const replaceHistory = useWispStore((s) => s.replaceHistory);

  const setFindState = useWispStore((s) => s.setFindState);
  const pushFindHistory = useWispStore((s) => s.pushFindHistory);
  const pushReplaceHistory = useWispStore((s) => s.pushReplaceHistory);

  const t = getTranslations(locale);
  const [matchInfo, setMatchInfo] = useState<{
    current: number;
    total: number;
    invalidRegex: boolean;
  }>({
    current: 0,
    total: 0,
    invalidRegex: false,
  });

  const [selectionBounds, setSelectionBounds] = useState<SelectionBounds | null>(null);
  const [findHistIdx, setFindHistIdx] = useState(-1);
  const [replaceHistIdx, setReplaceHistIdx] = useState(-1);

  const searchInputRef = useRef<HTMLTextAreaElement>(null);
  const replaceInputRef = useRef<HTMLTextAreaElement>(null);

  const buildQuery = useCallback(() => {
    return new SearchQuery({
      search: searchText,
      replace: regexp ? unescapeReplacement(replaceText) : replaceText,
      caseSensitive,
      wholeWord,
      regexp,
      literal: !regexp,
    });
  }, [searchText, replaceText, caseSensitive, wholeWord, regexp]);

  // Focus search input when opened (or re-triggered via Cmd+F) and prefill single-line selection
  // or auto-capture multi-line selection for In-Selection mode
  useEffect(() => {
    if (!open) return;
    setFindHistIdx(-1);
    setReplaceHistIdx(-1);

    if (!previewMode && editorView) {
      const sel = editorView.state.selection.main;
      if (!sel.empty) {
        const selected = editorView.state.sliceDoc(sel.from, sel.to);
        if (!selected.includes('\n') && selected.length <= 160) {
          setFindState({ findQuery: selected, findInSelection: false });
          setSelectionBounds(null);
        } else if (selected.includes('\n')) {
          setSelectionBounds({ from: sel.from, to: sel.to });
          setFindState({ findInSelection: true });
        }
      } else if (inSelection) {
        setSelectionBounds(null);
        setFindState({ findInSelection: false });
      }
    }

    requestAnimationFrame(() => {
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, findFocusTrigger]);

  // Keep search/replace textarea heights snug to content (1 to 4 lines)
  useEffect(() => {
    const resize = (el: HTMLTextAreaElement | null) => {
      if (!el) return;
      el.style.height = 'auto';
      const next = Math.max(20, Math.min(76, el.scrollHeight));
      el.style.height = `${next}px`;
    };
    resize(searchInputRef.current);
    resize(replaceInputRef.current);
  }, [searchText, replaceText, open, showReplace]);

  // Sync SearchQuery to CodeMirror OR Preview DOM whenever params / doc / selection change
  useEffect(() => {
    if (!open) return;

    if (previewMode) {
      const preview = previewRef.current;
      if (!preview) return;
      if (!searchText) {
        preview.clearSearch();
        setMatchInfo({ current: 0, total: 0, invalidRegex: false });
        return;
      }
      const stats = preview.applySearch({
        query: searchText,
        caseSensitive,
        wholeWord,
        regexp,
      });
      setMatchInfo(stats);
      return;
    }

    if (!editorView) return;
    if (!searchText) {
      editorView.dispatch({
        effects: setSearchQuery.of(new SearchQuery({ search: '' })),
      });
      setMatchInfo({ current: 0, total: 0, invalidRegex: false });
      return;
    }

    const query = buildQuery();
    if (!query.valid) {
      setMatchInfo({ current: 0, total: 0, invalidRegex: true });
      return;
    }

    editorView.dispatch({ effects: setSearchQuery.of(query) });

    try {
      const bounds = inSelection ? selectionBounds : null;
      const matches = collectMatches(editorView, query, bounds);
      const sel = editorView.state.selection.main;
      let current = 0;
      for (let i = 0; i < matches.length; i++) {
        if (matches[i].from === sel.from && matches[i].to === sel.to) {
          current = i + 1;
          break;
        }
      }
      setMatchInfo({ current, total: matches.length, invalidRegex: false });
    } catch {
      setMatchInfo({ current: 0, total: 0, invalidRegex: true });
    }
  }, [
    open,
    previewMode,
    previewRef,
    editorView,
    editorVersion,
    searchText,
    replaceText,
    caseSensitive,
    wholeWord,
    regexp,
    inSelection,
    selectionBounds,
    buildQuery,
  ]);

  const toggleInSelection = () => {
    if (previewMode || !editorView) return;
    if (inSelection) {
      setFindState({ findInSelection: false });
      setSelectionBounds(null);
      return;
    }
    const sel = editorView.state.selection.main;
    if (!sel.empty) {
      setSelectionBounds({ from: sel.from, to: sel.to });
      setFindState({ findInSelection: true });
    }
  };

  // Close UI cleanly while preserving findQuery in store so Cmd+G / Cmd+Shift+G still work!
  const handleClose = () => {
    if (previewMode) {
      previewRef.current?.clearSearch();
    } else if (editorView) {
      editorView.dispatch({
        effects: setSearchQuery.of(new SearchQuery({ search: '' })),
      });
      editorView.focus();
    }
    onClose();
  };

  const refreshEditorCounts = useCallback(
    (boundsOverride?: SelectionBounds | null) => {
      if (!editorView || !searchText) return;
      const query = buildQuery();
      if (!query.valid) return;
      const bounds = boundsOverride !== undefined ? boundsOverride : inSelection ? selectionBounds : null;
      const matches = collectMatches(editorView, query, bounds);
      const sel = editorView.state.selection.main;
      let current = 0;
      for (let i = 0; i < matches.length; i++) {
        if (matches[i].from === sel.from && matches[i].to === sel.to) {
          current = i + 1;
          break;
        }
      }
      setMatchInfo({ current, total: matches.length, invalidRegex: false });
    },
    [editorView, searchText, buildQuery, inSelection, selectionBounds]
  );

  const stepWithinSelection = (direction: 1 | -1) => {
    if (!editorView || !searchText || !selectionBounds) return;
    const query = buildQuery();
    if (!query.valid) return;
    const matches = collectMatches(editorView, query, selectionBounds);
    if (matches.length === 0) return;

    const sel = editorView.state.selection.main;
    let target: MatchRange;
    if (direction === 1) {
      target =
        matches.find((m) => m.from > sel.from || (m.from === sel.from && m.to > sel.to)) ??
        matches[0];
    } else {
      const reversed = [...matches].reverse();
      target =
        reversed.find((m) => m.from < sel.from || (m.from === sel.from && m.to < sel.to)) ??
        matches[matches.length - 1];
    }

    editorView.dispatch({
      selection: { anchor: target.from, head: target.to },
      effects: EditorView.scrollIntoView(target.from, { y: 'center' }),
    });
    refreshEditorCounts();
  };

  const handleFindNext = () => {
    if (!searchText) return;
    pushFindHistory(searchText);
    if (previewMode) {
      const res = previewRef.current?.stepSearchMatch(1);
      if (res) setMatchInfo({ ...res, invalidRegex: false });
      return;
    }
    if (!editorView) return;
    if (inSelection && selectionBounds) {
      stepWithinSelection(1);
      return;
    }
    findNext(editorView);
    refreshEditorCounts();
  };

  const handleFindPrev = () => {
    if (!searchText) return;
    pushFindHistory(searchText);
    if (previewMode) {
      const res = previewRef.current?.stepSearchMatch(-1);
      if (res) setMatchInfo({ ...res, invalidRegex: false });
      return;
    }
    if (!editorView) return;
    if (inSelection && selectionBounds) {
      stepWithinSelection(-1);
      return;
    }
    findPrevious(editorView);
    refreshEditorCounts();
  };

  const handleSelectAllMatches = () => {
    if (previewMode || !editorView || !searchText) return;
    pushFindHistory(searchText);
    const query = buildQuery();
    if (!query.valid) return;
    const bounds = inSelection ? selectionBounds : null;
    const matches = collectMatches(editorView, query, bounds, 1000);
    if (matches.length === 0) return;
    const ranges = matches.map((m) => EditorSelection.range(m.from, m.to));
    editorView.dispatch({
      selection: EditorSelection.create(ranges, 0),
      effects: EditorView.scrollIntoView(matches[0].from, { y: 'center' }),
    });
    editorView.focus();
  };

  const handleReplaceNext = () => {
    if (previewMode || !editorView || !searchText) return;
    pushFindHistory(searchText);
    if (replaceText) pushReplaceHistory(replaceText);

    if (inSelection && selectionBounds) {
      const query = buildQuery();
      if (!query.valid) return;
      const matches = collectMatches(editorView, query, selectionBounds);
      if (matches.length === 0) return;
      const sel = editorView.state.selection.main;
      const currentMatch =
        matches.find((m) => m.from === sel.from && m.to === sel.to) ??
        matches.find((m) => m.from >= sel.from) ??
        matches[0];
      const matchedStr = editorView.state.sliceDoc(currentMatch.from, currentMatch.to);
      const insert = computeReplacementText(matchedStr, query, replaceText);
      const delta = insert.length - (currentMatch.to - currentMatch.from);
      const nextBounds = { from: selectionBounds.from, to: selectionBounds.to + delta };
      setSelectionBounds(nextBounds);

      editorView.dispatch({
        changes: { from: currentMatch.from, to: currentMatch.to, insert },
        selection: { anchor: currentMatch.from + insert.length },
      });

      const afterMatches = collectMatches(editorView, query, nextBounds);
      if (afterMatches.length > 0) {
        const nextTarget =
          afterMatches.find((m) => m.from >= currentMatch.from + insert.length) ?? afterMatches[0];
        editorView.dispatch({
          selection: { anchor: nextTarget.from, head: nextTarget.to },
          effects: EditorView.scrollIntoView(nextTarget.from, { y: 'center' }),
        });
      }
      refreshEditorCounts(nextBounds);
      return;
    }

    replaceNext(editorView);
    refreshEditorCounts();
  };

  const handleReplaceAll = () => {
    if (previewMode || !editorView || !searchText) return;
    pushFindHistory(searchText);
    if (replaceText) pushReplaceHistory(replaceText);

    if (inSelection && selectionBounds) {
      const query = buildQuery();
      if (!query.valid) return;
      const matches = collectMatches(editorView, query, selectionBounds);
      if (matches.length === 0) return;
      let totalDelta = 0;
      const changes = matches.map((m) => {
        const matchedStr = editorView.state.sliceDoc(m.from, m.to);
        const insert = computeReplacementText(matchedStr, query, replaceText);
        totalDelta += insert.length - (m.to - m.from);
        return { from: m.from, to: m.to, insert };
      });
      const nextBounds = { from: selectionBounds.from, to: selectionBounds.to + totalDelta };
      setSelectionBounds(nextBounds);
      editorView.dispatch({ changes });
      refreshEditorCounts(nextBounds);
      return;
    }

    replaceAll(editorView);
    refreshEditorCounts();
  };

  const handleHistoryNav = (
    e: React.KeyboardEvent<HTMLTextAreaElement>,
    value: string,
    history: string[],
    histIdx: number,
    setHistIdx: (idx: number) => void,
    applyValue: (next: string) => void
  ): boolean => {
    if (history.length === 0) return false;
    const isMultiline = value.includes('\n');
    const el = e.currentTarget;
    if (e.key === 'ArrowUp' && (!isMultiline || el.selectionStart === 0)) {
      e.preventDefault();
      const nextIdx = Math.min(history.length - 1, histIdx + 1);
      setHistIdx(nextIdx);
      applyValue(history[nextIdx]);
      return true;
    }
    if (e.key === 'ArrowDown' && histIdx >= 0 && (!isMultiline || el.selectionEnd === value.length)) {
      e.preventDefault();
      const nextIdx = histIdx - 1;
      setHistIdx(nextIdx);
      applyValue(nextIdx < 0 ? '' : history[nextIdx]);
      return true;
    }
    return false;
  };

  if (!open) return null;

  const canUseSelection = !previewMode && !!editorView;

  return (
    <div
      className="absolute z-30 select-none"
      style={{
        top: 12,
        right: 16,
        width: previewMode ? 364 : 426,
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
      <div className="flex items-start gap-1.5">
        {!previewMode && (
          <button
            type="button"
            onClick={() => onToggleReplace(!showReplace)}
            title={showReplace ? t.hideReplace : t.showReplace}
            className="flex items-center justify-center rounded-[5px] shrink-0 cursor-pointer mt-[2px]"
            style={{ width: 22, height: 24, color: 'var(--icon-muted)' }}
          >
            {showReplace ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </button>
        )}

        <div
          className="flex items-center flex-1 min-w-0 rounded-[6px] px-2 py-[3px]"
          style={{
            minHeight: 28,
            backgroundColor: 'var(--bg-canvas)',
            border: `1px solid ${matchInfo.invalidRegex ? '#C25B4E' : 'var(--border-hairline)'}`,
          }}
        >
          <textarea
            ref={searchInputRef}
            rows={1}
            value={searchText}
            onChange={(e) => {
              setFindHistIdx(-1);
              setFindState({ findQuery: e.target.value });
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && e.altKey && !previewMode) {
                e.preventDefault();
                handleSelectAllMatches();
                return;
              }
              if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                e.preventDefault();
                const el = e.currentTarget;
                const pos = el.selectionStart ?? searchText.length;
                const next = searchText.slice(0, pos) + '\n' + searchText.slice(el.selectionEnd ?? pos);
                setFindState({ findQuery: next });
                requestAnimationFrame(() => {
                  el.selectionStart = el.selectionEnd = pos + 1;
                });
                return;
              }
              if (e.key === 'Enter') {
                e.preventDefault();
                if (e.shiftKey) handleFindPrev();
                else handleFindNext();
                return;
              }
              handleHistoryNav(
                e,
                searchText,
                findHistory,
                findHistIdx,
                setFindHistIdx,
                (v) => setFindState({ findQuery: v })
              );
            }}
            placeholder={t.findPlaceholder}
            className="flex-1 min-w-0 bg-transparent outline-none text-[12.5px] resize-none leading-[20px]"
            style={{ color: 'var(--text-primary)' }}
          />

          <div className="flex items-center shrink-0 self-start mt-[1px]">
            <button
              type="button"
              onClick={() => setFindState({ findCaseSensitive: !caseSensitive })}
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
              onClick={() => setFindState({ findWholeWord: !wholeWord })}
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
              onClick={() => setFindState({ findRegexp: !regexp })}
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

            {canUseSelection && (
              <button
                type="button"
                onClick={toggleInSelection}
                title={t.inSelection}
                className="flex items-center justify-center rounded-[4px] ml-0.5 cursor-pointer"
                style={{
                  width: 22,
                  height: 20,
                  color: inSelection ? 'var(--icon-active)' : 'var(--icon-muted)',
                  backgroundColor: inSelection ? 'var(--bg-active-item)' : 'transparent',
                }}
              >
                <TextSelect size={13.5} />
              </button>
            )}
          </div>
        </div>

        <span
          className="text-[11px] shrink-0 text-right mt-[5px]"
          style={{
            minWidth: 44,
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

        <div className="flex items-center shrink-0 mt-[2px]">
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
          {!previewMode && (
            <button
              type="button"
              onClick={handleSelectAllMatches}
              title={t.selectAllMatches}
              className="flex items-center justify-center rounded-[5px] cursor-pointer"
              style={{ width: 22, height: 24, color: 'var(--text-secondary)' }}
            >
              <ListChecks size={13.5} />
            </button>
          )}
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
      </div>

      {/* Replace Row */}
      {!previewMode && showReplace && (
        <div className="flex items-start gap-1.5 mt-1.5 pl-[28px]">
          <div
            className="flex items-center flex-1 min-w-0 rounded-[6px] px-2 py-[3px]"
            style={{
              minHeight: 28,
              backgroundColor: 'var(--bg-canvas)',
              border: '1px solid var(--border-hairline)',
            }}
          >
            <textarea
              ref={replaceInputRef}
              rows={1}
              value={replaceText}
              onChange={(e) => {
                setReplaceHistIdx(-1);
                setFindState({ replaceQuery: e.target.value });
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                  e.preventDefault();
                  const el = e.currentTarget;
                  const pos = el.selectionStart ?? replaceText.length;
                  const next =
                    replaceText.slice(0, pos) + '\n' + replaceText.slice(el.selectionEnd ?? pos);
                  setFindState({ replaceQuery: next });
                  requestAnimationFrame(() => {
                    el.selectionStart = el.selectionEnd = pos + 1;
                  });
                  return;
                }
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleReplaceNext();
                  return;
                }
                handleHistoryNav(
                  e,
                  replaceText,
                  replaceHistory,
                  replaceHistIdx,
                  setReplaceHistIdx,
                  (v) => setFindState({ replaceQuery: v })
                );
              }}
              placeholder={t.replacePlaceholder}
              className="flex-1 min-w-0 bg-transparent outline-none text-[12.5px] resize-none leading-[20px]"
              style={{ color: 'var(--text-primary)' }}
            />
          </div>

          <button
            type="button"
            onClick={handleReplaceNext}
            className="px-2 rounded-[5px] text-[11.5px] shrink-0 cursor-pointer transition-colors mt-[1px]"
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
            className="px-2 rounded-[5px] text-[11.5px] shrink-0 cursor-pointer transition-colors mt-[1px]"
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
