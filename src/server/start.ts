// npm start: runs the game on this computer and lets friends in through a tunnel.
// npm start -- --new: clears the saved game first, so you can start from the beginning.
// npm start -- --quiet: does not open your browser.
// npm start -- --local: the same with no way in from outside, for trying it out.
import { spawn } from 'node:child_process';
import { startServer, type RunningGame } from './server.ts';
import { openTunnel } from './tunnel.ts';

const port = Number(process.env.PORT ?? 8787);
const local = process.argv.includes('--local');
let game: RunningGame;
try {
  game = await startServer({
    port,
    dataDir: process.env.GAME_DATA,
    fresh: process.argv.includes('--new'),
  });
} catch (err) {
  if (!(err instanceof Error && 'code' in err && err.code === 'EADDRINUSE')) throw err;
  console.error(`Something is already using port ${port}. Is the game running in another window?`);
  process.exit(1);
}
console.log(`
The game is running on this computer. Leave this window open while you play.

Your browser should open by itself. If not, open this link. Keep it to yourself,
it is the host's seat and only works on this computer:

  ${game.hostLink}

To stop, press Control+C. The game is saved after every move.
`);
if (game.resumed) {
  console.log(
    'Carrying on with your saved game. For a new one, press Players and then "End this game".\n',
  );
}

function openBrowser(url: string): void {
  const openers: Partial<Record<NodeJS.Platform, [string, string[]]>> = {
    darwin: ['open', [url]],
    win32: ['rundll32', ['url.dll,FileProtocolHandler', url]],
  };
  const [command, args] = openers[process.platform] ?? ['xdg-open', [url]];
  spawn(command, args, { stdio: 'ignore' }).on('error', () => {});
}
if (!process.argv.includes('--quiet')) openBrowser(game.hostLink);

let tunnel: ReturnType<typeof openTunnel> | null = null;
if (local) {
  game.setPublicOrigin(`http://localhost:${port}`); // every link works, on this computer only
} else {
  console.log('Opening a way in for your friends...');
  let before = false;
  tunnel = openTunnel({
    port,
    dataDir: game.dataDir,
    say: console.log,
    onAddress(url) {
      game.setPublicOrigin(url);
      if (!url) console.log('The way in for friends closed. Opening a new one. Your game is safe.');
      else if (before)
        console.log(
          'Friends can join again, but the address changed. Send each one their new link with "Copy link".',
        );
      else
        console.log(
          'Friends can join now. Use "Copy link" in the game to get each friend\'s link.',
        );
      if (url) before = true;
    },
  });
}
// Keeps a Mac from dozing off while the game runs. Closing the lid still puts it to sleep.
if (process.platform === 'darwin') {
  spawn('caffeinate', ['-i', '-w', String(process.pid)], { stdio: 'ignore' }).on('error', () => {});
}

process.on('exit', () => tunnel?.stop());
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => {
    tunnel?.stop();
    game.stop();
    setTimeout(() => process.exit(0), 300);
  });
}
