// Hand-drawn SVG suit glyphs. All paths live in a 0..100 square, centred on (50,50).
import type { CSSProperties } from 'react';
import type { Suit } from '../game/types';

export const SUIT_PATHS: Record<Suit, string> = {
  // Spade: inverted heart with a flared stem
  S:
    'M50 3 C58 18 78 32 88 44 C98 56 97 74 84 81 C73 87 60 83 54 74 ' +
    'C55 85 59 92 69 97 L31 97 C41 92 45 85 46 74 ' +
    'C40 83 27 87 16 81 C3 74 2 56 12 44 C22 32 42 18 50 3 Z',
  // Heart: full lobes, slightly tapered point
  H:
    'M50 93 C42 83 24 70 13 56 C2 42 3 22 17 12 C30 3 45 9 50 23 ' +
    'C55 9 70 3 83 12 C97 22 98 42 87 56 C76 70 58 83 50 93 Z',
  // Diamond: gently concave sides, like a printed lozenge
  D: 'M50 2 C60 20 72 36 86 50 C72 64 60 80 50 98 C40 80 28 64 14 50 C28 36 40 20 50 2 Z',
  // Club: three lobes + stem (drawn as one path so it fills cleanly)
  C:
    'M50 4 A21 21 0 0 1 66.5 38 A21 21 0 1 1 55 72 ' +
    'C56 84 60 91 69 97 L31 97 C40 91 44 84 45 72 ' +
    'A21 21 0 1 1 33.5 38 A21 21 0 0 1 50 4 Z',
};

export function suitColorVar(suit: Suit): string {
  return suit === 'H' || suit === 'D' ? 'var(--red-suit)' : 'var(--black-suit)';
}

interface GlyphProps {
  size?: number | string;
  color?: string;
  className?: string;
  style?: CSSProperties;
  title?: string;
}

/** Standalone suit glyph as its own <svg>. */
export function SuitGlyph({ suit, size = 16, color, className, style, title }: GlyphProps & { suit: Suit }) {
  return (
    <svg
      viewBox="0 0 100 100"
      width={size}
      height={size}
      className={className}
      style={style}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      <path d={SUIT_PATHS[suit]} fill={color ?? suitColorVar(suit)} />
    </svg>
  );
}

export const Spade = (p: GlyphProps) => <SuitGlyph suit="S" {...p} />;
export const Heart = (p: GlyphProps) => <SuitGlyph suit="H" {...p} />;
export const Diamond = (p: GlyphProps) => <SuitGlyph suit="D" {...p} />;
export const Club = (p: GlyphProps) => <SuitGlyph suit="C" {...p} />;

/**
 * Suit shape for embedding inside another SVG. (cx, cy) is the centre, size the box width.
 * `flip` rotates it 180° (pips in the lower half of a card).
 */
export function SuitMark({
  suit,
  cx,
  cy,
  size,
  color,
  flip = false,
}: {
  suit: Suit;
  cx: number;
  cy: number;
  size: number;
  color?: string;
  flip?: boolean;
}) {
  const s = size / 100;
  const t = `translate(${cx} ${cy})${flip ? ' rotate(180)' : ''} scale(${s}) translate(-50 -50)`;
  return <path d={SUIT_PATHS[suit]} transform={t} fill={color ?? suitColorVar(suit)} />;
}
