// Everything about the table that does not depend on where the game is hosted.
import { DECKS } from '../shared/types.ts';
import type { DeckId, Picture, Table } from '../shared/types.ts';
import * as engine from './engine.ts';
import { refuse } from './engine.ts';

export const MAX_MESSAGE = 2000;
export const MAX_SOCKETS_PER_SEAT = 5;
// Browsers ping every 25 seconds, or about once a minute in a background tab.
export const SILENT_AFTER = 150_000;

export const SEATS = 8;

/** Everything that is saved. Lists have one entry for each seat. */
export interface State {
  names: string[];
  /** Which link is current. */
  versions: number[];
  /** The card style each player sees. */
  decks: DeckId[];
  /** `share` is missing from tables saved before the choice existed. */
  table: Omit<Table, 'share'> & { share?: boolean };
  game: engine.Game | null;
}

export const freshState = (): State => ({
  names: Array.from({ length: SEATS }, (_, i) => `Player ${i + 1}`),
  versions: Array<number>(SEATS).fill(1),
  decks: Array<DeckId>(SEATS).fill('classic'),
  table: { order: [0, 1, 2, 3], teams: 2, share: true },
  game: null,
});

type Outcome = { refused: string } | { refused?: undefined; state: State; relinked?: number };

/**
 * Handles one message from a player. Returns { state, relinked } on success, or
 * { refused } with a sentence for the player, in which case nothing has changed.
 */
export function handle(state: State, seat: number, data: string): Outcome {
  // Work on a copy, so a refused or failed action leaves nothing half done.
  const next = structuredClone(state);
  try {
    let msg: unknown;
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
export function pictureFor(
  state: State,
  seat: number,
  online: Set<number>,
  links: (string | null)[],
): Picture {
  return {
    t: 'state',
    you: { seat, host: seat === 0, deck: state.decks[seat] },
    seats: state.names.map((name, i) => ({ name, online: online.has(i) })),
    table: { ...state.table, share: state.table.share !== false },
    game: engine.viewFor(state.game, seat),
    ...(seat === 0 && { links }),
  };
}

// Nothing a browser sends is trusted, so every field is checked before it is used.
type Untrusted = Record<string, unknown>;

const isObject = (value: unknown): value is Untrusted =>
  typeof value === 'object' && value !== null;
const isSeat = (value: unknown): value is number =>
  Number.isInteger(value) && Number(value) >= 0 && Number(value) < SEATS;
const isDeck = (value: unknown): value is DeckId => DECKS.some((deck) => deck === value);

/** An order is good when it holds the first 4, 6 or 8 seats, each of them once. */
const isOrder = (value: unknown): value is number[] =>
  Array.isArray(value) &&
  [4, 6, 8].includes(value.length) &&
  Array.from(value, (_, seat) => seat).every((seat) => value.includes(seat));

function cardOf(msg: Untrusted): string {
  return typeof msg.card === 'string' ? msg.card : refuse('That message made no sense.');
}

/** Applies one request to `state`. Returns a seat number when that seat's link was replaced. */
function act(state: State, seat: number, msg: unknown): number | undefined {
  if (!isObject(msg)) refuse('That message made no sense.');
  const hostOnly = () => {
    if (seat !== 0) refuse('Only the host can do that.');
  };

  if (msg.t === 'name') {
    if (seat !== 0 && msg.seat !== seat) refuse('You can only change your own name.');
    const name = (typeof msg.name === 'string' ? msg.name : '').replace(/[\p{C}\s]+/gu, ' ').trim();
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
    if (!isDeck(msg.deck)) refuse('That deck does not exist.');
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
      if (!isOrder(order)) refuse('Pick 4, 6 or 8 players.');
      if (teams !== 2 && teams !== order.length / 2) refuse('Those teams do not work.');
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
      engine.play(game, seat, cardOf(msg), msg.steps);
      break;
    case 'discard':
      if (!game) refuse('There is no game yet.');
      engine.discard(game, seat, cardOf(msg));
      break;
    case 'cover': {
      // the host has the computer take one turn for someone who is missing
      hostOnly();
      if (game?.phase !== 'play') refuse('There is no turn to take.');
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
