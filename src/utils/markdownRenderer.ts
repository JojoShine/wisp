import MarkdownIt from 'markdown-it';
import taskLists from 'markdown-it-task-lists';
import katex from 'katex';
import hljs from 'highlight.js/lib/core';
import javascript from 'highlight.js/lib/languages/javascript';
import typescript from 'highlight.js/lib/languages/typescript';
import rust from 'highlight.js/lib/languages/rust';
import python from 'highlight.js/lib/languages/python';
import bash from 'highlight.js/lib/languages/bash';
import json from 'highlight.js/lib/languages/json';
import yaml from 'highlight.js/lib/languages/yaml';
import xml from 'highlight.js/lib/languages/xml';
import css from 'highlight.js/lib/languages/css';
import sql from 'highlight.js/lib/languages/sql';
import go from 'highlight.js/lib/languages/go';
import swift from 'highlight.js/lib/languages/swift';
import diff from 'highlight.js/lib/languages/diff';
import markdownLang from 'highlight.js/lib/languages/markdown';
import { resolveLocalImagePath } from './fileTypes';
import { toAssetUrl } from './tauriBridge';

// Register lightweight curated languages to keep bundle lean (<15MB DMG target)
hljs.registerLanguage('javascript', javascript);
hljs.registerLanguage('js', javascript);
hljs.registerLanguage('typescript', typescript);
hljs.registerLanguage('ts', typescript);
hljs.registerLanguage('rust', rust);
hljs.registerLanguage('rs', rust);
hljs.registerLanguage('python', python);
hljs.registerLanguage('py', python);
hljs.registerLanguage('bash', bash);
hljs.registerLanguage('sh', bash);
hljs.registerLanguage('shell', bash);
hljs.registerLanguage('zsh', bash);
hljs.registerLanguage('json', json);
hljs.registerLanguage('yaml', yaml);
hljs.registerLanguage('yml', yaml);
hljs.registerLanguage('html', xml);
hljs.registerLanguage('xml', xml);
hljs.registerLanguage('css', css);
hljs.registerLanguage('sql', sql);
hljs.registerLanguage('go', go);
hljs.registerLanguage('swift', swift);
hljs.registerLanguage('diff', diff);
hljs.registerLanguage('markdown', markdownLang);
hljs.registerLanguage('md', markdownLang);

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Lightweight, zero-dependency markdown-it KaTeX plugin supporting $...$ and $$...$$
 */
function katexPlugin(md: MarkdownIt): void {
  // Inline math: $...$
  md.inline.ruler.after('escape', 'math_inline', (state, silent) => {
    const start = state.pos;
    if (state.src[start] !== '$') return false;
    if (state.src[start + 1] === '$') return false; // Leave $$ for block/double-dollar

    // Disallow whitespace immediately after opening $
    const nextChar = state.src[start + 1];
    if (!nextChar || nextChar === ' ' || nextChar === '\t') return false;

    let pos = start + 1;
    let found = false;
    while (pos < state.posMax) {
      if (state.src[pos] === '\\') {
        pos += 2;
        continue;
      }
      if (state.src[pos] === '$') {
        const prevChar = state.src[pos - 1];
        if (prevChar !== ' ' && prevChar !== '\t') {
          found = true;
          break;
        }
      }
      pos++;
    }

    if (!found) return false;
    const expr = state.src.slice(start + 1, pos).trim();
    if (!expr) return false;

    if (!silent) {
      const token = state.push('math_inline', 'math', 0);
      token.markup = '$';
      token.content = expr;
    }
    state.pos = pos + 1;
    return true;
  });

  // Block math: $$ ... $$
  md.block.ruler.after('blockquote', 'math_block', (state, startLine, endLine, silent) => {
    let pos = state.bMarks[startLine] + state.tShift[startLine];
    let max = state.eMarks[startLine];

    if (pos + 2 > max) return false;
    if (state.src.slice(pos, pos + 2) !== '$$') return false;

    pos += 2;
    let firstLine = state.src.slice(pos, max);

    // Single-line $$ expr $$
    if (firstLine.trim().endsWith('$$') && firstLine.trim().length >= 2) {
      const trimmed = firstLine.trim();
      const content = trimmed.slice(0, -2).trim();
      if (silent) return true;
      const token = state.push('math_block', 'math', 0);
      token.block = true;
      token.content = content;
      token.map = [startLine, startLine + 1];
      token.markup = '$$';
      state.line = startLine + 1;
      return true;
    }

    let nextLine = startLine;
    let found = false;
    let lastLine = '';

    while (nextLine + 1 < endLine) {
      nextLine++;
      pos = state.bMarks[nextLine] + state.tShift[nextLine];
      max = state.eMarks[nextLine];
      const lineText = state.src.slice(pos, max);
      if (lineText.trim().endsWith('$$')) {
        lastLine = lineText.trim().slice(0, -2);
        found = true;
        break;
      }
    }

    if (!found) return false;
    if (silent) return true;

    const middleLines = state.getLines(startLine + 1, nextLine, state.tShift[startLine], true);
    const content = [firstLine.trim(), middleLines.trim(), lastLine.trim()]
      .filter(Boolean)
      .join('\n');

    const token = state.push('math_block', 'math', 0);
    token.block = true;
    token.content = content;
    token.map = [startLine, nextLine + 1];
    token.markup = '$$';
    state.line = nextLine + 1;
    return true;
  });

  md.renderer.rules.math_inline = (tokens, idx) => {
    const expr = tokens[idx].content;
    try {
      return katex.renderToString(expr, {
        throwOnError: false,
        displayMode: false,
        strict: false,
      });
    } catch {
      return `<code>$${escapeHtml(expr)}$</code>`;
    }
  };

  md.renderer.rules.math_block = (tokens, idx) => {
    const token = tokens[idx];
    const lineAttr = token.map ? ` data-source-line="${token.map[0] + 1}"` : '';
    try {
      const rendered = katex.renderToString(token.content, {
        throwOnError: false,
        displayMode: true,
        strict: false,
      });
      return `<div class="wisp-math-block"${lineAttr}>${rendered}</div>\n`;
    } catch {
      return `<pre${lineAttr}><code>${escapeHtml(token.content)}</code></pre>\n`;
    }
  };
}

function createMarkdownInstance(enableKatex: boolean): MarkdownIt {
  const md = new MarkdownIt({
    html: false,
    linkify: true,
    typographer: true,
    breaks: false,
  });

  md.use(taskLists, { enabled: true, label: false });
  if (enableKatex) {
    md.use(katexPlugin);
  }

  // Inject data-source-line on block tokens for accurate scroll sync & checkbox mapping
  const blockRuleNames = [
    'paragraph_open',
    'heading_open',
    'blockquote_open',
    'bullet_list_open',
    'ordered_list_open',
    'list_item_open',
    'table_open',
    'hr',
  ];

  for (const ruleName of blockRuleNames) {
    const original =
      md.renderer.rules[ruleName] ||
      ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));

    md.renderer.rules[ruleName] = (tokens, idx, options, env, self) => {
      const token = tokens[idx];
      if (token.map && token.map.length > 0) {
        token.attrSet('data-source-line', String(token.map[0] + 1));
      }
      return original(tokens, idx, options, env, self);
    };
  }

  // Custom fenced code block with highlight.js + copy button + source line
  md.renderer.rules.fence = (tokens, idx) => {
    const token = tokens[idx];
    const info = token.info.trim().split(/\s+/)[0].toLowerCase();
    const rawCode = token.content;
    const lineAttr = token.map ? ` data-source-line="${token.map[0] + 1}"` : '';

    let highlighted: string;
    if (info && hljs.getLanguage(info)) {
      try {
        highlighted = hljs.highlight(rawCode, { language: info, ignoreIllegals: true }).value;
      } catch {
        highlighted = escapeHtml(rawCode);
      }
    } else {
      highlighted = escapeHtml(rawCode);
    }

    const encodedRaw = encodeURIComponent(rawCode);
    const mermaidAttr = info === 'mermaid' ? ' data-mermaid' : '';
    return (
      `<div class="wisp-code-block"${lineAttr}${mermaidAttr}>` +
      `<button type="button" class="wisp-code-copy" data-copy-code="${encodedRaw}">复制</button>` +
      `<pre><code class="hljs${info ? ` language-${escapeHtml(info)}` : ''}">${highlighted}</code></pre>` +
      `</div>\n`
    );
  };

  // Resolve relative local images via Tauri asset protocol
  const defaultImageRender =
    md.renderer.rules.image ||
    ((tokens, idx, options, _env, self) => self.renderToken(tokens, idx, options));

  md.renderer.rules.image = (tokens, idx, options, env, self) => {
    const token = tokens[idx];
    const srcIdx = token.attrIndex('src');
    if (srcIdx >= 0 && token.attrs) {
      const rawSrc = token.attrs[srcIdx][1];
      const docPath = (env as { docPath?: string | null })?.docPath ?? null;
      const absPath = resolveLocalImagePath(docPath, rawSrc);
      if (absPath) {
        const cached = localImageDataUriCache.get(absPath);
        token.attrs[srcIdx][1] = cached ?? toAssetUrl(absPath);
        token.attrSet('data-local-path', absPath);
      }
    }
    return defaultImageRender(tokens, idx, options, env, self);
  };

  return md;
}

const mdWithKatex = createMarkdownInstance(true);
const mdWithoutKatex = createMarkdownInstance(false);

// In-memory cache of local image absolute paths -> data URIs (avoids flicker & guarantees WKWebView display)
const localImageDataUriCache = new Map<string, string>();

export function getCachedLocalImageUri(absPath: string): string | undefined {
  return localImageDataUriCache.get(absPath);
}

export function setCachedLocalImageUri(absPath: string, dataUri: string): void {
  if (localImageDataUriCache.size > 120) {
    const firstKey = localImageDataUriCache.keys().next().value;
    if (firstKey) localImageDataUriCache.delete(firstKey);
  }
  localImageDataUriCache.set(absPath, dataUri);
}

export function renderMarkdownToHtml(
  content: string,
  docPath: string | null,
  enableKatex: boolean
): string {
  const engine = enableKatex ? mdWithKatex : mdWithoutKatex;
  return engine.render(content, { docPath });
}

export async function renderMarkdownDiagrams(
  container: HTMLElement,
  dark: boolean,
  signal?: AbortSignal
): Promise<void> {
  const blocks = container.querySelectorAll<HTMLElement>('[data-mermaid]');
  if (blocks.length === 0 || signal?.aborted) return;

  // The original code blocks stay visible if the Mermaid chunk fails to load.
  const renderer = await import('./mermaidDiagrams').catch(() => null);
  await renderer?.renderMermaidDiagrams(blocks, dark, signal);
}
