import { path, round } from './svg.ts';
import type { DeckId } from '../../shared/types.ts';
import type { Suit } from './suits.ts';
import { CUTS, THEMES } from './themes.ts';

/** One suit symbol in a deck's own style. */
export function pip(
  id: DeckId,
  suit: Suit,
  x: number,
  y: number,
  size: number,
  colour: string,
  turned = false,
): string {
  const t = THEMES[id];
  const s = round(size / 20);
  const cut =
    size >= 11 && !(id === 'celestial' && suit === 'C') ? (CUTS[id]?.(t.paper) ?? '') : '';
  const edge =
    id === 'frontier' && size >= 11
      ? path(t.shapes[suit], 'none', `stroke="${colour}" stroke-width="1" transform="scale(1.22)"`)
      : '';
  return `<g transform="translate(${x} ${y}) scale(${s})${turned ? ' rotate(180)' : ''}">${path(t.shapes[suit], colour)}${cut}${edge}</g>`;
}
