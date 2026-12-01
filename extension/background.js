import { addItem, getKV } from './db.js';
import { saveLink, saveText } from './actions.js';
import { captureTabThumb, makeThumb } from './enrich.js';

// ---------------- setup ----------------
chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: 'page', title: 'Stash this page', contexts: ['page'] });
    chrome.contextMenus.create({ id: 'link', title: 'Stash this link', contexts: ['link'] });
    chrome.contextMenus.create({ id: 'image', title: 'Stash this image', contexts: ['image'] });
    chrome.contextMenus.create({ id: 'text', title: 'Stash selected text as a note', contexts: ['selection'] });
  });
  ensureSync();
});
chrome.runtime.onStartup.addListener(ensureSync);
ensureSync();

// ---------------- saving ----------------
chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  try {
    if (info.menuItemId === 'page') await saveTab(tab);
    if (info.menuItemId === 'link') await saveLink({ url: info.linkUrl, title: info.selectionText || '' });
    if (info.menuItemId === 'text') await saveText(info.selectionText, { url: tab?.url, title: info.selectionText.slice(0, 80) });
    if (info.menuItemId === 'image') await saveImage(info.srcUrl);
    flash('✓');
  } catch (e) { console.error(e); flash('!'); }
});

chrome.commands.onCommand.addListener(async cmd => {
  if (cmd !== 'save-tab') return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab) { await saveTab(tab); flash('✓'); }
});

async function saveTab(tab) {
  if (!tab?.url) return;
  const thumb = tab.active ? await captureTabThumb(tab.windowId) : '';
  return saveLink({ url: tab.url, title: tab.title, thumb });
}

async function saveImage(src) {
  // Save the real image file when the site allows it; otherwise keep it as a link.
  try {
    const res = await fetch(src, { credentials: 'omit' });
    if (!res.ok) throw new Error(res.status);
    const blob = await res.blob();
    if (!blob.type.startsWith('image/')) throw new Error('not an image');
    let name = 'image';
    try { name = decodeURIComponent(new URL(src).pathname.split('/').pop()) || 'image'; } catch {}
    if (!/\.\w{2,5}$/.test(name)) name += '.' + (blob.type.split('/')[1] || 'img').replace('jpeg', 'jpg').replace('svg+xml', 'svg');
    await addItem({ type: 'file', title: name, name, blob, mime: blob.type, size: blob.size, url: src, thumb: await makeThumb(blob) });
  } catch {
    await saveLink({ url: src, title: 'Image · ' + (src.split('/').pop() || '').slice(0, 60) });
  }
}

function flash(text) {
  chrome.action.setBadgeText({ text });
  chrome.action.setBadgeBackgroundColor({ color: text === '✓' ? '#16a34a' : '#dc2626' });
  setTimeout(() => chrome.action.setBadgeText({ text: '' }), 1500);
}

// ---------------- phone sync host (offscreen document) ----------------
// WebRTC can't run in a service worker, so a hidden offscreen page hosts the connection.
// It runs whenever phone sync is on and Chrome is open, even with the side panel closed.
async function ensureSync() {
  const cfg = await getKV('sync').catch(() => null);
  const has = (await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] })).length > 0;
  if (cfg?.on && !has) {
    await chrome.offscreen.createDocument({
      url: 'offscreen.html', reasons: ['WEB_RTC'],
      justification: 'Direct peer-to-peer connection to the user\'s phone over local Wi-Fi.',
    }).catch(() => {});
  } else if (!cfg?.on && has) {
    await chrome.offscreen.closeDocument().catch(() => {});
  }
}

chrome.runtime.onMessage.addListener(m => { if (m?.type === 'sync-config') ensureSync(); });
