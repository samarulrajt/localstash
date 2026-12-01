// Minimal ntfy-compatible relay + static server for tests.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const SITE = new URL('../site', import.meta.url).pathname;
const subs = new Map(); export const log = [];
const types = { '.woff': 'font/woff', '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
export function start(port) {
  return new Promise(r => {
    const srv = http.createServer((req, res) => {
      const u = new URL(req.url, 'http://x');
      res.setHeader('Access-Control-Allow-Origin', '*'); res.setHeader('Access-Control-Allow-Headers', '*');
      if (req.method === 'OPTIONS') return res.writeHead(204).end();
      if (u.pathname.startsWith('/app') || u.pathname.startsWith('/fonts')) {
        let p = path.join(SITE, u.pathname); if (p.endsWith('/')) p += 'index.html';
        if (!fs.existsSync(p)) return res.writeHead(404).end();
        res.writeHead(200, { 'content-type': types[path.extname(p)] || 'application/octet-stream' });
        return res.end(fs.readFileSync(p));
      }
      const m = u.pathname.match(/^\/([\w-]+)(\/sse)?$/);
      if (!m) return res.writeHead(404).end();
      if (req.method === 'GET' && m[2]) {
        res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-cache' });
        res.write(`data: ${JSON.stringify({ event: 'open', topic: m[1] })}\n\n`);
        if (!subs.has(m[1])) subs.set(m[1], new Set()); subs.get(m[1]).add(res);
        req.on('close', () => subs.get(m[1]).delete(res)); return;
      }
      if (req.method === 'POST') {
        let body = ''; req.on('data', c => body += c); req.on('end', () => {
          log.push({ topic: m[1], body, query: u.search });
          for (const s of subs.get(m[1]) || []) s.write(`data: ${JSON.stringify({ id: Math.random(), time: Date.now() / 1000 | 0, event: 'message', topic: m[1], message: body })}\n\n`);
          res.writeHead(200, { 'content-type': 'application/json' }).end('{}');
        }); return;
      }
      res.writeHead(405).end();
    });
    srv.listen(port, () => r(srv));
  });
}
