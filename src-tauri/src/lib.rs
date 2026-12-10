use serde::Serialize;
use std::collections::BTreeMap;
use std::fs::{self, File};
use std::io::{BufReader, Read};
use std::path::{Component, Path, PathBuf};
use std::time::UNIX_EPOCH;
use tauri::ipc::Response;
use walkdir::WalkDir;
use zip::ZipArchive;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiscoveredMangaEntry {
    pub id: String,
    pub title_raw: String,
    pub source_type: String,
    pub source_path: String,
    pub page_entries: Vec<String>,
    pub modified_ms: u64,
}

fn is_image_ext(path: &str) -> bool {
    let lower = path.to_lowercase();
    lower.ends_with(".jpg")
        || lower.ends_with(".jpeg")
        || lower.ends_with(".png")
        || lower.ends_with(".webp")
        || lower.ends_with(".gif")
        || lower.ends_with(".avif")
        || lower.ends_with(".bmp")
}

fn is_archive_ext(path: &str) -> bool {
    let lower = path.to_lowercase();
    lower.ends_with(".zip") || lower.ends_with(".cbz")
}

fn is_hidden_or_junk(name: &str) -> bool {
    name.starts_with('.') || name.contains("__MACOSX")
}

fn get_modified_ms(path: &Path) -> u64 {
    path.metadata()
        .and_then(|m| m.modified())
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

fn resolve_exe_data_dir() -> Result<PathBuf, String> {
    let exe_path = std::env::current_exe().map_err(|e| format!("Failed to locate exe: {}", e))?;
    let exe_dir = exe_path
        .parent()
        .ok_or_else(|| "Failed to locate exe directory".to_string())?;
    let stem = exe_path
        .file_stem()
        .and_then(|s| s.to_str())
        .unwrap_or("mangafilterpro");

    let lower = stem.to_ascii_lowercase();
    if lower == "mangafilterpro" || lower == "mangafilterpro-portable" {
        Ok(exe_dir.join("data"))
    } else {
        let safe_stem: String = stem
            .chars()
            .map(|c| if c.is_ascii_alphanumeric() || c == '-' || c == '_' { c } else { '_' })
            .collect();
        Ok(exe_dir.join(format!("data_{}", safe_stem)))
    }
}

fn sanitize_safe_filename(name: &str) -> Result<String, String> {
    let trimmed = name.trim();
    if trimmed.is_empty()
        || trimmed.contains("..")
        || trimmed.contains('/')
        || trimmed.contains('\\')
    {
        return Err("Invalid filename".to_string());
    }
    Ok(trimmed.to_string())
}

#[tauri::command]
fn ensure_data_dirs() -> Result<String, String> {
    let data_dir = resolve_exe_data_dir()?;
    let covers_dir = data_dir.join("covers");
    fs::create_dir_all(&covers_dir).map_err(|e| format!("Failed creating data/covers: {}", e))?;
    Ok(data_dir.to_string_lossy().to_string())
}

#[tauri::command]
async fn save_manga_data_json(records_json: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let data_dir = resolve_exe_data_dir()?;
        fs::create_dir_all(&data_dir).map_err(|e| format!("Failed creating data dir: {}", e))?;
        let json_path = data_dir.join("manga_library.json");
        fs::write(&json_path, records_json.as_bytes())
            .map_err(|e| format!("Failed writing manga_library.json: {}", e))?;
        Ok(json_path.to_string_lossy().to_string())
    })
    .await
    .map_err(|e| format!("Task failed: {}", e))?
}

#[tauri::command]
async fn load_manga_data_json() -> Result<Option<String>, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let data_dir = resolve_exe_data_dir()?;
        let json_path = data_dir.join("manga_library.json");
        if !json_path.exists() {
            return Ok(None);
        }
        let content = fs::read_to_string(&json_path)
            .map_err(|e| format!("Failed reading manga_library.json: {}", e))?;
        Ok(Some(content))
    })
    .await
    .map_err(|e| format!("Task failed: {}", e))?
}

#[tauri::command]
async fn save_cover_webp(cover_filename: String, webp_bytes: Vec<u8>) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let safe_name = sanitize_safe_filename(&cover_filename)?;
        let covers_dir = resolve_exe_data_dir()?.join("covers");
        fs::create_dir_all(&covers_dir).map_err(|e| format!("Failed creating covers dir: {}", e))?;
        let cover_path = covers_dir.join(safe_name);
        fs::write(&cover_path, &webp_bytes)
            .map_err(|e| format!("Failed writing cover webp: {}", e))?;
        Ok(cover_path.to_string_lossy().to_string())
    })
    .await
    .map_err(|e| format!("Task failed: {}", e))?
}

#[tauri::command]
async fn read_cover_webp(cover_filename: String) -> Result<Response, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let safe_name = sanitize_safe_filename(&cover_filename)?;
        let cover_path = resolve_exe_data_dir()?.join("covers").join(safe_name);
        let bytes = fs::read(&cover_path).map_err(|e| format!("Failed reading cover webp: {}", e))?;
        Ok(Response::new(bytes))
    })
    .await
    .map_err(|e| format!("Task failed: {}", e))?
}

#[tauri::command]
async fn delete_cover_webp(cover_filename: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let safe_name = sanitize_safe_filename(&cover_filename)?;
        let cover_path = resolve_exe_data_dir()?.join("covers").join(safe_name);
        if cover_path.exists() {
            fs::remove_file(&cover_path).map_err(|e| format!("Failed deleting cover webp: {}", e))?;
        }
        Ok(())
    })
    .await
    .map_err(|e| format!("Task failed: {}", e))?
}

#[tauri::command]
async fn clear_all_data_dir() -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let data_dir = resolve_exe_data_dir()?;
        let json_path = data_dir.join("manga_library.json");
        if json_path.exists() {
            let _ = fs::remove_file(&json_path);
        }
        let covers_dir = data_dir.join("covers");
        if covers_dir.exists() {
            let _ = fs::remove_dir_all(&covers_dir);
        }
        fs::create_dir_all(&covers_dir)
            .map_err(|e| format!("Failed recreating data/covers: {}", e))?;
        Ok(())
    })
    .await
    .map_err(|e| format!("Task failed: {}", e))?
}

#[tauri::command]
async fn write_export_zip(dest_path: String, zip_bytes: Vec<u8>) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        fs::write(&dest_path, &zip_bytes).map_err(|e| format!("Failed exporting zip: {}", e))
    })
    .await
    .map_err(|e| format!("Task failed: {}", e))?
}

fn scan_archive_internal(archive_path: &Path) -> Option<DiscoveredMangaEntry> {
    let file = File::open(archive_path).ok()?;
    let reader = BufReader::new(file);
    let archive = ZipArchive::new(reader).ok()?;
    let mut pages = Vec::new();

    for name in archive.file_names() {
        if name.ends_with('/') {
            continue;
        }
        let base = name.rsplit('/').next().unwrap_or(name);
        if !is_hidden_or_junk(name) && !base.starts_with('.') && is_image_ext(base) {
            pages.push(name.to_string());
        }
    }

    if pages.is_empty() {
        return None;
    }

    let path_str = archive_path.to_string_lossy().to_string();
    let title_raw = archive_path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| "Archive".to_string());

    Some(DiscoveredMangaEntry {
        id: format!("arch_{}", path_str),
        title_raw,
        source_type: "archive".to_string(),
        source_path: path_str,
        page_entries: pages,
        modified_ms: get_modified_ms(archive_path),
    })
}

fn scan_manga_path_blocking(path: String) -> Result<Vec<DiscoveredMangaEntry>, String> {
    let root = PathBuf::from(&path);
    if !root.exists() {
        return Err(format!("Path does not exist: {}", path));
    }

    if root.is_file() {
        let mut single = Vec::new();
        if is_archive_ext(&path) {
            if let Some(entry) = scan_archive_internal(&root) {
                single.push(entry);
            }
        }
        return Ok(single);
    }

    let mut folder_images: BTreeMap<PathBuf, Vec<String>> = BTreeMap::new();
    let mut archive_paths: Vec<PathBuf> = Vec::new();

    for entry in WalkDir::new(&root)
        .follow_links(true)
        .into_iter()
        .filter_entry(|e| {
            let name = e.file_name().to_string_lossy();
            !is_hidden_or_junk(&name)
        })
        .flatten()
    {
        let p = entry.path();
        if p.is_file() {
            let file_name = entry.file_name().to_string_lossy().to_string();
            if is_image_ext(&file_name) {
                if let Some(parent) = p.parent() {
                    folder_images
                        .entry(parent.to_path_buf())
                        .or_default()
                        .push(file_name);
                }
            } else if is_archive_ext(&file_name) {
                archive_paths.push(p.to_path_buf());
            }
        }
    }

    let mut results = Vec::new();

    // Parallelize archive central directory scanning across up to 6 worker threads
    if !archive_paths.is_empty() {
        let worker_count = archive_paths.len().min(6);
        let chunk_size = (archive_paths.len() + worker_count - 1) / worker_count;
        let partial_batches: Vec<Vec<DiscoveredMangaEntry>> = std::thread::scope(|s| {
            let handles: Vec<_> = archive_paths
                .chunks(chunk_size)
                .map(|chunk| {
                    s.spawn(move || {
                        let mut batch = Vec::with_capacity(chunk.len());
                        for p in chunk {
                            if let Some(entry) = scan_archive_internal(p) {
                                batch.push(entry);
                            }
                        }
                        batch
                    })
                })
                .collect();
            handles
                .into_iter()
                .filter_map(|h| h.join().ok())
                .collect()
        });
        for batch in partial_batches {
            results.extend(batch);
        }
    }

    for (dir_path, pages) in folder_images {
        if pages.is_empty() {
            continue;
        }
        let dir_str = dir_path.to_string_lossy().to_string();
        let title_raw = dir_path
            .file_name()
            .map(|n| n.to_string_lossy().to_string())
            .unwrap_or_else(|| dir_str.clone());

        results.push(DiscoveredMangaEntry {
            id: format!("dir_{}", dir_str),
            title_raw,
            source_type: "folder".to_string(),
            source_path: dir_str,
            page_entries: pages,
            modified_ms: get_modified_ms(&dir_path),
        });
    }

    Ok(results)
}

#[tauri::command]
async fn scan_manga_path(path: String) -> Result<Vec<DiscoveredMangaEntry>, String> {
    tauri::async_runtime::spawn_blocking(move || scan_manga_path_blocking(path))
        .await
        .map_err(|e| format!("Scan task failed: {}", e))?
}

fn scan_nested_archive_pages(rel_archive: &str, archive_path: &Path) -> Vec<String> {
    let Ok(file) = File::open(archive_path) else {
        return Vec::new();
    };
    let reader = BufReader::new(file);
    let Ok(archive) = ZipArchive::new(reader) else {
        return Vec::new();
    };
    let mut pages = Vec::new();
    for name in archive.file_names() {
        if name.ends_with('/') {
            continue;
        }
        let base = name.rsplit('/').next().unwrap_or(name);
        if !is_hidden_or_junk(name) && !base.starts_with('.') && is_image_ext(base) {
            pages.push(format!("{}::{}", rel_archive, name));
        }
    }
    pages
}

fn scan_folder_as_single_card_blocking(path: String) -> Result<Option<DiscoveredMangaEntry>, String> {
    let root = PathBuf::from(&path);
    if !root.exists() {
        return Err(format!("Path does not exist: {}", path));
    }
    if !root.is_dir() {
        return Ok(None);
    }

    let mut pages: Vec<String> = Vec::new();
    let mut archive_files: Vec<(String, PathBuf)> = Vec::new();

    for entry in WalkDir::new(&root)
        .follow_links(true)
        .into_iter()
        .filter_entry(|e| {
            let name = e.file_name().to_string_lossy();
            !is_hidden_or_junk(&name)
        })
        .flatten()
    {
        let p = entry.path();
        if p.is_file() {
            let file_name = entry.file_name().to_string_lossy().to_string();
            if let Ok(rel) = p.strip_prefix(&root) {
                let rel_str = rel.to_string_lossy().replace('\\', "/");
                if rel_str.is_empty() {
                    continue;
                }
                if is_image_ext(&file_name) {
                    pages.push(rel_str);
                } else if is_archive_ext(&file_name) {
                    archive_files.push((rel_str, p.to_path_buf()));
                }
            }
        }
    }

    if !archive_files.is_empty() {
        let worker_count = archive_files.len().min(6);
        let chunk_size = (archive_files.len() + worker_count - 1) / worker_count;
        let partial_batches: Vec<Vec<String>> = std::thread::scope(|s| {
            let handles: Vec<_> = archive_files
                .chunks(chunk_size)
                .map(|chunk| {
                    s.spawn(move || {
                        let mut batch = Vec::new();
                        for (rel_arch, arch_path) in chunk {
                            batch.extend(scan_nested_archive_pages(rel_arch, arch_path));
                        }
                        batch
                    })
                })
                .collect();
            handles
                .into_iter()
                .filter_map(|h| h.join().ok())
                .collect()
        });
        for batch in partial_batches {
            pages.extend(batch);
        }
    }

    if pages.is_empty() {
        return Ok(None);
    }

    let dir_str = root.to_string_lossy().to_string();
    let title_raw = root
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| dir_str.clone());

    Ok(Some(DiscoveredMangaEntry {
        id: format!("dir_card_{}", dir_str),
        title_raw,
        source_type: "folder".to_string(),
        source_path: dir_str,
        page_entries: pages,
        modified_ms: get_modified_ms(&root),
    }))
}

#[tauri::command]
async fn scan_folder_as_single_card(path: String) -> Result<Option<DiscoveredMangaEntry>, String> {
    tauri::async_runtime::spawn_blocking(move || scan_folder_as_single_card_blocking(path))
        .await
        .map_err(|e| format!("Scan single card task failed: {}", e))?
}

#[tauri::command]
async fn open_manga_folder(source_type: String, source_path: String) -> Result<(), String> {
    if source_type == "demo" || source_path.trim().is_empty() {
        return Err("示例演示漫画没有本地磁盘文件夹".to_string());
    }

    tauri::async_runtime::spawn_blocking(move || {
        let target = PathBuf::from(&source_path);
        if !target.exists() {
            if let Some(parent) = target.parent() {
                if !parent.exists() {
                    return Err("本地文件或文件夹不存在，可能已被移动或删除".to_string());
                }
                #[cfg(target_os = "windows")]
                {
                    std::process::Command::new("explorer")
                        .arg(parent)
                        .spawn()
                        .map_err(|e| format!("无法打开资源管理器: {}", e))?;
                    return Ok(());
                }
                #[cfg(target_os = "macos")]
                {
                    std::process::Command::new("open")
                        .arg(parent)
                        .spawn()
                        .map_err(|e| format!("无法打开访达: {}", e))?;
                    return Ok(());
                }
                #[cfg(all(unix, not(target_os = "macos")))]
                {
                    std::process::Command::new("xdg-open")
                        .arg(parent)
                        .spawn()
                        .map_err(|e| format!("无法打开文件管理器: {}", e))?;
                    return Ok(());
                }
            }
            return Err("本地文件或文件夹不存在，可能已被移动或删除".to_string());
        }

        #[cfg(target_os = "windows")]
        {
            use std::os::windows::process::CommandExt;
            if target.is_file() || source_type == "archive" {
                let sanitized = target.to_string_lossy().replace('"', "");
                std::process::Command::new("explorer")
                    .raw_arg(format!("/select,\"{}\"", sanitized))
                    .spawn()
                    .map_err(|e| format!("无法打开资源管理器: {}", e))?;
            } else {
                std::process::Command::new("explorer")
                    .arg(&target)
                    .spawn()
                    .map_err(|e| format!("无法打开资源管理器: {}", e))?;
            }
            Ok(())
        }

        #[cfg(target_os = "macos")]
        {
            if target.is_file() || source_type == "archive" {
                std::process::Command::new("open")
                    .arg("-R")
                    .arg(&target)
                    .spawn()
                    .map_err(|e| format!("无法打开访达: {}", e))?;
            } else {
                std::process::Command::new("open")
                    .arg(&target)
                    .spawn()
                    .map_err(|e| format!("无法打开访达: {}", e))?;
            }
            Ok(())
        }

        #[cfg(all(unix, not(target_os = "macos")))]
        {
            let dir_to_open = if target.is_file() {
                target.parent().unwrap_or(&target)
            } else {
                target.as_path()
            };
            std::process::Command::new("xdg-open")
                .arg(dir_to_open)
                .spawn()
                .map_err(|e| format!("无法打开文件管理器: {}", e))?;
            Ok(())
        }
    })
    .await
    .map_err(|e| format!("Open folder task failed: {}", e))?
}

#[tauri::command]
async fn read_manga_page(
    source_type: String,
    base_path: String,
    entry_path: String,
) -> Result<Response, String> {
    tauri::async_runtime::spawn_blocking(move || {
        if source_type == "folder" {
            if let Some((arch_rel, inner_entry)) = entry_path.split_once("::") {
                if is_archive_ext(arch_rel) {
                    let rel_arch = Path::new(arch_rel);
                    for comp in rel_arch.components() {
                        if matches!(comp, Component::ParentDir | Component::RootDir | Component::Prefix(_)) {
                            return Err("Invalid archive entry path".to_string());
                        }
                    }
                    let full_arch_path = Path::new(&base_path).join(rel_arch);
                    if full_arch_path.is_file() {
                        let file = File::open(&full_arch_path)
                            .map_err(|e| format!("Open nested archive error: {}", e))?;
                        let reader = BufReader::new(file);
                        let mut archive = ZipArchive::new(reader)
                            .map_err(|e| format!("Nested zip parse error: {}", e))?;
                        let mut entry = archive
                            .by_name(inner_entry)
                            .map_err(|e| format!("Nested zip entry not found: {}", e))?;
                        let mut buf = Vec::with_capacity(entry.size() as usize);
                        entry
                            .read_to_end(&mut buf)
                            .map_err(|e| format!("Read nested zip entry error: {}", e))?;
                        return Ok(Response::new(buf));
                    }
                }
            }

            let rel = Path::new(&entry_path);
            for comp in rel.components() {
                if matches!(comp, Component::ParentDir | Component::RootDir | Component::Prefix(_)) {
                    return Err("Invalid entry path".to_string());
                }
            }
            let full_path = Path::new(&base_path).join(rel);
            let bytes = fs::read(&full_path).map_err(|e| format!("Read error: {}", e))?;
            return Ok(Response::new(bytes));
        }

        if source_type == "archive" {
            let file = File::open(&base_path).map_err(|e| format!("Open archive error: {}", e))?;
            let reader = BufReader::new(file);
            let mut archive = ZipArchive::new(reader).map_err(|e| format!("Zip parse error: {}", e))?;
            let mut entry = archive
                .by_name(&entry_path)
                .map_err(|e| format!("Entry not found: {}", e))?;
            let mut buf = Vec::with_capacity(entry.size() as usize);
            entry
                .read_to_end(&mut buf)
                .map_err(|e| format!("Read entry error: {}", e))?;
            return Ok(Response::new(buf));
        }

        Err("Unsupported source type".to_string())
    })
    .await
    .map_err(|e| format!("Read page task failed: {}", e))?
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            ensure_data_dirs,
            save_manga_data_json,
            load_manga_data_json,
            save_cover_webp,
            read_cover_webp,
            delete_cover_webp,
            clear_all_data_dir,
            write_export_zip,
            scan_manga_path,
            scan_folder_as_single_card,
            open_manga_folder,
            read_manga_page
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
