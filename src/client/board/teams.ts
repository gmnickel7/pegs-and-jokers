// Colours by team, so partners sit in the same family. Every team also has its own symbol.
const WARM = ['#d8232f', '#f2b705', '#ee6a1f', '#e8619f'];
const COOL = ['#1c5fd4', '#12a08d', '#7b3fc9', '#3aa0e8'];
const PAIRS = [
  ['#d8232f', '#f07ea6'],
  ['#1c5fd4', '#45b5e6'],
  ['#f2b705', '#ee6a1f'],
  ['#2f9444', '#8a46cf'],
];
export const TEAM_NAMES = ['Circles', 'Triangles', 'Squares', 'Crosses'];
/** The colour of the player at position `p`. */
export function colourOf(p: number, teams: number): string {
  const team = p % teams;
  const nth = (p - team) / teams;
  if (teams !== 2) return PAIRS[team][nth];
  return team ? COOL[nth] : WARM[nth];
}
export const SYMBOLS = [
  'M-3.1 0a3.1 3.1 0 1 0 6.2 0a3.1 3.1 0 1 0 -6.2 0Z',
  'M0 -3.9L3.7 2.6L-3.7 2.6Z',
  'M-2.8 -2.8L2.8 -2.8L2.8 2.8L-2.8 2.8Z',
  'M-1.2 -3.8L1.2 -3.8L1.2 -1.2L3.8 -1.2L3.8 1.2L1.2 1.2L1.2 3.8L-1.2 3.8L-1.2 1.2L-3.8 1.2L-3.8 -1.2L-1.2 -1.2Z',
];
/** A team's symbol on a player's colour, for lists. */
export const symbolSvg = (team: number, colour: string) =>
  `<svg class="symbol" viewBox="-9 -9 18 18" aria-hidden="true"><circle r="8.5" fill="${colour}"/><path transform="scale(1.35)" d="${SYMBOLS[team]}" fill="#fff"/></svg>`;
