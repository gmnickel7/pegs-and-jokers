// The live connection: one WebSocket, a heartbeat, and patient reconnecting.
import type { ClientMessage, Picture, ServerMessage } from '../shared/types.ts';

const PING_EVERY = 25000;
const PONG_WITHIN = 8000;
const RETRY_BASE = 600;
const RETRY_MAX = 20000;

/** Asks the server whether this browser still has a seat: 'ok', 'no' or 'net'. */
export async function checkAccess(): Promise<'ok' | 'no' | 'net'> {
  try {
    const res = await fetch('/api/me', { credentials: 'same-origin', cache: 'no-store' });
    if (res.status === 401 || res.status === 403) return 'no';
    return res.ok ? 'ok' : 'net';
  } catch {
    return 'net';
  }
}

function backoff(attempt: number): number {
  const base = Math.min(RETRY_MAX, RETRY_BASE * 2 ** attempt);
  return base * (0.6 + Math.random() * 0.8);
}

interface Handlers {
  onState(state: Picture): void;
  onRefused(message: string): void;
  /** Whether the connection is working. */
  onStatus(online: boolean): void;
  /** This browser has no seat any more. */
  onGate(reason: 'replaced' | 'revoked'): void;
  /** The game is open in too many tabs. */
  onTabs(): void;
}

export interface Net {
  start(): void;
  /** Returns whether the message was sent. */
  send(message: ClientMessage): boolean;
}

export function createNet(handlers: Handlers): Net {
  let ws: WebSocket | null = null;
  let gen = 0; // bumps whenever a socket is abandoned, so its late events are ignored
  let live = false; // true once a state has arrived on the current socket
  let stopped = true;
  let attempt = 0;
  let retryTimer = 0;
  let pingTimer = 0;
  let pongTimer = 0;

  const url = () => `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/ws`;

  function start() {
    stopped = false;
    attempt = 0;
    connect();
  }

  function clearTimers() {
    clearInterval(pingTimer);
    clearTimeout(pongTimer);
    pingTimer = pongTimer = 0;
  }

  // Lets go of the current socket without waiting for it to close politely.
  function abandon() {
    clearTimers();
    const old = ws;
    ws = null;
    gen++;
    if (live) {
      live = false;
      handlers.onStatus(false);
    }
    if (old) {
      try {
        old.close();
      } catch {
        /* already gone */
      }
    }
  }

  function connect() {
    if (stopped || ws) return;
    clearTimeout(retryTimer);
    const mine = ++gen;
    let sock: WebSocket;
    try {
      sock = new WebSocket(url());
    } catch {
      schedule();
      return;
    }
    ws = sock;
    let opened = false;

    sock.onopen = () => {
      if (mine !== gen) return;
      opened = true;
      pingTimer = setInterval(() => ping(PONG_WITHIN), PING_EVERY);
    };

    sock.onmessage = (event: MessageEvent<unknown>) => {
      if (mine !== gen) return;
      clearTimeout(pongTimer);
      pongTimer = 0;
      if (event.data === 'pong' || typeof event.data !== 'string') return;
      let msg: ServerMessage;
      try {
        msg = JSON.parse(event.data) as ServerMessage;
      } catch {
        return;
      }
      if (msg.t === 'state') {
        attempt = 0;
        if (!live) {
          live = true;
          handlers.onStatus(true);
        }
        handlers.onState(msg);
      } else if (msg.t === 'tabs') {
        stopped = true;
        abandon();
        handlers.onTabs();
      } else {
        handlers.onRefused(msg.message);
      }
    };

    sock.onclose = (event) => {
      if (mine !== gen) return;
      abandon();
      if (event.code === 4001) {
        stopped = true;
        handlers.onGate('replaced');
      } else if (event.code === 4002) {
        stopped = true;
        handlers.onTabs();
      } else if (opened) {
        schedule();
      } else {
        // Never got through. Find out whether we are still welcome.
        void afterFailure();
      }
    };
  }

  async function afterFailure() {
    const mine = gen;
    const access = await checkAccess();
    if (stopped || mine !== gen || ws) return;
    if (access === 'no') {
      stopped = true;
      handlers.onGate('revoked');
    } else {
      schedule();
    }
  }

  function schedule() {
    if (stopped) return;
    clearTimeout(retryTimer);
    retryTimer = setTimeout(connect, backoff(attempt++));
  }

  function ping(wait: number) {
    if (ws?.readyState !== WebSocket.OPEN) return;
    try {
      ws.send('ping');
    } catch {
      dead();
      return;
    }
    clearTimeout(pongTimer);
    pongTimer = setTimeout(dead, wait);
  }

  // The socket stopped answering: drop it and start over.
  function dead() {
    if (!ws) return;
    abandon();
    schedule();
  }

  /** Something suggests the network is back (or the tab is): do not wait for the timer. */
  function wake() {
    if (stopped) return;
    if (!ws) {
      attempt = 0;
      connect();
    } else if (ws.readyState === WebSocket.OPEN) {
      ping(4000);
    }
  }

  function lost() {
    if (stopped || !ws) return;
    dead();
  }

  function send(message: ClientMessage): boolean {
    if (!live || ws?.readyState !== WebSocket.OPEN) return false;
    try {
      ws.send(JSON.stringify(message));
      return true;
    } catch {
      dead();
      return false;
    }
  }

  window.addEventListener('online', wake);
  window.addEventListener('offline', lost);
  window.addEventListener('pageshow', wake);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') wake();
  });

  return { start, send };
}
