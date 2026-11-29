import { describe, expect, it } from 'vitest';
import type { Card, GameConfig, GameState, Rank } from './types';
import {
  cardValue,
  columnPairs,
  createGame,
  faceDownCount,
  isHumanTurn,
  legalActions,
  reduce,
  scoreGrid,
  totalScore,
  winnerIndices,
} from './engine';

const config: GameConfig = {
  humanName: 'You',
  opponents: [
    { name: 'A', difficulty: 'pro' },
    { name: 'B', difficulty: 'club' },
  ],
  holes: 2,
  seed: 42,
};

let uid = 0;
function card(rank: Rank, faceUp = true): Card {
  return { id: `${rank}T${uid++}`, rank, suit: 'S', faceUp };
}
function grid(ranks: Rank[], faceUp = true): Card[] {
  return ranks.map((r) => card(r, faceUp));
}

function finishSetup(s: GameState): GameState {
  for (let p = 0; p < s.players.length; p++) {
    s = reduce(s, { type: 'SETUP_FLIP', player: p, index: 0 });
    s = reduce(s, { type: 'SETUP_FLIP', player: p, index: 3 });
  }
  return s;
}

describe('scoring', () => {
  it('card values', () => {
    expect(cardValue('A')).toBe(1);
    expect(cardValue('2')).toBe(-2);
    expect(cardValue('7')).toBe(7);
    expect(cardValue('10')).toBe(10);
    expect(cardValue('J')).toBe(10);
    expect(cardValue('Q')).toBe(10);
    expect(cardValue('K')).toBe(0);
  });

  it('pairs in a column score 0', () => {
    const g = grid(['9', '5', 'K', '9', '6', 'Q']);
    expect(columnPairs(g)).toEqual([true, false, false]);
    expect(scoreGrid(g)).toBe(0 + 11 + 10);
  });

  it('pair of 2s scores 0 and single 2s are -2', () => {
    expect(scoreGrid(grid(['2', '2', 'K', '2', '3', 'K']))).toBe(0 + 1 + 0);
  });

  it('kings are zero and king pairs are zero', () => {
    expect(scoreGrid(grid(['K', 'K', 'K', 'K', 'K', 'A']))).toBe(1);
  });

  it('only counts face-up cards unless revealAll', () => {
    const g = grid(['9', '5', 'K', '9', '6', 'Q']);
    g[3].faceUp = false;
    g[5].faceUp = false;
    expect(columnPairs(g)).toEqual([false, false, false]);
    expect(scoreGrid(g)).toBe(9 + 11 + 0);
    expect(scoreGrid(g, true)).toBe(21);
    expect(faceDownCount(g)).toBe(2);
  });

  it('totals and winners', () => {
    const s = createGame(config);
    s.players[0].holeScores = [3, 4];
    s.players[1].holeScores = [10, -3];
    s.players[2].holeScores = [9, 9];
    expect(totalScore(s.players[0])).toBe(7);
    expect(winnerIndices(s)).toEqual([0, 1]);
  });
});

describe('deal and setup', () => {
  it('deals a full unique deck deterministically', () => {
    const s = createGame(config);
    const ids = [...s.deck, ...s.discard, ...s.players.flatMap((p) => p.grid)].map((c) => c.id);
    expect(ids.length).toBe(52);
    expect(new Set(ids).size).toBe(52);
    expect(s.players.every((p) => p.grid.length === 6 && faceDownCount(p.grid) === 6)).toBe(true);
    expect(s.discard[0].faceUp).toBe(true);
    expect(s.phase).toBe('setup');
    expect(s.lastEvent).toEqual({ kind: 'deal', hole: 1 });
    expect(createGame(config)).toEqual(s);
  });

  it('each player flips exactly 2, then play starts left of dealer', () => {
    let s = createGame(config);
    expect(isHumanTurn(s)).toBe(true);
    s = reduce(s, { type: 'SETUP_FLIP', player: 0, index: 1 });
    s = reduce(s, { type: 'SETUP_FLIP', player: 0, index: 4 });
    expect(isHumanTurn(s)).toBe(false);
    const before = s;
    expect(reduce(s, { type: 'SETUP_FLIP', player: 0, index: 2 })).toBe(before);
    expect(legalActions(s).every((a) => a.type === 'SETUP_FLIP' && a.player !== 0)).toBe(true);
    s = reduce(s, { type: 'SETUP_FLIP', player: 1, index: 0 });
    s = reduce(s, { type: 'SETUP_FLIP', player: 2, index: 0 });
    s = reduce(s, { type: 'SETUP_FLIP', player: 1, index: 1 });
    expect(s.phase).toBe('setup');
    s = reduce(s, { type: 'SETUP_FLIP', player: 2, index: 1 });
    expect(s.phase).toBe('draw');
    expect(s.current).toBe((s.dealer + 1) % 3);
    expect(s.current).toBe(0);
    expect(s.setupFlips).toEqual([2, 2, 2]);
  });
});

describe('turns', () => {
  it('discard draw must swap', () => {
    let s = finishSetup(createGame(config));
    const top = s.discard[s.discard.length - 1];
    s = reduce(s, { type: 'DRAW_DISCARD' });
    expect(s.phase).toBe('holding');
    expect(s.held?.card.id).toBe(top.id);
    expect(reduce(s, { type: 'DISCARD_HELD' })).toBe(s);
    expect(legalActions(s).some((a) => a.type === 'DISCARD_HELD')).toBe(false);
    const replaced = s.players[0].grid[2];
    s = reduce(s, { type: 'SWAP', index: 2 });
    expect(s.players[0].grid[2].id).toBe(top.id);
    expect(s.players[0].grid[2].faceUp).toBe(true);
    const newTop = s.discard[s.discard.length - 1];
    expect(newTop.id).toBe(replaced.id);
    expect(newTop.faceUp).toBe(true);
    expect(s.current).toBe(1);
    expect(s.phase).toBe('draw');
    expect(s.lastEvent).toEqual({ kind: 'swap', player: 0, index: 2, inId: top.id, outId: replaced.id });
  });

  it('deck draw then discard requires a flip', () => {
    let s = finishSetup(createGame(config));
    const deckTop = s.deck[s.deck.length - 1];
    s = reduce(s, { type: 'DRAW_DECK' });
    expect(s.held).toEqual({ card: { ...deckTop, faceUp: true }, from: 'deck' });
    expect(s.lastEvent).toEqual({ kind: 'draw', player: 0, from: 'deck', cardId: deckTop.id });
    s = reduce(s, { type: 'DISCARD_HELD' });
    expect(s.phase).toBe('flip');
    expect(s.discard[s.discard.length - 1].id).toBe(deckTop.id);
    expect(reduce(s, { type: 'FLIP', index: 0 })).toBe(s); // already face up
    expect(legalActions(s).map((a) => (a.type === 'FLIP' ? a.index : -1))).toEqual([1, 2, 4, 5]);
    s = reduce(s, { type: 'FLIP', index: 5 });
    expect(s.players[0].grid[5].faceUp).toBe(true);
    expect(s.current).toBe(1);
    expect(s.lastEvent).toEqual({ kind: 'flip', player: 0, index: 5 });
  });

  it('illegal actions return the same state object', () => {
    const s0 = createGame(config);
    expect(reduce(s0, { type: 'DRAW_DECK' })).toBe(s0);
    expect(reduce(s0, { type: 'NEXT_HOLE' })).toBe(s0);
    expect(reduce(s0, { type: 'SETUP_FLIP', player: 7, index: 0 })).toBe(s0);
    expect(reduce(s0, { type: 'SETUP_FLIP', player: 0, index: 6 })).toBe(s0);
    const s = finishSetup(s0);
    expect(reduce(s, { type: 'SWAP', index: 0 })).toBe(s);
    expect(reduce(s, { type: 'FLIP', index: 1 })).toBe(s);
    const h = reduce(s, { type: 'DRAW_DECK' });
    expect(reduce(h, { type: 'DRAW_DISCARD' })).toBe(h);
    expect(reduce(h, { type: 'SWAP', index: -1 })).toBe(h);
  });

  it('reduce does not mutate its input', () => {
    const s = finishSetup(createGame(config));
    const snap = JSON.stringify(s);
    reduce(reduce(s, { type: 'DRAW_DECK' }), { type: 'SWAP', index: 1 });
    expect(JSON.stringify(s)).toBe(snap);
  });

  it('reshuffles the discard (except the top) when the deck is empty', () => {
    let s = finishSetup(createGame(config));
    s = { ...s, discard: [...s.discard, ...s.deck.map((c) => ({ ...c, faceUp: true }))], deck: [] };
    const top = s.discard[s.discard.length - 1];
    const count = s.discard.length;
    s = reduce(s, { type: 'DRAW_DECK' });
    expect(s.lastEvent).toEqual({ kind: 'reshuffle' });
    expect(s.discard).toEqual([top]);
    expect(s.deck.length).toBe(count - 2);
    expect(s.deck.every((c) => !c.faceUp)).toBe(true);
    expect(s.held?.from).toBe('deck');
  });

  it('cannot draw from an empty deck with only one discard card', () => {
    let s = finishSetup(createGame(config));
    s = { ...s, deck: [], discard: s.discard.slice(-1) };
    expect(reduce(s, { type: 'DRAW_DECK' })).toBe(s);
    expect(legalActions(s)).toEqual([{ type: 'DRAW_DISCARD' }]);
  });
});

describe('closing and holes', () => {
  function nearlyDone(): GameState {
    const s = finishSetup(createGame(config));
    // Give player 0 five face-up cards.
    const g = s.players[0].grid.map((c, i) => ({ ...c, faceUp: i !== 5 }));
    return { ...s, players: s.players.map((p, i) => (i === 0 ? { ...p, grid: g } : p)) };
  }

  it('closing gives each other player one final turn, then the hole ends', () => {
    let s = nearlyDone();
    s = reduce(s, { type: 'DRAW_DECK' });
    s = reduce(s, { type: 'SWAP', index: 5 });
    expect(s.closer).toBe(0);
    expect(s.finalTurnsLeft).toBe(2);
    expect(s.lastEvent).toEqual({ kind: 'close', player: 0 });
    expect(s.current).toBe(1);
    // player 1 final turn
    s = reduce(s, { type: 'DRAW_DECK' });
    s = reduce(s, { type: 'DISCARD_HELD' });
    const idx = s.players[1].grid.findIndex((c) => !c.faceUp);
    s = reduce(s, { type: 'FLIP', index: idx });
    expect(s.finalTurnsLeft).toBe(1);
    expect(s.current).toBe(2);
    expect(s.closer).toBe(0);
    // player 2 final turn
    s = reduce(s, { type: 'DRAW_DISCARD' });
    s = reduce(s, { type: 'SWAP', index: 4 });
    expect(s.phase).toBe('hole-over');
    expect(s.players.every((p) => faceDownCount(p.grid) === 0)).toBe(true);
    const scores = s.players.map((p) => scoreGrid(p.grid, true));
    expect(s.lastEvent).toEqual({ kind: 'hole-end', scores });
    expect(s.players.map((p) => p.holeScores)).toEqual(scores.map((x) => [x]));
    expect(legalActions(s)).toEqual([{ type: 'NEXT_HOLE' }]);
  });

  it('a non-closer going all face-up during final turns changes nothing', () => {
    let s = nearlyDone();
    s = reduce(reduce(s, { type: 'DRAW_DECK' }), { type: 'SWAP', index: 5 });
    const g = s.players[1].grid.map((c, i) => ({ ...c, faceUp: i !== 2 }));
    s = { ...s, players: s.players.map((p, i) => (i === 1 ? { ...p, grid: g } : p)) };
    s = reduce(reduce(s, { type: 'DRAW_DECK' }), { type: 'SWAP', index: 2 });
    expect(s.closer).toBe(0);
    expect(s.finalTurnsLeft).toBe(1);
    expect(s.phase).toBe('draw');
    expect(s.current).toBe(2);
  });

  it('DISCARD_HELD with no face-down cards just ends the turn', () => {
    let s = finishSetup(createGame(config));
    const g = s.players[0].grid.map((c) => ({ ...c, faceUp: true }));
    s = { ...s, players: s.players.map((p, i) => (i === 0 ? { ...p, grid: g } : p)), closer: 1, finalTurnsLeft: 2 };
    s = reduce(reduce(s, { type: 'DRAW_DECK' }), { type: 'DISCARD_HELD' });
    expect(s.phase).toBe('draw');
    expect(s.current).toBe(1);
    expect(s.finalTurnsLeft).toBe(1);
  });

  it('NEXT_HOLE rotates dealer and redeals; game-over after last hole', () => {
    let s = nearlyDone();
    s = reduce(reduce(s, { type: 'DRAW_DECK' }), { type: 'SWAP', index: 5 });
    for (let t = 0; t < 2; t++) s = reduce(reduce(s, { type: 'DRAW_DISCARD' }), { type: 'SWAP', index: 0 });
    expect(s.phase).toBe('hole-over');
    const dealer = s.dealer;
    s = reduce(s, { type: 'NEXT_HOLE' });
    expect(s.phase).toBe('setup');
    expect(s.hole).toBe(2);
    expect(s.dealer).toBe((dealer + 1) % 3);
    expect(s.current).toBe((s.dealer + 1) % 3);
    expect(s.setupFlips).toEqual([0, 0, 0]);
    expect(s.closer).toBeNull();
    expect(s.finalTurnsLeft).toBeNull();
    expect(s.lastEvent).toEqual({ kind: 'deal', hole: 2 });
    expect(s.players[0].holeScores.length).toBe(1);
    expect(s.players.every((p) => faceDownCount(p.grid) === 6)).toBe(true);
    // Play hole 2 to completion by brute force (always draw deck & swap into first face-down).
    s = finishSetup(s);
    let guard = 0;
    while (s.phase !== 'hole-over' && guard++ < 500) {
      s = reduce(s, { type: 'DRAW_DECK' });
      const idx = s.players[s.current].grid.findIndex((c) => !c.faceUp);
      s = reduce(s, { type: 'SWAP', index: idx < 0 ? 0 : idx });
    }
    expect(s.phase).toBe('hole-over');
    s = reduce(s, { type: 'NEXT_HOLE' });
    expect(s.phase).toBe('game-over');
    expect(legalActions(s)).toEqual([]);
    expect(reduce(s, { type: 'NEXT_HOLE' })).toBe(s);
  });
});
