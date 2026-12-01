// Renders PRIVACY.md and docs/self-hosting.md into styled pages in site/. Run: node scripts/docs.cjs
const fs = require('fs'), path = require('path');
let mdit; try { mdit = require('markdown-it'); } catch { mdit = require('/opt/npm-tools/node_modules/markdown-it'); }
const md = mdit({ html: false, linkify: true });
const root = path.join(__dirname, '..');
const page = (title, body) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} · Local Stash</title><link rel="icon" href="favicon.png"><link rel="stylesheet" href="site.css"></head><body>
<div class="wrap"><nav class="nav"><a class="brand" href="./"><img src="favicon.png" alt="">Local Stash</a>
<div class="links"><a href="./#how">How it works</a><a href="self-hosting.html">Self-host</a><a href="privacy.html">Privacy</a></div></nav></div>
<main class="doc">${body}</main></body></html>`;
for (const [src, out, title] of [['PRIVACY.md', 'site/privacy.html', 'Privacy policy'], ['docs/self-hosting.md', 'site/self-hosting.html', 'Self-hosting']]) {
  fs.writeFileSync(path.join(root, out), page(title, md.render(fs.readFileSync(path.join(root, src), 'utf8'))));
  console.log('wrote', out);
}
