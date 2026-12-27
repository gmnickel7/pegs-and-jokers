import { round, bitmap, dot, line, path, range, rect, star } from './svg.ts';
import { pip } from './pip.ts';
import type { DeckId } from '../../shared/types.ts';
import type { Suit } from './suits.ts';
import { THEMES } from './themes.ts';

/** The cards that show an emblem. */
export type Court = 'K' | 'Q' | 'J';

// ---- Court emblems: what each king, queen and jack wears or carries. No people, no faces. ----
const HATS = {
  crownK: (c: string, p: string) =>
    path('M39 32L36.5 18L43.8 25L50 14.5L56.2 25L63.5 18L61 32Z', c) +
    dot(36.5, 17, 1.7, c) +
    dot(50, 13.4, 1.9, c) +
    dot(63.5, 17, 1.7, c) +
    line('M40.5 29L59.5 29', p, 1.3),
  crownQ: (c: string, p: string) =>
    path(
      'M40 32C38 26 37 23 38.5 21C41 21 42 24 43.5 26C44 21 47 19 50 16C53 19 56 21 56.5 26C58 24 59 21 61.5 21C63 23 62 26 60 32Z',
      c,
    ) +
    dot(50, 25, 1.8, p) +
    line('M42 30L58 30', p, 1),
  capJ: (c: string, p: string) =>
    path('M37 32C35 23 43 18 52 19C60 20 64 25 63 32Z', c) +
    line('M38 29.5L62.5 29.5', p, 1.2) +
    line('M59 25C64 22 68 18 68 13C62 14 58 18 57 23', c, 1.8),
  cowboy: (c: string, p: string) =>
    path(
      'M41 28C40 19 43 15 46 16C48 17 52 17 54 16C57 15 60 19 59 28C64 28 69 26 71 23C70 31 61 33 50 33C39 33 30 31 29 23C31 26 36 28 41 28Z',
      c,
    ) + line('M41.5 26.5Q50 29.5 58.5 26.5', p, 1.4),
  cowgirl: (c: string, p: string) =>
    path(
      'M42 28C41 21 45 18 50 18C55 18 59 21 58 28C62 28 65 28 67 26C66 31 59 33 50 33C41 33 34 31 33 26C35 28 38 28 42 28Z',
      c,
    ) +
    line('M42.5 26.5Q50 29 57.5 26.5', p, 1.4) +
    path('M57 25C62 22 63 17 61 13C56 16 55 20 57 25Z', c),
  deputy: (c: string, p: string) =>
    path('M41 29C41 21 45 18 50 18C55 18 59 21 59 29L66 29L66 32L34 32L34 29Z', c) +
    path(star(50, 24.5, 3.4), p),
  captain: (c: string, p: string) =>
    path('M36 26C36 19 43 17 50 17C57 17 64 19 64 26L60 29L40 29Z', c) +
    path('M39 28.5L61 28.5L62 33Q50 36 38 33Z', c) +
    line('M39 29.4L61 29.4', p, 1.3) +
    line('M50 19.5L50 26M47.4 23.6Q50 27.6 52.6 23.6M48.4 21L51.6 21', p, 1.1),
  shell: (c: string, p: string) =>
    path('M40 32C36 24 42 15 50 15C58 15 64 24 60 32Z', c) +
    line('M50 31L50 17.5M47 31L43.5 19.5M53 31L56.5 19.5M44.5 31L39.8 24M55.5 31L60.2 24', p, 1),
  wheel: (c: string, p: string) =>
    range(8, (i) => {
      const a = (i * Math.PI) / 4;
      return line(
        `M50 22.5L${round(50 + 14.6 * Math.cos(a))} ${round(22.5 + 14.6 * Math.sin(a))}`,
        c,
        2.4,
      );
    }) +
    `<circle cx="50" cy="22.5" r="9.4" fill="none" stroke="${c}" stroke-width="3.4"/>` +
    dot(50, 22.5, 3.6, c) +
    dot(50, 22.5, 1.3, p),
  sun: (c: string, p: string) =>
    path(star(50, 22.5, 16, 16, 0.68), c) + dot(50, 22.5, 9.6, p) + dot(50, 22.5, 7.6, c),
  moon: (c: string) =>
    path('M52 8.5A14 14 0 1 0 60.5 30.5A11.6 11.6 0 1 1 52 8.5Z', c) + path(star(58.5, 19, 5.4), c),
  wizard: (c: string, p: string) =>
    path('M38 32L51 12L62 32Q50 35 38 32Z', c) + path(star(50, 26, 3), p) + dot(47, 20.5, 0.9, p),
  mitre: (c: string, p: string) =>
    path('M40 32L38 23Q44 21 50 12Q56 21 62 23L60 32Z', c) +
    line('M50 17L50 31M45.5 23.5L54.5 23.5', p, 1.4),
  wreath: (c: string) =>
    range(12, (i) => {
      const a = (Math.PI * i) / 6;
      const x = round(50 + 9.6 * Math.cos(a));
      const y = round(22.5 + 9.6 * Math.sin(a));
      return `<ellipse cx="${x}" cy="${y}" rx="2.1" ry="4.8" fill="${c}" transform="rotate(${round((a * 180) / Math.PI + 28)} ${x} ${y})"/>`;
    }) + path(star(50, 22.5, 4.6), c),
  flower: (c: string, p: string) =>
    range(8, (i) =>
      dot(
        50 + 7.4 * Math.cos((i * Math.PI) / 4),
        22.5 + 7.4 * Math.sin((i * Math.PI) / 4),
        4,
        c,
        `stroke="${p}" stroke-width=".8"`,
      ),
    ) +
    dot(50, 22.5, 4.6, p) +
    dot(50, 22.5, 3, c) +
    path(
      'M39 28C35 26 32 28 31.5 32C35.5 34 39 32.5 39 28ZM61 28C65 26 68 28 68.5 32C64.5 34 61 32.5 61 28Z',
      c,
    ),
  leaf: (c: string, p: string) =>
    path('M37 32C38 24 44 20 50 20C56 20 62 24 63 32Z', c) +
    path('M52 22C54 14 60 11 66 12C65 19 60 23 52 22Z', c) +
    line('M54 20.5L62 14.5', p, 0.9),
  chalice: (c: string, p: string) =>
    path('M39 12L61 12C61 21 57 25 52 26L52 30L58 33.5L42 33.5L48 30L48 26C43 25 39 21 39 12Z', c) +
    line('M41.5 16L58.5 16', p, 1.2) +
    dot(50, 20.5, 1.7, p),
  key: (c: string, p: string) =>
    `<g transform="translate(50 22.5) scale(.86) translate(-51.5 -22.5)">${range(3, (i) => dot([33, 38.5, 33][i], [18.4, 22.5, 26.6][i], 5, c)) + range(3, (i) => dot([33, 38.5, 33][i], [18.4, 22.5, 26.6][i], 1.9, p)) + rect(42, 20.8, 31, 3.4, c) + path('M62 23L62 31L65.4 31L65.4 28L68 28L68 31L71.4 31L71.4 23Z', c)}</g>`,
  pumpkin: (c: string, p: string) =>
    path('M48 15C48 12 50 10 53 10L54 12.4C52 12.6 51.6 13.6 51.6 15Z', c) +
    [
      '<ellipse cx="41" cy="24" rx="9" ry="9.4"',
      '<ellipse cx="59" cy="24" rx="9" ry="9.4"',
      '<ellipse cx="50" cy="24" rx="8" ry="10"',
    ]
      .map((e) => `${e} fill="${c}" stroke="${p}" stroke-width="1.1"/>`)
      .join(''),
  potion: (c: string, p: string) =>
    rect(46, 9.5, 8, 3.4, c, 'rx="1"') +
    path(
      'M47 13.6L53 13.6L53 19L61 30C62.4 32.4 61 34.5 58.4 34.5L41.6 34.5C39 34.5 37.6 32.4 39 30L47 19Z',
      c,
    ) +
    line('M42.6 28Q46 25.6 50 28T57.4 28', p, 1.3) +
    dot(47.6, 31.4, 1.1, p) +
    dot(53, 31, 0.8, p) +
    dot(50.4, 22.6, 0.9, p),
  witch: (c: string, p: string) =>
    path('M31 32Q41 28.5 42 28L47 13L54 17L52 18L58 28Q59 28.5 69 32Q50 36 31 32Z', c) +
    line('M42.8 27.4Q50 30 57.4 27.4', p, 1.6),
  jester: (c: string, p: string) =>
    path(
      'M39 33C36 25 32 21 27 23C28 14 39 14 45 21C46 17 48 14 50 11C52 14 54 17 55 21C61 14 72 14 73 23C68 21 64 25 61 33Z',
      c,
    ) +
    dot(27, 25, 2.4, c) +
    dot(73, 25, 2.4, c) +
    dot(50, 10.5, 2.4, c) +
    line('M40 30.5L60 30.5', p, 1.5) +
    line('M50 17L50 27', p, 1.1),
};
type Hat = keyof typeof HATS;

const COURT: Partial<Record<DeckId, Record<Court, Hat>>> = {
  classic: { K: 'crownK', Q: 'crownQ', J: 'capJ' },
  deco: { K: 'crownK', Q: 'crownQ', J: 'capJ' },
  frontier: { K: 'cowboy', Q: 'cowgirl', J: 'deputy' },
  cathedral: { K: 'mitre', Q: 'chalice', J: 'key' },
  nautical: { K: 'captain', Q: 'shell', J: 'wheel' },
  celestial: { K: 'sun', Q: 'moon', J: 'wizard' },
  botanical: { K: 'wreath', Q: 'flower', J: 'leaf' },
  haunted: { K: 'pumpkin', Q: 'potion', J: 'witch' },
};
const PIXEL_COURT: Record<Court | 'X', string[]> = {
  K: [
    '#....#....#',
    '##..###..##',
    '###.###.###',
    '###########',
    '###########',
    '#oo#ooo#oo#',
    '###########',
  ],
  Q: [
    '.....#.....',
    '..#.###.#..',
    '#.##.#.##.#',
    '##.#####.##',
    '.####o####.',
    '..###o###..',
    '..#######..',
  ],
  J: [
    '........oo.',
    '...####.oo.',
    '..######o..',
    '.########..',
    '.########..',
    'ooooooooooo',
    '.#########.',
  ],
  X: [
    '.##.....##.',
    '####.#.####',
    '#.#######.#',
    '#..#####..#',
    'o..#####..o',
    '...ooooo...',
    '...#####...',
  ],
};
/** An emblem about 42 wide, centred on 50,22.5. 'X' is the joker's. */
function emblem(id: DeckId, rank: Court | 'X', c: string, p: string, second: string): string {
  if (id === 'pixel') return bitmap(PIXEL_COURT[rank], 3.6, 30.2, 10, { '#': c, o: second });
  const hat = rank === 'X' ? 'jester' : COURT[id]?.[rank];
  return hat ? HATS[hat](c, p) : '';
}

export function court(id: DeckId, rank: Court, suit: Suit, colour: string): string {
  const t = THEMES[id];
  if (id === 'modern') {
    return {
      K: path('M24 88L24 50L37 64L50 44L63 64L76 50L76 88Z', colour) + rect(24, 92, 52, 7, colour),
      Q:
        path('M24 88L24 64Q34 66 37 76Q40 54 50 44Q60 54 63 76Q66 66 76 64L76 88Z', colour) +
        rect(24, 92, 52, 7, colour),
      J:
        path('M32 88L32 74A18 18 0 0 1 60 59Q64 46 76 42Q76 60 66 69Q68 71 68 74L68 88Z', colour) +
        rect(24, 92, 52, 7, colour),
    }[rank];
  }
  const second = colour === t.ink ? t.red : t.ink;
  const rays =
    id === 'deco'
      ? range(9, (i) => {
          const a = Math.PI * (1.04 + i * 0.115);
          return line(
            `M${round(50 + 19 * Math.cos(a))} ${round(52 + 19 * Math.sin(a))}L${round(50 + 27 * Math.cos(a))} ${round(52 + 36 * Math.sin(a))}`,
            colour,
            0.8,
          );
        })
      : '';
  const half = `${rays}<g transform="translate(50 38) scale(1.22) translate(-50 -22.5)">${emblem(id, rank, colour, t.paper, second)}</g>${line('M27 70L36 70', colour, 1.2)}${dot(38.6, 70, 1.2, colour)}`;
  const corner = id === 'botanical' || id === 'celestial' ? 5 : 0;
  const frame =
    id === 'pixel'
      ? ''
      : rect(
          22,
          12,
          56,
          116,
          'none',
          `stroke="${colour}" stroke-width="${id === 'cathedral' ? 2 : 1}" rx="${corner}"`,
        );
  return `${half}<g transform="rotate(180 50 70)">${half}</g>${pip(id, suit, 50, 70, 18, colour)}${frame}`;
}

export function joker(id: DeckId, colour: string): string {
  const t = THEMES[id];
  if (id === 'modern') {
    return (
      path(
        'M26 84C20 60 28 48 40 60C42 48 46 42 50 34C54 42 58 48 60 60C72 48 80 60 74 84Z',
        colour,
      ) +
      dot(26, 52, 5, colour) +
      dot(74, 52, 5, colour) +
      dot(50, 31, 5, colour) +
      rect(26, 88, 48, 7, colour)
    );
  }
  const second = colour === t.ink ? t.red : t.ink;
  const row = [28, 39, 50, 61, 72]
    .map((x, i) => path(`M${x} 88L${x + 4.5} 95L${x} 102L${x - 4.5} 95Z`, i % 2 ? second : colour))
    .join('');
  return `<g transform="translate(50 60) scale(1.3) translate(-50 -22.5)">${emblem(id, 'X', colour, t.paper, second)}</g>${row}`;
}
