import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
} from 'react';
import { renderMarkdownToHtml } from '../utils/markdownRenderer';

export interface MarkdownPreviewHandle {
  scrollToLine: (line: number) => void;
}

interface MarkdownPreviewProps {
  content: string;
  docPath: string | null;
  enableKatex: boolean;
  fontSize: number;
  centered?: boolean;
  onScrollLine?: (line: number) => void;
  onToggleCheckbox?: (line: number, checked: boolean) => void;
}

export const MarkdownPreview = forwardRef<MarkdownPreviewHandle, MarkdownPreviewProps>(
  (
    {
      content,
      docPath,
      enableKatex,
      fontSize,
      centered = false,
      onScrollLine,
      onToggleCheckbox,
    },
    ref
  ) => {
    const scrollRef = useRef<HTMLDivElement>(null);
    const ignoreNextScrollRef = useRef(false);
    const onScrollLineRef = useRef(onScrollLine);
    onScrollLineRef.current = onScrollLine;

    const html = useMemo(
      () => renderMarkdownToHtml(content, docPath, enableKatex),
      [content, docPath, enableKatex]
    );

    useImperativeHandle(ref, () => ({
      scrollToLine: (targetLine: number) => {
        const container = scrollRef.current;
        if (!container) return;

        const elements = Array.from(
          container.querySelectorAll<HTMLElement>('[data-source-line]')
        );
        if (elements.length === 0) return;

        let prevEl: HTMLElement | null = null;
        let prevLine = 1;
        let nextEl: HTMLElement | null = null;
        let nextLine = targetLine;

        for (const el of elements) {
          const line = Number(el.dataset.sourceLine);
          if (Number.isNaN(line)) continue;
          if (line <= targetLine) {
            prevEl = el;
            prevLine = line;
          } else {
            nextEl = el;
            nextLine = line;
            break;
          }
        }

        const containerRect = container.getBoundingClientRect();
        const getOffsetTop = (el: HTMLElement) =>
          el.getBoundingClientRect().top - containerRect.top + container.scrollTop;

        let targetScrollTop = 0;
        if (prevEl && nextEl && nextLine > prevLine) {
          const prevTop = getOffsetTop(prevEl);
          const nextTop = getOffsetTop(nextEl);
          const ratio = (targetLine - prevLine) / (nextLine - prevLine);
          targetScrollTop = prevTop + (nextTop - prevTop) * ratio;
        } else if (prevEl) {
          targetScrollTop = getOffsetTop(prevEl);
        } else if (nextEl) {
          targetScrollTop = getOffsetTop(nextEl);
        }

        ignoreNextScrollRef.current = true;
        container.scrollTop = Math.max(0, targetScrollTop - 24);
        requestAnimationFrame(() => {
          ignoreNextScrollRef.current = false;
        });
      },
    }));

    // Bidirectional scroll sync (Preview -> Editor)
    useEffect(() => {
      const container = scrollRef.current;
      if (!container) return;

      let rafId = 0;
      const handleScroll = () => {
        if (ignoreNextScrollRef.current) return;
        if (rafId) cancelAnimationFrame(rafId);
        rafId = requestAnimationFrame(() => {
          const cb = onScrollLineRef.current;
          if (!cb) return;
          const elements = Array.from(
            container.querySelectorAll<HTMLElement>('[data-source-line]')
          );
          if (elements.length === 0) return;

          const containerTop = container.getBoundingClientRect().top + 28;
          let matchedLine = 1;
          for (const el of elements) {
            const rect = el.getBoundingClientRect();
            const line = Number(el.dataset.sourceLine);
            if (!Number.isNaN(line) && rect.top <= containerTop) {
              matchedLine = line;
            } else if (rect.top > containerTop) {
              break;
            }
          }
          cb(matchedLine);
        });
      };

      container.addEventListener('scroll', handleScroll, { passive: true });
      return () => {
        if (rafId) cancelAnimationFrame(rafId);
        container.removeEventListener('scroll', handleScroll);
      };
    }, []);

    const handleContainerClick = (e: React.MouseEvent<HTMLDivElement>) => {
      const target = e.target as HTMLElement;

      // Handle copy button inside fenced code blocks
      if (target.classList.contains('wisp-code-copy')) {
        const encoded = target.getAttribute('data-copy-code');
        if (encoded) {
          const decoded = decodeURIComponent(encoded);
          void navigator.clipboard.writeText(decoded);
          const original = target.textContent;
          target.textContent = '已复制';
          setTimeout(() => {
            target.textContent = original || '复制';
          }, 1200);
        }
        return;
      }

      // Handle interactive GFM task checkboxes
      if (
        target instanceof HTMLInputElement &&
        target.type === 'checkbox' &&
        target.classList.contains('task-list-item-checkbox')
      ) {
        const li = target.closest<HTMLElement>('[data-source-line]');
        if (li && onToggleCheckbox) {
          const line = Number(li.dataset.sourceLine);
          if (!Number.isNaN(line)) {
            onToggleCheckbox(line, target.checked);
          }
        }
        return;
      }

      // Prevent links from navigating away inside webview
      const anchor = target.closest('a');
      if (anchor) {
        e.preventDefault();
      }
    };

    const proseFontSize = Math.round(fontSize + 1);

    return (
      <div
        ref={scrollRef}
        onClick={handleContainerClick}
        className="w-full h-full overflow-y-auto"
        style={{ backgroundColor: 'var(--bg-canvas)' }}
      >
        <article
          className="wisp-prose"
          style={{
            fontSize: `${proseFontSize}px`,
            maxWidth: centered ? 760 : '100%',
            margin: centered ? '0 auto' : 0,
            padding: centered ? '36px 48px 80px' : '24px 36px 64px',
          }}
          dangerouslySetInnerHTML={{ __html: html }}
        />
      </div>
    );
  }
);

MarkdownPreview.displayName = 'MarkdownPreview';
