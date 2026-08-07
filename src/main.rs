use actix_web::{web, App, HttpResponse, HttpServer, middleware};
use serde::{Serialize, Deserialize};
use std::fs;
use std::path::{Path, PathBuf};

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

fn resolve_safe_path(query_path: &str) -> Result<PathBuf, String> {
    let cwd = std::env::current_dir().map_err(|e| e.to_string())?;
    let resolved = cwd.join(query_path);
    let canonical = resolved.canonicalize().map_err(|_| "Invalid path".to_string())?;

    if !canonical.starts_with(&cwd) {
        return Err("Access denied".to_string());
    }

    Ok(canonical)
}

#[derive(Deserialize)]
struct FilePayload {
    content: String,
}

async fn api_file_get(query: web::Query<std::collections::HashMap<String, String>>) -> HttpResponse {
    let path_str = query.get("path").map(|s| s.as_str()).unwrap_or("");
    let path = match resolve_safe_path(path_str) {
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
    query: web::Query<std::collections::HashMap<String, String>>,
    body: web::Json<FilePayload>,
) -> HttpResponse {
    let path_str = query.get("path").map(|s| s.as_str()).unwrap_or("");
    let path = match resolve_safe_path(path_str) {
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

async fn api_fs(query: web::Query<std::collections::HashMap<String, String>>) -> HttpResponse {
    let path_str = query.get("path").map(|s| s.as_str()).unwrap_or(".");
    let depth_str = query.get("depth").map(|s| s.as_str()).unwrap_or("8");
    let max_depth: u32 = depth_str.parse().unwrap_or(8).min(32);

    let path = match resolve_safe_path(path_str) {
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
    let cwd = std::env::current_dir().unwrap();
    let relative = path.strip_prefix(&cwd).unwrap_or(&path);

    HttpResponse::Ok().json(serde_json::json!({
        "path": relative.to_string_lossy(),
        "entries": entries,
    }))
}

async fn api_search(query: web::Query<std::collections::HashMap<String, String>>) -> HttpResponse {
    let q = query
        .get("q")
        .map(|s| s.as_str())
        .unwrap_or("")
        .to_lowercase();
    if q.trim().is_empty() {
        return HttpResponse::Ok().json(serde_json::json!({"hits": []}));
    }

    let cwd = std::env::current_dir().unwrap();
    let mut hits: Vec<SearchHit> = Vec::new();
    let mut visited: usize = 0;
    search_dir(&cwd, &cwd, &q, &mut hits, 0, &mut visited);

    HttpResponse::Ok().json(serde_json::json!({"hits": hits}))
}

async fn index() -> HttpResponse {
    HttpResponse::Ok()
        .content_type("text/html; charset=utf-8")
        .body(HTML_PAGE)
}

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    let host = std::env::var("HOST").unwrap_or_else(|_| "127.0.0.1".into());
    let port: u16 = std::env::var("PORT")
        .unwrap_or_else(|_| "8080".into())
        .parse()
        .expect("PORT must be a valid number");

    let cwd = std::env::current_dir().unwrap();
    println!("Serving: {}", cwd.display());
    println!("Starting server at http://{}:{}", host, port);

    HttpServer::new(|| {
        App::new()
            .wrap(middleware::Logger::default())
            .route("/", web::get().to(index))
            .route("/api/fs", web::get().to(api_fs))
            .route("/api/search", web::get().to(api_search))
            .route("/api/file", web::get().to(api_file_get))
            .route("/api/file", web::post().to(api_file_save))
    })
    .bind((host.as_str(), port))?
    .run()
    .await
}

const HTML_PAGE: &str = r##"<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>MFS :: Midnight File System</title>
<style>
  @import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@300;400;700&family=Orbitron:wght@400;700;900&display=swap');

  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

  :root {
    --bg: #0a0a0f;
    --panel: #0d1117;
    --border: #1a2332;
    --text: #c9d1d9;
    --muted: #5c6e8a;
    --accent: #00f0ff;
    --accent2: #bd34fe;
    --accent3: #39ff14;
    --danger: #ff3366;
    --glow: 0 0 12px rgba(0, 240, 255, 0.3);
    --glow-strong: 0 0 24px rgba(0, 240, 255, 0.5);
  }

  [data-theme="light"] {
    --bg: #f0f2f5;
    --panel: #ffffff;
    --border: #d0d5dd;
    --text: #1a1a2e;
    --muted: #6b7280;
    --accent: #0ea5e9;
    --accent2: #8b5cf6;
    --accent3: #059669;
    --danger: #ef4444;
    --glow: 0 0 12px rgba(14, 165, 233, 0.15);
    --glow-strong: 0 0 24px rgba(14, 165, 233, 0.25);
  }

  [data-theme="light"] .grid-bg {
    background-image:
      linear-gradient(rgba(0,0,0,0.04) 1px, transparent 1px),
      linear-gradient(90deg, rgba(0,0,0,0.04) 1px, transparent 1px);
  }
  [data-theme="light"] .scanlines { opacity: 0.25; }
  [data-theme="light"] .entry:hover {
    background: rgba(0,0,0,0.04);
    box-shadow: none;
  }
  [data-theme="light"] .entry.selected {
    background: rgba(14, 165, 233, 0.08);
    border: 1px solid rgba(14, 165, 233, 0.2);
  }
  [data-theme="light"] .top-bar { box-shadow: 0 0 12px rgba(0,0,0,0.04); }
  [data-theme="light"] .tree-container { box-shadow: 0 0 30px rgba(0,0,0,0.04); }

  body {
    background: var(--bg);
    color: var(--text);
    font-family: 'JetBrains Mono', monospace;
    min-height: 100vh;
    overflow-x: hidden;
  }

  /* ── Animated Grid Background ── */
  .grid-bg {
    position: fixed; inset: 0; z-index: 0; pointer-events: none;
    background-image:
      linear-gradient(rgba(0,240,255,0.03) 1px, transparent 1px),
      linear-gradient(90deg, rgba(0,240,255,0.03) 1px, transparent 1px);
    background-size: 40px 40px;
    animation: gridScroll 8s linear infinite;
  }
  @keyframes gridScroll {
    0% { background-position: 0 0, 0 0; }
    100% { background-position: 40px 40px, 40px 40px; }
  }

  /* ── Scanlines ── */
  .scanlines {
    position: fixed; inset: 0; z-index: 0; pointer-events: none;
    background: repeating-linear-gradient(
      0deg,
      transparent,
      transparent 2px,
      rgba(0,0,0,0.15) 2px,
      rgba(0,0,0,0.15) 4px
    );
  }

  /* ── Particles ── */
  canvas#particles {
    position: fixed; inset: 0; z-index: 0; pointer-events: none;
  }

  /* ── Layout ── */
  .app {
    position: relative; z-index: 1;
    max-width: 1000px; margin: 0 auto; padding: 20px;
  }
  .app.editor-open { max-width: 100%; }

  /* ── Main (tree + editor) ── */
  .main {
    display: flex; gap: 0;
  }
  .main.split .tree-container {
    flex: 0 0 380px; max-width: 380px; min-width: 320px;
    border-radius: 12px 0 0 12px; border-right: none;
  }

  /* ── Header ── */
  .header {
    text-align: center; padding: 30px 0 16px;
    border-bottom: 1px solid var(--border);
    margin-bottom: 18px;
  }
  .header h1 {
    font-family: 'Orbitron', sans-serif;
    font-size: 2.4rem; font-weight: 900;
    background: linear-gradient(135deg, var(--accent), var(--accent2));
    -webkit-background-clip: text;
    -webkit-text-fill-color: transparent;
    background-clip: text;
    text-shadow: none;
    letter-spacing: 0.05em;
    animation: titlePulse 3s ease-in-out infinite;
  }
  @keyframes titlePulse {
    0%, 100% { filter: brightness(1); }
    50% { filter: brightness(1.3); }
  }
  /* ── Top Bar (path + search) ── */
  .top-bar {
    display: flex; align-items: center; gap: 10px;
    max-width: 620px; margin: 16px auto 0;
    padding: 9px 18px;
    border: 1px solid var(--border);
    border-radius: 25px;
    background: var(--panel);
    box-shadow: 0 0 12px rgba(0,240,255,0.05);
    transition: border-color 0.3s ease, box-shadow 0.3s ease;
  }
  .top-bar:focus-within {
    border-color: var(--accent);
    box-shadow: var(--glow);
  }
  .top-bar .path-icon {
    display: inline-flex; align-items: center; flex-shrink: 0;
    color: var(--accent3);
  }
  .top-bar .path-icon svg.icon-svg { width: 18px; height: 18px; }
  .top-bar .path-text {
    font-family: 'JetBrains Mono', monospace;
    font-size: 0.78rem; color: var(--accent3);
    white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    flex-shrink: 0; max-width: 280px;
  }
  .top-bar .divider {
    width: 1px; height: 20px;
    background: var(--border);
    flex-shrink: 0;
  }
  .top-bar input {
    flex: 1; border: none; outline: none;
    background: transparent;
    color: var(--text);
    font-family: 'JetBrains Mono', monospace;
    font-size: 0.82rem;
    min-width: 0;
    padding: 2px 0;
  }
  .top-bar input::placeholder {
    color: var(--muted); opacity: 0.5;
  }
  .top-bar .theme-toggle {
    background: none; border: none; cursor: pointer;
    color: var(--muted); padding: 2px 4px; flex-shrink: 0;
    display: inline-flex; align-items: center;
    transition: color 0.2s ease;
  }
  .top-bar .theme-toggle:hover { color: var(--accent); }
  .top-bar .theme-toggle svg.icon-svg { width: 18px; height: 18px; }

  /* ── Tree-header stats ── */
  .tree-stats {
    display: flex; gap: 16px; margin-left: auto;
    font-size: 0.68rem; color: var(--muted);
  }
  .tree-stats span { white-space: nowrap; }
  .tree-stats .stat-val { color: var(--accent); font-weight: 500; }



  /* ── File Tree ── */
  .tree-container {
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 12px;
    overflow: hidden;
    box-shadow: 0 0 30px rgba(0,240,255,0.04);
  }
  .tree-header {
    display: flex; align-items: center; gap: 8px;
    padding: 16px 20px;
    border-bottom: 1px solid var(--border);
    font-family: 'Orbitron', sans-serif;
    font-size: 0.75rem;
    letter-spacing: 0.15em;
    color: var(--accent);
  }
  .tree-header .dot {
    width: 8px; height: 8px;
    border-radius: 50%;
    background: var(--accent);
    box-shadow: 0 0 6px var(--accent);
    animation: dotBlink 1.5s ease-in-out infinite;
  }
  .tree-header .dot:nth-child(2) { background: #f0c040; box-shadow: 0 0 6px #f0c040; animation-delay: 0.3s; }
  .tree-header .dot:nth-child(3) { background: var(--accent2); box-shadow: 0 0 6px var(--accent2); animation-delay: 0.6s; }
  @keyframes dotBlink {
    0%, 100% { opacity: 1; }
    50% { opacity: 0.3; }
  }
  .tree-header .title {
    margin-left: auto;
    color: var(--muted);
    font-family: 'JetBrains Mono', monospace;
    font-size: 0.7rem;
    letter-spacing: normal;
  }

  /* ── Editor Pane ── */
  .editor-pane {
    display: none; flex-direction: column;
    background: var(--panel);
    border: 1px solid var(--border);
    border-radius: 0 12px 12px 12px;
    overflow: hidden;
    box-shadow: 0 0 30px rgba(0,240,255,0.04);
  }
  .main.split .editor-pane {
    display: flex; flex: 1; min-width: 0;
    border-radius: 0 12px 12px 0;
  }
  .editor-pane .editor-placeholder {
    display: flex; align-items: center; justify-content: center;
    flex: 1; color: var(--muted); font-size: 0.82rem;
    font-family: 'JetBrains Mono', monospace;
    text-align: center; padding: 40px;
  }
  .main.split .editor-placeholder { display: none; }

  .editor-header {
    display: none;
  }
  .main.split .editor-header {
    display: flex; align-items: center; gap: 10px;
    padding: 10px 16px;
    border-bottom: 1px solid var(--border);
    flex-shrink: 0;
  }
  .editor-header .file-name {
    font-family: 'JetBrains Mono', monospace;
    font-size: 0.76rem; color: var(--text);
    flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
    display: flex; align-items: center; gap: 8px;
  }
  .editor-header .file-name .lang-badge {
    font-size: 0.6rem; padding: 2px 8px;
    border: 1px solid var(--border); border-radius: 10px;
    color: var(--accent); flex-shrink: 0;
    text-transform: uppercase;
  }
  .editor-header .file-name .mod-dot {
    width: 6px; height: 6px; border-radius: 50%;
    background: var(--accent2); flex-shrink: 0;
    display: none;
  }
  .editor-header .file-name .mod-dot.dirty { display: block; }
  .editor-header .btn-close {
    background: none; border: none; cursor: pointer;
    color: var(--muted); font-size: 1.1rem;
    padding: 2px 6px; border-radius: 4px;
    transition: all 0.2s ease;
    font-family: 'JetBrains Mono', monospace; line-height: 1;
  }
  .editor-header .btn-close:hover { color: var(--danger); background: rgba(255,51,102,0.1); }

  .editor-body {
    position: relative; flex: 1; overflow: hidden; min-height: 300px;
  }
  .editor-body textarea,
  .editor-body .code-highlight {
    position: absolute; top: 0; left: 0; right: 0; bottom: 0;
    padding: 16px;
    font-family: 'JetBrains Mono', monospace;
    font-size: 0.82rem; line-height: 1.6;
    tab-size: 4; overflow: auto;
    white-space: pre; word-wrap: normal;
    border: none; outline: none; resize: none;
    margin: 0;
  }
  .editor-body textarea {
    color: transparent; caret-color: var(--accent3);
    background: transparent; z-index: 2;
  }
  .editor-body .code-highlight {
    background: var(--panel); z-index: 1;
    pointer-events: none; color: var(--text);
  }

  .editor-status {
    display: none;
    padding: 6px 16px; border-top: 1px solid var(--border);
    font-size: 0.65rem; color: var(--muted);
    font-family: 'JetBrains Mono', monospace;
  }
  .main.split .editor-status { display: flex; justify-content: space-between; }
  .editor-status .saved-msg { color: var(--accent3); opacity: 0; transition: opacity 0.2s; }
  .editor-status .saved-msg.show { opacity: 1; }

  /* ── Syntax Highlight Tokens ── */
  .hljs-comment { color: var(--muted); font-style: italic; }
  .hljs-keyword { color: var(--accent2); font-weight: 700; }
  .hljs-string  { color: var(--accent3); }
  .hljs-number  { color: var(--accent); }
  .hljs-function { color: var(--accent); font-weight: 500; }
  .hljs-type    { color: #79c0ff; }
  .hljs-builtin { color: var(--danger); }
  .hljs-punctuation { color: var(--text); }
  .hljs-property { color: var(--accent); }
  .hljs-tag     { color: var(--danger); }
  .hljs-attr    { color: var(--accent2); }

  /* ── Tree items ── */
  .tree { padding: 8px 0; }
  .tree ul { list-style: none; padding-left: 24px; }
  .tree li { position: relative; }

  .entry {
    display: flex; align-items: center; gap: 8px;
    padding: 6px 12px 6px 8px;
    cursor: pointer;
    border-radius: 6px;
    transition: all 0.2s ease;
    position: relative;
    font-size: 0.82rem;
    margin: 1px 0;
    animation: fadeSlideIn 0.3s ease-out backwards;
  }
  @keyframes fadeSlideIn {
    from { opacity: 0; transform: translateX(-10px); }
    to { opacity: 1; transform: translateX(0); }
  }
  .entry:hover {
    background: rgba(0,240,255,0.06);
    box-shadow: inset 0 0 20px rgba(0,240,255,0.03);
  }
  .entry.selected {
    background: rgba(0,240,255,0.1);
    border: 1px solid rgba(0,240,255,0.2);
  }

  .entry .icon {
    width: 24px; flex-shrink: 0;
    display: inline-flex; align-items: center; justify-content: center;
  }
  .entry .icon svg.icon-svg {
    width: 18px; height: 18px; display: block;
  }
  .entry.dir .icon { color: #58a6ff; filter: drop-shadow(0 0 4px rgba(88,166,255,0.4)); }
  .entry.file .icon { color: var(--muted); }
  .entry .name {
    flex: 1; overflow: hidden; text-overflow: ellipsis;
    white-space: nowrap;
  }
  .entry.dir .name { color: #79c0ff; font-weight: 500; }
  .entry .size {
    font-size: 0.7rem; color: var(--muted);
    flex-shrink: 0;
  }
  .entry .arrow {
    font-size: 0.65rem; color: var(--muted);
    transition: transform 0.3s ease;
    width: 16px; text-align: center; flex-shrink: 0;
  }
  .entry .arrow.open { transform: rotate(90deg); }

  /* ── Children collapse ── */
  .children { overflow: hidden; }
  .children.collapsed { display: none; }
  .children.expanded {
    display: block;
    animation: childFadeIn 0.25s ease-out;
  }
  @keyframes childFadeIn {
    from { opacity: 0; transform: translateY(-4px); }
    to { opacity: 1; transform: translateY(0); }
  }

  /* ── Loading ── */
  .loader {
    display: flex; align-items: center; justify-content: center;
    gap: 8px; padding: 40px; color: var(--accent);
    font-family: 'Orbitron', sans-serif;
    font-size: 0.8rem;
    letter-spacing: 0.1em;
  }
  .loader .ring {
    width: 20px; height: 20px;
    border: 2px solid transparent;
    border-top-color: var(--accent);
    border-radius: 50%;
    animation: spin 0.8s linear infinite;
  }
  @keyframes spin { to { transform: rotate(360deg); } }

  .empty {
    text-align: center; padding: 60px; color: var(--muted);
    font-size: 0.85rem;
  }
  mark.hl {
    background: rgba(189, 52, 254, 0.35);
    color: #fff;
    border-radius: 3px;
    padding: 1px 2px;
    font-weight: 700;
  }

  /* ── Footer ── */
  .footer {
    text-align: center; padding: 30px;
    color: var(--muted); font-size: 0.7rem;
    letter-spacing: 0.05em;
  }

  /* ── Responsive ── */
  @media (max-width: 640px) {
    .header h1 { font-size: 1.5rem; }
    .top-bar { max-width: 100%; margin: 14px 8px 0; }
    .top-bar .path-text { max-width: 140px; font-size: 0.7rem; }
    .tree-stats { gap: 8px; font-size: 0.6rem; }
  }
  @media (max-width: 900px) {
    .main.split { flex-direction: column; }
    .main.split .tree-container {
      flex: 0 0 auto; max-width: 100%; min-width: 0;
      border-radius: 12px 12px 0 0; border-right: 1px solid var(--border); border-bottom: none;
    }
    .main.split .editor-pane {
      flex: 0 0 360px; border-radius: 0 0 12px 12px; border-top: none;
    }
  }
</style>
</head>
<body>

<canvas id="particles"></canvas>
<div class="grid-bg"></div>
<div class="scanlines"></div>

<div class="app">
  <header class="header">
    <h1>MFS</h1>
    <div class="top-bar">
      <span class="path-icon">
        <svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/></svg>
      </span>
      <span class="path-text" id="currentPath">/</span>
      <span class="divider"></span>
      <input type="text" id="searchInput" placeholder="Filter..." autocomplete="off">
      <button class="theme-toggle" id="themeToggle" title="Toggle theme" aria-label="Toggle theme">
        <svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <circle cx="12" cy="12" r="5"/><path d="M12 1v2"/><path d="M12 21v2"/><path d="M4.22 4.22l1.42 1.42"/><path d="M18.36 18.36l1.42 1.42"/><path d="M1 12h2"/><path d="M21 12h2"/><path d="M4.22 19.78l1.42-1.42"/><path d="M18.36 5.64l1.42-1.42"/>
        </svg>
      </button>
    </div>
  </header>

  <div class="main">
    <div class="tree-container">
      <div class="tree-header">
        <span class="dot"></span><span class="dot"></span><span class="dot"></span>
        <span class="title">midnight.sys</span>
        <span class="tree-stats">
          <span>DIRS <span class="stat-val" id="statDirs">0</span></span>
          <span>FILES <span class="stat-val" id="statFiles">0</span></span>
          <span>SIZE <span class="stat-val" id="statTotal">0</span></span>
        </span>
      </div>
      <div id="tree" class="tree">
        <div class="loader">
          <div class="ring"></div>
          INITIALIZING...
        </div>
      </div>
    </div>
    <div class="editor-pane">
      <div class="editor-placeholder">SELECT A TEXT FILE TO EDIT</div>
      <div class="editor-header">
        <span class="file-name">
          <span id="editorFilename"></span>
          <span class="lang-badge" id="editorLang"></span>
          <span class="mod-dot" id="editorDot"></span>
        </span>
        <span class="btn-close" id="editorClose" title="Close (Esc)">&times;</span>
      </div>
      <div class="editor-body">
        <div class="code-highlight"><code id="editorHighlight"></code></div>
        <textarea id="editorTextarea" spellcheck="false" wrap="off"></textarea>
      </div>
      <div class="editor-status">
        <span>Ctrl+S to save &bull; Tab inserts spaces</span>
        <span class="saved-msg" id="savedMsg">SAVED</span>
      </div>
    </div>
  </div>

  <div class="footer">
    &copy; 2026 MIDNIGHT FILE SYSTEM &bull; SECURE CONNECTION &bull; ENCRYPTED
  </div>
</div>

<script>
// ── Particle System ──
const canvas = document.getElementById('particles');
const ctx = canvas.getContext('2d');
let particles = [];

function resizeCanvas() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

class Particle {
  constructor() {
    this.reset();
  }
  reset() {
    this.x = Math.random() * canvas.width;
    this.y = Math.random() * canvas.height;
    this.size = Math.random() * 1.5 + 0.5;
    this.speedY = Math.random() * 0.3 + 0.1;
    this.speedX = (Math.random() - 0.5) * 0.2;
    this.opacity = Math.random() * 0.5 + 0.1;
  }
  update() {
    this.y -= this.speedY;
    this.x += this.speedX;
    if (this.y < -5 || this.y > canvas.height + 5 ||
        this.x < -5 || this.x > canvas.width + 5) {
      this.reset();
      this.y = canvas.height + 5;
    }
  }
  draw() {
    ctx.beginPath();
    ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(0, 240, 255, ${this.opacity})`;
    ctx.fill();
  }
}

for (let i = 0; i < 80; i++) {
  const p = new Particle();
  p.y = Math.random() * canvas.height;
  particles.push(p);
}

function animateParticles() {
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  particles.forEach(p => { p.update(); p.draw(); });
  requestAnimationFrame(animateParticles);
}
animateParticles();

// ── File Explorer ──
const treeEl = document.getElementById('tree');
const searchInput = document.getElementById('searchInput');
const currentPathEl = document.getElementById('currentPath');
const statDirs = document.getElementById('statDirs');
const statFiles = document.getElementById('statFiles');
const statTotal = document.getElementById('statTotal');

let fileTreeData = [];
let currentPath = '.';
let selectedEntry = null;

// ── Theme Toggle ──
const themeToggle = document.getElementById('themeToggle');
const htmlEl = document.documentElement;
const sunSvg = '<circle cx="12" cy="12" r="5"/><path d="M12 1v2"/><path d="M12 21v2"/><path d="M4.22 4.22l1.42 1.42"/><path d="M18.36 18.36l1.42 1.42"/><path d="M1 12h2"/><path d="M21 12h2"/><path d="M4.22 19.78l1.42-1.42"/><path d="M18.36 5.64l1.42-1.42"/>';
const moonSvg = '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>';

function setTheme(theme) {
  htmlEl.setAttribute('data-theme', theme);
  themeToggle.innerHTML = `<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${theme === 'dark' ? sunSvg : moonSvg}</svg>`;
  localStorage.setItem('mfs-theme', theme);
}

const saved = localStorage.getItem('mfs-theme') || 'dark';
setTheme(saved);

themeToggle.addEventListener('click', () => {
  setTheme(htmlEl.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
});

// ── Language Map ──
const EXT_LANG = {
  rs:'rust',py:'python',js:'javascript',jsx:'javascript',mjs:'javascript',cjs:'javascript',
  ts:'typescript',tsx:'typescript',c:'c',h:'c',
  cpp:'cpp',cc:'cpp',cxx:'cpp',hpp:'cpp',hh:'cpp',hxx:'cpp',
  go:'go',java:'java',rb:'ruby',php:'php',lua:'lua',
  html:'html',htm:'html',vue:'html',svelte:'html',
  css:'css',scss:'css',sass:'css',less:'css',
  json:'json',yaml:'yaml',yml:'yaml',toml:'toml',
  md:'markdown',markdown:'markdown',sh:'shell',bash:'shell',zsh:'shell',fish:'shell',
  sql:'sql',xml:'xml',svg:'xml',
  pl:'perl',r:'r',scala:'scala',kt:'kotlin',swift:'swift',dart:'dart',
  cs:'csharp',clj:'clojure',ex:'elixir',exs:'elixir',
  proto:'protobuf',cmake:'cmake',Makefile:'makefile',Dockerfile:'dockerfile',
  env:'text',ini:'text',cfg:'text',conf:'text',gitignore:'text',
  txt:'text',log:'text',csv:'text',tsv:'text',rst:'text',
};
const BINARY_EXTS = new Set([
  'png','jpg','jpeg','gif','svg','ico','webp','bmp','tiff','tif','avif',
  'mp3','wav','ogg','flac','m4a','aac','wma',
  'mp4','mov','mkv','webm','avi','m4v','wmv',
  'zip','tar','gz','bz2','xz','rar','7z','zst',
  'pdf','epub','sqlite','sqlite3','db','dbf',
  'wasm','o','so','dll','dylib','class','pyc','exe','bin',
  'ttf','otf','woff','woff2','eot',
]);
function isTextFile(name) { const e=name.split('.').pop().toLowerCase(); return !BINARY_EXTS.has(e); }
function detectLang(name) { const e=name.split('.').pop().toLowerCase(); return EXT_LANG[e]||null; }

// ── Language Definitions ──
const LANGS = {
  rust:{k:['fn','let','mut','impl','struct','enum','pub','use','mod','match','if','else','loop','while','for','return','self','async','await','const','static','ref','move','where','type','trait','dyn','super','crate','in','as','break','continue','true','false','unsafe','extern','macro_rules','Some','None','Ok','Err'],b:['String','Vec','Option','Result','i32','u32','i64','u64','f64','bool','usize','HashMap'],lc:'//',bc:['/*','*/']},
  python:{k:['def','class','import','from','if','elif','else','for','while','return','yield','try','except','raise','with','as','pass','break','continue','and','or','not','in','is','True','False','None','async','await','lambda','global','nonlocal','del'],b:['print','len','range','int','str','list','dict','set','tuple','bool','float','self','cls','open','enumerate','zip','map','filter','sorted'],lc:'#',ts:true},
  javascript:{k:['const','let','var','function','class','import','export','default','return','if','else','for','while','do','switch','case','break','continue','new','this','async','await','try','catch','throw','typeof','instanceof','true','false','null','undefined','from','of','extends','yield','static','get','set'],b:['console','document','window','Array','Object','String','Number','Promise','Math','JSON','Map','Set','Date','Error','parseInt','parseFloat'],lc:'//',bc:['/*','*/'],ts:true},
  typescript:{k:['const','let','var','function','class','import','export','default','return','if','else','for','while','do','switch','case','break','continue','new','this','async','await','try','catch','throw','typeof','instanceof','true','false','null','undefined','from','of','extends','yield','static','get','set','type','interface','enum','implements','abstract','readonly','as','is','keyof','infer','never','any','unknown','void','string','number','boolean','object'],b:['console','Promise','Array','Object','String','Number','Map','Set','Date','Error'],lc:'//',bc:['/*','*/'],ts:true},
  go:{k:['func','var','const','type','struct','interface','map','chan','package','import','if','else','for','range','switch','case','select','return','defer','go','break','continue','fallthrough','true','false','nil'],b:['string','int','int64','float64','bool','byte','error','make','new','append','len','cap','copy','close','delete','panic','recover','iota'],lc:'//',bc:['/*','*/']},
  c:{k:['int','char','float','double','void','struct','enum','union','typedef','sizeof','return','if','else','for','while','do','switch','case','break','continue','static','const','extern','volatile','unsigned','signed','auto','register','goto','true','false','NULL','include','define','ifdef','ifndef','endif','pragma'],b:['printf','scanf','malloc','free','FILE','fopen','fclose','stdin','stdout','stderr'],lc:'//',bc:['/*','*/']},
  cpp:{k:['int','char','float','double','void','struct','enum','union','class','typedef','sizeof','return','if','else','for','while','do','switch','case','break','continue','static','const','extern','volatile','unsigned','signed','auto','register','goto','true','false','NULL','nullptr','public','private','protected','virtual','override','new','delete','this','template','typename','namespace','using','include','define','operator','try','catch','throw','noexcept','constexpr','explicit','friend','inline','mutable','const_cast','static_cast','dynamic_cast','reinterpret_cast'],b:['std','cout','cin','endl','vector','string','map','set','shared_ptr','unique_ptr','make_shared','make_unique'],lc:'//',bc:['/*','*/']},
  java:{k:['class','interface','extends','implements','public','private','protected','static','final','abstract','void','int','long','double','boolean','char','byte','short','return','if','else','for','while','do','switch','case','break','continue','new','this','super','try','catch','throw','throws','import','package','true','false','null','enum','synchronized','volatile','transient','instanceof'],b:['String','System','Integer','Long','Double','Boolean','Object','List','Map','Set','ArrayList','HashMap','Override'],lc:'//',bc:['/*','*/']},
  html:{k:[],b:[],bc:['<!--','-->'],mu:true},
  css:{k:[],b:[],bc:['/*','*/'],cm:true},
  json:{k:['true','false','null'],b:[],lc:null,bc:null},
  yaml:{k:['true','false','null'],b:[],lc:'#',bc:null},
  toml:{k:['true','false'],b:[],lc:'#',bc:null},
  markdown:{k:[],b:[],lc:null,bc:null,md:true},
  shell:{k:['if','then','else','elif','fi','for','while','do','done','case','esac','function','return','exit','local','export','readonly','shift','trap','source','echo','set','unset','alias','eval','exec','cd','mkdir','rm','cp','mv','ls','cat','grep'],b:[],lc:'#',bc:null},
  sql:{k:['SELECT','FROM','WHERE','INSERT','UPDATE','DELETE','CREATE','DROP','ALTER','TABLE','INDEX','INTO','VALUES','SET','JOIN','ON','GROUP','BY','ORDER','HAVING','LIMIT','AS','AND','OR','NOT','NULL','IS','IN','EXISTS','UNION','ALL','DISTINCT','COUNT','SUM','AVG','MAX','MIN','BETWEEN','LIKE','ASC','DESC','INNER','LEFT','RIGHT','OUTER','PRIMARY','KEY','FOREIGN','REFERENCES','CASCADE','IF','ELSE','BEGIN','END','COMMIT','ROLLBACK'],b:[],lc:'--',bc:['/*','*/']},
  xml:{k:[],b:[],bc:['<!--','-->'],mu:true},
  lua:{k:['function','local','if','then','else','elseif','end','for','while','do','repeat','until','return','break','nil','true','false','and','or','not','in','goto'],b:['print','pairs','ipairs','next','tonumber','tostring','type','assert','error','pcall','xpcall','setmetatable','getmetatable','self','table','string','math','io','os'],lc:'--',bc:['--[[',']]']},
  ruby:{k:['def','class','module','if','else','elsif','end','do','while','for','return','yield','self','true','false','nil','require','include','extend','attr_accessor','attr_reader','attr_writer','begin','rescue','ensure','raise','alias','undef','case','when','unless','until','break','next','redo','retry','super','defined?','BEGIN','END'],b:['puts','print','gets','to_s','to_i','to_f','to_a','to_h','new','initialize','each','map','select','reject','reduce','find','sort'],lc:'#',bc:['=begin','=end']},
  php:{k:['function','class','public','private','protected','static','return','if','else','foreach','while','for','switch','case','break','continue','new','this','echo','null','true','false','try','catch','throw','namespace','use','const','extends','implements','abstract','interface','trait','final','clone','instanceof','global','array','die','exit','include','require','include_once','require_once','yield','match','enum','readonly'],b:['strlen','count','isset','empty','explode','implode','json_encode','json_decode','var_dump','print_r','sprintf','file_get_contents','file_put_contents'],lc:'//',bc:['/*','*/'],hc:true},
  csharp:{k:['class','struct','interface','enum','public','private','protected','internal','static','readonly','const','virtual','override','abstract','sealed','async','await','return','if','else','for','foreach','while','do','switch','case','break','continue','new','this','base','using','namespace','var','int','string','bool','double','float','decimal','long','char','byte','short','void','null','true','false','try','catch','throw','finally','yield','lock','typeof','sizeof','is','as','in','out','ref','params'],b:['System','Console','List','Dictionary','Task','Enumerable','StringBuilder','File'],lc:'//',bc:['/*','*/']},
};

// ── Tokenizer ──
function highlightCode(code, lang) {
  if (!lang) return escapeHtml(code);
  const def = LANGS[lang];
  if (!def) return escapeHtml(code);

  let out = '';
  const lines = code.split('\n');

  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];
    if (li > 0) out += '\n';
    out += tokenizeLine(line, def);
  }
  return out;
}

function tokenizeLine(line, def) {
  let i = 0;
  let out = '';

  function emit(cls, txt) { out += `<span class="hljs-${cls}">${escapeHtml(txt)}</span>`; }
  function emitRaw(txt) { out += txt; }

  while (i < line.length) {
    const rest = line.slice(i);

    if (def.lc && rest.startsWith(def.lc)) {
      emit('comment', rest);
      i = line.length;
      continue;
    }
    if (def.hc && rest.startsWith('#')) {
      emit('comment', rest);
      i = line.length;
      continue;
    }

    if (def.bc) {
      const [open, close] = def.bc;
      if (rest.startsWith(open)) {
        let j = i + open.length;
        const end = line.indexOf(close, j);
        if (end !== -1) {
          emit('comment', line.slice(i, end + close.length));
          i = end + close.length;
        } else {
          emit('comment', rest);
          i = line.length;
        }
        continue;
      }
    }

    if (def.ts && (rest.startsWith("'''") || rest.startsWith('"""'))) {
      const q = rest.slice(0, 3);
      let j = i + 3;
      let str = q;
      while (j < line.length && !line.slice(j).startsWith(q)) {
        str += line[j]; j++;
      }
      if (j < line.length) { str += line.slice(j, j + 3); j += 3; }
      emit('string', str);
      i = j;
      continue;
    }

    if (rest.startsWith('//')) {
      emit('comment', rest);
      i = line.length;
      continue;
    }

    if (rest[0] === '"' || rest[0] === "'" || (def.ts && rest[0] === '`')) {
      const q = rest[0];
      let j = i + 1;
      while (j < line.length) {
        if (line[j] === '\\') { j += 2; continue; }
        if (line[j] === q) { j++; break; }
        j++;
      }
      emit('string', line.slice(i, j));
      i = j;
      continue;
    }

    if ((rest[0] >= '0' && rest[0] <= '9') || (rest[0] === '.' && rest[1] && rest[1] >= '0' && rest[1] <= '9')) {
      let j = i;
      if (line[j] === '.') j++;
      while (j < line.length && ((line[j] >= '0' && line[j] <= '9') || line[j] === '.' || line[j] === '_' || line[j] === 'x' || line[j] === 'X' || (line[j] >= 'a' && line[j] <= 'f') || (line[j] >= 'A' && line[j] <= 'F'))) j++;
      if (def.ts && j < line.length && line[j] === 'n') {
        let peek = j + 1;
        while (peek < line.length && ((line[peek] >= '0' && line[peek] <= '9') || line[peek] === '_')) peek++;
        j = peek;
      }
      const numStr = line.slice(i, j);
      if (/^0[xX][0-9a-fA-F_]+$/.test(numStr) || /^[0-9][0-9_.]*$/.test(numStr) || /^\.[0-9][0-9_]*$/.test(numStr)) {
        emit('number', numStr);
        i = j;
        continue;
      }
    }

    if (def.mu && rest[0] === '<') {
      let j = i + 1;
      if (j < line.length && (line[j] === '/' || (line[j] >= 'a' && line[j] <= 'z') || (line[j] >= 'A' && line[j] <= 'Z') || line[j] === '!')) {
        while (j < line.length && line[j] !== '>' && line[j] !== ' ') {
          if (line[j] === '"' || line[j] === "'") {
            const q = line[j]; j++;
            while (j < line.length && (line[j] !== q || line[j-1] === '\\')) j++;
            if (j < line.length) j++;
            continue;
          }
          j++;
        }
        const tagEnd = j < line.length && line[j] === '>' ? j + 1 : j;
        emit('punctuation', line.slice(i, tagEnd));
        i = tagEnd;
        continue;
      }
    }

    if (rest[0] === '>' && def.mu) {
      emit('punctuation', '>');
      i++;
      continue;
    }

    if (rest[0] === '/' && rest[1] === '>' && def.mu) {
      emit('punctuation', '/>');
      i += 2;
      continue;
    }

    if ((rest[0] >= 'a' && rest[0] <= 'z') || (rest[0] >= 'A' && rest[0] <= 'Z') || rest[0] === '_' || rest[0] === '$') {
      let j = i + 1;
      while (j < line.length && ((line[j] >= 'a' && line[j] <= 'z') || (line[j] >= 'A' && line[j] <= 'Z') || (line[j] >= '0' && line[j] <= '9') || line[j] === '_' || line[j] === '$' || line[j] === '?' || line[j] === '!')) j++;
      const word = line.slice(i, j);

      let k = j;
      while (k < line.length && (line[k] === ' ' || line[k] === '\t')) k++;
      const followedByParen = k < line.length && line[k] === '(';

      if (def.k && def.k.includes(word)) {
        emit('keyword', word);
      } else if (def.b && def.b.includes(word)) {
        emit('builtin', word);
      } else if (followedByParen && word[0] === word[0].toLowerCase()) {
        emit('function', word);
      } else if (word[0] >= 'A' && word[0] <= 'Z') {
        emit('type', word);
      } else {
        emitRaw(escapeHtml(word));
      }
      i = j;
      continue;
    }

    if (def.md && rest[0] === '#') {
      let j = i;
      while (j < line.length && line[j] === '#') j++;
      emit('keyword', line.slice(i, j));
      i = j;
      continue;
    }
    if (def.md && (rest.startsWith('* ') || rest.startsWith('- ') || rest.startsWith('+ ') || rest.startsWith('> '))) {
      emit('keyword', rest.slice(0, 1));
      i += 1;
      continue;
    }
    if (def.md && (rest.startsWith('**') || rest.startsWith('__'))) {
      emit('keyword', '**');
      i += 2;
      continue;
    }
    if (def.md && rest.startsWith('`')) {
      let j = i + 1;
      while (j < line.length && line[j] !== '`') j++;
      if (j < line.length) j++;
      emit('string', line.slice(i, j));
      i = j;
      continue;
    }
    if (def.md && rest.startsWith('[')) {
      let j = i + 1;
      let depth = 1;
      let endBracket = -1, endParen = -1;
      while (j < line.length) {
        if (line[j] === '[') depth++;
        else if (line[j] === ']') { depth--; if (depth === 0) { endBracket = j; break; } }
        j++;
      }
      if (endBracket >= 0 && endBracket + 1 < line.length && line[endBracket + 1] === '(') {
        let p = endBracket + 2;
        while (p < line.length && line[p] !== ')') p++;
        endParen = p < line.length ? p : -1;
      }
      if (endParen >= 0) {
        emit('comment', line.slice(i, endParen + 1));
        i = endParen + 1;
        continue;
      }
    }

    if (def.cm && rest[0] === '{') {
      emit('punctuation', '{');
      i++;
      continue;
    }
    if (def.cm && rest[0] === '}') {
      emit('punctuation', '}');
      i++;
      continue;
    }

    emitRaw(escapeHtml(line[i]));
    i++;
  }

  return out;
}

function formatSize(bytes) {
  if (bytes === 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB'];
  let i = 0;
  let size = bytes;
  while (size >= 1024 && i < units.length - 1) {
    size /= 1024;
    i++;
  }
  return size.toFixed(i > 0 ? 1 : 0) + ' ' + units[i];
}

const ICON_PATHS = {
  folder: '<path d="M4 20h16a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>',
  file: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/>',
  text: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M16 13H8"/><path d="M16 17H8"/>',
  code: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="m10 13-2 2 2 2"/><path d="m14 17 2-2-2-2"/>',
  web: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><circle cx="12" cy="14" r="4"/>',
  image: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><circle cx="13" cy="11" r="2"/><path d="M21 15l-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>',
  audio: '<path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/>',
  video: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="m10 11 5 3-5 3v-6Z"/>',
  archive: '<path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M15.5 22H18a2 2 0 0 0 2-2V7l-5-5H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h4.5"/><circle cx="10" cy="20" r="2"/><path d="M10 12v-1"/><path d="M10 7V6"/><path d="M10 18v-2"/>',
  pdf: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 18v-6h2.5a2.5 2.5 0 0 1 0 5H8"/><path d="M17 18v-6"/><path d="M15 18h4"/>',
  lock: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><rect width="8" height="6" x="8" y="12" rx="1"/><path d="M10 12v-2a2 2 0 1 1 4 0v2"/>',
  terminal: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="m8 16 2-2-2-2"/><path d="M12 18h4"/>',
  config: '<line x1="4" x2="4" y1="21" y2="14"/><line x1="4" x2="4" y1="10" y2="3"/><line x1="12" x2="12" y1="21" y2="12"/><line x1="12" x2="12" y1="8" y2="3"/><line x1="20" x2="20" y1="21" y2="16"/><line x1="20" x2="20" y1="12" y2="3"/><line x1="2" x2="6" y1="14" y2="14"/><line x1="10" x2="14" y1="8" y2="8"/><line x1="18" x2="22" y1="16" y2="16"/>',
  database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5V19A9 3 0 0 0 21 19V5"/><path d="M3 12A9 3 0 0 0 21 12"/>',
};

function svgIcon(pathKey) {
  return `<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICON_PATHS[pathKey]}</svg>`;
}

function getIcon(name, isDir) {
  if (isDir) return svgIcon('folder');
  const ext = name.split('.').pop().toLowerCase();
  const map = {
    rs: 'code', py: 'code', js: 'code', ts: 'code', jsx: 'code', tsx: 'code',
    c: 'code', h: 'code', cpp: 'code', hpp: 'code', go: 'code', java: 'code',
    rb: 'code', php: 'code', swift: 'code', kt: 'code', lua: 'code', dart: 'code',
    wasm: 'code', cs: 'code', fs: 'code', clj: 'code', ex: 'code', exs: 'code',
    pl: 'code', pm: 'code', scala: 'code', r: 'code', m: 'code', cc: 'code', hh: 'code',
    html: 'web', htm: 'web', vue: 'web', svelte: 'web', css: 'web', scss: 'web',
    sass: 'web', less: 'web', styl: 'web',
    json: 'config', toml: 'config', yaml: 'config', yml: 'config', env: 'config',
    ini: 'config', cfg: 'config', conf: 'config', properties: 'config', xml: 'config',
    gitignore: 'config',
    png: 'image', jpg: 'image', jpeg: 'image', gif: 'image', svg: 'image', ico: 'image',
    webp: 'image', bmp: 'image', tiff: 'image', tif: 'image', avif: 'image',
    mp3: 'audio', wav: 'audio', ogg: 'audio', oga: 'audio', flac: 'audio', m4a: 'audio',
    aac: 'audio', wma: 'audio',
    mp4: 'video', mov: 'video', mkv: 'video', webm: 'video', avi: 'video', m4v: 'video', wmv: 'video',
    zip: 'archive', tar: 'archive', gz: 'archive', bz2: 'archive', xz: 'archive',
    rar: 'archive', '7z': 'archive', zst: 'archive',
    pdf: 'pdf', epub: 'pdf',
    lock: 'lock', pem: 'lock', key: 'lock', p12: 'lock', crt: 'lock', gpg: 'lock',
    sh: 'terminal', bash: 'terminal', zsh: 'terminal', fish: 'terminal', cmd: 'terminal',
    bat: 'terminal', ps1: 'terminal',
    sqlite: 'database', sqlite3: 'database', db: 'database', sql: 'database', dbf: 'database',
    txt: 'text', md: 'text', markdown: 'text', log: 'text', csv: 'text', tsv: 'text',
    rst: 'text', tex: 'text', adoc: 'text',
  };
  return svgIcon(map[ext] || 'file');
}

function countEntries(entries) {
  let dirs = 0, files = 0, totalSize = 0;
  entries.forEach(e => {
    if (e.is_dir) {
      dirs++;
      if (Array.isArray(e.children) && e.children.length > 0) {
        const sub = countEntries(e.children);
        dirs += sub.dirs;
        files += sub.files;
        totalSize += sub.totalSize;
      }
    } else {
      files++;
      totalSize += e.size || 0;
    }
  });
  return { dirs, files, totalSize };
}

function updateStats(filteredEntries) {
  const src = filteredEntries || fileTreeData;
  const stats = countEntries(src);
  statDirs.textContent = stats.dirs;
  statFiles.textContent = stats.files;
  statTotal.textContent = formatSize(stats.totalSize);
}

function entryMatches(entry, filter) {
  if (filter === '') return true;
  if (entry.name.toLowerCase().includes(filter)) return true;
  if (entry.is_dir && Array.isArray(entry.children)) {
    return entry.children.some(child => entryMatches(child, filter));
  }
  return false;
}

function renderEntry(entry, filter, idx) {
  const matchSelf = filter === '' || entry.name.toLowerCase().includes(filter);
  const childrenArr = entry.is_dir && Array.isArray(entry.children) ? entry.children : [];
  const childrenMatch = childrenArr.filter(c => entryMatches(c, filter));
  const hasVisibleChildren = childrenMatch.length > 0;
  const lazy = entry.is_dir && !Array.isArray(entry.children);
  const visible = matchSelf || hasVisibleChildren || lazy;

  if (!visible || (filter !== '' && !entry.is_dir && !matchSelf)) return null;

  const li = document.createElement('li');
  if (idx !== undefined) li.style.animationDelay = `${idx * 0.03}s`;

  const div = document.createElement('div');
  div.className = `entry ${entry.is_dir ? 'dir' : 'file'}`;
  div.dataset.name = entry.name;
  div.dataset.isDir = entry.is_dir ? '1' : '0';

  const arrow = document.createElement('span');
  arrow.className = 'arrow';
  arrow.textContent = entry.is_dir && (hasVisibleChildren || lazy) ? '▶' : '';

  const icon = document.createElement('span');
  icon.className = 'icon';
  icon.innerHTML = getIcon(entry.name, entry.is_dir);

  const nameSpan = document.createElement('span');
  nameSpan.className = 'name';
  if (filter !== '' && matchSelf) {
    nameSpan.innerHTML = highlightMatch(entry.name, filter);
  } else {
    nameSpan.textContent = entry.name;
  }

  const sizeSpan = document.createElement('span');
  sizeSpan.className = 'size';
  sizeSpan.textContent = entry.is_dir ? '' : formatSize(entry.size || 0);

  div.appendChild(arrow);
  div.appendChild(icon);
  div.appendChild(nameSpan);
  div.appendChild(sizeSpan);

  div.addEventListener('click', (e) => {
    e.stopPropagation();
    if (entry.is_dir) {
      if (!Array.isArray(entry.children)) {
        loadChildren(entry);
      } else if (entry.children.length > 0) {
        toggleChildren(li, div);
      }
    }
    selectEntry(div);
  });

  if (!entry.is_dir && isTextFile(entry.name)) {
    div.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      const fp = entry._path || entry.name;
      openFile(entry.name, fp);
    });
  }

  li.appendChild(div);

  if (hasVisibleChildren) {
    arrow.classList.add('open');
    const childrenDiv = document.createElement('div');
    childrenDiv.className = 'children expanded';
    li.appendChild(childrenDiv);
    renderTree(childrenMatch, childrenDiv);
  } else if (lazy) {
    const childrenDiv = document.createElement('div');
    childrenDiv.className = 'children collapsed';
    li.appendChild(childrenDiv);
  }

  return li;
}

function highlightMatch(text, filter) {
  const idx = text.toLowerCase().indexOf(filter.toLowerCase());
  if (idx === -1) return escapeHtml(text);
  const before = escapeHtml(text.substring(0, idx));
  const match = escapeHtml(text.substring(idx, idx + filter.length));
  const after = escapeHtml(text.substring(idx + filter.length));
  return `${before}<mark class="hl">${match}</mark>${after}`;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function filterEntries(entries, filter) {
  if (filter === '') return entries;
  return entries.reduce((acc, entry) => {
    if (entryMatches(entry, filter)) {
      const e = { ...entry };
      if (e.is_dir && Array.isArray(e.children)) {
        e.children = filterEntries(e.children, filter);
      }
      acc.push(e);
    }
    return acc;
  }, []);
}

async function loadChildren(entry) {
  const parentPath = entry._path || entry.name;
  const path = parentPath;
  try {
    const resp = await fetch(`/api/fs?path=${encodeURIComponent(path)}&depth=1`);
    if (!resp.ok) return;
    const data = await resp.json();
    const children = data.entries || [];
    children.forEach(c => c._path = parentPath + '/' + c.name);
    entry.children = children;
    refreshView();
  } catch (err) {
    entry.children = [];
    refreshView();
  }
}

function refreshView() {
  const filter = searchInput.value.trim().toLowerCase();
  if (filter !== '') {
    searchServer(filter);
    return;
  }
  const visible = filterEntries(fileTreeData, filter);
  renderTree(visible, treeEl);
  updateStats(visible);
}

function renderTree(entries, container) {
  if (!entries || entries.length === 0) {
    container.innerHTML = '<div class="empty">No entries found</div>';
    return;
  }

  const ul = document.createElement('ul');
  const filter = searchInput.value.toLowerCase();

  entries.forEach((entry, idx) => {
    const li = renderEntry(entry, filter, idx);
    if (li) ul.appendChild(li);
  });

  container.innerHTML = '';
  if (ul.children.length === 0) {
    container.innerHTML = '<div class="empty">No matching entries</div>';
  } else {
    container.appendChild(ul);
  }
}

function toggleChildren(li, entryDiv) {
  const childrenDiv = li.querySelector('.children');
  const arrow = entryDiv.querySelector('.arrow');
  if (!childrenDiv) return;

  const isCollapsed = childrenDiv.classList.contains('collapsed');
  if (isCollapsed) {
    childrenDiv.classList.remove('collapsed');
    childrenDiv.classList.add('expanded');
    arrow.classList.add('open');
  } else {
    childrenDiv.classList.add('collapsed');
    childrenDiv.classList.remove('expanded');
    arrow.classList.remove('open');
  }
}

function selectEntry(div) {
  if (selectedEntry) {
    selectedEntry.classList.remove('selected');
  }
  div.classList.add('selected');
  selectedEntry = div;
}

// ── Code Editor ──
const appEl = document.querySelector('.app');
const mainEl = document.querySelector('.main');
const editorPane = document.querySelector('.editor-pane');
const editorTextarea = document.getElementById('editorTextarea');
const editorHighlight = document.getElementById('editorHighlight');
const editorFilename = document.getElementById('editorFilename');
const editorLang = document.getElementById('editorLang');
const editorDot = document.getElementById('editorDot');
const editorClose = document.getElementById('editorClose');
const savedMsg = document.getElementById('savedMsg');
let editorPath = null;
let editorModified = false;
let highlightTimer = null;

function highlightEditor() {
  const lang = detectLang(editorFilename.textContent || '');
  editorHighlight.innerHTML = highlightCode(editorTextarea.value, lang);
}

function openFile(name, path) {
  editorPath = path;
  editorFilename.textContent = name;
  const lang = detectLang(name);
  editorLang.textContent = lang || 'text';
  editorLang.style.display = lang ? '' : 'none';
  editorDot.classList.remove('dirty');
  editorModified = false;

  appEl.classList.add('editor-open');
  mainEl.classList.add('split');
  editorTextarea.value = '';

  fetch(`/api/file?path=${encodeURIComponent(path)}`)
    .then(r => r.ok ? r.json() : Promise.reject(r))
    .then(data => {
      editorTextarea.value = data.content;
      highlightEditor();
      editorTextarea.scrollTop = 0;
      editorHighlight.parentElement.scrollTop = 0;
    })
    .catch(() => {
      editorTextarea.value = '// Failed to load file';
      highlightEditor();
    });
}

function closeEditor() {
  if (editorModified && !confirm('You have unsaved changes. Close anyway?')) return;
  editorPath = null;
  editorModified = false;
  editorDot.classList.remove('dirty');
  editorTextarea.value = '';
  editorHighlight.innerHTML = '';
  editorFilename.textContent = '';
  editorLang.textContent = '';
  appEl.classList.remove('editor-open');
  mainEl.classList.remove('split');
}

function saveFile() {
  if (!editorPath) return;
  fetch(`/api/file?path=${encodeURIComponent(editorPath)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content: editorTextarea.value }),
  })
    .then(r => r.json())
    .then(data => {
      if (data.ok) {
        editorModified = false;
        editorDot.classList.remove('dirty');
        savedMsg.classList.add('show');
        setTimeout(() => savedMsg.classList.remove('show'), 1500);
      }
    })
    .catch(() => alert('Failed to save file'));
}

editorTextarea.addEventListener('input', () => {
  editorModified = true;
  editorDot.classList.add('dirty');
  clearTimeout(highlightTimer);
  highlightTimer = setTimeout(highlightEditor, 100);
});

editorTextarea.addEventListener('scroll', () => {
  editorHighlight.parentElement.scrollTop = editorTextarea.scrollTop;
  editorHighlight.parentElement.scrollLeft = editorTextarea.scrollLeft;
});

editorTextarea.addEventListener('keydown', (e) => {
  if (e.key === 'Tab') {
    e.preventDefault();
    const start = editorTextarea.selectionStart;
    editorTextarea.value = editorTextarea.value.slice(0, start) + '    ' + editorTextarea.value.slice(editorTextarea.selectionEnd);
    editorTextarea.selectionStart = editorTextarea.selectionEnd = start + 4;
    editorTextarea.dispatchEvent(new Event('input'));
  }
  if ((e.ctrlKey || e.metaKey) && e.key === 's') {
    e.preventDefault();
    saveFile();
  }
});

editorClose.addEventListener('click', closeEditor);

async function loadDirectory(path) {
  treeEl.innerHTML = '<div class="loader"><div class="ring"></div>SCANNING...</div>';

  try {
    const resp = await fetch(`/api/fs?path=${encodeURIComponent(path)}&depth=1`);
    if (!resp.ok) {
      treeEl.innerHTML = '<div class="empty">Failed to load directory</div>';
      return;
    }

    const data = await resp.json();
    fileTreeData = data.entries || [];
    fileTreeData.forEach(e => e._path = e.name);
    currentPath = data.path || path;
    currentPathEl.textContent = '/' + (currentPath === '.' ? '' : currentPath);

    refreshView();
  } catch (err) {
    treeEl.innerHTML = '<div class="empty">Connection error</div>';
  }
}

async function searchServer(q) {
  treeEl.innerHTML = '<div class="loader"><div class="ring"></div>SEARCHING...</div>';
  try {
    const resp = await fetch(`/api/search?q=${encodeURIComponent(q)}`);
    if (!resp.ok) {
      treeEl.innerHTML = '<div class="empty">Search failed</div>';
      return;
    }
    const data = await resp.json();
    renderSearchResults(data.hits || [], q);
  } catch (err) {
    treeEl.innerHTML = '<div class="empty">Search error</div>';
  }
}

function renderSearchResults(hits, q) {
  statDirs.textContent = hits.filter(h => h.is_dir).length;
  statFiles.textContent = hits.filter(h => !h.is_dir).length;
  statTotal.textContent = formatSize(hits.reduce((s, h) => s + (h.is_dir ? 0 : h.size), 0));

  if (hits.length === 0) {
    treeEl.innerHTML = `<div class="empty">No matches for "${escapeHtml(q)}"</div>`;
    return;
  }

  const ul = document.createElement('ul');
  hits.forEach((hit, idx) => {
    const li = document.createElement('li');
    li.style.animationDelay = `${Math.min(idx, 40) * 0.02}s`;

    const div = document.createElement('div');
    div.className = `entry ${hit.is_dir ? 'dir' : 'file'}`;
    div.dataset.name = hit.name;
    div.dataset.isDir = hit.is_dir ? '1' : '0';

    const icon = document.createElement('span');
    icon.className = 'icon';
    icon.innerHTML = getIcon(hit.name, hit.is_dir);

    const nameSpan = document.createElement('span');
    nameSpan.className = 'name';
    nameSpan.innerHTML = highlightMatch(hit.name, q);

    const pathSpan = document.createElement('span');
    pathSpan.className = 'size';
    pathSpan.textContent = hit.path;

    div.appendChild(icon);
    div.appendChild(nameSpan);
    div.appendChild(pathSpan);

    div.addEventListener('click', (e) => {
      e.stopPropagation();
      selectEntry(div);
    });

    if (!hit.is_dir && isTextFile(hit.name)) {
      div.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        openFile(hit.name, hit.path);
      });
    }

    li.appendChild(div);
    ul.appendChild(li);
  });

  treeEl.innerHTML = '';
  treeEl.appendChild(ul);
}

let searchTimer = null;
searchInput.addEventListener('input', () => {
  const q = searchInput.value.trim();
  clearTimeout(searchTimer);
  if (q === '') {
    refreshView();
    return;
  }
  searchTimer = setTimeout(() => searchServer(q), 200);
});

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape') {
    if (editorPath) {
      closeEditor();
      return;
    }
    clearTimeout(searchTimer);
    searchInput.value = '';
    refreshView();
    searchInput.blur();
  }
});

loadDirectory('.');
</script>
</body>
</html>
"##;
