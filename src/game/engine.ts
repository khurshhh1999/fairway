// Pure game engine for 6-card Golf. No side effects; all randomness flows through state.rngState.
import type {
  Action,
  Card,
  GameConfig,
  GameEvent,
  GameState,
  Player,
  Rank,
  Suit,
} from './types';
import { nextRandom, shuffle } from './rng';

export const RANKS: readonly Rank[] = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
export const SUITS: readonly Suit[] = ['S', 'H', 'D', 'C'];

// ---------- scoring helpers ----------

export function cardValue(rank: Rank): number {
  switch (rank) {
    case 'A':
      return 1;
    case '2':
      return -2;
    case 'J':
    case 'Q':
      return 10;
    case 'K':
      return 0;
    default:
      return Number(rank);
  }
}

/** true per column when both cards are face up and share a rank. */
export function columnPairs(grid: Card[]): boolean[] {
  const out: boolean[] = [];
  for (let c = 0; c < 3; c++) {
    const a = grid[c];
    const b = grid[c + 3];
    out.push(!!a && !!b && a.faceUp && b.faceUp && a.rank === b.rank);
  }
  return out;
}

/** Score a grid. Only face-up cards count unless revealAll. Matching columns score 0. */
export function scoreGrid(grid: Card[], revealAll = false): number {
  let total = 0;
  for (let c = 0; c < 3; c++) {
    const a = grid[c];
    const b = grid[c + 3];
    const aUp = !!a && (revealAll || a.faceUp);
    const bUp = !!b && (revealAll || b.faceUp);
    if (aUp && bUp && a.rank === b.rank) continue;
    if (aUp) total += cardValue(a.rank);
    if (bUp) total += cardValue(b.rank);
  }
  return total;
}

export function totalScore(p: Player): number {
  return p.holeScores.reduce((s, v) => s + v, 0);
}

export function faceDownCount(grid: Card[]): number {
  return grid.reduce((n, c) => n + (c.faceUp ? 0 : 1), 0);
}

export function isHumanTurn(state: GameState): boolean {
  if (state.phase === 'setup') return state.players.some((p, i) => p.isHuman && state.setupFlips[i] < 2);
  if (state.phase === 'draw' || state.phase === 'holding' || state.phase === 'flip') {
    return Boolean(state.players[state.current]?.isHuman);
  }
  return false;
}

/** Indices of the player(s) with the lowest total score. */
export function winnerIndices(state: GameState): number[] {
  const totals = state.players.map(totalScore);
  const best = Math.min(...totals);
  return totals.map((t, i) => (t === best ? i : -1)).filter((i) => i >= 0);
}

// ---------- setup ----------

function freshDeck(): Card[] {
  const deck: Card[] = [];
  for (const s of SUITS) for (const r of RANKS) deck.push({ id: `${r}${s}`, rank: r, suit: s, faceUp: false });
  return deck;
}

function dealHole(
  config: GameConfig,
  players: Player[],
  dealer: number,
  hole: number,
  rngState: number,
): GameState {
  const [shuffled, rs] = shuffle(freshDeck(), rngState);
  const deck = shuffled;
  const n = players.length;
  const grids: Card[][] = players.map(() => []);
  for (let k = 0; k < 6; k++) {
    for (let i = 0; i < n; i++) {
      grids[(dealer + 1 + i) % n].push(deck.pop()!);
    }
  }
  const up = deck.pop()!;
  return {
    config,
    players: players.map((p, i) => ({ ...p, grid: grids[i], holeScores: [...p.holeScores] })),
    deck,
    discard: [{ ...up, faceUp: true }],
    current: (dealer + 1) % n,
    dealer,
    phase: 'setup',
    held: null,
    closer: null,
    finalTurnsLeft: null,
    hole,
    setupFlips: players.map(() => 0),
    lastEvent: { kind: 'deal', hole },
    rngState: rs,
  };
}

export function createGame(config: GameConfig): GameState {
  const seed = (config.seed ?? Date.now()) >>> 0;
  const extra = config.extraHumans ?? [];
  const players: Player[] = [
    { id: 'p0', name: config.humanName, isHuman: true, grid: [], holeScores: [] },
    ...extra.map((name, i) => ({ id: `p${i + 1}`, name, isHuman: true, grid: [] as Card[], holeScores: [] as number[] })),
    ...config.opponents.map((o, i) => ({
      id: `p${extra.length + i + 1}`,
      name: o.name,
      isHuman: false,
      difficulty: o.difficulty,
      grid: [] as Card[],
      holeScores: [] as number[],
    })),
  ];
  // Solo: the dealer is the last seat, so you act first on hole 1. Pass-and-play: the first dealer is drawn
  // at random (unless a seed pins the game), so the same person doesn't open every round.
  const dealer = extra.length > 0 && config.seed === undefined ? Math.floor(nextRandom(seed ^ 0x9e3779b9)[0] * players.length) : players.length - 1;
  return dealHole(config, players, dealer, 1, seed);
}

// ---------- legality ----------

function validIndex(i: unknown): i is number {
  return typeof i === 'number' && Number.isInteger(i) && i >= 0 && i < 6;
}

export function legalActions(state: GameState): Action[] {
  const out: Action[] = [];
  const cur = state.players[state.current];
  switch (state.phase) {
    case 'setup':
      state.players.forEach((p, pi) => {
        if (state.setupFlips[pi] >= 2) return;
        p.grid.forEach((c, index) => {
          if (!c.faceUp) out.push({ type: 'SETUP_FLIP', player: pi, index });
        });
      });
      break;
    case 'draw':
      if (state.deck.length > 0 || state.discard.length > 1) out.push({ type: 'DRAW_DECK' });
      if (state.discard.length > 0) out.push({ type: 'DRAW_DISCARD' });
      break;
    case 'holding':
      for (let i = 0; i < 6; i++) out.push({ type: 'SWAP', index: i });
      if (state.held?.from === 'deck') out.push({ type: 'DISCARD_HELD' });
      break;
    case 'flip':
      cur.grid.forEach((c, index) => {
        if (!c.faceUp) out.push({ type: 'FLIP', index });
      });
      break;
    case 'hole-over':
      out.push({ type: 'NEXT_HOLE' });
      break;
    case 'game-over':
      break;
  }
  return out;
}

// ---------- reducer ----------

function cloneState(state: GameState): GameState {
  return {
    ...state,
    players: state.players.map((p) => ({
      ...p,
      grid: p.grid.map((c) => ({ ...c })),
      holeScores: [...p.holeScores],
    })),
    deck: state.deck.map((c) => ({ ...c })),
    discard: state.discard.map((c) => ({ ...c })),
    held: state.held ? { ...state.held, card: { ...state.held.card } } : null,
    setupFlips: [...state.setupFlips],
  };
}

function endHole(s: GameState): void {
  const scores: number[] = [];
  for (const p of s.players) {
    p.grid = p.grid.map((c) => ({ ...c, faceUp: true }));
    const sc = scoreGrid(p.grid, true);
    p.holeScores.push(sc);
    scores.push(sc);
  }
  s.phase = 'hole-over';
  s.held = null;
  s.finalTurnsLeft = 0;
  s.lastEvent = { kind: 'hole-end', scores };
}

/** Called after the current player's turn finishes; handles closing, final turns and hole end. */
function endTurn(s: GameState, ev: GameEvent): void {
  const n = s.players.length;
  const p = s.current;
  s.held = null;
  s.lastEvent = ev;
  if (s.closer === null) {
    if (faceDownCount(s.players[p].grid) === 0) {
      s.closer = p;
      s.finalTurnsLeft = n - 1;
      s.lastEvent = { kind: 'close', player: p };
      if (s.finalTurnsLeft <= 0) {
        endHole(s);
        return;
      }
    }
  } else {
    s.finalTurnsLeft = (s.finalTurnsLeft ?? 1) - 1;
    if (s.finalTurnsLeft <= 0) {
      endHole(s);
      return;
    }
  }
  s.current = (p + 1) % n;
  s.phase = 'draw';
}

export function reduce(state: GameState, action: Action): GameState {
  if (!action || typeof action !== 'object') return state;
  const n = state.players.length;
  switch (action.type) {
    case 'SETUP_FLIP': {
      if (state.phase !== 'setup') return state;
      const pi = action.player;
      if (typeof pi !== 'number' || pi < 0 || pi >= n || !validIndex(action.index)) return state;
      if (state.setupFlips[pi] >= 2) return state;
      if (state.players[pi].grid[action.index].faceUp) return state;
      const s = cloneState(state);
      s.players[pi].grid[action.index].faceUp = true;
      s.setupFlips[pi] += 1;
      s.lastEvent = { kind: 'setup-flip', player: pi, index: action.index };
      if (s.setupFlips.every((f) => f >= 2)) {
        s.phase = 'draw';
        s.current = (s.dealer + 1) % n;
      }
      return s;
    }
    case 'DRAW_DECK': {
      if (state.phase !== 'draw' || state.held) return state;
      if (state.deck.length === 0 && state.discard.length <= 1) return state;
      const s = cloneState(state);
      let reshuffled = false;
      if (s.deck.length === 0) {
        const top = s.discard[s.discard.length - 1];
        const rest = s.discard.slice(0, -1).map((c) => ({ ...c, faceUp: false }));
        const [sh, rs] = shuffle(rest, s.rngState);
        s.deck = sh;
        s.rngState = rs;
        s.discard = [top];
        reshuffled = true;
      }
      const card = { ...s.deck.pop()!, faceUp: true };
      s.held = { card, from: 'deck' };
      s.phase = 'holding';
      s.lastEvent = reshuffled
        ? { kind: 'reshuffle' }
        : { kind: 'draw', player: s.current, from: 'deck', cardId: card.id };
      return s;
    }
    case 'DRAW_DISCARD': {
      if (state.phase !== 'draw' || state.held || state.discard.length === 0) return state;
      const s = cloneState(state);
      const card = { ...s.discard.pop()!, faceUp: true };
      s.held = { card, from: 'discard' };
      s.phase = 'holding';
      s.lastEvent = { kind: 'draw', player: s.current, from: 'discard', cardId: card.id };
      return s;
    }
    case 'SWAP': {
      if (state.phase !== 'holding' || !state.held || !validIndex(action.index)) return state;
      const s = cloneState(state);
      const grid = s.players[s.current].grid;
      const out = { ...grid[action.index], faceUp: true };
      const inCard = { ...s.held!.card, faceUp: true };
      grid[action.index] = inCard;
      s.discard.push(out);
      endTurn(s, { kind: 'swap', player: s.current, index: action.index, inId: inCard.id, outId: out.id });
      return s;
    }
    case 'DISCARD_HELD': {
      if (state.phase !== 'holding' || !state.held || state.held.from !== 'deck') return state;
      const s = cloneState(state);
      const card = { ...s.held!.card, faceUp: true };
      s.discard.push(card);
      s.held = null;
      const ev: GameEvent = { kind: 'discard', player: s.current, cardId: card.id };
      if (faceDownCount(s.players[s.current].grid) === 0) {
        endTurn(s, ev);
      } else {
        s.phase = 'flip';
        s.lastEvent = ev;
      }
      return s;
    }
    case 'FLIP': {
      if (state.phase !== 'flip' || !validIndex(action.index)) return state;
      if (state.players[state.current].grid[action.index].faceUp) return state;
      const s = cloneState(state);
      s.players[s.current].grid[action.index].faceUp = true;
      endTurn(s, { kind: 'flip', player: s.current, index: action.index });
      return s;
    }
    case 'NEXT_HOLE': {
      if (state.phase !== 'hole-over') return state;
      if (state.hole >= state.config.holes) {
        const s = cloneState(state);
        s.phase = 'game-over';
        const last = s.players.map((p) => p.holeScores[p.holeScores.length - 1] ?? 0);
        s.lastEvent = { kind: 'hole-end', scores: last };
        return s;
      }
      const dealer = (state.dealer + 1) % n;
      return dealHole(state.config, state.players, dealer, state.hole + 1, state.rngState);
    }
    default:
      return state;
  }
}
