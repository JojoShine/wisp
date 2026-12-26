import { domToBlob } from 'modern-screenshot';
import type { ExportFormat, TabDocument } from '../types';
import { resolveLocalImagePath } from './fileTypes';
import { renderMarkdownDiagrams, renderMarkdownToHtml } from './markdownRenderer';
import {
  printCurrentWindow,
  readFileDataUri,
  saveExportDialog,
  writeBinaryFile,
  writeTextFile,
} from './tauriBridge';

function baseFileName(title: string): string {
  return title.replace(/\.[^.]+$/, '') || 'document';
}

/**
 * Resolves Mermaid diagrams and replaces local/asset image URLs with inline data URIs
 * so exported HTML, PDF, and PNG canvases work 100% offline with zero CORS/taint issues.
 */
async function prepareExportHtml(html: string, docPath: string | null, dark = false): Promise<string> {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const imgs = Array.from(doc.querySelectorAll('img'));

  for (const img of imgs) {
    const rawSrc = img.getAttribute('src');
    if (!rawSrc || rawSrc.startsWith('data:')) continue;

    let absPath: string | null = img.getAttribute('data-local-path');
    if (!absPath) {
      if (rawSrc.startsWith('asset://localhost/')) {
        absPath = decodeURIComponent(rawSrc.replace('asset://localhost', ''));
      } else if (
        rawSrc.startsWith('http://asset.localhost/') ||
        rawSrc.startsWith('https://asset.localhost/')
      ) {
        const idx = rawSrc.indexOf('asset.localhost');
        absPath = decodeURIComponent(rawSrc.slice(idx + 'asset.localhost'.length));
      } else {
        absPath = resolveLocalImagePath(docPath, rawSrc);
      }
    }

    if (absPath && /^\/[A-Za-z]:/.test(absPath)) {
      absPath = absPath.slice(1);
    }

    if (absPath) {
      const dataUri = await readFileDataUri(absPath);
      if (dataUri) {
        img.setAttribute('src', dataUri);
      }
    }
  }

  await renderMarkdownDiagrams(doc.body, dark);
  return doc.body.innerHTML;
}

const STANDALONE_HTML_STYLES = `
  :root {
    --bg-canvas: #FAF9F5;
    --bg-code: #F2EFE8;
    --border-hairline: #E6E2D9;
    --border-subtle: #DAD5C9;
    --text-primary: #2B2A28;
    --text-secondary: #5E5B54;
    --text-muted: #8A857C;
    --accent: #4B6E8C;
    --syn-keyword: #3D5E7A;
    --syn-string: #4F7659;
    --syn-number: #9E6338;
    --syn-type: #7A5478;
    --syn-comment: #959086;
    --syn-meta: #9C968A;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 48px 24px 80px;
    background: var(--bg-canvas);
    color: var(--text-primary);
    font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Hiragino Sans GB", sans-serif;
    line-height: 1.72;
    -webkit-font-smoothing: antialiased;
  }
  article { max-width: 760px; margin: 0 auto; }
  h1, h2, h3, h4 { font-weight: 600; letter-spacing: -0.015em; margin-top: 1.55em; margin-bottom: 0.6em; }
  h1 { font-size: 1.75em; font-weight: 700; margin-top: 0; }
  h2 { font-size: 1.38em; padding-bottom: 0.32em; border-bottom: 1px solid var(--border-hairline); }
  h3 { font-size: 1.15em; }
  p { margin: 0 0 1.05em; }
  a { color: var(--accent); text-underline-offset: 3px; }
  blockquote { margin: 1.15em 0; padding: 0.25em 0 0.25em 1.05em; border-left: 3px solid var(--accent); color: var(--text-secondary); }
  ul, ol { margin: 0.6em 0 1.05em; padding-left: 1.55em; }
  ul.contains-task-list { list-style: none; padding-left: 0; }
  li.task-list-item { position: relative; padding-left: 1.65em; margin: 0.28em 0; }
  input.task-list-item-checkbox {
    appearance: none; -webkit-appearance: none; position: absolute; left: 0; top: 0.34em;
    width: 15px; height: 15px; margin: 0; border: 1.5px solid var(--border-subtle);
    border-radius: 4px; background: var(--bg-canvas);
  }
  input.task-list-item-checkbox:checked { background: #2B2A28; border-color: #2B2A28; }
  input.task-list-item-checkbox:checked::after {
    content: ""; position: absolute; left: 4px; top: 1px; width: 4.5px; height: 8.5px;
    border: solid #FAF9F5; border-width: 0 1.8px 1.8px 0; transform: rotate(42deg);
  }
  code { font-family: "SF Mono", Menlo, ui-monospace, monospace; font-size: 0.87em; background: var(--bg-code); padding: 0.14em 0.42em; border-radius: 4px; }
  pre { margin: 1.15em 0; padding: 14px 16px; background: var(--bg-code); border-radius: 8px; overflow-x: auto; line-height: 1.6; }
  pre code { background: transparent; padding: 0; font-size: 0.86em; }
  .wisp-code-copy { display: none; }
  table { width: 100%; border-collapse: collapse; margin: 1.25em 0; font-size: 0.94em; }
  thead th { text-align: left; font-weight: 600; padding: 8px 12px; border-bottom: 1.5px solid var(--border-subtle); }
  tbody td { padding: 8px 12px; border-bottom: 1px solid var(--border-hairline); }
  img { max-width: 100%; height: auto; border-radius: 6px; margin: 0.9em 0; display: block; }
  img.wisp-mermaid-diagram { margin-inline: auto; border-radius: 0; }
  hr { border: none; border-top: 1px solid var(--border-hairline); margin: 1.8em 0; }
  .wisp-math-block { margin: 1.2em 0; text-align: center; overflow-x: auto; }
  .hljs-keyword, .hljs-built_in, .hljs-name { color: var(--syn-keyword); }
  .hljs-string, .hljs-attr, .hljs-addition { color: var(--syn-string); }
  .hljs-number, .hljs-literal, .hljs-variable { color: var(--syn-number); }
  .hljs-title, .hljs-section, .hljs-type { color: var(--syn-type); }
  .hljs-comment, .hljs-quote, .hljs-meta { color: var(--syn-comment); font-style: italic; }
  .hljs-punctuation, .hljs-operator { color: var(--syn-meta); }
`;

async function waitForImages(container: HTMLElement, timeoutMs = 4000): Promise<void> {
  const images = Array.from(container.querySelectorAll<HTMLImageElement>('img'));
  if (images.length === 0) return;

  await Promise.all(
    images.map(
      (image) =>
        new Promise<void>((resolve) => {
          let settled = false;
          const finish = () => {
            if (settled) return;
            settled = true;
            window.clearTimeout(timer);
            resolve();
          };
          const timer = window.setTimeout(finish, timeoutMs);

          const decodeAndFinish = () => {
            if (typeof image.decode === 'function') {
              image.decode().catch(() => undefined).finally(finish);
            } else {
              finish();
            }
          };

          if (image.complete) {
            decodeAndFinish();
          } else {
            image.addEventListener('load', decodeAndFinish, { once: true });
            image.addEventListener('error', finish, { once: true });
          }
        })
    )
  );
}

export async function exportMarkdown(
  format: ExportFormat,
  tab: TabDocument,
  enableKatex: boolean,
  fontSize: number
): Promise<boolean> {
  const rawHtml = renderMarkdownToHtml(tab.content, tab.path, enableKatex);
  const title = baseFileName(tab.title);

  if (format === 'pdf') {
    const inlinedHtml = await prepareExportHtml(rawHtml, tab.path);

    // Reuse a persistent print-only surface (display:none on screen, display:block in @media print)
    // so macOS native print sheet always has rendered content without timer race conditions.
    let surface = document.getElementById('wisp-print-surface') as HTMLDivElement | null;
    if (!surface) {
      surface = document.createElement('div');
      surface.id = 'wisp-print-surface';
      surface.className = 'wisp-print-surface';
      document.body.appendChild(surface);
    }
    surface.innerHTML = '';

    const article = document.createElement('article');
    article.className = 'wisp-prose';
    article.style.fontSize = `${Math.round(fontSize + 1)}px`;
    article.innerHTML = inlinedHtml;
    article.querySelectorAll('.wisp-code-copy').forEach((el) => el.remove());
    surface.appendChild(article);

    await waitForImages(article);
    await document.fonts.ready;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

    // Use native Tauri WebviewWindow::print() on macOS WKWebView (window.print() is a no-op in WKWebView)
    await printCurrentWindow();
    return true;
  }

  if (format === 'html') {
    const savePath = await saveExportDialog(`${title}.html`, 'html');
    if (!savePath) return false;

    const inlinedHtml = await prepareExportHtml(rawHtml, tab.path);
    const katexLink = enableKatex
      ? `<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/katex@0.16.21/dist/katex.min.css" />`
      : '';

    const fullDoc = `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${title}</title>
  ${katexLink}
  <style>${STANDALONE_HTML_STYLES}</style>
</head>
<body>
  <article style="font-size:${Math.round(fontSize + 1)}px">
    ${inlinedHtml}
  </article>
</body>
</html>`;

    await writeTextFile(savePath, fullDoc);
    return true;
  }

  // Long PNG export (2x Retina) — WebKit/WKWebView safe!
  const savePath = await saveExportDialog(`${title}.png`, 'png');
  if (!savePath) return false;

  const dark = document.documentElement.dataset.theme === 'dark';
  const inlinedHtml = await prepareExportHtml(rawHtml, tab.path, dark);
  const rootStyle = getComputedStyle(document.documentElement);
  const bgColor = rootStyle.getPropertyValue('--bg-canvas').trim() || '#FAF9F5';
  const textColor = rootStyle.getPropertyValue('--text-primary').trim() || '#2B2A28';

  // Mount inside an in-viewport background host behind #root (z-index: 0 < #root z-index: 1)
  // so WebKit paints it eagerly while keeping it hidden from the user, and NEVER capture the fixed host itself!
  const host = document.createElement('div');
  host.style.position = 'fixed';
  host.style.left = '0';
  host.style.top = '0';
  host.style.width = '820px';
  host.style.zIndex = '0';
  host.style.pointerEvents = 'none';
  host.style.overflow = 'visible';

  const card = document.createElement('div');
  card.style.position = 'relative';
  card.style.width = '820px';
  card.style.padding = '52px 60px 64px';
  card.style.boxSizing = 'border-box';
  card.style.backgroundColor = bgColor;
  card.style.color = textColor;

  const article = document.createElement('article');
  article.className = 'wisp-prose';
  article.style.fontSize = `${Math.round(fontSize + 1)}px`;
  article.innerHTML = inlinedHtml;
  article.querySelectorAll('.wisp-code-copy').forEach((el) => el.remove());

  // Normalize checkboxes into static styled spans for crisp SVG foreignObject capture in WebKit
  article.querySelectorAll<HTMLInputElement>('input.task-list-item-checkbox').forEach((cb) => {
    const box = document.createElement('span');
    const checked = cb.checked || cb.hasAttribute('checked');
    const onBg = rootStyle.getPropertyValue('--switch-on-bg').trim() || '#2B2A28';
    const onThumb = rootStyle.getPropertyValue('--switch-on-thumb').trim() || '#FAF9F5';
    const borderSubtle = rootStyle.getPropertyValue('--border-subtle').trim() || '#DAD5C9';
    box.style.cssText =
      `position:absolute;left:0;top:0.34em;width:15px;height:15px;border-radius:4px;` +
      `display:inline-flex;align-items:center;justify-content:center;font-size:10px;font-weight:700;` +
      `line-height:1;box-sizing:border-box;` +
      (checked
        ? `background:${onBg};color:${onThumb};border:1.5px solid ${onBg};`
        : `background:${bgColor};color:transparent;border:1.5px solid ${borderSubtle};`);
    box.textContent = checked ? '✓' : '';
    cb.replaceWith(box);
  });

  card.appendChild(article);
  host.appendChild(card);
  document.body.appendChild(host);

  try {
    const imgs = Array.from(card.querySelectorAll('img'));
    await Promise.all(
      imgs.map(
        (img) =>
          img.complete ||
          new Promise<void>((res) => {
            img.onload = () => res();
            img.onerror = () => res();
          })
      )
    );
    await document.fonts.ready;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));

    const measuredHeight = Math.ceil(card.getBoundingClientRect().height);
    card.style.height = `${measuredHeight}px`;

    // Warm-up + actual capture handles Safari/WebKit async foreignObject font painting reliably
    await domToBlob(card, {
      scale: 2,
      width: 820,
      height: measuredHeight,
      backgroundColor: bgColor,
    });
    await new Promise((resolve) => setTimeout(resolve, 120));

    const blob = await domToBlob(card, {
      scale: 2,
      width: 820,
      height: measuredHeight,
      backgroundColor: bgColor,
    });
    if (!blob) {
      throw new Error('Failed to render PNG blob');
    }

    const arrayBuffer = await blob.arrayBuffer();
    await writeBinaryFile(savePath, Array.from(new Uint8Array(arrayBuffer)));
    return true;
  } finally {
    host.remove();
  }
}
