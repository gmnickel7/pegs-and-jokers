// What the player has picked so far, before playing it. No drawing and no network in here.
import { PEGS } from '../rules.js';

const pegId = (player, peg) => player * PEGS + peg;
const startsWith = (option, prefix) => prefix.every((value, i) => option[i] === value);

/**
 * A move is picked in order: a peg, where it goes, and for a split 7 a second peg and where that
 * goes. Even levels hold a peg as one number, odd levels hold a destination.
 */
export class Selection {
  card = null;
  picks = [];
  #options = [];

  /** Starts over with a card and every legal way to play it, or with nothing. */
  start(card = null, options = []) {
    this.card = card;
    this.picks = [];
    this.#options = options.map((steps) =>
      steps.flatMap(([player, peg, to]) => [pegId(player, peg), to]),
    );
    this.#advance();
  }

  /** The picks as [player, peg, destination] steps, leaving the last destination open if unpicked. */
  get steps() {
    return Selection.stepsOf(this.picks);
  }

  static stepsOf(picks) {
    const steps = [];
    for (let i = 0; i < picks.length; i += 2) {
      steps.push([Math.floor(picks[i] / PEGS), picks[i] % PEGS, picks[i + 1]]);
    }
    return steps;
  }

  /** Whether the picks make a full move. */
  get complete() {
    return this.#options.some(
      (option) => option.length === this.picks.length && startsWith(option, this.picks),
    );
  }

  /** What can be picked at a level, given the picks before it. */
  choicesAt(level) {
    const before = this.picks.slice(0, level);
    const fitting = this.#options.filter((o) => o.length > level && startsWith(o, before));
    return [...new Set(fitting.map((option) => option[level]))];
  }

  /** Picks a value. Picking the same peg again lets go of it. */
  pick(level, value) {
    const again = this.picks[level] === value;
    if (!again) {
      this.picks = [...this.picks.slice(0, level), value];
      this.#advance();
    } else if (level % 2 === 0) {
      this.picks = this.picks.slice(0, level);
    }
  }

  /** Fills in every step that has only one answer. */
  #advance() {
    while (!this.complete) {
      const next = this.choicesAt(this.picks.length);
      if (next.length !== 1) return;
      this.picks.push(next[0]);
    }
  }
}
