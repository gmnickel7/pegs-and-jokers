// Draws the board and moves the pegs. The still parts are drawn once per game; only pegs and
// markers change after that.
import type { Pegs, Turn } from '../shared/types.ts';
import { U, layout, spotOf, type Point, type Side } from './board/layout.ts';
import { SYMBOLS, colourOf } from './board/teams.ts';
import {
  COME_OUT,
  HOME,
  IN_SPOT,
  PEGS,
  SIDE,
  START,
  inSpot,
  isHome,
  rankOf,
} from '../shared/rules.ts';
import { round } from './cards/svg.ts';

const NS = 'http://www.w3.org/2000/svg';
const PEG = 0.47 * U;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

interface Person {
  name: string;
  /** Whether this is the player who is looking. */
  me: boolean;
}

/** Something picked: a peg on even levels, a place on odd ones. See Selection. */
export interface BoardPick {
  level: number;
  value: number;
}

/** A peg or a place that can be pressed. */
export interface Target {
  pos: [player: number, peg: number, place: number];
  /** A peg that may move, one that is picked, a place it may go, or the chosen place. */
  kind: 'peg' | 'picked' | 'to' | 'chosen';
  /** Text on a place, if there is any. */
  label?: string;
  value: BoardPick;
}

/** One peg on its way. Times are in milliseconds from the start of the turn's animation. */
interface Travel {
  g: SVGGElement;
  stops: Point[];
  hop: boolean;
  from: number;
  time: number;
  raised: boolean;
  done: boolean;
}

export interface Board {
  setup(people: Person[], teams: number): void;
  show(pegs: Pegs, last: Turn | null, onArrive?: () => void): void;
  lastMove(last: Turn | null, teams: number): void;
  choices(list: Target[], teams: number): void;
}

/** A new SVG element, added to `parent` if there is one. */
function el<K extends keyof SVGElementTagNameMap>(
  name: K,
  attrs: Record<string, string | number> = {},
  parent: Element | null = null,
  text: string | null = null,
): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, name);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  if (text !== null) e.textContent = text;
  parent?.append(e);
  return e;
}

export function createBoard(host: HTMLElement, onPick: (pick: BoardPick) => void): Board {
  const still = el('svg', { class: 'board-still', 'aria-hidden': 'true' }, host);
  const moving = el(
    'svg',
    { class: 'board-moving', role: 'img', 'aria-label': 'Game board' },
    host,
  );
  // Layers, from the bottom up.
  const trail = el('g');
  const marks = el('g');
  const pegLayer = el('g');
  const ghosts = el('g');
  let map = layout(4, 0); // replaced by the first setup
  let drawn = '';
  let drawnTeams = 0;
  let pegEls: SVGGElement[][] = [];
  let shown: Pegs | null = null; // where the pegs are drawn now
  let frame = 0;
  let settle: (() => void) | null = null; // jumps a running animation to its end
  let targets: (Target & { at: Point })[] = [];
  let held: [player: number, peg: number][] = []; // pegs lifted because the player has picked them

  const spot = (p: number, j: number, pos: number) => spotOf(map, p, j, pos);

  function pegShape(p: number, teams: number, parent: Element): SVGGElement {
    const colour = colourOf(p, teams);
    const g = el('g', {}, parent);
    el('ellipse', { cx: 1.6, cy: 2.4, rx: PEG, ry: PEG, fill: '#2a1606', 'fill-opacity': 0.38 }, g);
    el('circle', { r: PEG, fill: colour }, g);
    el(
      'circle',
      {
        r: PEG,
        fill: 'url(#gloss)',
        stroke: '#1d0f05',
        'stroke-opacity': 0.55,
        'stroke-width': 0.9,
      },
      g,
    );
    el('path', { d: SYMBOLS[p % teams], fill: '#fff', transform: 'scale(1.3)' }, g);
    return g;
  }

  /** Draws everything that does not move. `people` is by position. */
  function setup(people: Person[], teams: number): void {
    const n = people.length;
    const key = JSON.stringify([people, teams]);
    if (key === drawn) return;
    const samePlayers = map.n === n && drawnTeams === teams;
    drawn = key;
    drawnTeams = teams;
    map = layout(
      n,
      Math.max(
        0,
        people.findIndex((who) => who.me),
      ),
    );
    for (const svg of [still, moving]) svg.setAttribute('viewBox', map.box.map(round).join(' '));
    document.documentElement.style.setProperty('--ratio', String(map.box[2] / map.box[3]));
    drawStill(people, teams);
    if (samePlayers && pegEls.length) return;
    cancelAnimationFrame(frame);
    settle = null;
    shown = null;
    held = [];
    for (const layer of [trail, marks, pegLayer, ghosts]) layer.replaceChildren();
    const defs = el('defs');
    moving.replaceChildren(defs, trail, marks, pegLayer, ghosts);
    const gloss = el('radialGradient', { id: 'gloss', cx: 0.35, cy: 0.28, r: 0.8 }, defs);
    el('stop', { offset: 0, 'stop-color': '#fff', 'stop-opacity': 0.5 }, gloss);
    el('stop', { offset: 0.38, 'stop-color': '#fff', 'stop-opacity': 0 }, gloss);
    el('stop', { offset: 1, 'stop-color': '#000', 'stop-opacity': 0.26 }, gloss);
    pegEls = people.map((_, p) => Array.from({ length: PEGS }, () => pegShape(p, teams, pegLayer)));
  }

  function drawStill(people: Person[], teams: number): void {
    still.replaceChildren();
    const defs = el('defs', {}, still);
    const [x, y, w, h] = map.box;
    const wood = el(
      'linearGradient',
      {
        id: 'wood',
        gradientUnits: 'userSpaceOnUse',
        x1: round(x),
        y1: round(y),
        x2: round(x + w * 0.25),
        y2: round(y + h),
      },
      defs,
    );
    for (const [o, c] of [
      [0, '#e9c48b'],
      [0.3, '#deb377'],
      [0.62, '#e5bd82'],
      [1, '#cf9f62'],
    ])
      el('stop', { offset: o, 'stop-color': c }, wood);
    const hole = el('radialGradient', { id: 'hole', cx: 0.5, cy: 0.34, r: 0.62 }, defs);
    for (const [o, c] of [
      [0, '#2f1908'],
      [0.7, '#4c2c12'],
      [1, '#6d4420'],
    ])
      el('stop', { offset: o, 'stop-color': c }, hole);
    const shape = `M${map.outer.map((c) => c.map(round).join(' ')).join('L')}Z`;
    el('path', { d: shape }, el('clipPath', { id: 'edge' }, defs));

    el(
      'path',
      {
        d: shape,
        fill: '#071a1e',
        'fill-opacity': 0.5,
        transform: 'translate(0 5)',
        stroke: '#071a1e',
        'stroke-opacity': 0.5,
        'stroke-width': 4,
        'stroke-linejoin': 'round',
      },
      still,
    );
    el(
      'path',
      {
        d: shape,
        fill: 'url(#wood)',
        stroke: '#8a5a2b',
        'stroke-width': 5,
        'stroke-linejoin': 'round',
      },
      still,
    );
    const grain = el('g', { 'clip-path': 'url(#edge)', fill: 'none', stroke: '#8f5a25' }, still);
    for (let i = 0; i < 46; i++) {
      const gy = y + (h * (i + 0.5)) / 46;
      const wave = (k: number) =>
        round(gy + 9 * Math.sin(i * 0.7 + k * 1.9) + 5 * Math.sin(i * 2.3 + k));
      el(
        'path',
        {
          d: `M${round(x)} ${wave(0)}C${round(x + w * 0.2)} ${wave(1)} ${round(x + w * 0.35)} ${wave(2)} ${round(x + w * 0.5)} ${wave(3)}S${round(x + w * 0.8)} ${wave(4)} ${round(x + w)} ${wave(5)}`,
          'stroke-width': round(0.7 + ((i * 7) % 5) * 0.45),
          'stroke-opacity': round(0.1 + ((i * 3) % 4) * 0.035),
        },
        grain,
      );
    }
    el(
      'path',
      {
        d: shape,
        fill: 'none',
        stroke: '#fff3d6',
        'stroke-opacity': 0.5,
        'stroke-width': 1.4,
        'stroke-linejoin': 'round',
        transform: 'scale(.988)',
      },
      still,
    );

    const track = el('g', {}, still);
    people.forEach((who, p) => {
      const s = map.sides[p];
      const colour = colourOf(p, teams);
      const seg = (a: Point, b: Point, attrs: Record<string, string | number>) =>
        el(
          'path',
          {
            d: `M${a.map(round).join(' ')}L${b.map(round).join(' ')}`,
            fill: 'none',
            'stroke-linecap': 'round',
            ...attrs,
          },
          track,
        );
      seg(s.at(0.5, 0), s.at(17.5, 0), {
        stroke: colour,
        'stroke-width': 0.86 * U,
        'stroke-opacity': who.me ? 0.5 : 0.3,
      });
      if (who.me) seg(s.at(0.2, -0.78), s.at(17.8, -0.78), { stroke: colour, 'stroke-width': 5 });
      seg(s.at(IN_SPOT, 0), s.home[PEGS - 1], { stroke: colour, 'stroke-width': 0.98 * U });
      const mid = s.start[0];
      seg(s.at(COME_OUT, 0), s.at(COME_OUT, 1.6), { stroke: colour, 'stroke-width': 0.4 * U });
      el('circle', { cx: round(mid[0]), cy: round(mid[1]), r: 1.72 * U, fill: colour }, track);
      el(
        'circle',
        {
          cx: round(mid[0]),
          cy: round(mid[1]),
          r: 1.72 * U,
          fill: 'none',
          stroke: '#fff',
          'stroke-opacity': 0.35,
          'stroke-width': 1.2,
        },
        track,
      );
      nameplate(who, s, colour, track);
    });
    const holes = el('g', { fill: 'url(#hole)' }, still);
    const drill = ([hx, hy]: Point, r: number) =>
      el('circle', { cx: round(hx), cy: round(hy), r }, holes);
    map.track.forEach((c) => drill(c, 0.27 * U));
    map.sides.forEach((s, p) => {
      [...s.home, ...s.start].forEach((c) => drill(c, 0.27 * U));
      for (const [pos, r] of [
        [SIDE * p + IN_SPOT, 0.44],
        [SIDE * p + COME_OUT, 0.44],
      ]) {
        el(
          'circle',
          {
            cx: round(map.track[pos][0]),
            cy: round(map.track[pos][1]),
            r: r * U,
            fill: 'none',
            stroke: '#fff',
            'stroke-width': 1.8,
          },
          holes,
        );
      }
    });
  }

  // The name runs along the player's side, turned so nobody has to read upside down.
  function nameplate(who: Person, s: Side, colour: string, parent: Element): void {
    const c = s.at(13.4, 1.5);
    let turn = (Math.atan2(s.along[1], s.along[0]) * 180) / Math.PI;
    if (turn > 90.5 || turn <= -90.5) turn += 180;
    const g = el(
      'g',
      { transform: `translate(${c.map(round).join(' ')}) rotate(${round(turn)})` },
      parent,
    );
    const plate = el('rect', { rx: 0.62 * U, height: 1.24 * U, y: -0.62 * U, fill: colour }, g);
    const dark = ['#f2b705', '#45b5e6', '#f07ea6'].includes(colour);
    const t = el(
      'text',
      {
        class: 'nameplate',
        'font-size': 0.8 * U,
        'text-anchor': 'middle',
        'dominant-baseline': 'central',
        fill: dark ? '#1d1305' : '#fff',
      },
      g,
      who.name,
    );
    const room = 5.9 * U;
    let text = [...who.name];
    while (text.length > 1 && t.getComputedTextLength() > room) {
      text = text.slice(0, -1);
      t.textContent = `${text.join('').trimEnd()}…`;
    }
    const w = t.getComputedTextLength() + 0.9 * U;
    plate.setAttribute('width', String(round(w)));
    plate.setAttribute('x', String(round(-w / 2)));
  }

  const put = (g: SVGGElement, [x, y]: Point, scale = 1) =>
    g.setAttribute(
      'transform',
      `translate(${round(x)} ${round(y)})${scale === 1 ? '' : ` scale(${round(scale)})`}`,
    );
  const rest = (pegs: Pegs) =>
    pegs.forEach((row, p) => row.forEach((pos, j) => put(pegEls[p][j], spot(p, j, pos))));

  /** The holes a peg passes through, or null when it is lifted straight there. */
  function route(rank: string, p: number, j: number, from: number, to: number): Point[] | null {
    const L = SIDE * map.n;
    if (from === START || to === START || rank === 'X') return null;
    const stops = [from];
    let at = from;
    while (at !== to && stops.length < 40) {
      if (isHome(at)) at++;
      else if (isHome(to) && at === inSpot(p)) at = HOME;
      else at = (at + (rank === '8' ? L - 1 : 1)) % L;
      stops.push(at);
    }
    return stops.map((pos) => spot(p, j, pos));
  }

  /** Shows `pegs`. With `last`, the pegs that moved travel there. */
  function show(pegs: Pegs, last: Turn | null, onArrive?: () => void): void {
    cancelAnimationFrame(frame);
    settle?.();
    settle = null;
    const before = shown;
    shown = pegs;
    if (!last?.moves.length || !before || calm.matches || document.hidden) {
      rest(pegs);
      onArrive?.();
      return;
    }
    rest(before);
    let clock = 0;
    // Chosen moves walk hole by hole. A bumped peg hops, starting as the mover arrives.
    const chosen = last.chosen ?? [0];
    const travels = last.moves.map(([p, j, from, to], i): Travel => {
      const walked = chosen.includes(i);
      const stops = walked ? route(rankOf(last.card), p, j, from, to) : null;
      const time = stops ? Math.min(900, 170 + 75 * (stops.length - 1)) : 480;
      const travel: Travel = {
        g: pegEls[p][j],
        stops: stops ?? [spot(p, j, from), spot(p, j, to)],
        hop: !stops,
        from: clock,
        time,
        raised: false,
        done: false,
      };
      clock += time;
      return travel;
    });
    let begun: number | null = null;
    settle = () => {
      rest(pegs);
      onArrive?.();
    };
    const tick = (now: number) => {
      begun ??= now;
      const t = now - begun;
      for (const a of travels) {
        const raw = Math.min(1, (t - a.from) / a.time);
        if (raw < 0 || a.done) continue;
        if (a.g !== pegLayer.lastChild && !a.raised) {
          pegLayer.append(a.g);
          a.raised = true;
        }
        const k = raw < 0.5 ? 2 * raw * raw : 1 - (-2 * raw + 2) ** 2 / 2;
        const along = k * (a.stops.length - 1);
        const i = Math.min(a.stops.length - 2, Math.floor(along));
        const part = along - i;
        const [p, q] = [a.stops[i], a.stops[i + 1]];
        const lift = Math.sin(Math.PI * k);
        put(
          a.g,
          [p[0] + (q[0] - p[0]) * part, p[1] + (q[1] - p[1]) * part - (a.hop ? lift * 1.6 * U : 0)],
          1 + lift * (a.hop ? 0.45 : 0.18),
        );
        if (raw === 1) a.done = true;
      }
      if (t < clock) frame = requestAnimationFrame(tick);
      else {
        settle = null;
        rest(pegs);
        onArrive?.();
      }
    };
    frame = requestAnimationFrame(tick);
  }

  /** Rings showing where the last move began and ended. */
  function lastMove(last: Turn | null, teams: number): void {
    trail.replaceChildren();
    if (!last) return;
    for (const [p, j, from, to] of last.moves) {
      const colour = colourOf(p, teams);
      const [ax, ay] = spot(p, j, from);
      const [bx, by] = spot(p, j, to);
      el(
        'circle',
        {
          cx: round(ax),
          cy: round(ay),
          r: 0.42 * U,
          fill: 'none',
          stroke: colour,
          'stroke-width': 2,
          'stroke-dasharray': '3 2.6',
        },
        trail,
      );
      el(
        'circle',
        {
          cx: round(bx),
          cy: round(by),
          r: 0.6 * U,
          fill: '#fff',
          'fill-opacity': 0.75,
          stroke: colour,
          'stroke-width': 2.2,
        },
        trail,
      );
    }
  }

  /** Marks what can be pressed. */
  function choices(list: Target[], teams: number): void {
    targets = list.map((t) => ({ ...t, at: spot(...t.pos) }));
    marks.replaceChildren();
    ghosts.replaceChildren();
    if (!settle && shown) for (const [p, j] of held) put(pegEls[p][j], spot(p, j, shown[p][j]));
    held = [];
    moving.classList.toggle(
      'has-pick',
      list.some((t) => t.kind === 'picked'),
    );
    for (const t of targets) {
      const [cx, cy] = t.at.map(round);
      const pick = `${t.value.level}:${t.value.value}`;
      if (t.kind === 'peg')
        el('circle', { cx, cy, r: 0.68 * U, class: 'mark-peg', 'data-pick': pick }, marks);
      else if (t.kind === 'picked') {
        // lifted off the board, inside a bold ring
        const [p, j] = t.pos;
        held.push([p, j]);
        pegLayer.append(pegEls[p][j]);
        put(pegEls[p][j], t.at, 1.25);
        const g = el('g', {
          transform: `translate(${cx} ${cy})`,
          class: 'mark-picked',
          'data-pick': pick,
        });
        ghosts.prepend(g); // under the places it can go
        el('circle', { r: 0.84 * U, class: 'halo' }, g);
        el('circle', { r: 0.74 * U, class: 'ring-edge' }, g);
        el('circle', { r: 0.74 * U, class: 'ring' }, g);
      } else {
        const g = el('g', { transform: `translate(${cx} ${cy})`, 'data-pick': pick }, ghosts);
        const inner = el('g', { class: t.kind === 'chosen' ? 'mark-chosen' : 'mark-to' }, g);
        el(
          'circle',
          {
            r: 0.62 * U,
            fill: '#fff',
            stroke: colourOf(t.pos[0], teams),
            'stroke-width': 3,
          },
          inner,
        );
        if (t.label)
          el(
            'text',
            {
              class: 'mark-label',
              'text-anchor': 'middle',
              'dominant-baseline': 'central',
              'font-size': 0.72 * U,
            },
            inner,
            t.label,
          );
        else el('circle', { r: 0.27 * U, fill: colourOf(t.pos[0], teams) }, inner);
      }
    }
    moving.classList.toggle('can-pick', targets.length > 0);
  }

  moving.addEventListener('click', (e) => {
    const m = moving.getScreenCTM();
    if (!m || !targets.length) return;
    const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse());
    const near = targets
      .map((t) => ({ t, d: Math.hypot(t.at[0] - p.x, t.at[1] - p.y) }))
      .sort((a, b) => a.d - b.d)[0];
    // Generous for fingers, but never further than about 28 pixels.
    if (near.d <= Math.max(0.9 * U, Math.min(2.4 * U, 28 / m.a))) onPick(near.t.value);
  });

  return { setup, show, lastMove, choices };
}
