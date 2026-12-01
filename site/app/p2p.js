// Shared by the extension and the phone app (copied to site/app/p2p.js by scripts/build.sh).
//
// How pairing works:
//   1. The computer makes a random room id + a random 256-bit key and shows them in a QR code.
//   2. Both devices exchange a WebRTC handshake through a relay (ntfy). Every handshake message is
//      encrypted with AES-GCM using the key from the QR code, so the relay only sees random bytes.
//   3. WebRTC then opens a direct, encrypted (DTLS) connection between the two devices. Files never
//      go through the relay.

// ---------------- base64url + crypto ----------------
export const b64u = {
  enc(bytes) {
    let s = ''; const b = new Uint8Array(bytes);
    for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000));
    return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  },
  dec(str) {
    const s = atob(str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4));
    return Uint8Array.from(s, c => c.charCodeAt(0));
  },
};
export const randomB64 = n => b64u.enc(crypto.getRandomValues(new Uint8Array(n)));
export const newPairing = () => ({ room: randomB64(16), key: randomB64(32) });

export async function importKey(keyB64) {
  return crypto.subtle.importKey('raw', b64u.dec(keyB64), 'AES-GCM', false, ['encrypt', 'decrypt']);
}
export async function seal(key, obj) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(obj)));
  const out = new Uint8Array(12 + ct.byteLength); out.set(iv); out.set(new Uint8Array(ct), 12);
  return b64u.enc(out);
}
export async function unseal(key, str) {
  const b = b64u.dec(str);
  const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.subarray(0, 12) }, key, b.subarray(12));
  return JSON.parse(new TextDecoder().decode(pt));
}

// ---------------- relay (ntfy-compatible pub/sub) ----------------
export class Relay {
  constructor({ base, room, key, me }) {
    this.base = base.replace(/\/+$/, ''); this.topic = 'lstash-' + room; this.keyB64 = key; this.me = me;
    this.handlers = new Set(); this.es = null;
  }
  async ready() { this.key ??= await importKey(this.keyB64); return this; }
  async send(obj) {
    await this.ready();
    const body = await seal(this.key, { ...obj, from: this.me, ts: Date.now() });
    // cache=no: the relay doesn't store messages. firebase=no: not forwarded anywhere else.
    const r = await fetch(`${this.base}/${this.topic}?cache=no&firebase=no`, { method: 'POST', body });
    if (!r.ok) throw new Error('Relay error ' + r.status);
  }
  on(fn) { this.handlers.add(fn); return () => this.handlers.delete(fn); }
  async listen(onState = () => {}) {
    await this.ready();
    this.close();
    const es = this.es = new EventSource(`${this.base}/${this.topic}/sse`);
    es.onopen = () => onState('open');
    es.onerror = () => onState(es.readyState === 2 ? 'closed' : 'retrying');
    es.onmessage = async e => {
      let m; try { m = JSON.parse(e.data); } catch { return; }
      if (m.event && m.event !== 'message') return;
      let obj; try { obj = await unseal(this.key, m.message); } catch { return; } // not ours / wrong key
      if (obj.from === this.me) return;
      this.handlers.forEach(h => h(obj));
    };
  }
  close() { this.es?.close(); this.es = null; }
}

// ---------------- data-channel wire: JSON messages + chunked blobs ----------------
const CHUNK = 64 * 1024;
export class Wire {
  constructor(dc) {
    this.dc = dc; dc.binaryType = 'arraybuffer';
    dc.bufferedAmountLowThreshold = 1 << 20;
    this.onjson = () => {}; this.onblob = () => {}; this.onprogress = () => {}; this.onclose = () => {};
    this.queue = Promise.resolve(); this.incoming = null;
    dc.onmessage = e => this._recv(e.data);
    dc.onclose = () => this.onclose();
  }
  get open() { return this.dc.readyState === 'open'; }
  send(obj) { if (this.open) this.dc.send(JSON.stringify(obj)); }
  /** Send a blob with a header object. Blobs go one at a time, in order. */
  sendBlob(header, blob) {
    const run = async () => {
      const bid = Math.random().toString(36).slice(2);
      this.send({ ...header, t: '_blob', inner: header.t, bid, size: blob.size });
      for (let off = 0; off < blob.size; off += CHUNK) {
        if (!this.open) throw new Error('Connection closed');
        if (this.dc.bufferedAmount > 4 << 20) await new Promise(r => { this.dc.onbufferedamountlow = () => { this.dc.onbufferedamountlow = null; r(); }; });
        this.dc.send(await blob.slice(off, off + CHUNK).arrayBuffer());
        this.onprogress({ dir: 'out', header, sent: Math.min(off + CHUNK, blob.size), size: blob.size });
      }
      this.send({ t: '_blob_end', bid });
    };
    const p = this.queue.then(run);
    this.queue = p.catch(() => {});
    return p;
  }
  _recv(data) {
    if (typeof data === 'string') {
      const m = JSON.parse(data);
      if (m.t === '_blob') { this.incoming = { header: { ...m, t: m.inner }, parts: [], got: 0 }; return; }
      if (m.t === '_blob_end' && this.incoming) {
        const { header, parts } = this.incoming; this.incoming = null;
        this.onblob(header, new Blob(parts, { type: header.mime || '' }));
        return;
      }
      return this.onjson(m);
    }
    if (!this.incoming) return;
    this.incoming.parts.push(data); this.incoming.got += data.byteLength;
    this.onprogress({ dir: 'in', header: this.incoming.header, got: this.incoming.got, size: this.incoming.header.size });
  }
  close() { try { this.dc.close(); } catch {} }
}

// ---------------- WebRTC session setup ----------------
/**
 * Build WebRTC ICE servers from settings.
 *   stun: 'stun:host:port' (comma-separated for several), '' = none
 *   turn: { urls, username, credential } (optional; relays the encrypted connection on strict networks)
 */
export function buildIce({ stun = '', turn = null } = {}) {
  const list = [];
  const stuns = String(stun || '').split(',').map(s => s.trim()).filter(Boolean);
  if (stuns.length) list.push({ urls: stuns });
  if (turn?.urls) list.push({ urls: turn.urls.split(',').map(s => s.trim()).filter(Boolean), username: turn.username || '', credential: turn.credential || '' });
  return list;
}
function rtc(iceServers) {
  return new RTCPeerConnection({ iceServers: iceServers || [] });
}
function wireIce(pc, relay, sid, to) {
  pc.onicecandidate = e => { if (e.candidate) relay.send({ t: 'ice', sid, to, c: e.candidate.toJSON() }).catch(() => {}); };
}
async function addIce(pc, pending, c) {
  if (pc.remoteDescription) await pc.addIceCandidate(c).catch(() => {});
  else pending.push(c);
}

/**
 * Computer side: wait for phones. Calls onPeer(wire, info) for each connection.
 * Returns { stop() }.
 */
export async function host({ base, room, key, iceServers, onPeer, onState = () => {} }) {
  const relay = new Relay({ base, room, key, me: 'host' });
  const sessions = new Map(); // sid → { pc, pending }
  relay.on(async m => {
    if (m.t === 'hello') {
      const old = sessions.get(m.sid);
      // Phones repeat "hello" until they get an offer; ignore repeats of a fresh session.
      if (old && Date.now() - old.at < 10_000 && old.pc.connectionState !== 'failed') return;
      old?.pc.close();
      const pc = rtc(iceServers), pending = [];
      sessions.set(m.sid, { pc, pending, at: Date.now() });
      wireIce(pc, relay, m.sid, 'phone');
      const dc = pc.createDataChannel('stash', { ordered: true });
      dc.onopen = () => onPeer(new Wire(dc), { sid: m.sid, device: m.device || 'Phone', pc });
      pc.onconnectionstatechange = () => {
        if (['failed', 'closed'].includes(pc.connectionState)) { sessions.delete(m.sid); pc.close(); }
      };
      await pc.setLocalDescription(await pc.createOffer());
      await relay.send({ t: 'offer', sid: m.sid, sdp: pc.localDescription.toJSON() });
    } else if (m.t === 'answer') {
      const s = sessions.get(m.sid); if (!s) return;
      await s.pc.setRemoteDescription(m.sdp);
      for (const c of s.pending.splice(0)) await s.pc.addIceCandidate(c).catch(() => {});
    } else if (m.t === 'ice' && m.to === 'host') {
      const s = sessions.get(m.sid); if (s) await addIce(s.pc, s.pending, m.c);
    }
  });
  await relay.listen(onState);
  return { stop() { relay.close(); sessions.forEach(s => s.pc.close()); sessions.clear(); } };
}

/**
 * Phone side: connect to the computer. Resolves with a Wire when connected.
 * Keeps saying hello until the computer answers (it may be asleep or the browser closed).
 */
export function join({ base, room, key, iceServers, device, onState = () => {}, signal }) {
  return new Promise(async (resolve, reject) => {
    const relay = new Relay({ base, room, key, me: 'phone' });
    const sid = randomB64(8);
    let pc = null, pending = [], timer = null, done = false;
    const cleanup = () => { clearInterval(timer); relay.close(); };
    signal?.addEventListener('abort', () => { cleanup(); pc?.close(); reject(new DOMException('Aborted', 'AbortError')); });

    relay.on(async m => {
      if (m.sid !== sid) return;
      if (m.t === 'offer') {
        clearInterval(timer);
        onState('handshake');
        pc?.close();
        pc = rtc(iceServers); pending = [];
        wireIce(pc, relay, sid, 'host');
        pc.ondatachannel = e => {
          const dc = e.channel;
          const ok = () => { if (done) return; done = true; cleanup(); resolve({ wire: new Wire(dc), pc }); };
          dc.readyState === 'open' ? ok() : (dc.onopen = ok);
        };
        pc.onconnectionstatechange = () => {
          if (pc.connectionState === 'failed' && !done) { onState('failed'); cleanup(); reject(new Error('Could not connect directly. Are both devices on the same Wi-Fi?')); }
        };
        await pc.setRemoteDescription(m.sdp);
        for (const c of pending.splice(0)) await pc.addIceCandidate(c).catch(() => {});
        await pc.setLocalDescription(await pc.createAnswer());
        await relay.send({ t: 'answer', sid, sdp: pc.localDescription.toJSON() });
      } else if (m.t === 'ice' && m.to === 'phone' && pc) {
        await addIce(pc, pending, m.c);
      }
    });
    await relay.listen(s => onState(s === 'open' ? 'waiting' : s));
    const hello = () => relay.send({ t: 'hello', sid, device }).catch(() => onState('relay-error'));
    hello(); timer = setInterval(hello, 3000);
  });
}
