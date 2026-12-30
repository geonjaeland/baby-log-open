// 내 컴퓨터에서 실행하는 서버. 버셀과 같은 규칙(vercel.json)으로 파일과 API를 내보낸다.
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { Readable } from 'node:stream';

const app = (await import('../api/index.js')).default;
const root = new URL('../public', import.meta.url).pathname, port = Number(process.env.PORT) || 8787;
const { headers } = JSON.parse(await readFile(new URL('../vercel.json', import.meta.url), 'utf8'));
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.txt': 'text/plain; charset=utf-8' };
createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  if (url.pathname.startsWith('/api/')) {
    url.searchParams.set('__path', url.pathname.slice(5)); url.pathname = '/api/index';
    const body = req.method === 'GET' || req.method === 'HEAD' ? undefined : Readable.toWeb(req);
    const r = await app.fetch(new Request(url, { method: req.method, headers: req.headers, body, duplex: 'half' }));
    res.writeHead(r.status, Object.fromEntries(r.headers));
    return res.end(Buffer.from(await r.arrayBuffer()));
  }
  try {
    const file = join(root, normalize(url.pathname === '/' ? '/index.html' : url.pathname)), body = await readFile(file);
    for (const h of headers[0].headers) res.setHeader(h.key, h.value);
    res.writeHead(200, { 'content-type': TYPES[extname(file)] || 'application/octet-stream' }).end(body);
  } catch { res.writeHead(404).end('없는 페이지예요'); }
}).listen(port, () => console.log(`http://localhost:${port}`));
