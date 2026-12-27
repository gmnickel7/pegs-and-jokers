// Everything about the table that does not depend on where the game is hosted.
import * as engine from './engine.js';

export const MAX_MESSAGE = 2000;
export const MAX_SOCKETS_PER_SEAT = 5;
// Browsers ping every 25 seconds, or about once a minute in a background tab.
export const SILENT_AFTER = 150_000;

export const SEATS = 8;
export const DECKS = [
  'classic',
  'deco',
  'pixel',
  'frontier',
  'cathedral',
  'modern',
  'nautical',
  'celestial',
  'botanical',
  'haunted',
];

export const freshState = () => ({
  names: Array.from({ length: SEATS }, (_, i) => `Player ${i + 1}`),
  versions: Array(SEATS).fill(1), // which link is current for each seat
  decks: Array(SEATS).fill('classic'), // the card style each player sees
  table: { order: [0, 1, 2, 3], teams: 2, share: true }, // seats clockwise, and whether teams share their pegs
  game: null,
});

/**
 * Handles one message from a player. Returns { state, relinked } on success, or
 * { refused } with a sentence for the player, in which case nothing has changed.
 */
export function handle(state, seat, data) {
  // Work on a copy, so a refused or failed action leaves nothing half done.
  const next = structuredClone(state);
  try {
    let msg;
    try {
      msg = JSON.parse(data);
    } catch {
      refuse('That message made no sense.');
    }
    return { state: next, relinked: act(next, seat, msg) };
  } catch (err) {
    if (err instanceof engine.RuleError) return { refused: err.message };
    console.error(err);
    return { refused: 'Something went wrong. Nothing was changed.' };
  }
}

/** What one player's browser is told. `links` is only passed on to the host. */
export function pictureFor(state, seat, online, links) {
  return {
    t: 'state',
    you: { seat, host: seat === 0, deck: state.decks[seat] },
    seats: state.names.map((name, i) => ({ name, online: online.has(i) })),
    table: { ...state.table, share: state.table.share !== false },
    game: engine.viewFor(state.game, seat),
    ...(seat === 0 && { links }),
  };
}

const isSeat = (s) => Number.isInteger(s) && s >= 0 && s < SEATS;
const refuse = (message) => {
  throw new engine.RuleError(message);
};

/** Applies one request to `state`. Returns a seat number when that seat's link was replaced. */
function act(state, seat, msg) {
  if (!msg || typeof msg !== 'object') refuse('That message made no sense.');
  const hostOnly = () => {
    if (seat !== 0) refuse('Only the host can do that.');
  };

  if (msg.t === 'name') {
    if (seat !== 0 && msg.seat !== seat) refuse('You can only change your own name.');
    const name = String(msg.name ?? '')
      .replace(/[\p{C}\s]+/gu, ' ')
      .trim();
    if (!isSeat(msg.seat) || !name) refuse('Enter a name.');
    state.names[msg.seat] = [...name].slice(0, 16).join('');
    return undefined;
  }
  if (msg.t === 'relink') {
    hostOnly();
    if (!isSeat(msg.seat) || msg.seat === 0) refuse('That link cannot be replaced here.');
    state.versions[msg.seat]++;
    return msg.seat;
  }

  if (msg.t === 'deck') {
    if (!DECKS.includes(msg.deck)) refuse('That deck does not exist.');
    state.decks[seat] = msg.deck;
    return undefined;
  }

  const game = state.game;
  if (msg.turn !== (game?.turn ?? 0)) refuse('The game has moved on. Here is the latest.');
  switch (msg.t) {
    case 'table': {
      // who sits where, before a game
      hostOnly();
      if (game) refuse('Seats can only change before a game.');
      const { order, teams, share } = msg;
      const n = Array.isArray(order) ? order.length : 0;
      if (
        ![4, 6, 8].includes(n) ||
        !Array.from({ length: n }, (_, i) => i).every((i) => order.includes(i))
      )
        refuse('Pick 4, 6 or 8 players.');
      if (teams !== 2 && teams !== n / 2) refuse('Those teams do not work.');
      state.table = { order: [...order], teams, share: share !== false };
      break;
    }
    case 'start':
      hostOnly();
      if (game && game.phase !== 'over') refuse('A game is already being played.');
      state.game = engine.newGame({ id: crypto.randomUUID(), ...state.table });
      break;
    case 'lobby': // end the game and go back to choosing seats
      hostOnly();
      state.game = null;
      break;
    case 'play':
      if (!game) refuse('There is no game yet.');
      if (!Array.isArray(msg.steps)) refuse('That message made no sense.');
      engine.play(game, seat, msg.card, msg.steps);
      break;
    case 'discard':
      if (!game) refuse('There is no game yet.');
      engine.discard(game, seat, msg.card);
      break;
    case 'cover': {
      // the host has the computer take one turn for someone who is missing
      hostOnly();
      if (!game || game.phase !== 'play') refuse('There is no turn to take.');
      const absent = game.order[game.current];
      if (absent === seat) refuse('It is your own turn.');
      const { card, steps } = engine.autoMove(game);
      if (steps) engine.play(game, absent, card, steps);
      else engine.discard(game, absent, card);
      break;
    }
    default:
      refuse('That message made no sense.');
  }
  return undefined;
}
