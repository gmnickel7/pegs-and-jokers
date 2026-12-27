import { path, round } from './svg.js';
import { CUTS, THEMES } from './themes.js';

/** One suit symbol in a deck's own style. */
export function pip(id, suit, x, y, size, colour, turned = false) {
  const t = THEMES[id];
  const s = round(size / 20);
  const cut =
    size >= 11 && CUTS[id] && !(id === 'celestial' && suit === 'C') ? CUTS[id](t.paper) : '';
  const edge =
    id === 'frontier' && size >= 11
      ? path(t.shapes[suit], 'none', `stroke="${colour}" stroke-width="1" transform="scale(1.22)"`)
      : '';
  return `<g transform="translate(${x} ${y}) scale(${s})${turned ? ' rotate(180)' : ''}">${path(t.shapes[suit], colour)}${cut}${edge}</g>`;
}
