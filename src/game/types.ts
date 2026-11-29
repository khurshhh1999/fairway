// Shared contracts for Fairway (6-card Golf). Engine, AI and UI all depend on this file.

export type Suit = 'S' | 'H' | 'D' | 'C';
export type Rank = 'A' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '10' | 'J' | 'Q' | 'K';

export interface Card {
  id: string; // stable unique id, e.g. "QH-1" (used for animation layoutIds)
  rank: Rank;
  suit: Suit;
  faceUp: boolean;
}

export type Difficulty = 'rookie' | 'club' | 'pro';

export interface Player {
  id: string;
  name: string;
  isHuman: boolean;
  difficulty?: Difficulty; // only for AI players
  /**
   * Exactly 6 cards. Layout is 2 rows x 3 columns:
   *   index 0 1 2   (top row)
   *   index 3 4 5   (bottom row)
   * Column c is the pair [c, c + 3]. A matching-rank column scores 0.
   */
  grid: Card[];
  holeScores: number[]; // score for each completed hole
}

export type Phase =
  | 'setup' // every player flips 2 of their own cards
  | 'draw' // current player must draw from deck or discard
  | 'holding' // current player holds a drawn card: swap it or (if from deck) discard it
  | 'flip' // drew from deck and discarded it: must flip one face-down card
  | 'hole-over' // round finished, all cards revealed, scores recorded
  | 'game-over';

export interface Held {
  card: Card; // faceUp: true
  from: 'deck' | 'discard';
}

export interface GameConfig {
  humanName: string;
  /** Pass-and-play: more people sharing this device, seated after the first human. */
  extraHumans?: string[];
  opponents: { name: string; difficulty: Difficulty }[]; // AI opponents (may be empty in pass-and-play)
  holes: number; // 1, 3 or 9
  seed?: number; // optional deterministic shuffle
}

export interface GameState {
  config: GameConfig;
  players: Player[]; // humans first (players[0] is always human), then AI opponents
  deck: Card[]; // face-down draw pile; last element is the top
  discard: Card[]; // face-up; last element is the top
  current: number; // index into players
  dealer: number; // rotates each hole; first to act is dealer + 1
  phase: Phase;
  held: Held | null;
  /** index of the player who first turned all 6 cards face up this hole, else null */
  closer: number | null;
  /** turns remaining for others after someone closes; null when nobody has closed */
  finalTurnsLeft: number | null;
  hole: number; // 1-based current hole
  setupFlips: number[]; // per player, how many cards flipped during setup (0..2)
  lastEvent: GameEvent | null; // most recent event, for UI animation / narration
  rngState: number; // internal seeded RNG state
}

export type Action =
  | { type: 'SETUP_FLIP'; player: number; index: number }
  | { type: 'DRAW_DECK' }
  | { type: 'DRAW_DISCARD' }
  | { type: 'SWAP'; index: number } // replace grid[index] with held card; old card goes to discard face up
  | { type: 'DISCARD_HELD' } // only legal when held.from === 'deck'; then phase -> 'flip'
  | { type: 'FLIP'; index: number } // flip a face-down card (phase 'flip')
  | { type: 'NEXT_HOLE' }; // from 'hole-over' -> deal next hole (or 'game-over' after last)

export type GameEvent =
  | { kind: 'setup-flip'; player: number; index: number }
  | { kind: 'draw'; player: number; from: 'deck' | 'discard'; cardId: string }
  | { kind: 'swap'; player: number; index: number; inId: string; outId: string }
  | { kind: 'discard'; player: number; cardId: string }
  | { kind: 'flip'; player: number; index: number }
  | { kind: 'close'; player: number } // player turned last card; others get one final turn
  | { kind: 'reshuffle' }
  | { kind: 'hole-end'; scores: number[] }
  | { kind: 'deal'; hole: number };

/** A suggested move with a plain-English reason, used by the in-game coach. */
export interface Advice {
  action: Action;
  reason: string;
}
