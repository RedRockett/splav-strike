// Serves the game and passes messages between a screen and its phones. Run: npm install, npm start
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { networkInterfaces } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const PORT = process.env.PORT || 3000;
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css' };
const lan = () => Object.values(networkInterfaces()).flat().find(n => n.family === 'IPv4' && !n.internal)?.address || 'localhost';

const server = http.createServer(async (req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/lan') { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify({ url: `http://${lan()}:${PORT}/` })); }
  try {
    const file = path.join(ROOT, path.normalize(decodeURIComponent(url === '/' ? '/index.html' : url)));
    if (!file.startsWith(ROOT + path.sep)) throw 0;
    const body = await readFile(file);
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-cache' });
    res.end(body);
  } catch { res.writeHead(404); res.end('Not found'); }
});

const rooms = new Map(); let next = 1;
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 8192 });
wss.on('connection', (ws, req) => {
  const code = new URL(req.url, 'http://x').searchParams.get('room') || '';
  if (!/^[a-z0-9]{4}$/.test(code)) return ws.close(4000);
  const room = rooms.get(code) || new Map();
  if (room.size >= 24) return ws.close(4001);
  rooms.set(code, room);
  const id = 'p' + next++; ws.alive = true;
  for (const [other, state] of room.values()) ws.send(JSON.stringify({ t: 'state', id: other.id, state }));
  ws.id = id; room.set(id, [ws, {}]);
  const say = m => { const s = JSON.stringify(m); for (const [o] of room.values()) if (o !== ws && o.readyState === 1) o.send(s); };
  ws.on('message', d => {
    let m; try { m = JSON.parse(d); } catch { return; }
    if (m?.t !== 'state' || !m.state || typeof m.state !== 'object') return;
    room.set(id, [ws, m.state]); say({ t: 'state', id, state: m.state });
  });
  ws.on('pong', () => { ws.alive = true; });
  ws.on('error', () => {});
  ws.on('close', () => { room.delete(id); say({ t: 'left', id }); if (!room.size && rooms.get(code) === room) rooms.delete(code); });
});
setInterval(() => { for (const ws of wss.clients) { if (!ws.alive) ws.terminate(); else { ws.alive = false; ws.ping(); } } }, 15000);

server.listen(PORT, () => console.log(`Splav Strike: http://localhost:${PORT}  (phones on your wifi: http://${lan()}:${PORT})`));
