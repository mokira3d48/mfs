use actix_web::{web, App, HttpResponse, HttpServer, middleware};
use serde::Serialize;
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
  const base = currentPath === '.' ? '' : currentPath.replace(/^\.\//, '');
  const path = base ? `${base}/${entry.name}` : entry.name;
  try {
    const resp = await fetch(`/api/fs?path=${encodeURIComponent(path)}&depth=1`);
    if (!resp.ok) return;
    const data = await resp.json();
    entry.children = data.entries || [];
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
