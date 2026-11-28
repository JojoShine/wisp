import { toBlob } from 'html-to-image';
import type { ExportFormat, TabDocument } from '../types';
import { resolveLocalImagePath } from './fileTypes';
import { renderMarkdownToHtml } from './markdownRenderer';
import {
  readFileDataUri,
  saveExportDialog,
  writeBinaryFile,
  writeTextFile,
} from './tauriBridge';

function baseFileName(title: string): string {
  return title.replace(/\.[^.]+$/, '') || 'document';
}

/**
 * Replaces local/asset image URLs in rendered HTML with inline base64 data URIs
 * so exported HTML and PNG canvases work 100% offline with zero CORS/taint issues.
 */
async function inlineLocalImages(html: string, docPath: string | null): Promise<string> {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const imgs = Array.from(doc.querySelectorAll('img'));

  for (const img of imgs) {
    const rawSrc = img.getAttribute('src');
    if (!rawSrc || rawSrc.startsWith('data:')) continue;

    let absPath: string | null = null;
    if (rawSrc.startsWith('asset://localhost/')) {
      absPath = decodeURIComponent(rawSrc.replace('asset://localhost', ''));
    } else if (rawSrc.startsWith('http://asset.localhost/') || rawSrc.startsWith('https://asset.localhost/')) {
      const idx = rawSrc.indexOf('asset.localhost');
      absPath = decodeURIComponent(rawSrc.slice(idx + 'asset.localhost'.length));
    } else {
      absPath = resolveLocalImagePath(docPath, rawSrc);
    }

    if (absPath) {
      const dataUri = await readFileDataUri(absPath);
      if (dataUri) {
        img.setAttribute('src', dataUri);
      }
    }
  }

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
  hr { border: none; border-top: 1px solid var(--border-hairline); margin: 1.8em 0; }
  .wisp-math-block { margin: 1.2em 0; text-align: center; overflow-x: auto; }
  .hljs-keyword, .hljs-built_in, .hljs-name { color: var(--syn-keyword); }
  .hljs-string, .hljs-attr, .hljs-addition { color: var(--syn-string); }
  .hljs-number, .hljs-literal, .hljs-variable { color: var(--syn-number); }
  .hljs-title, .hljs-section, .hljs-type { color: var(--syn-type); }
  .hljs-comment, .hljs-quote, .hljs-meta { color: var(--syn-comment); font-style: italic; }
  .hljs-punctuation, .hljs-operator { color: var(--syn-meta); }
`;

export async function exportMarkdown(
  format: ExportFormat,
  tab: TabDocument,
  enableKatex: boolean,
  fontSize: number
): Promise<boolean> {
  const rawHtml = renderMarkdownToHtml(tab.content, tab.path, enableKatex);
  const title = baseFileName(tab.title);

  if (format === 'pdf') {
    const surface = document.createElement('div');
    surface.className = 'wisp-print-surface';
    const article = document.createElement('article');
    article.className = 'wisp-prose';
    article.style.fontSize = `${Math.round(fontSize + 1)}px`;
    article.innerHTML = rawHtml;
    surface.appendChild(article);
    document.body.appendChild(surface);
    document.body.classList.add('wisp-printing-pdf');

    const cleanup = () => {
      document.body.classList.remove('wisp-printing-pdf');
      surface.remove();
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);

    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    window.print();
    // Safety cleanup for webviews that don't always fire afterprint
    setTimeout(cleanup, 1500);
    return true;
  }

  if (format === 'html') {
    const savePath = await saveExportDialog(`${title}.html`, 'html');
    if (!savePath) return false;

    const inlinedHtml = await inlineLocalImages(rawHtml, tab.path);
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

  // Long PNG export (2x Retina)
  const savePath = await saveExportDialog(`${title}.png`, 'png');
  if (!savePath) return false;

  const inlinedHtml = await inlineLocalImages(rawHtml, tab.path);

  const stage = document.createElement('div');
  stage.style.position = 'fixed';
  stage.style.left = '-99999px';
  stage.style.top = '0';
  stage.style.width = '820px';
  stage.style.padding = '52px 60px 64px';
  stage.style.backgroundColor = getComputedStyle(document.documentElement)
    .getPropertyValue('--bg-canvas')
    .trim() || '#FAF9F5';
  stage.style.color = getComputedStyle(document.documentElement)
    .getPropertyValue('--text-primary')
    .trim() || '#2B2A28';

  const article = document.createElement('article');
  article.className = 'wisp-prose';
  article.style.fontSize = `${Math.round(fontSize + 1)}px`;
  article.innerHTML = inlinedHtml;

  // Hide copy buttons in PNG capture
  article.querySelectorAll('.wisp-code-copy').forEach((el) => el.remove());

  stage.appendChild(article);
  document.body.appendChild(stage);

  try {
    // Wait for images & fonts to settle
    const imgs = Array.from(stage.querySelectorAll('img'));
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

    const blob = await toBlob(stage, {
      pixelRatio: 2,
      cacheBust: true,
      backgroundColor: stage.style.backgroundColor,
    });
    if (!blob) {
      throw new Error('Failed to render PNG blob');
    }

    const arrayBuffer = await blob.arrayBuffer();
    await writeBinaryFile(savePath, Array.from(new Uint8Array(arrayBuffer)));
    return true;
  } finally {
    stage.remove();
  }
}
