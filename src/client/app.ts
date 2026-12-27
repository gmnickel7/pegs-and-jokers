// The whole screen is drawn from the last state the server sent, plus what the player has
// selected but not played yet.
import type {
  Card,
  ClientMessage,
  DeckId,
  FreeRequest,
  GameView,
  Picture,
  Table,
  TurnRequest,
} from '../shared/types.ts';
import { DECKS } from '../shared/types.ts';
import { createBoard, type BoardPick, type Target } from './board.ts';
import { TEAM_NAMES, colourOf, symbolSvg } from './board/teams.ts';
import { THEMES, backSvg, cardName, faceSvg } from './cards.ts';
import { checkAccess, createNet } from './net.ts';
import {
  PEGS,
  SIDE,
  START,
  apply,
  distance,
  isHome,
  isJoker,
  rankOf,
  survey,
  type Survey,
} from '../shared/rules.ts';
import { $, $button, $dialog, make, makeButton, setHtml } from './ui/dom.ts';
import { Selection } from './ui/selection.ts';
import { describeTurn, listOf, shareRule, shortCard, upper } from './ui/wording.ts';

const TITLE = 'Pegs and Jokers';
let state!: Picture; // set as soon as `ready` is true, and nothing can be pressed before that
let ready = false;
let online = false;
let waiting = 0; // when a move was sent and nothing has come back yet
let waitTimer = 0;
const selection = new Selection();
let my: Survey | null = null; // what my hand can do, worked out once per turn
let shownTurn: number | null = null;
let shownGame: string | null = null;
let arrived = true; // false while pegs are still travelling
let overSeen: string | null = null;

const board = createBoard($('board'), pickOnBoard);
$('board').append($('piles')); // the pack lies on top of the wood

const net = createNet({
  onState(next) {
    release();
    state = next;
    ready = true;
    draw();
  },
  onRefused(message) {
    release();
    toast(message);
    draw();
  },
  onStatus(up) {
    online = up;
    release();
    draw();
  },
  onGate(reason) {
    gate(
      reason === 'replaced'
        ? 'The host replaced this link. Ask them for your new one.'
        : 'This link no longer works. Ask the host for a new one.',
    );
  },
  onTabs() {
    gate('The game is open in too many tabs. Close some, then carry on here.', true);
  },
});

// ---- Sending ----
function release() {
  waiting = 0;
  clearTimeout(waitTimer);
}
/** For moves: carries the turn, and holds the buttons until an answer comes. */
function act(message: TurnRequest): void {
  if (!online || waiting) return;
  const request: ClientMessage = { ...message, turn: state.game?.turn ?? 0 };
  if (!net.send(request)) return;
  waiting = Date.now();
  waitTimer = setTimeout(() => {
    release();
    draw();
  }, 8000);
  draw();
}
/** For names, links and decks, which never clash with a move. */
function tell(message: FreeRequest): void {
  if (online) net.send(message);
}

// ---- Small helpers ----
let toastTimer = 0;
function toast(message: string): void {
  $('toast').textContent = message;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    $('toast').hidden = true;
  }, 4200);
}
function closeDialogs(): void {
  for (const d of document.querySelectorAll<HTMLDialogElement>('dialog[open]')) d.close();
}
function gate(message: string, again = false): void {
  closeDialogs();
  $('gate').hidden = false;
  $('gate-text').textContent = message;
  $('gate-again').hidden = !again;
}
const seatName = (seat: number) => state.seats[seat].name;
const nameAt = (game: GameView, p: number) => (p === game.me ? 'you' : seatName(game.order[p]));
const trackLength = (game: GameView) => SIDE * game.order.length;
const symbolAt = (p: number, teams: number) => symbolSvg(p % teams, colourOf(p, teams));

// ---- Drawing ----
/** How wide the pack is, as part of the board, by number of players. */
const PILE_WIDTHS: Partial<Record<number, string>> = { 4: '22%', 6: '28%', 8: '26%' };

function draw() {
  if (!ready) return;
  $('gate').hidden = true;
  $('game').hidden = false;
  $('offline').hidden = online;
  const { game, you } = state;
  const order = game?.order ?? state.table.order;
  const teams = game?.teams ?? state.table.teams;
  board.setup(
    order.map((seat) => ({ name: seatName(seat), me: seat === you.seat })),
    teams,
  );
  $('board').style.setProperty('--pile', PILE_WIDTHS[order.length] ?? '');
  $('piles').hidden = !game;
  $('lobby').hidden = !!game;
  $('play').hidden = !game;
  if (game) drawGame(game);
  else drawLobby();
  $('guide-share').textContent = shareRule((game ?? state.table).share);
  drawPlayersDialog();
  drawDecks();
  drawOver();
  document.title =
    game?.phase === 'play' && game.current === game.me ? `Your turn - ${TITLE}` : TITLE;
}

function drawGame(game: GameView): void {
  const fresh = game.id !== shownGame;
  if (fresh || game.turn !== shownTurn) {
    const next = !fresh && game.turn === (shownTurn ?? 0) + 1;
    shownGame = game.id;
    shownTurn = game.turn;
    selection.start();
    my =
      game.phase === 'play' && game.current === game.me
        ? survey(game.pegs, game.teams, game.me, game.hand ?? [], game.share)
        : null;
    arrived = false;
    board.lastMove(game.last, game.teams);
    board.show(game.pegs, next ? game.last : null, () => {
      arrived = true;
      if (state.game) drawChoices(state.game);
    });
    drawPiles(game, next);
    drawHistory(game);
  } else drawPiles(game, false);
  drawTurn(game);
  drawTeams(game);
  drawHand(game);
  drawChoices(game);
}

function drawPiles(game: GameView, moved: boolean): void {
  const deck = state.you.deck;
  setHtml($('stock'), backSvg(deck));
  // eslint-disable-next-line no-unsanitized/method -- a drawn card or nothing
  if (setHtml($('discard'), game.top ? faceSvg(deck, game.top) : '') && moved)
    $('discard').firstElementChild?.classList.add('fresh');
}

function drawTurn(game: GameView): void {
  const mine = game.current === game.me && game.phase === 'play';
  const seat = game.order[game.current];
  $('turn').classList.toggle('mine', mine);
  if (game.result) $('turn-text').textContent = `${teamTitle(game, game.result.team)} won`;
  else $('turn-text').textContent = mine ? 'Your turn' : `${seatName(seat)} is playing`;
  const away = game.phase === 'play' && !mine && !state.seats[seat].online;
  $('cover').hidden = !(state.you.host && away);
  $('cover').textContent = 'Play this turn for them';
  $button('cover').disabled = !online || !!waiting;
}
const teamTitle = (game: GameView, team: number) =>
  game.teams === game.order.length / 2 && game.order.length > 4
    ? listOf(game.order.filter((_, p) => p % game.teams === team).map(seatName))
    : TEAM_NAMES[team];

function drawTeams(game: GameView): void {
  const n = game.order.length;
  const box = $('teams');
  const key = JSON.stringify([
    game.order.map((s) => [seatName(s), state.seats[s].online]),
    game.teams,
    game.pegs.map((r) => r.filter(isHome).length),
    game.phase === 'play' ? game.current : -1,
    game.me,
  ]);
  if (box.dataset.key === key) return;
  box.dataset.key = key;
  box.replaceChildren(
    ...Array.from({ length: game.teams }, (_, t) => {
      const team = make('div', 'team');
      for (let p = t; p < n; p += game.teams) {
        const seat = game.order[p];
        const row = make(
          'div',
          `member${p === game.current && game.phase === 'play' ? ' now' : ''}${state.seats[seat].online ? '' : ' away'}`,
        );
        row.innerHTML = symbolAt(p, game.teams);
        row.append(make('span', 'who', p === game.me ? `${seatName(seat)} (you)` : seatName(seat)));
        if (!state.seats[seat].online) row.append(make('span', 'away-tag', 'Away'));
        const home = game.pegs[p].filter(isHome).length;
        const pips = make('span', 'pips');
        pips.title = `${home} of 5 pegs home`;
        for (let i = 0; i < 5; i++) pips.append(make('i', i < home ? 'in' : ''));
        row.append(pips);
        team.append(row);
      }
      return team;
    }),
  );
}

function drawHistory(game: GameView): void {
  $('history').replaceChildren(
    ...[...game.log].reverse().map((e) =>
      make(
        'li',
        '',
        describeTurn(e, trackLength(game), (p) => nameAt(game, p)),
      ),
    ),
  );
  $('history').scrollTop = 0;
}

let handShown: Card[] = [];
function drawHand(game: GameView): void {
  const hand = game.hand ?? [];
  const box = $('hand');
  const can = !!my && online && !waiting;
  const key = JSON.stringify([hand, state.you.deck]);
  if (box.dataset.key !== key) {
    box.dataset.key = key;
    const old = new Set(handShown);
    box.replaceChildren(
      ...hand.map((card) => {
        const drawn = handShown.length && !old.has(card);
        const b = makeButton(drawn ? 'card drawn' : 'card', '', () => choose(card));
        b.dataset.card = card;
        b.setAttribute('aria-label', cardName(card));
        b.innerHTML = faceSvg(state.you.deck, card);
        return b;
      }),
    );
    handShown = hand;
  }
  hand.forEach((card, i) => {
    const b = box.children[i] as HTMLButtonElement;
    b.disabled = !can;
    b.classList.toggle('sel', card === selection.card);
    b.setAttribute('aria-pressed', String(card === selection.card));
    b.classList.toggle('dull', !!my && !my.discard && !my.plays[i].length);
  });
}

// ---- Choosing a move ----
function choose(card: Card): void {
  const { game } = state;
  if (!game?.hand || !my || !online || waiting) return;
  if (selection.card === card) selection.start();
  else selection.start(card, my.plays[game.hand.indexOf(card)]);
  drawHand(game);
  drawChoices(game);
}
function pickOnBoard({ level, value }: BoardPick): void {
  if (!state.game || !my || !online || waiting) return;
  const again = selection.picks[level] === value;
  if (again && level % 2 && selection.complete) {
    go();
    return;
  } // a second press on the target plays it
  selection.pick(level, value);
  drawChoices(state.game);
}
function go() {
  if (!my || !selection.card || !online || waiting) return;
  if (selection.complete) act({ t: 'play', card: selection.card, steps: selection.steps });
  else if (my.discard) act({ t: 'discard', card: selection.card });
}

/** Shows what can be picked on the board, and says what to do next. */
function drawChoices(game: GameView): void {
  const choosing = my && !waiting && selection.card;
  const targets = choosing ? boardTargets(game, choosing) : [];
  board.choices(arrived ? targets : [], game.teams);

  const { hint, warn = false, button } = nextStep(game, targets.length > 0);
  $('hint').textContent = hint;
  $('hint').classList.toggle('warn', warn);
  $('go').textContent = button ?? 'Play';
  $button('go').disabled = !button || !online;
  $button('clear').disabled = !selection.card || !!waiting;
}

/** Every peg and place that can be pressed now. */
function boardTargets(game: GameView, card: Card): Target[] {
  const targets: Target[] = [];
  const seen = new Set<string>();
  const isSeven = rankOf(card) === '7';
  const add = (key: string, target: Target) => {
    if (seen.has(key)) return;
    seen.add(key);
    targets.push(target);
  };
  // Later choices first, so they win where a peg could be either.
  for (let level = Math.min(3, selection.picks.length); level >= 0; level--) {
    for (const value of selection.choicesAt(level)) {
      const picked = selection.picks[level] === value;
      const isPlace = level % 2 === 1;
      const [[player, peg]] = Selection.stepsOf([isPlace ? selection.picks[level - 1] : value]);
      const from = game.pegs[player][peg];
      if (isPlace) {
        const key = `to ${isHome(value) ? player : ''} ${value}`;
        const label = isSeven ? String(distance(player, from, value, trackLength(game))) : '';
        const kind = picked ? 'chosen' : 'to';
        add(key, { pos: [player, peg, value], kind, label, value: { level, value } });
      } else {
        const kind = picked ? 'picked' : 'peg';
        add(`peg ${value}`, { pos: [player, peg, from], kind, value: { level, value } });
      }
    }
  }
  return targets;
}

interface Advice {
  hint: string;
  warn?: boolean;
  /** What the main button does, or nothing while it can't be pressed. */
  button?: string;
}

/** The line above the hand, and what the main button does. */
function nextStep(game: GameView, canPick: boolean): Advice {
  if (!my) return { hint: idleHint(game) };
  if (waiting) return { hint: 'Playing…' };
  if (!selection.card) return { hint: cardHint(game, my) };
  if (selection.complete) {
    const button = playLabel(game, selection.card);
    const pegs = selection.steps.length === 2 ? 'Two pegs selected.' : 'Peg selected.';
    const what = consequence(game) || pegs;
    return { hint: `${what} Press “${button}”, or press the peg again to let go.`, button };
  }
  if (canPick) {
    const other = my.discard ? ' Or throw away a different card.' : '';
    return { hint: pickHint(game) + other };
  }
  if (my.discard) {
    return {
      hint: 'This card can’t move a peg.',
      button: `Throw away ${shortCard(selection.card)}`,
    };
  }
  return { hint: 'This card can’t move a peg. Choose another.', warn: true };
}

function idleHint(game: GameView): string {
  if (game.phase === 'over') return '';
  if (game.me === null) return 'You are watching this game.';
  const players = game.order.length;
  const wait = (game.me - game.current + players) % players;
  return wait === 1 ? 'You are next.' : `${wait} turns until yours.`;
}

function cardHint(game: GameView, { who, plays, discard }: Survey): string {
  const [first] = who;
  const helping =
    first === game.me ? '' : `Your pegs are home, so you move ${nameAt(game, first)}’s. `;
  if (!discard) return `${helping}Choose a card.`;
  if (plays.some((options) => options.length)) {
    return 'Play a joker, or choose a card to throw away.';
  }
  const pegs = game.share ? 'any of your team’s pegs' : 'a peg';
  return `${helping}No card can move ${pegs}. Choose one to throw away.`;
}

function pickHint(game: GameView): string {
  const { picks } = selection;
  if (!picks.length) return game.share ? 'Choose one of your team’s pegs.' : 'Choose a peg.';
  if (picks.length === 1) {
    return 'Peg selected. Choose where it goes, or press the peg again to let go.';
  }
  const [[player, peg, to]] = selection.steps;
  const used = distance(player, game.pegs[player][peg], to, trackLength(game));
  return `Choose a second peg for the other ${7 - used}.`;
}

function playLabel(game: GameView, card: Card): string {
  const { steps } = selection;
  const [[player, peg]] = steps;
  const mine = player === game.me;
  const whose = `${nameAt(game, player)}’s peg`;
  if (isJoker(card)) return mine ? 'Play the joker' : `Play the joker with ${whose}`;
  if (game.pegs[player][peg] === START) return mine ? 'Bring a peg out' : `Bring out ${whose}`;
  const holes = steps.map(([p, j, to]) => distance(p, game.pegs[p][j], to, trackLength(game)));
  const how = card.startsWith('8') ? 'back 8' : holes.join(' and ');
  return mine || steps.length > 1 ? `Move ${how}` : `Move ${whose} ${how}`;
}

/** Who the chosen move would bump, in words. */
function consequence(game: GameView): string {
  let { pegs } = game;
  const bumped: string[] = [];
  for (const [player, peg, place] of selection.steps) {
    const done = apply(pegs, game.teams, player, peg, place);
    if (!done) break;
    pegs = done.pegs;
    for (const [q, , , to] of done.moves.slice(1)) {
      const who = q === game.me ? 'your peg' : nameAt(game, q);
      bumped.push(`${who} ${to === START ? 'back to start' : 'to the home entrance'}`);
    }
  }
  return bumped.length ? `This sends ${listOf(bumped)}.` : '';
}

// ---- Seats, names and links ----

function drawLobby() {
  const { you, table } = state;
  shownGame = null;
  const n = table.order.length;
  $('setup').hidden = !you.host;
  board.lastMove(null, table.teams);
  board.choices([], table.teams);
  board.show(
    table.order.map(() => Array<number>(PEGS).fill(START)),
    null,
  );
  if (you.host) {
    const change = (part: Partial<Table>) => act({ t: 'table', ...table, ...part });
    choicesRow(
      $('sizes'),
      [4, 6, 8].map((k) => ({
        label: String(k),
        on: k === n,
        go: () => change({ order: Array.from({ length: k }, (_, i) => i), teams: 2 }),
      })),
    );
    $('team-choice').hidden = n === 4;
    choicesRow($('team-kinds'), [
      { label: `Two teams of ${n / 2}`, on: table.teams === 2, go: () => change({ teams: 2 }) },
      { label: 'Teams of two', on: table.teams !== 2, go: () => change({ teams: n / 2 }) },
    ]);
    choicesRow($('share-kinds'), [
      { label: 'Any on your team', on: table.share, go: () => change({ share: true }) },
      { label: 'Your own first', on: !table.share, go: () => change({ share: false }) },
    ]);
  }
  const seated = table.order.includes(you.seat);
  const away = table.order.filter((s) => !state.seats[s].online).length;
  const rule = shareRule(table.share);
  if (you.host) {
    $('lobby-note').textContent =
      `${rule} Send each friend their own link. Matching symbols are teammates. Use Move up to change who sits where.`;
  } else if (seated) {
    $('lobby-note').textContent =
      `Matching symbols are teammates. ${rule} The host starts the game when everyone is here.`;
  } else {
    $('lobby-note').textContent =
      'This table has no seat for you right now. The host can add more players.';
  }
  drawPeople($('lobby-people'), true);
  $('start').hidden = !you.host;
  $button('start').disabled = !online || !!waiting;
  $('start').textContent = away ? `Start game (${away} not here yet)` : 'Start game';
}
interface Choice {
  label: string;
  on: boolean;
  go: () => void;
}

function choicesRow(box: HTMLElement, items: Choice[]): void {
  if (box.children.length !== items.length)
    box.replaceChildren(...items.map(() => makeButton('', '')));
  items.forEach((it, i) => {
    const b = box.children[i] as HTMLButtonElement;
    b.textContent = it.label;
    b.setAttribute('aria-pressed', String(it.on));
    b.disabled = !online || !!waiting;
    b.onclick = () => {
      if (!it.on) it.go();
    };
  });
}

/** One row per seat. Rows are kept between states so a name being typed is never disturbed. */
function drawPeople(box: HTMLElement, lobby: boolean): void {
  const { you } = state;
  const { order, teams } = state.game ?? state.table;
  box.classList.toggle('hosting', you.host);
  const key = JSON.stringify([order, teams, you.host, lobby]);
  if (box.dataset.key !== key) {
    box.dataset.key = key;
    box.replaceChildren(
      ...order.map((seat, p) => {
        const row = make('div', 'person');
        row.innerHTML = symbolAt(p, teams);
        const canName = you.host || seat === you.seat;
        row.append(canName ? nameInput(seat, p) : make('span', 'who'), make('span', 'state'));
        if (you.host) row.append(copyButton(seat), lobby ? moveUpButton(p) : newLinkButton(seat));
        return row;
      }),
    );
  }
  order.forEach((seat, p) => updatePerson(box.children[p], seat));
}

function updatePerson(row: Element, seat: number): void {
  const { online: here } = state.seats[seat];
  const input = row.querySelector('input');
  const who = row.querySelector('.who');
  if (who) who.textContent = seatName(seat);
  if (input && document.activeElement !== input) input.value = seatName(seat);

  const presence = row.querySelector('.state');
  if (presence) {
    presence.textContent = here ? 'Here' : 'Away';
    if (seat === state.you.seat) presence.textContent = 'You';
    presence.classList.toggle('here', here);
  }

  const copy = row.querySelector<HTMLButtonElement>('.copy');
  if (copy) copy.disabled = !state.links?.[seat];
  for (const button of row.querySelectorAll<HTMLButtonElement>('.up, .fresh'))
    button.disabled = !online || !!waiting;
}

function nameInput(seat: number, p: number): HTMLInputElement {
  const input = make('input');
  input.maxLength = 16;
  input.autocomplete = 'off';
  input.setAttribute(
    'aria-label',
    seat === state.you.seat ? 'Your name' : `Name of player ${p + 1}`,
  );
  input.addEventListener('blur', () => {
    const name = input.value.trim();
    if (name && name !== seatName(seat)) tell({ t: 'name', seat, name });
    else input.value = seatName(seat);
  });
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    input.blur();
  });
  return input;
}

const copyButton = (seat: number) => makeButton('copy', 'Copy link', () => void copyLink(seat));

function moveUpButton(p: number): HTMLButtonElement {
  const button = makeButton('up', 'Move up', () => {
    const order = [...state.table.order];
    [order[p - 1], order[p]] = [order[p], order[p - 1]];
    act({ t: 'table', ...state.table, order });
  });
  button.style.visibility = p ? '' : 'hidden'; // keeps the rows lined up
  return button;
}

function newLinkButton(seat: number): HTMLButtonElement {
  const button = makeButton('fresh', 'New link', () => {
    ask(
      `Replace ${seatName(seat)}’s link?`,
      'The old link stops working at once. You will need to send them the new one.',
      'Replace link',
      () => tell({ t: 'relink', seat }),
    );
  });
  button.style.visibility = seat ? '' : 'hidden';
  return button;
}

async function copyLink(seat: number): Promise<void> {
  const link = state.links?.[seat];
  if (!link) return;
  try {
    await navigator.clipboard.writeText(link);
    toast(
      seat === state.you.seat
        ? 'Your own link is copied. Use it on your other devices only.'
        : `Link for ${seatName(seat)} copied`,
    );
  } catch {
    ask('Copy this link', link, 'Done', () => {});
  }
}

function drawPlayersDialog() {
  const { game, you } = state;
  drawPeople($('dialog-people'), false);
  const playing = game?.phase === 'play';
  $('host-tools').hidden = !you.host || !game;
  $button('end').disabled = !online || !!waiting;
  $('end').textContent = playing ? 'End this game' : 'Change players or teams';
  const other = playing && game.current !== game.me;
  $('cover-any').hidden = !other;
  if (other)
    $('cover-any').textContent = `Play this turn for ${seatName(game.order[game.current])}`;
  $button('cover-any').disabled = !online || !!waiting;
}

function drawDecks() {
  const box = $('decks');
  if (!$dialog('deck-dialog').open) return;
  if (!box.children.length) {
    box.append(
      ...DECKS.map((id: DeckId) => {
        const b = makeButton('deck', '', () => tell({ t: 'deck', deck: id }));
        b.dataset.deck = id;
        const fan = make('span', 'fan');
        fan.innerHTML = backSvg(id) + faceSvg(id, 'AS') + faceSvg(id, 'KH');
        b.append(fan, make('span', '', THEMES[id].name));
        return b;
      }),
    );
  }
  for (const b of box.querySelectorAll<HTMLElement>('.deck'))
    b.setAttribute('aria-pressed', String(b.dataset.deck === state.you.deck));
}

function drawOver() {
  const { game, you } = state;
  const d = $dialog('over-dialog');
  if (!game?.result) {
    if (d.open) d.close();
    overSeen = null;
    return;
  }
  const { team } = game.result;
  const winners = game.order.map((_, p) => p).filter((p) => p % game.teams === team);
  // eslint-disable-next-line no-unsanitized/method -- only team symbols, joined together
  setHtml($('over-pegs'), winners.map((p) => symbolAt(p, game.teams)).join(''));
  if (winners.some((p) => p === game.me)) $('over-title').textContent = 'Your team wins!';
  else $('over-title').textContent = game.teams > 2 ? 'We have winners' : `${TEAM_NAMES[team]} win`;
  $('over-text').textContent =
    `${upper(listOf(winners.map((p) => nameAt(game, p))))} brought every peg home.${you.host ? '' : ' The host can start another game.'}`;
  $('over-again').hidden = !you.host;
  $button('over-again').disabled = !online || !!waiting;
  if (overSeen !== game.id) {
    overSeen = game.id;
    closeDialogs();
    d.showModal();
  }
}

// ---- Dialogs and buttons ----
let onYes: (() => void) | null = null;
function ask(title: string, text: string, yes: string, then: () => void): void {
  $('ask-title').textContent = title;
  $('ask-text').textContent = text;
  $('ask-yes').textContent = yes;
  onYes = then;
  if (!$dialog('ask-dialog').open) $dialog('ask-dialog').showModal();
}
$('ask-yes').addEventListener('click', () => {
  $dialog('ask-dialog').close();
  onYes?.();
});
$('ask-no').addEventListener('click', () => $dialog('ask-dialog').close());
const open = (id: string) => {
  if (!$dialog(id).open) $dialog(id).showModal();
};
$('open-guide').addEventListener('click', () => open('guide-dialog'));
$('open-deck').addEventListener('click', () => {
  open('deck-dialog');
  drawDecks();
});
$('open-players').addEventListener('click', () => open('players-dialog'));
$('go').addEventListener('click', go);
$('clear').addEventListener('click', () => {
  selection.start();
  if (!state.game) return;
  drawHand(state.game);
  drawChoices(state.game);
});
$('start').addEventListener('click', () => act({ t: 'start' }));
$('cover').addEventListener('click', () => act({ t: 'cover' }));
$('cover-any').addEventListener('click', () => {
  $dialog('players-dialog').close();
  act({ t: 'cover' });
});
$('end').addEventListener('click', () => {
  const back = () => {
    $dialog('players-dialog').close();
    act({ t: 'lobby' });
  };
  if (state.game?.phase === 'play')
    ask(
      'End this game?',
      'Everyone goes back to the table. This game can’t be picked up again.',
      'End game',
      back,
    );
  else back();
});
$('over-look').addEventListener('click', () => $dialog('over-dialog').close());
$('over-again').addEventListener('click', () => act({ t: 'start' }));
$('gate-again').addEventListener('click', () => location.reload());

// ---- Getting in ----
async function enter(): Promise<void> {
  const key = location.hash.slice(1);
  if (key) {
    for (let tries = 0; ; tries++) {
      try {
        const res = await fetch('/api/join', { method: 'POST', body: JSON.stringify({ key }) });
        history.replaceState(null, '', location.pathname); // keep the key out of the address bar
        if (!res.ok) {
          gate('That link does not work. Ask the host for a new one.');
          return;
        }
        break;
      } catch {
        gate('Can’t reach the game. Trying again.');
        await new Promise((done) => {
          setTimeout(done, Math.min(8000, 800 * 2 ** tries));
        });
      }
    }
  }
  if ((await checkAccess()) === 'no')
    gate('This is a private game. Open the link the host sent you.');
  else net.start();
}
window.addEventListener('hashchange', () => {
  if (location.hash.length > 1) location.reload();
});
void enter();
