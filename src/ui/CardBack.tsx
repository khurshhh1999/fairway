// Fairway club back: ivory margin, oxblood field, brass hairline lattice, crossed-clubs "F" medallion.
// Pure hand-built SVG in a 100x140 box, so it scales crisply.
import { useId } from 'react';

export interface CardBackProps {
  className?: string;
}

export default function CardBack({ className }: CardBackProps) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const lattice = `fw-lat-${uid}`;
  const clip = `fw-clip-${uid}`;
  const brass = 'var(--brass)';
  const brassSoft = 'var(--brass-soft)';

  return (
    <svg
      className={className}
      viewBox="0 0 100 140"
      width="100%"
      height="100%"
      preserveAspectRatio="none"
      aria-hidden
    >
      <defs>
        <pattern id={lattice} width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="translate(50 70)">
          <path d="M0 0 L8 8 M8 0 L0 8" stroke={brass} strokeWidth="0.35" opacity="0.7" />
          <circle cx="0" cy="0" r="0.75" fill={brassSoft} opacity="0.8" />
          <circle cx="8" cy="0" r="0.75" fill={brassSoft} opacity="0.8" />
          <circle cx="0" cy="8" r="0.75" fill={brassSoft} opacity="0.8" />
          <circle cx="8" cy="8" r="0.75" fill={brassSoft} opacity="0.8" />
          <circle cx="4" cy="4" r="0.45" fill={brass} opacity="0.55" />
        </pattern>
        <clipPath id={clip}>
          <rect x="6" y="6" width="88" height="128" rx="3.5" />
        </clipPath>
      </defs>

      {/* ivory margin (the card face background shows through) */}
      <rect x="0" y="0" width="100" height="140" fill="var(--ivory)" />

      {/* oxblood field with lattice */}
      <g clipPath={`url(#${clip})`}>
        <rect x="6" y="6" width="88" height="128" fill="var(--oxblood)" />
        <rect x="6" y="6" width="88" height="128" fill={`url(#${lattice})`} />
      </g>

      {/* double brass frame */}
      <rect x="6" y="6" width="88" height="128" rx="3.5" fill="none" stroke="var(--oxblood-deep)" strokeWidth="1" />
      <rect x="9.5" y="9.5" width="81" height="121" rx="2" fill="none" stroke={brass} strokeWidth="0.7" />
      <rect x="11.5" y="11.5" width="77" height="117" rx="1.2" fill="none" stroke={brass} strokeWidth="0.3" opacity="0.8" />

      {/* corner ticks */}
      {[
        [11.5, 11.5, 0],
        [88.5, 11.5, 90],
        [88.5, 128.5, 180],
        [11.5, 128.5, 270],
      ].map(([x, y, r]) => (
        <path
          key={r}
          d="M0 4 L0 0 L4 0 M1.6 1.6 L3 3"
          transform={`translate(${x} ${y}) rotate(${r})`}
          stroke={brassSoft}
          strokeWidth="0.6"
          fill="none"
        />
      ))}

      {/* medallion */}
      <g transform="translate(50 70)">
        <circle r="19" fill="var(--oxblood)" />
        <circle r="17.5" fill="var(--oxblood-deep)" stroke={brass} strokeWidth="0.9" />
        <circle r="15.6" fill="none" stroke={brass} strokeWidth="0.3" />
        {/* bead ring */}
        {Array.from({ length: 24 }, (_, i) => {
          const a = (i / 24) * Math.PI * 2;
          return <circle key={i} cx={Math.cos(a) * 18.6} cy={Math.sin(a) * 18.6} r="0.45" fill={brassSoft} />;
        })}

        {/* crossed golf clubs */}
        <g stroke={brass} strokeLinecap="round" fill="none">
          <line x1="-9" y1="-10" x2="7.2" y2="9" strokeWidth="0.9" />
          <line x1="9" y1="-10" x2="-7.2" y2="9" strokeWidth="0.9" />
          {/* grips */}
          <line x1="-9" y1="-10" x2="-7.3" y2="-8" strokeWidth="1.8" />
          <line x1="9" y1="-10" x2="7.3" y2="-8" strokeWidth="1.8" />
        </g>
        {/* club heads */}
        <path d="M6.6 8.4 C8.4 9.6 10.6 10.6 11.6 10 C12.2 9.4 11.2 8.3 9 7.6 Z" fill={brass} />
        <path d="M-6.6 8.4 C-8.4 9.6 -10.6 10.6 -11.6 10 C-12.2 9.4 -11.2 8.3 -9 7.6 Z" fill={brass} />

        {/* monogram */}
        <circle r="7.4" fill="var(--oxblood-deep)" stroke={brass} strokeWidth="0.4" />
        <text
          x="0.4"
          y="4.6"
          textAnchor="middle"
          fontSize="13"
          fill={brassSoft}
          style={{ fontFamily: 'var(--font-display)', fontStyle: 'italic', fontWeight: 500 }}
        >
          F
        </text>
      </g>

      {/* small pennants top & bottom (symmetric back) */}
      {[0, 180].map((r) => (
        <g key={r} transform={`rotate(${r} 50 70)`}>
          <line x1="50" y1="40" x2="50" y2="47.5" stroke={brass} strokeWidth="0.5" />
          <path d="M50 40 L55 41.6 L50 43.2 Z" fill={brassSoft} />
          <ellipse cx="50" cy="47.6" rx="2.6" ry="0.6" fill="none" stroke={brass} strokeWidth="0.35" />
        </g>
      ))}
    </svg>
  );
}
