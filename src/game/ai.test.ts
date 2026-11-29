import { describe, expect, it } from 'vitest';
import type { Action, Card, Difficulty, GameState, Rank } from './types';
import { createGame, legalActions, reduce, totalScore } from './engine';
import { adviseHuman, chooseAction } from './ai';
import { makeRng } from './rng';

const same = (a: Action, b: Action) => JSON.stringify(a) === JSON.stringify(b);

function mk(rank: Rank, faceUp: boolean, id: string): Card {
  return { id, rank, suit: 'H', faceUp };
}

/** Pick which player acts next: during setup, the first player who still needs flips. */
function actor(s: GameState): number {
  if (s.phase === 'setup') return s.setupFlips.findIndex((f) => f < 2);
  return s.current;
}

describe('adviseHuman', () => {
  it('gives setup advice for the human and nothing once they are done', () => {
    let s = createGame({ humanName: 'You', opponents: [{ name: 'A', difficulty: 'pro' }], holes: 1, seed: 1 });
    const a = adviseHuman(s);
    expect(a?.action.type).toBe('SETUP_FLIP');
    expect(a?.reason.length).toBeGreaterThan(10);
    s = reduce(s, a!.action);
    const b = adviseHuman(s)!;
    expect(b.reason).toMatch(/column/);
    s = reduce(s, b.action);
    // second flip is in the same column as the first
    const up = s.players[0].grid.map((c, i) => (c.faceUp ? i : -1)).filter((i) => i >= 0);
    expect(up[1] - up[0]).toBe(3);
    expect(adviseHuman(s)).toBeNull();
  });

  it('recommends taking a 2 from the discard', () => {
    let s = createGame({ humanName: 'You', opponents: [{ name: 'A', difficulty: 'pro' }], holes: 1, seed: 3 });
    s = reduce(s, { type: 'SETUP_FLIP', player: 0, index: 0 });
    s = reduce(s, { type: 'SETUP_FLIP', player: 0, index: 3 });
    s = reduce(s, { type: 'SETUP_FLIP', player: 1, index: 0 });
    s = reduce(s, { type: 'SETUP_FLIP', player: 1, index: 3 });
    expect(s.current).toBe(0);
    const grid = s.players[0].grid.slice();
    grid[0] = mk('9', true, 'g0');
    grid[3] = mk('Q', true, 'g3');
    s = { ...s, players: s.players.map((p, i) => (i === 0 ? { ...p, grid } : p)), discard: [mk('2', true, 'd2')] };
    const adv = adviseHuman(s)!;
    expect(adv.action).toEqual({ type: 'DRAW_DISCARD' });
    expect(adv.reason).toMatch(/2s are worth -2/);
    s = reduce(s, adv.action);
    const adv2 = adviseHuman(s)!;
    expect(adv2.action).toEqual({ type: 'SWAP', index: 3 });
    expect(adviseHuman({ ...s, current: 1 })).toBeNull();
  });

  it('chooseAction returns setup flips for the requested player', () => {
    const s = createGame({ humanName: 'You', opponents: [{ name: 'A', difficulty: 'rookie' }], holes: 1, seed: 9 });
    const a = chooseAction(s, 1, makeRng(1));
    expect(a.type).toBe('SETUP_FLIP');
    if (a.type === 'SETUP_FLIP') expect(a.player).toBe(1);
  });
});

describe('simulation', () => {
  it('plays 200 nine-hole games without getting stuck, only legal moves, pro beats rookie', () => {
    const rng = makeRng(12345);
    const sums: Record<Difficulty, { total: number; n: number }> = {
      rookie: { total: 0, n: 0 },
      club: { total: 0, n: 0 },
      pro: { total: 0, n: 0 },
    };
    const diffs: Difficulty[] = ['pro', 'rookie', 'club', 'pro'];
    for (let g = 0; g < 200; g++) {
      // rotate difficulties across seats
      const seat = diffs.map((_, i) => diffs[(i + g) % 4]);
      let s = createGame({
        humanName: 'Bot',
        opponents: seat.slice(1).map((d, i) => ({ name: `AI${i}`, difficulty: d })),
        holes: 9,
        seed: 1000 + g,
      });
      s = { ...s, players: s.players.map((p, i) => (i === 0 ? { ...p, difficulty: seat[0] } : p)) };
      let actionsThisHole = 0;
      let hole = s.hole;
      while (s.phase !== 'game-over') {
        if (s.hole !== hole) {
          hole = s.hole;
          actionsThisHole = 0;
        }
        const p = actor(s);
        const a = chooseAction(s, p, rng);
        const legal = legalActions(s);
        expect(legal.some((l) => same(l, a))).toBe(true);
        const next = reduce(s, a);
        expect(next).not.toBe(s);
        expect(next.lastEvent).not.toBeNull();
        s = next;
        actionsThisHole++;
        if (actionsThisHole > 2000) throw new Error(`stuck in game ${g} hole ${hole} phase ${s.phase}`);
      }
      expect(s.players.every((p) => p.holeScores.length === 9)).toBe(true);
      s.players.forEach((p, i) => {
        sums[seat[i]].total += totalScore(p);
        sums[seat[i]].n += 1;
      });
    }
    const avg = (d: Difficulty) => sums[d].total / sums[d].n;
    // eslint-disable-next-line no-console
    console.log('avg 9-hole totals', { pro: avg('pro'), club: avg('club'), rookie: avg('rookie') });
    expect(avg('pro')).toBeLessThan(avg('rookie'));
    expect(avg('club')).toBeLessThan(avg('rookie'));
  }, 120_000);
});
