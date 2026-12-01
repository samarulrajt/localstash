// IndexedDB storage. Everything lives on this computer, in this browser profile.
// (Optionally mirrored to a real folder — see folder.js.)
const DB_NAME = 'local-stash';
const STORE = 'items';
const KV = 'kv';
let dbPromise;

function open() {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 2);
      req.onupgradeneeded = e => {
        const db = req.result;
        if (e.oldVersion < 1) db.createObjectStore(STORE, { keyPath: 'id' }).createIndex('createdAt', 'createdAt');
        if (e.oldVersion < 2) db.createObjectStore(KV);
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

async function tx(store, mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(store, mode);
    const req = fn(t.objectStore(store));
    t.oncomplete = () => resolve(req?.result);
    t.onerror = () => reject(t.error);
    t.onabort = () => reject(t.error);
  });
}

export const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

/** item: { type: 'file'|'link'|'note', title, url?, text?, blob?, name?, mime?, size?, thumb?, favicon?, tags[] } */
export async function addItem(item) {
  const now = Date.now();
  const full = { id: uid(), tags: [], pinned: false, createdAt: now, updatedAt: now, ...item };
  await tx(STORE, 'readwrite', s => s.put(full));
  notify();
  return full;
}

export async function updateItem(id, patch, { silent = false } = {}) {
  const item = await getItem(id);
  if (!item) return;
  const next = { ...item, ...patch, updatedAt: Date.now() };
  await tx(STORE, 'readwrite', s => s.put(next));
  if (!silent) notify();
  return next;
}

export const getItem = id => tx(STORE, 'readonly', s => s.get(id));
export const allItems = () => tx(STORE, 'readonly', s => s.getAll());

export async function deleteItem(id) {
  await tx(STORE, 'readwrite', s => s.delete(id));
  notify();
}

/** Insert as-is (used by import / restore). Same id overwrites, so no duplicates. */
export async function putRaw(item, { silent = true } = {}) {
  await tx(STORE, 'readwrite', s => s.put(item));
  if (!silent) notify();
}

export async function clearAll() {
  await tx(STORE, 'readwrite', s => s.clear());
  notify();
}

// ---- small settings store (also holds non-JSON values like folder handles) ----
export const getKV = key => tx(KV, 'readonly', s => s.get(key));
export const setKV = (key, value) => tx(KV, 'readwrite', s => s.put(value, key));
export const delKV = key => tx(KV, 'readwrite', s => s.delete(key));

export function notify() {
  // Same-page listeners…
  try { globalThis.dispatchEvent(new Event('stash-changed')); } catch {}
  // …and every other extension page (side panel, tabs, offscreen sync document).
  try { chrome.runtime.sendMessage({ type: 'stash-changed' }).catch(() => {}); } catch {}
}
