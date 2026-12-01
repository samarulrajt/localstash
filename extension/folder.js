// Mirror the stash into a real folder on disk (File System Access API).
//
//   <your folder>/
//     Files/                 every stashed file, with its real name
//     Notes/                 every note as a .md file
//     Links.html             all links (bookmark format: opens in any browser, importable)
//     .local-stash.json      index used to restore everything after a reinstall
//     README.txt
//
// The browser copy stays the fast working copy; the folder is a mirror you own.
import { getKV, setKV, delKV, allItems, putRaw, notify } from './db.js';

const INDEX = '.local-stash.json';

export async function getFolder() { return (await getKV('folder')) || null; }

/** 'none' | 'granted' | 'prompt' | 'denied' */
export async function folderState() {
  const h = await getFolder();
  if (!h) return 'none';
  try { return await h.queryPermission({ mode: 'readwrite' }); } catch { return 'denied'; }
}

/** Must be called from a click. Returns the handle, or throws. */
export async function pickFolder() {
  const h = await showDirectoryPicker({ id: 'local-stash', mode: 'readwrite', startIn: 'documents' });
  await setKV('folder', h);
  return h;
}

/** Must be called from a click (browser restarts can reset folder permission). */
export async function reconnectFolder() {
  const h = await getFolder();
  if (!h) return false;
  return (await h.requestPermission({ mode: 'readwrite' })) === 'granted';
}

export async function forgetFolder() { await delKV('folder'); }

let running = null;
let again = false;
/** Bring the folder up to date with the stash. Safe to call often (coalesces). */
export function mirror() {
  if (running) { again = true; return running; }
  running = (async () => {
    try {
      do { again = false; await mirrorOnce(); } while (again);
    } finally { running = null; }
  })();
  return running;
}

async function mirrorOnce() {
  const root = await getFolder();
  if (!root || (await root.queryPermission({ mode: 'readwrite' })) !== 'granted') return { skipped: true };

  const items = await allItems();
  const index = (await readJSON(root, INDEX)) || { app: 'local-stash', version: 1, entries: {} };
  const entries = index.entries;
  const usedPaths = new Set(Object.values(entries).map(e => e.path).filter(Boolean));
  const live = new Set();
  let written = 0;

  for (const it of items) {
    live.add(it.id);
    const prev = entries[it.id];
    const { blob, ...meta } = it;
    const entry = { ...meta, path: prev?.path || null };

    if (it.type === 'file' && blob) {
      const exists = entry.path && (await fileExists(root, entry.path));
      if (!exists) {
        entry.path = uniquePath('Files', it.name || it.title || 'file', usedPaths);
        await writeFile(root, entry.path, blob);
        usedPaths.add(entry.path);
        written++;
      }
    } else if (it.type === 'note') {
      const changed = !prev || prev.updatedAt !== it.updatedAt || !(prev.path && (await fileExists(root, prev.path)));
      if (changed) {
        if (prev?.path) await removePath(root, prev.path);
        if (prev?.path) usedPaths.delete(prev.path);
        entry.path = uniquePath('Notes', (it.title || 'note').slice(0, 60) + '.md', usedPaths);
        const body = `${it.text || ''}\n${it.url ? `\nSource: ${it.url}\n` : ''}${it.tags?.length ? `\nTags: ${it.tags.map(t => '#' + t).join(' ')}\n` : ''}`;
        await writeFile(root, entry.path, new Blob([body], { type: 'text/markdown' }));
        usedPaths.add(entry.path);
        written++;
      }
    }
    entries[it.id] = entry;
  }

  // Items deleted from the stash → remove the files we wrote for them.
  // Safety: if the browser copy is completely empty (wiped, reinstalled, new profile) we never
  // delete anything from the folder. The folder is the backup and must survive that.
  const wiped = items.length === 0 && Object.keys(entries).length > 0;
  for (const [id, e] of Object.entries(entries)) {
    if (live.has(id) || wiped) continue;
    if (e.path) await removePath(root, e.path);
    delete entries[id];
  }

  index.updatedAt = Date.now();
  await writeFile(root, INDEX, new Blob([JSON.stringify(index)], { type: 'application/json' }));
  await writeFile(root, 'Links.html', new Blob([linksHtml(items)], { type: 'text/html' }));
  if (!(await fileExists(root, 'README.txt'))) {
    await writeFile(root, 'README.txt', new Blob([README], { type: 'text/plain' }));
  }
  await setKV('folderSyncedAt', Date.now());
  return { written, total: items.length };
}

/** Does the folder have a stash index we could restore from? Returns item count or 0. */
export async function folderItemCount() {
  const root = await getFolder();
  if (!root || (await root.queryPermission({ mode: 'readwrite' })) !== 'granted') return 0;
  const index = await readJSON(root, INDEX);
  return index ? Object.keys(index.entries || {}).length : 0;
}

/** Rebuild the stash from the folder (after a reinstall or on a new computer). Returns count restored. */
export async function restoreFromFolder() {
  const root = await getFolder();
  const index = root && (await readJSON(root, INDEX));
  if (!index) throw new Error('No Local Stash data found in this folder');
  const have = new Set((await allItems()).map(i => i.id));
  let n = 0;
  for (const [id, e] of Object.entries(index.entries || {})) {
    if (have.has(id)) continue;
    const { path, ...meta } = e;
    const item = { ...meta, id };
    if (meta.type === 'file') {
      try { item.blob = await readFile(root, path); } catch { continue; } // file was removed by hand
      item.size = item.blob.size;
    }
    if (meta.type === 'note' && path) {
      try { item.text = item.text ?? (await (await readFile(root, path)).text()); } catch {}
    }
    await putRaw(item);
    n++;
  }
  if (n) notify();
  return n;
}

// ---------------- helpers ----------------
async function dirFor(root, path, create) {
  const parts = path.split('/');
  const name = parts.pop();
  let dir = root;
  for (const p of parts) dir = await dir.getDirectoryHandle(p, { create });
  return { dir, name };
}
async function writeFile(root, path, blob) {
  const { dir, name } = await dirFor(root, path, true);
  const fh = await dir.getFileHandle(name, { create: true });
  const w = await fh.createWritable();
  await w.write(blob);
  await w.close();
}
async function readFile(root, path) {
  const { dir, name } = await dirFor(root, path, false);
  return (await dir.getFileHandle(name)).getFile();
}
async function fileExists(root, path) {
  try { await readFile(root, path); return true; } catch { return false; }
}
async function removePath(root, path) {
  try { const { dir, name } = await dirFor(root, path, false); await dir.removeEntry(name); } catch {}
}
async function readJSON(root, path) {
  try { return JSON.parse(await (await readFile(root, path)).text()); } catch { return null; }
}
function uniquePath(dir, name, used) {
  const clean = name.replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').replace(/^\.+/, '_').trim() || 'file';
  const dot = clean.lastIndexOf('.');
  const base = dot > 0 ? clean.slice(0, dot) : clean, ext = dot > 0 ? clean.slice(dot) : '';
  let p = `${dir}/${clean}`, i = 2;
  while (used.has(p)) p = `${dir}/${base} (${i++})${ext}`;
  return p;
}
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function linksHtml(items) {
  const links = items.filter(i => i.type === 'link').sort((a, b) => b.createdAt - a.createdAt);
  const rows = links.map(l =>
    `    <DT><A HREF="${esc(l.url)}" ADD_DATE="${Math.floor(l.createdAt / 1000)}"${l.tags?.length ? ` TAGS="${esc(l.tags.join(','))}"` : ''}>${esc(l.title || l.url)}</A>`).join('\n');
  return `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<!-- Local Stash links. Open in any browser, or import via your browser's "Import bookmarks". -->
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">
<TITLE>Local Stash links</TITLE>
<H1>Local Stash links</H1>
<DL><p>
  <DT><H3>Local Stash</H3>
  <DL><p>
${rows}
  </DL><p>
</DL><p>
`;
}
const README = `This folder is kept up to date by the Local Stash browser extension.

Files/       your stashed files
Notes/       your notes, as Markdown
Links.html   your links. Open it in any browser, or import it as bookmarks.
.local-stash.json   index Local Stash uses to restore everything if you reinstall
                    (choose this folder again, then "Restore from folder").

Everything here is yours. Nothing is uploaded anywhere.
`;
