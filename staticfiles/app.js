'use strict';

// ════════════════════════════════════════════════════════════
//  Utilitaires
// ════════════════════════════════════════════════════════════
const $ = (id) => document.getElementById(id);
const htmlEl = document.documentElement;

const HTML_ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (c) => HTML_ESC[c]);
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
const UPLOAD_SVG = '<svg viewBox="0 0 24 24"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m17 8-5-5-5 5"/><path d="M12 3v12"/></svg>';
const FOLDER_PLUS_SVG = `<svg viewBox="0 0 24 24">${ICON_PATHS.folder}<path d="M12 10v6"/><path d="M9 13h6"/></svg>`;
const FOLDER_UP_SVG = `<svg viewBox="0 0 24 24">${ICON_PATHS.folder}<path d="M12 16v-6"/><path d="m9 13 3-3 3 3"/></svg>`;
const OPEN_SVG = '<svg viewBox="0 0 24 24"><path d="M15 3h6v6"/><path d="M10 14 21 3"/><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/></svg>';
const COPY_SVG = '<svg viewBox="0 0 24 24"><rect width="14" height="14" x="8" y="8" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/></svg>';
const REFRESH_SVG = '<svg viewBox="0 0 24 24"><path d="M21 12a9 9 0 1 1-3-6.7"/><path d="M21 3v6h-6"/></svg>';
const TRASH_SVG = '<svg viewBox="0 0 24 24"><path d="M3 6h18"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>';
const CHECK_SVG = '<svg viewBox="0 0 24 24"><path d="M20 6 9 17l-5-5"/></svg>';
const SELECT_ALL_SVG = '<svg viewBox="0 0 24 24"><rect width="18" height="18" x="3" y="3" rx="2"/><path d="m9 12 2 2 4-4"/></svg>';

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
const VIEWS = { empty: 'viewEmpty', folder: 'viewFolder', info: 'viewInfo', editor: 'viewEditor', preview: 'viewPreview' };
let currentView = 'empty';
let current = null; // { path, name, kind }

function showView(name) {
  if (name !== 'preview' && previewActive) closeRendererState();
  if (currentView === 'editor' && name !== 'editor') resetEditor();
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
    if (searchMode) { await leaveSearch(); await openFolder(node.path); return; }
    // Flèche : on déplie / replie seulement. Clic sur le nom : on ouvre le dossier
    // dans l'explorateur (un second clic sur le dossier courant le replie).
    if (arrowOnly || (currentView === 'folder' && folder.path === node.path)) {
      selectedPath = node.path;
      await toggleDir(node);
      renderBreadcrumb();
      return;
    }
    await openFolder(node.path);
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
    case 'Delete':
      if (node && !searchMode) { e.preventDefault(); e.stopPropagation(); deleteEntries([node]); }
      break;
  }
});

$('btnRefresh').addEventListener('click', () => {
  refreshTree();
  if (currentView === 'folder') openFolder(folder.path, { push: false, reveal: false });
});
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
  const rootName = rootLabel();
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
  if (searchMode) await leaveSearch();
  await openFolder(c.dataset.p);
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

function resetEditor() {
  editor.token++;
  editor.path = null;
  setModified(false);
}

// Ferme le fichier ouvert et revient au dossier qui le contient
async function closeViewer() {
  if (currentView === 'editor') {
    if (!(await canLeaveEditor())) return;
    resetEditor();
  }
  const prev = current ? current.path : null;
  const back = current ? (current.kind === 'folder' ? current.path : dirOf(current.path)) : '';
  if (currentView === 'preview') closeRendererState();
  if (await openFolder(back)) { if (prev && prev !== back) selectPath(prev); }
  else showView('empty');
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
  if (editor.modified || up.active.size || up.queue.length) { e.preventDefault(); e.returnValue = ''; }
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
//  Boîte de dialogue générique
// ════════════════════════════════════════════════════════════
// Résout { value, text } : value = valeur du bouton choisi ('cancel' si Échap)
function dialog({ title, text = '', input = null, buttons }) {
  if (dialog.cancel) dialog.cancel();
  return new Promise((resolve) => {
    const ov = $('dialogOverlay'), inp = $('dlgInput'), actions = $('dlgActions');
    $('dlgTitle').textContent = title;
    $('dlgText').textContent = text;
    $('dlgText').hidden = !text;
    inp.hidden = !input;
    if (input) inp.value = input.value || '';
    actions.innerHTML = '';
    const done = (value) => {
      ov.classList.remove('show');
      dialog.cancel = null;
      inp.onkeydown = null;
      resolve({ value, text: input ? inp.value.trim() : '' });
    };
    buttons.forEach((b) => {
      const el = document.createElement('button');
      el.className = 'btn ' + (b.cls || '');
      el.textContent = b.label;
      el.onclick = () => done(b.value);
      actions.appendChild(el);
    });
    dialog.cancel = () => done('cancel');
    if (input) inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); actions.querySelector('.primary')?.click(); } };
    ov.classList.add('show');
    requestAnimationFrame(() => {
      if (input) {
        inp.focus();
        const dot = inp.value.lastIndexOf('.');
        inp.setSelectionRange(0, input.selectBase && dot > 0 ? dot : inp.value.length);
      } else actions.querySelector('.primary')?.focus();
    });
  });
}
dialog.cancel = null;
$('dialogOverlay').addEventListener('mousedown', (e) => {
  if (e.target === e.currentTarget && dialog.cancel) dialog.cancel();
});

// ════════════════════════════════════════════════════════════
//  Menu contextuel
// ════════════════════════════════════════════════════════════
const ctxMenu = $('ctxMenu');

// items : [{ label, icon, action, disabled, hint }] ou '-' pour un séparateur
function showCtx(x, y, items) {
  ctxMenu.innerHTML = items.map((it, k) => (it === '-'
    ? '<div class="ctx-sep" role="separator"></div>'
    : `<button class="ctx-item${it.danger ? ' danger' : ''}" role="menuitem" data-k="${k}"${it.disabled ? ' disabled' : ''}>${it.icon || '<svg viewBox="0 0 24 24"></svg>'}<span>${escapeHtml(it.label)}</span>${it.hint ? `<kbd>${escapeHtml(it.hint)}</kbd>` : ''}</button>`)).join('');
  ctxMenu.onclick = (e) => {
    const b = e.target.closest('.ctx-item');
    if (!b || b.disabled) return;
    hideCtx();
    items[+b.dataset.k].action();
  };
  ctxMenu.style.left = '0px'; ctxMenu.style.top = '0px';
  ctxMenu.hidden = false;
  const r = ctxMenu.getBoundingClientRect();
  ctxMenu.style.left = Math.max(8, Math.min(x, innerWidth - r.width - 8)) + 'px';
  ctxMenu.style.top = Math.max(8, Math.min(y, innerHeight - r.height - 8)) + 'px';
  ctxMenu.querySelector('.ctx-item:not([disabled])')?.focus({ preventScroll: true });
}
function hideCtx() { ctxMenu.hidden = true; }
window.addEventListener('mousedown', (e) => { if (!ctxMenu.hidden && !ctxMenu.contains(e.target)) hideCtx(); });
window.addEventListener('blur', hideCtx);
window.addEventListener('resize', hideCtx);
ctxMenu.addEventListener('keydown', (e) => {
  const btns = [...ctxMenu.querySelectorAll('.ctx-item:not([disabled])')];
  const i = btns.indexOf(document.activeElement);
  if (e.key === 'ArrowDown') { e.preventDefault(); btns[(i + 1) % btns.length]?.focus(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); btns[(i - 1 + btns.length) % btns.length]?.focus(); }
  else if (e.key === 'Tab') { e.preventDefault(); hideCtx(); }
});

function copyText(text) {
  const ok = () => toast('Chemin copié', 'success', 1600);
  if (navigator.clipboard && window.isSecureContext) {
    navigator.clipboard.writeText(text).then(ok, () => toast('Copie impossible', 'error'));
    return;
  }
  const ta = document.createElement('textarea');
  ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  try { document.execCommand('copy'); ok(); } catch { toast('Copie impossible', 'error'); }
  ta.remove();
}
const fullPath = (p) => (serverRoot ? serverRoot.replace(/\/$/, '') + (p ? '/' + p : '') : p);

function downloadEntries(list) {
  const dirs = list.filter((e) => e.is_dir), files = list.filter((e) => !e.is_dir);
  files.forEach((e, k) => setTimeout(() => triggerDownload(e.path, e.name), k * 350));
  if (dirs.length) {
    startDirDownload(dirs[0].path, dirs[0].name);
    if (dirs.length > 1) toast('Un seul dossier peut être compressé à la fois.', 'info', 3500);
  }
}

const uploadMenu = (dir) => [
  { label: 'Envoyer des fichiers ici…', icon: UPLOAD_SVG, action: () => pickUpload('files', dir) },
  { label: 'Envoyer un dossier ici…', icon: FOLDER_UP_SVG, action: () => pickUpload('dir', dir) },
  { label: 'Nouveau dossier…', icon: FOLDER_PLUS_SVG, action: () => newFolder(dir) },
];

function entryMenu(e, sel = [e]) {
  const items = [];
  if (sel.length === 1) items.push({ label: 'Ouvrir', icon: OPEN_SVG, hint: 'Entrée', action: () => openItem(e) });
  items.push({
    label: sel.length > 1 ? `Télécharger (${sel.length})` : (e.is_dir ? 'Télécharger (.zip)' : 'Télécharger'),
    icon: DOWNLOAD_SVG, action: () => downloadEntries(sel),
  });
  if (sel.length === 1 && e.is_dir) items.push('-', ...uploadMenu(e.path));
  if (sel.length === 1) items.push('-', { label: 'Copier le chemin', icon: COPY_SVG, action: () => copyText(fullPath(e.path)) });
  items.push('-', {
    label: sel.length > 1 ? `Supprimer (${sel.length})` : 'Supprimer', icon: TRASH_SVG, hint: 'Suppr', danger: true,
    action: () => deleteEntries(sel),
  });
  return items;
}

treeEl.addEventListener('contextmenu', (e) => {
  const row = e.target.closest('.entry[data-path]');
  const n = row && rowMap.get(row.dataset.path);
  if (!n) return;
  e.preventDefault();
  selectedPath = n.path;
  markSelection();
  showCtx(e.clientX, e.clientY, entryMenu(n));
});

// ════════════════════════════════════════════════════════════
//  Explorateur de dossier (icônes / détails)
// ════════════════════════════════════════════════════════════
const fItems = $('folderItems');
const joinPath = (dir, name) => (dir ? dir + '/' + name : name);
function rootLabel() { return serverRoot ? serverRoot.split('/').filter(Boolean).pop() || '/' : 'Racine'; }
const dirLabel = (p) => (p ? p.split('/').pop() : rootLabel());
const isCoarse = () => window.matchMedia('(pointer: coarse)').matches;

function loadPref(key, fallback) {
  try { const v = JSON.parse(localStorage.getItem(key)); return v ?? fallback; } catch { return fallback; }
}
const folder = {
  path: null, entries: [], history: [], idx: -1,
  sel: new Set(), anchor: null, focus: null, token: 0,
  mode: loadPref('mfs-view', 'grid') === 'list' ? 'list' : 'grid',
  sort: loadPref('mfs-sort', { key: 'name', dir: 1 }),
};

const TYPE_LABELS = {
  folder: 'Dossier', code: 'Code source', web: 'Web', config: 'Configuration', image: 'Image',
  audio: 'Audio', video: 'Vidéo', archive: 'Archive', pdf: 'Document', lock: 'Clé / certificat',
  terminal: 'Script', database: 'Base de données', text: 'Texte', file: 'Fichier',
};
function typeLabel(e) {
  if (e.is_dir) return 'Dossier';
  const x = extOf(e.name);
  const label = TYPE_LABELS[iconKey(e.name, false)];
  return x ? `${label} (${x.toUpperCase()})` : label;
}
const DATE_FMT = new Intl.DateTimeFormat('fr', { dateStyle: 'short', timeStyle: 'short' });
const formatDate = (sec) => (sec ? DATE_FMT.format(new Date(sec * 1000)) : '—');

function sortEntries(list) {
  const { key, dir } = folder.sort;
  const byName = (a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true, sensitivity: 'base' });
  return [...list].sort((a, b) => {
    if (a.is_dir !== b.is_dir) return a.is_dir ? -1 : 1;
    let c = 0;
    if (key === 'size') c = a.size - b.size;
    else if (key === 'modified') c = a.modified - b.modified;
    else if (key === 'type') c = typeLabel(a).localeCompare(typeLabel(b), 'fr');
    return (c || byName(a, b)) * dir;
  });
}

// Ouvre un dossier dans l'explorateur. Retourne true si l'ouverture a réussi.
async function openFolder(path, { push = true, reveal = true } = {}) {
  path = path || '';
  if (currentView === 'editor' && !(await canLeaveEditor())) { markSelection(); return false; }
  const token = ++folder.token;
  const spinner = setTimeout(() => {
    if (token === folder.token && folder.path !== path) fItems.innerHTML = '<div class="folder-empty"><div class="ring"></div></div>';
  }, 200);
  let entries;
  try {
    const r = await fetch(`/api/fs?path=${encodeURIComponent(path || '.')}&depth=1`);
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || '');
    entries = data.entries || [];
  } catch {
    clearTimeout(spinner);
    if (token === folder.token) {
      toast(`Impossible d’ouvrir « ${dirLabel(path)} »`, 'error');
      if (currentView === 'folder') renderFolder();
    }
    return false;
  } finally { clearTimeout(spinner); }
  if (token !== folder.token) return false;

  if (folder.path !== path) { folder.sel.clear(); folder.anchor = folder.focus = null; }
  if (push && folder.history[folder.idx] !== path) {
    folder.history = folder.history.slice(0, folder.idx + 1);
    folder.history.push(path);
    folder.idx = folder.history.length - 1;
  }
  folder.path = path;
  folder.entries = entries.map((e) => ({
    name: e.name, is_dir: e.is_dir, size: e.size || 0, modified: e.modified || 0, path: joinPath(path, e.name),
  }));
  const present = new Set(folder.entries.map((e) => e.path));
  folder.sel = new Set([...folder.sel].filter((p) => present.has(p)));
  current = { path, name: dirLabel(path), kind: 'folder' };
  showView('folder');
  renderFolder();
  if (reveal) {
    closeSidebarOnMobile();
    if (!searchMode) {
      if (path) await revealPath(path);
      else { selectedPath = null; renderTree(); }
    }
  }
  return true;
}

function historyGo(delta) {
  const j = folder.idx + delta;
  if (j < 0 || j >= folder.history.length) return;
  const prev = folder.idx;
  folder.idx = j;
  openFolder(folder.history[j], { push: false }).then((ok) => { if (!ok) { folder.idx = prev; renderFolder(); } });
}
async function goUp() {
  if (!folder.path) return;
  const from = folder.path;
  if (await openFolder(dirOf(from))) selectPath(from);
}

function thumbHtml(e) {
  const icon = iconHtml(e.name, e.is_dir);
  if (!e.is_dir && isImageFile(e.name) && e.size < 20 * 1024 * 1024) {
    return icon + `<img src="/api/media?path=${encodeURIComponent(e.path)}" loading="lazy" decoding="async" draggable="false" alt="" onerror="this.remove()">`;
  }
  return icon;
}

const SORT_COLS = [['name', 'Nom'], ['modified', 'Modifié le'], ['type', 'Type'], ['size', 'Taille']];

function renderFolder() {
  folder.entries = sortEntries(folder.entries);
  $('folderTitle').textContent = dirLabel(folder.path);
  $('folderTitle').title = fullPath(folder.path);
  $('folderIcon').innerHTML = iconHtml('', true);
  $('fBack').disabled = folder.idx <= 0;
  $('fForward').disabled = folder.idx >= folder.history.length - 1;
  $('fUp').disabled = !folder.path;
  $('fViewGrid').classList.toggle('active', folder.mode === 'grid');
  $('fViewList').classList.toggle('active', folder.mode === 'list');
  fItems.className = 'folder-items mode-' + folder.mode + (isCoarse() ? ' coarse' : '');

  if (!folder.entries.length) {
    fItems.innerHTML = `<div class="folder-empty">
      <div class="empty-illus">${FOLDER_UP_SVG}</div>
      <strong>Ce dossier est vide</strong>
      <span>Glissez-déposez des fichiers ou des dossiers ici pour les envoyer.</span></div>`;
  } else {
    let html = '';
    if (folder.mode === 'list') {
      html += '<div class="fhead">' + SORT_COLS.map(([k, label]) => {
        const on = folder.sort.key === k;
        return `<button class="fcol col-${k}${on ? ' on' : ''}" data-sort="${k}">${label}${on ? `<span class="sort-ind">${folder.sort.dir > 0 ? '▲' : '▼'}</span>` : ''}</button>`;
      }).join('') + '</div>';
    }
    html += folder.entries.map((e, i) => {
      const attrs = `class="fitem" data-i="${i}" role="option" title="${escapeHtml(e.name)}"`;
      const check = `<span class="fcheck" title="Sélectionner">${CHECK_SVG}</span>`;
      if (folder.mode === 'list') {
        return `<div ${attrs}><span class="fcell col-name">${check}${iconHtml(e.name, e.is_dir)}<span class="fname">${escapeHtml(e.name)}</span></span>`
          + `<span class="fcell col-modified">${formatDate(e.modified)}</span>`
          + `<span class="fcell col-type">${escapeHtml(typeLabel(e))}</span>`
          + `<span class="fcell col-size">${e.is_dir ? '' : formatSize(e.size)}</span></div>`;
      }
      return `<div ${attrs}>${check}<div class="fthumb">${thumbHtml(e)}</div><div class="fname">${escapeHtml(e.name)}</div></div>`;
    }).join('');
    fItems.innerHTML = html;
  }
  paintSelection();
}

function paintSelection() {
  fItems.querySelectorAll('.fitem').forEach((el) => {
    const e = folder.entries[+el.dataset.i];
    const on = folder.sel.has(e.path);
    el.classList.toggle('selected', on);
    el.setAttribute('aria-selected', on);
    el.classList.toggle('focused', e.path === folder.focus);
  });
  fItems.classList.toggle('has-sel', folder.sel.size > 0);
  $('fDelete').disabled = folder.sel.size === 0;
  const n = folder.entries.length;
  const dirs = folder.entries.filter((e) => e.is_dir).length;
  let s = `${n} élément${n > 1 ? 's' : ''}`;
  if (folder.sel.size) {
    const sel = selectedEntries();
    const bytes = sel.reduce((a, e) => a + (e.is_dir ? 0 : e.size), 0);
    s += ` · ${sel.length} sélectionné${sel.length > 1 ? 's' : ''}` + (bytes ? ` (${formatSize(bytes)})` : '');
  }
  $('folderStatus').textContent = s;
  $('folderStatusRight').textContent = n ? `${dirs} dossier${dirs > 1 ? 's' : ''} · ${n - dirs} fichier${n - dirs > 1 ? 's' : ''}` : '';
}

const selectedEntries = () => folder.entries.filter((e) => folder.sel.has(e.path));
const itemEl = (i) => fItems.querySelector(`.fitem[data-i="${i}"]`);

function selectIndex(i, { ctrl = false, shift = false } = {}) {
  const e = folder.entries[i];
  if (!e) return;
  const a = folder.anchor == null ? -1 : folder.entries.findIndex((x) => x.path === folder.anchor);
  if (shift && a >= 0) {
    const [lo, hi] = a < i ? [a, i] : [i, a];
    if (!ctrl) folder.sel.clear();
    for (let k = lo; k <= hi; k++) folder.sel.add(folder.entries[k].path);
  } else if (ctrl) {
    if (folder.sel.has(e.path)) folder.sel.delete(e.path); else folder.sel.add(e.path);
    folder.anchor = e.path;
  } else {
    folder.sel = new Set([e.path]);
    folder.anchor = e.path;
  }
  folder.focus = e.path;
  paintSelection();
  itemEl(i)?.scrollIntoView({ block: 'nearest' });
}
function selectPath(path) {
  const i = folder.entries.findIndex((e) => e.path === path);
  if (i >= 0) selectIndex(i);
}

async function openItem(e) {
  if (e.is_dir) {
    const hadFocus = fItems.contains(document.activeElement) || document.activeElement === fItems;
    if (await openFolder(e.path) && hadFocus) fItems.focus({ preventScroll: true });
    return;
  }
  selectedPath = e.path;
  await openEntry(e);
  if (currentView !== 'folder' && !searchMode) revealPath(e.path);
}

function gridCols() {
  if (folder.mode !== 'grid') return 1;
  const t = getComputedStyle(fItems).gridTemplateColumns;
  return t && t !== 'none' ? t.split(' ').length : 1;
}

fItems.addEventListener('click', (ev) => {
  const col = ev.target.closest('.fcol');
  if (col) {
    const k = col.dataset.sort;
    folder.sort = folder.sort.key === k ? { key: k, dir: -folder.sort.dir } : { key: k, dir: 1 };
    localStorage.setItem('mfs-sort', JSON.stringify(folder.sort));
    renderFolder();
    return;
  }
  if (lassoJustEnded) { lassoJustEnded = false; return; }
  const it = ev.target.closest('.fitem');
  const mod = ev.ctrlKey || ev.metaKey || ev.shiftKey;
  if (!it) {
    if (!mod && folder.sel.size) { folder.sel.clear(); paintSelection(); }
    return;
  }
  const i = +it.dataset.i;
  // Case à cocher : bascule la sélection sans ouvrir ni désélectionner le reste
  if (ev.target.closest('.fcheck')) {
    if (ev.shiftKey) selectIndex(i, { shift: true, ctrl: true });
    else selectIndex(i, { ctrl: true });
    fItems.focus({ preventScroll: true });
    return;
  }
  if (isCoarse() && !mod) {
    // Écran tactile : en mode sélection, un appui ajoute / retire ; sinon il ouvre
    if (folder.sel.size) selectIndex(i, { ctrl: true });
    else openItem(folder.entries[i]);
    return;
  }
  selectIndex(i, { ctrl: ev.ctrlKey || ev.metaKey, shift: ev.shiftKey });
  fItems.focus({ preventScroll: true });
});
fItems.addEventListener('dblclick', (ev) => {
  const it = ev.target.closest('.fitem');
  if (it && !isCoarse() && !ev.target.closest('.fcheck') && !ev.ctrlKey && !ev.metaKey && !ev.shiftKey) {
    openItem(folder.entries[+it.dataset.i]);
  }
});
// Clavier, comme dans un explorateur de fichiers :
//  flèches = sélectionner · Maj+flèches = étendre · Ctrl+flèches = déplacer le focus
//  Espace = sélectionner (Ctrl+Espace = basculer) · Ctrl+A = tout · Entrée = ouvrir
fItems.addEventListener('keydown', (ev) => {
  if (ev.altKey) return;
  const n = folder.entries.length;
  if (!n) return;
  const i = folder.entries.findIndex((e) => e.path === folder.focus);
  const cols = gridCols();
  const ctrl = ev.ctrlKey || ev.metaKey;
  const go = (j) => {
    ev.preventDefault();
    j = Math.max(0, Math.min(n - 1, j));
    if (ctrl && !ev.shiftKey) focusIndex(j);
    else selectIndex(j, { shift: ev.shiftKey, ctrl: ctrl && ev.shiftKey });
  };
  switch (ev.key) {
    case 'ArrowDown': return go(i < 0 ? 0 : i + cols);
    case 'ArrowUp': return go(i < 0 ? 0 : i - cols);
    case 'ArrowRight': if (cols > 1) go(i < 0 ? 0 : i + 1); return;
    case 'ArrowLeft': if (cols > 1) go(i < 0 ? 0 : i - 1); return;
    case 'Home': return go(0);
    case 'End': return go(n - 1);
    case 'PageDown': case 'PageUp': {
      const rows = Math.max(1, Math.floor($('folderBody').clientHeight / ((itemEl(0) || {}).offsetHeight || 34)) - 1);
      return go((i < 0 ? 0 : i) + (ev.key === 'PageDown' ? 1 : -1) * rows * cols);
    }
    case ' ':
      ev.preventDefault();
      if (i < 0) return;
      if (ctrl) selectIndex(i, { ctrl: true });
      else if (!folder.sel.has(folder.focus)) selectIndex(i, { shift: ev.shiftKey });
      return;
    case 'Enter':
      if (i >= 0) { ev.preventDefault(); openItem(folder.entries[i]); }
      return;
    case 'a': case 'A':
      if (ctrl) { ev.preventDefault(); selectAll(); }
      return;
  }
});
function focusIndex(j) {
  folder.focus = folder.entries[j].path;
  paintSelection();
  itemEl(j)?.scrollIntoView({ block: 'nearest' });
}
function selectAll() {
  folder.sel = new Set(folder.entries.map((e) => e.path));
  paintSelection();
}

fItems.addEventListener('contextmenu', (ev) => {
  ev.preventDefault();
  const it = ev.target.closest('.fitem');
  if (it) {
    const i = +it.dataset.i, e = folder.entries[i];
    if (!folder.sel.has(e.path)) selectIndex(i);
    const sel = selectedEntries();
    showCtx(ev.clientX, ev.clientY, entryMenu(sel.length === 1 ? sel[0] : e, sel));
    return;
  }
  if (folder.sel.size) { folder.sel.clear(); paintSelection(); }
  showCtx(ev.clientX, ev.clientY, [
    ...uploadMenu(folder.path),
    '-',
    { label: folder.mode === 'grid' ? 'Affichage : détails' : 'Affichage : icônes', icon: folder.mode === 'grid' ? $('fViewList').innerHTML : $('fViewGrid').innerHTML, action: () => setFolderMode(folder.mode === 'grid' ? 'list' : 'grid') },
    { label: 'Tout sélectionner', icon: SELECT_ALL_SVG, hint: 'Ctrl+A', action: selectAll, disabled: !folder.entries.length },
    { label: 'Actualiser', icon: REFRESH_SVG, action: () => refreshViews() },
    '-',
    { label: 'Copier le chemin', icon: COPY_SVG, action: () => copyText(fullPath(folder.path)) },
  ]);
});
$('folderBody').addEventListener('scroll', hideCtx, { passive: true });
// Clic dans la zone vide sous la grille : désélectionne
$('folderBody').addEventListener('click', (ev) => {
  if (lassoJustEnded) { lassoJustEnded = false; return; }
  if (ev.target === $('folderBody') && folder.sel.size) { folder.sel.clear(); paintSelection(); }
});

function setFolderMode(mode) {
  folder.mode = mode;
  localStorage.setItem('mfs-view', JSON.stringify(mode));
  renderFolder();
  if (folder.focus) itemEl(folder.entries.findIndex((e) => e.path === folder.focus))?.scrollIntoView({ block: 'nearest' });
}

async function refreshViews() {
  await Promise.all([
    refreshTree({ silent: true }),
    currentView === 'folder' ? openFolder(folder.path, { push: false, reveal: false }) : null,
  ]);
}

$('fBack').addEventListener('click', () => historyGo(-1));
$('fForward').addEventListener('click', () => historyGo(1));
$('fUp').addEventListener('click', goUp);
$('fRefresh').addEventListener('click', () => refreshViews());
$('fViewGrid').addEventListener('click', () => setFolderMode('grid'));
$('fViewList').addEventListener('click', () => setFolderMode('list'));
$('fNewFolder').addEventListener('click', () => newFolder(folder.path));
$('fDelete').addEventListener('click', () => deleteEntries(selectedEntries()));
$('fUpload').addEventListener('click', (e) => {
  const r = e.currentTarget.getBoundingClientRect();
  showCtx(r.left, r.bottom + 6, [
    { label: 'Envoyer des fichiers…', icon: UPLOAD_SVG, action: () => pickUpload('files', folder.path) },
    { label: 'Envoyer un dossier…', icon: FOLDER_UP_SVG, action: () => pickUpload('dir', folder.path) },
  ]);
});

function uniqueName(name, taken, isDir) {
  if (!taken.has(name)) return name;
  const dot = isDir ? -1 : name.lastIndexOf('.');
  const base = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : '';
  for (let n = 1; ; n++) {
    const cand = `${base} (${n})${ext}`;
    if (!taken.has(cand)) return cand;
  }
}

async function listNames(dir) {
  const r = await fetch(`/api/fs?path=${encodeURIComponent(dir || '.')}&depth=1`);
  if (!r.ok) throw new Error();
  return new Set(((await r.json()).entries || []).map((e) => e.name));
}

async function newFolder(dir) {
  let taken = new Set();
  try { taken = await listNames(dir); } catch { /* le serveur vérifiera */ }
  const r = await dialog({
    title: 'Nouveau dossier',
    text: `Dans « ${dirLabel(dir)} »`,
    input: { value: uniqueName('Nouveau dossier', taken, true) },
    buttons: [{ label: 'Annuler', value: 'cancel' }, { label: 'Créer', value: 'ok', cls: 'primary' }],
  });
  const name = r.text;
  if (r.value !== 'ok' || !name) return;
  if (/[/\\]/.test(name) || name === '.' || name === '..') { toast('Nom de dossier invalide', 'error'); return; }
  try {
    const res = await fetch(`/api/mkdir?dir=${encodeURIComponent(dir)}&path=${encodeURIComponent(name)}&exclusive=1`, { method: 'POST' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || 'Échec de la création');
    toast(`Dossier « ${name} » créé`, 'success');
    await refreshViews();
    if (currentView === 'folder' && folder.path === dir) selectPath(joinPath(dir, name));
  } catch (e) {
    toast(e.message || 'Impossible de créer le dossier', 'error', 3500);
  }
}

// ════════════════════════════════════════════════════════════
//  Sélection au lasso (glisser dans une zone vide)
// ════════════════════════════════════════════════════════════
const fBody = $('folderBody');
let lasso = null;
let lassoJustEnded = false;

fItems.addEventListener('pointerdown', (ev) => {
  if (ev.button !== 0 || ev.pointerType === 'touch' || ev.target.closest('.fitem, .fhead')) return;
  const r = fBody.getBoundingClientRect();
  if (ev.clientX >= r.left + fBody.clientWidth || ev.clientY >= r.top + fBody.clientHeight) return; // barres de défilement
  const ctrl = ev.ctrlKey || ev.metaKey;
  lasso = {
    x0: ev.clientX - r.left + fBody.scrollLeft, y0: ev.clientY - r.top + fBody.scrollTop,
    cx: ev.clientX, cy: ev.clientY,
    base: ctrl || ev.shiftKey ? new Set(folder.sel) : new Set(), toggle: ctrl,
    active: false, el: null, raf: 0,
  };
  hideCtx();
  fItems.setPointerCapture(ev.pointerId);
  fItems.focus({ preventScroll: true });
  ev.preventDefault();
});
fItems.addEventListener('pointermove', (ev) => {
  if (!lasso) return;
  lasso.cx = ev.clientX; lasso.cy = ev.clientY;
  if (!lasso.active) {
    const r = fBody.getBoundingClientRect();
    const dx = ev.clientX - r.left + fBody.scrollLeft - lasso.x0, dy = ev.clientY - r.top + fBody.scrollTop - lasso.y0;
    if (Math.hypot(dx, dy) < 5) return;
    lasso.active = true;
    lasso.el = document.createElement('div');
    lasso.el.className = 'lasso';
    fBody.appendChild(lasso.el);
    lassoTick();
  }
});
function endLasso() {
  if (!lasso) return;
  if (lasso.active) {
    cancelAnimationFrame(lasso.raf);
    lasso.el.remove();
    lassoJustEnded = true;
    setTimeout(() => { lassoJustEnded = false; }, 0);
  }
  lasso = null;
}
fItems.addEventListener('pointerup', endLasso);
fItems.addEventListener('pointercancel', endLasso);

function lassoTick() {
  if (!lasso || !lasso.active) return;
  const r = fBody.getBoundingClientRect();
  // Défilement automatique près des bords
  const m = 32;
  if (lasso.cy < r.top + m) fBody.scrollTop -= Math.ceil((r.top + m - lasso.cy) / 3);
  else if (lasso.cy > r.bottom - m) fBody.scrollTop += Math.ceil((lasso.cy - (r.bottom - m)) / 3);

  const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const x1 = clamp(lasso.cx - r.left, 0, fBody.clientWidth) + fBody.scrollLeft;
  const y1 = clamp(lasso.cy - r.top, 0, fBody.clientHeight) + fBody.scrollTop;
  const L = Math.min(lasso.x0, x1), T = Math.min(lasso.y0, y1);
  const W = Math.abs(x1 - lasso.x0), H = Math.abs(y1 - lasso.y0);
  Object.assign(lasso.el.style, { left: L + 'px', top: T + 'px', width: W + 'px', height: H + 'px' });

  const sel = new Set(lasso.base);
  let last = null;
  fItems.querySelectorAll('.fitem').forEach((el) => {
    const hit = el.offsetLeft < L + W && el.offsetLeft + el.offsetWidth > L
      && el.offsetTop < T + H && el.offsetTop + el.offsetHeight > T;
    if (!hit) return;
    const p = folder.entries[+el.dataset.i].path;
    if (lasso.toggle && lasso.base.has(p)) sel.delete(p); else sel.add(p);
    last = p;
  });
  const changed = sel.size !== folder.sel.size || [...sel].some((p) => !folder.sel.has(p));
  if (changed) {
    folder.sel = sel;
    if (last) { folder.focus = last; if (!folder.anchor || !lasso.base.size) folder.anchor = last; }
    paintSelection();
  }
  lasso.raf = requestAnimationFrame(lassoTick);
}

// ════════════════════════════════════════════════════════════
//  Suppression
// ════════════════════════════════════════════════════════════
async function deleteEntries(list) {
  list = (list || []).filter((e) => e && e.path);
  if (!list.length) return;
  const dirs = list.filter((e) => e.is_dir).length, files = list.length - dirs;
  const what = list.length === 1
    ? `${list[0].is_dir ? 'le dossier' : 'le fichier'} « ${list[0].name} »${list[0].is_dir ? ' et tout son contenu' : ''}`
    : [dirs && `${dirs} dossier${dirs > 1 ? 's' : ''}`, files && `${files} fichier${files > 1 ? 's' : ''}`].filter(Boolean).join(' et ')
      + (dirs ? ' (avec tout leur contenu)' : '');
  const r = await dialog({
    title: list.length === 1 ? 'Confirmer la suppression' : `Supprimer ${list.length} éléments ?`,
    text: `Supprimer définitivement ${what} ? Cette action est irréversible.`,
    buttons: [{ label: 'Annuler', value: 'cancel' }, { label: 'Supprimer', value: 'ok', cls: 'primary danger-fill' }],
  });
  if (r.value !== 'ok') return;

  let data;
  try {
    const res = await fetch('/api/delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ paths: list.map((e) => e.path) }),
    });
    data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `Erreur ${res.status}`);
  } catch (e) {
    toast(e.message || 'Échec de la suppression', 'error', 3500);
    return;
  }
  const deleted = data.deleted || [], errors = data.errors || [];
  const gone = (p) => p != null && deleted.some((d) => p === d || p.startsWith(d + '/'));
  const base = (p) => p.split('/').pop();

  if (deleted.length) toast(deleted.length === 1 ? `« ${base(deleted[0])} » supprimé` : `${deleted.length} éléments supprimés`, 'success');
  if (errors.length) {
    toast(errors.length === 1
      ? `Impossible de supprimer « ${base(errors[0].path)} » : ${errors[0].error}`
      : `${errors.length} éléments n’ont pas pu être supprimés`, 'error', 5000);
  }
  if (!deleted.length) return;

  // Nettoyage de l'état : sélection, historique, fichier ouvert, dossier affiché
  folder.sel = new Set([...folder.sel].filter((p) => !gone(p)));
  if (gone(folder.anchor)) folder.anchor = null;
  if (gone(folder.focus)) folder.focus = null;
  const curH = folder.history[folder.idx];
  folder.history = folder.history.filter((p) => !gone(p));
  folder.idx = gone(curH) ? folder.history.length - 1 : folder.history.indexOf(curH);
  if (selectedPath && gone(selectedPath)) selectedPath = null;

  const viewerGone = current && current.kind !== 'folder' && gone(current.path);
  let target = current ? (current.kind === 'folder' ? current.path : dirOf(current.path)) : '';
  while (target && gone(target)) target = dirOf(target);
  if (viewerGone && currentView === 'editor') resetEditor();

  await refreshTree({ silent: true });
  if (viewerGone || currentView === 'folder') {
    await openFolder(target, { reveal: viewerGone || target !== folder.path });
  }
}

// ════════════════════════════════════════════════════════════
//  Envoi de fichiers et de dossiers
// ════════════════════════════════════════════════════════════
const UP_PARALLEL = 3;
const up = {
  queue: [], active: new Set(), bytesTotal: 0, bytesDone: 0, nTotal: 0, nDone: 0,
  errors: [], renamed: 0, cancelled: false, dests: new Set(), start: 0, lastRefresh: 0, raf: 0, hideTimer: 0,
};
const upPanel = $('uploadPanel');

let pickTarget = '';
function pickUpload(kind, dir) {
  pickTarget = dir || '';
  $(kind === 'dir' ? 'pickDir' : 'pickFiles').click();
}
$('pickFiles').addEventListener('change', (e) => {
  const files = [...e.target.files].map((f) => ({ file: f, rel: f.name }));
  e.target.value = '';
  queueUpload(pickTarget, { files });
});
$('pickDir').addEventListener('change', (e) => {
  const files = [...e.target.files].map((f) => ({ file: f, rel: f.webkitRelativePath || f.name }));
  e.target.value = '';
  queueUpload(pickTarget, { files });
});

// Lecture récursive d'un glisser-déposer (fichiers et dossiers)
function readDataTransfer(dt) {
  // Les entrées doivent être récupérées immédiatement, pendant l'événement « drop »
  const entries = [];
  for (const it of dt.items || []) {
    if (it.kind !== 'file') continue;
    const en = it.webkitGetAsEntry ? it.webkitGetAsEntry() : null;
    if (en) entries.push(en);
  }
  const plain = [...(dt.files || [])];
  if (!entries.length) return Promise.resolve({ files: plain.map((f) => ({ file: f, rel: f.name })), dirs: [], errors: 0 });
  return (async () => {
    const out = { files: [], dirs: [], errors: 0 };
    for (const en of entries) await walkEntry(en, '', out);
    return out;
  })();
}
const readBatch = (reader) => new Promise((res, rej) => reader.readEntries(res, rej));
async function walkEntry(entry, prefix, out) {
  const rel = prefix + entry.name;
  if (entry.isFile) {
    try { out.files.push({ file: await new Promise((res, rej) => entry.file(res, rej)), rel }); }
    catch { out.errors++; }
  } else if (entry.isDirectory) {
    const reader = entry.createReader();
    const kids = [];
    try {
      for (;;) { const b = await readBatch(reader); if (!b.length) break; kids.push(...b); }
    } catch { out.errors++; }
    if (!kids.length) out.dirs.push(rel);
    for (const k of kids) await walkEntry(k, rel + '/', out);
  }
}

async function queueUpload(dest, { files = [], dirs = [], errors = 0 }) {
  dest = dest || '';
  if (errors) toast(`${errors} élément${errors > 1 ? 's' : ''} illisible${errors > 1 ? 's' : ''} ignoré${errors > 1 ? 's' : ''}`, 'error', 3500);
  if (!files.length && !dirs.length) { if (!errors) toast('Aucun fichier à envoyer', 'info'); return; }

  let existing;
  try { existing = await listNames(dest); }
  catch { toast(`Le dossier « ${dirLabel(dest)} » est inaccessible`, 'error'); return; }

  // Éléments de premier niveau (nom → est un dossier ?)
  const tops = new Map();
  files.forEach((f) => { const i = f.rel.indexOf('/'); const t = i < 0 ? f.rel : f.rel.slice(0, i); tops.set(t, tops.get(t) || i >= 0); });
  dirs.forEach((d) => tops.set(d.split('/')[0], true));
  const clash = [...tops.keys()].filter((n) => existing.has(n));

  let policy = 'rename';
  const remap = new Map();
  if (clash.length) {
    const names = clash.slice(0, 3).map((n) => `« ${n} »`).join(', ') + (clash.length > 3 ? '…' : '');
    const r = await dialog({
      title: clash.length > 1 ? 'Éléments déjà présents' : 'Élément déjà présent',
      text: clash.length > 1
        ? `${clash.length} éléments existent déjà dans « ${dirLabel(dest)} » : ${names}. Les dossiers remplacés sont fusionnés.`
        : `${names} existe déjà dans « ${dirLabel(dest)} ».${tops.get(clash[0]) ? ' En remplaçant, les deux dossiers sont fusionnés.' : ''}`,
      buttons: [
        { label: 'Annuler', value: 'cancel' },
        { label: 'Remplacer', value: 'overwrite', cls: 'danger' },
        { label: 'Conserver les deux', value: 'rename', cls: 'primary' },
      ],
    });
    if (r.value === 'cancel') return;
    policy = r.value;
    if (policy === 'rename') {
      const taken = new Set([...existing, ...tops.keys()]);
      clash.forEach((n) => { const nn = uniqueName(n, taken, tops.get(n)); taken.add(nn); remap.set(n, nn); });
    }
  }
  const fix = (rel) => {
    const i = rel.indexOf('/');
    const t = i < 0 ? rel : rel.slice(0, i);
    return remap.has(t) ? remap.get(t) + (i < 0 ? '' : rel.slice(i)) : rel;
  };

  if (!up.active.size && !up.queue.length) resetUploads();
  clearTimeout(up.hideTimer);
  dirs.forEach((d) => up.queue.push({ kind: 'dir', dest, rel: fix(d), size: 0, loaded: 0 }));
  files.forEach((f) => {
    up.queue.push({ kind: 'file', dest, rel: fix(f.rel), file: f.file, size: f.file.size, loaded: 0, policy });
    up.bytesTotal += f.file.size;
  });
  up.nTotal += files.length + dirs.length;
  up.dests.add(dest);
  pumpUploads();
}

function resetUploads() {
  Object.assign(up, {
    bytesTotal: 0, bytesDone: 0, nTotal: 0, nDone: 0, errors: [], renamed: 0,
    cancelled: false, start: performance.now(), lastRefresh: performance.now(),
  });
  up.dests.clear();
  $('upErrors').innerHTML = '';
  upPanel.classList.remove('done', 'failed');
  upPanel.classList.add('running');
  $('upClose').title = $('upClose').ariaLabel = 'Annuler l’envoi';
  upPanel.hidden = false;
}

function pumpUploads() {
  while (up.active.size < UP_PARALLEL && up.queue.length) {
    const t = up.queue.shift();
    up.active.add(t);
    runUpload(t)
      .then((res) => { if (res && res.renamed) up.renamed++; })
      .catch((err) => { if (!up.cancelled) up.errors.push({ rel: t.rel, msg: err.message || 'Erreur' }); })
      .finally(() => {
        up.active.delete(t);
        up.bytesDone += t.size;
        up.nDone++;
        if (!up.active.size && !up.queue.length) finishUploads();
        else {
          if (performance.now() - up.lastRefresh > 1500) { up.lastRefresh = performance.now(); refreshAfterUpload(); }
          pumpUploads();
        }
      });
  }
  paintUpload();
}

function runUpload(t) {
  const q = `dir=${encodeURIComponent(t.dest)}&path=${encodeURIComponent(t.rel)}`;
  if (t.kind === 'dir') {
    return fetch('/api/mkdir?' + q, { method: 'POST' }).then(async (r) => {
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(d.error || `Erreur ${r.status}`);
      return d;
    });
  }
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    t.xhr = xhr;
    xhr.open('POST', `/api/upload?${q}&conflict=${t.policy}`);
    xhr.setRequestHeader('Content-Type', 'application/octet-stream');
    xhr.upload.onprogress = (e) => { t.loaded = e.loaded; paintUpload(); };
    xhr.onload = () => {
      let d = {};
      try { d = JSON.parse(xhr.responseText); } catch { /* réponse non JSON */ }
      if (xhr.status >= 200 && xhr.status < 300) resolve(d);
      else reject(new Error(d.error || `Erreur ${xhr.status}`));
    };
    xhr.onerror = () => reject(new Error('Connexion interrompue'));
    xhr.onabort = () => reject(new Error('Annulé'));
    xhr.send(t.file);
  });
}

function destSummary() {
  if (up.dests.size !== 1) return `vers ${up.dests.size} dossiers`;
  return `vers « ${dirLabel([...up.dests][0])} »`;
}

function paintUpload() {
  if (up.raf) return;
  up.raf = requestAnimationFrame(() => {
    up.raf = 0;
    if (!upPanel.classList.contains('running')) return;
    const live = [...up.active].reduce((a, t) => a + t.loaded, 0);
    const done = Math.min(up.bytesTotal, up.bytesDone + live);
    const pct = up.bytesTotal ? Math.floor(done / up.bytesTotal * 100) : (up.nTotal ? Math.floor(up.nDone / up.nTotal * 100) : 0);
    const secs = (performance.now() - up.start) / 1000;
    const speed = secs > 1 && done ? ` · ${formatSize(done / secs)}/s` : '';
    $('upBar').style.width = pct + '%';
    $('upPct').textContent = pct + '%';
    $('upTitle').textContent = `Envoi de ${up.nTotal} élément${up.nTotal > 1 ? 's' : ''}`;
    $('upSub').textContent = `${up.nDone} / ${up.nTotal} · ${destSummary()}`;
    const cur = [...up.active].find((t) => t.kind === 'file');
    $('upCurrent').textContent = cur ? cur.rel : '';
    $('upCurrent').title = cur ? cur.rel : '';
    $('upBytes').textContent = up.bytesTotal ? `${done ? formatSize(done) : '0 o'} / ${formatSize(up.bytesTotal)}${speed}` : '';
  });
}

function finishUploads() {
  const nErr = up.errors.length, ok = up.nDone - nErr;
  upPanel.classList.remove('running');
  upPanel.classList.add(nErr || up.cancelled ? 'failed' : 'done');
  $('upClose').title = $('upClose').ariaLabel = 'Fermer';
  $('upTitle').textContent = up.cancelled ? 'Envoi annulé'
    : nErr ? `Envoi terminé · ${nErr} échec${nErr > 1 ? 's' : ''}` : 'Envoi terminé';
  $('upSub').textContent = `${ok} élément${ok > 1 ? 's' : ''} envoyé${ok > 1 ? 's' : ''} ${destSummary()}`
    + (up.renamed ? ` · ${up.renamed} renommé${up.renamed > 1 ? 's' : ''}` : '');
  if (!up.cancelled) { $('upBar').style.width = '100%'; $('upPct').textContent = '100%'; }
  $('upCurrent').textContent = '';
  $('upBytes').textContent = up.bytesTotal ? formatSize(up.bytesTotal) : '';
  const shown = up.errors.slice(0, 6);
  $('upErrors').innerHTML = shown.map((e) => `<li><span title="${escapeHtml(e.rel)}">${escapeHtml(e.rel)}</span><em>${escapeHtml(e.msg)}</em></li>`).join('')
    + (up.errors.length > shown.length ? `<li><span>… et ${up.errors.length - shown.length} autre(s)</span></li>` : '');
  refreshAfterUpload();
  if (!nErr && !up.cancelled) up.hideTimer = setTimeout(() => { upPanel.hidden = true; }, 5000);
}

function refreshAfterUpload() {
  refreshTree({ silent: true });
  if (currentView === 'folder') openFolder(folder.path, { push: false, reveal: false });
}

$('upClose').addEventListener('click', () => {
  if (upPanel.classList.contains('running')) {
    up.cancelled = true;
    up.nTotal -= up.queue.length;
    up.queue = [];
    up.active.forEach((t) => t.xhr && t.xhr.abort());
  } else {
    clearTimeout(up.hideTimer);
    upPanel.hidden = true;
  }
});

// ════════════════════════════════════════════════════════════
//  Glisser-déposer
// ════════════════════════════════════════════════════════════
const dropHint = $('dropHint');
const drop = { el: null, dir: null, clearTimer: 0, expandTimer: 0, expandNode: null };
const hasFiles = (e) => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files');

// Dossier « courant » : celui affiché, celui du fichier ouvert, ou la sélection de l'arborescence
function currentDir() {
  if (current && current.kind === 'folder') return current.path;
  if (current) return dirOf(current.path);
  if (selectedPath) {
    const n = rowMap.get(selectedPath) || findNode(selectedPath);
    return n && n.is_dir ? selectedPath : dirOf(selectedPath);
  }
  return '';
}

function dropTargetFor(target) {
  const el = target instanceof Element ? target : target && target.parentElement;
  if (!el) return { dir: currentDir(), el: $('main') };
  const row = el.closest('.entry[data-path]');
  if (row) {
    const n = rowMap.get(row.dataset.path);
    if (n && n.is_dir) return { dir: n.path, el: row, node: n };
    const parent = dirOf(row.dataset.path);
    const prow = [...treeEl.querySelectorAll('.entry[data-path]')].find((x) => x.dataset.path === parent);
    return { dir: parent, el: prow || treeEl };
  }
  if (el.closest('#tree')) return { dir: '', el: treeEl };
  const it = el.closest('.fitem');
  if (it) {
    const e = folder.entries[+it.dataset.i];
    if (e && e.is_dir) return { dir: e.path, el: it };
  }
  if (el.closest('#viewFolder')) return { dir: folder.path || '', el: fItems };
  return { dir: currentDir(), el: $('main') };
}

function setDrop(t) {
  if (drop.el !== t.el) {
    if (drop.el) drop.el.classList.remove('drop-target');
    t.el.classList.add('drop-target');
    drop.el = t.el;
  }
  if (drop.dir !== t.dir) {
    drop.dir = t.dir;
    dropHint.innerHTML = `${UPLOAD_SVG}<span>Déposer pour envoyer dans <strong>« ${escapeHtml(dirLabel(t.dir))} »</strong></span>`;
  }
  dropHint.classList.add('show');
  // Survol prolongé d'un dossier replié de l'arborescence : on le déplie
  if (t.node !== drop.expandNode) {
    clearTimeout(drop.expandTimer);
    drop.expandNode = t.node || null;
    if (t.node && !t.node.expanded) drop.expandTimer = setTimeout(() => toggleDir(t.node, true), 700);
  }
}
function clearDrop() {
  if (drop.el) drop.el.classList.remove('drop-target');
  drop.el = drop.dir = drop.expandNode = null;
  clearTimeout(drop.expandTimer);
  dropHint.classList.remove('show');
}

document.addEventListener('dragover', (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  e.dataTransfer.dropEffect = 'copy';
  setDrop(dropTargetFor(e.target));
  clearTimeout(drop.clearTimer);
  drop.clearTimer = setTimeout(clearDrop, 150);
});
document.addEventListener('drop', (e) => {
  if (!hasFiles(e)) return;
  e.preventDefault();
  const t = dropTargetFor(e.target);
  clearTimeout(drop.clearTimer);
  clearDrop();
  readDataTransfer(e.dataTransfer)
    .then((list) => queueUpload(t.dir, list))
    .catch(() => toast('Impossible de lire les éléments déposés', 'error'));
});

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
  if (e.key === 'Escape' && !ctxMenu.hidden) { hideCtx(); return; }
  if (e.key === 'Escape' && dialog.cancel) { dialog.cancel(); return; }
  if (e.key === 'Delete' && currentView === 'folder' && !typing && folder.sel.size && !treeEl.contains(e.target)) {
    e.preventDefault();
    deleteEntries(selectedEntries());
    return;
  }
  if (currentView === 'folder' && !typing && !e.ctrlKey && !e.metaKey) {
    if (e.altKey && e.key === 'ArrowLeft') { e.preventDefault(); historyGo(-1); return; }
    if (e.altKey && e.key === 'ArrowRight') { e.preventDefault(); historyGo(1); return; }
    if ((e.altKey && e.key === 'ArrowUp') || e.key === 'Backspace') { e.preventDefault(); goUp(); return; }
  }
  if (e.key === 'Escape') {
    if ($('confirmOverlay').classList.contains('show')) { $('confirmCancel').click(); return; }
    if (document.activeElement === searchInput || searchInput.value) {
      if (searchInput.value) { await clearSearch(); }
      searchInput.blur();
      return;
    }
    if (document.body.classList.contains('sidebar-open')) { closeSidebarOnMobile(); return; }
    if (currentView === 'folder') { if (folder.sel.size) { folder.sel.clear(); paintSelection(); } return; }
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
  if (!(await openFolder('', { reveal: false }))) showView('empty');
})();
