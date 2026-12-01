// Thumbnails and automatic titles. Works in the service worker, pages and the offscreen document.

const THUMB = 240; // px, longest side

/** Image/screenshot blob → small JPEG data URL (or '' on failure). */
export async function makeThumb(blobOrDataUrl) {
  try {
    let blob = blobOrDataUrl;
    if (typeof blob === 'string') blob = await (await fetch(blob)).blob();
    const bmp = await createImageBitmap(blob);
    const scale = Math.min(1, THUMB / Math.max(bmp.width, bmp.height));
    const w = Math.max(1, Math.round(bmp.width * scale)), h = Math.max(1, Math.round(bmp.height * scale));
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, w, h); // transparent PNGs → white, not black
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close?.();
    const out = await canvas.convertToBlob({ type: 'image/jpeg', quality: 0.72 });
    return await blobToDataUrl(out);
  } catch { return ''; }
}

export function blobToDataUrl(blob) {
  return new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(blob); });
}

/** Screenshot of the visible tab → thumbnail. Needs activeTab (shortcut / context menu) or the optional site permission. */
export async function captureTabThumb(windowId) {
  try {
    const shot = await chrome.tabs.captureVisibleTab(windowId, { format: 'jpeg', quality: 60 });
    return await makeThumb(shot);
  } catch { return ''; }
}

export async function hasSiteAccess(url) {
  try {
    if (!/^https?:/.test(url)) return false;
    return await chrome.permissions.contains({ origins: [new URL(url).origin + '/*'] });
  } catch { return false; }
}

/** Pull <title> and og:image from a page. Only runs if the user granted site access. */
export async function fetchPageMeta(url) {
  if (!(await hasSiteAccess(url))) return {};
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 8000);
    const res = await fetch(url, { signal: ctrl.signal, credentials: 'omit' });
    clearTimeout(timer);
    if (!res.ok || !(res.headers.get('content-type') || '').includes('html')) return {};
    const html = (await res.text()).slice(0, 300_000);
    const pick = re => decodeEntities((html.match(re) || [])[1] || '').trim();
    const title = pick(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)/i)
      || pick(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i)
      || pick(/<title[^>]*>([^<]{1,300})<\/title>/i);
    let image = pick(/<meta[^>]+property=["']og:image(?::url)?["'][^>]+content=["']([^"']+)/i)
      || pick(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i)
      || pick(/<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)/i);
    if (image) image = new URL(image, url).href;
    return { title, image };
  } catch { return {}; }
}

/** Fill in a nicer title and a preview image for a saved link (best effort, never throws). */
export async function enrichLink(item) {
  const patch = {};
  const meta = await fetchPageMeta(item.url);
  if (meta.title && (!item.title || item.title === item.url || item.title.startsWith('http'))) patch.title = meta.title;
  if (!item.thumb && meta.image && (await hasSiteAccess(meta.image))) {
    try {
      const r = await fetch(meta.image, { credentials: 'omit' });
      if (r.ok) patch.thumb = await makeThumb(await r.blob());
    } catch {}
  }
  if (!patch.title && (!item.title || item.title === item.url)) patch.title = prettyUrl(item.url);
  return patch;
}

/** "https://www.example.com/blog/post-name?x=1" → "example.com › blog › post-name" */
export function prettyUrl(url) {
  try {
    const u = new URL(url);
    const parts = u.pathname.split('/').filter(Boolean).map(p => decodeURIComponent(p).replace(/[-_]+/g, ' ').replace(/\.\w+$/, ''));
    return [u.hostname.replace(/^www\./, ''), ...parts.slice(-2)].join(' › ');
  } catch { return url; }
}

export function faviconUrl(pageUrl) {
  try { return chrome.runtime.getURL(`/_favicon/?pageUrl=${encodeURIComponent(pageUrl)}&size=32`); } catch { return ''; }
}

function decodeEntities(s) {
  return s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(+n));
}
