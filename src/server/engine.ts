// One game of Pegs and Jokers: plain state in, plain state out. No network, clock or storage.
import {
  HOME,
  PEGS,
  START,
  apply,
  finished,
  isHome,
  isJoker,
  rankOf,
  survey,
  SIDE,
  inSpot,
} from '../shared/rules.ts';
import type { Card, GameView, Move, Pegs, PublicGame, Step, Table } from '../shared/types.ts';

/** The whole game, including what nobody may see. */
export interface Game extends PublicGame {
  hands: Card[][];
  deck: Card[];
  discard: Card[];
}

/** Gives a random whole number in [0, n). */
export type Random = (n: number) => number;

export class RuleError extends Error {}
export function refuse(message: string): never {
  throw new RuleError(message);
}

const LOG_KEPT = 60;
const HAND = 5;

/** A fair random integer in [0, n). Pass a seeded one in tests. */
export function randomInt(n: number): number {
  const limit = Math.floor(2 ** 32 / n) * n;
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf);
  while (buf[0] >= limit);
  return buf[0] % n;
}

export function shuffle<T>(cards: T[], rand: Random): T[] {
  for (let i = cards.length - 1; i > 0; i--) {
    const k = rand(i + 1);
    [cards[i], cards[k]] = [cards[k], cards[i]];
  }
  return cards;
}

/** Three decks for four or six players, four decks for eight, two jokers in each. */
export function buildDeck(players: number): Card[] {
  const cards: Card[] = [];
  for (let d = 0; d < (players === 8 ? 4 : 3); d++) {
    for (const suit of 'SHCD') for (const rank of 'A23456789TJQK') cards.push(rank + suit + d);
    cards.push(`Xr${d}`, `Xb${d}`);
  }
  return cards;
}

type NewGame = { id: string } & Omit<Table, 'share'> & Partial<Pick<Table, 'share'>>;

/**
 * `order` lists the seats clockwise round the board. `teams` is how many teams they form.
 * `share` lets everyone move any peg of their team. Without it, partners' pegs wait until yours are home.
 */
export function newGame(
  { id, order, teams, share = true }: NewGame,
  rand: Random = randomInt,
): Game {
  const n = order.length;
  if (![4, 6, 8].includes(n) || new Set(order).size !== n)
    refuse('This game needs 4, 6 or 8 players.');
  if (teams !== 2 && teams !== n / 2) refuse('Those teams do not work.');
  const g: Game = {
    id,
    phase: 'play',
    order: [...order],
    teams,
    share,
    turn: 1,
    current: rand(n),
    pegs: order.map(() => Array<number>(PEGS).fill(START)),
    hands: order.map(() => []),
    deck: shuffle(buildDeck(n), rand),
    discard: [],
    log: [],
    last: null,
    result: null,
  };
  for (const hand of g.hands) hand.push(...g.deck.splice(-HAND));
  draw(g, rand);
  return g;
}

function draw(g: Game, rand: Random): void {
  if (!g.deck.length) {
    // the printed rules are silent here: shuffle the discards into a new stock
    const top = g.discard.pop();
    g.deck = shuffle(g.discard, rand);
    g.discard = top ? [top] : [];
  }
  g.hands[g.current].push(...g.deck.splice(-1));
}

/** Applies a step that is already known to be legal. */
function move(...args: Parameters<typeof apply>) {
  return apply(...args) ?? refuse('That move is not allowed.');
}

function myTurn(g: Game, seat: number): number {
  if (g.phase !== 'play') refuse('This game is over.');
  if (g.order[g.current] !== seat) refuse('It is not your turn.');
  return g.current;
}

/** Plays a card. `steps` is one [player, peg, destination], or two for a split 7. */
export function play(
  g: Game,
  seat: number,
  card: Card,
  steps: unknown,
  rand: Random = randomInt,
): void {
  const p = myTurn(g, seat);
  const i = g.hands[p].indexOf(card);
  if (i < 0) refuse('You do not hold that card.');
  const { plays } = survey(g.pegs, g.teams, p, g.hands[p], g.share);
  const wanted = JSON.stringify(steps);
  const option = plays[i].find((o) => JSON.stringify(o) === wanted);
  if (!option) refuse('That move is not allowed.');
  const moves: Move[] = [];
  const chosen: number[] = []; // which of the moves were the player's own choice, not pegs being bumped
  for (const [q, j, to] of option) {
    const done = move(g.pegs, g.teams, q, j, to);
    g.pegs = done.pegs;
    chosen.push(moves.length);
    moves.push(...done.moves);
  }
  finishTurn(g, p, i, moves, chosen, rand);
}

/** Throws a card away. Only allowed when no card except a joker can move a peg. */
export function discard(g: Game, seat: number, card: Card, rand: Random = randomInt): void {
  const p = myTurn(g, seat);
  const i = g.hands[p].indexOf(card);
  if (i < 0) refuse('You do not hold that card.');
  if (!survey(g.pegs, g.teams, p, g.hands[p], g.share).discard)
    refuse('You have a card that can move a peg, so you must play it.');
  finishTurn(g, p, i, [], [], rand);
}

function finishTurn(
  g: Game,
  p: number,
  i: number,
  moves: Move[],
  chosen: number[],
  rand: Random,
): void {
  const [card] = g.hands[p].splice(i, 1);
  g.discard.push(card);
  g.turn++;
  g.last = { turn: g.turn, p, card, moves, chosen };
  g.log.push(g.last);
  if (g.log.length > LOG_KEPT) g.log.shift();
  for (let t = 0; t < g.teams; t++) {
    if (g.pegs.every((_, q) => q % g.teams !== t || finished(g.pegs, q))) {
      g.phase = 'over';
      g.result = { team: t };
      return;
    }
  }
  g.current = (g.current + 1) % g.order.length;
  draw(g, rand);
}

/** How good one peg's place is for its owner: further round is better, and home is best. */
function placeValue(pos: number, owner: number, holes: number): number {
  if (pos === START) return 0;
  if (isHome(pos)) return holes + 40 + (pos - HOME) * 3;
  const toGo = (inSpot(owner) - pos + holes) % holes;
  return 30 + holes - toGo;
}

/** What playing a card gives up, so that the useful ones are kept for later. */
function cardCost(card: Card): number {
  if (isJoker(card)) return 45;
  return 'A8'.includes(rankOf(card)) ? 6 : 0;
}

/** A sensible move for someone who has gone missing: get home, get out, hit, and don't undo progress. */
export function autoMove(g: Game, rand: Random = randomInt): { card: Card; steps: Step[] | null } {
  const p = g.current;
  const hand = g.hands[p];
  const { plays, discard: free } = survey(g.pegs, g.teams, p, hand, g.share);
  const holes = SIDE * g.order.length;
  const worth = (pegs: Pegs) =>
    pegs.reduce((sum, row, q) => {
      const side = q % g.teams === p % g.teams ? 1 : -1;
      return sum + side * row.reduce((total, pos) => total + placeValue(pos, q, holes), 0);
    }, 0);
  let best: { score: number; card: Card; steps: Step[] } | null = null;
  for (const [i, list] of plays.entries()) {
    for (const steps of list) {
      let pegs = g.pegs;
      for (const [q, j, to] of steps) pegs = move(pegs, g.teams, q, j, to).pegs;
      const score = worth(pegs) - cardCost(hand[i]) + rand(3);
      if (!best || score > best.score) best = { score, card: hand[i], steps };
    }
  }
  const base = worth(g.pegs);
  if (best && !(free && best.score <= base - 45)) return { card: best.card, steps: best.steps };
  const keep = 'XAKQJ87';
  const card = [...hand].sort((a, b) => keep.indexOf(rankOf(a)) - keep.indexOf(rankOf(b)))[0];
  return { card, steps: null };
}

/** What one seat may see. Built by naming fields, never by copying g and deleting secrets. */
export function viewFor(g: Game | null, seat: number): GameView | null {
  if (!g) return null;
  const me = g.order.indexOf(seat);
  return {
    id: g.id,
    phase: g.phase,
    order: g.order,
    teams: g.teams,
    share: !!g.share,
    turn: g.turn,
    current: g.current,
    pegs: g.pegs,
    last: g.last,
    log: g.log.slice(-40),
    result: g.result,
    top: g.discard.at(-1) ?? null,
    deckLeft: g.deck.length,
    handSizes: g.hands.map((h) => h.length),
    me: me < 0 ? null : me,
    hand: me < 0 ? null : g.hands[me],
  };
}
