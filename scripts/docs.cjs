// Renders Markdown into styled pages in site/. Run: node scripts/docs.cjs
//   PRIVACY.md, docs/self-hosting.md  -> site/privacy.html, site/self-hosting.html
//   docs/pages/*.md (with --- title/description --- front matter) -> site/<name>.html, plus site/sitemap.xml
const fs = require('fs'), path = require('path');
let mdit; try { mdit = require('markdown-it'); } catch { mdit = require('/opt/npm-tools/node_modules/markdown-it'); }
const md = mdit({ html: false, linkify: true });
const root = path.join(__dirname, '..');
const SITE = 'https://localstash.vercel.app';
const STORE = 'https://chromewebstore.google.com/detail/local-stash-files-links-n/mgffhhfjepoeblcmdhdjooibelaolakn';
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

const page = ({ title, description = '', body, slug, cta = false }) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)} · Local Stash</title>
${description ? `<meta name="description" content="${esc(description)}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}">` : ''}
<link rel="canonical" href="${SITE}/${slug}"><link rel="icon" href="favicon.png"><link rel="stylesheet" href="site.css"></head><body>
<div class="wrap"><nav class="nav"><a class="brand" href="./"><img src="favicon.png" alt="">Local Stash</a>
<div class="links"><a href="./#how">How it works</a><a href="self-hosting.html">Self-host</a><a href="privacy.html">Privacy</a></div></nav></div>
<main class="doc">${body}${cta ? `<div class="cta-pocket"><p><b>Local Stash is free, with no account.</b> Files, links and notes in Chrome, on your phone in one scan.</p><a class="btn ink" href="${STORE}" target="_blank" rel="noopener">Add to Chrome</a></div>` : ''}</main>
<div class="wrap"><footer><span>Local Stash, made by an independent developer.</span><span><a href="privacy.html">Privacy</a><a href="self-hosting.html">Self-hosting</a><a href="app/">Phone app</a></span></footer></div></body></html>`;

const urls = ['', 'privacy.html', 'self-hosting.html'];
for (const [src, slug, title] of [['PRIVACY.md', 'privacy.html', 'Privacy policy'], ['docs/self-hosting.md', 'self-hosting.html', 'Self-hosting']]) {
  fs.writeFileSync(path.join(root, 'site', slug), page({ title, slug, body: md.render(fs.readFileSync(path.join(root, src), 'utf8')) }));
  console.log('wrote site/' + slug);
}
const dir = path.join(root, 'docs/pages');
for (const f of fs.existsSync(dir) ? fs.readdirSync(dir).filter(f => f.endsWith('.md')).sort() : []) {
  const raw = fs.readFileSync(path.join(dir, f), 'utf8');
  const m = raw.match(/^---\n([\s\S]*?)\n---\n/);
  const meta = Object.fromEntries((m ? m[1] : '').split('\n').map(l => l.split(/:\s(.*)/s).slice(0, 2)).filter(a => a[0]));
  const slug = f.replace(/\.md$/, '.html');
  const body = md.render((m ? raw.slice(m[0].length) : raw).replaceAll('](STORE)', `](${STORE})`));
  fs.writeFileSync(path.join(root, 'site', slug), page({ title: meta.title || slug, description: meta.description, body, slug, cta: true }));
  urls.push(slug); console.log('wrote site/' + slug);
}
const today = new Date().toISOString().slice(0, 10);
fs.writeFileSync(path.join(root, 'site/sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(u => `  <url><loc>${SITE}/${u}</loc><lastmod>${today}</lastmod></url>`).join('\n')}\n</urlset>\n`);
fs.writeFileSync(path.join(root, 'site/robots.txt'), `User-agent: *\nAllow: /\nDisallow: /app/\nSitemap: ${SITE}/sitemap.xml\n`);
console.log('wrote site/sitemap.xml, site/robots.txt');
