// Local Stash phone app. Talks directly to the extension on your computer over WebRTC.
import { join, buildIce } from './p2p.js';
import { icon, paintIcons } from './icons.js';

paintIcons();

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const DEFAULT_RELAY = 'https://ntfy.sh';
const DEFAULT_STUN = 'stun:stun.l.google.com:19302';
const PAIR = 'lstash-pairing', CACHE = 'lstash-cache', QUEUE = 'lstash-queue';

let pairing = load(PAIR);
let wire = null, connecting = null, retryTimer = null, retryDelay = 2000;
let items = load(CACHE) || [], filter = 'all';
const waiting = new Map(); // id → resolve(blob)
const files = new Map();   // id → File (downloaded this session)

// ---------------- pairing (from the QR code link) ----------------
if (location.hash.includes('r=')) {
  const p = new URLSearchParams(location.hash.slice(1));
  const fresh = { room: p.get('r'), key: p.get('k'), relay: p.get('s') || DEFAULT_RELAY,
    stun: p.get('t') === '0' ? '' : (p.get('t') || DEFAULT_STUN), pcName: p.get('n') || 'your computer',
    turn: p.get('u') ? { urls: p.get('u'), username: p.get('uu') || '', credential: p.get('up') || '' } : null };
  if (fresh.room && fresh.key) {
    if (pairing?.room !== fresh.room) { items = []; localStorage.removeItem(CACHE); }
    pairing = fresh; save(PAIR, pairing);
  }
  history.replaceState(null, '', location.pathname); // keep the key out of history/bookmarks
}

// ---------------- shared from other apps (Android share sheet) ----------------
{
  const q = new URLSearchParams(location.search);
  const url = q.get('url') || (q.get('text') || '').match(/https?:\/\/\S+/)?.[0] || '';
  const note = q.get('text') || q.get('title') || '';
  if (url || note) {
    // A shared link is saved as a link (titled with the shared text); anything else as a note.
    const entry = url ? { text: url, title: (q.get('title') || note.replace(url, '')).trim() } : { text: note };
    const queue = load(QUEUE) || []; queue.push(entry); save(QUEUE, queue);
    history.replaceState(null, '', location.pathname);
    setTimeout(() => toast(wire ? 'Sending…' : 'Will send when connected'), 300);
  }
}

// ---------------- connection ----------------
function status(text, cls = '') { const s = $('#status'); s.textContent = text; s.className = 'status ' + cls; }

async function connect() {
  if (!pairing || wire || connecting) return;
  clearTimeout(retryTimer);
  const ac = new AbortController();
  connecting = ac;
  status(`Looking for ${pairing.pcName}…`);
  document.body.classList.add('offline');
  try {
    const { wire: w } = await join({
      base: pairing.relay, room: pairing.room, key: pairing.key, iceServers: buildIce(pairing),
      device: phoneName(), signal: ac.signal,
      onState: s => {
        if (s === 'handshake') status('Connecting…');
        if (s === 'waiting') status(`Waiting for ${pairing.pcName}… Make sure Chrome is open on it and you're on the same Wi-Fi.`);
        if (s === 'relay-error' || s === 'retrying') status('Can\'t reach the internet. Check your connection.', 'bad');
      },
    });
    connecting = null; wire = w; retryDelay = 2000;
    document.body.classList.remove('offline');
    status(`Connected to ${pairing.pcName}`, 'ok');
    w.onjson = onMessage;
    w.onblob = (h, blob) => { if (h.t === 'file') { const f = new File([blob], h.name || 'file', { type: h.mime || blob.type }); files.set(h.id, f); waiting.get(h.id)?.(f); waiting.delete(h.id); } };
    w.onprogress = progress;
    w.onclose = () => { wire = null; document.body.classList.add('offline'); status('Disconnected. Reconnecting…', 'bad'); scheduleRetry(); };
    w.send({ t: 'list' });
    flushQueue();
  } catch (e) {
    connecting = null;
    if (e.name === 'AbortError') return;
    status(e.message || 'Could not connect', 'bad');
    scheduleRetry();
  }
}
function scheduleRetry() {
  clearTimeout(retryTimer);
  retryTimer = setTimeout(connect, retryDelay);
  retryDelay = Math.min(retryDelay * 2, 30_000);
}
function reconnect() { connecting?.abort(); connecting = null; wire?.close(); wire = null; retryDelay = 2000; connect(); }

document.addEventListener('visibilitychange', () => { if (!document.hidden && !wire) { retryDelay = 2000; connect(); } });
addEventListener('online', () => { if (!wire) connect(); });

function onMessage(m) {
  if (m.t === 'list') { items = m.items; save(CACHE, items); render(); }
  if (m.t === 'changed') wire?.send({ t: 'list' });
  if (m.t === 'ok') { toast(m.what === 'file' ? `Sent ${m.name}` : 'Sent to your computer'); gulp(); }
  if (m.t === 'error') { toast(m.msg || 'Error'); waiting.get(m.id)?.(null); waiting.delete(m.id); }
}

function flushQueue() {
  const queue = load(QUEUE) || [];
  if (!queue.length || !wire) return;
  queue.forEach(e => wire.send({ t: 'add', ...(typeof e === 'string' ? { text: e } : e) }));
  localStorage.removeItem(QUEUE);
}

// ---------------- transfers ----------------
const xfers = new Map();
function progress(p) {
  const key = (p.dir === 'in' ? 'in:' + p.header.id : 'out:' + p.header.name);
  let el = xfers.get(key);
  if (!el) {
    el = document.createElement('div'); el.className = 'xfer';
    el.innerHTML = `<div></div><div class="bar"><i></i></div>`;
    el.firstChild.textContent = (p.dir === 'in' ? '⬇ ' : '⬆ ') + (p.header.name || 'file');
    $('#transfers').append(el); xfers.set(key, el);
  }
  const done = p.dir === 'in' ? p.got : p.sent;
  el.querySelector('i').style.width = (p.size ? (done / p.size) * 100 : 100) + '%';
  if (done >= p.size) setTimeout(() => { el.remove(); xfers.delete(key); }, 600);
}

async function fetchFile(id) {
  if (files.has(id)) return files.get(id);
  if (!wire) { toast('Not connected to your computer'); return null; }
  const p = new Promise(r => waiting.set(id, r));
  wire.send({ t: 'get', id });
  return p;
}

function saveFile(file) {
  const u = URL.createObjectURL(file);
  const a = Object.assign(document.createElement('a'), { href: u, download: file.name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(u), 30_000);
}
async function shareOrSave(file) {
  // iPhone: the share sheet is the way to "Save Image" / "Save to Files". Android: normal download.
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) && navigator.canShare?.({ files: [file] })) {
    try { return await navigator.share({ files: [file] }); } catch (e) { if (e.name === 'AbortError') return; }
  }
  saveFile(file);
}

// ---------------- sending from phone ----------------
$('#sendFiles').onchange = async e => {
  const list = [...e.target.files]; e.target.value = '';
  if (!wire) return toast('Not connected to your computer');
  for (const f of list) wire.sendBlob({ t: 'put', name: f.name, mime: f.type }, f).catch(() => toast('Send failed: ' + f.name));
};
$('#textForm').onsubmit = e => {
  e.preventDefault();
  const text = $('#sendText').value.trim(); if (!text) return;
  if (!wire) { const q = load(QUEUE) || []; q.push(text); save(QUEUE, q); toast('Will send when connected'); }
  else wire.send({ t: 'add', text });
  $('#sendText').value = '';
};

// ---------------- list ----------------
const isImage = it => it.type === 'file' && it.mime?.startsWith('image/');
function render() {
  const q = $('#search').value.trim().toLowerCase();
  const shown = items
    .filter(it => filter === 'all' || (filter === 'image' ? isImage(it) : it.type === filter))
    .filter(it => !q || [it.title, it.url, it.text, it.name, ...(it.tags || [])].some(v => v && v.toLowerCase().includes(q)))
    .sort((a, b) => (b.pinned - a.pinned) || (b.createdAt - a.createdAt));
  $('#list').replaceChildren(...shown.map(row));
  $('#empty').classList.toggle('hidden', shown.length > 0);
}
function row(it) {
  const li = document.createElement('li'); li.className = `item t-${it.type}`;
  const ext = (it.name?.match(/\.(\w{1,5})$/)?.[1] || it.mime?.split('/')[1] || 'file').toUpperCase().slice(0, 4);
  const ico = it.thumb ? `<img src="${it.thumb}" alt="">` : it.type === 'link' ? icon('link', 22) : it.type === 'note' ? icon('note', 22) : ext.replace(/[<>&"]/g, '');
  const sub = it.type === 'file' ? `${ext} ${fmtSize(it.size)}, ${fmtDate(it.createdAt)}` : it.type === 'link' ? host(it.url) : fmtDate(it.createdAt);
  const act = it.type === 'file' ? ['download', 'Download'] : it.type === 'link' ? ['open', 'Open'] : ['copy', 'Copy'];
  li.innerHTML = `<div class="ico">${ico}</div>
    <div class="main"><div class="title"></div><div class="sub"></div>${it.type === 'note' ? '<div class="note"></div>' : ''}</div>
    <button class="act" aria-label="${act[1]}">${icon(act[0], 20)}</button>`;
  li.querySelector('.title').textContent = it.title || it.name || '(untitled)';
  li.querySelector('.sub').textContent = sub;
  if (it.type === 'note') li.querySelector('.note').textContent = it.text;
  const open = async () => {
    if (it.type === 'link') return window.open(it.url, '_blank', 'noopener');
    if (it.type === 'note') { await navigator.clipboard?.writeText(it.text).catch(() => {}); return view(it); }
    const f = await fetchFile(it.id); if (!f) return;
    if (/^(image|video|audio)\/|pdf|^text\//.test(f.type)) view(it, f); else shareOrSave(f);
  };
  li.querySelector('.act').onclick = async e => {
    e.stopPropagation();
    if (it.type === 'file') { const f = await fetchFile(it.id); if (f) shareOrSave(f); }
    else if (it.type === 'note') { await navigator.clipboard?.writeText(it.text); toast('Copied'); }
    else window.open(it.url, '_blank', 'noopener');
  };
  li.onclick = open;
  return li;
}

let viewUrl = null;
async function view(it, file) {
  if (viewUrl) URL.revokeObjectURL(viewUrl), viewUrl = null;
  $('#vTitle').textContent = it.title;
  const body = $('#vBody');
  $('#vSave').classList.toggle('hidden', !file);
  $('#vSave').onclick = () => shareOrSave(file);
  if (!file) { body.innerHTML = '<pre></pre>'; body.firstChild.textContent = it.text; }
  else {
    viewUrl = URL.createObjectURL(file);
    if (file.type.startsWith('image/')) body.innerHTML = `<img src="${viewUrl}" alt="">`;
    else if (file.type.startsWith('video/')) body.innerHTML = `<video src="${viewUrl}" controls playsinline autoplay></video>`;
    else if (file.type.startsWith('audio/')) body.innerHTML = `<audio src="${viewUrl}" controls autoplay></audio>`;
    else if (file.type.startsWith('text/')) { body.innerHTML = '<pre></pre>'; body.firstChild.textContent = (await file.slice(0, 300_000).text()); }
    else body.innerHTML = `<iframe src="${viewUrl}"></iframe>`;
  }
  $('#viewer').classList.remove('hidden');
}
$('#vClose').onclick = () => { $('#viewer').classList.add('hidden'); $('#vBody').innerHTML = ''; if (viewUrl) URL.revokeObjectURL(viewUrl), viewUrl = null; };

$('#search').oninput = render;
$('#filters').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  filter = b.dataset.f; $$('#filters button').forEach(x => x.classList.toggle('on', x === b)); render();
};
$('#menuBtn').onclick = () => $('#menu').classList.toggle('hidden');
$('#reconnectBtn').onclick = () => { $('#menu').classList.add('hidden'); reconnect(); };
$('#unpairBtn').onclick = () => {
  if (!confirm('Unpair this phone? You can scan the QR code again any time.')) return;
  connecting?.abort(); wire?.close(); wire = null;
  [PAIR, CACHE, QUEUE].forEach(k => localStorage.removeItem(k)); pairing = null; items = []; start();
};

// ---------------- helpers ----------------
function gulp() { const p = $('#pocket'); p.classList.remove('gulp'); void p.offsetWidth; p.classList.add('gulp'); }
function load(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }
function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* full: skip cache */ } }
function phoneName() {
  const ua = navigator.userAgent;
  if (/iPhone/.test(ua)) return 'iPhone'; if (/iPad/.test(ua)) return 'iPad';
  const m = ua.match(/Android [\d.]+; ([^;)]+)/); if (m && m[1] !== 'K') return m[1].trim();
  return /Android/.test(ua) ? 'Android phone' : 'Phone';
}
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u || ''; } };
function fmtSize(b = 0) { const u = ['B', 'KB', 'MB', 'GB']; let i = 0; while (b >= 1024 && i < 3) { b /= 1024; i++; } return `${b.toFixed(i ? 1 : 0)} ${u[i]}`; }
function fmtDate(t) { return new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); }
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2200); }

function start() {
  $('#welcome').classList.toggle('hidden', !!pairing);
  $('#main').classList.toggle('hidden', !pairing);
  $('#menuBtn').classList.toggle('hidden', !pairing);
  $('#menu').classList.add('hidden');
  if (!pairing) return;
  $('#pcName').textContent = pairing.pcName;
  render();
  connect();
}
start();

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
