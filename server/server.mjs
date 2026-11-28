// Street Brawl online server: serves the game files and relays rollback-netcode inputs between
// the two players of a room. The game simulation runs only in the browsers (deterministic engine);
// the server never simulates, it pairs players and forwards their packets.
//
//   node server/server.mjs                 # PORT=8080 HOST=127.0.0.1 by default (put Caddy in front)
import { createReadStream, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.webmanifest': 'application/manifest+json',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg',
  '.ogg': 'audio/ogg',
  '.woff2': 'font/woff2',
};
// Only the game is public: never serve server/, tests/, tools/, .git, .work, node_modules, docs
const PUBLIC_DIRS = ['src', 'assets'];
const PUBLIC_FILES = ['index.html', 'showcase.html', 'manifest.webmanifest', 'favicon.ico'];

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ID_RE = /^[a-z0-9-]{1,24}$/;
const MAX_ROOMS = 2000;
const FRAME_MS = 1000 / 60;
const MAX_ROLLBACK = 8; // must match RollbackSession's default

/**
 * Input delay for a match: inputs travel player -> server -> player, so the one-way trip is about
 * half of each player's round trip to the server. Rollback hides up to MAX_ROLLBACK frames of it;
 * delay covers the rest (2 frames minimum, 5 at most so controls never feel sluggish).
 */
export function inputDelay(rttA = 0, rttB = 0) {
  const oneWay = (rttA + rttB) / 2 / FRAME_MS;
  return Math.min(5, Math.max(2, Math.ceil(oneWay) - MAX_ROLLBACK + 2));
}

/**
 * lag: optional { ms, jitter } added to relayed game packets, only for testing rollback locally
 * (env SB_LAG="80,40"). Delivery order per socket is kept, like a real TCP connection.
 */
export function createGameServer({ log = console.log, lag = null } = {}) {
  const rooms = new Map(); // code -> room
  let waiting = null; // socket in the quick-match queue

  // --- static files ----------------------------------------------------------------------

  function serveStatic(req, res) {
    const url = new URL(req.url, 'http://x');
    if (url.pathname === '/healthz') {
      res.writeHead(200, { 'content-type': 'application/json' });
      return res.end(JSON.stringify({ ok: true, rooms: rooms.size, waiting: Boolean(waiting) }));
    }
    let rel = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
    rel = normalize(rel).split(sep).join('/');
    const allowed = PUBLIC_FILES.includes(rel) || PUBLIC_DIRS.some((d) => rel.startsWith(`${d}/`));
    if (!allowed || rel.includes('..') || rel.split('/').some((p) => p.startsWith('.')) || !MIME[extname(rel)]) {
      res.writeHead(404, { 'content-type': 'text/plain' });
      return res.end('not found');
    }
    const file = join(ROOT, rel);
    let st;
    try {
      st = statSync(file);
    } catch {
      st = null;
    }
    if (!st?.isFile()) {
      res.writeHead(404, { 'content-type': 'text/plain' });
      return res.end('not found');
    }
    // HTML always revalidates (it carries the ?v= import map); versioned modules can be cached hard
    const cache = rel.endsWith('.html') ? 'no-cache' : url.searchParams.has('v') ? 'public, max-age=31536000, immutable' : 'public, max-age=3600';
    res.writeHead(200, { 'content-type': MIME[extname(rel)], 'content-length': st.size, 'cache-control': cache });
    if (req.method === 'HEAD') return res.end();
    createReadStream(file).pipe(res);
  }

  // --- rooms -----------------------------------------------------------------------------

  const send = (ws, msg) => ws && ws.readyState === 1 && ws.send(JSON.stringify(msg));
  const relay = (ws, msg) => {
    if (!lag || !ws) return send(ws, msg);
    const due = Math.max(ws.lagDue || 0, Date.now() + lag.ms + Math.random() * lag.jitter);
    ws.lagDue = due;
    setTimeout(() => send(ws, msg), due - Date.now());
  };
  const other = (ws) => ws.room?.players[1 - ws.slot];

  function newCode() {
    for (;;) {
      let code = '';
      for (let i = 0; i < 4; i++) code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
      if (!rooms.has(code)) return code;
    }
  }

  function makeRoom() {
    const room = { code: newCode(), players: [null, null], picks: [null, null], ready: [false, false], stage: null };
    rooms.set(room.code, room);
    return room;
  }

  function seat(ws, room, slot) {
    ws.room = room;
    ws.slot = slot;
    room.players[slot] = ws;
    send(ws, { t: 'room', code: room.code, slot });
    if (room.players[0] && room.players[1]) for (const p of room.players) send(p, { t: 'peer' });
  }

  function leave(ws) {
    if (waiting === ws) waiting = null;
    const room = ws.room;
    if (!room) return;
    send(other(ws), { t: 'left' });
    room.players[ws.slot] = null;
    for (const p of room.players) if (p) p.room = null;
    rooms.delete(room.code);
    ws.room = null;
  }

  function handle(ws, msg) {
    const room = ws.room;
    switch (msg.t) {
      case 'ping':
        if (typeof msg.rtt === 'number' && msg.rtt >= 0 && msg.rtt < 5000) ws.rtt = msg.rtt;
        return send(ws, { t: 'pong', ts: msg.ts });
      case 'create':
        leave(ws);
        if (rooms.size >= MAX_ROOMS) return send(ws, { t: 'error', msg: 'Server penuh, coba lagi nanti' });
        return seat(ws, makeRoom(), 0);
      case 'join': {
        leave(ws);
        const r = rooms.get(String(msg.code || '').toUpperCase());
        if (!r) return send(ws, { t: 'error', msg: 'Room tidak ditemukan' });
        if (r.players[1]) return send(ws, { t: 'error', msg: 'Room sudah penuh' });
        return seat(ws, r, 1);
      }
      case 'quick':
        leave(ws);
        if (waiting && waiting !== ws && waiting.readyState === 1) {
          const r = makeRoom();
          const first = waiting;
          waiting = null;
          seat(first, r, 0);
          return seat(ws, r, 1);
        }
        waiting = ws;
        return send(ws, { t: 'queue' });
      case 'cancel':
      case 'leave':
        return leave(ws);
      case 'pick':
        if (!room || !ID_RE.test(msg.id)) return;
        room.picks[ws.slot] = msg.id;
        room.ready = [false, false];
        for (const p of room.players) send(p, { t: 'pick', slot: ws.slot, id: msg.id });
        return;
      case 'stage':
        if (!room || ws.slot !== 0 || !ID_RE.test(msg.id)) return;
        room.stage = msg.id;
        room.ready = [false, false];
        for (const p of room.players) send(p, { t: 'stage', id: msg.id });
        return;
      case 'ready':
        if (!room || !room.picks[ws.slot]) return;
        room.ready[ws.slot] = true;
        for (const p of room.players) send(p, { t: 'ready', slot: ws.slot });
        if (room.ready[0] && room.ready[1] && room.players[0] && room.players[1]) {
          room.ready = [false, false];
          const delay = inputDelay(room.players[0].rtt, room.players[1].rtt);
          const start = { t: 'start', picks: room.picks, stage: room.stage, delay };
          for (const p of room.players) send(p, start);
        }
        return;
      case 'in':
        // Rollback input packet: relayed as-is, only shape-checked
        if (room && Number.isInteger(msg.f) && Number.isInteger(msg.b) && Number.isInteger(msg.c) && Number.isInteger(msg.a)) {
          relay(other(ws), { t: 'in', f: msg.f, b: msg.b, c: msg.c, a: msg.a });
        }
        return;
      case 'sum':
        if (room && Number.isInteger(msg.f) && typeof msg.h === 'string' && msg.h.length < 16) relay(other(ws), { t: 'sum', f: msg.f, h: msg.h });
        return;
      default:
    }
  }

  // --- wiring ----------------------------------------------------------------------------

  const http = createServer(serveStatic);
  const wss = new WebSocketServer({ server: http, path: '/ws', maxPayload: 2048 });
  wss.on('connection', (ws) => {
    ws.alive = true;
    ws.room = null;
    ws.on('pong', () => (ws.alive = true));
    ws.on('message', (data) => {
      let msg;
      try {
        msg = JSON.parse(data);
      } catch {
        return;
      }
      if (msg && typeof msg.t === 'string') handle(ws, msg);
    });
    ws.on('close', () => leave(ws));
  });
  // Drop sockets that stopped answering (phone locked, network gone)
  const beat = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.alive) {
        ws.terminate();
        continue;
      }
      ws.alive = false;
      ws.ping();
    }
  }, 10000);
  http.on('close', () => clearInterval(beat));

  return {
    http,
    wss,
    rooms,
    listen(port, host) {
      return new Promise((resolve) => http.listen(port, host, () => resolve(http.address())));
    },
    close() {
      clearInterval(beat);
      for (const ws of wss.clients) ws.terminate();
      return new Promise((resolve) => wss.close(() => http.close(() => resolve())));
    },
    log,
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const port = Number(process.env.PORT || 8080);
  const host = process.env.HOST || '127.0.0.1';
  const [ms, jitter] = (process.env.SB_LAG || '').split(',').map(Number);
  const srv = createGameServer({ lag: ms ? { ms, jitter: jitter || 0 } : null });
  srv.listen(port, host).then((a) => console.log(`Street Brawl server on http://${a.address}:${a.port} (ws path /ws)`));
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => srv.close().then(() => process.exit(0)));
}
