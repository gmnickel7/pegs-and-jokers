// Hosts the game on this computer: static files, the live connection, and a saved game file.
// It only listens to this computer itself, never directly to the network.
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import type { Duplex } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, type WebSocket } from 'ws';
import type { ServerMessage } from '../shared/types.ts';
import { KEY_COOKIE, makeKey, verifyKey, type Pass } from './keys.ts';
import {
  MAX_MESSAGE,
  MAX_SOCKETS_PER_SEAT,
  SILENT_AFTER,
  freshState,
  handle,
  pictureFor,
  type State,
} from './room.ts';

const root = fileURLToPath(new URL('../..', import.meta.url));
const TYPES: Partial<Record<string, string>> = {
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

interface PublicFile {
  body: Buffer;
  etag: string;
  type: string;
}

/** One open connection, and when it last said something. */
interface Client {
  ws: WebSocket;
  seat: number;
  heard: number;
}

export interface ServerOptions {
  port: number;
  dataDir?: string;
  /** Clears the saved game first. Names and links stay. */
  fresh?: boolean;
}

export interface RunningGame {
  hostLink: string;
  dataDir: string;
  /** Whether a saved game is being carried on. */
  resumed: boolean;
  /** Sets the address friends use, or null while they can't get in. */
  setPublicOrigin(origin: string | null): void;
  stop(): void;
}

/** Reads every public file once, so a request can never name a file on this computer. */
function readPublic(dir: string, prefix = '/'): Map<string, PublicFile> {
  const files = new Map<string, PublicFile>();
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
function saveFile(file: string, text: string): void {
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

export async function startServer({
  port,
  dataDir = path.join(root, 'data'),
  fresh = false,
}: ServerOptions): Promise<RunningGame> {
  fs.mkdirSync(dataDir, { recursive: true, mode: 0o700 });
  const secretFile = path.join(dataDir, 'secret');
  if (!fs.existsSync(secretFile))
    saveFile(secretFile, crypto.randomBytes(32).toString('base64url'));
  const secret = fs.readFileSync(secretFile, 'utf8').trim();
  const stateFile = path.join(dataDir, 'game.json');
  let state: State = fs.existsSync(stateFile)
    ? (JSON.parse(fs.readFileSync(stateFile, 'utf8')) as State)
    : freshState();

  if (fresh) state = { ...state, game: null };
  const resumed = !!state.game && state.game.phase !== 'over';

  const files = new Map([
    ...readPublic(path.join(root, 'public')),
    ...readPublic(path.join(root, 'dist/client'), '/client/'),
    ...readPublic(path.join(root, 'dist/shared'), '/shared/'),
  ]);
  const keys = await Promise.all(state.versions.map((v, seat) => makeKey(secret, seat, v)));
  const localOrigin = `http://localhost:${port}`;
  let publicOrigin: string | null = null; // the address friends use, while the tunnel is open
  const clients = new Set<Client>();

  const send = ({ ws }: Client, message: ServerMessage) => {
    if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(message));
  };
  const picture = (client: Client) => {
    const online = new Set(
      [...clients].filter((c) => Date.now() - c.heard < SILENT_AFTER).map((c) => c.seat),
    );
    // Links stay blank until there is an address that works from outside.
    const links = keys.map((key) => publicOrigin && `${publicOrigin}/#${key}`);
    return pictureFor(state, client.seat, online, links);
  };
  const broadcast = () => {
    for (const client of clients) send(client, picture(client));
  };
  const drop = (client: Client, code: number) => {
    clients.delete(client);
    client.ws.close(code);
    setTimeout(() => client.ws.terminate(), 3000).unref();
  };

  async function seatOf(key: unknown): Promise<Pass | null> {
    const pass = await verifyKey(secret, key);
    if (!pass) return null;
    return state.versions[pass.seat] === pass.version ? pass : null;
  }
  const cookieOf = (req: http.IncomingMessage) =>
    (req.headers.cookie ?? '')
      .split(';')
      .map((part) => part.trim())
      .find((part) => part.startsWith(`${KEY_COOKIE}=`))
      ?.slice(KEY_COOKIE.length + 1) ?? null;
  const sameSite = (req: http.IncomingMessage) => {
    try {
      return new URL(req.headers.origin ?? '').host === req.headers.host;
    } catch {
      return false;
    }
  };

  async function respond(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    const reply = (
      status: number,
      headers: http.OutgoingHttpHeaders = {},
      body: string | Buffer = '',
    ) => {
      res.writeHead(status, { ...SAFE, 'cache-control': 'no-store', ...headers });
      res.end(req.method === 'HEAD' ? undefined : body);
    };
    const { pathname } = new URL(req.url ?? '/', 'http://x');
    if (pathname === '/api/join' && req.method === 'POST') {
      if (req.headers.origin && !sameSite(req)) return reply(403);
      let raw = '';
      for await (const chunk of req) {
        raw += String(chunk);
        if (raw.length > 300) return reply(400, { connection: 'close' });
      }
      let key: string;
      try {
        ({ key } = JSON.parse(raw) as { key: string }); // checked by its signature below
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
  server.on('upgrade', (req, socket, head) => void upgrade(req, socket, head));

  async function upgrade(req: http.IncomingMessage, socket: Duplex, head: Buffer): Promise<void> {
    socket.on('error', () => {});
    const turnAway = (status: string) => {
      socket.end(`HTTP/1.1 ${status}\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`);
    };
    try {
      if (req.url !== '/api/ws') return turnAway('404 Not Found');
      if (!sameSite(req)) return turnAway('403 Forbidden');
      // The seat comes from the signed key, never from anything the browser claims.
      const pass = await seatOf(cookieOf(req));
      if (!pass) return turnAway('401 Unauthorized');
      return wss.handleUpgrade(req, socket, head, (ws) => welcome(ws, pass.seat));
    } catch {
      socket.destroy();
    }
  }

  function welcome(ws: WebSocket, seat: number): void {
    const mine = [...clients].filter((c) => c.seat === seat); // oldest first
    for (const old of mine.slice(0, Math.max(0, mine.length + 1 - MAX_SOCKETS_PER_SEAT))) {
      send(old, { t: 'tabs' });
      drop(old, 4002);
    }
    const client: Client = { ws, seat, heard: Date.now() };
    clients.add(client);
    ws.on('error', () => {});
    ws.on('close', () => {
      if (clients.delete(client)) broadcast();
    });
    ws.on('message', (raw: Buffer, isBinary) => {
      onMessage(client, isBinary ? '' : raw.toString()).catch((err: unknown) => {
        console.error(err);
        refuse(client, 'The game could not be saved, so nothing was changed.');
      });
    });
    broadcast();
  }

  function refuse(client: Client, message: string): void {
    send(client, { t: 'refused', message });
    send(client, picture(client));
  }

  async function onMessage(client: Client, data: string): Promise<void> {
    if (!clients.has(client)) return;
    client.heard = Date.now();
    if (data === 'ping') {
      client.ws.send('pong');
      return;
    }
    const outcome = handle(state, client.seat, data);
    if (outcome.refused !== undefined) {
      refuse(client, outcome.refused);
      return;
    }
    const { state: next, relinked } = outcome;
    saveFile(stateFile, JSON.stringify(next)); // saved before anyone is told
    state = next;
    if (relinked !== undefined) {
      for (const old of [...clients]) if (old.seat === relinked) drop(old, 4001);
      const key = await makeKey(secret, relinked, next.versions[relinked]);
      if (state.versions[relinked] === next.versions[relinked]) keys[relinked] = key;
    }
    broadcast();
  }

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  if (fresh) saveFile(stateFile, JSON.stringify(state));
  // Let go of connections that have been silent for a long time.
  const sweep = setInterval(() => {
    const before = clients.size;
    for (const client of [...clients])
      if (Date.now() - client.heard > SILENT_AFTER) drop(client, 1001);
    if (clients.size !== before) broadcast();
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
      for (const { ws } of clients) ws.close(1001);
      server.close();
      server.closeAllConnections();
    },
  };
}
