// The words the server and the browser share: the game, the table and the messages between them.

/** Rank, suit and which deck, such as "7H2". Jokers are "Xr0" and "Xb0". */
export type Card = string;

/** Where every peg is: `pegs[player][peg]`. The numbers are explained in rules.ts. */
export type Pegs = number[][];

/** A choice by the player: which peg goes where. */
export type Step = [player: number, peg: number, to: number];

/** What happened to one peg. */
export type Move = [player: number, peg: number, from: number, to: number];

export interface Turn {
  turn: number;
  /** The position of whoever played. */
  p: number;
  card: Card;
  moves: Move[];
  /** Which of the moves were the player's own choice, not pegs being bumped. */
  chosen?: number[];
}

export interface Table {
  /** Seats, clockwise. */
  order: number[];
  /** How many teams they form. */
  teams: number;
  /** Whether everyone may move any peg of their team. */
  share: boolean;
}

export type Phase = 'play' | 'over';

/** The parts of a game that everybody may see. */
export interface PublicGame extends Table {
  id: string;
  phase: Phase;
  turn: number;
  /** The position whose turn it is. */
  current: number;
  pegs: Pegs;
  last: Turn | null;
  log: Turn[];
  result: { team: number } | null;
}

/** A game as one seat sees it. */
export interface GameView extends PublicGame {
  /** The card on top of the discards. */
  top: Card | null;
  deckLeft: number;
  handSizes: number[];
  /** This seat's position, or null for someone who is only watching. */
  me: number | null;
  hand: Card[] | null;
}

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
] as const;
export type DeckId = (typeof DECKS)[number];

/** Everything one player's browser is told. */
export interface Picture {
  t: 'state';
  you: { seat: number; host: boolean; deck: DeckId };
  seats: { name: string; online: boolean }[];
  table: Table;
  game: GameView | null;
  /** Each seat's link, for the host only. Null until there is an address that works. */
  links?: (string | null)[];
}

export type ServerMessage = Picture | { t: 'refused'; message: string } | { t: 'tabs' };

/** Requests that depend on what is on the table, so they are sent with the turn. */
export type TurnRequest =
  | ({ t: 'table' } & Table)
  | { t: 'start' }
  | { t: 'lobby' }
  | { t: 'play'; card: Card; steps: Step[] }
  | { t: 'discard'; card: Card }
  | { t: 'cover' };

/** Requests that never clash with a move. */
export type FreeRequest =
  | { t: 'name'; seat: number; name: string }
  | { t: 'relink'; seat: number }
  | { t: 'deck'; deck: DeckId };

export type ClientMessage = (TurnRequest & { turn: number }) | FreeRequest;
