import test from 'node:test';
import assert from 'node:assert/strict';
import { apply, comeOut, controls, forward, options, survey } from '../src/shared/rules.ts';
import type { Card, Pegs, Step } from '../src/shared/types.ts';
import * as engine from '../src/server/engine.ts';
import { freshState, handle, pictureFor, type State } from '../src/server/room.ts';

const S = -1;
const H = 1000;
const seeded = (seed: number) => (n: number) => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) % n;
};
const board = (n: number, set: Record<number, number[]> = {}): Pegs =>
  Array.from({ length: n }, (_, p) => {
    const row = set[p] ?? [];
    return [...row, ...Array<number>(5 - row.length).fill(S)];
  });
const dests = (pegs: Pegs, card: Card, p = 0, teams = 2) =>
  options(pegs, teams, [p], card).map((o) => JSON.stringify(o.map(([, j, to]) => [j, to])));
const one = (j: number, to: number) => JSON.stringify([[j, to]]);

/** Sends a message the way a browser would, whether or not it makes sense. */
const send = (state: State, seat: number, msg: Record<string, unknown>) =>
  handle(state, seat, JSON.stringify({ turn: state.game?.turn ?? 0, ...msg }));
/** The state after a message that must be accepted. */
function ask(state: State, seat: number, msg: Record<string, unknown>): State {
  const outcome = send(state, seat, msg);
  assert.ok(outcome.refused === undefined, outcome.refused);
  return outcome.state;
}
/** Why a message was refused, or nothing if it was accepted. */
const refusal = (state: State, seat: number, msg: Record<string, unknown>) =>
  send(state, seat, msg).refused ?? '';
function started(state: State): engine.Game {
  const { game } = ask(state, 0, { t: 'start' });
  assert.ok(game);
  return game;
}

test('aces and faces bring a peg out, other cards do not', () => {
  for (const c of ['AS0', 'JS0', 'QS0', 'KS0']) assert.ok(dests(board(4), c).includes(one(0, 8)));
  for (const c of ['2S0', '3S0', '4S0', '5S0', '6S0', '7S0', '8S0', '9S0', 'TS0', 'Xr0'])
    assert.equal(dests(board(4), c).length, 0);
  assert.equal(comeOut(5), 98);
});

test('each card moves its own number of holes', () => {
  const pegs = board(4, { 0: [20] });
  for (const [c, n] of [
    ['AS0', 1],
    ['2S0', 2],
    ['3S0', 3],
    ['4S0', 4],
    ['5S0', 5],
    ['6S0', 6],
    ['7S0', 7],
    ['8S0', -8],
    ['9S0', 9],
    ['TS0', 10],
    ['JS0', 10],
    ['QS0', 10],
    ['KS0', 10],
  ] as const) {
    assert.ok(dests(pegs, c).includes(one(0, 20 + n)), c);
  }
});

test('coming out is blocked by your own peg and bumps anyone else', () => {
  assert.ok(!dests(board(4, { 0: [8] }), 'KS0').includes(one(1, 8)));
  const hit = apply(board(4, { 1: [8] }), 2, 0, 0, 8);
  assert.equal(hit?.pegs[1][0], S);
});

test('you cannot land on or pass your own pegs, but may pass others', () => {
  const pegs = board(4, { 0: [20, 23], 1: [21] });
  assert.ok(dests(pegs, '2S0').includes(one(0, 22)));
  assert.ok(!dests(pegs, '3S0').includes(one(0, 23)));
  assert.ok(!dests(pegs, '4S0').includes(one(0, 24)));
  assert.ok(!dests(pegs, '8S0').includes(one(1, 15)), 'nor going backward');
});

test('a partner who is hit goes to their in-spot, unless their own peg is there', () => {
  assert.equal(apply(board(4, { 0: [20], 2: [25] }), 2, 0, 0, 25)?.pegs[2][0], 39);
  assert.equal(apply(board(4, { 0: [20], 2: [25, 39] }), 2, 0, 0, 25), null);
  assert.equal(
    apply(board(4, { 0: [34], 2: [39] }), 2, 0, 0, 39),
    null,
    'their peg already on the in-spot',
  );
});

test('a partner sent to their in-spot bumps whoever stands there', () => {
  const r = apply(board(4, { 0: [20], 1: [39], 2: [25] }), 2, 0, 0, 25);
  assert.ok(r);
  assert.deepEqual([r.pegs[0][0], r.pegs[1][0], r.pegs[2][0]], [25, S, 39]);
});

test('home is entered from the in-spot, by exact count, first in goes deep', () => {
  assert.deepEqual(forward(board(4, { 0: [0] }), 0, 0, 5), [5, H + 1]);
  assert.deepEqual(forward(board(4, { 0: [3] }), 0, 0, 5), [8, H + 4]);
  assert.deepEqual(forward(board(4, { 0: [3] }), 0, 0, 6), [9]);
  assert.deepEqual(
    forward(board(4, { 0: [0, H + 1] }), 0, 0, 5),
    [5],
    'no landing on or passing in home',
  );
  assert.deepEqual(forward(board(4, { 0: [H] }), 0, 0, 4), [H + 4]);
  assert.deepEqual(forward(board(4, { 0: [H + 1] }), 0, 0, 4), []);
  assert.deepEqual(
    forward(board(4, { 0: [71, 3] }), 0, 0, 5),
    [],
    'own peg on the in-spot blocks the way',
  );
  assert.deepEqual(
    forward(board(4, { 0: [0, 5] }), 0, 0, 5),
    [H + 1],
    'can turn in before a blocked hole',
  );
});

test('an eight can back past the in-spot, never into or inside home', () => {
  assert.deepEqual(dests(board(4, { 0: [8] }), '8S0'), [one(0, 0)]);
  assert.deepEqual(dests(board(4, { 0: [5] }), '8S0'), [one(0, 69)]);
  assert.deepEqual(dests(board(4, { 0: [H + 4] }), '8S0'), []);
});

test('a seven splits between two different pegs in play', () => {
  assert.deepEqual(dests(board(4, { 0: [20] }), '7S0'), [one(0, 27)]);
  const two = dests(board(4, { 0: [20, 40] }), '7S0');
  assert.ok(
    two.includes(
      JSON.stringify([
        [0, 23],
        [1, 44],
      ]),
    ),
  );
  assert.equal(two.length, 2 + 6 * 2);
  const inHome = dests(board(4, { 0: [H, 40] }), '7S0');
  assert.ok(
    inHome.includes(
      JSON.stringify([
        [0, H + 2],
        [1, 45],
      ]),
    ),
  );
  assert.ok(
    dests(board(4, { 0: [20, 21] }), '7S0').includes(
      JSON.stringify([
        [1, 25],
        [0, 23],
      ]),
    ),
    'moving one can clear the way for the other',
  );
});

test('a joker takes any peg from start or track onto someone else', () => {
  const pegs = board(4, { 0: [20, H], 1: [50], 2: [60], 3: [H + 1] });
  const list = dests(pegs, 'Xr0');
  assert.ok(list.includes(one(0, 50)) && list.includes(one(2, 50)) && list.includes(one(0, 60)));
  assert.ok(!list.some((o) => o.startsWith('[[1,')), 'home pegs stay home');
  assert.equal(list.length, 4, 'pegs in start are all alike');
  assert.ok(!dests(board(4, { 0: [20], 2: [60, 39] }), 'Xr0').length, 'partner rule applies');
});

test('discarding is only allowed when nothing but a joker can move', () => {
  const pegs = board(4, { 1: [50] });
  assert.equal(survey(pegs, 2, 0, ['2S0', 'Xr0'], false).discard, true);
  assert.equal(survey(pegs, 2, 0, ['2S0', 'KS0'], false).discard, false);
});

test('without sharing, a finished player moves the next unfinished partner to the left', () => {
  const done = [H, H + 1, H + 2, H + 3, H + 4];
  assert.deepEqual(controls(board(8), 0, 2, false), [0]);
  assert.deepEqual(controls(board(8, { 0: done }), 0, 2, false), [2]);
  assert.deepEqual(controls(board(8, { 0: done, 2: done }), 0, 2, false), [4]);
  assert.deepEqual(controls(board(8, { 6: done }), 6, 2, false), [0]);
  assert.deepEqual(controls(board(8, { 1: done }), 1, 4, false), [5]);
});

test('with sharing, every peg of the team can be moved at any time, and no other', () => {
  assert.deepEqual(controls(board(8), 2, 2, true), [2, 4, 6, 0]);
  assert.deepEqual(controls(board(8), 1, 4, true), [1, 5]);
  const out = survey(board(6), 2, 0, ['KS0'], true).plays[0];
  assert.deepEqual(out, [[[0, 0, 8]], [[2, 0, 44]], [[4, 0, 80]]]);
  assert.deepEqual(survey(board(6), 2, 0, ['KS0'], false).plays[0], [[[0, 0, 8]]]);
  // Nothing of mine can move, but a partner's peg can, so I must play it.
  const pegs = board(4, { 2: [50] });
  assert.equal(survey(pegs, 2, 0, ['5S0'], true).discard, false);
  assert.equal(survey(pegs, 2, 0, ['5S0'], false).discard, true);
});

test('with sharing, a seven splits between teammates, each blocked only by its own colour', () => {
  const pegs = board(4, { 0: [20], 2: [22], 1: [60] });
  const list = survey(pegs, 2, 0, ['7S0'], true).plays[0].map((o) => JSON.stringify(o));
  assert.ok(list.includes('[[0,0,23],[2,0,26]]') && list.includes('[[2,0,26],[0,0,23]]'));
  assert.ok(!list.some((o) => o.includes('[1,')));
  assert.ok(
    list.includes('[[0,0,27]]') && list.includes('[[2,0,29]]'),
    'or one peg moves all seven',
  );
});

test('the host picks the peg rule, and sharing is the default', () => {
  const s = freshState();
  assert.equal(started(s).share, true);
  const off = ask(s, 0, { t: 'table', order: [0, 1, 2, 3], teams: 2, share: false });
  assert.equal(started(off).share, false);
  delete s.table.share; // a table saved before the choice existed
  assert.equal(started(s).share, true);
  assert.match(refusal(s, 1, { t: 'table', order: [0, 1, 2, 3], teams: 2, share: false }), /host/);
});

test('random and sensible games keep every card and peg, and finish', () => {
  for (const [n, teams, games, share] of [
    [4, 2, 40, true],
    [6, 2, 15, true],
    [6, 3, 25, true],
    [8, 2, 8, true],
    [8, 4, 15, true],
    [4, 2, 40, false],
    [6, 2, 25, false],
    [6, 3, 25, false],
    [8, 2, 15, false],
    [8, 4, 15, false],
  ] as const) {
    let most = 0;
    for (let s = 0; s < games; s++) {
      const rand = seeded(n * 1000 + teams * 100 + s);
      const g = engine.newGame(
        { id: 'x', order: Array.from({ length: n }, (_, i) => i), teams, share },
        rand,
      );
      const all = engine.buildDeck(n).sort().join();
      let steps = 0;
      while (g.phase === 'play') {
        assert.ok(steps++ < 5000, 'a game must end');
        const p = g.current;
        const { plays, discard, who } = survey(g.pegs, teams, p, g.hands[p], share);
        assert.equal(g.hands[p].length, 6);
        const list = plays.flatMap((o, i) => o.map((st): [Card, Step[]] => [g.hands[p][i], st]));
        assert.ok(discard || list.length, 'always something to do');
        // A quarter of moves are pure chance, which reaches odd positions.
        if (list.length && rand(4) === 0) {
          const [card, st] = list[rand(list.length)];
          engine.play(g, p, card, st, rand);
        } else {
          const m = engine.autoMove(g, rand);
          if (m.steps) engine.play(g, p, m.card, m.steps, rand);
          else engine.discard(g, p, m.card, rand);
        }
        const { last } = g;
        assert.ok(last?.chosen?.every((i) => who.includes(last.moves[i][0])));
        const on = g.pegs.flat().filter((x) => x >= 0 && x < H);
        assert.equal(new Set(on).size, on.length, 'never two pegs in one hole');
        for (const row of g.pegs) {
          const home = row.filter((x) => x >= H);
          assert.equal(new Set(home).size, home.length);
          assert.ok(row.every((x) => x >= -1 && (x < n * 18 || (x >= H && x < H + 5))));
        }
        assert.equal([...g.deck, ...g.discard, ...g.hands.flat()].sort().join(), all);
      }
      const winner = g.result?.team;
      assert.ok(g.pegs.every((row, q) => q % teams !== winner || row.every((x) => x >= H)));
      most = Math.max(most, steps);
    }
  }
});

test('a view holds no other hand, no deck and no links', () => {
  const state = ask(freshState(), 0, { t: 'start' });
  const { game } = state;
  assert.ok(game);
  const pic = JSON.stringify(pictureFor(state, 1, new Set([0]), ['SECRETLINK']));
  assert.ok(!pic.includes('SECRETLINK'));
  const me = game.order.indexOf(1);
  for (const c of [...game.deck, ...game.hands.filter((_, i) => i !== me).flat()])
    assert.ok(!pic.includes(`"${c}"`), c);
  for (const c of game.hands[me]) assert.ok(pic.includes(`"${c}"`));
});

test('the table refuses what it should', () => {
  let state = freshState();
  assert.match(refusal(state, 1, { t: 'start' }), /host/);
  assert.match(refusal(state, 0, { t: 'table', order: [0, 1, 2, 3, 4], teams: 2 }), /4, 6 or 8/);
  assert.match(refusal(state, 0, { t: 'table', order: [0, 1, 2, 2], teams: 2 }), /4, 6 or 8/);
  assert.match(refusal(state, 0, { t: 'table', order: [0, 1, 2, 3], teams: 4 }), /teams/);
  assert.match(refusal(state, 2, { t: 'name', seat: 1, name: 'x' }), /own name/);
  state = ask(state, 0, { t: 'table', order: [3, 1, 0, 2, 5, 4], teams: 3 });
  state = ask(state, 0, { t: 'start' });
  const { game } = state;
  assert.ok(game);
  const { order, current } = game;
  const seat = order[current];
  const card = game.hands[current][0];
  assert.match(refusal(state, order[(current + 1) % 6], { t: 'discard', card }), /not your turn/);
  assert.match(refusal(state, seat, { t: 'discard', card, turn: 0 }), /moved on/);
  assert.match(refusal(state, seat, { t: 'play', card: 'ZZ', steps: [] }), /do not hold/);
  for (const steps of [
    [],
    [[current, 0, 40]],
    [[(current + 1) % 6, 0, 8]],
    [[9, 9, 8]],
    null,
    {},
    [[0]],
    'x',
  ])
    assert.ok(refusal(state, seat, { t: 'play', card, steps }));
  for (const junk of ['', 'null', '[]', '{"t":"constructor"}', '7'])
    assert.ok(handle(state, seat, junk).refused);
  assert.match(refusal(state, 0, { t: 'start' }), /already/);
  assert.equal(ask(state, 7, { t: 'deck', deck: 'haunted' }).decks[7], 'haunted');
  assert.ok(refusal(state, 7, { t: 'deck', deck: 'nope' }));
});
