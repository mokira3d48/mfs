'use strict';

// ════════════════════════════════════════════════════════════
//  Utilitaires
// ════════════════════════════════════════════════════════════
const $ = (id) => document.getElementById(id);
const htmlEl = document.documentElement;

function escapeHtml(str) {
  const d = document.createElement('div');
  d.textContent = str;
  return d.innerHTML;
}

function formatSize(bytes) {
  if (!bytes) return '—';
  const units = ['o', 'Ko', 'Mo', 'Go', 'To'];
  let i = 0, s = bytes;
  while (s >= 1024 && i < units.length - 1) { s /= 1024; i++; }
  return (i === 0 ? String(s) : s.toLocaleString('fr', { maximumFractionDigits: 1 })) + ' ' + units[i];
}

const extOf = (name) => (name.includes('.') ? name.split('.').pop().toLowerCase() : '');
const dirOf = (path) => (path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '');

function toast(message, type = 'info', ms = 2600) {
  const el = document.createElement('div');
  el.className = 'toast ' + type;
  el.textContent = message;
  $('toasts').appendChild(el);
  setTimeout(() => {
    el.classList.add('out');
    setTimeout(() => el.remove(), 300);
  }, ms);
}

// ════════════════════════════════════════════════════════════
//  Types de fichiers & icônes
// ════════════════════════════════════════════════════════════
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
  proto:'protobuf',cmake:'cmake',makefile:'makefile',dockerfile:'dockerfile',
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
const isTextFile = (n) => !BINARY_EXTS.has(extOf(n));
const isImageFile = (n) => /^(png|jpg|jpeg|gif|svg|ico|webp|bmp)$/.test(extOf(n));
const detectLang = (n) => EXT_LANG[extOf(n)] || EXT_LANG[n.toLowerCase()] || null;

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
  config: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M9 13h6"/><path d="M9 17h3"/>',
  database: '<ellipse cx="12" cy="5" rx="9" ry="3"/><path d="M3 5V19A9 3 0 0 0 21 19V5"/><path d="M3 12A9 3 0 0 0 21 12"/>',
};
const ICON_MAP = {
  code: 'rs py js mjs cjs ts jsx tsx c h cpp hpp cc hh go java rb php swift kt lua dart wasm cs fs clj ex exs pl pm scala r m',
  web: 'html htm vue svelte css scss sass less styl',
  config: 'json toml yaml yml env ini cfg conf properties xml gitignore',
  image: 'png jpg jpeg gif svg ico webp bmp tiff tif avif',
  audio: 'mp3 wav ogg oga flac m4a aac wma',
  video: 'mp4 mov mkv webm avi m4v wmv',
  archive: 'zip tar gz bz2 xz rar 7z zst',
  pdf: 'pdf epub',
  lock: 'lock pem key p12 crt gpg',
  terminal: 'sh bash zsh fish cmd bat ps1',
  database: 'sqlite sqlite3 db sql dbf',
  text: 'txt md markdown log csv tsv rst tex adoc',
};
const EXT_ICON = {};
Object.entries(ICON_MAP).forEach(([k, exts]) => exts.split(' ').forEach((e) => { EXT_ICON[e] = k; }));

function iconKey(name, isDir) { return isDir ? 'folder' : (EXT_ICON[extOf(name)] || 'file'); }
function iconSvg(key) {
  return `<svg viewBox="0 0 24 24">${ICON_PATHS[key]}</svg>`;
}
function iconHtml(name, isDir) {
  const k = iconKey(name, isDir);
  return `<span class="ic-${k}" style="display:inline-grid">${iconSvg(k)}</span>`;
}
const DOWNLOAD_SVG = '<svg viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/></svg>';
const CHEVRON_SVG = '<svg viewBox="0 0 24 24"><path d="m9 6 6 6-6 6"/></svg>';

const downloadUrl = (path) => '/api/download?path=' + encodeURIComponent(path);

function triggerDownload(path, name) {
  const a = document.createElement('a');
  a.href = downloadUrl(path);
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

// ════════════════════════════════════════════════════════════
//  Thème
// ════════════════════════════════════════════════════════════
const SUN = '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg>';
const MOON = '<svg viewBox="0 0 24 24"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>';
let aceEditor = null;

function setTheme(theme) {
  htmlEl.setAttribute('data-theme', theme);
  $('themeToggle').innerHTML = theme === 'dark' ? SUN : MOON;
  $('themeToggle').title = theme === 'dark' ? 'Passer en thème clair' : 'Passer en thème sombre';
  localStorage.setItem('mfs-theme', theme);
  if (aceEditor) aceEditor.setTheme(theme === 'dark' ? 'ace/theme/monokai' : 'ace/theme/chrome');
}
setTheme(localStorage.getItem('mfs-theme') ||
  (window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'));
$('themeToggle').addEventListener('click', () => {
  setTheme(htmlEl.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
});

// ════════════════════════════════════════════════════════════
//  Boîte de confirmation (modifications non enregistrées)
// ════════════════════════════════════════════════════════════
function askUnsaved(name) {
  return new Promise((resolve) => {
    const ov = $('confirmOverlay');
    $('confirmText').textContent = `« ${name} » a été modifié. Voulez-vous enregistrer vos changements avant de continuer ?`;
    const done = (v) => {
      ov.classList.remove('show');
      $('confirmSave').onclick = $('confirmDiscard').onclick = $('confirmCancel').onclick = null;
      resolve(v);
    };
    $('confirmSave').onclick = () => done('save');
    $('confirmDiscard').onclick = () => done('discard');
    $('confirmCancel').onclick = () => done('cancel');
    ov.classList.add('show');
    $('confirmSave').focus();
  });
}

// Retourne true si on peut quitter le fichier en cours d'édition
async function canLeaveEditor() {
  if (!editor.modified) return true;
  const choice = await askUnsaved(editor.name);
  if (choice === 'cancel') return false;
  if (choice === 'save') return await saveFile();
  return true;
}

// ════════════════════════════════════════════════════════════
//  Vues (état vide / fiche / éditeur / aperçu)
// ════════════════════════════════════════════════════════════
const VIEWS = { empty: 'viewEmpty', info: 'viewInfo', editor: 'viewEditor', preview: 'viewPreview' };
let currentView = 'empty';
let current = null; // { path, name, kind }

function showView(name) {
  if (name !== 'preview' && previewActive) closeRendererState();
  currentView = name;
  Object.entries(VIEWS).forEach(([k, id]) => { $(id).hidden = k !== name; });
  if (name === 'editor' && aceEditor) requestAnimationFrame(() => aceEditor.resize(true));
  if (name === 'preview') requestAnimationFrame(fitImage);
  if (name === 'empty') current = null;
  renderBreadcrumb();
  markSelection();
}

// ════════════════════════════════════════════════════════════
//  Arborescence
// ════════════════════════════════════════════════════════════
const treeEl = $('tree');
const searchInput = $('searchInput');
let serverRoot = '';
let rootNodes = [];
let selectedPath = null;
let searchMode = false;
let searchHits = [];
let searchSeq = 0;
let rowMap = new Map(); // path -> {node|hit}

function makeNode(e, parentPath) {
  const path = parentPath ? parentPath + '/' + e.name : e.name;
  return {
    name: e.name, is_dir: e.is_dir, size: e.size || 0, path,
    children: Array.isArray(e.children) ? e.children.map((c) => makeNode(c, path)) : null,
    expanded: false,
  };
}

async function fetchDir(path) {
  const r = await fetch(`/api/fs?path=${encodeURIComponent(path || '.')}&depth=1`);
  if (!r.ok) throw new Error('fs');
  const data = await r.json();
  return (data.entries || []).map((e) => makeNode(e, path === '.' ? '' : path));
}

async function loadChildren(node) {
  if (node.loading) return;
  node.loading = true;
  try { node.children = await fetchDir(node.path); }
  catch { node.children = []; toast(`Impossible de lire « ${node.name} »`, 'error'); }
  node.loading = false;
}

function findNode(path) {
  let list = rootNodes, found = null;
  for (const part of path.split('/')) {
    found = (list || []).find((n) => n.name === part);
    if (!found) return null;
    list = found.children;
  }
  return found;
}

function visibleRows(nodes = rootNodes, depth = 0, out = []) {
  for (const n of nodes) {
    out.push({ node: n, depth });
    if (n.is_dir && n.expanded && n.children) {
      if (n.children.length === 0) out.push({ empty: true, depth: depth + 1, key: n.path + '/∅' });
      else visibleRows(n.children, depth + 1, out);
    }
  }
  return out;
}

function skeleton() {
  const widths = [70, 55, 82, 48, 64, 76, 52];
  treeEl.innerHTML = '<div class="skeleton">' + widths.map((w) => `<i style="width:${w}%"></i>`).join('') + '</div>';
}

function rowHtml(node, depth, opts = {}) {
  const sel = node.path === selectedPath ? ' selected' : '';
  const hasKids = node.is_dir && !(Array.isArray(node.children) && node.children.length === 0);
  const arrow = opts.flat
    ? ''
    : `<span class="arrow ${node.is_dir && node.expanded ? 'open' : ''} ${hasKids ? '' : 'none'}">${CHEVRON_SVG}</span>`;
  const name = opts.hl ? highlight(node.name, opts.hl) : escapeHtml(node.name);
  const sub = opts.flat && dirOf(node.path) ? `<span class="sub" title="${escapeHtml(dirOf(node.path))}"><bdi>${escapeHtml(dirOf(node.path))}</bdi></span>` : '';
  const size = !node.is_dir ? `<span class="size hide-on-hover">${formatSize(node.size)}</span>` : '';
  const dl = node.is_dir
    ? `<button class="download" data-act="zip" title="Télécharger en .zip" aria-label="Télécharger ${escapeHtml(node.name)}">${DOWNLOAD_SVG}</button>`
    : `<a class="download" data-act="dl" href="${downloadUrl(node.path)}" download="${escapeHtml(node.name)}" title="Télécharger" aria-label="Télécharger ${escapeHtml(node.name)}">${DOWNLOAD_SVG}</a>`;
  const aria = node.is_dir && !opts.flat ? ` aria-expanded="${!!node.expanded}"` : '';
  return `<div class="entry${sel}" role="treeitem" aria-level="${depth + 1}"${aria} data-path="${escapeHtml(node.path)}" style="padding-left:${4 + depth * 16}px" title="${escapeHtml(node.path)}">
    ${arrow}<span class="icon">${iconHtml(node.name, node.is_dir)}</span><span class="name">${name}</span>${sub}${size}${dl}</div>`;
}

function highlight(text, q) {
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return escapeHtml(text);
  return escapeHtml(text.slice(0, i)) + '<mark class="hl">' + escapeHtml(text.slice(i, i + q.length)) + '</mark>' + escapeHtml(text.slice(i + q.length));
}

function renderTree() {
  const scroll = treeEl.scrollTop;
  rowMap = new Map();
  const stats = $('treeStats');

  if (searchMode) {
    const q = searchInput.value.trim();
    if (searchHits.length === 0) {
      treeEl.innerHTML = `<div class="tree-msg"><strong>Aucun résultat</strong>Rien ne correspond à « ${escapeHtml(q)} ».</div>`;
    } else {
      treeEl.innerHTML = searchHits.map((h) => {
        const n = { name: h.name, is_dir: h.is_dir, size: h.size, path: h.path };
        rowMap.set(n.path, n);
        return rowHtml(n, 0, { flat: true, hl: q });
      }).join('');
    }
    stats.innerHTML = `<span>${searchHits.length} résultat${searchHits.length > 1 ? 's' : ''}</span>`;
    return;
  }

  const rows = visibleRows();
  if (rows.length === 0) {
    treeEl.innerHTML = '<div class="tree-msg"><strong>Dossier vide</strong>Aucun fichier à afficher.</div>';
  } else {
    treeEl.innerHTML = rows.map((r) => {
      if (r.empty) return `<div class="entry" style="padding-left:${4 + r.depth * 16 + 22}px;cursor:default;color:var(--muted);font-style:italic">Dossier vide</div>`;
      rowMap.set(r.node.path, r.node);
      return rowHtml(r.node, r.depth);
    }).join('');
  }
  const real = rows.filter((r) => !r.empty);
  const dirs = real.filter((r) => r.node.is_dir).length;
  stats.innerHTML = `<span>${dirs} dossier${dirs > 1 ? 's' : ''} · ${real.length - dirs} fichier${real.length - dirs > 1 ? 's' : ''}</span>`;
  treeEl.scrollTop = scroll;
}

function markSelection() {
  const active = current ? current.path : null;
  treeEl.querySelectorAll('.entry.selected').forEach((e) => e.classList.remove('selected'));
  const sel = selectedPath ?? active;
  if (sel == null) return;
  const row = [...treeEl.querySelectorAll('.entry[data-path]')].find((e) => e.dataset.path === sel);
  if (row) row.classList.add('selected');
}

function scrollToRow(path) {
  const row = [...treeEl.querySelectorAll('.entry[data-path]')].find((e) => e.dataset.path === path);
  if (row) row.scrollIntoView({ block: 'nearest' });
}

async function toggleDir(node, force) {
  const open = force === undefined ? !node.expanded : force;
  node.expanded = open;
  if (open && node.children === null) {
    renderTree();
    await loadChildren(node);
  }
  renderTree();
}

// Déplie les dossiers parents d'un chemin et le sélectionne
async function revealPath(path, { select = true } = {}) {
  if (!path) { selectedPath = null; renderTree(); treeEl.scrollTop = 0; return; }
  const parts = path.split('/');
  let list = rootNodes, acc = '';
  for (let i = 0; i < parts.length; i++) {
    acc = acc ? acc + '/' + parts[i] : parts[i];
    const node = (list || []).find((n) => n.name === parts[i]);
    if (!node) break;
    if (node.is_dir && (i < parts.length - 1 || select)) {
      node.expanded = true;
      if (node.children === null) await loadChildren(node);
    }
    list = node.children;
  }
  if (select) selectedPath = path;
  renderTree();
  scrollToRow(path);
}

function collapseAll() {
  const walk = (nodes) => nodes.forEach((n) => { n.expanded = false; if (n.children) walk(n.children); });
  walk(rootNodes);
  renderTree();
  treeEl.scrollTop = 0;
}

async function refreshTree({ silent = false } = {}) {
  const expanded = new Set();
  const collect = (nodes) => nodes.forEach((n) => { if (n.expanded) expanded.add(n.path); if (n.children) collect(n.children); });
  collect(rootNodes);
  try {
    rootNodes = await fetchDir('.');
    const restore = async (nodes) => {
      await Promise.all(nodes.filter((n) => n.is_dir && expanded.has(n.path)).map(async (n) => {
        n.expanded = true;
        await loadChildren(n);
        await restore(n.children || []);
      }));
    };
    await restore(rootNodes);
    if (searchMode) await runSearch(searchInput.value.trim()); else renderTree();
    if (!silent) toast('Liste actualisée', 'success', 1600);
  } catch {
    treeEl.innerHTML = '<div class="tree-msg"><strong>Connexion impossible</strong>Le serveur ne répond pas.</div>';
  }
}

// ── Interactions sur l'arborescence ──
treeEl.addEventListener('click', async (e) => {
  const dl = e.target.closest('.download');
  const row = e.target.closest('.entry[data-path]');
  if (dl) {
    e.stopPropagation();
    if (dl.dataset.act === 'zip' && row) {
      e.preventDefault();
      const n = rowMap.get(row.dataset.path);
      startDirDownload(n.path, n.name);
    }
    return;
  }
  if (!row) return;
  treeEl.focus({ preventScroll: true });
  await activate(rowMap.get(row.dataset.path), e.target.closest('.arrow') != null);
});

async function activate(node, arrowOnly = false) {
  if (!node) return;
  if (node.is_dir) {
    if (searchMode) { await leaveSearch(); await revealPath(node.path); return; }
    selectedPath = node.path;
    await toggleDir(node);
    renderBreadcrumb();
    return;
  }
  selectedPath = node.path;
  markSelection();
  await openEntry(node);
}

treeEl.addEventListener('keydown', async (e) => {
  const paths = [...treeEl.querySelectorAll('.entry[data-path]')].map((x) => x.dataset.path);
  if (!paths.length) return;
  let i = paths.indexOf(selectedPath);
  const node = i >= 0 ? rowMap.get(paths[i]) : null;
  const move = (idx) => {
    idx = Math.max(0, Math.min(paths.length - 1, idx));
    selectedPath = paths[idx];
    markSelection(); scrollToRow(selectedPath); renderBreadcrumb();
  };
  switch (e.key) {
    case 'ArrowDown': e.preventDefault(); move(i + 1); break;
    case 'ArrowUp': e.preventDefault(); move(i < 0 ? 0 : i - 1); break;
    case 'Home': e.preventDefault(); move(0); break;
    case 'End': e.preventDefault(); move(paths.length - 1); break;
    case 'ArrowRight':
      if (node && node.is_dir && !searchMode) { e.preventDefault(); if (!node.expanded) await toggleDir(node, true); else move(i + 1); }
      break;
    case 'ArrowLeft':
      if (node && !searchMode) {
        e.preventDefault();
        if (node.is_dir && node.expanded) await toggleDir(node, false);
        else if (dirOf(node.path)) { selectedPath = dirOf(node.path); markSelection(); scrollToRow(selectedPath); renderBreadcrumb(); }
      }
      break;
    case 'Enter': case ' ':
      if (node) { e.preventDefault(); await activate(node); }
      break;
  }
});

$('btnRefresh').addEventListener('click', () => refreshTree());
$('btnCollapse').addEventListener('click', collapseAll);

// ── Recherche ──
async function runSearch(q) {
  const seq = ++searchSeq;
  try {
    const r = await fetch('/api/search?q=' + encodeURIComponent(q));
    if (!r.ok) throw new Error();
    const data = await r.json();
    if (seq !== searchSeq) return;
    searchHits = data.hits || [];
    renderTree();
  } catch {
    if (seq !== searchSeq) return;
    treeEl.innerHTML = '<div class="tree-msg"><strong>Recherche impossible</strong>Réessayez dans un instant.</div>';
  }
}

async function leaveSearch() {
  clearTimeout(searchTimer);
  searchSeq++;
  searchInput.value = '';
  $('searchInput').closest('.search').classList.remove('has-text');
  searchMode = false;
  searchHits = [];
}

let searchTimer = null;
searchInput.addEventListener('input', () => {
  const q = searchInput.value.trim();
  searchInput.closest('.search').classList.toggle('has-text', searchInput.value !== '');
  clearTimeout(searchTimer);
  if (!q) { clearSearch(); return; }
  searchMode = true;
  if (!searchHits.length) treeEl.innerHTML = '<div class="tree-msg"><div class="ring" style="margin:0 auto 10px"></div>Recherche…</div>';
  searchTimer = setTimeout(() => runSearch(q), 180);
});

async function clearSearch() {
  await leaveSearch();
  renderTree();
  const target = current ? current.path : selectedPath;
  if (target) revealPath(target, { select: false });
}
$('searchClear').addEventListener('click', (e) => { e.preventDefault(); clearSearch(); searchInput.focus(); });

// ── Fil d'Ariane ──
function renderBreadcrumb() {
  const bc = $('breadcrumb');
  const path = current ? current.path : (selectedPath || '');
  const rootName = serverRoot ? serverRoot.split('/').filter(Boolean).pop() || '/' : 'Racine';
  const parts = path ? path.split('/') : [];
  let html = `<button class="crumb${parts.length ? '' : ' last'}" data-p="" title="${escapeHtml(serverRoot)}">${escapeHtml(rootName)}</button>`;
  let acc = '';
  parts.forEach((p, i) => {
    acc = acc ? acc + '/' + p : p;
    const last = i === parts.length - 1;
    html += `<span class="sep">›</span><button class="crumb${last ? ' last' : ''}" data-p="${escapeHtml(acc)}">${escapeHtml(p)}</button>`;
  });
  bc.innerHTML = html;
  bc.scrollLeft = bc.scrollWidth;
}
$('breadcrumb').addEventListener('click', async (e) => {
  const c = e.target.closest('.crumb');
  if (!c || c.classList.contains('last')) return;
  if (searchMode) await clearSearch();
  const p = c.dataset.p;
  if (!p) { selectedPath = null; renderTree(); renderBreadcrumb(); return; }
  await revealPath(p);
  renderBreadcrumb();
});

// ════════════════════════════════════════════════════════════
//  Ouverture d'un élément
// ════════════════════════════════════════════════════════════
async function openEntry(node) {
  if (current && current.path === node.path && currentView !== 'info') { closeSidebarOnMobile(); return; }
  if (currentView === 'editor' && !(await canLeaveEditor())) { markSelection(); return; }
  closeSidebarOnMobile();
  if (isImageFile(node.name)) return openImage(node);
  if (isTextFile(node.name)) return openFile(node);
  showInfo(node, 'Ce type de fichier ne peut pas être affiché dans le navigateur, mais vous pouvez le télécharger.');
}

function showInfo(node, note) {
  current = { path: node.path, name: node.name, kind: 'info' };
  const k = iconKey(node.name, false);
  $('infoIcon').innerHTML = `<span class="ic-${k}" style="display:inline-grid">${iconSvg(k)}</span>`;
  $('infoName').textContent = node.name;
  $('infoBadge').textContent = extOf(node.name) || 'Fichier';
  $('infoSize').textContent = formatSize(node.size);
  $('infoPath').textContent = (serverRoot ? serverRoot + '/' : '') + node.path;
  $('infoNote').textContent = note || '';
  $('infoDownload').onclick = () => triggerDownload(node.path, node.name);
  showView('info');
}

// ════════════════════════════════════════════════════════════
//  Éditeur (Ace)
// ════════════════════════════════════════════════════════════
const editor = { path: null, name: '', modified: false, loading: false, token: 0 };

const ACE_MODES = {
  rust:'rust',python:'python',javascript:'javascript',typescript:'typescript',c:'c_cpp',cpp:'c_cpp',
  go:'golang',java:'java',ruby:'ruby',php:'php',lua:'lua',html:'html',css:'css',scss:'scss',less:'less',
  json:'json',yaml:'yaml',toml:'toml',markdown:'markdown',shell:'sh',sql:'sql',xml:'xml',perl:'perl',
  r:'r',scala:'scala',kotlin:'kotlin',swift:'swift',dart:'dart',csharp:'csharp',clojure:'clojure',
  elixir:'elixir',protobuf:'protobuf',makefile:'makefile',dockerfile:'dockerfile',
};

function setModified(v) {
  editor.modified = v;
  $('editorDirty').hidden = !v;
  $('btnSave').disabled = !v;
  document.title = (v ? '● ' : '') + 'MFS · Explorateur de fichiers';
}

function initAce() {
  ace.config.set('basePath', '/ace/');
  aceEditor = ace.edit('editorAce');
  aceEditor.setTheme(htmlEl.getAttribute('data-theme') === 'dark' ? 'ace/theme/monokai' : 'ace/theme/chrome');
  aceEditor.setOptions({
    fontSize: 13,
    showPrintMargin: false,
    highlightActiveLine: true,
    enableBasicAutocompletion: true,
    enableSnippets: true,
    tabSize: 4,
    useSoftTabs: true,
    wrap: localStorage.getItem('mfs-wrap') === '1',
  });
  $('editorWrap').classList.toggle('active', localStorage.getItem('mfs-wrap') === '1');
  aceEditor.commands.addCommand({
    name: 'saveFile', bindKey: { win: 'Ctrl-S', mac: 'Cmd-S' }, exec: () => saveFile(),
  });
  aceEditor.session.on('change', () => { if (!editor.loading) setModified(true); });
  aceEditor.selection.on('changeCursor', updateCursorInfo);
  new ResizeObserver(() => aceEditor.resize()).observe($('editorAce'));
}

function updateCursorInfo() {
  if (!aceEditor) return;
  const p = aceEditor.getCursorPosition();
  $('editorPos').textContent = `Ln ${p.row + 1}, Col ${p.column + 1}`;
  $('editorMeta').textContent = `${aceEditor.session.getLength()} lignes`;
}

async function openFile(node) {
  const token = ++editor.token;
  if (!aceEditor) initAce();
  const lang = detectLang(node.name);
  editor.path = node.path; editor.name = node.name;
  current = { path: node.path, name: node.name, kind: 'editor' };

  $('editorFilename').textContent = node.name;
  $('editorLang').textContent = lang || 'texte';
  $('editorIcon').innerHTML = iconHtml(node.name, false);
  $('editorDownload').href = downloadUrl(node.path);
  $('editorDownload').setAttribute('download', node.name);
  setModified(false);
  showView('editor');

  editor.loading = true;
  aceEditor.session.setMode('ace/mode/' + (ACE_MODES[lang] || 'plain_text'));
  aceEditor.session.setValue('');
  aceEditor.setReadOnly(true);
  editor.loading = false;

  try {
    const r = await fetch('/api/file?path=' + encodeURIComponent(node.path));
    if (token !== editor.token) return;
    if (!r.ok) throw new Error();
    const data = await r.json();
    if (token !== editor.token) return;
    editor.loading = true;
    aceEditor.session.setValue(data.content);
    aceEditor.session.getUndoManager().reset();
    aceEditor.setReadOnly(false);
    aceEditor.moveCursorTo(0, 0);
    editor.loading = false;
    updateCursorInfo();
    aceEditor.focus();
  } catch {
    if (token !== editor.token) return;
    editor.path = null;
    toast(`« ${node.name} » n’est pas un fichier texte lisible.`, 'error', 3500);
    showInfo(node, 'Le contenu de ce fichier ne peut pas être affiché (fichier binaire ou encodage non pris en charge).');
  }
}

async function saveFile() {
  if (!editor.path || !aceEditor || !editor.modified) return true;
  try {
    const r = await fetch('/api/file?path=' + encodeURIComponent(editor.path), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ content: aceEditor.getValue() }),
    });
    const data = await r.json();
    if (!r.ok || !data.ok) throw new Error(data.error || '');
    setModified(false);
    const m = $('savedMsg');
    m.classList.add('show');
    setTimeout(() => m.classList.remove('show'), 1600);
    return true;
  } catch {
    toast('Échec de l’enregistrement', 'error', 3500);
    return false;
  }
}

async function closeViewer() {
  if (currentView === 'editor') {
    if (!(await canLeaveEditor())) return;
    editor.token++;
    editor.path = null;
    setModified(false);
  }
  if (currentView === 'preview') closeRendererState();
  showView('empty');
}

$('btnSave').addEventListener('click', saveFile);
$('editorClose').addEventListener('click', closeViewer);
$('rendererClose').addEventListener('click', closeViewer);
$('editorWrap').addEventListener('click', () => {
  if (!aceEditor) return;
  const on = !aceEditor.getOption('wrap');
  aceEditor.setOption('wrap', on);
  localStorage.setItem('mfs-wrap', on ? '1' : '0');
  $('editorWrap').classList.toggle('active', on);
});
window.addEventListener('beforeunload', (e) => {
  if (editor.modified) { e.preventDefault(); e.returnValue = ''; }
});

// ════════════════════════════════════════════════════════════
//  Aperçu d'image (zoom / déplacement)
// ════════════════════════════════════════════════════════════
const rendererImage = $('rendererImage');
const zoomViewport = $('zoomViewport');
const zoomImgEl = $('zoomImg');
const zoomLevelEl = $('zoomLevel');
let zoomLevel = 1, fitZoom = 1, panX = 0, panY = 0;
let isDragging = false, dragStartX = 0, dragStartY = 0, panStartX = 0, panStartY = 0;
let previewActive = false;

function applyZoom() {
  zoomImgEl.style.transform = `translate(${panX}px, ${panY}px) scale(${zoomLevel})`;
  zoomLevelEl.textContent = Math.round(zoomLevel * 100) + '%';
}
function calcFitZoom() {
  const vw = zoomViewport.clientWidth, vh = zoomViewport.clientHeight;
  const iw = rendererImage.naturalWidth, ih = rendererImage.naturalHeight;
  if (!vw || !vh || !iw || !ih) return 1;
  return Math.min((vw - 48) / iw, (vh - 48) / ih, 1);
}
function fitImage() {
  if (!previewActive) return;
  fitZoom = Math.max(calcFitZoom(), 0.02);
  zoomLevel = fitZoom; panX = 0; panY = 0;
  applyZoom();
}
function zoomAt(factor, cx, cy) {
  const prev = zoomLevel;
  zoomLevel = Math.max(0.05, Math.min(16, zoomLevel * factor));
  const ratio = zoomLevel / prev;
  panX = cx - ratio * (cx - panX);
  panY = cy - ratio * (cy - panY);
  applyZoom();
}
function cursorRelCenter(clientX, clientY) {
  const r = zoomViewport.getBoundingClientRect();
  return { x: clientX - r.left - r.width / 2, y: clientY - r.top - r.height / 2 };
}

zoomViewport.addEventListener('wheel', (e) => {
  if (!previewActive) return;
  e.preventDefault();
  const c = cursorRelCenter(e.clientX, e.clientY);
  zoomAt(e.deltaY < 0 ? 1.15 : 1 / 1.15, c.x, c.y);
}, { passive: false });

zoomViewport.addEventListener('mousedown', (e) => {
  if (!previewActive) return;
  isDragging = true;
  dragStartX = e.clientX; dragStartY = e.clientY; panStartX = panX; panStartY = panY;
  zoomViewport.classList.add('grabbing');
  e.preventDefault();
});
window.addEventListener('mousemove', (e) => {
  if (!isDragging) return;
  panX = panStartX + (e.clientX - dragStartX);
  panY = panStartY + (e.clientY - dragStartY);
  applyZoom();
});
window.addEventListener('mouseup', () => { isDragging = false; zoomViewport.classList.remove('grabbing'); });

zoomViewport.addEventListener('dblclick', (e) => {
  if (!previewActive) return;
  if (Math.abs(zoomLevel - fitZoom) < 0.01) {
    const c = cursorRelCenter(e.clientX, e.clientY);
    zoomAt(1 / zoomLevel, c.x, c.y);
  } else fitImage();
});

let pinch = null;
zoomViewport.addEventListener('touchstart', (e) => {
  if (e.touches.length === 1) {
    isDragging = true;
    dragStartX = e.touches[0].clientX; dragStartY = e.touches[0].clientY; panStartX = panX; panStartY = panY;
  } else if (e.touches.length === 2) {
    isDragging = false;
    pinch = { d: Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY), zoom: zoomLevel };
  }
}, { passive: true });
zoomViewport.addEventListener('touchmove', (e) => {
  e.preventDefault();
  if (e.touches.length === 1 && isDragging) {
    panX = panStartX + (e.touches[0].clientX - dragStartX);
    panY = panStartY + (e.touches[0].clientY - dragStartY);
    applyZoom();
  } else if (e.touches.length === 2 && pinch && pinch.d > 0) {
    const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    const c = cursorRelCenter((e.touches[0].clientX + e.touches[1].clientX) / 2, (e.touches[0].clientY + e.touches[1].clientY) / 2);
    zoomAt((pinch.zoom * d / pinch.d) / zoomLevel, c.x, c.y);
  }
}, { passive: false });
zoomViewport.addEventListener('touchend', () => { isDragging = false; pinch = null; });

new ResizeObserver(() => { if (previewActive) { const wasFit = Math.abs(zoomLevel - fitZoom) < 0.01; fitZoom = Math.max(calcFitZoom(), 0.02); if (wasFit) { zoomLevel = fitZoom; panX = panY = 0; } applyZoom(); } }).observe(zoomViewport);
rendererImage.addEventListener('load', () => {
  $('previewDims').textContent = `${rendererImage.naturalWidth} × ${rendererImage.naturalHeight}`;
  fitImage();
});
rendererImage.addEventListener('error', () => {
  if (previewActive) toast('Impossible de charger l’image', 'error');
});

function openImage(node) {
  previewActive = true;
  current = { path: node.path, name: node.name, kind: 'preview' };
  $('rendererFilename').textContent = node.name;
  $('previewIcon').innerHTML = iconHtml(node.name, false);
  $('previewDims').textContent = '';
  $('previewDownload').href = downloadUrl(node.path);
  $('previewDownload').setAttribute('download', node.name);
  rendererImage.src = '/api/media?path=' + encodeURIComponent(node.path);
  showView('preview');
}
function closeRendererState() {
  previewActive = false;
  rendererImage.removeAttribute('src');
}
$('zoomIn').addEventListener('click', () => zoomAt(1.25, 0, 0));
$('zoomOut').addEventListener('click', () => zoomAt(1 / 1.25, 0, 0));
$('zoomReset').addEventListener('click', fitImage);

// ════════════════════════════════════════════════════════════
//  Téléchargement de dossier (zip) avec progression
// ════════════════════════════════════════════════════════════
function startDirDownload(path, name) {
  const overlay = $('zipOverlay');
  if (overlay.classList.contains('show')) return;
  const label = $('zipLabel'), bar = $('zipBar'), pct = $('zipPercent');
  const count = $('zipCount'), errorEl = $('zipError'), cancelBtn = $('zipCancel');
  let jobId = null, pollTimer = null, wasCancelled = false;

  const setIndeterminate = (on) => bar.classList.toggle('indeterminate', on);
  const stopPoll = () => { if (pollTimer) { clearInterval(pollTimer); pollTimer = null; } };
  const hide = () => { overlay.classList.remove('show'); stopPoll(); };
  function setProgress(cur, total) {
    const p = total > 0 ? Math.min(100, Math.round(cur / total * 100)) : 0;
    bar.style.width = p + '%';
    pct.textContent = total > 0 ? p + '%' : '';
    count.textContent = total > 0 ? `${cur} / ${total} fichiers` : '';
  }
  function showError(msg) {
    stopPoll(); setIndeterminate(false);
    label.textContent = 'Échec de l’archivage';
    errorEl.textContent = msg; errorEl.style.display = 'block';
    cancelBtn.textContent = 'Fermer'; cancelBtn.onclick = hide; cancelBtn.disabled = false;
  }

  cancelBtn.textContent = 'Annuler';
  cancelBtn.disabled = false; cancelBtn.style.display = '';
  cancelBtn.onclick = () => {
    wasCancelled = true;
    if (jobId) fetch('/api/zip/cancel?job=' + encodeURIComponent(jobId)).catch(() => {});
    label.textContent = 'Annulation…'; cancelBtn.disabled = true;
    if (!jobId) hide();
  };
  errorEl.style.display = 'none';
  label.textContent = `Compression de « ${name} »…`;
  setIndeterminate(true);
  bar.style.width = '0%'; pct.textContent = ''; count.textContent = '';
  overlay.classList.add('show');

  fetch('/api/zip?path=' + encodeURIComponent(path))
    .then((r) => (r.ok ? r.json() : Promise.reject(r)))
    .then((data) => {
      jobId = data.job;
      if (wasCancelled) { fetch('/api/zip/cancel?job=' + encodeURIComponent(jobId)).catch(() => {}); hide(); return; }
      pollTimer = setInterval(() => {
        fetch('/api/zip/status?job=' + encodeURIComponent(jobId))
          .then((r) => r.json())
          .then((s) => {
            if (s.status === 'running') { setIndeterminate(false); setProgress(s.current, s.total); }
            else if (s.status === 'done') {
              stopPoll(); setProgress(s.total, s.total);
              label.textContent = `Téléchargement de « ${name} »…`;
              cancelBtn.style.display = 'none';
              location.href = '/api/zip/download?job=' + encodeURIComponent(jobId);
              setTimeout(hide, 1800);
            } else if (s.status === 'error') {
              if (wasCancelled) { hide(); return; }
              showError(s.error || 'Échec de l’archivage');
            } else showError(s.error || 'Tâche introuvable');
          })
          .catch(() => {});
      }, 300);
    })
    .catch(() => showError('Impossible de démarrer l’archivage'));
}

// ════════════════════════════════════════════════════════════
//  Mise en page : panneau latéral, redimensionnement, raccourcis
// ════════════════════════════════════════════════════════════
const isMobile = () => window.matchMedia('(max-width: 860px)').matches;
function closeSidebarOnMobile() { document.body.classList.remove('sidebar-open'); }
$('menuToggle').addEventListener('click', () => document.body.classList.toggle('sidebar-open'));
$('scrim').addEventListener('click', closeSidebarOnMobile);

(function initResizer() {
  const saved = parseInt(localStorage.getItem('mfs-sidebar-w'), 10);
  if (saved) htmlEl.style.setProperty('--sidebar-w', saved + 'px');
  const handle = $('resizer');
  let startX = 0, startW = 0;
  const move = (e) => {
    const w = Math.max(220, Math.min(window.innerWidth * 0.6, startW + e.clientX - startX));
    htmlEl.style.setProperty('--sidebar-w', w + 'px');
  };
  const up = () => {
    handle.classList.remove('drag');
    document.body.style.cursor = document.body.style.userSelect = '';
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', up);
    localStorage.setItem('mfs-sidebar-w', parseInt(getComputedStyle($('sidebar')).width, 10));
  };
  handle.addEventListener('pointerdown', (e) => {
    startX = e.clientX; startW = $('sidebar').getBoundingClientRect().width;
    handle.classList.add('drag');
    document.body.style.cursor = 'col-resize'; document.body.style.userSelect = 'none';
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
    e.preventDefault();
  });
  handle.addEventListener('dblclick', () => {
    htmlEl.style.removeProperty('--sidebar-w');
    localStorage.removeItem('mfs-sidebar-w');
  });
})();

document.addEventListener('keydown', async (e) => {
  const inAce = e.target.closest && e.target.closest('.ace_editor');
  const typing = inAce || ['INPUT', 'TEXTAREA'].includes(e.target.tagName);

  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
    e.preventDefault();
    if (currentView === 'editor') saveFile();
    return;
  }
  if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') || (e.key === '/' && !typing)) {
    e.preventDefault();
    document.body.classList.add('sidebar-open');
    searchInput.focus(); searchInput.select();
    return;
  }
  if (e.key === 'Escape') {
    if ($('confirmOverlay').classList.contains('show')) { $('confirmCancel').click(); return; }
    if (document.activeElement === searchInput || searchInput.value) {
      if (searchInput.value) { await clearSearch(); }
      searchInput.blur();
      return;
    }
    if (document.body.classList.contains('sidebar-open')) { closeSidebarOnMobile(); return; }
    if (!inAce && currentView !== 'empty') closeViewer();
  }
});

// ════════════════════════════════════════════════════════════
//  Démarrage
// ════════════════════════════════════════════════════════════
(async function start() {
  skeleton();
  try {
    const r = await fetch('/api/root');
    serverRoot = (await r.json()).root || '';
  } catch { serverRoot = ''; }
  renderBreadcrumb();
  try {
    rootNodes = await fetchDir('.');
    renderTree();
  } catch {
    treeEl.innerHTML = '<div class="tree-msg"><strong>Connexion impossible</strong>Le serveur ne répond pas.</div>';
  }
  showView('empty');
})();
