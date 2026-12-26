import { convertFileSrc, invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { ask, open, save } from '@tauri-apps/plugin-dialog';
import { relaunch } from '@tauri-apps/plugin-process';
import { check, type Update } from '@tauri-apps/plugin-updater';
import type {
  ExportFormat,
  FileTreeNode,
  FolderReplaceResponse,
  FolderSearchResponse,
  LineEnding,
  Locale,
  ProjectFileEntry,
} from '../types';

export interface FileReadResult {
  path: string;
  content: string;
  lineEnding: LineEnding;
  modifiedMs: number;
}

export function isTauriRuntime(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

export async function readTextFile(path: string): Promise<FileReadResult> {
  if (!isTauriRuntime()) {
    throw new Error('Not running inside Tauri runtime');
  }
  return invoke<FileReadResult>('read_text_file', { path });
}

export async function writeTextFile(path: string, content: string): Promise<number> {
  if (!isTauriRuntime()) {
    return Date.now();
  }
  return invoke<number>('write_text_file', { path, content });
}

export async function writeBinaryFile(path: string, bytes: number[]): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke('write_binary_file', { path, bytes });
}

export async function readFileDataUri(path: string): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  try {
    return await invoke<string>('read_file_data_uri', { path });
  } catch {
    return null;
  }
}

export async function setMenuLocale(locale: Locale): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    await invoke('set_menu_locale', { locale });
  } catch {
    // Ignore
  }
}

export async function checkAppUpdate(): Promise<Update | null> {
  if (!isTauriRuntime()) return null;
  return check();
}

export async function relaunchApp(): Promise<void> {
  if (!isTauriRuntime()) return;
  await relaunch();
}

export async function isDirectoryPath(path: string): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  return invoke<boolean>('is_directory', { path });
}

export async function readDirectoryTree(root: string, maxDepth = 5): Promise<FileTreeNode[]> {
  if (!isTauriRuntime()) return [];
  return invoke<FileTreeNode[]>('read_directory_tree', { root, maxDepth });
}

export async function searchInDirectory(
  root: string,
  query: string,
  caseSensitive: boolean,
  wholeWord: boolean,
  useRegex: boolean,
  includeGlob?: string,
  excludeGlob?: string
): Promise<FolderSearchResponse> {
  if (!isTauriRuntime()) {
    return { results: [], totalMatches: 0, truncated: false };
  }
  return invoke<FolderSearchResponse>('search_in_directory', {
    root,
    query,
    caseSensitive,
    wholeWord,
    useRegex,
    includeGlob: includeGlob?.trim() || null,
    excludeGlob: excludeGlob?.trim() || null,
  });
}

export async function replaceInDirectory(
  root: string,
  query: string,
  replacement: string,
  caseSensitive: boolean,
  wholeWord: boolean,
  useRegex: boolean,
  includeGlob?: string,
  excludeGlob?: string,
  targetPaths?: string[]
): Promise<FolderReplaceResponse> {
  if (!isTauriRuntime()) {
    return { filesModified: 0, replacements: 0, modifiedPaths: [] };
  }
  return invoke<FolderReplaceResponse>('replace_in_directory', {
    root,
    query,
    replacement,
    caseSensitive,
    wholeWord,
    useRegex,
    includeGlob: includeGlob?.trim() || null,
    excludeGlob: excludeGlob?.trim() || null,
    targetPaths: targetPaths && targetPaths.length > 0 ? targetPaths : null,
  });
}

export async function listProjectFiles(root: string): Promise<ProjectFileEntry[]> {
  if (!isTauriRuntime()) return [];
  return invoke<ProjectFileEntry[]>('list_project_files', { root });
}

export async function watchFile(path: string): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    await invoke('watch_file', { path });
  } catch {
    // Non-fatal on ephemeral files
  }
}

export async function unwatchFile(path: string): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    await invoke('unwatch_file', { path });
  } catch {
    // Ignore
  }
}

export async function takePendingOpenedPaths(): Promise<string[]> {
  if (!isTauriRuntime()) return [];
  try {
    return await invoke<string[]>('take_pending_opened_paths');
  } catch {
    return [];
  }
}

export interface SavedImageResult {
  markdownRef: string;
  absolutePath: string;
}

export async function saveClipboardImage(docPath: string | null): Promise<SavedImageResult | null> {
  if (!isTauriRuntime()) return null;
  try {
    return await invoke<SavedImageResult>('save_clipboard_image', { docPath });
  } catch {
    return null;
  }
}

export async function saveImageBytes(
  docPath: string | null,
  ext: string,
  bytes: number[]
): Promise<SavedImageResult | null> {
  if (!isTauriRuntime()) return null;
  try {
    return await invoke<SavedImageResult>('save_image_bytes', { docPath, ext, bytes });
  } catch {
    return null;
  }
}

export async function copyImageToAssets(
  docPath: string | null,
  sourcePath: string
): Promise<SavedImageResult | null> {
  if (!isTauriRuntime()) return null;
  try {
    return await invoke<SavedImageResult>('copy_image_to_assets', { docPath, sourcePath });
  } catch {
    return null;
  }
}

export function toAssetUrl(absolutePath: string): string {
  if (!isTauriRuntime()) return absolutePath;
  return convertFileSrc(absolutePath);
}

export async function openFileDialog(): Promise<string[] | null> {
  if (!isTauriRuntime()) return null;
  const selected = await open({
    multiple: true,
    directory: false,
    title: '打开文件',
  });
  if (!selected) return null;
  return Array.isArray(selected) ? selected : [selected];
}

export async function openFolderDialog(): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const selected = await open({
    multiple: false,
    directory: true,
    title: '打开文件夹',
  });
  if (!selected || Array.isArray(selected)) return null;
  return selected;
}

export async function saveFileDialog(defaultPath?: string): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const target = await save({
    defaultPath,
    title: '保存文件',
    filters: [
      {
        name: 'Text & Markdown',
        extensions: ['txt', 'md', 'markdown', 'mdx', 'log', 'yml', 'yaml', 'json', 'toml', 'csv', 'ini', 'conf', 'xml'],
      },
      { name: 'Plain Text / Config', extensions: ['txt', 'log', 'yml', 'yaml', 'json', 'toml', 'csv', 'ini', 'conf'] },
      { name: 'Markdown', extensions: ['md', 'markdown', 'mdx'] },
      { name: 'All Files', extensions: ['*'] },
    ],
  });
  return target ?? null;
}

export async function saveExportDialog(
  defaultPath: string,
  format: Exclude<ExportFormat, 'pdf'>
): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const filters =
    format === 'html'
      ? [{ name: 'HTML Document', extensions: ['html'] }]
      : [{ name: 'PNG Image', extensions: ['png'] }];
  const target = await save({
    defaultPath,
    title: format === 'html' ? '导出 HTML / Export HTML' : '导出 PNG / Export PNG',
    filters,
  });
  return target ?? null;
}

export async function confirmUnsavedChanges(
  message: string,
  title = '未保存的更改',
  okLabel = '放弃更改',
  cancelLabel = '取消'
): Promise<boolean> {
  if (!isTauriRuntime()) {
    return window.confirm(message);
  }
  return ask(message, {
    title,
    kind: 'warning',
    okLabel,
    cancelLabel,
  });
}

export async function printCurrentWindow(): Promise<void> {
  if (!isTauriRuntime()) {
    window.print();
    return;
  }
  await invoke('print_window');
}

export async function openExternalUrl(url: string): Promise<void> {
  if (!isTauriRuntime()) {
    window.open(url, '_blank', 'noopener,noreferrer');
    return;
  }
  try {
    await invoke('open_external_url', { url });
  } catch (err) {
    console.error('Failed to open external URL:', err);
  }
}

export async function setWindowTitle(title: string): Promise<void> {
  if (!isTauriRuntime()) {
    document.title = title;
    return;
  }
  try {
    await getCurrentWindow().setTitle(title);
  } catch {
    // Ignore
  }
}

export async function subscribeMenuAction(handler: (action: string) => void): Promise<UnlistenFn> {
  if (!isTauriRuntime()) return () => {};
  return listen<string>('wisp://menu-action', (ev) => handler(ev.payload));
}

export async function subscribeOpenPaths(handler: (paths: string[]) => void): Promise<UnlistenFn> {
  if (!isTauriRuntime()) return () => {};
  return listen<string[]>('wisp://open-paths', (ev) => handler(ev.payload));
}

export async function subscribeFileChanged(handler: (path: string) => void): Promise<UnlistenFn> {
  if (!isTauriRuntime()) return () => {};
  return listen<{ path: string }>('wisp://file-changed', (ev) => handler(ev.payload.path));
}

export async function subscribeDragDrop(handler: (paths: string[]) => void): Promise<UnlistenFn> {
  if (!isTauriRuntime()) return () => {};
  try {
    return await getCurrentWindow().onDragDropEvent((event) => {
      if (event.payload.type === 'drop' && event.payload.paths.length > 0) {
        handler(event.payload.paths);
      }
    });
  } catch {
    return () => {};
  }
}

export async function subscribeCloseRequested(
  shouldAllowClose: () => Promise<boolean>
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) return () => {};
  try {
    const win = getCurrentWindow();
    return await win.onCloseRequested(async (event) => {
      const allow = await shouldAllowClose();
      if (!allow) {
        event.preventDefault();
      }
    });
  } catch {
    return () => {};
  }
}
