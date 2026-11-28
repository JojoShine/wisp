use base64::Engine as _;
use notify::{Event, EventKind, RecommendedWatcher, RecursiveMode, Watcher};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::io::BufWriter;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::menu::{MenuBuilder, MenuItemBuilder, PredefinedMenuItem, SubmenuBuilder};
use tauri::{AppHandle, Emitter, Manager, RunEvent, State};
use tauri_plugin_clipboard_manager::ClipboardExt;
use tauri_plugin_window_state::StateFlags;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileReadResult {
    pub path: String,
    pub content: String,
    pub line_ending: String,
    pub modified_ms: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FileTreeNode {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub children: Option<Vec<FileTreeNode>>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SearchLineMatch {
    pub line: usize,
    pub col: usize,
    pub text: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct FileSearchResult {
    pub path: String,
    pub relative_path: String,
    pub matches: Vec<SearchLineMatch>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
struct FileChangedPayload {
    path: String,
}

struct PendingOpenedPaths(Mutex<Vec<String>>);

struct WatcherState {
    watcher: Option<RecommendedWatcher>,
    watched_paths: HashSet<PathBuf>,
    recent_saves: HashMap<PathBuf, Instant>,
}

impl WatcherState {
    fn new() -> Self {
        Self {
            watcher: None,
            watched_paths: HashSet::new(),
            recent_saves: HashMap::new(),
        }
    }
}

fn file_modified_ms(path: &Path) -> u64 {
    fs::metadata(path)
        .and_then(|m| m.modified())
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn detect_line_ending(content: &str) -> String {
    if content.contains("\r\n") {
        "CRLF".to_string()
    } else {
        "LF".to_string()
    }
}

fn allow_asset_dir_for_file(app: &AppHandle, file_path: &Path) {
    if let Some(parent) = file_path.parent() {
        let _ = app.asset_protocol_scope().allow_directory(parent, true);
    }
}

#[tauri::command]
fn read_text_file(app: AppHandle, path: String) -> Result<FileReadResult, String> {
    let pb = PathBuf::from(&path);
    let bytes = fs::read(&pb).map_err(|e| format!("Failed to read file '{path}': {e}"))?;
    let content = String::from_utf8(bytes)
        .unwrap_or_else(|err| String::from_utf8_lossy(err.as_bytes()).into_owned());
    let line_ending = detect_line_ending(&content);
    let modified_ms = file_modified_ms(&pb);
    allow_asset_dir_for_file(&app, &pb);

    Ok(FileReadResult {
        path,
        content,
        line_ending,
        modified_ms,
    })
}

#[tauri::command]
fn write_text_file(
    app: AppHandle,
    watcher_state: State<'_, Mutex<WatcherState>>,
    path: String,
    content: String,
) -> Result<u64, String> {
    let pb = PathBuf::from(&path);
    if let Ok(mut state) = watcher_state.lock() {
        let canonical = fs::canonicalize(&pb).unwrap_or_else(|_| pb.clone());
        state.recent_saves.insert(canonical, Instant::now());
        state.recent_saves.insert(pb.clone(), Instant::now());
    }

    if let Some(parent) = pb.parent() {
        if !parent.exists() {
            fs::create_dir_all(parent)
                .map_err(|e| format!("Failed to create parent directory: {e}"))?;
        }
    }

    fs::write(&pb, content.as_bytes())
        .map_err(|e| format!("Failed to write file '{path}': {e}"))?;
    allow_asset_dir_for_file(&app, &pb);

    Ok(file_modified_ms(&pb))
}

#[tauri::command]
fn is_directory(path: String) -> bool {
    Path::new(&path).is_dir()
}

fn should_skip_entry(name: &str, is_dir: bool) -> bool {
    if name == ".DS_Store" || name == ".git" || name == "node_modules" || name == "target" {
        return true;
    }
    if is_dir && name.starts_with('.') {
        return true;
    }
    false
}

fn build_tree(dir: &Path, depth: usize, max_depth: usize) -> Result<Vec<FileTreeNode>, String> {
    if depth > max_depth {
        return Ok(Vec::new());
    }
    let entries = fs::read_dir(dir).map_err(|e| format!("Failed to read directory: {e}"))?;
    let mut dirs = Vec::new();
    let mut files = Vec::new();

    for entry in entries.flatten() {
        let path = entry.path();
        let name = entry.file_name().to_string_lossy().into_owned();
        let is_dir = path.is_dir();

        if should_skip_entry(&name, is_dir) {
            continue;
        }

        if is_dir {
            let children = if depth < max_depth {
                build_tree(&path, depth + 1, max_depth).unwrap_or_default()
            } else {
                Vec::new()
            };
            dirs.push(FileTreeNode {
                name,
                path: path.to_string_lossy().into_owned(),
                is_dir: true,
                children: Some(children),
            });
        } else {
            files.push(FileTreeNode {
                name,
                path: path.to_string_lossy().into_owned(),
                is_dir: false,
                children: None,
            });
        }
    }

    dirs.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    files.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    dirs.extend(files);
    Ok(dirs)
}

#[tauri::command]
fn read_directory_tree(
    app: AppHandle,
    root: String,
    max_depth: Option<usize>,
) -> Result<Vec<FileTreeNode>, String> {
    let pb = PathBuf::from(&root);
    if !pb.is_dir() {
        return Err(format!("'{root}' is not a directory"));
    }
    let _ = app.asset_protocol_scope().allow_directory(&pb, true);
    build_tree(&pb, 0, max_depth.unwrap_or(5))
}

fn collect_searchable_files(dir: &Path, depth: usize, max_depth: usize, out: &mut Vec<PathBuf>) {
    if depth > max_depth || out.len() >= 1500 {
        return;
    }
    let Ok(entries) = fs::read_dir(dir) else {
        return;
    };
    let mut entries_vec: Vec<_> = entries.flatten().collect();
    entries_vec.sort_by_key(|e| e.file_name());

    for entry in entries_vec {
        let path = entry.path();
        let name = entry.file_name().to_string_lossy().into_owned();
        let is_dir = path.is_dir();
        if should_skip_entry(&name, is_dir) {
            continue;
        }
        if is_dir {
            collect_searchable_files(&path, depth + 1, max_depth, out);
        } else {
            // Skip files larger than 2MB for snappy TextMate-like folder search
            if let Ok(meta) = entry.metadata() {
                if meta.len() <= 2 * 1024 * 1024 {
                    out.push(path);
                }
            }
        }
    }
}

#[tauri::command]
fn search_in_directory(
    root: String,
    query: String,
    case_sensitive: bool,
    whole_word: bool,
    use_regex: bool,
) -> Result<Vec<FileSearchResult>, String> {
    let trimmed = query;
    if trimmed.is_empty() {
        return Ok(Vec::new());
    }

    let root_path = PathBuf::from(&root);
    if !root_path.is_dir() {
        return Err(format!("'{root}' is not a directory"));
    }

    let mut pattern = if use_regex {
        trimmed
    } else {
        regex::escape(&trimmed)
    };
    if whole_word {
        pattern = format!(r"\b(?:{pattern})\b");
    }

    let re = regex::RegexBuilder::new(&pattern)
        .case_insensitive(!case_sensitive)
        .build()
        .map_err(|e| format!("Invalid regex: {e}"))?;

    let mut files = Vec::new();
    collect_searchable_files(&root_path, 0, 6, &mut files);

    let mut results = Vec::new();
    let mut total_matches = 0usize;
    const MAX_TOTAL_MATCHES: usize = 500;

    for file_path in files {
        if total_matches >= MAX_TOTAL_MATCHES {
            break;
        }
        let Ok(bytes) = fs::read(&file_path) else {
            continue;
        };
        // Skip binary files (NUL byte in first 4KB)
        let probe_len = bytes.len().min(4096);
        if bytes[..probe_len].contains(&0) {
            continue;
        }
        let Ok(content) = String::from_utf8(bytes) else {
            continue;
        };

        let mut line_matches = Vec::new();
        for (idx, line) in content.lines().enumerate() {
            if let Some(m) = re.find(line) {
                let preview = if line.len() > 200 {
                    line.chars().take(200).collect::<String>()
                } else {
                    line.to_string()
                };
                line_matches.push(SearchLineMatch {
                    line: idx + 1,
                    col: line[..m.start()].chars().count() + 1,
                    text: preview.trim().to_string(),
                });
                total_matches += 1;
                if total_matches >= MAX_TOTAL_MATCHES || line_matches.len() >= 40 {
                    break;
                }
            }
        }

        if !line_matches.is_empty() {
            let relative_path = file_path
                .strip_prefix(&root_path)
                .unwrap_or(&file_path)
                .to_string_lossy()
                .into_owned();
            results.push(FileSearchResult {
                path: file_path.to_string_lossy().into_owned(),
                relative_path,
                matches: line_matches,
            });
        }
    }

    Ok(results)
}

#[tauri::command]
fn watch_file(
    app: AppHandle,
    watcher_state: State<'_, Mutex<WatcherState>>,
    path: String,
) -> Result<(), String> {
    let pb = PathBuf::from(&path);
    if !pb.exists() {
        return Ok(());
    }
    let canonical = fs::canonicalize(&pb).unwrap_or(pb);

    let mut state = watcher_state
        .lock()
        .map_err(|_| "Watcher lock poisoned".to_string())?;

    if state.watcher.is_none() {
        let app_handle = app.clone();
        let watcher = notify::recommended_watcher(move |res: Result<Event, notify::Error>| {
            if let Ok(event) = res {
                let is_relevant = matches!(
                    event.kind,
                    EventKind::Modify(_) | EventKind::Create(_) | EventKind::Remove(_)
                );
                if !is_relevant {
                    return;
                }

                let ws = app_handle.state::<Mutex<WatcherState>>();
                let mut paths_to_emit = Vec::new();
                if let Ok(mut guard) = ws.lock() {
                    let now = Instant::now();
                    guard
                        .recent_saves
                        .retain(|_, ts| now.duration_since(*ts) < Duration::from_secs(2));

                    for ev_path in event.paths {
                        let ev_canon = fs::canonicalize(&ev_path).unwrap_or_else(|_| ev_path.clone());
                        let recently_saved = guard
                            .recent_saves
                            .get(&ev_canon)
                            .or_else(|| guard.recent_saves.get(&ev_path))
                            .map(|ts| now.duration_since(*ts) < Duration::from_millis(800))
                            .unwrap_or(false);

                        if !recently_saved
                            && (guard.watched_paths.contains(&ev_canon)
                                || guard.watched_paths.contains(&ev_path))
                        {
                            paths_to_emit.push(ev_canon.to_string_lossy().into_owned());
                        }
                    }
                }

                for changed_path in paths_to_emit {
                    let _ = app_handle.emit(
                        "wisp://file-changed",
                        FileChangedPayload { path: changed_path },
                    );
                }
            }
        })
        .map_err(|e| format!("Failed to initialize file watcher: {e}"))?;
        state.watcher = Some(watcher);
    }

    if !state.watched_paths.contains(&canonical) {
        if let Some(watcher) = state.watcher.as_mut() {
            let _ = watcher.watch(&canonical, RecursiveMode::NonRecursive);
        }
        state.watched_paths.insert(canonical);
    }

    Ok(())
}

#[tauri::command]
fn unwatch_file(watcher_state: State<'_, Mutex<WatcherState>>, path: String) -> Result<(), String> {
    let pb = PathBuf::from(&path);
    let canonical = fs::canonicalize(&pb).unwrap_or(pb);

    let mut state = watcher_state
        .lock()
        .map_err(|_| "Watcher lock poisoned".to_string())?;

    if state.watched_paths.remove(&canonical) {
        if let Some(watcher) = state.watcher.as_mut() {
            let _ = watcher.unwatch(&canonical);
        }
    }
    Ok(())
}

#[tauri::command]
fn take_pending_opened_paths(state: State<'_, PendingOpenedPaths>) -> Vec<String> {
    if let Ok(mut pending) = state.0.lock() {
        std::mem::take(&mut *pending)
    } else {
        Vec::new()
    }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SavedImageResult {
    pub markdown_ref: String,
    pub absolute_path: String,
}

fn encode_markdown_path(path: &str) -> String {
    path.replace(' ', "%20")
        .replace('(', "%28")
        .replace(')', "%29")
}

fn resolve_asset_destination(
    app: &AppHandle,
    doc_path: &Option<String>,
    filename: &str,
) -> Result<(PathBuf, String), String> {
    if let Some(ref dp) = doc_path {
        let doc_pb = PathBuf::from(dp);
        let parent = doc_pb
            .parent()
            .ok_or_else(|| "Invalid document path".to_string())?;
        Ok((
            parent.join("assets"),
            encode_markdown_path(&format!("assets/{filename}")),
        ))
    } else {
        let fallback_dir = app
            .path()
            .app_data_dir()
            .unwrap_or_else(|_| std::env::temp_dir())
            .join("assets");
        let full_path = fallback_dir.join(filename);
        Ok((
            fallback_dir,
            encode_markdown_path(&full_path.to_string_lossy()),
        ))
    }
}

fn next_image_filename(ext: &str) -> String {
    let timestamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    let clean_ext = ext
        .trim_start_matches('.')
        .chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .collect::<String>()
        .to_ascii_lowercase();
    let final_ext = if clean_ext.is_empty() {
        "png".to_string()
    } else {
        clean_ext
    };
    format!("paste-{timestamp}.{final_ext}")
}

#[tauri::command]
fn save_clipboard_image(
    app: AppHandle,
    doc_path: Option<String>,
) -> Result<SavedImageResult, String> {
    let image = app
        .clipboard()
        .read_image()
        .map_err(|e| format!("No image in clipboard: {e}"))?;

    let width = image.width();
    let height = image.height();
    if width == 0 || height == 0 {
        return Err("Clipboard image is empty".to_string());
    }

    let filename = next_image_filename("png");
    let (target_dir, markdown_ref) = resolve_asset_destination(&app, &doc_path, &filename)?;

    fs::create_dir_all(&target_dir)
        .map_err(|e| format!("Failed to create assets directory: {e}"))?;

    let file_path = target_dir.join(&filename);
    let file =
        fs::File::create(&file_path).map_err(|e| format!("Failed to create PNG file: {e}"))?;
    let writer = BufWriter::new(file);

    let mut encoder = png::Encoder::new(writer, width, height);
    encoder.set_color(png::ColorType::Rgba);
    encoder.set_depth(png::BitDepth::Eight);
    let mut png_writer = encoder
        .write_header()
        .map_err(|e| format!("Failed to write PNG header: {e}"))?;
    png_writer
        .write_image_data(image.rgba())
        .map_err(|e| format!("Failed to write PNG data: {e}"))?;

    let _ = app.asset_protocol_scope().allow_directory(&target_dir, true);
    Ok(SavedImageResult {
        markdown_ref,
        absolute_path: file_path.to_string_lossy().into_owned(),
    })
}

#[tauri::command]
fn save_image_bytes(
    app: AppHandle,
    doc_path: Option<String>,
    ext: String,
    bytes: Vec<u8>,
) -> Result<SavedImageResult, String> {
    if bytes.is_empty() {
        return Err("Image bytes are empty".to_string());
    }
    let filename = next_image_filename(&ext);
    let (target_dir, markdown_ref) = resolve_asset_destination(&app, &doc_path, &filename)?;

    fs::create_dir_all(&target_dir)
        .map_err(|e| format!("Failed to create assets directory: {e}"))?;

    let file_path = target_dir.join(&filename);
    fs::write(&file_path, &bytes).map_err(|e| format!("Failed to write image file: {e}"))?;
    let _ = app.asset_protocol_scope().allow_directory(&target_dir, true);

    Ok(SavedImageResult {
        markdown_ref,
        absolute_path: file_path.to_string_lossy().into_owned(),
    })
}

#[tauri::command]
fn copy_image_to_assets(
    app: AppHandle,
    doc_path: Option<String>,
    source_path: String,
) -> Result<SavedImageResult, String> {
    let src = PathBuf::from(&source_path);
    if !src.is_file() {
        return Err(format!("Source image not found: '{source_path}'"));
    }
    let ext = src
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("png");
    let filename = next_image_filename(ext);
    let (target_dir, markdown_ref) = resolve_asset_destination(&app, &doc_path, &filename)?;

    fs::create_dir_all(&target_dir)
        .map_err(|e| format!("Failed to create assets directory: {e}"))?;

    let file_path = target_dir.join(&filename);
    fs::copy(&src, &file_path).map_err(|e| format!("Failed to copy image file: {e}"))?;
    let _ = app.asset_protocol_scope().allow_directory(&target_dir, true);

    Ok(SavedImageResult {
        markdown_ref,
        absolute_path: file_path.to_string_lossy().into_owned(),
    })
}

#[tauri::command]
fn write_binary_file(path: String, bytes: Vec<u8>) -> Result<(), String> {
    let pb = PathBuf::from(&path);
    if let Some(parent) = pb.parent() {
        if !parent.exists() {
            fs::create_dir_all(parent)
                .map_err(|e| format!("Failed to create parent directory: {e}"))?;
        }
    }
    fs::write(&pb, &bytes).map_err(|e| format!("Failed to write binary file '{path}': {e}"))
}

#[tauri::command]
fn read_file_data_uri(path: String) -> Result<String, String> {
    let pb = PathBuf::from(&path);
    let bytes = fs::read(&pb).map_err(|e| format!("Failed to read image '{path}': {e}"))?;
    let ext = pb
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or("png")
        .to_ascii_lowercase();
    let mime = match ext.as_str() {
        "jpg" | "jpeg" => "image/jpeg",
        "gif" => "image/gif",
        "webp" => "image/webp",
        "svg" => "image/svg+xml",
        "bmp" => "image/bmp",
        "ico" => "image/x-icon",
        _ => "image/png",
    };
    let encoded = base64::engine::general_purpose::STANDARD.encode(bytes);
    Ok(format!("data:{mime};base64,{encoded}"))
}

#[tauri::command]
fn set_menu_locale(app: AppHandle, locale: String) -> Result<(), String> {
    let menu = build_app_menu(&app, &locale).map_err(|e| e.to_string())?;
    app.set_menu(menu).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
fn print_window(window: tauri::WebviewWindow) -> Result<(), String> {
    window.print().map_err(|e| format!("Failed to open print dialog: {e}"))
}

#[tauri::command]
fn open_external_url(url: String) -> Result<(), String> {
    if !url.starts_with("https://") && !url.starts_with("http://") {
        return Err("Only http/https URLs are supported".to_string());
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(&url)
            .spawn()
            .map_err(|e| format!("Failed to open URL: {e}"))?;
    }
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("cmd")
            .args(["/C", "start", "", &url])
            .spawn()
            .map_err(|e| format!("Failed to open URL: {e}"))?;
    }
    #[cfg(target_os = "linux")]
    {
        std::process::Command::new("xdg-open")
            .arg(&url)
            .spawn()
            .map_err(|e| format!("Failed to open URL: {e}"))?;
    }
    Ok(())
}

fn build_app_menu(app: &AppHandle, locale: &str) -> tauri::Result<tauri::menu::Menu<tauri::Wry>> {
    let zh = locale != "en";

    let settings_item = MenuItemBuilder::new(if zh { "偏好设置..." } else { "Settings..." })
        .id("open-settings")
        .accelerator("CmdOrCtrl+,")
        .build(app)?;
    let check_updates_item = MenuItemBuilder::new(if zh { "检查更新..." } else { "Check for Updates..." })
        .id("check-updates")
        .build(app)?;

    let new_tab_item = MenuItemBuilder::new(if zh { "新建纯文本" } else { "New Plain Text" })
        .id("new-plain-tab")
        .accelerator("CmdOrCtrl+N")
        .build(app)?;
    let new_md_tab_item = MenuItemBuilder::new(if zh { "新建 Markdown" } else { "New Markdown" })
        .id("new-md-tab")
        .accelerator("CmdOrCtrl+Shift+N")
        .build(app)?;
    let open_file_item = MenuItemBuilder::new(if zh { "打开文件..." } else { "Open File..." })
        .id("open-file")
        .accelerator("CmdOrCtrl+O")
        .build(app)?;
    let open_folder_item = MenuItemBuilder::new(if zh { "打开文件夹..." } else { "Open Folder..." })
        .id("open-folder")
        .accelerator("CmdOrCtrl+Shift+O")
        .build(app)?;
    let close_folder_item = MenuItemBuilder::new(if zh { "关闭文件夹" } else { "Close Folder" })
        .id("close-folder")
        .build(app)?;
    let save_item = MenuItemBuilder::new(if zh { "保存" } else { "Save" })
        .id("save-file")
        .accelerator("CmdOrCtrl+S")
        .build(app)?;
    let save_as_item = MenuItemBuilder::new(if zh { "另存为..." } else { "Save As..." })
        .id("save-as")
        .accelerator("CmdOrCtrl+Shift+S")
        .build(app)?;
    let export_pdf_item = MenuItemBuilder::new(if zh { "导出为 PDF..." } else { "Export as PDF..." })
        .id("export-pdf")
        .build(app)?;
    let export_html_item = MenuItemBuilder::new(if zh { "导出为单文件 HTML..." } else { "Export as Standalone HTML..." })
        .id("export-html")
        .build(app)?;
    let export_png_item = MenuItemBuilder::new(if zh { "导出为长图 PNG..." } else { "Export as Long PNG..." })
        .id("export-png")
        .build(app)?;
    let close_tab_item = MenuItemBuilder::new(if zh { "关闭标签页" } else { "Close Tab" })
        .id("close-tab")
        .accelerator("CmdOrCtrl+W")
        .build(app)?;

    let find_item = MenuItemBuilder::new(if zh { "查找..." } else { "Find..." })
        .id("find")
        .accelerator("CmdOrCtrl+F")
        .build(app)?;
    let replace_item = MenuItemBuilder::new(if zh { "查找与替换..." } else { "Find and Replace..." })
        .id("find-replace")
        .accelerator("CmdOrCtrl+Alt+F")
        .build(app)?;
    let find_in_folder_item = MenuItemBuilder::new(if zh { "在文件夹中查找..." } else { "Find in Folder..." })
        .id("find-in-folder")
        .accelerator("CmdOrCtrl+Shift+F")
        .build(app)?;

    let toggle_sidebar_item = MenuItemBuilder::new(if zh { "切换侧边栏" } else { "Toggle Sidebar" })
        .id("toggle-sidebar")
        .accelerator("CmdOrCtrl+Shift+L")
        .build(app)?;
    let view_edit_item = MenuItemBuilder::new(if zh { "源码编辑" } else { "Source Mode" })
        .id("view-edit")
        .accelerator("CmdOrCtrl+1")
        .build(app)?;
    let view_split_item = MenuItemBuilder::new(if zh { "分屏同步" } else { "Split Preview" })
        .id("view-split")
        .accelerator("CmdOrCtrl+2")
        .build(app)?;
    let view_preview_item = MenuItemBuilder::new(if zh { "纯阅读模式" } else { "Reading Preview" })
        .id("view-preview")
        .accelerator("CmdOrCtrl+3")
        .build(app)?;
    let view_toggle_item = MenuItemBuilder::new(if zh { "切换编辑 / 预览" } else { "Toggle Edit / Preview" })
        .id("view-toggle")
        .accelerator("CmdOrCtrl+E")
        .build(app)?;
    let zoom_in_item = MenuItemBuilder::new(if zh { "放大字号" } else { "Zoom In" })
        .id("zoom-in")
        .accelerator("CmdOrCtrl+=")
        .build(app)?;
    let zoom_out_item = MenuItemBuilder::new(if zh { "缩小字号" } else { "Zoom Out" })
        .id("zoom-out")
        .accelerator("CmdOrCtrl+-")
        .build(app)?;
    let zoom_reset_item = MenuItemBuilder::new(if zh { "默认字号" } else { "Actual Size" })
        .id("zoom-reset")
        .accelerator("CmdOrCtrl+0")
        .build(app)?;

    let export_submenu = SubmenuBuilder::new(app, if zh { "导出 Markdown" } else { "Export Markdown" })
        .item(&export_pdf_item)
        .item(&export_html_item)
        .item(&export_png_item)
        .build()?;

    let app_submenu = SubmenuBuilder::new(app, "Wisp")
        .item(&PredefinedMenuItem::about(app, None, None)?)
        .separator()
        .item(&check_updates_item)
        .item(&settings_item)
        .separator()
        .item(&PredefinedMenuItem::services(app, None)?)
        .separator()
        .item(&PredefinedMenuItem::hide(app, None)?)
        .item(&PredefinedMenuItem::hide_others(app, None)?)
        .item(&PredefinedMenuItem::show_all(app, None)?)
        .separator()
        .item(&PredefinedMenuItem::quit(app, None)?)
        .build()?;

    let file_submenu = SubmenuBuilder::new(app, if zh { "文件" } else { "File" })
        .item(&new_tab_item)
        .item(&new_md_tab_item)
        .item(&open_file_item)
        .item(&open_folder_item)
        .item(&close_folder_item)
        .separator()
        .item(&save_item)
        .item(&save_as_item)
        .separator()
        .item(&export_submenu)
        .separator()
        .item(&close_tab_item)
        .build()?;

    let edit_submenu = SubmenuBuilder::new(app, if zh { "编辑" } else { "Edit" })
        .item(&PredefinedMenuItem::undo(app, None)?)
        .item(&PredefinedMenuItem::redo(app, None)?)
        .separator()
        .item(&PredefinedMenuItem::cut(app, None)?)
        .item(&PredefinedMenuItem::copy(app, None)?)
        .item(&PredefinedMenuItem::paste(app, None)?)
        .item(&PredefinedMenuItem::select_all(app, None)?)
        .separator()
        .item(&find_item)
        .item(&replace_item)
        .item(&find_in_folder_item)
        .build()?;

    let view_submenu = SubmenuBuilder::new(app, if zh { "视图" } else { "View" })
        .item(&toggle_sidebar_item)
        .separator()
        .item(&view_edit_item)
        .item(&view_split_item)
        .item(&view_preview_item)
        .item(&view_toggle_item)
        .separator()
        .item(&zoom_in_item)
        .item(&zoom_out_item)
        .item(&zoom_reset_item)
        .build()?;

    let window_submenu = SubmenuBuilder::new(app, if zh { "窗口" } else { "Window" })
        .item(&PredefinedMenuItem::minimize(app, None)?)
        .item(&PredefinedMenuItem::maximize(app, None)?)
        .separator()
        .item(&PredefinedMenuItem::close_window(app, None)?)
        .build()?;

    MenuBuilder::new(app)
        .items(&[
            &app_submenu,
            &file_submenu,
            &edit_submenu,
            &view_submenu,
            &window_submenu,
        ])
        .build()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_fs::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(StateFlags::all().difference(StateFlags::VISIBLE))
                .build(),
        )
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .manage(PendingOpenedPaths(Mutex::new(Vec::new())))
        .manage(Mutex::new(WatcherState::new()))
        .setup(|app| {
            let menu = build_app_menu(app.handle(), "zh")?;
            app.set_menu(menu)?;

            app.on_menu_event(|app_handle, event| {
                let action = event.id().as_ref().to_string();
                let _ = app_handle.emit("wisp://menu-action", action);
            });

            // Capture any CLI file paths passed at launch (useful in dev / non-macOS)
            let args: Vec<String> = std::env::args()
                .skip(1)
                .filter(|arg| !arg.starts_with('-') && Path::new(arg).exists())
                .collect();
            if !args.is_empty() {
                if let Ok(mut pending) = app.state::<PendingOpenedPaths>().0.lock() {
                    pending.extend(args);
                }
            }

            // Safety fallback: guarantee the window becomes visible even if frontend init lags
            let handle = app.handle().clone();
            std::thread::spawn(move || {
                std::thread::sleep(Duration::from_millis(650));
                if let Some(window) = handle.get_webview_window("main") {
                    let _ = window.show();
                }
            });

            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            read_text_file,
            write_text_file,
            write_binary_file,
            read_file_data_uri,
            is_directory,
            read_directory_tree,
            search_in_directory,
            watch_file,
            unwatch_file,
            take_pending_opened_paths,
            save_clipboard_image,
            save_image_bytes,
            copy_image_to_assets,
            open_external_url,
            print_window,
            set_menu_locale,
        ])
        .build(tauri::generate_context!())
        .expect("error while building Wisp");

    app.run(|app_handle, event| {
        #[cfg(target_os = "macos")]
        if let RunEvent::Opened { urls } = event {
            let paths: Vec<String> = urls
                .into_iter()
                .filter_map(|url| url.to_file_path().ok())
                .map(|p| p.to_string_lossy().into_owned())
                .collect();

            if !paths.is_empty() {
                if let Ok(mut pending) = app_handle.state::<PendingOpenedPaths>().0.lock() {
                    pending.extend(paths.clone());
                }
                let _ = app_handle.emit("wisp://open-paths", paths);
                if let Some(window) = app_handle.get_webview_window("main") {
                    let _ = window.show();
                    let _ = window.set_focus();
                }
            }
        }
    });
}
