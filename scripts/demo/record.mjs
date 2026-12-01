// Re-record the demo video: needs Playwright + ffmpeg. From the repo root:
//   S=<folder whose node_modules has playwright> ROOT=$PWD node scripts/demo/record.mjs
//   S=<same folder> ROOT=$PWD DEST=publish-kit/promo node scripts/demo/compose.mjs
// Intermediate frames go to $S/demo/out.
// Records the Local Stash demo: real extension panel + real phone app, paired over a local relay.
// Writes screen frames + timing marks into OUT; compose.sh turns them into the final video.
import { createRequire } from 'module';
import fs from 'node:fs';
const S = process.env.S; const ROOT = process.env.ROOT; const OUT = S + '/demo/out';
const pw = createRequire(S + '/')('playwright');
const { start } = await import(ROOT + '/tests/relay.mjs');
const PORT = 8787, BASE = `http://localhost:${PORT}`;
const srv = await start(PORT);
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT + '/panel', { recursive: true }); fs.mkdirSync(OUT + '/phone', { recursive: true });
const now = () => Date.now() / 1000;
const wait = ms => new Promise(r => setTimeout(r, ms));
const flags = ['--disable-features=WebRtcHideLocalIpsWithMdns'];
const PANEL = { width: 420, height: 796 }, PHONE = { width: 392, height: 852 };

// ---------- art: images used in the stash ----------
const artB = await pw.chromium.launch({ channel: 'chromium', headless: true });
const art = await artB.newPage({ deviceScaleFactor: 1 });
const fontCss = `@font-face{font-family:'DM Sans';src:url(${BASE}/fonts/DMSans.woff)}@font-face{font-family:'Archivo Black';src:url(${BASE}/fonts/ArchivoBlack.woff)}`;
async function render(html, w, h, type = 'png') {
  await art.setViewportSize({ width: w, height: h });
  await art.setContent(`<style>${fontCss}*{box-sizing:border-box}body{margin:0;width:${w}px;height:${h}px;overflow:hidden;font-family:'DM Sans'}</style>${html}`);
  await art.evaluate(() => document.fonts.ready);
  return art.screenshot({ type, quality: type === 'jpeg' ? 90 : undefined });
}
const bars = Array.from({ length: 46 }, (_, i) => `<i style="display:inline-block;width:${[3, 2, 5, 2, 4, 3][i % 6]}px;height:64px;background:#1B1440;margin-right:${[3, 4, 2, 5][i % 4]}px"></i>`).join('');
const boarding = await render(`<div style="width:1000px;height:560px;background:#fff;display:flex;font-family:'DM Sans';color:#1B1440">
  <div style="flex:1;padding:44px 52px;background:linear-gradient(135deg,#5A3BF0,#7d63ff);color:#fff;border-radius:0">
    <div style="font:600 22px 'DM Sans';letter-spacing:.2em;opacity:.85">BOARDING PASS</div>
    <div style="display:flex;align-items:center;gap:36px;margin-top:40px"><div><div style="font:76px 'Archivo Black'">BLR</div><div style="opacity:.85;font-size:22px">Bengaluru</div></div>
    <div style="font-size:54px">✈</div><div><div style="font:76px 'Archivo Black'">GOI</div><div style="opacity:.85;font-size:22px">Goa</div></div></div>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:22px;margin-top:52px;font-size:20px">
      <div><div style="opacity:.75">Passenger</div><b style="font-size:26px">A. Traveller</b></div><div><div style="opacity:.75">Flight</div><b style="font-size:26px">LS 214</b></div><div><div style="opacity:.75">Date</div><b style="font-size:26px">15 Dec</b></div>
      <div><div style="opacity:.75">Gate</div><b style="font-size:26px">7</b></div><div><div style="opacity:.75">Boards</div><b style="font-size:26px">06:40</b></div><div><div style="opacity:.75">Seat</div><b style="font-size:26px">14A</b></div></div></div>
  <div style="width:280px;background:#FFE45C;padding:44px 30px;border-left:4px dashed #1B1440">
    <div style="font:600 18px 'DM Sans';letter-spacing:.2em">SEAT</div><div style="font:96px 'Archivo Black';line-height:1.1">14A</div>
    <div style="margin-top:40px;transform:rotate(90deg) translate(70px,40px);transform-origin:left top;white-space:nowrap">${bars}</div></div></div>`, 1000, 560);
const sunset = await render(`<div style="width:900px;height:600px;background:linear-gradient(#ff9a5a,#ffcf6b 45%,#3f7ad6 62%,#1d4fa8);position:relative">
  <div style="position:absolute;left:340px;top:170px;width:220px;height:220px;border-radius:50%;background:#fff3b0;box-shadow:0 0 120px #fff3b0"></div>
  <div style="position:absolute;left:0;right:0;top:372px;bottom:0;background:linear-gradient(#2f68c4,#16408e)"></div>
  <div style="position:absolute;left:0;right:0;bottom:0;height:120px;background:#f1d29b;border-radius:60% 60% 0 0/40px 40px 0 0"></div></div>`, 900, 600, 'jpeg');
const plan = await render(`<div style="width:900px;height:640px;background:#1f3f8f;padding:40px;color:#cfe0ff;font:600 20px 'DM Sans'">
  <div style="position:relative;width:820px;height:560px;border:4px solid #cfe0ff">
  <div style="position:absolute;left:0;top:0;width:340px;height:300px;border:3px solid #cfe0ff;padding:16px">Living</div>
  <div style="position:absolute;left:337px;top:0;width:260px;height:220px;border:3px solid #cfe0ff;padding:16px">Kitchen</div>
  <div style="position:absolute;left:594px;top:0;width:222px;height:300px;border:3px solid #cfe0ff;padding:16px">Bedroom</div>
  <div style="position:absolute;left:0;top:297px;width:420px;height:259px;border:3px solid #cfe0ff;padding:16px">Study</div>
  <div style="position:absolute;left:417px;top:297px;width:399px;height:259px;border:3px solid #cfe0ff;padding:16px">Bath</div></div></div>`, 900, 640);
const pdf = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj 2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj 3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 144]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF');
fs.writeFileSync(OUT + '/boarding.png', boarding);

// ---------- computer: Chrome with the extension ----------
const ext = ROOT + '/extension';
const ctx = await pw.chromium.launchPersistentContext(S + '/demo/prof' + Date.now(), { channel: 'chromium', headless: true, viewport: PANEL, deviceScaleFactor: 2, colorScheme: 'light',
  args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`, ...flags] });
let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker');
const id = sw.url().split('/')[2];
const p = await ctx.newPage(); const errs = []; p.on('pageerror', e => errs.push('panel: ' + e.message));
await p.goto(`chrome-extension://${id}/sidepanel.html`);
// phone sync on, pointed at the local relay + local phone app
await p.click('[data-sheet=phone]'); await p.click('#syncOn'); await wait(300);
await p.click('[data-sheet=menu]'); await p.locator('.settings summary').click();
await p.fill('#setAppUrl', `${BASE}/app/`); await p.fill('#setRelay', BASE); await p.fill('#setStun', '');
await p.click('#saveSettings'); await wait(1500);
// a lived-in stash (oldest first)
const b64 = b => b.toString('base64');
await p.evaluate(async ({ plan, sunset, pdf }) => {
  const { saveFile, saveLink, saveText } = await import('./actions.js');
  const { updateItem } = await import('./db.js');
  const f = (b, name, type) => new File([Uint8Array.from(atob(b), c => c.charCodeAt(0))], name, { type });
  const ago = async (it, h, tags = []) => updateItem(it.id, { createdAt: Date.now() - h * 36e5, tags }, { silent: true });
  await ago(await saveFile(f(plan, 'House-plan-ground-floor.png', 'image/png')), 50, ['house']);
  await ago(await saveText('Packing list\nPassport, chargers, sunscreen, hiking shoes'), 30, ['trip']);
  await ago(await saveFile(f(pdf, 'Hotel-booking.pdf', 'application/pdf')), 26, ['trip']);
  await ago(await saveLink({ url: 'https://example.com/guides/goa-monsoon', title: 'Goa in the monsoon: a short guide' }), 20, ['trip']);
  await ago(await saveFile(f(sunset, 'Goa-beach.jpg', 'image/jpeg')), 3, ['travel']);
}, { plan: b64(plan), sunset: b64(sunset), pdf: b64(pdf) });
await p.reload(); await wait(1500);
const pairUrl = await p.evaluate(async () => {
  const { getKV } = await import('./db.js'); const c = await getKV('sync');
  return c.appUrl + '#' + new URLSearchParams({ r: c.room, k: c.key, s: c.relay, t: '0', n: 'My laptop' });
});

// ---------- phone: separate browser, no extension ----------
const phoneB = await pw.chromium.launch({ channel: 'chromium', headless: true, args: [...flags, '--window-size=392,852'] });
const phoneCtx = await phoneB.newContext({ viewport: PHONE, deviceScaleFactor: 2, colorScheme: 'light',
  userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36' });
const ph = await phoneCtx.newPage(); ph.on('pageerror', e => errs.push('phone: ' + e.message));
const home = `<meta name="viewport" content="width=device-width,initial-scale=1"><style>${fontCss}body{margin:0;height:100vh;font-family:'DM Sans';color:#fff;background:linear-gradient(160deg,#5A3BF0,#1B1440 70%);display:flex;flex-direction:column;align-items:center}
  .t{font:300 92px 'DM Sans';margin-top:140px;letter-spacing:-2px}.d{font-size:20px;opacity:.8}</style><div class="t">10:30</div><div class="d">Tuesday, 15 December</div>`;
const pages = { home };
await ph.route(BASE + '/demo/*', r => r.fulfill({ contentType: 'text/html', body: '<!doctype html><meta charset=utf-8>' + pages[r.request().url().split('/').pop()] }));
await ph.goto(BASE + '/demo/home'); await ph.setViewportSize(PHONE); await ph.evaluate(() => document.fonts.ready);

// ---------- screen capture (CDP screencast, 2x) ----------
async function cast(page, size) {
  const cdp = await page.context().newCDPSession(page); const frames = [];
  cdp.on('Page.screencastFrame', f => { frames.push({ ts: f.metadata.timestamp, data: f.data, m: f.metadata.deviceWidth + "x" + f.metadata.deviceHeight + "@" + f.metadata.pageScaleFactor }); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}); });
  const go = () => cdp.send('Page.startScreencast', { format: 'jpeg', quality: 95, maxWidth: size.width * 2, maxHeight: size.height * 2 });
  await go(); return { frames, restart: async () => { await cdp.send('Page.stopScreencast').catch(() => {}); await go(); }, stop: () => cdp.send('Page.stopScreencast').catch(() => {}) };
}
// a fake mouse cursor (and dragged file) drawn inside the panel; a tap ripple on the phone
const cursorKit = () => {
  const c = document.createElement('div'); c.id = 'demoCursor';
  c.innerHTML = `<div id="demoCard"></div><svg width="26" height="26" viewBox="0 0 24 24"><path d="M4 2l15 11-6.5 1 3.8 7.2-2.6 1.3-3.7-7.2L5 20z" fill="#1B1440" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
  Object.assign(c.style, { position: 'fixed', left: '0', top: '0', zIndex: 99999, pointerEvents: 'none', transition: 'transform 1s cubic-bezier(.45,.05,.3,1)', transform: 'translate(460px,300px)' });
  document.body.append(c);
};
const tap = async (page, sel) => {
  const b = await page.locator(sel).first().boundingBox();
  await page.evaluate(({ x, y }) => {
    const r = document.createElement('div');
    Object.assign(r.style, { position: 'fixed', left: x - 28 + 'px', top: y - 28 + 'px', width: '56px', height: '56px', borderRadius: '50%', background: 'rgba(27,20,64,.28)', zIndex: 99999, pointerEvents: 'none', transition: 'transform .45s, opacity .45s', transform: 'scale(.4)' });
    document.body.append(r); requestAnimationFrame(() => { r.style.transform = 'scale(1.3)'; r.style.opacity = '0'; }); setTimeout(() => r.remove(), 600);
  }, { x: b.x + b.width / 2, y: b.y + b.height / 2 });
  await wait(250); await page.locator(sel).first().click();
};
const moveCursor = async (sel, ms = 900) => {
  const b = await p.locator(sel).first().boundingBox();
  await p.evaluate(({ x, y, ms }) => { const c = document.getElementById('demoCursor'); c.style.transitionDuration = ms + 'ms'; c.style.transform = `translate(${x}px,${y}px)`; }, { x: b.x + b.width / 2 - 4, y: b.y + b.height / 2 - 2, ms });
  await wait(ms + 120);
};

await p.evaluate(cursorKit);
await p.evaluate(src => {
  const card = document.getElementById('demoCard');
  card.innerHTML = `<img src="${src}" style="width:150px;display:block;border-radius:6px"><div style="font:600 11px 'DM Sans';margin-top:5px;color:#1B1440">Boarding-pass.png</div>`;
  Object.assign(card.style, { position: 'absolute', left: '-60px', top: '-20px', background: '#fff', padding: '6px', borderRadius: '10px', boxShadow: '0 14px 30px -8px rgba(27,20,64,.45)', transform: 'rotate(-5deg)', opacity: '0', transition: 'opacity .25s' });
}, 'data:image/png;base64,' + b64(boarding));
await wait(500);

const panelCast = await cast(p, PANEL), phoneCast = await cast(ph, PHONE);
await wait(600);
const marks = { t0: now() };

// ===== 1. drop a file in =====
await wait(1500);
await p.evaluate(() => { const c = document.getElementById('demoCursor'); c.style.transition = 'none'; c.style.transform = 'translate(-40px,330px)'; document.getElementById('demoCard').style.opacity = '1'; });
await wait(60);
const pocket = await p.locator('#drop').boundingBox();
await p.evaluate(({ x, y }) => { const c = document.getElementById('demoCursor'); c.style.transition = 'transform 1.5s cubic-bezier(.45,.05,.3,1)'; c.style.transform = `translate(${x}px,${y}px)`; }, { x: pocket.x + pocket.width / 2 + 10, y: pocket.y + pocket.height / 2 });
await wait(900);
await p.evaluate(() => { const dt = new DataTransfer(); dt.items.add(new File(['x'], 'x.txt', { type: 'text/plain' })); document.dispatchEvent(new DragEvent('dragover', { dataTransfer: dt, bubbles: true, cancelable: true })); });
await wait(1000);
await p.evaluate(async src => {
  const blob = await (await fetch(src)).blob(); const dt = new DataTransfer();
  dt.items.add(new File([blob], 'Boarding-pass.png', { type: 'image/png' }));
  document.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
  document.getElementById('demoCard').style.opacity = '0';
}, 'data:image/png;base64,' + b64(boarding));
await wait(2800);

// ===== 2. scan the QR code =====
marks.s2 = now();
await moveCursor('[data-sheet=phone]', 800);
await p.locator('[data-sheet=phone]').click();
await wait(1400);
const qr = (await p.locator('#qr').screenshot()).toString('base64');
pages.camera = (`<meta name="viewport" content="width=device-width,initial-scale=1"><style>${fontCss}body{margin:0;height:100vh;overflow:hidden;background:radial-gradient(circle at 50% 42%,#3b3d4a,#121218 70%);font-family:'DM Sans'}
  .qr{position:absolute;left:50%;top:40%;width:220px;transform:translate(-50%,-50%) perspective(600px) rotateX(9deg) rotateZ(-3deg);filter:blur(.3px) brightness(.97);border-radius:8px;box-shadow:0 0 0 18px #fff}
  .f{position:absolute;left:50%;top:40%;width:290px;height:290px;transform:translate(-50%,-50%) scale(1.25);opacity:0;transition:all .5s}
  .f i{position:absolute;width:44px;height:44px;border:5px solid #FFE45C}.f i:nth-child(1){left:0;top:0;border-right:0;border-bottom:0;border-radius:14px 0 0 0}.f i:nth-child(2){right:0;top:0;border-left:0;border-bottom:0;border-radius:0 14px 0 0}.f i:nth-child(3){left:0;bottom:0;border-right:0;border-top:0;border-radius:0 0 0 14px}.f i:nth-child(4){right:0;bottom:0;border-left:0;border-top:0;border-radius:0 0 14px 0}
  .pill{position:absolute;left:50%;top:66%;transform:translate(-50%,30px);opacity:0;transition:all .35s;background:#FFE45C;color:#1B1440;padding:12px 20px;border-radius:999px;font-weight:700;font-size:17px;white-space:nowrap;box-shadow:0 10px 30px rgba(0,0,0,.4)}
  .lbl{position:absolute;bottom:60px;width:100%;text-align:center;color:#fff;opacity:.8;font-size:15px;letter-spacing:.12em}
  .shut{position:absolute;bottom:110px;left:50%;width:70px;height:70px;margin-left:-35px;border-radius:50%;border:5px solid #fff}</style>
  <img class="qr" src="data:image/png;base64,${qr}"><div class="f" id="f"><i></i><i></i><i></i><i></i></div>
  <div class="pill" id="pill">Open localstash.vercel.app</div><div class="shut"></div><div class="lbl">CAMERA</div>`);
await ph.goto(BASE + '/demo/camera'); await ph.evaluate(() => document.fonts.ready);
await phoneCast.restart();
await wait(700);
await ph.evaluate(() => { const f = document.getElementById('f'); f.style.opacity = '1'; f.style.transform = 'translate(-50%,-50%) scale(1)'; });
await wait(700);
await ph.evaluate(() => { const p = document.getElementById('pill'); p.style.opacity = '1'; p.style.transform = 'translate(-50%,0)'; });
await wait(900);
await tap(ph, '#pill');

// ===== 3. it's on your phone =====
await ph.goto(pairUrl); await phoneCast.restart();
marks.s3 = now();
await ph.waitForSelector('#status.ok', { timeout: 20000 }).catch(() => {});
console.log('phone status:', await ph.locator('#status').innerText());
await ph.waitForFunction(() => document.querySelector('#list .item .title')?.textContent.includes('Boarding'), null, { timeout: 10000 }).catch(() => {});
await wait(2200);
await tap(ph, '#list .item:first-child');
await ph.waitForSelector('#viewer:not(.hidden) img', { timeout: 15000 }).catch(() => console.log('viewer did not open'));
await wait(3000);
marks.end = now();
await panelCast.stop(); await phoneCast.stop();

console.log('phone meta', [...new Set(phoneCast.frames.map(f => f.m))], 'panel meta', [...new Set(panelCast.frames.map(f => f.m))]);
console.log('panel frames', panelCast.frames.length, 'phone frames', phoneCast.frames.length, 'peer:', await p.locator('#peerList').innerText().catch(() => ''));
console.log('first frame vs t0 (s):', (panelCast.frames[0]?.ts - marks.t0).toFixed(2), (phoneCast.frames[0]?.ts - marks.t0).toFixed(2));
for (const [name, c] of [['panel', panelCast], ['phone', phoneCast]]) {
  const fr = c.frames; let list = '';
  // last frame at or before t0 becomes the opening frame
  let i0 = fr.findLastIndex(f => f.ts <= marks.t0); if (i0 < 0) i0 = 0;
  const use = fr.slice(i0).filter(f => f.ts <= marks.end);
  use.forEach((f, i) => {
    const file = `${name}/${String(i).padStart(5, '0')}.jpg`; fs.writeFileSync(`${OUT}/${file}`, Buffer.from(f.data, 'base64'));
    const t = Math.max(f.ts, marks.t0), next = i + 1 < use.length ? Math.max(use[i + 1].ts, marks.t0) : marks.end;
    list += `file '${OUT}/${file}'\nduration ${Math.max(next - t, 0.001).toFixed(4)}\n`;
  });
  list += `file '${OUT}/${name}/${String(use.length - 1).padStart(5, '0')}.jpg'\n`;
  fs.writeFileSync(`${OUT}/${name}.txt`, list);
}
const rel = Object.fromEntries(Object.entries(marks).map(([k, v]) => [k, +(v - marks.t0).toFixed(3)]));
fs.writeFileSync(OUT + '/marks.json', JSON.stringify(rel));
console.log('marks', rel, 'errors', errs);
await ctx.close(); await phoneB.close(); await artB.close(); srv.close(); process.exit(0);
