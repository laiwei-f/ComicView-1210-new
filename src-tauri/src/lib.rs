use serde::Serialize;
use std::collections::BTreeMap;
use std::fs::{self, File};
use std::io::Read;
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
    Ok(exe_dir.join("data"))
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
fn save_manga_data_json(records_json: String) -> Result<String, String> {
    let data_dir = resolve_exe_data_dir()?;
    fs::create_dir_all(&data_dir).map_err(|e| format!("Failed creating data dir: {}", e))?;
    let json_path = data_dir.join("manga_library.json");
    fs::write(&json_path, records_json.as_bytes())
        .map_err(|e| format!("Failed writing manga_library.json: {}", e))?;
    Ok(json_path.to_string_lossy().to_string())
}

#[tauri::command]
fn load_manga_data_json() -> Result<Option<String>, String> {
    let data_dir = resolve_exe_data_dir()?;
    let json_path = data_dir.join("manga_library.json");
    if !json_path.exists() {
        return Ok(None);
    }
    let content =
        fs::read_to_string(&json_path).map_err(|e| format!("Failed reading manga_library.json: {}", e))?;
    Ok(Some(content))
}

#[tauri::command]
fn save_cover_webp(cover_filename: String, webp_bytes: Vec<u8>) -> Result<String, String> {
    let safe_name = sanitize_safe_filename(&cover_filename)?;
    let covers_dir = resolve_exe_data_dir()?.join("covers");
    fs::create_dir_all(&covers_dir).map_err(|e| format!("Failed creating covers dir: {}", e))?;
    let cover_path = covers_dir.join(safe_name);
    fs::write(&cover_path, &webp_bytes).map_err(|e| format!("Failed writing cover webp: {}", e))?;
    Ok(cover_path.to_string_lossy().to_string())
}

#[tauri::command]
fn read_cover_webp(cover_filename: String) -> Result<Response, String> {
    let safe_name = sanitize_safe_filename(&cover_filename)?;
    let cover_path = resolve_exe_data_dir()?.join("covers").join(safe_name);
    let bytes = fs::read(&cover_path).map_err(|e| format!("Failed reading cover webp: {}", e))?;
    Ok(Response::new(bytes))
}

#[tauri::command]
fn delete_cover_webp(cover_filename: String) -> Result<(), String> {
    let safe_name = sanitize_safe_filename(&cover_filename)?;
    let cover_path = resolve_exe_data_dir()?.join("covers").join(safe_name);
    if cover_path.exists() {
        fs::remove_file(&cover_path).map_err(|e| format!("Failed deleting cover webp: {}", e))?;
    }
    Ok(())
}

#[tauri::command]
fn clear_all_data_dir() -> Result<(), String> {
    let data_dir = resolve_exe_data_dir()?;
    let json_path = data_dir.join("manga_library.json");
    if json_path.exists() {
        let _ = fs::remove_file(&json_path);
    }
    let covers_dir = data_dir.join("covers");
    if covers_dir.exists() {
        let _ = fs::remove_dir_all(&covers_dir);
    }
    fs::create_dir_all(&covers_dir).map_err(|e| format!("Failed recreating data/covers: {}", e))?;
    Ok(())
}

#[tauri::command]
fn write_export_zip(dest_path: String, zip_bytes: Vec<u8>) -> Result<(), String> {
    fs::write(&dest_path, &zip_bytes).map_err(|e| format!("Failed exporting zip: {}", e))
}

fn scan_archive_internal(archive_path: &Path) -> Option<DiscoveredMangaEntry> {
    let file = File::open(archive_path).ok()?;
    let mut archive = ZipArchive::new(file).ok()?;
    let mut pages = Vec::new();

    for i in 0..archive.len() {
        if let Ok(entry) = archive.by_index(i) {
            if entry.is_dir() {
                continue;
            }
            let name = entry.name().to_string();
            let base = name.rsplit('/').next().unwrap_or(&name);
            if !is_hidden_or_junk(&name) && !base.starts_with('.') && is_image_ext(base) {
                pages.push(name);
            }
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

#[tauri::command]
fn scan_manga_path(path: String) -> Result<Vec<DiscoveredMangaEntry>, String> {
    let root = PathBuf::from(&path);
    if !root.exists() {
        return Err(format!("Path does not exist: {}", path));
    }

    let mut results = Vec::new();

    if root.is_file() {
        if is_archive_ext(&path) {
            if let Some(entry) = scan_archive_internal(&root) {
                results.push(entry);
            }
        }
        return Ok(results);
    }

    let mut folder_images: BTreeMap<PathBuf, Vec<String>> = BTreeMap::new();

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
                if let Some(arch) = scan_archive_internal(p) {
                    results.push(arch);
                }
            }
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
fn read_manga_page(source_type: String, base_path: String, entry_path: String) -> Result<Response, String> {
    if source_type == "folder" {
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
        let mut archive = ZipArchive::new(file).map_err(|e| format!("Zip parse error: {}", e))?;
        let mut entry = archive
            .by_name(&entry_path)
            .map_err(|e| format!("Entry not found: {}", e))?;
        let mut buf = Vec::with_capacity(entry.size() as usize);
        entry.read_to_end(&mut buf).map_err(|e| format!("Read entry error: {}", e))?;
        return Ok(Response::new(buf));
    }

    Err("Unsupported source type".to_string())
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
            read_manga_page
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
