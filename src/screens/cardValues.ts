import type { Card, Rank, Suit } from '../game/types';

/** A demo card for the lessons and the rules sheet. */
export const c = (rank: Rank, suit: Suit, faceUp = true, n = 0): Card => ({ id: `h-${rank}${suit}-${n}`, rank, suit, faceUp });

/** Card values with a one-line note, shared by How to play and the in-game rules sheet. */
export const VALUES: { cards: Card[]; value: string; note: string }[] = [
  { cards: [c('2', 'H'), c('2', 'S')], value: '−2', note: 'The best card in the deck' },
  { cards: [c('K', 'C')], value: '0', note: 'Kings are free' },
  { cards: [c('A', 'D')], value: '1', note: 'Aces are one' },
  { cards: [c('5', 'S'), c('9', 'H')], value: 'face', note: '3 through 10 count as printed' },
  { cards: [c('J', 'D'), c('Q', 'S')], value: '10', note: 'Jacks & queens: avoid' },
];
