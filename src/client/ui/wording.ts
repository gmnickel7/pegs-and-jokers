// Turns cards, moves and lists into words.
import type { Card, Turn } from '../../shared/types.ts';
import { START, distance, isHome, isJoker } from '../../shared/rules.ts';

export const upper = (s: string) => s[0].toUpperCase() + s.slice(1);
export const listOf = (names: string[]) =>
  names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
const SUIT_SYMBOLS: Partial<Record<string, string>> = { S: '♠', H: '♥', C: '♣', D: '♦' };
export const shortCard = (card: Card) =>
  isJoker(card)
    ? 'a joker'
    : `${card.startsWith('T') ? '10' : card[0]}${SUIT_SYMBOLS[card[1]] ?? ''}`;

/** The rule on whose pegs may be moved, for the lobby and the card guide. */
export const shareRule = (share: boolean) =>
  share
    ? 'On your turn you can move any peg on your team.'
    : 'You move your own pegs. Once all five are home, you move your partner’s.';

/** One turn in a plain sentence. `holes` is the length of the track, `nameAt` names a player. */
export function describeTurn(
  { p, card, moves, chosen = [0] }: Turn,
  holes: number,
  nameAt: (p: number) => string,
): string {
  const who = upper(nameAt(p));
  if (!moves.length) return `${who} threw away ${shortCard(card)}`;
  const walks: string[] = [];
  const extra: string[] = [];
  moves.forEach(([q, , from, to], i) => {
    if (!chosen.includes(i)) {
      extra.push(
        to === START ? `sent ${nameAt(q)} back to start` : `sent ${nameAt(q)} to the home entrance`,
      );
      return;
    }
    const whose = q === p ? '' : ` for ${nameAt(q)}`;
    if (isJoker(card)) walks.push(`jumped${whose}`);
    else if (from === START) walks.push(`brought a peg out${whose}`);
    else if (card.startsWith('8')) walks.push(`moved back 8${whose}`);
    else
      walks.push(
        `${walks.length ? '' : 'moved '}${distance(q, from, to, holes)}${isHome(to) && !isHome(from) ? ' into home' : ''}${whose}`,
      );
  });
  return `${who} played ${shortCard(card)}: ${[walks.join(' and '), ...extra].join(', ')}`;
}
