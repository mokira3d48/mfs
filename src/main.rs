use actix_web::{web, App, HttpResponse, HttpServer, middleware};
use futures::stream::unfold;
use mime_guess::from_path;
use rust_embed::Embed;
use serde::{Serialize, Deserialize};
use std::collections::HashMap;
use std::fs;
use std::io::{Seek, SeekFrom, Write};
use std::net::IpAddr;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use tempfile::NamedTempFile;
use tokio::io::AsyncReadExt;
use zip::write::SimpleFileOptions;
use zip::{CompressionMethod, ZipWriter};

const MAX_JOBS: usize = 10;
static ZIP_SEQ: AtomicU64 = AtomicU64::new(0);

const ZIP_CHUNK: u64 = 64 * 1024;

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

enum ZipState {
    Running,
    Done { file: NamedTempFile, len: u64 },
    Failed(String),
}

struct ZipJob {
    dirname: String,
    total: usize,
    done: usize,
    cancelled: bool,
    state: ZipState,
}

struct AppState {
    root: PathBuf,
    jobs: Mutex<HashMap<String, Arc<Mutex<ZipJob>>>>,
}

fn new_job_id() -> String {
    let nanos = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .map(|d| d.as_nanos())
        .unwrap_or(0);
    format!("{:x}{:x}", nanos, ZIP_SEQ.fetch_add(1, Ordering::Relaxed))
}

fn safe_dirname(path: &Path) -> String {
    path.file_name()
        .map(|s| s.to_string_lossy().to_string())
        .unwrap_or_else(|| "download".to_string())
        .replace('"', "'")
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

fn zip_err(e: zip::result::ZipError) -> std::io::Error {
    std::io::Error::new(std::io::ErrorKind::Other, e.to_string())
}

fn add_dir_to_zip<W: Write + Seek>(
    zw: &mut ZipWriter<W>,
    dir: &Path,
    prefix: &str,
    depth: u32,
    count: &mut usize,
) -> std::io::Result<()> {
    if depth > 32 || *count >= MAX_ENTRIES {
        return Err(std::io::Error::new(
            std::io::ErrorKind::Other,
            "Directory too large to archive",
        ));
    }
    let entries = match fs::read_dir(dir) {
        Ok(e) => e,
        Err(_) => return Ok(()),
    };
    for entry in entries.flatten() {
        if *count >= MAX_ENTRIES {
            return Err(std::io::Error::new(
                std::io::ErrorKind::Other,
                "Directory too large to archive",
            ));
        }
        *count += 1;
        let file_type = match entry.file_type() {
            Ok(t) => t,
            Err(_) => continue,
        };
        if file_type.is_symlink() {
            continue;
        }
        let name = entry.file_name().to_string_lossy().to_string();
        let rel = if prefix.is_empty() {
            name.clone()
        } else {
            format!("{}/{}", prefix, name)
        };
        let path = entry.path();
        let opts = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
        if file_type.is_dir() {
            zw.add_directory(format!("{}/", rel), opts)
                .map_err(zip_err)?;
            add_dir_to_zip(zw, &path, &rel, depth + 1, count)?;
        } else if file_type.is_file() {
            match fs::File::open(&path) {
                Ok(mut f) => {
                    zw.start_file(&rel, opts).map_err(zip_err)?;
                    std::io::copy(&mut f, zw)?;
                }
                Err(_) => continue,
            }
        }
    }
    Ok(())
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

    if path.is_dir() {
        let dirname = path
            .file_name()
            .map(|s| s.to_string_lossy().to_string())
            .unwrap_or_else(|| "download".to_string())
            .replace('"', "'");
        let target = path.clone();
        let tdirname = dirname.clone();

        let result = web::block(move || -> std::io::Result<(std::fs::File, u64)> {
            let mut tmp = tempfile::tempfile()?;
            {
                let mut zw = ZipWriter::new(&mut tmp);
                let opts = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
                zw.add_directory(format!("{}/", tdirname), opts)
                    .map_err(zip_err)?;
                let mut count: usize = 0;
                add_dir_to_zip(&mut zw, &target, &tdirname, 0, &mut count)?;
                zw.finish().map_err(zip_err)?;
            }
            let len = tmp.seek(SeekFrom::End(0))?;
            tmp.seek(SeekFrom::Start(0))?;
            Ok((tmp, len))
        })
        .await;

        let (tmp, len) = match result {
            Ok(Ok(r)) => r,
            Ok(Err(e)) => {
                return HttpResponse::InternalServerError().json(serde_json::json!({"error": e.to_string()}));
            }
            Err(_) => {
                return HttpResponse::InternalServerError().json(serde_json::json!({"error": "Archive task cancelled"}));
            }
        };

        let file = tokio::fs::File::from_std(tmp);
        let stream = unfold((file, len), |(mut file, mut remaining)| async move {
            if remaining == 0 {
                return None;
            }
            let mut buf = vec![0u8; remaining.min(ZIP_CHUNK) as usize];
            match file.read(&mut buf).await {
                Ok(n) if n > 0 => {
                    buf.truncate(n);
                    remaining -= n as u64;
                    Some((Ok::<web::Bytes, std::io::Error>(web::Bytes::from(buf)), (file, remaining)))
                }
                _ => None,
            }
        });

        return HttpResponse::Ok()
            .content_type("application/zip")
            .append_header(("Content-Disposition", format!("attachment; filename=\"{}.zip\"", dirname)))
            .append_header(("Content-Length", len.to_string()))
            .streaming(stream);
    }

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

struct ZipEntry {
    rel: String,
    abs: PathBuf,
    is_dir: bool,
}

fn collect_dir_entries(
    dir: &Path,
    prefix: &str,
    depth: u32,
    entries: &mut Vec<ZipEntry>,
) -> Result<(), String> {
    if depth > 32 || entries.len() >= MAX_ENTRIES {
        return Err("Directory too large to archive".to_string());
    }
    let read = match fs::read_dir(dir) {
        Ok(r) => r,
        Err(e) => return Err(e.to_string()),
    };
    for entry in read.flatten() {
        if entries.len() >= MAX_ENTRIES {
            return Err("Directory too large to archive".to_string());
        }
        let file_type = match entry.file_type() {
            Ok(t) => t,
            Err(_) => continue,
        };
        if file_type.is_symlink() {
            continue;
        }
        let name = entry.file_name().to_string_lossy().to_string();
        let rel = if prefix.is_empty() {
            name.clone()
        } else {
            format!("{}/{}", prefix, name)
        };
        let is_dir = file_type.is_dir();
        if is_dir {
            collect_dir_entries(&entry.path(), &rel, depth + 1, entries)?;
        }
        entries.push(ZipEntry {
            rel,
            abs: entry.path(),
            is_dir,
        });
    }
    Ok(())
}

fn zip_entries_to_tempfile(
    target: &Path,
    tdirname: &str,
    job: &Arc<Mutex<ZipJob>>,
) -> Result<(NamedTempFile, u64), String> {
    let mut entries: Vec<ZipEntry> = Vec::new();
    collect_dir_entries(target, tdirname, 0, &mut entries)?;
    let total = entries.len();
    job.lock().unwrap().total = total;

    let mut ntf = NamedTempFile::new().map_err(|e| e.to_string())?;
    {
        let mut zw = ZipWriter::new(ntf.as_file_mut());
        let opts = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
        zw.add_directory(format!("{}/", tdirname), opts)
            .map_err(|e| e.to_string())?;
        for (i, e) in entries.iter().enumerate() {
            if job.lock().unwrap().cancelled {
                return Err("cancelled".to_string());
            }
            let opts = SimpleFileOptions::default().compression_method(CompressionMethod::Deflated);
            if e.is_dir {
                zw.add_directory(format!("{}/", e.rel), opts)
                    .map_err(|err| err.to_string())?;
            } else {
                match fs::File::open(&e.abs) {
                    Ok(mut f) => {
                        zw.start_file(&e.rel, opts).map_err(|err| err.to_string())?;
                        std::io::copy(&mut f, &mut zw).map_err(|err| err.to_string())?;
                    }
                    Err(_) => continue,
                }
            }
            job.lock().unwrap().done = i + 1;
        }
        zw.finish().map_err(|e| e.to_string())?;
    }
    let len = ntf
        .as_file()
        .seek(SeekFrom::End(0))
        .map_err(|e| e.to_string())?;
    ntf.as_file()
        .seek(SeekFrom::Start(0))
        .map_err(|e| e.to_string())?;
    Ok((ntf, len))
}

async fn api_zip_start(
    data: web::Data<AppState>,
    query: web::Query<HashMap<String, String>>,
) -> HttpResponse {
    let path_str = query.get("path").map(|s| s.as_str()).unwrap_or("");
    let path = match resolve_safe_path(&data.root, path_str) {
        Ok(p) => p,
        Err(e) => return HttpResponse::BadRequest().json(serde_json::json!({"error": e})),
    };
    if !path.is_dir() {
        return HttpResponse::BadRequest().json(serde_json::json!({"error": "Not a directory"}));
    }

    let id = new_job_id();
    let dirname = safe_dirname(&path);
    let job = Arc::new(Mutex::new(ZipJob {
        dirname: dirname.clone(),
        total: 0,
        done: 0,
        cancelled: false,
        state: ZipState::Running,
    }));

    {
        let mut jobs = data.jobs.lock().unwrap();
        jobs.retain(|_, j| !matches!(j.lock().unwrap().state, ZipState::Done { .. } | ZipState::Failed(_)));
        if jobs.len() >= MAX_JOBS {
            return HttpResponse::TooManyRequests().json(serde_json::json!({"error": "Too many active archive jobs"}));
        }
        jobs.insert(id.clone(), job.clone());
    }

    let target = path;
    let tdirname = dirname.clone();
    tokio::spawn(async move {
        let job2 = job.clone();
        let result = web::block(move || zip_entries_to_tempfile(&target, &tdirname, &job2)).await;
        let mut g = job.lock().unwrap();
        match result {
            Ok(Ok((ntf, len))) => g.state = ZipState::Done { file: ntf, len },
            Ok(Err(msg)) => g.state = ZipState::Failed(msg),
            Err(_) => g.state = ZipState::Failed("Archive task cancelled".to_string()),
        }
    });

    HttpResponse::Ok().json(serde_json::json!({"job": id}))
}

async fn api_zip_status(
    data: web::Data<AppState>,
    query: web::Query<HashMap<String, String>>,
) -> HttpResponse {
    let id = query.get("job").map(|s| s.as_str()).unwrap_or("");
    let arc = {
        let jobs = data.jobs.lock().unwrap();
        match jobs.get(id) {
            Some(j) => j.clone(),
            None => {
                return HttpResponse::Gone().json(serde_json::json!({"error": "Unknown job"}));
            }
        }
    };
    let g = arc.lock().unwrap();
    match &g.state {
        ZipState::Running => HttpResponse::Ok().json(serde_json::json!({
            "status": "running",
            "current": g.done,
            "total": g.total,
        })),
        ZipState::Done { .. } => HttpResponse::Ok().json(serde_json::json!({
            "status": "done",
            "current": g.total,
            "total": g.total,
        })),
        ZipState::Failed(msg) => HttpResponse::Ok().json(serde_json::json!({
            "status": "error",
            "current": g.done,
            "total": g.total,
            "error": msg,
        })),
    }
}

async fn api_zip_cancel(
    data: web::Data<AppState>,
    query: web::Query<HashMap<String, String>>,
) -> HttpResponse {
    let id = query.get("job").map(|s| s.as_str()).unwrap_or("");
    let arc = {
        let jobs = data.jobs.lock().unwrap();
        match jobs.get(id) {
            Some(j) => j.clone(),
            None => {
                return HttpResponse::Gone().json(serde_json::json!({"error": "Unknown job"}));
            }
        }
    };
    arc.lock().unwrap().cancelled = true;
    HttpResponse::Ok().json(serde_json::json!({"ok": true}))
}

async fn api_zip_download(
    data: web::Data<AppState>,
    query: web::Query<HashMap<String, String>>,
) -> HttpResponse {
    let id = query.get("job").map(|s| s.as_str()).unwrap_or("");
    let arc = {
        let jobs = data.jobs.lock().unwrap();
        match jobs.get(id) {
            Some(j) => j.clone(),
            None => {
                return HttpResponse::Gone().json(serde_json::json!({"error": "Unknown job"}));
            }
        }
    };
    let (ntf, len, dirname) = {
        let mut g = arc.lock().unwrap();
        match std::mem::replace(&mut g.state, ZipState::Failed("used".to_string())) {
            ZipState::Done { file, len } => (file, len, g.dirname.clone()),
            ZipState::Running => {
                g.state = ZipState::Running;
                return HttpResponse::Conflict().json(serde_json::json!({"error": "Archive not ready"}));
            }
            ZipState::Failed(msg) => {
                return HttpResponse::InternalServerError().json(serde_json::json!({"error": msg}));
            }
        }
    };
    data.jobs.lock().unwrap().remove(id);

    let file = match ntf.as_file().try_clone() {
        Ok(f) => tokio::fs::File::from_std(f),
        Err(e) => {
            return HttpResponse::InternalServerError().json(serde_json::json!({"error": e.to_string()}));
        }
    };
    let stream = unfold((file, ntf, len), |(mut file, ntf, mut remaining)| async move {
        if remaining == 0 {
            return None;
        }
        let mut buf = vec![0u8; remaining.min(ZIP_CHUNK) as usize];
        match file.read(&mut buf).await {
            Ok(n) if n > 0 => {
                buf.truncate(n);
                remaining -= n as u64;
                Some((Ok::<web::Bytes, std::io::Error>(web::Bytes::from(buf)), (file, ntf, remaining)))
            }
            _ => None,
        }
    });

    HttpResponse::Ok()
        .content_type("application/zip")
        .append_header(("Content-Disposition", format!("attachment; filename=\"{}.zip\"", dirname)))
        .append_header(("Content-Length", len.to_string()))
        .streaming(stream)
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

fn local_addresses() -> Vec<IpAddr> {
    let mut addrs: Vec<IpAddr> = if_addrs::get_if_addrs()
        .map(|ifs| {
            ifs.into_iter()
                .filter(|i| !i.is_loopback() && i.ip().is_ipv4())
                .map(|i| i.ip())
                .collect()
        })
        .unwrap_or_default();
    if addrs.is_empty() {
        if let Some(ip) = primary_ip() {
            addrs.push(ip);
        }
    }
    addrs
}

fn primary_ip() -> Option<IpAddr> {
    let socket = std::net::UdpSocket::bind("0.0.0.0:0").ok()?;
    socket.connect("8.8.8.8:80").ok()?;
    socket.local_addr().ok().map(|a| a.ip())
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
    for ip in local_addresses() {
        println!("LAN:   http://{}:{}", ip, port);
    }

    let state = web::Data::new(AppState {
        root,
        jobs: Mutex::new(HashMap::new()),
    });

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
            .route("/api/zip", web::get().to(api_zip_start))
            .route("/api/zip/status", web::get().to(api_zip_status))
            .route("/api/zip/cancel", web::get().to(api_zip_cancel))
            .route("/api/zip/download", web::get().to(api_zip_download))
            .route("/{tail:.*}", web::get().to(static_assets))
    })
    .bind((host.as_str(), port))?
    .run()
    .await
}
// this is a rutst cd
