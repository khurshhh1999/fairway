// AI opponents and the in-game coach for 6-card Golf.
import type { Action, Advice, Card, Difficulty, GameState, Rank } from './types';
import { RANKS, cardValue, faceDownCount, legalActions, scoreGrid } from './engine';

type Rng = () => number;

interface Decision {
  action: Action;
  reason: string;
}

// ---------- knowledge / evaluation ----------

interface Knowledge {
  prob: Record<Rank, number>; // probability an unknown card has this rank
  ev: number; // expected value of an unknown card
}

/** Distribution of unseen cards, from the point of view of anyone at the table (public info only). */
function knowledge(state: GameState): Knowledge {
  const remaining = {} as Record<Rank, number>;
  for (const r of RANKS) remaining[r] = 4;
  const see = (c: Card) => {
    remaining[c.rank] = Math.max(0, remaining[c.rank] - 1);
  };
  for (const p of state.players) for (const c of p.grid) if (c.faceUp) see(c);
  for (const c of state.discard) see(c);
  if (state.held) see(state.held.card);
  const total = RANKS.reduce((s, r) => s + remaining[r], 0);
  const prob = {} as Record<Rank, number>;
  let ev = 0;
  for (const r of RANKS) {
    prob[r] = total > 0 ? remaining[r] / total : 1 / 13;
    ev += prob[r] * cardValue(r);
  }
  return { prob, ev };
}

function columnExpected(a: Card, b: Card, k: Knowledge): number {
  if (a.faceUp && b.faceUp) return a.rank === b.rank ? 0 : cardValue(a.rank) + cardValue(b.rank);
  if (a.faceUp || b.faceUp) {
    const x = a.faceUp ? a : b;
    const v = cardValue(x.rank);
    // If the unknown partner matches, the column scores 0 instead of v + v.
    return v + k.ev - 2 * v * k.prob[x.rank];
  }
  return 2 * k.ev;
}

/** Expected final score of a grid, treating face-down cards as random unseen cards. */
function evalGrid(grid: Card[], k: Knowledge): number {
  let s = 0;
  for (let c = 0; c < 3; c++) s += columnExpected(grid[c], grid[c + 3], k);
  return s;
}

function withCard(grid: Card[], index: number, card: Card): Card[] {
  const g = grid.slice();
  g[index] = { ...card, faceUp: true };
  return g;
}

function bestSwapEval(grid: Card[], card: Card, k: Knowledge): { index: number; value: number } {
  let best = { index: 0, value: Infinity };
  for (let i = 0; i < 6; i++) {
    const v = evalGrid(withCard(grid, i, card), k);
    if (v < best.value) best = { index: i, value: v };
  }
  return best;
}

/** Index of the player who will act next (null if nobody acts again this hole). */
function nextActor(state: GameState): number | null {
  if (state.finalTurnsLeft !== null && state.finalTurnsLeft <= 1) return null;
  const n = state.players.length;
  const nx = (state.current + 1) % n;
  if (state.closer === nx) return null;
  return nx;
}

/** How much a card sitting on top of the discard would help the next opponent. */
function givePenalty(state: GameState, card: Card, k: Knowledge): number {
  const nx = nextActor(state);
  if (nx === null) return 0;
  const g = state.players[nx].grid;
  const gain = evalGrid(g, k) - bestSwapEval(g, card, k).value;
  return Math.max(0, gain) * 0.4;
}

/**
 * Adjustment for a move that would turn the player's last card (closing the hole).
 * Negative = good to close. Only matters if nobody has closed yet.
 */
function closeAdj(state: GameState, p: number, myScore: number, k: Knowledge, slack = 3): number {
  if (state.closer !== null) return 0;
  let oppBest = Infinity;
  state.players.forEach((op, i) => {
    if (i !== p) oppBest = Math.min(oppBest, evalGrid(op.grid, k) - slack);
  });
  if (myScore < oppBest) return -1;
  return myScore - oppBest + 4;
}

function isAhead(state: GameState, p: number, myScore: number, k: Knowledge): boolean {
  return closeAdj(state, p, myScore, k) < 0;
}

// ---------- language helpers ----------

function rankName(r: Rank): string {
  switch (r) {
    case 'A':
      return 'Ace';
    case 'J':
      return 'Jack';
    case 'Q':
      return 'Queen';
    case 'K':
      return 'King';
    default:
      return r;
  }
}

function theCard(r: Rank): string {
  return `the ${rankName(r)}`;
}

function pts(v: number): string {
  return `${v} point${Math.abs(v) === 1 ? '' : 's'}`;
}

const COLS = ['left', 'middle', 'right'];
function slotName(i: number): string {
  return `${i < 3 ? 'top' : 'bottom'} ${COLS[i % 3]}`;
}

function partnerOf(i: number): number {
  return i < 3 ? i + 3 : i - 3;
}

function slotDesc(grid: Card[], i: number): string {
  const c = grid[i];
  return c.faceUp ? `your face-up ${rankName(c.rank)}` : `your face-down card (${slotName(i)})`;
}

/** Plain-English "why" for putting `card` into slot i. */
function swapWhy(grid: Card[], i: number, card: Card, k: Knowledge): string {
  const partner = grid[partnerOf(i)];
  const old = grid[i];
  if (partner.faceUp && partner.rank === card.rank && card.rank !== '2' && !(old.faceUp && old.rank === card.rank)) {
    return `it matches your ${rankName(partner.rank)} in the ${COLS[i % 3]} column, and a matching column scores 0`;
  }
  if (card.rank === '2') return '2s are worth -2, the best card in the game';
  if (card.rank === 'K') return 'Kings are worth 0, the next best thing to a 2';
  const v = cardValue(card.rank);
  if (old.faceUp) return `at ${pts(v)} it beats your ${rankName(old.rank)} (${pts(cardValue(old.rank))})`;
  return `at ${pts(v)} it's better than an unknown card, which averages about ${k.ev.toFixed(1)}`;
}

function closeNote(): string {
  return ' This turns your last card, so you close the hole while you look to be ahead; everyone else gets one final turn.';
}

// ---------- pro / club decision making ----------

function randomOf<T>(arr: T[], rng: Rng): T {
  return arr[Math.floor(rng() * arr.length) % arr.length];
}

function setupDecision(state: GameState, p: number, rng: Rng): Decision {
  const grid = state.players[p].grid;
  const up = grid.map((c, i) => (c.faceUp ? i : -1)).filter((i) => i >= 0);
  if (up.length === 1 && !grid[partnerOf(up[0])].faceUp) {
    const target = partnerOf(up[0]);
    return {
      action: { type: 'SETUP_FLIP', player: p, index: target },
      reason: `Flip the card ${target < 3 ? 'above' : 'below'} your ${rankName(grid[up[0]].rank)}. Seeing a whole column tells you right away if you have a pair (pairs score 0) or a column to fix.`,
    };
  }
  const down = grid.map((c, i) => (c.faceUp ? -1 : i)).filter((i) => i >= 0);
  const topDown = down.filter((i) => i < 3);
  const index = randomOf(topDown.length ? topDown : down, rng);
  return {
    action: { type: 'SETUP_FLIP', player: p, index },
    reason:
      'Flip any card to start. Then flip the card in the same column, so you can spot pair chances early (a matching column scores 0).',
  };
}

function drawDecision(state: GameState, p: number, rng: Rng, noise: number): Decision {
  const k = knowledge(state);
  const grid = state.players[p].grid;
  const cur = evalGrid(grid, k);
  const jitter = () => (noise ? (rng() - 0.5) * noise : 0);
  const canDeck = state.deck.length > 0 || state.discard.length > 1;
  const top = state.discard[state.discard.length - 1];
  if (!top) return { action: { type: 'DRAW_DECK' }, reason: 'Draw from the deck: the discard pile is empty.' };

  // Option A: take the discard and place it in its best slot.
  let bestIdx = 0;
  let bestVal = Infinity;
  for (let i = 0; i < 6; i++) {
    const g = withCard(grid, i, top);
    let v = evalGrid(g, k) + givePenalty(state, grid[i], k);
    if (faceDownCount(g) === 0) v += closeAdj(state, p, scoreGrid(g, true), k);
    v += jitter();
    if (v < bestVal) {
      bestVal = v;
      bestIdx = i;
    }
  }
  const discGain = cur - bestVal;

  // Option B: expected gain of a blind draw (each unseen rank, placed optimally or thrown away).
  let deckGain = 0;
  for (const r of RANKS) {
    if (k.prob[r] === 0) continue;
    const c: Card = { id: 'x', rank: r, suit: 'S', faceUp: true };
    deckGain += k.prob[r] * Math.max(0, cur - bestSwapEval(grid, c, k).value);
  }
  deckGain += jitter();

  if (!canDeck || (discGain > 0 && discGain >= deckGain)) {
    const g = withCard(grid, bestIdx, top);
    let reason = `Take ${theCard(top.rank)} from the discard: ${swapWhy(grid, bestIdx, top, k)}. Swap it for ${slotDesc(grid, bestIdx)}.`;
    if (faceDownCount(g) === 0 && state.closer === null) reason += closeNote();
    return { action: { type: 'DRAW_DISCARD' }, reason };
  }
  const why =
    discGain > 0
      ? `${theCard(top.rank)} on the discard would only help a little`
      : `${theCard(top.rank)} on the discard wouldn't improve your grid`;
  return {
    action: { type: 'DRAW_DECK' },
    reason: `Draw from the deck: ${why}. A fresh card could be a 2, a King or a pair, and you can always throw it away if it's bad.`,
  };
}

function holdingDecision(state: GameState, p: number, rng: Rng, noise: number): Decision {
  const k = knowledge(state);
  const grid = state.players[p].grid;
  const held = state.held!;
  const cur = evalGrid(grid, k);
  const jitter = () => (noise ? (rng() - 0.5) * noise : 0);

  let bestIdx = -1; // -1 = discard
  let bestVal = Infinity;
  let bestCloses = false;
  for (let i = 0; i < 6; i++) {
    const g = withCard(grid, i, held.card);
    let v = evalGrid(g, k) + givePenalty(state, grid[i], k);
    const closes = faceDownCount(g) === 0;
    if (closes) v += closeAdj(state, p, scoreGrid(g, true), k);
    v += jitter();
    if (v < bestVal) {
      bestVal = v;
      bestIdx = i;
      bestCloses = closes;
    }
  }
  let discardVal = Infinity;
  let discardCloses = false;
  if (held.from === 'deck') {
    discardVal = cur + givePenalty(state, held.card, k);
    if (faceDownCount(grid) === 1) {
      discardCloses = true;
      discardVal += closeAdj(state, p, cur, k);
    }
    discardVal += jitter();
  }

  const hc = held.card;
  if (discardVal <= bestVal) {
    let reason: string;
    const v = cardValue(hc.rank);
    if (discardCloses && state.closer === null && isAhead(state, p, cur, k)) {
      reason = `Discard ${theCard(hc.rank)} and flip your last card: you look to be ahead, so closing the hole now is a good bet.`;
    } else if (bestCloses || (faceDownCount(grid) === 1 && state.closer === null)) {
      reason = `Discard ${theCard(hc.rank)}. Using it would leave your grid worse off, and flipping later keeps your options open.`;
    } else {
      reason = `Discard ${theCard(hc.rank)}: at ${pts(v)} it wouldn't improve anything in your grid. Then flip one of your face-down cards.`;
    }
    return { action: { type: 'DISCARD_HELD' }, reason };
  }
  let reason = `Swap ${theCard(hc.rank)} for ${slotDesc(grid, bestIdx)}: ${swapWhy(grid, bestIdx, hc, k)}.`;
  if (bestCloses && state.closer === null) reason += closeNote();
  else if (state.closer !== null) reason += ' This is your final turn, so lock in the lowest score you can.';
  return { action: { type: 'SWAP', index: bestIdx }, reason };
}

function flipDecision(state: GameState, p: number, rng: Rng): Decision {
  const grid = state.players[p].grid;
  const down = grid.map((c, i) => (c.faceUp ? -1 : i)).filter((i) => i >= 0);
  if (down.length === 1) {
    return {
      action: { type: 'FLIP', index: down[0] },
      reason:
        state.closer === null
          ? 'Flip your last face-down card. It closes the hole, and everyone else gets one final turn.'
          : 'Flip your last face-down card. It was coming face up at the end of the hole anyway.',
    };
  }
  // Prefer a card whose partner is a face-up high card: a hit makes a pair, and you learn which column needs work.
  let best = -1;
  let bestScore = -Infinity;
  for (const i of down) {
    const partner = grid[partnerOf(i)];
    const s = partner.faceUp ? cardValue(partner.rank) + 1 : 0;
    const sc = s + rng() * 0.01;
    if (sc > bestScore) {
      bestScore = sc;
      best = i;
    }
  }
  const partner = grid[partnerOf(best)];
  const reason = partner.faceUp
    ? `Flip the card ${best < 3 ? 'above' : 'below'} your ${rankName(partner.rank)}: if it's another ${rankName(partner.rank)}, that column scores 0, and if not you'll know which column to fix.`
    : `Flip the face-down card in the ${slotName(best)}: more information means better swaps on later turns.`;
  return { action: { type: 'FLIP', index: best }, reason };
}

function smartDecision(state: GameState, p: number, rng: Rng, noise: number): Decision | null {
  switch (state.phase) {
    case 'setup':
      return state.setupFlips[p] < 2 ? setupDecision(state, p, rng) : null;
    case 'draw':
      return drawDecision(state, p, rng, noise);
    case 'holding':
      return holdingDecision(state, p, rng, noise);
    case 'flip':
      return flipDecision(state, p, rng);
    case 'hole-over':
      return { action: { type: 'NEXT_HOLE' }, reason: 'Tee up the next hole.' };
    default:
      return null;
  }
}

// ---------- rookie ----------

function rookieAction(state: GameState, p: number, rng: Rng): Action | null {
  const grid = state.players[p].grid;
  const down = grid.map((c, i) => (c.faceUp ? -1 : i)).filter((i) => i >= 0);
  switch (state.phase) {
    case 'setup':
      return down.length ? { type: 'SETUP_FLIP', player: p, index: randomOf(down, rng) } : null;
    case 'draw': {
      const top = state.discard[state.discard.length - 1];
      if (top && cardValue(top.rank) <= 4) return { type: 'DRAW_DISCARD' };
      return { type: 'DRAW_DECK' };
    }
    case 'holding': {
      const held = state.held!;
      const hv = cardValue(held.card.rank);
      let hi = -1;
      let hiV = -Infinity;
      grid.forEach((c, i) => {
        if (c.faceUp && cardValue(c.rank) > hiV) {
          hiV = cardValue(c.rank);
          hi = i;
        }
      });
      if (hi >= 0 && hv < hiV) return { type: 'SWAP', index: hi };
      if (hv <= 5 && down.length) return { type: 'SWAP', index: randomOf(down, rng) };
      if (held.from === 'deck') return { type: 'DISCARD_HELD' };
      return { type: 'SWAP', index: down.length ? randomOf(down, rng) : Math.max(0, hi) };
    }
    case 'flip':
      return down.length ? { type: 'FLIP', index: randomOf(down, rng) } : null;
    case 'hole-over':
      return { type: 'NEXT_HOLE' };
    default:
      return null;
  }
}

// ---------- public API ----------

function sameAction(a: Action, b: Action): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

function legalFor(state: GameState, p: number): Action[] {
  const all = legalActions(state);
  if (state.phase === 'setup') return all.filter((a) => a.type === 'SETUP_FLIP' && a.player === p);
  return all;
}

const RANDOM_RATE: Record<Difficulty, number> = { rookie: 0.35, club: 0.1, pro: 0 };
const NOISE: Record<Difficulty, number> = { rookie: 0, club: 3, pro: 0 };

/**
 * Pick an action for player i. Always returns a legal action when one exists for that player
 * (in setup, a SETUP_FLIP for that player). If the player has nothing legal to do (not their turn,
 * game over), returns the first legal action overall, or NEXT_HOLE as a harmless no-op.
 */
export function chooseAction(state: GameState, playerIndex: number, rng: Rng = Math.random): Action {
  const legal = legalFor(state, playerIndex);
  if (legal.length === 0) return legalActions(state)[0] ?? { type: 'NEXT_HOLE' };
  const diff: Difficulty = state.players[playerIndex]?.difficulty ?? 'pro';

  let action: Action | null = null;
  if (rng() < RANDOM_RATE[diff]) {
    action = randomOf(legal, rng);
  } else if (diff === 'rookie') {
    action = rookieAction(state, playerIndex, rng);
  } else {
    action = smartDecision(state, playerIndex, rng, NOISE[diff])?.action ?? null;
  }
  if (action && legal.some((a) => sameAction(a, action!))) return action;
  return legal[0];
}

/** Best move for the human in `seat` (default player 0) in the current phase, with a teaching reason. */
export function adviseHuman(state: GameState, seat = 0): Advice | null {
  const human = state.players[seat];
  if (!human || !human.isHuman) return null;
  if (state.phase === 'setup') {
    if (state.setupFlips[seat] >= 2) return null;
  } else if (state.phase === 'draw' || state.phase === 'holding' || state.phase === 'flip') {
    if (state.current !== seat) return null;
  } else {
    return null;
  }
  const d = smartDecision(state, seat, () => 0.5, 0);
  if (!d) return null;
  const legal = legalFor(state, seat);
  if (!legal.some((a) => sameAction(a, d.action))) return null;
  return { action: d.action, reason: d.reason };
}
