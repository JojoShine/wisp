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
  findNext,
  findPrevious,
  highlightSelectionMatches,
  search,
  selectNextOccurrence,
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
import { saveClipboardImage } from '../utils/tauriBridge';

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
  jumpToLine: (line: number) => void;
  focus: () => void;
}

interface CodeEditorProps {
  tab: TabDocument;
  settings: AppSettings;
  onContentChange: (content: string, line: number, col: number) => void;
  onCursorChange: (line: number, col: number) => void;
  onScrollLine?: (line: number) => void;
  onOpenFind: (showReplace: boolean) => void;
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
      onViewReady,
    });
    callbacksRef.current = {
      onContentChange,
      onCursorChange,
      onScrollLine,
      onOpenFind,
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
      jumpToLine: (line: number) => {
        const view = viewRef.current;
        if (!view) return;
        const clamped = Math.max(1, Math.min(line, view.state.doc.lines));
        const lineObj = view.state.doc.line(clamped);
        view.dispatch({
          selection: { anchor: lineObj.from },
          effects: EditorView.scrollIntoView(lineObj.from, { y: 'start', yMargin: 28 }),
        });
        view.focus();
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

      const pasteImageHandler = EditorView.domEventHandlers({
        paste: (event, view) => {
          const currentTab = tabRef.current;
          if (!currentTab.isMarkdown) return false;

          const items = event.clipboardData?.items;
          const hasImageItem = items
            ? Array.from(items).some((item) => item.type.startsWith('image/'))
            : false;
          const plainText = event.clipboardData?.getData('text/plain') ?? '';

          // Only intercept when pasting an image (or empty text payload from macOS screenshot)
          if (!hasImageItem && plainText.length > 0) {
            return false;
          }

          if (hasImageItem || plainText.length === 0) {
            void (async () => {
              const savedRef = await saveClipboardImage(currentTab.path);
              if (savedRef) {
                const snippet = `![](${savedRef})`;
                const sel = view.state.selection.main;
                view.dispatch({
                  changes: { from: sel.from, to: sel.to, insert: snippet },
                  selection: { anchor: sel.from + snippet.length },
                });
              }
            })();
            if (hasImageItem) {
              event.preventDefault();
              return true;
            }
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
              run: findNext,
              preventDefault: true,
            },
            {
              key: 'Mod-Shift-g',
              run: findPrevious,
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
            } else if (update.selectionSet) {
              callbacksRef.current.onCursorChange(line, col);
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
