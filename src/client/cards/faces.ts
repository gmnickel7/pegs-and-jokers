import { round, bat, dot, line, path, range, star, wrap } from './svg.ts';
import type { Card, DeckId } from '../../shared/types.ts';
import { isJoker, rankOf } from '../../shared/rules.ts';
import { court, joker, type Court } from './courts.ts';
import { pip } from './pip.ts';
import type { Suit } from './suits.ts';
import { THEMES } from './themes.ts';

const SUIT_NAMES: Record<Suit, string> = { S: 'spades', H: 'hearts', C: 'clubs', D: 'diamonds' };
const RANK_NAMES: Partial<Record<string, string>> = {
  A: 'Ace',
  T: '10',
  J: 'Jack',
  Q: 'Queen',
  K: 'King',
};
const suitOf = (card: Card) => card[1] as Suit; // never called for a joker
export const cardName = (card: Card) =>
  isJoker(card)
    ? 'Joker'
    : `${RANK_NAMES[rankOf(card)] ?? rankOf(card)} of ${SUIT_NAMES[suitOf(card)]}`;
const isRed = (card: Card) => 'HDr'.includes(card[1]);

const L = 33;
const M = 50;
const N = 67;
/** Where the suit symbols go on a number card. */
const SPOTS: Partial<Record<string, [x: number, y: number][]>> = {
  2: [
    [M, 30],
    [M, 110],
  ],
  3: [
    [M, 30],
    [M, 70],
    [M, 110],
  ],
  4: [
    [L, 30],
    [N, 30],
    [L, 110],
    [N, 110],
  ],
  5: [
    [L, 30],
    [N, 30],
    [M, 70],
    [L, 110],
    [N, 110],
  ],
  6: [
    [L, 30],
    [N, 30],
    [L, 70],
    [N, 70],
    [L, 110],
    [N, 110],
  ],
  7: [
    [L, 30],
    [N, 30],
    [M, 50],
    [L, 70],
    [N, 70],
    [L, 110],
    [N, 110],
  ],
  8: [
    [L, 30],
    [N, 30],
    [M, 50],
    [L, 70],
    [N, 70],
    [M, 90],
    [L, 110],
    [N, 110],
  ],
  9: [
    [L, 28],
    [N, 28],
    [L, 56],
    [N, 56],
    [M, 70],
    [L, 84],
    [N, 84],
    [L, 112],
    [N, 112],
  ],
  T: [
    [L, 28],
    [N, 28],
    [M, 42],
    [L, 56],
    [N, 56],
    [L, 84],
    [N, 84],
    [M, 98],
    [L, 112],
    [N, 112],
  ],
};

function ornament(id: DeckId, colour: string, p: string): string {
  switch (id) {
    case 'classic':
      return (
        line(
          'M50 34C42 34 36 40 34 46M50 34C58 34 64 40 66 46M50 106C42 106 36 100 34 94M50 106C58 106 64 100 66 94',
          colour,
          1.2,
        ) +
        dot(34, 47, 1.7, colour) +
        dot(66, 47, 1.7, colour) +
        dot(34, 93, 1.7, colour) +
        dot(66, 93, 1.7, colour)
      );
    case 'deco':
      return range(18, (i) => {
        const a = (i * Math.PI) / 9;
        return line(
          `M${round(50 + 25 * Math.cos(a))} ${round(70 + 25 * Math.sin(a))}L${round(50 + (i % 2 ? 30 : 35) * Math.cos(a))} ${round(70 + (i % 2 ? 30 : 35) * Math.sin(a))}`,
          colour,
          1.3,
        );
      });
    case 'frontier':
      return (
        line('M26 52Q50 30 74 52M26 88Q50 110 74 88', colour, 1.5) +
        path(star(50, 34, 4) + star(50, 106, 4), colour)
      );
    case 'cathedral':
      return (
        range(8, (i) => {
          const a = (i * Math.PI) / 4;
          return `<circle cx="${round(50 + 24 * Math.cos(a))}" cy="${round(70 + 24 * Math.sin(a))}" r="7.6" fill="none" stroke="${colour}" stroke-width="1.6"/>`;
        }) +
        `<circle cx="50" cy="70" r="33" fill="none" stroke="${colour}" stroke-width="1.6"/>` +
        dot(50, 70, 18.5, p)
      );
    case 'nautical':
      return `<circle cx="50" cy="70" r="25" fill="none" stroke="${colour}" stroke-width="4"/><circle cx="50" cy="70" r="25" fill="none" stroke="${p}" stroke-width="1.6" stroke-dasharray="4 3"/>`;
    case 'celestial':
      return range(16, (i) => {
        const a = (i * Math.PI) / 8;
        const q = i % 2 ? 27 : 32;
        return path(
          star(round(50 + q * Math.cos(a)), round(70 + q * Math.sin(a)), i % 2 ? 1.6 : 3, 4, 0.35),
          colour,
        );
      });
    case 'botanical':
      return (
        range(14, (i) => {
          const a = (i * Math.PI) / 7 + 0.2;
          const x = round(50 + 28 * Math.cos(a));
          const y = round(70 + 28 * Math.sin(a));
          return `<ellipse cx="${x}" cy="${y}" rx="2.4" ry="6" fill="${colour}" transform="rotate(${round((a * 180) / Math.PI + 35)} ${x} ${y})"/>`;
        }) + `<circle cx="50" cy="70" r="26" fill="none" stroke="${colour}" stroke-width="1"/>`
      );
    case 'haunted':
      return bat(50, 32, 1.1, colour) + bat(32, 104, 0.7, colour) + bat(68, 108, 0.8, colour);
    default:
      return '';
  }
}

/** How large the letter in the corner is. Each deck's lettering has its own proportions. */
const SIZES: Record<DeckId, number> = {
  classic: 22,
  deco: 21,
  pixel: 19,
  frontier: 17,
  cathedral: 18,
  modern: 27,
  nautical: 23,
  celestial: 25,
  botanical: 23,
  haunted: 24,
};

function index(id: DeckId, rank: string, suit: Suit, colour: string): string {
  const t = THEMES[id];
  const ten = rank === 'T';
  const size = SIZES[id];
  const cx = id === 'modern' ? 15 : 12;
  const width = id === 'modern' ? 22 : 18;
  const text = `<text x="${cx}" y="${id === 'modern' ? 28 : 23}" font-family="'${t.font}'" font-size="${size}" text-anchor="middle" fill="${colour}" ${ten || rank === 'Q' || rank === 'K' || rank === 'A' ? `textLength="${ten ? width : Math.min(width - 1, 17)}" lengthAdjust="spacingAndGlyphs"` : ''}>${ten ? '10' : rank}</text>`;
  return text + pip(id, suit, cx, id === 'modern' ? 40 : 33, id === 'modern' ? 15 : 12.5, colour);
}

const made = new Map<string, string>();
/** The face of one card, as SVG text. */
export function faceSvg(id: DeckId, card: Card): string {
  const key = `${id}${card.slice(0, 2)}`;
  let face = made.get(key);
  if (face === undefined) {
    face = drawFace(id, card);
    made.set(key, face);
  }
  return face;
}

function drawFace(id: DeckId, card: Card): string {
  const t = THEMES[id];
  const colour = isRed(card) ? t.red : t.ink;
  const rank = rankOf(card);
  let body: string;
  let corners: string;
  if (isJoker(card)) {
    body = joker(id, colour);
    corners = [...'JOKER']
      .map(
        (ch, i) =>
          `<text x="9.5" y="${17 + i * 11.5}" font-family="'${t.font}'" font-size="12" text-anchor="middle" fill="${colour}">${ch}</text>`,
      )
      .join('');
  } else {
    const suit = suitOf(card);
    const spots = SPOTS[rank];
    corners = index(id, rank, suit, colour);
    if (spots && id !== 'modern') {
      const size = ('T9'.includes(rank) ? 17 : 19) - (id === 'frontier' ? 3.5 : 0);
      body = spots.map(([x, y]) => pip(id, suit, x, y, size, colour, y > 70)).join('');
    } else if (spots) {
      body = pip(id, suit, 56, 84, 62, colour);
    } else if (rank === 'A') {
      body =
        id === 'modern'
          ? pip(id, suit, 56, 84, 62, colour)
          : ornament(id, colour, t.paper) + pip(id, suit, 50, 70, 38, colour);
    } else body = court(id, rank as Court, suit, colour);
  }
  const twice =
    id === 'modern' ? corners : `${corners}<g transform="rotate(180 50 70)">${corners}</g>`;
  return wrap(body + twice, t.paper, 'card-art', cardName(card));
}
