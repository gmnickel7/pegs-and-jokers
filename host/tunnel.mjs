// Opens a free Cloudflare quick tunnel, the way in for friends, and keeps it open.
// Cloudflare gives it a new address every time it starts.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { bin, install } from 'cloudflared';

const READY_ANYWAY = 20_000;

/** Calls onAddress(url) when friends can get in and onAddress(null) when they cannot. */
export function openTunnel({ port, dataDir, onAddress, say }) {
  let child = null;
  let stopped = false;
  let tries = 0;

  // A config of our own keeps any other tunnel settings on this computer out of it.
  const config = path.join(dataDir, 'tunnel.yml');
  fs.writeFileSync(config, 'no-autoupdate: true\n');

  const retry = () => {
    if (!stopped) setTimeout(start, Math.min(60_000, 2000 * 2 ** tries++));
  };

  async function start() {
    if (stopped) return;
    try {
      await install(bin, {}); // downloads Cloudflare's connector the first time only
    } catch (err) {
      say(`Could not download the connector for friends (${err.message}). Trying again.`);
      retry();
      return;
    }
    if (stopped) return;

    let url = null;
    let open = false;
    let log = '';
    let timer = 0;
    const mine = spawn(bin, ['tunnel', '--config', config, '--url', `http://127.0.0.1:${port}`], {
      stdio: ['ignore', 'ignore', 'pipe'],
    });
    child = mine;
    const ready = () => {
      if (open || stopped) return;
      open = true;
      tries = 0;
      onAddress(url);
    };
    mine.stderr.on('data', (chunk) => {
      log = (log + chunk).slice(-8000);
      if (!url) {
        url = /https:\/\/(?!api\.)[a-z0-9-]+\.trycloudflare\.com/.exec(log)?.[0] ?? null;
        if (url) timer = setTimeout(ready, READY_ANYWAY);
      }
      if (url && log.includes('Registered tunnel connection')) ready();
      // After a long sleep Cloudflare may have given the address up. Only a fresh start helps.
      if (open && /Unauthorized|Tunnel not found/i.test(String(chunk))) mine.kill();
    });
    let ended = false;
    const over = (err) => {
      if (ended) return;
      ended = true;
      clearTimeout(timer);
      if (stopped) return;
      if (open) onAddress(null);
      else if (tries === 2)
        say(
          `Friends still cannot get in. The connector says:\n${err?.message ?? log.trim().split('\n').slice(-4).join('\n')}\nStill trying.`,
        );
      retry();
    };
    mine.on('error', over);
    mine.on('exit', () => over());
  }

  start();
  return {
    stop() {
      stopped = true;
      child?.kill();
    },
  };
}
