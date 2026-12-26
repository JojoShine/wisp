import type { CursorStats, FileLanguage, OutlineHeading } from '../types';

const MARKDOWN_EXTS = new Set(['md', 'markdown', 'mdx']);

export interface FileTypeInfo {
  isMarkdown: boolean;
  language: FileLanguage;
  label: string;
}

export interface LanguageOption {
  language: FileLanguage;
  label: string;
  ext: string;
  isMarkdown: boolean;
}

export const SUPPORTED_LANGUAGES: LanguageOption[] = [
  { language: 'plain', label: 'Plain Text', ext: 'txt', isMarkdown: false },
  { language: 'markdown', label: 'Markdown', ext: 'md', isMarkdown: true },
  { language: 'log', label: 'Log', ext: 'log', isMarkdown: false },
  { language: 'yaml', label: 'YAML', ext: 'yml', isMarkdown: false },
  { language: 'json', label: 'JSON', ext: 'json', isMarkdown: false },
  { language: 'toml', label: 'TOML', ext: 'toml', isMarkdown: false },
  { language: 'csv', label: 'CSV', ext: 'csv', isMarkdown: false },
  { language: 'javascript', label: 'JavaScript', ext: 'js', isMarkdown: false },
  { language: 'typescript', label: 'TypeScript', ext: 'ts', isMarkdown: false },
  { language: 'html', label: 'HTML / XML', ext: 'html', isMarkdown: false },
  { language: 'css', label: 'CSS', ext: 'css', isMarkdown: false },
  { language: 'python', label: 'Python', ext: 'py', isMarkdown: false },
  { language: 'rust', label: 'Rust', ext: 'rs', isMarkdown: false },
];

export function getLanguageOption(language: FileLanguage): LanguageOption {
  return (
    SUPPORTED_LANGUAGES.find((item) => item.language === language) ??
    SUPPORTED_LANGUAGES[0]
  );
}

export function isMacOS(): boolean {
  if (typeof navigator === 'undefined') return true;
  return /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);
}

export function getFileName(path: string | null, fallback = 'Untitled.md'): string {
  if (!path) return fallback;
  const parts = path.split(/[/\\]/);
  return parts[parts.length - 1] || fallback;
}

export function getDirName(path: string | null): string | null {
  if (!path) return null;
  const idx = Math.max(path.lastIndexOf('/'), path.lastIndexOf('\\'));
  if (idx <= 0) return null;
  return path.slice(0, idx);
}

export function getExtension(filename: string): string {
  const base = getFileName(filename, '');
  const dot = base.lastIndexOf('.');
  if (dot <= 0 || dot === base.length - 1) return '';
  return base.slice(dot + 1).toLowerCase();
}

export function detectFileType(pathOrName: string | null): FileTypeInfo {
  if (!pathOrName) {
    return { isMarkdown: true, language: 'markdown', label: 'Markdown' };
  }
  const ext = getExtension(pathOrName);
  if (MARKDOWN_EXTS.has(ext)) {
    return { isMarkdown: true, language: 'markdown', label: 'Markdown' };
  }
  switch (ext) {
    case 'json':
    case 'jsonc':
      return { isMarkdown: false, language: 'json', label: 'JSON' };
    case 'yaml':
    case 'yml':
      return { isMarkdown: false, language: 'yaml', label: 'YAML' };
    case 'toml':
      return { isMarkdown: false, language: 'toml', label: 'TOML' };
    case 'js':
    case 'mjs':
    case 'cjs':
    case 'jsx':
      return { isMarkdown: false, language: 'javascript', label: 'JavaScript' };
    case 'ts':
    case 'mts':
    case 'tsx':
      return { isMarkdown: false, language: 'typescript', label: 'TypeScript' };
    case 'html':
    case 'htm':
    case 'xml':
    case 'svg':
      return { isMarkdown: false, language: 'html', label: 'HTML / XML' };
    case 'css':
    case 'scss':
      return { isMarkdown: false, language: 'css', label: 'CSS' };
    case 'py':
      return { isMarkdown: false, language: 'python', label: 'Python' };
    case 'rs':
      return { isMarkdown: false, language: 'rust', label: 'Rust' };
    case 'log':
      return { isMarkdown: false, language: 'log', label: 'Log' };
    case 'csv':
      return { isMarkdown: false, language: 'csv', label: 'CSV' };
    default:
      return { isMarkdown: false, language: 'plain', label: 'Plain Text' };
  }
}

/**
 * Accurately counts words for both CJK characters and Latin/alphanumeric words.
 */
export function computeTextStats(content: string, line = 1, col = 1): CursorStats {
  const chars = content.length;
  if (chars === 0) {
    return { line, col, words: 0, chars: 0 };
  }
  const cjkMatches = content.match(/[\u4E00-\u9FFF\u3400-\u4DBF\u3040-\u30FF\uAC00-\uD7AF]/g);
  const cjkCount = cjkMatches ? cjkMatches.length : 0;
  const nonCjk = content.replace(/[\u4E00-\u9FFF\u3400-\u4DBF\u3040-\u30FF\uAC00-\uD7AF]/g, ' ');
  const latinMatches = nonCjk.match(/[A-Za-z0-9_'-]+/g);
  const latinCount = latinMatches ? latinMatches.length : 0;

  return {
    line,
    col,
    words: cjkCount + latinCount,
    chars,
  };
}

/**
 * Extracts Markdown headings while skipping fenced code blocks.
 */
export function extractOutlineHeadings(content: string): OutlineHeading[] {
  const lines = content.split(/\r?\n/);
  const headings: OutlineHeading[] = [];
  let inFence = false;
  let fenceChar = '';
  let fenceLen = 0;

  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const fenceMatch = rawLine.match(/^\s*(`{3,}|~{3,})/);
    if (fenceMatch) {
      const marker = fenceMatch[1];
      if (!inFence) {
        inFence = true;
        fenceChar = marker[0];
        fenceLen = marker.length;
      } else if (marker[0] === fenceChar && marker.length >= fenceLen) {
        inFence = false;
      }
      continue;
    }
    if (inFence) continue;

    const match = rawLine.match(/^(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (match) {
      const level = match[1].length;
      const text = match[2]
        .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
        .replace(/[*_`~]/g, '')
        .trim();
      if (text) {
        headings.push({
          level,
          text,
          line: i + 1,
          id: `heading-${i + 1}`,
        });
      }
    }
  }
  return headings;
}

const IMAGE_EXTS = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'bmp', 'ico', 'avif']);

export function isImageFilePath(pathOrName: string): boolean {
  return IMAGE_EXTS.has(getExtension(pathOrName));
}

export function resolveLocalImagePath(docPath: string | null, src: string): string | null {
  if (!src) return null;
  if (/^(https?:|data:|blob:|asset:|mailto:)/i.test(src)) {
    return null;
  }
  let withoutFileScheme = src;
  if (withoutFileScheme.startsWith('file://')) {
    withoutFileScheme = withoutFileScheme.slice('file://'.length);
    if (/^\/[A-Za-z]:/.test(withoutFileScheme)) {
      withoutFileScheme = withoutFileScheme.slice(1);
    }
  }
  let cleanSrc = withoutFileScheme.split('?')[0].split('#')[0];
  try {
    cleanSrc = decodeURIComponent(cleanSrc);
  } catch {
    // Keep raw string if malformed percent-encoding
  }
  if (cleanSrc.startsWith('/') || /^[A-Za-z]:[/\\]/.test(cleanSrc) || cleanSrc.startsWith('\\\\')) {
    return cleanSrc;
  }
  const baseDir = getDirName(docPath);
  if (!baseDir) return null;

  const isWinDrive = /^[A-Za-z]:/.test(baseDir);
  const isUnc = baseDir.startsWith('\\\\');
  const relParts = cleanSrc.split(/[/\\]/);

  if (isWinDrive) {
    const drive = baseDir.slice(0, 2);
    const rest = baseDir.slice(2).split(/[/\\]/).filter(Boolean);
    for (const part of relParts) {
      if (!part || part === '.') continue;
      if (part === '..') {
        rest.pop();
      } else {
        rest.push(part);
      }
    }
    return `${drive}\\${rest.join('\\')}`;
  }

  if (isUnc) {
    const parts = baseDir.slice(2).split(/[/\\]/).filter(Boolean);
    const rootLen = Math.min(2, parts.length);
    for (const part of relParts) {
      if (!part || part === '.') continue;
      if (part === '..') {
        if (parts.length > rootLen) parts.pop();
      } else {
        parts.push(part);
      }
    }
    return `\\\\${parts.join('\\')}`;
  }

  const baseParts = baseDir.split('/').filter(Boolean);
  for (const part of relParts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      baseParts.pop();
    } else {
      baseParts.push(part);
    }
  }
  return '/' + baseParts.join('/');
}
