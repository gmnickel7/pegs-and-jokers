import { round, bat, dot, line, path, range, star, wrap } from './svg.js';
import { court, joker } from './courts.js';
import { pip } from './pip.js';
import { THEMES } from './themes.js';

const SUIT_NAMES = { S: 'spades', H: 'hearts', C: 'clubs', D: 'diamonds' };
const RANK_NAMES = { A: 'Ace', T: '10', J: 'Jack', Q: 'Queen', K: 'King' };
export const cardName = (card) =>
  card[0] === 'X' ? 'Joker' : `${RANK_NAMES[card[0]] ?? card[0]} of ${SUIT_NAMES[card[1]]}`;
export const isRed = (card) => 'HDr'.includes(card[1]);

const L = 33;
const M = 50;
const N = 67;
const SPOTS = {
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

function ornament(id, colour, p) {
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

function index(id, rank, suit, colour) {
  const t = THEMES[id];
  const ten = rank === 'T';
  const size =
    {
      pixel: 19,
      frontier: 17,
      modern: 27,
      cathedral: 18,
      celestial: 25,
      haunted: 24,
      deco: 21,
      botanical: 23,
      nautical: 23,
    }[id] ?? 22;
  const cx = id === 'modern' ? 15 : 12;
  const width = id === 'modern' ? 22 : 18;
  const text = `<text x="${cx}" y="${id === 'modern' ? 28 : 23}" font-family="'${t.font}'" font-size="${size}" text-anchor="middle" fill="${colour}" ${ten || rank === 'Q' || rank === 'K' || rank === 'A' ? `textLength="${ten ? width : Math.min(width - 1, 17)}" lengthAdjust="spacingAndGlyphs"` : ''}>${ten ? '10' : rank}</text>`;
  return text + pip(id, suit, cx, id === 'modern' ? 40 : 33, id === 'modern' ? 15 : 12.5, colour);
}

const made = new Map();
/** The face of one card, as SVG text. */
export function faceSvg(id, card) {
  const key = `${id}${card.slice(0, 2)}`;
  if (!made.has(key)) made.set(key, drawFace(id, card));
  return made.get(key);
}

function drawFace(id, card) {
  const t = THEMES[id];
  const [rank, suit] = card;
  const colour = isRed(card) ? t.red : t.ink;
  let body;
  let corners;
  if (rank === 'X') {
    body = joker(id, colour);
    corners = [...'JOKER']
      .map(
        (ch, i) =>
          `<text x="9.5" y="${17 + i * 11.5}" font-family="'${t.font}'" font-size="12" text-anchor="middle" fill="${colour}">${ch}</text>`,
      )
      .join('');
  } else {
    corners = index(id, rank, suit, colour);
    if (SPOTS[rank] && id !== 'modern') {
      const size = ('T9'.includes(rank) ? 17 : 19) - (id === 'frontier' ? 3.5 : 0);
      body = SPOTS[rank].map(([x, y]) => pip(id, suit, x, y, size, colour, y > 70)).join('');
    } else if (SPOTS[rank]) {
      body = pip(id, suit, 56, 84, 62, colour);
    } else if (rank === 'A') {
      body =
        id === 'modern'
          ? pip(id, suit, 56, 84, 62, colour)
          : ornament(id, colour, t.paper) + pip(id, suit, 50, 70, 38, colour);
    } else body = court(id, rank, suit, colour);
  }
  const twice =
    id === 'modern' ? corners : `${corners}<g transform="rotate(180 50 70)">${corners}</g>`;
  return wrap(body + twice, t.paper, 'card-art', cardName(card));
}
