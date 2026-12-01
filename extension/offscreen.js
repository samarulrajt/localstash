// Hidden page that keeps the phone connection open. Started/stopped by background.js.
import { host, buildIce } from './lib/p2p.js';
import { allItems, getItem, getKV } from './db.js';
import { saveText, saveFile } from './actions.js';

let session = null, state = 'off', error = '';
const peers = new Map(); // sid → { wire, device, since }

async function start() {
  session?.stop(); session = null;
  peers.forEach(p => p.wire.close()); peers.clear();
  const cfg = await getKV('sync');
  if (!cfg?.on || !cfg.room) { state = 'off'; return broadcast(); }
  state = 'starting'; error = ''; broadcast();
  try {
    session = await host({
      base: cfg.relay, room: cfg.room, key: cfg.key, iceServers: buildIce(cfg),
      onPeer,
      onState: s => { state = { open: 'listening', retrying: 'reconnecting', closed: 'error' }[s] || s; if (s === 'closed') error = 'Cannot reach the relay'; broadcast(); },
    });
  } catch (e) { state = 'error'; error = e.message; broadcast(); }
}

/** Metadata only. Files are sent on request. */
const meta = ({ blob, favicon, ...m }) => m;

function onPeer(wire, info) {
  peers.set(info.sid, { wire, device: info.device, since: Date.now() });
  broadcast();
  wire.onclose = () => { peers.delete(info.sid); broadcast(); };
  wire.onjson = async m => {
    try {
      if (m.t === 'list') wire.send({ t: 'list', items: (await allItems()).map(meta) });
      if (m.t === 'get') {
        const it = await getItem(m.id);
        if (!it?.blob) return wire.send({ t: 'error', id: m.id, msg: 'File not found on computer' });
        await wire.sendBlob({ t: 'file', id: it.id, name: it.name || it.title, mime: it.mime }, it.blob);
      }
      if (m.t === 'add') { await saveText(m.text, { source: info.device, ...(m.title ? { title: String(m.title).slice(0, 200) } : {}) }); wire.send({ t: 'ok', what: 'text' }); }
    } catch (e) { wire.send({ t: 'error', id: m.id, msg: e.message }); }
  };
  wire.onblob = async (h, blob) => {
    if (h.t !== 'put') return;
    const file = new File([blob], h.name || 'file', { type: h.mime || blob.type });
    await saveFile(file, { source: info.device });
    wire.send({ t: 'ok', what: 'file', name: h.name });
  };
}

let changeTimer;
function pushChanged() {
  clearTimeout(changeTimer);
  changeTimer = setTimeout(() => peers.forEach(p => p.wire.send({ t: 'changed' })), 250);
}

function broadcast() {
  chrome.runtime.sendMessage({
    type: 'sync-status', state, error,
    peers: [...peers.values()].map(p => ({ device: p.device, since: p.since })),
  }).catch(() => {});
}

chrome.runtime.onMessage.addListener(m => {
  if (m?.type === 'stash-changed') pushChanged();
  if (m?.type === 'sync-config') start();
  if (m?.type === 'sync-ping') broadcast();
});
addEventListener('stash-changed', pushChanged); // changes made here (phone uploads)

start();
