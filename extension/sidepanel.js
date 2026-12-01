import { allItems, deleteItem, updateItem, getItem, putRaw, clearAll, getKV, setKV } from './db.js';
import { saveLink, saveText, saveFile } from './actions.js';
import { captureTabThumb, makeThumb, prettyUrl } from './enrich.js';
import * as folder from './folder.js';
import { qrSvg } from './lib/qr.js';
import { newPairing } from './lib/p2p.js';
import { DEFAULT_APP_URL, DEFAULT_RELAY, DEFAULT_STUN, isPlaceholderAppUrl } from './config.js';
import { icon, paintIcons } from './icons.js';

paintIcons();

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const isTab = new URLSearchParams(location.search).has('tab');
if (isTab) document.body.classList.add('wide');

let filter = 'all';
let shown = [];      // items currently listed (for keyboard nav + preview)
let selected = -1;   // index into shown
let previewUrl = null;

navigator.storage?.persist?.(); // ask the browser not to evict the stash when disk is low

// =====================================================================
// LIST
// =====================================================================
const isImage = it => it.type === 'file' && it.mime?.startsWith('image/');

async function render() {
  const q = $('#search').value.trim().toLowerCase();
  const selId = shown[selected]?.id;
  let items = (await allItems()).sort((a, b) => (b.pinned - a.pinned) || (b.createdAt - a.createdAt));
  items = items.filter(it => {
    if (filter === 'pinned' && !it.pinned) return false;
    if (filter === 'image' && !isImage(it)) return false;
    if (!['all', 'pinned', 'image'].includes(filter) && it.type !== filter) return false;
    if (!q) return true;
    const words = q.split(/\s+/);
    return words.every(w => w.startsWith('#')
      ? it.tags.some(t => t.toLowerCase().startsWith(w.slice(1)))
      : [it.title, it.url, it.text, it.name, it.source, ...it.tags].some(v => v && v.toLowerCase().includes(w)));
  });
  shown = items;
  selected = selId ? items.findIndex(i => i.id === selId) : -1;
  $('#list').replaceChildren(...items.map(card));
  $('#empty').classList.toggle('hidden', items.length > 0);
  highlight(false);
  backfillThumbs(items);
}

function card(it, idx) {
  const li = document.createElement('li');
  li.className = `item t-${it.type}`; li.tabIndex = -1; li.dataset.id = it.id;

  let ico = it.type === 'link' ? icon('link', 20) : it.type === 'note' ? icon('note', 20) : esc(ext(it).slice(0, 4));
  if (it.thumb) ico = `<img src="${it.thumb}" alt="">`;
  else if (it.type === 'link' && it.favicon) ico = `<img class="fav" src="${esc(it.favicon)}" alt="">`;

  const meta = it.type === 'file'
    ? [`${ext(it)} ${fmtSize(it.size)}`, fmtDate(it.createdAt)]
    : [it.url ? host(it.url) : '', fmtDate(it.createdAt)];
  const metaHtml = meta.filter(Boolean).map(m => `<span>${esc(m)}</span>`).join('') + (it.source ? `<span class="from">from ${esc(it.source)}</span>` : '');

  const b = (a, name, label, cls = '') => `<button data-a="${a}" class="${cls}" title="${label}" aria-label="${label}">${icon(name, 16)}</button>`;
  li.innerHTML = `
    ${it.pinned ? '<span class="pinmark" title="Pinned"></span>' : ''}
    <div class="top">
      <div class="ico" title="Preview">${ico}</div>
      <div class="main">
        <div class="title" title="${esc(it.title)}">${esc(it.title || '(untitled)')}</div>
        <div class="meta">${metaHtml}</div>
        ${it.type === 'note' ? `<div class="note">${esc(it.text)}</div>` : ''}
        ${it.tags.length ? `<div class="tags">${it.tags.map(t => `<span class="tag" data-tag="${esc(t)}">#${esc(t)}</span>`).join('')}</div>` : ''}
      </div>
    </div>
    <div class="acts">
      ${it.type === 'file' ? b('download', 'download', 'Download') : ''}
      ${it.url ? b('open', 'open', 'Open') : ''}
      ${b('copy', 'copy', 'Copy')}
      ${b('tag', 'tag', 'Tags')}
      ${b('rename', 'pencil', 'Rename')}
      ${b('pin', 'star', it.pinned ? 'Unpin' : 'Pin', 'pin' + (it.pinned ? ' on' : ''))}
      ${b('delete', 'trash', 'Delete', 'del')}
    </div>`;

  li.querySelectorAll('.ico img').forEach(img => img.onerror = () => { img.parentElement.innerHTML = icon('link', 20); });
  li.querySelector('.ico').onclick = () => openPreview(idx);
  li.querySelector('.title').onclick = () => primary(it, idx);
  li.onclick = e => { if (!e.target.closest('button')) { selected = idx; highlight(false); } };
  li.querySelectorAll('.tag').forEach(t => t.onclick = () => { $('#search').value = '#' + t.dataset.tag; render(); });
  li.querySelectorAll('[data-a]').forEach(btn => btn.onclick = () => action(btn.dataset.a, it));

  // Drag out: files to the desktop / other apps, links to other tabs.
  li.draggable = true;
  li.ondragstart = e => {
    e.dataTransfer.setData('application/x-local-stash', it.id);
    if (it.type === 'file') {
      const u = URL.createObjectURL(it.blob);
      e.dataTransfer.setData('DownloadURL', `${it.mime || 'application/octet-stream'}:${it.name || it.title}:${u}`);
      setTimeout(() => URL.revokeObjectURL(u), 60_000);
    }
    if (it.url) { e.dataTransfer.setData('text/uri-list', it.url); e.dataTransfer.setData('text/plain', it.url); }
    if (it.type === 'note') e.dataTransfer.setData('text/plain', it.text);
  };
  return li;
}

/** Older items (or ones saved before thumbnails existed) get a thumbnail the first time they're shown. */
let backfilling = false;
async function backfillThumbs(items) {
  if (backfilling) return; backfilling = true;
  try {
    for (const it of items.filter(i => isImage(i) && !i.thumb && i.blob).slice(0, 20)) {
      const thumb = await makeThumb(it.blob);
      if (thumb) await updateItem(it.id, { thumb }, { silent: true });
    }
  } finally { backfilling = false; }
}

function primary(it, idx) {
  if (it.type === 'link') return chrome.tabs.create({ url: it.url });
  openPreview(idx);
}

async function action(a, it) {
  if (a === 'download') return download(it);
  if (a === 'open') return chrome.tabs.create({ url: it.url });
  if (a === 'copy') {
    try {
      if (isImage(it)) {
        const png = it.mime === 'image/png' ? it.blob : await toPng(it.blob);
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
      } else await navigator.clipboard.writeText(it.url || it.text || it.name || it.title);
      toast('Copied');
    } catch { toast('Could not copy'); }
    return;
  }
  if (a === 'pin') return updateItem(it.id, { pinned: !it.pinned });
  if (a === 'delete') { if (confirm(`Delete "${it.title}"?`)) { await deleteItem(it.id); toast('Deleted'); } return; }
  if (a === 'rename') {
    const title = prompt('Title', it.title);
    if (title != null) return updateItem(it.id, { title: title.trim() || it.title });
  }
  if (a === 'tag') {
    const tags = prompt('Tags (comma separated)', it.tags.join(', '));
    if (tags != null) return updateItem(it.id, { tags: [...new Set(tags.split(',').map(t => t.trim().replace(/^#/, '')).filter(Boolean))] });
  }
}

function download(it) {
  const u = URL.createObjectURL(it.blob);
  const a = Object.assign(document.createElement('a'), { href: u, download: it.name || it.title || 'file' });
  a.click();
  setTimeout(() => URL.revokeObjectURL(u), 10_000);
}

async function toPng(blob) {
  const bmp = await createImageBitmap(blob);
  const c = new OffscreenCanvas(bmp.width, bmp.height);
  c.getContext('2d').drawImage(bmp, 0, 0);
  return c.convertToBlob({ type: 'image/png' });
}

// =====================================================================
// PREVIEW
// =====================================================================
let pvIndex = -1;
async function openPreview(idx) {
  const it = shown[idx]; if (!it) return;
  pvIndex = idx; selected = idx; highlight(false);
  if (previewUrl) URL.revokeObjectURL(previewUrl), previewUrl = null;
  $('#pvTitle').textContent = it.title;
  $('#pvDownload').classList.toggle('hidden', it.type !== 'file');
  $('#pvOpen').classList.toggle('hidden', !it.url);
  const body = $('#pvBody');
  const mime = it.mime || '';
  if (it.type === 'file') previewUrl = URL.createObjectURL(it.blob);

  if (it.type === 'note') {
    body.innerHTML = '<textarea id="pvNote"></textarea>';
    const ta = $('#pvNote'); ta.value = it.text; ta.focus();
    ta.onchange = () => updateItem(it.id, { text: ta.value, title: ta.value.trim().split('\n')[0].slice(0, 80) || it.title });
  } else if (it.type === 'link') {
    body.innerHTML = `<div class="linkcard">${it.thumb ? `<img src="${it.thumb}" alt="">` : ''}
      <h3>${esc(it.title)}</h3><p class="muted">${esc(it.url)}</p></div>`;
  } else if (mime.startsWith('image/')) body.innerHTML = `<img src="${previewUrl}" alt="">`;
  else if (mime.startsWith('video/')) body.innerHTML = `<video src="${previewUrl}" controls autoplay></video>`;
  else if (mime.startsWith('audio/')) body.innerHTML = `<audio src="${previewUrl}" controls autoplay></audio>`;
  else if (mime === 'application/pdf') body.innerHTML = `<iframe src="${previewUrl}"></iframe>`;
  else if (isTextLike(it)) {
    const text = await it.blob.slice(0, 300_000).text();
    body.innerHTML = '<pre></pre>'; body.firstChild.textContent = text + (it.size > 300_000 ? '\n\n… (preview truncated)' : '');
  } else {
    body.innerHTML = `<div class="linkcard"><div class="big">${esc(ext(it).slice(0, 4))}</div>
      <h3>${esc(it.name || it.title)}</h3><p class="muted">${fmtSize(it.size)}. There's no preview for this kind of file.</p></div>`;
  }
  $('#preview').classList.remove('hidden');
}
function closePreview() {
  $('#preview').classList.add('hidden'); $('#pvBody').innerHTML = '';
  if (previewUrl) URL.revokeObjectURL(previewUrl), previewUrl = null;
  pvIndex = -1;
}
$('#pvClose').onclick = closePreview;
$('#pvPrev').onclick = () => openPreview(Math.max(0, pvIndex - 1));
$('#pvNext').onclick = () => openPreview(Math.min(shown.length - 1, pvIndex + 1));
$('#pvDownload').onclick = () => download(shown[pvIndex]);
$('#pvOpen').onclick = () => chrome.tabs.create({ url: shown[pvIndex].url });

// =====================================================================
// KEYBOARD
// =====================================================================
function highlight(scroll = true) {
  $$('.item').forEach((el, i) => el.classList.toggle('sel', i === selected));
  if (scroll && selected >= 0) $$('.item')[selected]?.scrollIntoView({ block: 'nearest' });
}
document.addEventListener('keydown', e => {
  const typing = ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName);
  const pv = !$('#preview').classList.contains('hidden');
  if (e.key === 'Escape') {
    if (pv) return closePreview();
    if (document.activeElement === $('#search') && $('#search').value) { $('#search').value = ''; return render(); }
    $$('.sheet').forEach(s => s.classList.add('hidden'));
    return document.activeElement.blur();
  }
  if (pv) {
    if (typing) return;
    if (e.key === 'ArrowLeft') return $('#pvPrev').click();
    if (e.key === 'ArrowRight') return $('#pvNext').click();
    if (e.key === ' ') { e.preventDefault(); return closePreview(); }
    return;
  }
  if ((e.key === 'k' && (e.ctrlKey || e.metaKey)) || (e.key === '/' && !typing)) {
    e.preventDefault(); $('#search').focus(); $('#search').select(); return;
  }
  const inSearch = document.activeElement === $('#search');
  if (typing && !inSearch) return;
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault();
    if (!shown.length) return;
    selected = e.key === 'ArrowDown' ? Math.min(shown.length - 1, selected + 1) : Math.max(0, selected - 1);
    return highlight();
  }
  if (e.key === 'Enter' && selected >= 0) { e.preventDefault(); return primary(shown[selected], selected); }
  if (inSearch) return;
  const it = shown[selected]; if (!it) return;
  if (e.key === ' ') { e.preventDefault(); openPreview(selected); }
  if (e.key.toLowerCase() === 'd' && it.type === 'file') download(it);
  if (e.key === 'Delete' || e.key === 'Backspace') action('delete', it);
});

// =====================================================================
// ADDING
// =====================================================================
function gulp() { const p = $('#drop'); p.classList.remove('gulp'); void p.offsetWidth; p.classList.add('gulp'); }
async function addFiles(files) {
  for (const f of files) await saveFile(f);
  if (files.length) gulp();
  if (files.length) toast(`Stashed ${files.length} file${files.length > 1 ? 's' : ''}`);
}

$('#saveTabBtn').onclick = async () => {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.url || tab.url.startsWith(chrome.runtime.getURL(''))) return toast('Nothing to save in this tab');
  const thumb = await captureTabThumb(tab.windowId); // works if site access was allowed
  await saveLink({ url: tab.url, title: tab.title, thumb });
  gulp(); toast('Tab saved');
};
$('#fileInput').onchange = e => { addFiles([...e.target.files]); e.target.value = ''; };
$('#noteBtn').onclick = () => { $('#noteBox').classList.remove('hidden'); $('#noteText').focus(); };
$('#noteCancel').onclick = () => { $('#noteBox').classList.add('hidden'); $('#noteText').value = ''; };
$('#noteSave').onclick = async () => { const it = await saveText($('#noteText').value); if (it) toast('Saved'); $('#noteCancel').click(); };
$('#noteText').onkeydown = e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) $('#noteSave').click(); };

const drop = $('#drop');
document.addEventListener('dragover', e => { e.preventDefault(); if (!e.dataTransfer.types.includes('application/x-local-stash')) drop.classList.add('over'); });
document.addEventListener('dragend', () => drop.classList.remove('over'));
document.addEventListener('dragleave', e => { if (!e.relatedTarget) drop.classList.remove('over'); });
document.addEventListener('drop', async e => {
  e.preventDefault(); drop.classList.remove('over');
  if (e.dataTransfer.types.includes('application/x-local-stash')) return; // dragged from our own list
  const files = [...e.dataTransfer.files];
  if (files.length) return addFiles(files);
  const url = e.dataTransfer.getData('text/uri-list').split('\n').map(s => s.trim()).find(l => l && !l.startsWith('#'));
  if (url) {
    const html = e.dataTransfer.getData('text/html');
    const title = html ? new DOMParser().parseFromString(html, 'text/html').body.textContent.trim().slice(0, 200) : '';
    await saveLink({ url, title: title && title !== url ? title : '' });
    gulp(); return toast('Link stashed');
  }
  if (await saveText(e.dataTransfer.getData('text/plain'))) { gulp(); toast('Stashed'); }
});
document.addEventListener('paste', async e => {
  if (['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
  const files = [...e.clipboardData.files];
  if (files.length) return addFiles(files.map((f, i) =>
    /^image\.\w+$/.test(f.name) ? new File([f], `screenshot-${stamp()}${i ? '-' + i : ''}.${f.name.split('.').pop()}`, { type: f.type }) : f));
  if (await saveText(e.clipboardData.getData('text'))) toast('Stashed');
});

// =====================================================================
// SEARCH / FILTERS
// =====================================================================
let searchTimer;
$('#search').oninput = () => { clearTimeout(searchTimer); searchTimer = setTimeout(() => { selected = 0; render(); }, 80); };
$('#filters').onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  filter = b.dataset.f; selected = -1;
  $$('#filters button').forEach(x => x.classList.toggle('on', x === b));
  render();
};

// =====================================================================
// SHEETS
// =====================================================================
$$('[data-sheet]').forEach(b => b.onclick = () => toggleSheet(b.dataset.sheet));
function toggleSheet(name, force) {
  const el = $('#sheet-' + name);
  const show = force ?? el.classList.contains('hidden');
  $$('.sheet').forEach(s => s.classList.add('hidden'));
  $$('[data-sheet]').forEach(b => b.setAttribute('aria-pressed', String(show && b.dataset.sheet === name)));
  if (show) { el.classList.remove('hidden'); ({ phone: refreshPhone, folder: refreshFolder, menu: () => { showUsage(); refreshPhone(); } })[name]?.(); }
}
$('#tabBtn').onclick = () => chrome.tabs.create({ url: chrome.runtime.getURL('sidepanel.html?tab=1') });

// ---------------- menu ----------------
$('#exportBtn').onclick = async () => {
  toast('Preparing backup…');
  const out = [];
  for (const it of await allItems()) {
    const copy = { ...it };
    if (it.blob) { copy.blob = await toBase64(it.blob); copy.__b64 = true; }
    out.push(copy);
  }
  const blob = new Blob([JSON.stringify({ app: 'local-stash', version: 2, exportedAt: Date.now(), items: out })], { type: 'application/json' });
  download({ blob, name: `local-stash-backup-${new Date().toISOString().slice(0, 10)}.json` });
};
$('#importInput').onchange = async e => {
  const f = e.target.files[0]; e.target.value = '';
  if (!f) return;
  try {
    const data = JSON.parse(await f.text());
    if (data.app !== 'local-stash') throw new Error('Not a Local Stash backup');
    for (const it of data.items) {
      if (it.__b64) { it.blob = fromBase64(it.blob, it.mime); delete it.__b64; }
      await putRaw(it);
    }
    toast(`Imported ${data.items.length} items`);
    changed();
  } catch (err) { alert('Import failed: ' + err.message); }
};
$('#permBtn').onclick = async () => {
  const ok = await chrome.permissions.request({ origins: ['<all_urls>'] });
  toast(ok ? 'Previews on: new links get titles and images' : 'Previews stay off');
};
$('#clearBtn').onclick = async () => {
  if (prompt('Type DELETE to remove everything stashed in this browser.\n(Files already in your folder are kept.)') === 'DELETE') { await clearAll(); toast('Stash cleared'); }
};
async function showUsage() {
  const est = await navigator.storage?.estimate?.();
  const n = (await allItems()).length;
  if (est) $('#usage').textContent = `${n} items, ${fmtSize(est.usage)} on this computer`;
}

// ---------------- folder ----------------
async function refreshFolder() {
  const state = await folder.folderState();
  const h = await folder.getFolder();
  $$('.folderName').forEach(e => e.textContent = h?.name || '');
  $('#folderNone').classList.toggle('hidden', state !== 'none' && state !== 'denied');
  $('#folderPrompt').classList.toggle('hidden', state !== 'prompt');
  $('#folderOk').classList.toggle('hidden', state !== 'granted');
  $('#folderBanner').classList.toggle('hidden', state !== 'prompt');
  $('#folderDot').className = 'dot ' + ({ granted: 'ok', prompt: 'wait' }[state] || '');
  const at = await getKV('folderSyncedAt');
  $('#folderSynced').textContent = at ? `, last synced ${fmtDate(at)}` : '';
  return state;
}
async function choose() {
  try { await folder.pickFolder(); }
  catch (e) {
    if (e.name === 'AbortError') return;
    // Some Chrome versions don't allow folder pickers in side panels; a normal tab always works.
    chrome.tabs.create({ url: chrome.runtime.getURL('sidepanel.html?tab=1#folder') });
    return toast('Choose the folder in the tab that opened');
  }
  await afterFolderReady(true);
}
async function afterFolderReady(fresh) {
  await refreshFolder();
  if (fresh) {
    const inFolder = await folder.folderItemCount();
    const have = (await allItems()).length;
    if (inFolder > 0 && confirm(`This folder already has ${inFolder} stashed items. Restore any that aren't in this browser?`)) {
      const n = await folder.restoreFromFolder(); toast(`Restored ${n} items`);
    }
    if (have || !inFolder) toast('Saving to folder…');
  }
  await folder.mirror(); await refreshFolder();
}
$('#pickFolder').onclick = choose;
$('#changeFolder').onclick = choose;
$('#reconnectFolder').onclick = $('#bannerReconnect').onclick = async () => {
  if (await folder.reconnectFolder()) { toast('Folder reconnected'); await afterFolderReady(false); }
};
$('#syncFolder').onclick = async () => { await folder.mirror(); await refreshFolder(); toast('Folder up to date'); };
$('#restoreFolder').onclick = async () => {
  try { const n = await folder.restoreFromFolder(); toast(n ? `Restored ${n} items` : 'Nothing new to restore'); }
  catch (e) { toast(e.message); }
};
$('#forgetFolder').onclick = async () => {
  if (!confirm('Stop saving to this folder? Files already there stay where they are.')) return;
  await folder.forgetFolder(); refreshFolder();
};

// ---------------- phone sync ----------------
let syncStatus = { state: 'off', peers: [] };
async function syncCfg() {
  const c = (await getKV('sync')) || {};
  return { on: false, relay: DEFAULT_RELAY, stun: DEFAULT_STUN, appUrl: DEFAULT_APP_URL, ...c };
}
function pairingUrl(c) {
  const p = new URLSearchParams({ r: c.room, k: c.key });
  if (c.relay !== DEFAULT_RELAY) p.set('s', c.relay);
  if (c.stun !== DEFAULT_STUN) p.set('t', c.stun || '0');
  if (c.turn?.urls) { p.set('u', c.turn.urls); if (c.turn.username) p.set('uu', c.turn.username); if (c.turn.credential) p.set('up', c.turn.credential); }
  p.set('n', deviceName());
  return c.appUrl.replace(/#.*$/, '') + '#' + p.toString();
}
function deviceName() {
  const plat = navigator.userAgentData?.platform || (navigator.userAgent.match(/Windows|Mac|Linux|CrOS/) || ['computer'])[0];
  return `Chrome on ${plat.replace('macOS', 'Mac').replace('CrOS', 'Chromebook')}`;
}
async function saveSync(c) {
  await setKV('sync', c);
  chrome.runtime.sendMessage({ type: 'sync-config' }).catch(() => {});
}
async function refreshPhone() {
  const c = await syncCfg();
  $('#phoneOff').classList.toggle('hidden', c.on);
  $('#phoneOn').classList.toggle('hidden', !c.on);
  // Fill the server fields, but never overwrite something the person is typing.
  const put = (sel, v) => { const el = $(sel); if (!el.dataset.dirty) el.value = v; };
  put('#setAppUrl', isPlaceholderAppUrl(c.appUrl) ? '' : c.appUrl);
  put('#setRelay', c.relay); put('#setStun', c.stun || '');
  put('#setTurnUrl', c.turn?.urls || ''); put('#setTurnUser', c.turn?.username || ''); put('#setTurnPass', c.turn?.credential || '');
  $('#appUrlWarn').classList.toggle('hidden', !isPlaceholderAppUrl(c.appUrl));
  $('#appUrlWarn').innerHTML = 'Add the phone app address under More, in “Your own server”, first.';
  if (c.on) {
    $('#qr').innerHTML = isPlaceholderAppUrl(c.appUrl) ? '' : qrSvg(pairingUrl(c), { ecl: 'M' });
    $('#qr').classList.toggle('hidden', isPlaceholderAppUrl(c.appUrl));
    chrome.runtime.sendMessage({ type: 'sync-ping' }).catch(() => {});
  }
  paintSync();
}
function paintSync() {
  const s = syncStatus;
  const label = {
    off: 'Off', starting: 'Starting…', listening: 'Waiting for your phone', reconnecting: 'Reconnecting to the relay…',
    error: s.error || 'Something went wrong', retrying: 'Reconnecting…',
  }[s.state] || s.state;
  const el = $('#syncStatus');
  el.textContent = s.peers.length ? `Connected` : label;
  el.className = 'status' + (s.peers.length ? ' ok' : s.state === 'error' ? ' bad' : '');
  $('#peerList').innerHTML = s.peers.map(p => `<li>${esc(p.device)}, since ${fmtTime(p.since)}</li>`).join('');
  $('#phoneDot').className = 'dot ' + (s.peers.length ? 'ok' : s.state === 'error' ? 'bad' : s.state === 'off' ? '' : 'wait');
  if (s.peers.length) getKV('rate').then(r => { if (!r?.paired) setKV('rate', { ...r, paired: true }).then(() => maybeAskForReview()); });
}
$('#syncOn').onclick = async () => {
  const c = await syncCfg();
  await saveSync({ ...c, on: true, ...(c.room ? {} : newPairing()) });
  refreshPhone();
};
$('#syncOff').onclick = async () => { await saveSync({ ...(await syncCfg()), on: false }); syncStatus = { state: 'off', peers: [] }; refreshPhone(); };
$('#newPair').onclick = async () => {
  if (!confirm('Reset the QR code? Every phone paired now will be disconnected and need to scan the new code. (Only needed if a phone was lost or you want to remove one.)')) return;
  await saveSync({ ...(await syncCfg()), ...newPairing() }); refreshPhone();
};
$('#copyLink').onclick = async e => {
  e.preventDefault();
  const c = await syncCfg();
  if (isPlaceholderAppUrl(c.appUrl)) return toast('Set the phone app address first');
  await navigator.clipboard.writeText(pairingUrl(c)); toast('Pairing link copied. Keep it private.');
};
$('#ownServer').onclick = e => {
  e.preventDefault();
  toggleSheet('menu', true); $('#advanced').open = true;
  $('#advanced').scrollIntoView({ behavior: 'smooth', block: 'start' }); $('#setAppUrl').focus({ preventScroll: true });
};
const settingFields = ['#setAppUrl', '#setRelay', '#setStun', '#setTurnUrl', '#setTurnUser', '#setTurnPass'];
settingFields.forEach(sel => $(sel).addEventListener('input', e => { e.target.dataset.dirty = '1'; }));
const cleanFields = () => settingFields.forEach(sel => delete $(sel).dataset.dirty);
$('#saveSettings').onclick = async () => {
  const c = await syncCfg();
  let appUrl = $('#setAppUrl').value.trim() || DEFAULT_APP_URL;
  if (!isPlaceholderAppUrl(appUrl) && !/^https:\/\//.test(appUrl) && !/^http:\/\/(localhost|127\.)/.test(appUrl)) return toast('The phone app address must start with https://');
  if (!appUrl.endsWith('/') && !/\.html?$/.test(appUrl)) appUrl += '/';
  const relay = ($('#setRelay').value.trim() || DEFAULT_RELAY).replace(/\/+$/, '');
  if (!/^https?:\/\//.test(relay)) return toast('The relay address must start with https://');
  const stun = $('#setStun').value.trim();
  if (stun && !stun.split(',').every(x => /^stuns?:/.test(x.trim()))) return toast('A STUN address starts with stun:');
  const turnUrl = $('#setTurnUrl').value.trim();
  if (turnUrl && !turnUrl.split(',').every(x => /^turns?:/.test(x.trim()))) return toast('A TURN address starts with turn: or turns:');
  const turn = turnUrl ? { urls: turnUrl, username: $('#setTurnUser').value.trim(), credential: $('#setTurnPass').value } : null;
  await saveSync({ ...c, appUrl, relay, stun, turn, ...newPairing() });
  cleanFields();
  toast('Saved. Scan the new QR code on your phone.');
  refreshPhone(); if ((await syncCfg()).on) toggleSheet('phone', true);
};
$('#resetSettings').onclick = async () => {
  if (!confirm('Go back to the default servers? This makes a new QR code, so phones need to scan again.')) return;
  const c = await syncCfg();
  await saveSync({ ...c, appUrl: DEFAULT_APP_URL, relay: DEFAULT_RELAY, stun: DEFAULT_STUN, turn: null, ...newPairing() });
  cleanFields();
  toast('Back to defaults. Scan the new QR code.');
  refreshPhone();
};

// =====================================================================
// LIVE UPDATES
// =====================================================================
let mirrorTimer;
function changed() {
  render();
  clearTimeout(mirrorTimer);
  mirrorTimer = setTimeout(() => folder.mirror().then(refreshFolder).catch(() => {}), 800);
}
chrome.runtime.onMessage.addListener(m => {
  if (m?.type === 'stash-changed') changed();
  if (m?.type === 'sync-status') { syncStatus = m; paintSync(); }
});
addEventListener('stash-changed', changed);

// =====================================================================
// HELPERS
// =====================================================================
function toBase64(blob) {
  return new Promise(r => { const fr = new FileReader(); fr.onload = () => r(fr.result.split(',')[1] || ''); fr.readAsDataURL(blob); });
}
function fromBase64(b64, type) {
  const bin = atob(b64); const arr = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) arr[i] = bin.charCodeAt(i);
  return new Blob([arr], { type: type || '' });
}
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const host = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };
const ext = it => (it.name?.match(/\.(\w{1,6})$/)?.[1] || it.mime?.split('/')[1]?.replace(/^x-|\+.*$/g, '') || 'file').toUpperCase();
const stamp = () => new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
function isTextLike(it) {
  return /^text\/|json|xml|javascript|csv|yaml|markdown/.test(it.mime || '') ||
    /\.(txt|md|csv|json|js|ts|py|html|css|xml|yml|yaml|log|ini|sh|sql|java|c|cpp|go|rs)$/i.test(it.name || '');
}
function fileEmoji(mime = '', name = '') {
  if (mime.startsWith('image/')) return '🖼';
  if (mime.startsWith('video/')) return '🎬';
  if (mime.startsWith('audio/')) return '🎵';
  if (mime === 'application/pdf') return '📕';
  if (/zip|rar|7z|tar|gzip/.test(mime) || /\.(zip|rar|7z|gz)$/i.test(name)) return '🗜';
  if (/sheet|excel|csv/.test(mime) || /\.(xlsx?|csv)$/i.test(name)) return '📊';
  if (/presentation|powerpoint/.test(mime) || /\.pptx?$/i.test(name)) return '📽';
  if (/word|document/.test(mime) || /\.docx?$/i.test(name)) return '📘';
  return '📄';
}
function fmtSize(b = 0) { const u = ['B', 'KB', 'MB', 'GB']; let i = 0; while (b >= 1024 && i < 3) { b /= 1024; i++; } return `${b.toFixed(i ? 1 : 0)} ${u[i]}`; }
function fmtDate(t) { return new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); }
function fmtTime(t) { return new Date(t).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' }); }
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('show'), 2000); }

// =====================================================================
// REVIEW PROMPT: asked once someone clearly gets value (10+ items or a
// phone paired, and 3+ days since first use). "Not now" waits 3 weeks;
// after two "not now"s, or a click on "Leave a review", it never shows again.
// Stored locally like everything else; nothing is sent anywhere.
// =====================================================================
const REVIEW_URL = 'https://chromewebstore.google.com/detail/local-stash-files-links-n/mgffhhfjepoeblcmdhdjooibelaolakn/reviews';
const DAY = 864e5;
async function maybeAskForReview(total) {
  const now = Date.now();
  let r = await getKV('rate');
  if (!r?.firstSeen) { r = { ...r, firstSeen: now }; await setKV('rate', r); }
  if (r.done || (r.snoozeUntil && now < r.snoozeUntil) || now - r.firstSeen < 3 * DAY) return;
  total ??= (await allItems()).length;
  if (total >= 10 || r.paired) $('#rateBanner').classList.remove('hidden');
}
$('#rateYes').onclick = async () => {
  chrome.tabs.create({ url: REVIEW_URL });
  await setKV('rate', { ...(await getKV('rate')), done: true });
  $('#rateBanner').classList.add('hidden');
};
$('#rateLater').onclick = async () => {
  const r = await getKV('rate') || {};
  const later = (r.later || 0) + 1;
  await setKV('rate', { ...r, later, done: later >= 2, snoozeUntil: Date.now() + 21 * DAY });
  $('#rateBanner').classList.add('hidden');
};

// =====================================================================
// START
// =====================================================================
(async () => {
  await render();
  const state = await refreshFolder();
  if (state === 'granted') folder.mirror().then(refreshFolder).catch(() => {});
  const c = await syncCfg();
  if (c.on) { syncStatus = { state: 'starting', peers: [] }; paintSync(); chrome.runtime.sendMessage({ type: 'sync-ping' }).catch(() => {}); }
  if (location.hash === '#folder') toggleSheet('folder', true);
  maybeAskForReview().catch(() => {});
})();
