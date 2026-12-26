import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from 'react';
import { Compartment, EditorState, type Extension } from '@codemirror/state';
import {
  EditorView,
  drawSelection,
  dropCursor,
  highlightActiveLineGutter,
  keymap,
  lineNumbers,
} from '@codemirror/view';
import {
  defaultKeymap,
  history,
  historyKeymap,
  indentWithTab,
} from '@codemirror/commands';
import {
  HighlightStyle,
  bracketMatching,
  indentOnInput,
  indentUnit,
  syntaxHighlighting,
} from '@codemirror/language';
import { closeBrackets, closeBracketsKeymap } from '@codemirror/autocomplete';
import {
  SearchQuery,
  findNext,
  findPrevious,
  getSearchQuery,
  highlightSelectionMatches,
  search,
  selectNextOccurrence,
  setSearchQuery,
} from '@codemirror/search';
import { markdown, markdownLanguage } from '@codemirror/lang-markdown';
import { json } from '@codemirror/lang-json';
import { yaml } from '@codemirror/lang-yaml';
import { javascript } from '@codemirror/lang-javascript';
import { html } from '@codemirror/lang-html';
import { css } from '@codemirror/lang-css';
import { python } from '@codemirror/lang-python';
import { rust } from '@codemirror/lang-rust';
import { tags as t } from '@lezer/highlight';
import type { AppSettings, FileLanguage, TabDocument } from '../types';
import { useWispStore } from '../store/useWispStore';
import { setCachedLocalImageUri } from '../utils/markdownRenderer';
import {
  readFileDataUri,
  saveClipboardImage,
  saveImageBytes,
} from '../utils/tauriBridge';

const paperHighlightStyle = HighlightStyle.define([
  { tag: [t.heading, t.heading1, t.heading2, t.heading3], color: 'var(--syn-heading)', fontWeight: '600' },
  { tag: [t.heading4, t.heading5, t.heading6], color: 'var(--syn-heading)', fontWeight: '500' },
  { tag: [t.processingInstruction, t.meta, t.punctuation, t.separator], color: 'var(--syn-meta)' },
  { tag: [t.quote], color: 'var(--text-secondary)', fontStyle: 'italic' },
  { tag: [t.emphasis], fontStyle: 'italic' },
  { tag: [t.strong], fontWeight: '600' },
  { tag: [t.strikethrough], textDecoration: 'line-through', color: 'var(--text-muted)' },
  { tag: [t.link, t.url], color: 'var(--accent)', textDecoration: 'underline' },
  { tag: [t.string, t.inserted], color: 'var(--syn-string)' },
  { tag: [t.number, t.bool, t.atom, t.constant(t.variableName)], color: 'var(--syn-number)' },
  { tag: [t.keyword, t.controlKeyword, t.definitionKeyword, t.moduleKeyword], color: 'var(--syn-keyword)' },
  { tag: [t.typeName, t.className, t.tagName, t.attributeName], color: 'var(--syn-type)' },
  { tag: [t.comment], color: 'var(--syn-comment)', fontStyle: 'italic' },
  { tag: [t.monospace], color: 'var(--syn-number)' },
]);

function getLanguageExtension(language: FileLanguage): Extension {
  switch (language) {
    case 'markdown':
      return markdown({ base: markdownLanguage });
    case 'json':
      return json();
    case 'yaml':
      return yaml();
    case 'javascript':
      return javascript({ jsx: true });
    case 'typescript':
      return javascript({ typescript: true, jsx: true });
    case 'html':
      return html();
    case 'css':
      return css();
    case 'python':
      return python();
    case 'rust':
      return rust();
    default:
      return [];
  }
}

export interface CodeEditorHandle {
  getView: () => EditorView | null;
  scrollToLine: (line: number) => void;
  jumpToLine: (line: number, col?: number, matchLen?: number) => void;
  insertText: (snippet: string) => void;
  useSelectionForFind: () => string | null;
  findNextWithStoredQuery: () => boolean;
  findPrevWithStoredQuery: () => boolean;
  focus: () => void;
}

interface CodeEditorProps {
  tab: TabDocument;
  settings: AppSettings;
  onContentChange: (content: string, line: number, col: number) => void;
  onCursorChange: (line: number, col: number) => void;
  onScrollLine?: (line: number) => void;
  onOpenFind: (showReplace: boolean) => void;
  onEditorActivity?: () => void;
  onImageSaved?: () => void;
  onViewReady?: (view: EditorView | null) => void;
}

export const CodeEditor = forwardRef<CodeEditorHandle, CodeEditorProps>(
  (
    {
      tab,
      settings,
      onContentChange,
      onCursorChange,
      onScrollLine,
      onOpenFind,
      onEditorActivity,
      onImageSaved,
      onViewReady,
    },
    ref
  ) => {
    const containerRef = useRef<HTMLDivElement>(null);
    const viewRef = useRef<EditorView | null>(null);
    const ignoreNextScrollRef = useRef(false);
    const tabRef = useRef(tab);
    tabRef.current = tab;

    const callbacksRef = useRef({
      onContentChange,
      onCursorChange,
      onScrollLine,
      onOpenFind,
      onEditorActivity,
      onImageSaved,
      onViewReady,
    });
    callbacksRef.current = {
      onContentChange,
      onCursorChange,
      onScrollLine,
      onOpenFind,
      onEditorActivity,
      onImageSaved,
      onViewReady,
    };

    // Compartments for zero-flicker live updates
    const langComp = useRef(new Compartment()).current;
    const fontComp = useRef(new Compartment()).current;
    const wrapComp = useRef(new Compartment()).current;
    const lineNumComp = useRef(new Compartment()).current;
    const tabSizeComp = useRef(new Compartment()).current;

    useImperativeHandle(ref, () => ({
      getView: () => viewRef.current,
      scrollToLine: (line: number) => {
        const view = viewRef.current;
        if (!view) return;
        const clamped = Math.max(1, Math.min(line, view.state.doc.lines));
        const pos = view.state.doc.line(clamped).from;
        const block = view.lineBlockAt(pos);
        ignoreNextScrollRef.current = true;
        view.scrollDOM.scrollTop = Math.max(0, block.top - 16);
        requestAnimationFrame(() => {
          ignoreNextScrollRef.current = false;
        });
      },
      jumpToLine: (line: number, col?: number, matchLen?: number) => {
        const view = viewRef.current;
        if (!view) return;
        const clamped = Math.max(1, Math.min(line, view.state.doc.lines));
        const lineObj = view.state.doc.line(clamped);
        const offset = col && col > 1 ? Math.min(col - 1, lineObj.length) : 0;
        const anchor = lineObj.from + offset;
        const head =
          matchLen && matchLen > 0
            ? Math.min(anchor + matchLen, view.state.doc.length)
            : anchor;
        view.dispatch({
          selection: { anchor, head },
          effects: EditorView.scrollIntoView(anchor, {
            y: col ? 'center' : 'start',
            yMargin: 28,
          }),
        });
        view.focus();
      },
      insertText: (snippet: string) => {
        const view = viewRef.current;
        if (!view) return;
        const sel = view.state.selection.main;
        view.dispatch({
          changes: { from: sel.from, to: sel.to, insert: snippet },
          selection: { anchor: sel.from + snippet.length },
        });
        view.focus();
      },
      useSelectionForFind: () => {
        const view = viewRef.current;
        if (!view) return null;
        const sel = view.state.selection.main;
        let text = '';
        if (!sel.empty) {
          text = view.state.sliceDoc(sel.from, sel.to);
        } else {
          const word = view.state.wordAt(sel.head);
          if (word) {
            text = view.state.sliceDoc(word.from, word.to);
          }
        }
        if (!text) return null;
        const store = useWispStore.getState();
        store.setFindState({ findQuery: text, findRegexp: false, findInSelection: false });
        store.pushFindHistory(text);
        view.dispatch({
          effects: setSearchQuery.of(
            new SearchQuery({
              search: text,
              replace: store.replaceQuery,
              caseSensitive: store.findCaseSensitive,
              wholeWord: store.findWholeWord,
              regexp: false,
              literal: true,
            })
          ),
        });
        return text;
      },
      findNextWithStoredQuery: () => {
        const view = viewRef.current;
        if (!view) return false;
        const existing = getSearchQuery(view.state);
        if (!existing.search) {
          const store = useWispStore.getState();
          if (!store.findQuery) return false;
          const q = new SearchQuery({
            search: store.findQuery,
            replace: store.replaceQuery,
            caseSensitive: store.findCaseSensitive,
            wholeWord: store.findWholeWord,
            regexp: store.findRegexp,
            literal: !store.findRegexp,
          });
          if (!q.valid) return false;
          view.dispatch({ effects: setSearchQuery.of(q) });
        }
        return findNext(view);
      },
      findPrevWithStoredQuery: () => {
        const view = viewRef.current;
        if (!view) return false;
        const existing = getSearchQuery(view.state);
        if (!existing.search) {
          const store = useWispStore.getState();
          if (!store.findQuery) return false;
          const q = new SearchQuery({
            search: store.findQuery,
            replace: store.replaceQuery,
            caseSensitive: store.findCaseSensitive,
            wholeWord: store.findWholeWord,
            regexp: store.findRegexp,
            literal: !store.findRegexp,
          });
          if (!q.valid) return false;
          view.dispatch({ effects: setSearchQuery.of(q) });
        }
        return findPrevious(view);
      },
      focus: () => {
        viewRef.current?.focus();
      },
    }));

    // Initialize CodeMirror instance once
    useEffect(() => {
      if (!containerRef.current) return;

      const buildFontTheme = (fontFamily: string, fontSize: number) =>
        EditorView.theme({
          '&': {
            fontFamily,
            fontSize: `${fontSize}px`,
            lineHeight: '1.65',
          },
          '.cm-scroller': {
            fontFamily,
            lineHeight: '1.65',
          },
        });

      const mimeToExt = (mime: string, fallbackName?: string): string => {
        const map: Record<string, string> = {
          'image/png': 'png',
          'image/jpeg': 'jpg',
          'image/jpg': 'jpg',
          'image/gif': 'gif',
          'image/webp': 'webp',
          'image/svg+xml': 'svg',
          'image/bmp': 'bmp',
        };
        if (map[mime]) return map[mime];
        if (fallbackName && fallbackName.includes('.')) {
          return fallbackName.split('.').pop()?.toLowerCase() || 'png';
        }
        return 'png';
      };

      const fileToDataUri = (file: Blob): Promise<string | null> =>
        new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : null);
          reader.onerror = () => resolve(null);
          reader.readAsDataURL(file);
        });

      const insertSavedImage = (view: EditorView, markdownRef: string) => {
        const snippet = `![](${markdownRef})`;
        const sel = view.state.selection.main;
        view.dispatch({
          changes: { from: sel.from, to: sel.to, insert: snippet },
          selection: { anchor: sel.from + snippet.length },
        });
        callbacksRef.current.onImageSaved?.();
      };

      const pasteImageHandler = EditorView.domEventHandlers({
        paste: (event, view) => {
          const currentTab = tabRef.current;
          if (!currentTab.isMarkdown) return false;

          // 1. Check Web Clipboard files/items first (handles screenshots, browser Copy Image, Finder ⌘C on image files)
          let imageFile: File | null = null;
          const files = event.clipboardData?.files;
          if (files && files.length > 0) {
            for (const f of Array.from(files)) {
              if (f.type.startsWith('image/')) {
                imageFile = f;
                break;
              }
            }
          }
          if (!imageFile && event.clipboardData?.items) {
            for (const item of Array.from(event.clipboardData.items)) {
              if (item.type.startsWith('image/')) {
                const blob = item.getAsFile();
                if (blob) {
                  imageFile = blob;
                  break;
                }
              }
            }
          }

          if (imageFile) {
            event.preventDefault();
            const capturedFile = imageFile;
            void (async () => {
              const [buffer, dataUri] = await Promise.all([
                capturedFile.arrayBuffer(),
                fileToDataUri(capturedFile),
              ]);
              const ext = mimeToExt(capturedFile.type, capturedFile.name);
              const saved = await saveImageBytes(
                currentTab.path,
                ext,
                Array.from(new Uint8Array(buffer))
              );
              if (saved) {
                if (dataUri) {
                  setCachedLocalImageUri(saved.absolutePath, dataUri);
                }
                insertSavedImage(view, saved.markdownRef);
              } else if (dataUri) {
                // Non-Tauri browser preview fallback
                insertSavedImage(view, dataUri);
              }
            })();
            return true;
          }

          // 2. Fallback: native macOS NSPasteboard image when WKWebView exposes empty text payload
          const plainText = event.clipboardData?.getData('text/plain') ?? '';
          if (plainText.length === 0) {
            void (async () => {
              const saved = await saveClipboardImage(currentTab.path);
              if (saved) {
                const dataUri = await readFileDataUri(saved.absolutePath);
                if (dataUri) {
                  setCachedLocalImageUri(saved.absolutePath, dataUri);
                }
                insertSavedImage(view, saved.markdownRef);
              }
            })();
          }
          return false;
        },
      });

      const startState = EditorState.create({
        doc: tab.content,
        extensions: [
          EditorState.allowMultipleSelections.of(true),
          EditorView.clickAddsSelectionRange.of((e) => e.metaKey || e.altKey),
          history(),
          drawSelection(),
          dropCursor(),
          indentOnInput(),
          bracketMatching(),
          closeBrackets(),
          highlightSelectionMatches(),
          search({ top: true, createPanel: () => ({ dom: document.createElement('div') }) }),
          syntaxHighlighting(paperHighlightStyle),
          langComp.of(getLanguageExtension(tab.language)),
          fontComp.of(buildFontTheme(settings.fontFamily, settings.fontSize)),
          wrapComp.of(settings.wordWrap ? EditorView.lineWrapping : []),
          lineNumComp.of(
            settings.showLineNumbers ? [lineNumbers(), highlightActiveLineGutter()] : []
          ),
          tabSizeComp.of([
            EditorState.tabSize.of(settings.tabSize),
            indentUnit.of(' '.repeat(settings.tabSize)),
          ]),
          pasteImageHandler,
          keymap.of([
            {
              key: 'Mod-f',
              run: () => {
                callbacksRef.current.onOpenFind(false);
                return true;
              },
            },
            {
              key: 'Mod-Alt-f',
              run: () => {
                callbacksRef.current.onOpenFind(true);
                return true;
              },
            },
            {
              key: 'Mod-g',
              run: (view) => {
                if (!getSearchQuery(view.state).search) {
                  const store = useWispStore.getState();
                  if (!store.findQuery) return false;
                  const q = new SearchQuery({
                    search: store.findQuery,
                    replace: store.replaceQuery,
                    caseSensitive: store.findCaseSensitive,
                    wholeWord: store.findWholeWord,
                    regexp: store.findRegexp,
                    literal: !store.findRegexp,
                  });
                  if (!q.valid) return false;
                  view.dispatch({ effects: setSearchQuery.of(q) });
                }
                return findNext(view);
              },
              preventDefault: true,
            },
            {
              key: 'Mod-Shift-g',
              run: (view) => {
                if (!getSearchQuery(view.state).search) {
                  const store = useWispStore.getState();
                  if (!store.findQuery) return false;
                  const q = new SearchQuery({
                    search: store.findQuery,
                    replace: store.replaceQuery,
                    caseSensitive: store.findCaseSensitive,
                    wholeWord: store.findWholeWord,
                    regexp: store.findRegexp,
                    literal: !store.findRegexp,
                  });
                  if (!q.valid) return false;
                  view.dispatch({ effects: setSearchQuery.of(q) });
                }
                return findPrevious(view);
              },
              preventDefault: true,
            },
            {
              key: 'Mod-d',
              run: selectNextOccurrence,
              preventDefault: true,
            },
            indentWithTab,
            ...closeBracketsKeymap,
            ...defaultKeymap,
            ...historyKeymap,
          ]),
          EditorView.updateListener.of((update) => {
            const head = update.state.selection.main.head;
            const lineInfo = update.state.doc.lineAt(head);
            const line = lineInfo.number;
            const col = head - lineInfo.from + 1;

            if (update.docChanged) {
              callbacksRef.current.onContentChange(update.state.doc.toString(), line, col);
              callbacksRef.current.onEditorActivity?.();
            } else if (update.selectionSet) {
              callbacksRef.current.onCursorChange(line, col);
              callbacksRef.current.onEditorActivity?.();
            }
          }),
        ],
      });

      const view = new EditorView({
        state: startState,
        parent: containerRef.current,
      });

      viewRef.current = view;
      callbacksRef.current.onViewReady?.(view);

      // Attach scroll listener for bidirectional scroll sync
      let rafId = 0;
      const handleScroll = () => {
        if (ignoreNextScrollRef.current) return;
        if (rafId) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(() => {
          const cb = callbacksRef.current.onScrollLine;
          if (!cb || !viewRef.current) return;
          const scroller = viewRef.current.scrollDOM;
          const topBlock = viewRef.current.lineBlockAtHeight(scroller.scrollTop + 16);
          const lineNum = viewRef.current.state.doc.lineAt(topBlock.from).number;
          cb(lineNum);
        });
      };

      view.scrollDOM.addEventListener('scroll', handleScroll, { passive: true });

      return () => {
        if (rafId) cancelAnimationFrame(rafId);
        view.scrollDOM.removeEventListener('scroll', handleScroll);
        view.destroy();
        viewRef.current = null;
        callbacksRef.current.onViewReady?.(null);
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Sync document when switching tabs, reloading from disk, or toggling preview checkboxes
    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      const currentDoc = view.state.doc.toString();
      if (currentDoc !== tab.content) {
        const currentPos = Math.min(view.state.selection.main.head, tab.content.length);
        view.dispatch({
          changes: { from: 0, to: currentDoc.length, insert: tab.content },
          selection: { anchor: currentPos },
        });
      }
    }, [tab.id, tab.revision, tab.content]);

    // Update language extension on tab switch / save-as rename
    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      view.dispatch({
        effects: langComp.reconfigure(getLanguageExtension(tab.language)),
      });
    }, [tab.language, langComp]);

    // Update reactive settings compartments
    useEffect(() => {
      const view = viewRef.current;
      if (!view) return;
      view.dispatch({
        effects: [
          fontComp.reconfigure(
            EditorView.theme({
              '&': {
                fontFamily: settings.fontFamily,
                fontSize: `${settings.fontSize}px`,
                lineHeight: '1.65',
              },
              '.cm-scroller': {
                fontFamily: settings.fontFamily,
                lineHeight: '1.65',
              },
            })
          ),
          wrapComp.reconfigure(settings.wordWrap ? EditorView.lineWrapping : []),
          lineNumComp.reconfigure(
            settings.showLineNumbers ? [lineNumbers(), highlightActiveLineGutter()] : []
          ),
          tabSizeComp.reconfigure([
            EditorState.tabSize.of(settings.tabSize),
            indentUnit.of(' '.repeat(settings.tabSize)),
          ]),
        ],
      });
    }, [
      settings.fontFamily,
      settings.fontSize,
      settings.wordWrap,
      settings.showLineNumbers,
      settings.tabSize,
      fontComp,
      wrapComp,
      lineNumComp,
      tabSizeComp,
    ]);

    return (
      <div
        ref={containerRef}
        className="w-full h-full overflow-hidden"
        style={{ backgroundColor: 'var(--bg-canvas)' }}
      />
    );
  }
);

CodeEditor.displayName = 'CodeEditor';
