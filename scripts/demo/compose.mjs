// Re-record the demo video: needs Playwright + ffmpeg. From the repo root:
//   S=<folder whose node_modules has playwright> ROOT=$PWD node scripts/demo/record.mjs
//   S=<same folder> ROOT=$PWD DEST=publish-kit/promo node scripts/demo/compose.mjs
// Intermediate frames go to $S/demo/out.
// Renders the frame/caption layers and composites the final demo video with ffmpeg.
import { createRequire } from 'module';
import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
const S = process.env.S, ROOT = process.env.ROOT, OUT = S + '/demo/out', DEST = process.env.DEST;
const pw = createRequire(S + '/')('playwright');
const marks = JSON.parse(fs.readFileSync(OUT + '/marks.json'));
const END_CARD = 4;

// geometry (1920x1080)
const WIN = { x: 110, y: 196, w: 1120, h: 840, bar: 44 };
const PANEL = { x: WIN.x + WIN.w - 420, y: WIN.y + WIN.bar, w: 420, h: 796 };
const PH = { x: 1392, y: 190, w: 392, h: 852, bezel: 13 };
const font = f => 'data:font/woff;base64,' + fs.readFileSync(`${ROOT}/site/fonts/${f}`).toString('base64');
const icon = 'data:image/png;base64,' + fs.readFileSync(`${ROOT}/extension/icons/128.png`).toString('base64');
const boarding = 'data:image/png;base64,' + fs.readFileSync(OUT + '/boarding.png').toString('base64');
const css = `@font-face{font-family:'DM Sans';src:url(${font('DMSans.woff')})}@font-face{font-family:'Archivo Black';src:url(${font('ArchivoBlack.woff')})}
*{box-sizing:border-box}body{margin:0;width:1920px;height:1080px;position:relative;overflow:hidden;font-family:'DM Sans';color:#1B1440;background:transparent}
.abs{position:absolute}`;

const rr = (x, y, w, h, r) => `M${x + r},${y}h${w - 2 * r}a${r},${r} 0 0 1 ${r},${r}v${h - 2 * r}a${r},${r} 0 0 1 ${-r},${r}h${-(w - 2 * r)}a${r},${r} 0 0 1 ${-r},${-r}v${-(h - 2 * r)}a${r},${r} 0 0 1 ${r},${-r}z`;
// panel hole: square except bottom-right corner (window corner)
const panelHole = (() => { const { x, y, w, h } = PANEL, r = 14; return `M${x},${y}h${w}v${h - r}a${r},${r} 0 0 1 ${-r},${r}h${-(w - r)}z`; })();
const phOuter = rr(PH.x - PH.bezel, PH.y - PH.bezel, PH.w + 2 * PH.bezel, PH.h + 2 * PH.bezel, 58);
const phScreen = rr(PH.x, PH.y, PH.w, PH.h, 46);

function frameLayer(step, title, sub) {
  return `<svg class="abs" style="left:0;top:0" width="1920" height="1080"><path fill-rule="evenodd" fill="#F5F3FF" d="M0,0H1920V1080H0z ${panelHole} ${phScreen}"/>
    <path fill-rule="evenodd" fill="#1B1440" d="${phOuter} ${phScreen}"/></svg>
  <div class="abs" style="left:${WIN.x}px;top:${WIN.y}px;width:${WIN.w}px;height:${WIN.h}px;border-radius:14px;box-shadow:0 40px 80px -30px rgba(27,20,64,.45),0 0 0 1px rgba(27,20,64,.08)"></div>
  <div class="abs" style="left:${PH.x - PH.bezel}px;top:${PH.y - PH.bezel}px;width:${PH.w + 2 * PH.bezel}px;height:${PH.h + 2 * PH.bezel}px;border-radius:58px;box-shadow:0 40px 80px -30px rgba(27,20,64,.55)"></div>
  <div class="abs" style="left:${WIN.x}px;top:${WIN.y}px;width:${WIN.w}px;height:${WIN.bar}px;background:#ECE9F7;border-radius:14px 14px 0 0;display:flex;align-items:center;padding:0 16px;gap:8px;border-bottom:1px solid #E4E0F5">
    <i style="width:12px;height:12px;border-radius:50%;background:#ff5f57"></i><i style="width:12px;height:12px;border-radius:50%;background:#febc2e"></i><i style="width:12px;height:12px;border-radius:50%;background:#28c840"></i>
    <div style="margin-left:18px;flex:1;max-width:620px;height:28px;border-radius:14px;background:#fff;font-size:14px;color:#5B567A;display:flex;align-items:center;padding:0 14px">trips.example.com/booking/LS214</div></div>
  <div class="abs" style="left:${WIN.x}px;top:${PANEL.y}px;width:${WIN.w - PANEL.w}px;height:${PANEL.h}px;background:#fff;border-radius:0 0 0 14px;border-right:1px solid #E4E0F5;padding:46px 52px">
    <div style="font:600 15px 'DM Sans';color:#19C39A;letter-spacing:.08em">✓ BOOKING CONFIRMED</div>
    <div style="font:40px 'Archivo Black';margin:10px 0 6px;letter-spacing:-.01em">Your trip to Goa</div>
    <div style="color:#5B567A;font-size:18px">Flight LS 214 · 15 December · Seat 14A</div>
    <img src="${boarding}" style="width:100%;margin-top:30px;border-radius:12px;box-shadow:0 16px 36px -18px rgba(27,20,64,.5)">
    ${[92, 84, 88, 60].map(w => `<div style="height:12px;border-radius:6px;background:#EEEBFA;margin-top:18px;width:${w}%"></div>`).join('')}</div>
  <div class="abs" style="left:${WIN.x}px;top:42px;display:flex;align-items:center;gap:22px">
    <div style="width:70px;height:70px;border-radius:50%;background:#FFE45C;font:36px 'Archivo Black';display:flex;align-items:center;justify-content:center">${step}</div>
    <div><div style="font:50px/1.05 'Archivo Black';letter-spacing:-.015em">${title}</div><div style="font-size:24px;color:#5B567A;margin-top:8px">${sub}</div></div></div>`;
}
const endCard = `<div class="abs" style="inset:0;background:#F5F3FF;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center">
  <img src="${icon}" style="width:120px;height:120px">
  <div style="font:96px 'Archivo Black';letter-spacing:-.02em;margin-top:26px">Local Stash</div>
  <div style="font-size:36px;color:#5B567A;margin-top:6px">Your files &amp; links, on your devices. Not the cloud.</div>
  <div style="display:flex;gap:14px;margin-top:40px">${['Free', 'No account', 'Open source', 'Android &amp; iPhone'].map(t => `<span style="background:#ECE8FF;color:#5A3BF0;font-weight:700;font-size:24px;padding:10px 22px;border-radius:999px">${t}</span>`).join('')}</div>
  <div style="margin-top:46px;background:#1B1440;color:#fff;font-weight:700;font-size:30px;padding:20px 40px;border-radius:999px">Add to Chrome · localstash.vercel.app</div></div>`;

const b = await pw.chromium.launch({ channel: 'chromium', headless: true });
const pg = await b.newPage({ viewport: { width: 1920, height: 1080 } });
const shot = async (html, file) => { await pg.setContent(`<style>${css}</style>${html}`); await pg.evaluate(() => document.fonts.ready); await pg.screenshot({ path: `${OUT}/${file}`, omitBackground: true }); };
await shot(frameLayer(1, 'Drop a file into Local Stash', 'Drag, paste or right-click anything in Chrome'), 'L1.png');
await shot(frameLayer(2, 'Scan the QR code with your phone', 'Android or iPhone. No app, no account.'), 'L2.png');
await shot(frameLayer(3, 'It’s on your phone', 'Straight over your Wi-Fi, end-to-end encrypted. No cloud.'), 'L3.png');
await shot(endCard, 'L4.png');
await b.close();

const live = marks.end, total = live + END_CARD;
const T = n => n.toFixed(3);
const ff = (...a) => execFileSync('ffmpeg', ['-loglevel', 'error', '-y', ...a], { stdio: 'inherit' });
const fc = [
  `color=c=#F5F3FF:s=1920x1080:r=30:d=${T(total)}[bg]`,
  `[0:v]setpts=PTS-STARTPTS,tpad=stop_mode=clone:stop_duration=${END_CARD}[pa]`,
  `[1:v]setpts=PTS-STARTPTS,tpad=stop_mode=clone:stop_duration=${END_CARD}[ph]`,
  `[bg][pa]overlay=${PANEL.x}:${PANEL.y}:shortest=0[a]`,
  `[a][ph]overlay=${PH.x}:${PH.y}[b]`,
  `[b][2:v]overlay=0:0:enable='lt(t,${T(marks.s2)})'[c]`,
  `[c][3:v]overlay=0:0:enable='between(t,${T(marks.s2)},${T(marks.s3)})'[d]`,
  `[d][4:v]overlay=0:0:enable='between(t,${T(marks.s3)},${T(live)})'[e]`,
  `[5:v]format=rgba,fade=t=in:st=${T(live)}:d=0.5:alpha=1[ec]`,
  `[e][ec]overlay=0:0:enable='gte(t,${T(live)})',trim=duration=${T(total)},format=yuv420p[out]`,
].join(';');
const loop = f => ['-loop', '1', '-framerate', '30', '-t', T(total), '-i', `${OUT}/${f}`];
ff('-i', `${OUT}/panel.mp4`, '-i', `${OUT}/phone.mp4`, ...loop('L1.png'), ...loop('L2.png'), ...loop('L3.png'), ...loop('L4.png'),
  '-filter_complex', fc, '-map', '[out]', '-r', '30', '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-profile:v', 'high', '-movflags', '+faststart', `${DEST}/demo.mp4`);
// GIF for README / Reddit: 960 wide, 15 fps, shared palette
ff('-i', `${DEST}/demo.mp4`, '-vf', 'fps=15,scale=960:-1:flags=lanczos,split[s0][s1];[s0]palettegen=max_colors=160:stats_mode=diff[p];[s1][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle', `${DEST}/demo.gif`);
// poster frame (step 3) for thumbnails
ff('-ss', T(marks.end - 1), '-i', `${DEST}/demo.mp4`, '-frames:v', '1', '-update', '1', `${DEST}/demo-poster.png`);
console.log('total', T(total), 's');
