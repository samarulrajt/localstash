import pw from 'playwright';
import { start, log } from './relay.mjs';
import fs from 'node:fs';
const PORT = 8787, BASE = `http://localhost:${PORT}`;
const srv = await start(PORT);
const ext = new URL('../extension', import.meta.url).pathname;
const CHROME = process.env.CHROME || undefined; // path to Chrome, or Playwright's bundled Chromium
const flags = ['--disable-features=WebRtcHideLocalIpsWithMdns'];
const ctx = await pw.chromium.launchPersistentContext('/tmp/p' + Date.now(), { executablePath: CHROME, headless: true,
  args: ['--headless=new', `--disable-extensions-except=${ext}`, `--load-extension=${ext}`, ...flags], acceptDownloads: true });
let [sw] = ctx.serviceWorkers(); if (!sw) sw = await ctx.waitForEvent('serviceworker');
const id = sw.url().split('/')[2];
const errs = []; const ok = (c, m) => console.log((c ? 'PASS ' : 'FAIL ') + m);
const p = await ctx.newPage(); p.on('pageerror', e => errs.push('panel: ' + e.message)); p.on('console', m => m.type() === 'error' && errs.push('panel console: ' + m.text()));
await p.goto(`chrome-extension://${id}/sidepanel.html?tab=1`);

// ---------- adding ----------
await p.click('#noteBtn'); await p.fill('#noteText', 'Buy milk\nand eggs'); await p.click('#noteSave');
await p.click('#noteBtn'); await p.fill('#noteText', 'https://example.com/blog/my-first-post'); await p.click('#noteSave');
const png = fs.readFileSync(new URL('../site/app/icons/192.png', import.meta.url));
await p.setInputFiles('#fileInput', [{ name: 'logo.png', mimeType: 'image/png', buffer: png }, { name: 'readme.txt', mimeType: 'text/plain', buffer: Buffer.from('hello from a text file') }]);
await p.waitForTimeout(800);
const titles = await p.locator('.item .title').allInnerTexts();
ok(titles.length === 4, 'four items saved: ' + JSON.stringify(titles));
ok(titles.includes('example.com › blog › my first post'), 'auto pretty title for bare URL');
ok(await p.locator('.item .ico img[src^="data:image/jpeg"]').count() >= 1, 'image thumbnail generated');

// ---------- keyboard + preview ----------
await p.keyboard.press('/'); ok(await p.evaluate(() => document.activeElement.id) === 'search', '/ focuses search');
await p.keyboard.type('logo'); await p.waitForTimeout(200);
ok(await p.locator('.item').count() === 1, 'search filters to 1');
await p.keyboard.press('Escape'); await p.keyboard.press('Escape');
await p.waitForTimeout(200);
await p.keyboard.press('Control+k'); await p.keyboard.press('Escape'); await p.evaluate(() => document.activeElement.blur());
await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown');
ok(await p.locator('.item.sel').count() === 1, 'arrow keys select');
// find index of logo
const idx = titles.indexOf('logo.png');
await p.locator('.item .ico').nth(idx).click();
ok(await p.locator('#pvBody img').count() === 1, 'image preview opens');
await p.keyboard.press('ArrowRight'); await p.waitForTimeout(200);
ok(!(await p.locator('#preview').isHidden()), 'preview next works: ' + await p.locator('#pvTitle').innerText());
await p.keyboard.press('Escape'); ok(await p.locator('#preview').isHidden(), 'Esc closes preview');
await p.locator('.item .ico').nth(titles.indexOf('readme.txt')).click();
ok((await p.locator('#pvBody pre').innerText()).includes('hello from a text file'), 'text preview');
await p.keyboard.press('Escape');
await p.click('[data-f=image]'); await p.waitForTimeout(150); ok(await p.locator('.item').count() === 1, 'Images filter'); await p.click('[data-f=all]');

// ---------- folder (OPFS stands in for a real folder) ----------
await p.evaluate(async () => {
  const root = await navigator.storage.getDirectory();
  const dir = await root.getDirectoryHandle('MyStash', { create: true });
  window.showDirectoryPicker = async () => dir;
});
await p.click('[data-sheet=folder]'); await p.click('#pickFolder'); await p.waitForTimeout(1500);
const listing = async () => p.evaluate(async () => {
  const out = []; const walk = async (d, pre) => { for await (const [n, h] of d.entries()) h.kind === 'directory' ? await walk(h, pre + n + '/') : out.push(pre + n); };
  await walk(await (await navigator.storage.getDirectory()).getDirectoryHandle('MyStash'), ''); return out.sort();
});
let files = await listing();
console.log('   folder:', files.join(', '));
ok(files.includes('Files/logo.png') && files.includes('Files/readme.txt') && files.some(f => f.startsWith('Notes/Buy milk')) && files.includes('Links.html'), 'folder mirror written');
ok(await p.locator('#folderOk').isVisible(), 'folder shows connected');
// delete note -> file removed
p.on('dialog', d => d.accept(d.type() === 'prompt' ? 'DELETE' : undefined));
const noteIdx = (await p.locator('.item .title').allInnerTexts()).indexOf('Buy milk');
await p.locator('.item').nth(noteIdx).hover(); await p.locator('.item').nth(noteIdx).locator('[data-a=delete]').click(); await p.waitForTimeout(1800);
files = await listing(); ok(!files.some(f => f.startsWith('Notes/')), 'deleting item removes its file from folder');
// wipe browser copy then restore from folder
await p.evaluate(async () => { const db = await import('./db.js'); await db.clearAll(); });
await p.waitForTimeout(2000);
ok(await p.locator('.item').count() === 0, 'browser stash cleared');
ok((await listing()).includes('Files/logo.png'), 'wipe guard: folder kept files after browser stash was emptied');
// mirror would now delete files! restore must come first -> check folder still intact? (mirror runs 800ms after change)
await p.click('#restoreFolder'); await p.waitForTimeout(1500);
ok(await p.locator('.item').count() === 3, 'restored 3 items from folder: ' + await p.locator('.item').count());

// ---------- phone sync ----------
await p.click('[data-sheet=phone]'); await p.click('#syncOn'); await p.waitForTimeout(300);
await p.click('[data-sheet=menu]'); await p.locator('.settings summary').click();
await p.fill('#setAppUrl', `${BASE}/app/`); await p.fill('#setRelay', BASE); await p.fill('#setStun', '');
await p.click('#saveSettings'); await p.waitForTimeout(1500);
ok(await p.locator('#qr svg').count() === 1, 'QR code shown');
// TURN settings travel in the pairing link; reset brings defaults back
await p.click('[data-sheet=menu]'); await p.fill('#setTurnUrl', 'turn:turn.example.com:3478'); await p.fill('#setTurnUser', 'stash'); await p.fill('#setTurnPass', 'secret');
await p.click('#saveSettings'); await p.waitForTimeout(800);
const withTurn = await p.evaluate(async () => { const { getKV } = await import('./db.js'); return getKV('sync'); });
ok(withTurn.turn?.urls === 'turn:turn.example.com:3478' && withTurn.turn.username === 'stash', 'TURN settings saved');
await p.click('[data-sheet=menu]'); await p.fill('#setTurnUrl', 'http://bad'); await p.click('#saveSettings'); await p.waitForTimeout(300);
ok((await p.locator('#toast').innerText()).includes('turn:'), 'invalid TURN address rejected');
await p.fill('#setTurnUrl', ''); await p.click('#saveSettings'); await p.waitForTimeout(800);
await p.click('[data-sheet=phone]'); await p.click('[data-sheet=phone]');
ok(await p.locator('#ownServer').isVisible(), '"Use your own server" link on phone screen');
await p.click('#ownServer'); await p.waitForTimeout(300);
ok(await p.locator('#advanced').evaluate(d => d.open) && await p.locator('#setAppUrl').isVisible(), 'link opens the server settings');
console.log('   status:', await p.locator('#syncStatus').innerText());
const offscreen = (await sw.evaluate(() => chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] }))).length;
ok(offscreen === 1, 'offscreen sync host running');
const pairUrl = await p.evaluate(async () => {
  const { getKV } = await import('./db.js'); const c = await getKV('sync');
  const q = new URLSearchParams({ r: c.room, k: c.key, s: c.relay, t: '0', n: 'Test PC' }); return c.appUrl + '#' + q;
});

// phone = separate browser, no extension
const phoneB = await pw.chromium.launch({ executablePath: CHROME, headless: true, args: flags });
const phoneCtx = await phoneB.newContext({ acceptDownloads: true, userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36', viewport: { width: 400, height: 800 } });
const ph = await phoneCtx.newPage(); ph.on('pageerror', e => errs.push('phone: ' + e.message));
await ph.goto(pairUrl);
await ph.waitForSelector('#status.ok', { timeout: 20000 }).catch(() => {});
console.log('   phone status:', await ph.locator('#status').innerText());
ok((await ph.locator('#status').innerText()).includes('Connected'), 'phone connected over WebRTC');
ok(!(await ph.evaluate(() => location.hash)), 'pairing key removed from URL');
await ph.waitForTimeout(500);
ok(await ph.locator('.item').count() === 3, 'phone sees stash: ' + await ph.locator('.item').count());
await p.waitForTimeout(300);
ok((await p.locator('#peerList').innerText()).includes('Pixel 8'), 'computer shows connected phone: ' + await p.locator('#peerList').innerText());
// download file on phone
const fileRow = ph.locator('.item', { hasText: 'readme.txt' });
const [dl] = await Promise.all([ph.waitForEvent('download'), fileRow.locator('.act').click()]);
ok(fs.readFileSync(await dl.path(), 'utf8') === 'hello from a text file', 'phone downloaded file over P2P');
// bigger file roundtrip (3 MB) phone -> pc
const big = Buffer.alloc(3 * 1024 * 1024, 7); big.write('START'); big.write('END', big.length - 3);
await ph.setInputFiles('#sendFiles', { name: 'photo.jpg', mimeType: 'image/jpeg', buffer: big });
await ph.fill('#sendText', 'https://news.ycombinator.com'); await ph.click('#textForm button');
await p.waitForTimeout(3000);
const pcTitles = await p.locator('.item .title').allInnerTexts();
ok(pcTitles.includes('photo.jpg'), 'phone → computer file arrived');
const size = await p.evaluate(async () => { const { allItems } = await import('./db.js'); const it = (await allItems()).find(i => i.name === 'photo.jpg'); const b = new Uint8Array(await it.blob.arrayBuffer()); return [it.blob.size, String.fromCharCode(...b.slice(0, 5)), String.fromCharCode(...b.slice(-3)), it.source]; });
ok(size[0] === big.length && size[1] === 'START' && size[2] === 'END', '3 MB file intact: ' + JSON.stringify(size));
ok(pcTitles.some(t => t.includes('news.ycombinator.com')), 'phone → computer link arrived');
await ph.waitForTimeout(800);
ok(await ph.locator('.item').count() === 5, 'phone list auto-updated: ' + await ph.locator('.item').count());
// privacy: relay only ever saw ciphertext
const leaked = log.some(l => /hello from a text file|readme\.txt|photo\.jpg|ycombinator|"sdp"|candidate:/i.test(l.body));
ok(!leaked && log.length > 0, `relay saw ${log.length} messages, all encrypted; cache=no: ${log.every(l => l.query.includes('cache=no'))}`);
// share target
await ph.goto(`${BASE}/app/?url=${encodeURIComponent('https://shared.example/page')}&text=Cool%20article`);
await ph.waitForSelector('#status.ok', { timeout: 20000 }).catch(() => {});
await p.waitForTimeout(2000);
const t6 = await p.locator('.item .title').allInnerTexts(); ok(t6.includes('Cool article'), 'Android share-sheet link arrived as a titled link: ' + t6[0]);
await p.screenshot({ path: 'tests/panel.png' }); await ph.screenshot({ path: 'tests/phone.png' });
await p.evaluate(() => { document.querySelectorAll('.sheet').forEach(s => s.classList.add('hidden')); }); await p.setViewportSize({ width: 420, height: 900 });
await p.goto(`chrome-extension://${id}/sidepanel.html`); await p.waitForTimeout(500); await p.screenshot({ path: 'tests/panel-narrow.png' });
console.log('errors', errs);
await phoneB.close(); await ctx.close(); srv.close(); process.exit(0);
