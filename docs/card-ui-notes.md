# Card UI notes — Fairway

What makes a physical deck read well, and how we borrow it:

- **Indices do the reading.** Players fan cards and read only the top-left corner, so the
  index is rank over suit, tight to the corner, and mirrored bottom-right (rotated 180°).
  Rank is Fraunces semibold, the suit glyph sits directly beneath it and is a little narrower.
- **Pips follow the traditional grid.** Three columns (left / centre / right), pips in the
  lower half are inverted so the card reads from either end. 7 adds one centre pip high,
  8 adds one high and one low, 9 and 10 use four rows per side. No improvised layouts.
- **Ace is the showpiece.** One large pip with a hairline brass ring; the Ace of Spades also
  carries a tiny "FAIRWAY G.C." maker's line, the way real decks put the maker on that card.
- **Courts are framed, not illustrated.** A brass double-ruled panel with a faint diagonal
  hatch, a big Fraunces italic J/Q/K, and a suit pip above and an inverted one below, which
  echoes the double-headed court layout without clip-art.
- **Card stock, not a flat rectangle.** Warm paper colour (`--paper`), a very low-opacity
  feTurbulence grain, a soft edge vignette, and a thin inner rule set ~4% in from the edge.
  Corners use `--radius-card`, which is close to a real poker card's corner.
- **The back is a club back.** Real backs keep a white margin, then a fine repeating pattern.
  Ours: ivory margin, oxblood field, brass hairline diamond lattice with dots at the crossings,
  a double brass frame, and a central medallion with crossed golf clubs behind an italic "F".
  The back is symmetric, so you can't tell which way up it is.
- **Shadows sit on felt.** A tight contact shadow plus a wider soft one (`--shadow-card`).
  Hover lifts 4px and spreads the shadow (`--shadow-lift`), but only on clickable cards, so
  the lift itself tells you which cards you can click.
- **Two colours only.** Red suits use `--red-suit` (a deep lacquer red, not pure #f00), black
  uses `--black-suit`. Brass is only for ornament and state, never for suits.
- **Small sizes need a different card.** At `sm` the pips would turn to mush, so the face
  shows one large centred rank and suit instead, like a mini or patience deck.
- **Flip is physical.** It's a rotateY on a preserve-3d flipper with two faces that hide
  their backfaces, eased out (no bounce), ~0.45s. With reduced motion the flip is instant.
- **States speak club language.** target = pulsing brass ring, hint = soft brass glow,
  good = green ring, bad = red ring, dim = desaturated and darker. A cancelled column gets a
  small brass "PAIR · 0" ribbon, like a tag on a scorecard.
- **Avoided on purpose:** gradients-as-decoration, glass blur, emoji or font-glyph suits
  (every suit is a hand-drawn SVG path), and neon glows.
- Everything is SVG in a 100×140 viewBox, so it stays crisp at every size and DPR.
