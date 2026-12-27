import { COME_OUT, HOME, IN_SPOT, PEGS, SIDE, START, isHome } from '../../shared/rules.ts';

/** A place on the board, in drawing units from its centre. */
export type Point = [x: number, y: number];

/** One player's side of the board. */
export interface Side {
  a: Point;
  b: Point;
  /** Directions of length one: the way play runs, and towards the middle. */
  along: Point;
  inward: Point;
  /** The point so many holes along the side and so many towards the middle. */
  at: (offset: number, depth: number) => Point;
  home: Point[];
  start: Point[];
}

export interface Layout {
  n: number;
  sides: Side[];
  track: Point[];
  outer: Point[];
  apothem: number;
  /** Left, top, width and height. */
  box: [number, number, number, number];
}

export const U = 20; // distance between two holes, in drawing units

const add = (a: Point, b: Point, k = 1): Point => [a[0] + b[0] * k, a[1] + b[1] * k];

/**
 * Where every hole is. The board is a polygon with one side of 18 holes for each player, turned
 * so that the player at `front` has their own side along the bottom.
 */
export function layout(n: number, front: number): Layout {
  const len = SIDE * U;
  const radius = len / 2 / Math.sin(Math.PI / n);
  const corner = (i: number): Point => {
    // play runs clockwise
    const a = Math.PI / 2 - Math.PI / n + (2 * Math.PI * (i - front)) / n;
    return [radius * Math.cos(a), radius * Math.sin(a)];
  };
  const sides = Array.from({ length: n }, (_, p): Side => {
    const a = corner(p);
    const b = corner(p + 1);
    const along: Point = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
    const inward: Point = [-along[1], along[0]];
    const at = (offset: number, depth: number) => add(add(a, along, offset * U), inward, depth * U);
    const start = at(COME_OUT, 2.75);
    return {
      a,
      b,
      along,
      inward,
      at,
      home: Array.from({ length: PEGS }, (__, k) => at(IN_SPOT, k + 1.12)),
      start: [
        [0, 0],
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([x, y]) => add(add(start, along, x * 0.8 * U), inward, y * 0.8 * U)),
    };
  });
  const track = Array.from({ length: SIDE * n }, (_, i) =>
    sides[Math.floor(i / SIDE)].at(i % SIDE, 0),
  );
  const apothem = len / 2 / Math.tan(Math.PI / n);
  const margin = 1.25 * U;
  const outer = Array.from({ length: n }, (_, i): Point => {
    const c = corner(i);
    const k = 1 + margin / apothem;
    return [c[0] * k, c[1] * k];
  });
  const xs = outer.map((c) => c[0]);
  const ys = outer.map((c) => c[1]);
  const pad = 6;
  const box: Layout['box'] = [
    Math.min(...xs) - pad,
    Math.min(...ys) - pad,
    Math.max(...xs) - Math.min(...xs) + pad * 2,
    Math.max(...ys) - Math.min(...ys) + pad * 2,
  ];
  return { n, sides, track, outer, apothem, box };
}

/** The point where peg `j` of player `p` stands. */
export function spotOf(map: Layout, p: number, j: number, pos: number): Point {
  if (pos === START) return map.sides[p].start[j];
  return isHome(pos) ? map.sides[p].home[pos - HOME] : map.track[pos];
}
