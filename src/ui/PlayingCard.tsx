import type { CSSProperties, JSX, KeyboardEvent } from 'react';
import { useId } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import type { Card, Rank, Suit } from '../game/types';
import { SuitMark, suitColorVar } from './suits';
import CardBack from './CardBack';
import './PlayingCard.css';

export interface PlayingCardProps {
  card: Card | null; // null => render an empty slot outline (dashed, felt-colored)
  faceUp?: boolean; // defaults to card.faceUp
  size?: 'sm' | 'md' | 'lg'; // uses --card-sm/md/lg width, height = width*1.4
  layoutId?: string; // pass-through to motion.div for shared-layout card movement
  highlight?: 'none' | 'target' | 'good' | 'bad' | 'hint';
  dim?: boolean; // desaturate/darken (e.g. not selectable)
  paired?: boolean; // small brass "PAIR · 0" ribbon for a cancelled column
  onClick?: () => void; // makes the card a button
  label?: string; // aria-label override
  className?: string;
  style?: CSSProperties;
}

const RANK_NAMES: Record<Rank, string> = {
  A: 'Ace', '2': 'Two', '3': 'Three', '4': 'Four', '5': 'Five', '6': 'Six', '7': 'Seven',
  '8': 'Eight', '9': 'Nine', '10': 'Ten', J: 'Jack', Q: 'Queen', K: 'King',
};
const SUIT_NAMES: Record<Suit, string> = { S: 'Spades', H: 'Hearts', D: 'Diamonds', C: 'Clubs' };

export function cardName(card: Card): string {
  return `${RANK_NAMES[card.rank]} of ${SUIT_NAMES[card.suit]}`;
}

/* ---------- pip layouts (100 x 140 viewBox) ---------- */
const L = 31, M = 50, R = 69;
const Y = { top: 30, q1: 52.7, mid: 70, q3: 87.3, bot: 110, hi7: 50, hi10: 41, lo10: 99 };
const NINE = [30, 56.7, 83.3, 110];

const PIPS: Partial<Record<Rank, [number, number][]>> = {
  '2': [[M, Y.top], [M, Y.bot]],
  '3': [[M, Y.top], [M, Y.mid], [M, Y.bot]],
  '4': [[L, Y.top], [R, Y.top], [L, Y.bot], [R, Y.bot]],
  '5': [[L, Y.top], [R, Y.top], [M, Y.mid], [L, Y.bot], [R, Y.bot]],
  '6': [[L, Y.top], [R, Y.top], [L, Y.mid], [R, Y.mid], [L, Y.bot], [R, Y.bot]],
  '7': [[L, Y.top], [R, Y.top], [M, Y.hi7], [L, Y.mid], [R, Y.mid], [L, Y.bot], [R, Y.bot]],
  '8': [[L, Y.top], [R, Y.top], [M, Y.hi7], [L, Y.mid], [R, Y.mid], [M, 90], [L, Y.bot], [R, Y.bot]],
  '9': [...NINE.flatMap((y) => [[L, y], [R, y]] as [number, number][]), [M, Y.mid]],
  '10': [...NINE.flatMap((y) => [[L, y], [R, y]] as [number, number][]), [M, Y.hi10], [M, Y.lo10]],
};

const display = { fontFamily: 'var(--font-display)' } as const;

function CornerIndex({ rank, suit, color }: { rank: Rank; suit: Suit; color: string }) {
  const ten = rank === '10';
  return (
    <g>
      <text
        x="11.5"
        y="19"
        textAnchor="middle"
        fontSize={ten ? 14.5 : 17}
        fontWeight={600}
        letterSpacing={ten ? -1.4 : 0}
        fill={color}
        style={display}
      >
        {rank}
      </text>
      <SuitMark suit={suit} cx={11.5} cy={27.5} size={9.5} color={color} />
    </g>
  );
}

function Pips({ rank, suit, color }: { rank: Rank; suit: Suit; color: string }) {
  const pts = PIPS[rank] ?? [];
  return (
    <g>
      {pts.map(([x, y], i) => (
        <SuitMark key={i} suit={suit} cx={x} cy={y} size={17} color={color} flip={y > Y.mid + 0.1} />
      ))}
    </g>
  );
}

function AceCenter({ suit, color }: { suit: Suit; color: string }) {
  return (
    <g>
      <circle cx="50" cy="70" r="27" fill="none" stroke="var(--brass)" strokeWidth="0.6" opacity="0.85" />
      <circle cx="50" cy="70" r="24.8" fill="none" stroke="var(--brass)" strokeWidth="0.25" opacity="0.7" />
      {[0, 90, 180, 270].map((r) => (
        <path key={r} d="M50 41.6 L51.3 43 L50 44.4 L48.7 43 Z" fill="var(--brass)" transform={`rotate(${r} 50 70)`} />
      ))}
      <SuitMark suit={suit} cx={50} cy={70} size={34} color={color} />
      {suit === 'S' && (
        <text
          x="50"
          y="108"
          textAnchor="middle"
          fontSize="4.2"
          letterSpacing="1.1"
          fill="var(--ink-soft)"
          style={{ ...display, fontWeight: 600 }}
        >
          FAIRWAY G.C.
        </text>
      )}
    </g>
  );
}

function CourtCenter({ rank, suit, color, hatchId }: { rank: Rank; suit: Suit; color: string; hatchId: string }) {
  return (
    <g>
      <defs>
        <pattern id={hatchId} width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <line x1="0" y1="0" x2="0" y2="3" stroke={color} strokeWidth="0.35" opacity="0.13" />
        </pattern>
      </defs>
      <rect x="22" y="22" width="56" height="96" rx="2" fill="var(--ivory)" />
      <rect x="22" y="22" width="56" height="96" rx="2" fill={`url(#${hatchId})`} />
      <rect x="22" y="22" width="56" height="96" rx="2" fill="none" stroke="var(--brass)" strokeWidth="1.1" />
      <rect x="24.6" y="24.6" width="50.8" height="90.8" rx="1" fill="none" stroke="var(--brass)" strokeWidth="0.35" />
      {/* tiny brass diamonds on the frame midpoints */}
      {[
        [50, 22], [50, 118], [22, 70], [78, 70],
      ].map(([x, y]) => (
        <path key={`${x}-${y}`} d={`M${x} ${y - 1.8} L${x + 1.8} ${y} L${x} ${y + 1.8} L${x - 1.8} ${y} Z`} fill="var(--brass)" />
      ))}
      <SuitMark suit={suit} cx={50} cy={37} size={12} color={color} />
      <SuitMark suit={suit} cx={50} cy={103} size={12} color={color} flip />
      <line x1="34" y1="47" x2="66" y2="47" stroke="var(--brass)" strokeWidth="0.3" />
      <line x1="34" y1="93" x2="66" y2="93" stroke="var(--brass)" strokeWidth="0.3" />
      <text
        x="50"
        y="84"
        textAnchor="middle"
        fontSize="42"
        fill={color}
        style={{ ...display, fontStyle: 'italic', fontWeight: 500 }}
      >
        {rank}
      </text>
    </g>
  );
}

function CardFace({ card, compact }: { card: Card; compact: boolean }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const color = suitColorVar(card.suit);
  const isCourt = card.rank === 'J' || card.rank === 'Q' || card.rank === 'K';

  if (compact) {
    const ten = card.rank === '10';
    return (
      <svg viewBox="0 0 100 140" width="100%" height="100%" preserveAspectRatio="none" aria-hidden>
        <rect x="5" y="5" width="90" height="130" rx="6" fill="none" stroke="var(--brass)" strokeWidth="1.4" opacity="0.45" />
        <text
          x="50"
          y="74"
          textAnchor="middle"
          fontSize={ten ? 54 : 64}
          fontWeight={600}
          letterSpacing={ten ? -5 : 0}
          fill={color}
          style={isCourt ? { ...display, fontStyle: 'italic', fontWeight: 500 } : display}
        >
          {card.rank}
        </text>
        <SuitMark suit={card.suit} cx={50} cy={104} size={34} color={color} />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 100 140" width="100%" height="100%" preserveAspectRatio="none" aria-hidden>
      <rect x="3.5" y="3.5" width="93" height="133" rx="5.5" fill="none" stroke="var(--brass)" strokeWidth="0.45" opacity="0.55" />
      <CornerIndex rank={card.rank} suit={card.suit} color={color} />
      <g transform="rotate(180 50 70)">
        <CornerIndex rank={card.rank} suit={card.suit} color={color} />
      </g>
      {card.rank === 'A' ? (
        <AceCenter suit={card.suit} color={color} />
      ) : isCourt ? (
        <CourtCenter rank={card.rank} suit={card.suit} color={color} hatchId={`fw-hatch-${uid}`} />
      ) : (
        <Pips rank={card.rank} suit={card.suit} color={color} />
      )}
    </svg>
  );
}

const FLIP_EASE = [0.33, 0.9, 0.3, 1] as const;

export default function PlayingCard(props: PlayingCardProps): JSX.Element {
  const {
    card,
    size = 'md',
    layoutId,
    highlight = 'none',
    dim = false,
    paired = false,
    onClick,
    label,
    className,
    style,
  } = props;
  const reduce = useReducedMotion();
  const faceUp = props.faceUp ?? card?.faceUp ?? false;
  const clickable = !!onClick;

  const ariaLabel =
    label ??
    (card ? (faceUp ? cardName(card) : 'Face-down card') + (paired ? ', paired column' : '') : 'Empty card slot');

  const classes = [
    'pc',
    `pc--${size}`,
    card ? null : 'pc--empty',
    clickable ? 'pc--clickable' : null,
    highlight !== 'none' ? `pc--hl-${highlight}` : null,
    dim ? 'pc--dim' : null,
    className,
  ]
    .filter(Boolean)
    .join(' ');

  const onKeyDown = clickable
    ? (e: KeyboardEvent<HTMLDivElement>) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick!();
        }
      }
    : undefined;

  return (
    <motion.div
      layout
      layoutId={layoutId}
      className={classes}
      style={style}
      role={clickable ? 'button' : 'img'}
      tabIndex={clickable ? 0 : undefined}
      aria-label={ariaLabel}
      onClick={onClick}
      onKeyDown={onKeyDown}
      transition={{ layout: { duration: reduce ? 0 : 0.42, ease: [0.25, 0.8, 0.25, 1] } }}
    >
      <div className="pc-lift">
        {card ? (
          <motion.div
            className="pc-flipper"
            initial={false}
            animate={{ rotateY: faceUp ? 0 : 180 }}
            transition={{ duration: reduce ? 0 : 0.45, ease: FLIP_EASE }}
          >
            <div className="pc-face pc-face--front">
              {/* the face is only in the page once the card is turned up, so hidden cards can't be read from the DOM */}
              {faceUp && <CardFace card={card} compact={size === 'sm'} />}
            </div>
            <div className="pc-face pc-face--back">
              <CardBack />
            </div>
          </motion.div>
        ) : (
          <div className="pc-slot" />
        )}
        {paired && card && (
          <div className="pc-pair" aria-hidden>
            PAIR · 0
          </div>
        )}
      </div>
    </motion.div>
  );
}
