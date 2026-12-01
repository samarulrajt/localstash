// Common "save" actions used by the side panel, background worker and phone-sync host.
import { addItem, updateItem } from './db.js';
import { makeThumb, enrichLink, faviconUrl, prettyUrl } from './enrich.js';

export const isUrl = s => /^https?:\/\/\S+$/i.test(s.trim());

export async function saveLink({ url, title, thumb = '', ...rest }) {
  const it = await addItem({
    type: 'link', url, title: title || prettyUrl(url), favicon: faviconUrl(url), thumb, ...rest,
  });
  // Fill in a better title / preview image in the background (only if site access is allowed).
  enrichLink(it).then(p => { if (Object.keys(p).length) updateItem(it.id, p); }).catch(() => {});
  return it;
}

export async function saveText(text, extra = {}) {
  text = (text || '').trim();
  if (!text) return null;
  if (isUrl(text)) return saveLink({ url: text, ...extra });
  // A list of links, one per line (e.g. a column copied from a Pocket export): save each as a link.
  const lines = text.split(/\r?\n/).map(l => l.trim()).filter(Boolean);
  if (lines.length > 1 && lines.every(isUrl)) {
    let last;
    for (const url of lines) last = await saveLink({ url, ...extra });
    return last;
  }
  return addItem({ type: 'note', title: text.split('\n')[0].slice(0, 80), text, ...extra });
}

export async function saveFile(file, extra = {}) {
  const name = file.name || `file-${Date.now()}`;
  let thumb = '';
  if (file.type?.startsWith('image/')) thumb = await makeThumb(file);
  else if (file.type?.startsWith('video/') && typeof document !== 'undefined') thumb = await videoThumb(file);
  return addItem({ type: 'file', title: name, name, blob: file, mime: file.type || '', size: file.size, thumb, ...extra });
}

/** First frame of a video → thumbnail (pages only). */
export function videoThumb(file) {
  return new Promise(resolve => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    const done = val => { URL.revokeObjectURL(url); resolve(val); };
    const t = setTimeout(() => done(''), 5000);
    v.muted = true; v.preload = 'metadata'; v.src = url;
    v.onloadeddata = () => { v.currentTime = Math.min(1, (v.duration || 2) / 4); };
    v.onseeked = async () => {
      try {
        const c = document.createElement('canvas');
        c.width = v.videoWidth; c.height = v.videoHeight;
        c.getContext('2d').drawImage(v, 0, 0);
        const blob = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.8));
        clearTimeout(t); done(await makeThumb(blob));
      } catch { clearTimeout(t); done(''); }
    };
    v.onerror = () => { clearTimeout(t); done(''); };
  });
}
