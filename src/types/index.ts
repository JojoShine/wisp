export type FileLanguage =
  | 'markdown'
  | 'plain'
  | 'log'
  | 'csv'
  | 'json'
  | 'yaml'
  | 'toml'
  | 'javascript'
  | 'typescript'
  | 'html'
  | 'css'
  | 'python'
  | 'rust';

export type MarkdownViewMode = 'edit' | 'split' | 'preview';
export type ThemePreference = 'system' | 'light' | 'dark';
export type Locale = 'zh' | 'en';
export type ExportFormat = 'pdf' | 'html' | 'png';
export type SidebarTab = 'files' | 'outline' | 'search';
export type LineEnding = 'LF' | 'CRLF';

export interface SearchLineMatch {
  line: number;
  col: number;
  matchLen: number;
  text: string;
  previewMatchStart: number;
  previewMatchLen: number;
}

export interface FileSearchResult {
  path: string;
  relativePath: string;
  matches: SearchLineMatch[];
}

export interface FolderSearchResponse {
  results: FileSearchResult[];
  totalMatches: number;
  truncated: boolean;
}

export interface FolderReplaceResponse {
  filesModified: number;
  replacements: number;
  modifiedPaths: string[];
}

export interface ProjectFileEntry {
  path: string;
  relativePath: string;
  name: string;
}

export interface CursorStats {
  line: number;
  col: number;
  words: number;
  chars: number;
}

export interface TabDocument {
  id: string;
  title: string;
  path: string | null;
  content: string;
  savedContent: string;
  isDirty: boolean;
  isMarkdown: boolean;
  language: FileLanguage;
  languageLabel: string;
  lineEnding: LineEnding;
  viewMode: MarkdownViewMode;
  cursor: CursorStats;
  externalChangePending: boolean;
  revision: number;
}

export interface FileTreeNode {
  name: string;
  path: string;
  isDir: boolean;
  children?: FileTreeNode[] | null;
}

export interface OutlineHeading {
  level: number;
  text: string;
  line: number;
  id: string;
}

export interface AppSettings {
  theme: ThemePreference;
  locale: Locale;
  fontFamily: string;
  fontSize: number;
  tabSize: 2 | 4;
  showLineNumbers: boolean;
  wordWrap: boolean;
  defaultMarkdownView: MarkdownViewMode;
  defaultNewFileType: 'plain' | 'markdown';
  enableKatex: boolean;
  autoSaveOnBlur: boolean;
}
