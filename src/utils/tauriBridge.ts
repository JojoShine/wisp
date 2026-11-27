import { convertFileSrc, invoke } from '@tauri-apps/api/core';
import { listen, type UnlistenFn } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { ask, open, save } from '@tauri-apps/plugin-dialog';
import type { FileTreeNode, LineEnding } from '../types';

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

export async function isDirectoryPath(path: string): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  return invoke<boolean>('is_directory', { path });
}

export async function readDirectoryTree(root: string, maxDepth = 5): Promise<FileTreeNode[]> {
  if (!isTauriRuntime()) return [];
  return invoke<FileTreeNode[]>('read_directory_tree', { root, maxDepth });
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

export async function saveClipboardImage(docPath: string | null): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  try {
    return await invoke<string>('save_clipboard_image', { docPath });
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
      { name: 'Markdown', extensions: ['md', 'markdown', 'mdx'] },
      { name: 'Plain Text', extensions: ['txt', 'log', 'json', 'yaml', 'toml', 'csv'] },
      { name: 'All Files', extensions: ['*'] },
    ],
  });
  return target ?? null;
}

export async function confirmUnsavedChanges(message: string, title = '未保存的更改'): Promise<boolean> {
  if (!isTauriRuntime()) {
    return window.confirm(message);
  }
  return ask(message, {
    title,
    kind: 'warning',
    okLabel: '放弃更改',
    cancelLabel: '取消',
  });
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
