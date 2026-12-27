// Hosts the game on this computer: static files, the live connection, and a saved game file.
// It only listens to this computer itself, never directly to the network.
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { KEY_COOKIE, makeKey, verifyKey } from '../src/keys.js';
import {
  MAX_MESSAGE,
  MAX_SOCKETS_PER_SEAT,
  SILENT_AFTER,
  freshState,
  handle,
  pictureFor,
} from '../src/room.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
};
const SAFE = {
  'content-security-policy':
    "default-src 'none'; script-src 'self'; style-src 'self'; font-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
  'x-robots-tag': 'noindex, nofollow',
};

/** Reads every public file once, so a request can never name a file on this computer. */
function readPublic(dir, prefix = '/') {
  const files = new Map();
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const type = TYPES[path.extname(entry.name)];
    if (entry.isDirectory())
      for (const [k, v] of readPublic(full, `${prefix}${entry.name}/`)) files.set(k, v);
    else if (type) {
      const body = fs.readFileSync(full);
      const etag = `"${crypto.createHash('sha256').update(body).digest('hex').slice(0, 24)}"`;
      files.set(prefix + entry.name, { body, etag, type });
    }
  }
  return files;
}

/** Replaces a file in one step, so a crash or power cut leaves the old one or the new one. */
function saveFile(file, text) {
  const tmp = `${file}.tmp`;
  const fd = fs.openSync(tmp, 'w', 0o600);
  try {
    fs.writeSync(fd, text);
    fs.fsyncSync(fd);
  } finally {
    fs.closeSync(fd);
  }
  fs.renameSync(tmp, file);
}

export async function startServer({ port, dataDir = path.join(root, 'data'), fresh = false }) {
  fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const secretFile = path.join(dataDir, 'secret');
  if (!fs.existsSync(secretFile))
    saveFile(secretFile, crypto.randomBytes(32).toString('base64url'));
  const secret = fs.readFileSync(secretFile, 'utf8').trim();
  const stateFile = path.join(dataDir, 'game.json');
  let state = fs.existsSync(stateFile)
    ? JSON.parse(fs.readFileSync(stateFile, 'utf8'))
    : freshState();

  if (fresh) state = { ...state, game: null }; // names and links stay
  const resumed = !!state.game && state.game.phase !== 'over';

  const files = readPublic(path.join(root, 'public'));
  const keys = await Promise.all(state.versions.map((v, seat) => makeKey(secret, seat, v)));
  const localOrigin = `http://localhost:${port}`;
  let publicOrigin = null; // the address friends use, while the tunnel is open
  const sockets = new Set();

  const send = (ws, message) => {
    if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(message));
  };
  const picture = (ws) => {
    const online = new Set(
      [...sockets].filter((s) => Date.now() - s.heard < SILENT_AFTER).map((s) => s.seat),
    );
    // Links stay blank until there is an address that works from outside.
    const links = keys.map((key) => publicOrigin && `${publicOrigin}/#${key}`);
    return pictureFor(state, ws.seat, online, links);
  };
  const broadcast = () => {
    for (const ws of sockets) send(ws, picture(ws));
  };
  const drop = (ws, code) => {
    sockets.delete(ws);
    ws.close(code);
    setTimeout(() => ws.terminate(), 3000).unref();
  };

  async function seatOf(key) {
    const pass = await verifyKey(secret, key);
    return pass && state.versions[pass.seat] === pass.version ? pass : null;
  }
  const cookieOf = (req) =>
    new RegExp(`(?:^|;\\s*)${KEY_COOKIE}=([^;]+)`).exec(req.headers.cookie ?? '')?.[1] ?? null;
  const sameSite = (req) => {
    try {
      return new URL(req.headers.origin).host === req.headers.host;
    } catch {
      return false;
    }
  };

  async function respond(req, res) {
    const reply = (status, headers = {}, body = '') => {
      res.writeHead(status, { ...SAFE, 'cache-control': 'no-store', ...headers });
      res.end(req.method === 'HEAD' ? undefined : body);
    };
    const { pathname } = new URL(req.url, 'http://x');
    if (pathname === '/api/join' && req.method === 'POST') {
      if (req.headers.origin && !sameSite(req)) return reply(403);
      let raw = '';
      for await (const chunk of req) {
        raw += chunk;
        if (raw.length > 300) return reply(400, { connection: 'close' });
      }
      let key;
      try {
        key = JSON.parse(raw).key;
      } catch {
        return reply(400);
      }
      if (!(await seatOf(key))) return reply(403);
      const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
      return reply(204, {
        'set-cookie': `${KEY_COOKIE}=${key}; Path=/; HttpOnly; SameSite=Strict; Max-Age=34560000${secure}`,
      });
    }
    if (pathname === '/api/me' && req.method === 'GET') {
      const pass = await seatOf(cookieOf(req));
      return pass
        ? reply(200, { 'content-type': 'application/json' }, JSON.stringify({ seat: pass.seat }))
        : reply(401);
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') return reply(405);
    const file = files.get(pathname === '/' ? '/index.html' : pathname);
    if (!file) return reply(404);
    const headers = { 'content-type': file.type, etag: file.etag, 'cache-control': 'no-cache' };
    if (req.headers['if-none-match'] === file.etag) return reply(304, headers);
    return reply(200, headers, file.body);
  }

  const server = http.createServer((req, res) => {
    respond(req, res).catch(() => {
      if (!res.headersSent) res.writeHead(400);
      res.end();
    });
  });
  server.requestTimeout = 15_000;

  const wss = new WebSocketServer({
    noServer: true,
    maxPayload: MAX_MESSAGE,
    perMessageDeflate: false,
  });
  server.on('upgrade', async (req, socket, head) => {
    socket.on('error', () => {});
    const turnAway = (status) =>
      socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
    try {
      if (req.url !== '/api/ws') return turnAway('404 Not Found');
      if (!sameSite(req)) return turnAway('403 Forbidden');
      // The seat comes from the signed key, never from anything the browser claims.
      const pass = await seatOf(cookieOf(req));
      if (!pass) return turnAway('401 Unauthorized');
      return wss.handleUpgrade(req, socket, head, (ws) => welcome(ws, pass.seat));
    } catch {
      return socket.destroy();
    }
  });

  function welcome(ws, seat) {
    const mine = [...sockets].filter((s) => s.seat === seat); // oldest first
    for (const old of mine.slice(0, Math.max(0, mine.length + 1 - MAX_SOCKETS_PER_SEAT))) {
      send(old, { t: 'tabs' });
      drop(old, 4002);
    }
    Object.assign(ws, { seat, heard: Date.now() });
    sockets.add(ws);
    ws.on('error', () => {});
    ws.on('close', () => {
      if (sockets.delete(ws)) broadcast();
    });
    ws.on('message', (raw, isBinary) =>
      onMessage(ws, isBinary ? '' : raw.toString()).catch((err) => {
        console.error(err);
        send(ws, { t: 'refused', message: 'The game could not be saved, so nothing was changed.' });
        send(ws, picture(ws));
      }),
    );
    broadcast();
  }

  async function onMessage(ws, data) {
    if (!sockets.has(ws)) return;
    ws.heard = Date.now();
    if (data === 'ping') {
      ws.send('pong');
      return;
    }
    const { state: next, relinked, refused } = handle(state, ws.seat, data);
    if (refused) {
      send(ws, { t: 'refused', message: refused });
      send(ws, picture(ws));
      return;
    }
    saveFile(stateFile, JSON.stringify(next)); // saved before anyone is told
    state = next;
    if (relinked !== undefined) {
      for (const old of [...sockets]) if (old.seat === relinked) drop(old, 4001);
      const key = await makeKey(secret, relinked, next.versions[relinked]);
      if (state.versions[relinked] === next.versions[relinked]) keys[relinked] = key;
    }
    broadcast();
  }

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  if (fresh) saveFile(stateFile, JSON.stringify(state));
  // Let go of connections that have been silent for a long time.
  const sweep = setInterval(() => {
    const before = sockets.size;
    for (const ws of [...sockets]) if (Date.now() - ws.heard > SILENT_AFTER) drop(ws, 1001);
    if (sockets.size !== before) broadcast();
  }, 30_000);

  return {
    hostLink: `${localOrigin}/#${keys[0]}`,
    dataDir,
    resumed,
    setPublicOrigin(origin) {
      publicOrigin = origin;
      broadcast();
    },
    stop() {
      clearInterval(sweep);
      for (const ws of sockets) ws.close(1001);
      server.close();
      server.closeAllConnections();
    },
  };
}
