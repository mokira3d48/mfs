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
let aceEditor = null;
let serverRoot = '';

// ── Theme Toggle ──
const themeToggle = document.getElementById('themeToggle');
const htmlEl = document.documentElement;
const sunSvg = '<circle cx="12" cy="12" r="5"/><path d="M12 1v2"/><path d="M12 21v2"/><path d="M4.22 4.22l1.42 1.42"/><path d="M18.36 18.36l1.42 1.42"/><path d="M1 12h2"/><path d="M21 12h2"/><path d="M4.22 19.78l1.42-1.42"/><path d="M18.36 5.64l1.42-1.42"/>';
const moonSvg = '<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>';

function setTheme(theme) {
  htmlEl.setAttribute('data-theme', theme);
  themeToggle.innerHTML = `<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${theme === 'dark' ? sunSvg : moonSvg}</svg>`;
  localStorage.setItem('mfs-theme', theme);
  if (aceEditor) {
    aceEditor.setTheme(theme === 'dark' ? 'ace/theme/monokai' : 'ace/theme/chrome');
  }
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
function isImageFile(name) { const e=name.split('.').pop().toLowerCase(); return /^(png|jpg|jpeg|gif|svg|ico|webp|bmp)$/.test(e); }
function detectLang(name) { const e=name.split('.').pop().toLowerCase(); return EXT_LANG[e]||null; }

function formatSize(bytes) {
  if (bytes === 0) return '\u2014';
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

function makeDownloadButton(path, name, isDir) {
  const el = isDir ? document.createElement('button') : document.createElement('a');
  el.className = 'download';
  el.title = 'Download ' + name;
  if (!isDir) {
    el.href = '/api/download?path=' + encodeURIComponent(path);
    el.download = name;
  }
  el.innerHTML = '<svg class="icon-svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/></svg>';
  el.addEventListener('click', (e) => {
    e.stopPropagation();
    if (isDir) {
      e.preventDefault();
      startDirDownload(path, name);
    }
  });
  el.addEventListener('dblclick', (e) => {
    e.stopPropagation();
  });
  return el;
}

// ── Directory zip + progress overlay ──
function startDirDownload(path, name) {
  const overlay = document.getElementById('zipOverlay');
  const label = document.getElementById('zipLabel');
  const bar = document.getElementById('zipBar');
  const pct = document.getElementById('zipPercent');
  const count = document.getElementById('zipCount');
  const errorEl = document.getElementById('zipError');
  const cancelBtn = document.getElementById('zipCancel');

  let jobId = null;
  let pollTimer = null;
  let wasCancelled = false;

  function setIndeterminate(on) { bar.classList.toggle('indeterminate', on); }
  function setProgress(cur, total) {
    const p = total > 0 ? Math.min(100, Math.round(cur / total * 100)) : 0;
    bar.style.width = p + '%';
    pct.textContent = total > 0 ? p + '%' : '';
    count.textContent = total > 0 ? cur + ' / ' + total + ' files' : '';
  }
  function showError(msg) {
    stopPoll();
    setIndeterminate(false);
    label.textContent = 'Archive failed';
    errorEl.textContent = msg;
    errorEl.style.display = '';
    cancelBtn.style.display = 'none';
  }
  function stopPoll() {
    if (pollTimer) { clearInterval(pollTimer); pollTimer = null; }
  }
  function hide() {
    overlay.classList.remove('show');
    stopPoll();
  }
  function cancel() {
    wasCancelled = true;
    if (jobId) fetch('/api/zip/cancel?job=' + encodeURIComponent(jobId)).catch(() => {});
    label.textContent = 'Cancelling…';
    cancelBtn.disabled = true;
  }

  cancelBtn.onclick = cancel;
  cancelBtn.disabled = false;
  cancelBtn.style.display = '';
  errorEl.style.display = 'none';
  label.textContent = 'Zipping ' + name + '…';
  setIndeterminate(true);
  bar.style.width = '0%';
  pct.textContent = '';
  count.textContent = '';
  overlay.classList.add('show');

  fetch('/api/zip?path=' + encodeURIComponent(path))
    .then(r => r.ok ? r.json() : Promise.reject(r))
    .then(data => {
      jobId = data.job;
      pollTimer = setInterval(() => {
        fetch('/api/zip/status?job=' + encodeURIComponent(jobId))
          .then(r => r.json())
          .then(s => {
            if (s.status === 'running') {
              setIndeterminate(false);
              setProgress(s.current, s.total);
            } else if (s.status === 'done') {
              stopPoll();
              setProgress(s.total, s.total);
              label.textContent = 'Downloading ' + name + '…';
              cancelBtn.style.display = 'none';
              location.href = '/api/zip/download?job=' + encodeURIComponent(jobId);
              setTimeout(hide, 2500);
            } else if (s.status === 'error') {
              if (wasCancelled) { hide(); return; }
              showError(s.error || 'Archive failed');
            } else {
              showError(s.error || 'Archive job lost');
            }
          })
          .catch(() => {});
      }, 300);
    })
    .catch(() => {
      showError('Failed to start archive');
      setTimeout(hide, 2000);
    });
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
  arrow.textContent = entry.is_dir && (hasVisibleChildren || lazy) ? '\u25b6' : '';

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

  div.appendChild(makeDownloadButton(entry._path || entry.name, entry.is_dir ? entry.name + '.zip' : entry.name, entry.is_dir));

  div.addEventListener('click', (e) => {
    e.stopPropagation();
    if (entry.is_dir) {
      if (!Array.isArray(entry.children)) {
        loadChildren(entry);
      } else if (entry.children.length > 0) {
        toggleChildren(li, div);
      }
    }
    selectEntry(div, entry);
  });

  if (!entry.is_dir) {
    div.addEventListener('dblclick', (e) => {
      e.stopPropagation();
      const fp = entry._path || entry.name;
      if (isImageFile(entry.name)) { openImage(entry.name, fp); return; }
      if (isTextFile(entry.name)) { openFile(entry.name, fp); return; }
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

function selectEntry(div, entry) {
  if (selectedEntry) {
    selectedEntry.classList.remove('selected');
  }
  div.classList.add('selected');
  selectedEntry = div;
  updateFileInfo(entry);
}

// ── File Info Panel ──
const fileInfoEl = document.getElementById('fileInfo');
let fileInfoData = null;

function updateFileInfo(entry) {
  if (!entry) {
    fileInfoEl.classList.remove('has-data');
    fileInfoData = null;
    return;
  }
  const same = fileInfoData && fileInfoData._path === entry._path && fileInfoData.name === entry.name;
  fileInfoData = entry;

  const content = fileInfoEl.querySelector('.fi-content');
  if (!same) {
    content.classList.remove('fi-updating');
    void content.offsetWidth;
    content.classList.add('fi-updating');
  }

  const iconWrap = content.querySelector('.fi-icon-wrap');
  iconWrap.innerHTML = getIcon(entry.name, entry.is_dir);
  iconWrap.className = 'fi-icon-wrap ' + (entry.is_dir ? 'dir-icon' : 'file-icon');

  content.querySelector('.fi-name').textContent = entry.name;

  const badge = content.querySelector('.fi-badge');
  if (entry.is_dir) {
    badge.textContent = 'DIRECTORY';
    badge.className = 'fi-badge dir-badge';
  } else {
    const lang = detectLang(entry.name);
    badge.textContent = lang ? lang.toUpperCase() : 'FILE';
    badge.className = 'fi-badge';
  }

  content.querySelector('.fi-size').textContent = entry.is_dir ? '\u2014' : formatSize(entry.size || 0);
  content.querySelector('.fi-path').textContent = serverRoot + '/' + (entry._path || entry.name);
  content.querySelector('.fi-type').textContent = entry.is_dir ? 'Folder' : (entry.name.split('.').pop().toUpperCase() || '\u2014');

  fileInfoEl.classList.add('has-data');
}

// ── Code Editor (Ace) ──
const editorPane = document.querySelector('.editor-pane');
const editorFilename = document.getElementById('editorFilename');
const editorLang = document.getElementById('editorLang');
const editorDot = document.getElementById('editorDot');
const editorClose = document.getElementById('editorClose');
const savedMsg = document.getElementById('savedMsg');
let editorPath = null;
let editorModified = false;

const ACE_MODES = {
  rust: 'rust', python: 'python', javascript: 'javascript',
  typescript: 'typescript', c: 'c_cpp', cpp: 'c_cpp',
  go: 'golang', java: 'java', ruby: 'ruby', php: 'php',
  lua: 'lua', html: 'html', css: 'css', scss: 'scss',
  less: 'less', json: 'json', yaml: 'yaml', toml: 'toml',
  markdown: 'markdown', shell: 'sh', sql: 'sql', xml: 'xml',
  perl: 'perl', r: 'r', scala: 'scala', kotlin: 'kotlin',
  swift: 'swift', dart: 'dart', csharp: 'csharp',
  clojure: 'clojure', elixir: 'elixir',
  protobuf: 'protobuf',
  makefile: 'makefile', dockerfile: 'dockerfile',
};

function getAceMode(lang) {
  return ACE_MODES[lang] || 'plain_text';
}

function initAce() {
  ace.config.set('basePath', '/ace/');
  aceEditor = ace.edit('editorAce');
  const currentTheme = htmlEl.getAttribute('data-theme') || 'dark';
  aceEditor.setTheme(currentTheme === 'dark' ? 'ace/theme/monokai' : 'ace/theme/chrome');
  aceEditor.setOptions({
    fontSize: '0.82rem',
    fontFamily: "'JetBrains Mono', monospace",
    showPrintMargin: false,
    highlightActiveLine: true,
    enableBasicAutocompletion: true,
    enableLiveAutocompletion: false,
    enableSnippets: true,
    tabSize: 4,
    useSoftTabs: true,
    showLineNumbers: true,
    showGutter: true,
    displayIndentGuides: false,
  });
  aceEditor.renderer.setScrollMargin(0, 0, 0, 0);
  aceEditor.session.setUseWrapMode(false);

  aceEditor.commands.addCommand({
    name: 'saveFile',
    bindKey: { win: 'Ctrl-S', mac: 'Cmd-S' },
    exec: function () { saveFile(); },
  });

  aceEditor.session.on('change', function () {
    editorModified = true;
    editorDot.classList.add('dirty');
  });
}

function openFile(name, path) {
  editorPath = path;
  editorFilename.textContent = name;
  const lang = detectLang(name);
  editorLang.textContent = lang || 'text';
  editorLang.style.display = lang ? '' : 'none';
  editorDot.classList.remove('dirty');
  editorModified = false;

  editorPane.classList.add('has-file');

  if (!aceEditor) initAce();
  aceEditor.session.setMode('ace/mode/' + getAceMode(lang));
  aceEditor.setValue('');
  aceEditor.session.getUndoManager().reset();
  editorModified = false;
  editorDot.classList.remove('dirty');
  aceEditor.resize();

  fetch('/api/file?path=' + encodeURIComponent(path))
    .then(r => r.ok ? r.json() : Promise.reject(r))
    .then(data => {
      aceEditor.session.setValue(data.content);
      aceEditor.session.getUndoManager().reset();
      editorModified = false;
      editorDot.classList.remove('dirty');
      aceEditor.resize(true);
    })
    .catch(() => {
      aceEditor.session.setValue('// Failed to load file');
    });
}

function closeEditor() {
  if (editorModified && !confirm('You have unsaved changes. Close anyway?')) return;
  editorPath = null;
  editorModified = false;
  editorDot.classList.remove('dirty');
  if (aceEditor) {
    aceEditor.session.setValue('');
    aceEditor.session.getUndoManager().reset();
  }
  editorFilename.textContent = '';
  editorLang.textContent = '';
  editorPane.classList.remove('has-file');
}

function saveFile() {
  if (!editorPath || !aceEditor) return;
  fetch('/api/file?path=' + encodeURIComponent(editorPath), {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ content: aceEditor.getValue() }),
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

editorClose.addEventListener('click', closeEditor);

// ── Renderer Pane ──
const rendererPane = document.getElementById('rendererPane');
const rendererFilename = document.getElementById('rendererFilename');
const rendererClose = document.getElementById('rendererClose');
const rendererImage = document.getElementById('rendererImage');
const zoomViewport = document.getElementById('zoomViewport');
const zoomImgEl = document.getElementById('zoomImg');
const zoomControls = document.getElementById('zoomControls');
const zoomLevelEl = document.getElementById('zoomLevel');
let rendererPath = null;
let zoomLevel = 1;
let fitZoom = 1;
let panX = 0, panY = 0;
let isDragging = false;
let dragStartX = 0, dragStartY = 0;
let panStartX = 0, panStartY = 0;
let hideControlsTimer = null;

function applyZoom() {
  zoomImgEl.style.transform = 'translate(' + panX + 'px, ' + panY + 'px) scale(' + zoomLevel + ')';
  zoomLevelEl.textContent = Math.round(zoomLevel * 100) + '%';
}

function calcFitZoom() {
  if (!rendererImage.complete || !rendererImage.naturalWidth) return 1;
  const vpW = zoomViewport.clientWidth;
  const vpH = zoomViewport.clientHeight;
  if (vpW === 0 || vpH === 0) return 1;
  const imgW = rendererImage.naturalWidth;
  const imgH = rendererImage.naturalHeight;
  if (imgW === 0 || imgH === 0) return 1;
  return Math.min(vpW / imgW, vpH / imgH, 1);
}

function fitImage() {
  fitZoom = calcFitZoom();
  zoomLevel = fitZoom;
  panX = 0; panY = 0;
  applyZoom();
}

function resetZoom() {
  fitImage();
}

// cx, cy = position du curseur RELATIVE AU CENTRE du viewport
function zoomAt(delta, cx, cy) {
  var prev = zoomLevel;
  zoomLevel = Math.max(0.1, Math.min(10, zoomLevel * (delta > 0 ? 1.15 : 1 / 1.15)));
  var ratio = zoomLevel / prev;
  panX = cx - ratio * (cx - panX);
  panY = cy - ratio * (cy - panY);
  applyZoom();
}

function cursorRelCenter(e) {
  var rect = zoomViewport.getBoundingClientRect();
  return {
    x: e.clientX - rect.left - zoomViewport.clientWidth / 2,
    y: e.clientY - rect.top - zoomViewport.clientHeight / 2
  };
}

function showControls() {
  zoomControls.style.opacity = '1';
  clearTimeout(hideControlsTimer);
  hideControlsTimer = setTimeout(function () { zoomControls.style.opacity = '0'; }, 2000);
}

zoomViewport.addEventListener('wheel', function (e) {
  if (!rendererPath) return;
  e.preventDefault();
  var c = cursorRelCenter(e);
  zoomAt(e.deltaY < 0 ? 1 : -1, c.x, c.y);
  showControls();
}, { passive: false });

zoomViewport.addEventListener('mousedown', function (e) {
  if (!rendererPath) return;
  isDragging = true;
  dragStartX = e.clientX; dragStartY = e.clientY;
  panStartX = panX; panStartY = panY;
  zoomViewport.classList.add('grabbing');
  e.preventDefault();
});

window.addEventListener('mousemove', function (e) {
  if (!isDragging) return;
  panX = panStartX + (e.clientX - dragStartX);
  panY = panStartY + (e.clientY - dragStartY);
  applyZoom();
});

window.addEventListener('mouseup', function () {
  if (!isDragging) return;
  isDragging = false;
  zoomViewport.classList.remove('grabbing');
});

zoomViewport.addEventListener('dblclick', function (e) {
  if (!rendererPath) return;
  var c = cursorRelCenter(e);
  if (Math.abs(zoomLevel - fitZoom) < 0.01) {
    var prev = zoomLevel;
    zoomLevel = 1;
    var ratio = zoomLevel / prev;
    panX = c.x - ratio * (c.x - panX);
    panY = c.y - ratio * (c.y - panY);
  } else {
    fitImage();
  }
  applyZoom();
  showControls();
});

// ── touch pan / pinch ──
var touches0 = null;
zoomViewport.addEventListener('touchstart', function (e) {
  if (e.touches.length === 1) {
    isDragging = true;
    dragStartX = e.touches[0].clientX; dragStartY = e.touches[0].clientY;
    panStartX = panX; panStartY = panY;
  } else if (e.touches.length === 2) {
    isDragging = false;
    var rect = zoomViewport.getBoundingClientRect();
    touches0 = {
      a: { x: e.touches[0].clientX - rect.left - zoomViewport.clientWidth / 2, y: e.touches[0].clientY - rect.top - zoomViewport.clientHeight / 2 },
      b: { x: e.touches[1].clientX - rect.left - zoomViewport.clientWidth / 2, y: e.touches[1].clientY - rect.top - zoomViewport.clientHeight / 2 },
      zoom: zoomLevel
    };
  }
}, { passive: false });

zoomViewport.addEventListener('touchmove', function (e) {
  if (e.touches.length === 1 && isDragging) {
    panX = panStartX + (e.touches[0].clientX - dragStartX);
    panY = panStartY + (e.touches[0].clientY - dragStartY);
    applyZoom();
  } else if (e.touches.length === 2 && touches0) {
    var rect = zoomViewport.getBoundingClientRect();
    var a = { x: e.touches[0].clientX - rect.left - zoomViewport.clientWidth / 2, y: e.touches[0].clientY - rect.top - zoomViewport.clientHeight / 2 };
    var b = { x: e.touches[1].clientX - rect.left - zoomViewport.clientWidth / 2, y: e.touches[1].clientY - rect.top - zoomViewport.clientHeight / 2 };
    var d0 = Math.hypot(touches0.a.x - touches0.b.x, touches0.a.y - touches0.b.y);
    var d1 = Math.hypot(a.x - b.x, a.y - b.y);
    if (d0 > 0) {
      zoomLevel = Math.max(0.1, Math.min(10, touches0.zoom * (d1 / d0)));
      var cx = (a.x + b.x) / 2;
      var cy = (a.y + b.y) / 2;
      var ratio = zoomLevel / touches0.zoom;
      panX = cx - ratio * (cx - panX);
      panY = cy - ratio * (cy - panY);
      applyZoom();
    }
  }
  showControls();
}, { passive: false });

zoomViewport.addEventListener('touchend', function () {
  isDragging = false;
  touches0 = null;
});

// ── responsiveness ──
var resizeObs = new ResizeObserver(function () {
  if (rendererPath) {
    fitZoom = calcFitZoom();
    applyZoom();
  }
});
resizeObs.observe(zoomViewport);

rendererImage.addEventListener('load', function () {
  if (rendererPath) fitImage();
});

function openImage(name, path) {
  rendererPath = path;
  rendererFilename.textContent = name;
  rendererImage.src = '/api/media?path=' + encodeURIComponent(path);
  rendererPane.classList.add('has-file');
  zoomLevel = 1; panX = 0; panY = 0; fitZoom = 1;
  applyZoom();
}

function closeRenderer() {
  rendererPath = null;
  rendererFilename.textContent = '';
  rendererImage.src = '';
  rendererPane.classList.remove('has-file');
  zoomLevel = 1; panX = 0; panY = 0; fitZoom = 1;
  applyZoom();
}

rendererClose.addEventListener('click', closeRenderer);

document.getElementById('zoomIn').addEventListener('click', function () {
  if (!rendererPath) return;
  zoomAt(1, 0, 0);
  showControls();
});
document.getElementById('zoomOut').addEventListener('click', function () {
  if (!rendererPath) return;
  zoomAt(-1, 0, 0);
  showControls();
});
document.getElementById('zoomReset').addEventListener('click', function () {
  if (!rendererPath) return;
  resetZoom();
  showControls();
});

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

    div.appendChild(makeDownloadButton(hit.path, hit.is_dir ? hit.name + '.zip' : hit.name, hit.is_dir));

    div.addEventListener('click', (e) => {
      e.stopPropagation();
      selectEntry(div, hit);
    });

    if (!hit.is_dir) {
      div.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        if (isImageFile(hit.name)) { openImage(hit.name, hit.path); return; }
        if (isTextFile(hit.name)) { openFile(hit.name, hit.path); return; }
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
    if (rendererPath) {
      closeRenderer();
      return;
    }
    clearTimeout(searchTimer);
    searchInput.value = '';
    refreshView();
    searchInput.blur();
  }
});

// ── Resize Ace on window resize ──
window.addEventListener('resize', () => {
  if (aceEditor) aceEditor.resize();
});

// ── Maximize / fullscreen per panel ──
const appEl = document.querySelector('.app');
let maximized = null;

function toggleMax(panel) {
  if (maximized === panel) {
    appEl.classList.remove('max-' + panel);
    document.getElementById(panel + 'Max').classList.remove('active');
    maximized = null;
  } else {
    if (maximized) {
      appEl.classList.remove('max-' + maximized);
      document.getElementById(maximized + 'Max').classList.remove('active');
    }
    appEl.classList.add('max-' + panel);
    document.getElementById(panel + 'Max').classList.add('active');
    maximized = panel;
  }
  if (aceEditor) aceEditor.resize();
}

document.getElementById('explorerMax').addEventListener('click', () => toggleMax('explorer'));
document.getElementById('editorMax').addEventListener('click', () => toggleMax('editor'));
document.getElementById('rendererMax').addEventListener('click', () => toggleMax('renderer'));

fetch('/api/root')
  .then(r => r.json())
  .then(data => { serverRoot = data.root; })
  .catch(() => { serverRoot = ''; })
  .finally(() => loadDirectory('.'));
