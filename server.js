'use strict';
/**
 * Small Node server for hosts like Render: serves public/ and the /api/data
 * route. No dependencies. Vercel uses api/data.js directly and ignores this file.
 */
const http = require('http');
const fs = require('fs');
const path = require('path');
const handler = require('./api/data');

const PUBLIC = path.join(__dirname, 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };
const SECURITY = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Content-Security-Policy': "default-src 'self'; style-src 'self'; script-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'",
};

const server = http.createServer((req, res) => {
  for (const [k, v] of Object.entries(SECURITY)) res.setHeader(k, v);
  const pathname = decodeURIComponent(new URL(req.url, 'http://local').pathname);
  if (pathname === '/healthz') { res.end('ok'); return; }
  if (pathname === '/api/data') return handler(req, res);
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.statusCode = 405; return res.end(); }
  const file = path.join(PUBLIC, pathname === '/' ? 'index.html' : pathname);
  if (!file.startsWith(PUBLIC + path.sep)) { res.statusCode = 403; return res.end(); }
  fs.readFile(file, (err, body) => {
    if (err) { res.statusCode = 404; res.setHeader('Content-Type', 'text/plain; charset=utf-8'); return res.end('페이지를 찾지 못했어요.'); }
    res.setHeader('Content-Type', TYPES[path.extname(file)] || 'application/octet-stream');
    res.setHeader('Cache-Control', 'public, max-age=600');
    res.end(req.method === 'HEAD' ? undefined : body);
  });
});

server.listen(Number(process.env.PORT) || 3000, () => {
  console.log(`AI 추천 차트 listening on ${server.address().port}`);
});
