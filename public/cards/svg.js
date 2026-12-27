// Small builders for pieces of SVG text.
export const round = (n) => Math.round(n * 100) / 100;
export const range = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join('');
export const path = (d, fill, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`;
export const line = (d, stroke, w = 1, more = '') =>
  `<path d="${d}" fill="none" stroke="${stroke}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round" ${more}/>`;
export const dot = (x, y, r, fill, more = '') =>
  `<circle cx="${round(x)}" cy="${round(y)}" r="${r}" fill="${fill}" ${more}/>`;
export const rect = (x, y, w, h, fill, more = '') =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${fill}" ${more}/>`;
export const star = (x, y, r, points = 5, inner = 0.42, turn = 0) =>
  `M${Array.from({ length: points * 2 }, (_, i) => {
    const a = (Math.PI * i) / points - Math.PI / 2 + turn;
    const q = i % 2 ? r * inner : r;
    return `${round(x + q * Math.cos(a))} ${round(y + q * Math.sin(a))}`;
  }).join('L')}Z`;
export const poly = (points) => `M${points.join('L')}Z`;

/** Draws rows of characters as square pixels, one colour per character. */
export const bitmap = (rows, cell, x, y, colours) => {
  const by = {};
  rows.forEach((row, r) =>
    [...row].forEach((ch, c) => {
      if (colours[ch])
        (by[ch] ??= []).push(
          `M${round(x + c * cell)} ${round(y + r * cell)}h${cell + 0.04}v${cell + 0.04}h${-cell - 0.04}z`,
        );
    }),
  );
  return Object.entries(by)
    .map(([ch, d]) => path(d.join(''), colours[ch], 'shape-rendering="crispEdges"'))
    .join('');
};

export const bat = (x, y, s, c) =>
  `<path transform="translate(${x} ${y}) scale(${s})" fill="${c}" d="M0 -2L1.6 -4L2.2 -1.6C5 -5 10 -5 14 -2C11 -2 10 0 9.6 2C7.6 .4 5.6 1 4.8 3C3.4 1.6 1.4 2.4 0 5C-1.4 2.4 -3.4 1.6 -4.8 3C-5.6 1 -7.6 .4 -9.6 2C-10 0 -11 -2 -14 -2C-10 -5 -5 -5 -2.2 -1.6L-1.6 -4Z"/>`;

/** Repeats a drawing in staggered rows. */
export const grid = (dx, dy, fn, x0 = 12, x1 = 88, y0 = 12, y1 = 128) => {
  let out = '';
  for (let r = 0, y = y0; y <= y1 + 0.01; y += dy, r++)
    for (let x = x0 + (r % 2 ? dx / 2 : 0); x <= x1 + 0.01; x += dx)
      out += fn(round(x), round(y), r);
  return out;
};

/** The outline every card shares, front and back. */
export const wrap = (body, paper, cls, label) =>
  `<svg class="${cls}" viewBox="0 0 100 140" role="img" aria-label="${label}"><rect width="100" height="140" rx="8" fill="${paper}"/>${body}<rect x=".5" y=".5" width="99" height="139" rx="7.5" fill="none" stroke="#000" stroke-opacity=".22"/></svg>`;
