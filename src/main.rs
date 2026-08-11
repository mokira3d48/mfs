use actix_web::{web, App, HttpResponse, HttpServer, middleware};
use mime_guess::from_path;
use rust_embed::Embed;
use serde::{Serialize, Deserialize};
use std::fs;
use std::path::{Path, PathBuf};

#[derive(Embed)]
#[folder = "staticfiles/"]
struct Asset;

async fn static_assets(path: web::Path<String>) -> HttpResponse {
    let tail = path.into_inner();
    let file = if tail.is_empty() || tail == "/" {
        "index.html".to_string()
    } else {
        tail
    };
    match Asset::get(&file) {
        Some(content) => HttpResponse::Ok()
            .content_type(from_path(&file).first_or_octet_stream().as_ref())
            .body(content.data.into_owned()),
        None => HttpResponse::NotFound().body("404 Not Found"),
    }
}

#[derive(Serialize)]
struct FsEntry {
    name: String,
    is_dir: bool,
    size: u64,
    children: Option<Vec<FsEntry>>,
}

#[derive(Serialize)]
struct SearchHit {
    name: String,
    is_dir: bool,
    size: u64,
    path: String,
}

const MAX_ENTRIES: usize = 20000;

fn scan_dir(path: &PathBuf, max_depth: u32, count: &mut usize) -> Option<Vec<FsEntry>> {
    if max_depth == 0 || *count >= MAX_ENTRIES {
        return None;
    }

    let entries = match fs::read_dir(path) {
        Ok(e) => e,
        Err(_) => return None,
    };

    let mut result: Vec<FsEntry> = Vec::new();

    for entry in entries.flatten() {
        if *count >= MAX_ENTRIES {
            break;
        }
        *count += 1;

        let file_type = entry.file_type().unwrap();
        let name = entry.file_name().to_string_lossy().to_string();
        let is_dir = file_type.is_dir();
        let size = if is_dir {
            0
        } else {
            entry.metadata().map(|m| m.len()).unwrap_or(0)
        };

        let children = if is_dir {
            scan_dir(&entry.path(), max_depth - 1, count)
        } else {
            None
        };

        result.push(FsEntry {
            name,
            is_dir,
            size,
            children,
        });
    }

    result.sort_by(|a, b| {
        if a.is_dir != b.is_dir {
            b.is_dir.cmp(&a.is_dir)
        } else {
            a.name.to_lowercase().cmp(&b.name.to_lowercase())
        }
    });

    Some(result)
}

fn search_dir(root: &Path, dir: &Path, q: &str, hits: &mut Vec<SearchHit>, depth: u32, visited: &mut usize) {
    if depth > 32 || *visited >= 50000 || hits.len() >= 500 {
        return;
    }
    let Ok(entries) = fs::read_dir(dir) else { return; };
    for entry in entries.flatten() {
        if *visited >= 50000 || hits.len() >= 500 {
            return;
        }
        *visited += 1;
        let Ok(file_type) = entry.file_type() else { continue; };
        let name = entry.file_name().to_string_lossy().to_string();
        let is_dir = file_type.is_dir();
        if name.to_lowercase().contains(q) {
            let rel = entry
                .path()
                .strip_prefix(root)
                .unwrap_or(entry.path().as_path())
                .to_string_lossy()
                .to_string();
            let size = if is_dir {
                0
            } else {
                entry.metadata().map(|m| m.len()).unwrap_or(0)
            };
            hits.push(SearchHit {
                name,
                is_dir,
                size,
                path: rel,
            });
        }
        if is_dir {
            search_dir(root, &entry.path(), q, hits, depth + 1, visited);
        }
    }
}

fn resolve_safe_path(root: &Path, query_path: &str) -> Result<PathBuf, String> {
    let resolved = root.join(query_path);
    let canonical = resolved.canonicalize().map_err(|_| "Invalid path".to_string())?;

    if !canonical.starts_with(root) {
        return Err("Access denied".to_string());
    }

    Ok(canonical)
}

#[derive(Deserialize)]
struct FilePayload {
    content: String,
}

struct AppState {
    root: PathBuf,
}

async fn api_file_get(data: web::Data<AppState>, query: web::Query<std::collections::HashMap<String, String>>) -> HttpResponse {
    let path_str = query.get("path").map(|s| s.as_str()).unwrap_or("");
    let path = match resolve_safe_path(&data.root, path_str) {
        Ok(p) => p,
        Err(e) => return HttpResponse::BadRequest().json(serde_json::json!({"error": e})),
    };
    if !path.is_file() {
        return HttpResponse::BadRequest().json(serde_json::json!({"error": "Not a file"}));
    }
    match fs::read_to_string(&path) {
        Ok(content) => HttpResponse::Ok().json(serde_json::json!({
            "path": path.to_string_lossy(),
            "content": content,
            "size": content.len(),
        })),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({"error": e.to_string()})),
    }
}

async fn api_file_save(
    data: web::Data<AppState>,
    query: web::Query<std::collections::HashMap<String, String>>,
    body: web::Json<FilePayload>,
) -> HttpResponse {
    let path_str = query.get("path").map(|s| s.as_str()).unwrap_or("");
    let path = match resolve_safe_path(&data.root, path_str) {
        Ok(p) => p,
        Err(e) => return HttpResponse::BadRequest().json(serde_json::json!({"error": e})),
    };
    if !path.is_file() {
        return HttpResponse::BadRequest().json(serde_json::json!({"error": "Not a file"}));
    }
    match fs::write(&path, &body.content) {
        Ok(()) => HttpResponse::Ok().json(serde_json::json!({"ok": true})),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({"error": e.to_string()})),
    }
}

async fn api_media(data: web::Data<AppState>, query: web::Query<std::collections::HashMap<String, String>>) -> HttpResponse {
    let path_str = query.get("path").map(|s| s.as_str()).unwrap_or("");
    let path = match resolve_safe_path(&data.root, path_str) {
        Ok(p) => p,
        Err(e) => return HttpResponse::BadRequest().json(serde_json::json!({"error": e})),
    };
    if !path.is_file() {
        return HttpResponse::BadRequest().json(serde_json::json!({"error": "Not a file"}));
    }
    let mime = match path.extension().and_then(|e| e.to_str()) {
        Some("png") => "image/png",
        Some("jpg") | Some("jpeg") => "image/jpeg",
        Some("gif") => "image/gif",
        Some("svg") => "image/svg+xml",
        Some("ico") => "image/x-icon",
        Some("webp") => "image/webp",
        Some("bmp") => "image/bmp",
        _ => "application/octet-stream",
    };
    match fs::read(&path) {
        Ok(data) => HttpResponse::Ok().content_type(mime).body(data),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({"error": e.to_string()})),
    }
}

async fn api_download(
    data: web::Data<AppState>,
    query: web::Query<std::collections::HashMap<String, String>>,
) -> HttpResponse {
    let path_str = query.get("path").map(|s| s.as_str()).unwrap_or("");
    let path = match resolve_safe_path(&data.root, path_str) {
        Ok(p) => p,
        Err(e) => return HttpResponse::BadRequest().json(serde_json::json!({"error": e})),
    };
    if !path.is_file() {
        return HttpResponse::BadRequest().json(serde_json::json!({"error": "Not a file"}));
    }
    let filename = path
        .file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "download".to_string());
    let mime = from_path(&path).first_or_octet_stream();
    match fs::read(&path) {
        Ok(data) => HttpResponse::Ok()
            .content_type(mime.as_ref())
            .append_header(("Content-Disposition", format!("attachment; filename=\"{}\"", filename)))
            .body(data),
        Err(e) => HttpResponse::InternalServerError().json(serde_json::json!({"error": e.to_string()})),
    }
}

async fn api_fs(data: web::Data<AppState>, query: web::Query<std::collections::HashMap<String, String>>) -> HttpResponse {
    let path_str = query.get("path").map(|s| s.as_str()).unwrap_or(".");
    let depth_str = query.get("depth").map(|s| s.as_str()).unwrap_or("8");
    let max_depth: u32 = depth_str.parse().unwrap_or(8).min(32);

    let path = match resolve_safe_path(&data.root, path_str) {
        Ok(p) => p,
        Err(e) => {
            return HttpResponse::BadRequest().json(serde_json::json!({"error": e}));
        }
    };

    if !path.is_dir() {
        return HttpResponse::BadRequest().json(serde_json::json!({"error": "Not a directory"}));
    }

    let mut count: usize = 0;
    let entries = scan_dir(&path, max_depth, &mut count);
    let relative = path.strip_prefix(&data.root).unwrap_or(&path);

    HttpResponse::Ok().json(serde_json::json!({
        "path": relative.to_string_lossy(),
        "entries": entries,
    }))
}

async fn api_root(data: web::Data<AppState>) -> HttpResponse {
    HttpResponse::Ok().json(serde_json::json!({
        "root": data.root.to_string_lossy(),
    }))
}

async fn api_search(data: web::Data<AppState>, query: web::Query<std::collections::HashMap<String, String>>) -> HttpResponse {
    let q = query
        .get("q")
        .map(|s| s.as_str())
        .unwrap_or("")
        .to_lowercase();
    if q.trim().is_empty() {
        return HttpResponse::Ok().json(serde_json::json!({"hits": []}));
    }

    let mut hits: Vec<SearchHit> = Vec::new();
    let mut visited: usize = 0;
    search_dir(&data.root, &data.root, &q, &mut hits, 0, &mut visited);

    HttpResponse::Ok().json(serde_json::json!({"hits": hits}))
}

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    let host = std::env::var("HOST").unwrap_or_else(|_| "0.0.0.0".into());
    let port: u16 = std::env::var("PORT")
        .unwrap_or_else(|_| "8080".into())
        .parse()
        .expect("PORT must be a valid number");

    let root_arg = std::env::args().nth(1).unwrap_or_else(|| ".".into());
    let root = PathBuf::from(root_arg)
        .canonicalize()
        .expect("Invalid root directory");
    if !root.is_dir() {
        eprintln!("Not a directory: {}", root.display());
        std::process::exit(1);
    }
    println!("Root: {}", root.display());
    println!("Server: http://{}:{}", host, port);

    let state = web::Data::new(AppState { root });

    HttpServer::new(move || {
        App::new()
            .app_data(state.clone())
            .wrap(middleware::Logger::default())
            .route("/api/fs", web::get().to(api_fs))
            .route("/api/root", web::get().to(api_root))
            .route("/api/search", web::get().to(api_search))
            .route("/api/file", web::get().to(api_file_get))
            .route("/api/file", web::post().to(api_file_save))
            .route("/api/media", web::get().to(api_media))
            .route("/api/download", web::get().to(api_download))
            .route("/{tail:.*}", web::get().to(static_assets))
    })
    .bind((host.as_str(), port))?
    .run()
    .await
}
// this is a rutst cd
