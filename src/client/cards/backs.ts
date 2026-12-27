import { round, bat, dot, grid, line, path, range, rect, star, wrap } from './svg.ts';
import type { DeckId } from '../../shared/types.ts';
import { THEMES } from './themes.ts';

/** Leaves point away from the stem, a little differently each time. */
const leafTurn = (x: number, i: number) => {
  if (x < 50) return i % 2 ? 35 : -40;
  return i % 2 ? 40 : -35;
};

/** Each back is drawn from its deck's ink, red and paper colours, in that order. */
const BACKS: Record<DeckId, (ink: string, red: string, paper: string) => string> = {
  classic: (_k, r, p) =>
    rect(7, 7, 86, 126, r, 'rx="4"') +
    grid(
      12.6,
      6.3,
      (x, y) =>
        path(
          `M${x} ${y - 5}L${x + 5} ${y}L${x} ${y + 5}L${x - 5} ${y}Z`,
          'none',
          `stroke="${p}" stroke-width="1"`,
        ) + dot(x, y, 1.2, p),
      18.5,
      82,
      16,
      124,
    ) +
    rect(10, 10, 80, 120, 'none', `stroke="${p}" stroke-width="1.4" rx="2"`),
  deco: (k, r, p) =>
    rect(5, 5, 90, 130, k, 'rx="4"') +
    [
      [50, 135],
      [50, 5],
    ]
      .map(
        ([x, y], i) =>
          range(11, (j) => {
            const a = Math.PI * (j / 10) + (i ? 0 : Math.PI);
            return line(
              `M${x} ${y}L${round(x + 58 * Math.cos(a) * 0.72)} ${round(y + 58 * Math.sin(a))}`,
              j % 2 ? r : p,
              1.5,
            );
          }) +
          [18, 30]
            .map((q) => line(`M${x - q} ${y}A${q} ${q} 0 0 ${i ? 0 : 1} ${x + q} ${y}`, p, 1.2))
            .join(''),
      )
      .join('') +
    rect(5, 63, 90, 14, r) +
    line('M5 63L95 63M5 77L95 77', p, 1.4) +
    path('M50 56L62 70L50 84L38 70Z', k, `stroke="${p}" stroke-width="1.6"`) +
    path('M50 62L57 70L50 78L43 70Z', r),
  pixel: (k, r) =>
    rect(6, 6, 88, 128, k) +
    grid(
      16,
      8,
      (x, y, i) => rect(x - 4, y - 4, 8, 8, i % 4 < 2 ? r : '#fff', 'shape-rendering="crispEdges"'),
      14,
      86,
      14,
      126,
    ),
  frontier: (_k, r, p) =>
    rect(6, 6, 88, 128, r, 'rx="3"') +
    rect(10, 10, 80, 120, 'none', `stroke="${p}" stroke-width="1.6" stroke-dasharray="4 2.4"`) +
    path(
      'M33 52C33 40 40 34 50 34C60 34 67 40 67 52L64 92L72 92L72 100L56 100L58 54C58 47 55 44 50 44C45 44 42 47 42 54L44 100L28 100L28 92L36 92Z',
      p,
      'transform="rotate(180 50 68)"',
    ) +
    path(star(50, 72, 8), p) +
    path(star(20, 20, 4) + star(80, 20, 4) + star(20, 120, 4) + star(80, 120, 4), p),
  cathedral: (k, r, p) =>
    rect(5, 5, 90, 130, k, 'rx="4"') +
    range(12, (i) => {
      const a = (i * Math.PI) / 6;
      return `<ellipse cx="${round(50 + 24 * Math.cos(a))}" cy="${round(70 + 24 * Math.sin(a))}" rx="5" ry="12" fill="${i % 2 ? p : r}" transform="rotate(${i * 30 + 90} ${round(50 + 24 * Math.cos(a))} ${round(70 + 24 * Math.sin(a))})"/>`;
    }) +
    dot(50, 70, 8, r, `stroke="${p}" stroke-width="2"`) +
    `<circle cx="50" cy="70" r="39" fill="none" stroke="${p}" stroke-width="2"/>` +
    [
      [18, 20],
      [82, 20],
      [18, 120],
      [82, 120],
    ]
      .map(
        ([x, y]) =>
          range(4, (i) =>
            dot(
              x + 4.4 * Math.cos((i * Math.PI) / 2),
              y + 4.4 * Math.sin((i * Math.PI) / 2),
              3.6,
              r,
            ),
          ) + dot(x, y, 2, p),
      )
      .join(''),
  modern: (k, r, p) =>
    rect(0, 0, 100, 140, r, 'rx="8"') + dot(50, 70, 28, p) + path('M50 42A28 28 0 0 1 50 98Z', k),
  nautical: (k, r, p) =>
    rect(6, 6, 88, 128, k, 'rx="4"') +
    range(9, (i) =>
      line(
        `M6 ${18 + i * 13}q7.33 -7 14.67 0t14.67 0t14.67 0t14.67 0t14.67 0t14.65 0`,
        i % 2 ? r : p,
        2,
      ),
    ) +
    dot(50, 70, 22, k, `stroke="${p}" stroke-width="2.5"`) +
    line('M50 57L50 84M42 63L58 63M37 74Q40 85 50 85Q60 85 63 74', p, 3) +
    `<circle cx="50" cy="55" r="3" fill="none" stroke="${p}" stroke-width="2"/>`,
  celestial: (k, r, p) =>
    rect(5, 5, 90, 130, k, 'rx="4"') +
    range(34, (i) =>
      path(
        star(round(12 + ((i * 37) % 77)), round(12 + ((i * 53) % 117)), i % 5 ? 1.3 : 3, 4, 0.35),
        i % 3 ? p : r,
      ),
    ) +
    dot(50, 70, 24, k) +
    path('M60 48A24 24 0 1 0 60 92A19 19 0 1 1 60 48Z', p) +
    path(star(60, 70, 7, 5), r),
  botanical: (k, r, p) =>
    rect(6, 6, 88, 128, k, 'rx="6"') +
    [0, 180]
      .map(
        (q) =>
          `<g transform="rotate(${q} 50 70)">${line('M50 70C30 60 24 40 34 16M50 70C70 60 76 40 66 16', p, 1.4)}${[
            [27, 28],
            [40, 24],
            [22, 46],
            [37, 46],
            [31, 62],
            [73, 28],
            [60, 24],
            [78, 46],
            [63, 46],
            [69, 62],
          ]
            .map(
              ([x, y], i) =>
                `<ellipse cx="${x}" cy="${y}" rx="3" ry="7.4" fill="${i % 5 === 1 ? r : p}" transform="rotate(${leafTurn(x, i)} ${x} ${y})"/>`,
            )
            .join('')}</g>`,
      )
      .join('') +
    range(6, (i) =>
      dot(50 + 7 * Math.cos((i * Math.PI) / 3), 70 + 7 * Math.sin((i * Math.PI) / 3), 5, r),
    ) +
    dot(50, 70, 4, p),
  haunted: (k, r, p) =>
    rect(5, 5, 90, 130, k, 'rx="4"') +
    dot(50, 58, 27, r) +
    bat(38, 46, 0.9, k) +
    bat(62, 62, 0.7, k) +
    path(
      'M5 135L5 112L14 112L14 100L20 92L26 100L26 108L36 108L36 90L43 78L50 90L50 104L62 104L62 96L70 84L78 96L78 112L95 112L95 135Z',
      k,
    ) +
    range(4, (i) => rect([18, 41, 41, 68][i], [101, 94, 110, 98][i], 4, 6, p)) +
    line(
      'M5 112L14 112L14 100L20 92L26 100L26 108L36 108L36 90L43 78L50 90L50 104L62 104L62 96L70 84L78 96L78 112L95 112',
      p,
      1.1,
    ) +
    bat(24, 22, 0.8, p) +
    bat(76, 24, 0.7, p),
};
export function backSvg(id: DeckId): string {
  const t = THEMES[id];
  return wrap(BACKS[id](t.ink, t.red, t.paper), t.paper, 'card-art', 'Face-down card');
}
