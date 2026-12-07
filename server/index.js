import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleApi, broadcast } from './api.js';
import { tick, summarize, state } from './data.js';
import { checkAllVideoSources } from './video.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const webRoot = path.resolve(__dirname, '../web');
const PORT = Number(process.env.PORT || 8787);

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon'
};

function serveStatic(req, res, pathname) {
  const rel = pathname === '/' ? 'index.html' : decodeURIComponent(pathname).replace(/^\/+/, '');
  const file = path.resolve(webRoot, rel);
  if (!file.startsWith(webRoot)) {
    res.writeHead(403); res.end('Forbidden'); return;
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('404 Not Found');
      return;
    }
    res.writeHead(200, { 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  try {
    const handled = await handleApi(req, res, url.pathname);
    if (!handled) serveStatic(req, res, url.pathname);
  } catch (err) {
    res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ ok: false, error: err.message }));
  }
});

setInterval(() => { tick(); broadcast(); }, 3000);
checkAllVideoSources().catch(() => {});
setInterval(() => { checkAllVideoSources().catch(() => {}); }, 60000);

server.listen(PORT, () => {
  const s = summarize();
  console.log(`智慧矿山平台已启动: http://localhost:${PORT}`);
  console.log(`矿山: ${s.mine.name} | 类别: ${s.mine.category} | 设备: ${s.kpi.totalDevices} | 传感点: ${state.sensors.length}`);
});
