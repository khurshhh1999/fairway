import type { Action, Card, GameState, Suit } from '../game/types';
import { cardValue, scoreGrid, columnPairs } from '../game/engine';

const SUIT: Record<Suit, string> = { S: '♠', H: '♥', D: '♦', C: '♣' };
export const short = (c: Card) => `${c.rank}${SUIT[c.suit]}`;

export function findCard(state: GameState, id: string): Card | undefined {
  for (const p of state.players) for (const c of p.grid) if (c.id === id) return c;
  return state.discard.find((c) => c.id === id) ?? state.deck.find((c) => c.id === id) ?? (state.held?.card.id === id ? state.held.card : undefined);
}

/**
 * Play-by-play lines for one action, oldest first. Built from the action and the states either side of it,
 * so the move that closes or ends a hole is logged too. Solo play says "You"; pass-and-play uses names.
 */
export function narrateAction(prev: GameState, action: Action, next: GameState): string[] {
  const you = next.players.filter((p) => p.isHuman).length > 1 ? -1 : 0;
  const name = (i: number) => (i === you ? 'You' : next.players[i].name);
  const p = prev.current;
  const lines: string[] = [];
  switch (action.type) {
    case 'SETUP_FLIP': lines.push(`${name(action.player)} turned up ${short(next.players[action.player].grid[action.index])}.`); break;
    case 'DRAW_DECK':
      if (next.lastEvent?.kind === 'reshuffle') lines.push('The deck ran dry — the discard pile is reshuffled.');
      lines.push(`${name(p)} drew from the deck.`);
      break;
    case 'DRAW_DISCARD': if (next.held) lines.push(`${name(p)} picked up ${short(next.held.card)} from the discard.`); break;
    case 'SWAP': if (prev.held) lines.push(`${name(p)} swapped in ${short(prev.held.card)}, throwing ${short(prev.players[p].grid[action.index])}.`); break;
    case 'DISCARD_HELD': if (prev.held) lines.push(`${name(p)} passed on ${short(prev.held.card)}.`); break;
    case 'FLIP': lines.push(`${name(p)} flipped ${short(next.players[p].grid[action.index])}.`); break;
    case 'NEXT_HOLE': if (next.phase !== 'game-over') lines.push(`Hole ${next.hole}: cards are dealt.`); break;
  }
  if (next.closer !== null && prev.closer === null && next.hole === prev.hole) lines.push(`${name(next.closer)} turned the last card — everyone else gets one final turn!`);
  if (next.phase === 'hole-over' && prev.phase !== 'hole-over') lines.push(`Hole ${next.hole} is in.`);
  return lines;
}

/** Plain-text table state for the Claude caddie, from the human's seat (hides opponents' face-down cards). */
export function summarizeForCoach(state: GameState, adviceReason?: string, seat = 0): string {
  const fmtGrid = (grid: Card[]) => {
    const cell = (c: Card) => (c.faceUp ? `${short(c)}(${cardValue(c.rank)})` : '??');
    const pairs = columnPairs(grid);
    return [0, 1, 2].map((col) => `col${col + 1}: top ${cell(grid[col])}, bottom ${cell(grid[col + 3])}${pairs[col] ? ' [PAIR=0]' : ''}`).join('; ');
  };
  const lines = [
    `Hole ${state.hole} of ${state.config.holes}. Phase: ${state.phase}. It is ${state.current === seat ? 'MY' : state.players[state.current].name + "'s"} turn.`,
    `My grid -> ${fmtGrid(state.players[seat].grid)}. My visible score: ${scoreGrid(state.players[seat].grid)}.`,
    ...state.players.filter((_, i) => i !== seat).map((p) => `${p.name} (${p.difficulty ?? 'human'}) -> ${fmtGrid(p.grid)}. Visible score: ${scoreGrid(p.grid)}.`),
    `Discard top: ${state.discard.length ? short(state.discard[state.discard.length - 1]) : 'empty'}. Deck: ${state.deck.length} cards.`,
    state.held ? `Currently held card: ${short(state.held.card)} (drawn from ${state.held.from}).` : '',
    state.closer !== null ? `${state.closer === seat ? 'I' : state.players[state.closer].name} closed the hole; final turns in progress.` : '',
    `Totals so far: ${state.players.map((p) => `${p.name} ${p.holeScores.reduce((a, b) => a + b, 0)}`).join(', ')}.`,
    adviceReason ? `The built-in engine suggests: ${adviceReason}` : '',
  ];
  return lines.filter(Boolean).join('\n');
}
