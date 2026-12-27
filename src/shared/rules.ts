// The rules of movement, shared by the server (which decides) and the browser (which shows
// what is possible). Everything here is a pure function of the pegs on the board.
//
// Where a peg is, as one number:
//   -1          in its start area
//   0 .. L-1    on the main track, counted clockwise (18 holes for each player's side)
//   1000..1004  in its home track, 1000 nearest the in-spot
import type { Card, Move, Pegs, Step } from './types.ts';

export const SIDE = 18;
export const IN_SPOT = 3;
export const COME_OUT = 8;
export const START = -1;
export const HOME = 1000;
export const PEGS = 5;

export const isHome = (pos: number) => pos >= HOME;
export const onTrack = (pos: number) => pos >= 0 && pos < HOME;
export const inSpot = (p: number) => SIDE * p + IN_SPOT;
export const comeOut = (p: number) => SIDE * p + COME_OUT;
export const finished = (pegs: Pegs, p: number) => pegs[p].every(isHome);

/** Card ids look like "7H2": rank, suit, which deck. Jokers are "Xr0" and "Xb0". */
export const rankOf = (card: Card) => card[0];
export const isJoker = (card: Card) => card.startsWith('X');

/**
 * Whose pegs a player may move. When a team shares its pegs, that is everyone on it, the player
 * first. Otherwise only their own, or once those are home, the next partner's to the left.
 */
export function controls(pegs: Pegs, p: number, teams: number, share: boolean): number[] {
  const team: number[] = [];
  for (let k = 0; k < pegs.length; k += teams) team.push((p + k) % pegs.length);
  return share ? team : [team.find((q) => !finished(pegs, q)) ?? p];
}

/** Every place a peg can reach by going forward exactly `steps` holes. */
export function forward(pegs: Pegs, p: number, j: number, steps: number): number[] {
  const L = SIDE * pegs.length;
  const pos = pegs[p][j];
  const mine = new Set(pegs[p]);
  if (pos === START) return [];
  const clearHome = (from: number, to: number) => {
    for (let h = from; h <= to; h++) if (mine.has(HOME + h)) return false;
    return true;
  };
  if (isHome(pos)) {
    const at = pos - HOME;
    return at + steps < PEGS && clearHome(at + 1, at + steps) ? [HOME + at + steps] : [];
  }
  const out: number[] = [];
  const toSpot = (inSpot(p) - pos + L) % L;
  let clear = 0; // how many holes ahead are free of the player's own pegs
  while (clear < steps && !mine.has((pos + clear + 1) % L)) clear++;
  if (clear === steps) out.push((pos + steps) % L);
  const deep = steps - toSpot - 1;
  if (deep >= 0 && deep < PEGS && clear >= toSpot && clearHome(0, deep)) out.push(HOME + deep);
  return out;
}

/** How many holes a forward move covers. */
export function distance(p: number, from: number, to: number, holes: number): number {
  if (isHome(from)) return to - from;
  return isHome(to)
    ? ((inSpot(p) - from + holes) % holes) + 1 + to - HOME
    : (to - from + holes) % holes;
}

function backward(pegs: Pegs, p: number, j: number, steps: number): number[] {
  const L = SIDE * pegs.length;
  const pos = pegs[p][j];
  if (!onTrack(pos)) return [];
  for (let k = 1; k <= steps; k++) if (pegs[p].includes((pos - k + L) % L)) return [];
  return [(pos - steps + L) % L];
}

/**
 * Moves one peg and settles whoever it lands on: an opponent goes back to start, a partner
 * to their own in-spot. Returns { pegs, moves }, or null if the landing is not allowed.
 * `moves` lists every peg that moved, in order, as [player, peg, from, to].
 */
export function apply(
  pegs: Pegs,
  teams: number,
  p: number,
  j: number,
  to: number,
): { pegs: Pegs; moves: Move[] } | null {
  const next = pegs.map((row) => [...row]);
  const moves: Move[] = [];
  const touched = new Set<number>();
  const place = (q: number, k: number, dest: number): boolean => {
    if (touched.has(dest)) return false; // a chain that comes back on itself
    if (onTrack(dest)) touched.add(dest);
    let hit: [player: number, peg: number] | null = null;
    if (dest !== START) {
      for (let r = 0; r < next.length; r++) {
        if (isHome(dest) && r !== q) continue;
        const at = next[r].indexOf(dest);
        if (at >= 0 && !(r === q && at === k)) hit = [r, at];
      }
    }
    if (hit?.[0] === q) return false;
    moves.push([q, k, next[q][k], dest]);
    next[q][k] = dest;
    if (!hit) return true;
    return place(hit[0], hit[1], hit[0] % teams === q % teams ? inSpot(hit[0]) : START);
  };
  return place(p, j, to) ? { pegs: next, moves } : null;
}

/**
 * Every legal way to play `card` with the pegs of the players in `who`. Each option is a list
 * of [player, peg, destination] steps: one normally, two for a split 7.
 */
export function options(pegs: Pegs, teams: number, who: number[], card: Card): Step[][] {
  const found: Step[][] = [];
  const rank = rankOf(card);
  const add = (p: number, j: number, to: number) => {
    if (apply(pegs, teams, p, j, to)) found.push([[p, j, to]]);
  };
  // Pegs waiting in a start area are all alike, so only the first of them is offered.
  const each = (fn: (p: number, j: number, pos: number) => void) => {
    for (const p of who)
      for (let j = 0; j < PEGS; j++)
        if (pegs[p][j] !== START || pegs[p].indexOf(START) === j) fn(p, j, pegs[p][j]);
  };
  const ahead = (n: number) =>
    each((p, j) => {
      for (const to of forward(pegs, p, j, n)) add(p, j, to);
    });

  if (rank === 'X') {
    each((p, j, pos) => {
      if (isHome(pos)) return;
      pegs.forEach((row, q) => {
        if (q !== p) for (const to of row) if (onTrack(to)) add(p, j, to);
      });
    });
  } else if (rank === '8') {
    each((p, j) => {
      for (const to of backward(pegs, p, j, 8)) add(p, j, to);
    });
  } else if ('AJQK'.includes(rank)) {
    each((p, j, pos) => {
      if (pos === START) add(p, j, comeOut(p));
    });
    ahead(rank === 'A' ? 1 : 10);
  } else {
    ahead(rank === 'T' ? 10 : Number(rank));
  }
  if (rank === '7') {
    for (let a = 1; a <= 6; a++) {
      each((p, j) => {
        for (const to of forward(pegs, p, j, a)) {
          const first = apply(pegs, teams, p, j, to);
          if (!first) continue;
          for (const q of who) {
            for (let k = 0; k < PEGS; k++) {
              if (q === p && k === j) continue;
              for (const to2 of forward(first.pegs, q, k, 7 - a)) {
                if (apply(first.pegs, teams, q, k, to2))
                  found.push([
                    [p, j, to],
                    [q, k, to2],
                  ]);
              }
            }
          }
        }
      });
    }
  }
  return found;
}

export interface Survey {
  /** Whose pegs may be moved. */
  who: number[];
  /** Every way to play each card of the hand, in the same order. */
  plays: Step[][][];
  /** Whether a card may be thrown away instead. */
  discard: boolean;
}

/** What a player may do with a hand. */
export function survey(pegs: Pegs, teams: number, p: number, hand: Card[], share: boolean): Survey {
  const who = controls(pegs, p, teams, share);
  const plays = hand.map((card) => options(pegs, teams, who, card));
  // A joker never has to be played, so only other cards take away the right to discard.
  const discard = !hand.some((card, i) => !isJoker(card) && plays[i].length);
  return { who, plays, discard };
}
