import { useState, type ReactNode } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { Card, Rank, Suit } from '../game/types';
import PlayingCard from '../ui/PlayingCard';
import { scoreGrid, columnPairs } from '../game/engine';
import './HowToPlay.css';

const c = (rank: Rank, suit: Suit, faceUp = true, n = 0): Card => ({ id: `h-${rank}${suit}-${n}`, rank, suit, faceUp });

function Grid({ cards, size = 'md', showPairs = true }: { cards: Card[]; size?: 'sm' | 'md'; showPairs?: boolean }) {
  const pairs = columnPairs(cards);
  return (
    <div className={`h-grid h-grid-${size}`}>
      {cards.map((card, i) => (
        <PlayingCard key={card.id} card={card} size={size} paired={showPairs && pairs[i % 3]} />
      ))}
    </div>
  );
}

const VALUES: { cards: Card[]; value: string; note: string }[] = [
  { cards: [c('2', 'H'), c('2', 'S')], value: '−2', note: 'The best card in the deck' },
  { cards: [c('K', 'C')], value: '0', note: 'Kings are free' },
  { cards: [c('A', 'D')], value: '1', note: 'Aces are one' },
  { cards: [c('5', 'S'), c('9', 'H')], value: 'face', note: '3 through 10 count as printed' },
  { cards: [c('J', 'D'), c('Q', 'S')], value: '10', note: 'Jacks & queens: avoid' },
];

const QUIZ_GRID = [c('7', 'H', true, 1), c('K', 'S', true, 1), c('Q', 'D', true, 1), c('7', 'C', true, 1), c('3', 'S', true, 1), c('2', 'H', true, 1)];
const QUIZ_ANSWER = scoreGrid(QUIZ_GRID, true); // 0 + (0+3) + (10-2) = 11

const LESSONS: { title: string; body: ReactNode; visual: ReactNode }[] = [
  {
    title: 'Lowest score wins.',
    body: (
      <>
        <p>Everyone is dealt six cards, face down, in two rows of three. That's your <strong>hand</strong> for the hole.</p>
        <p>Before play starts you peek at two of them by turning them face up. After that, you'll spend each turn trying to replace big cards with small ones.</p>
        <p>Like real golf, a round has several holes. Add up your score each hole — the lowest total at the end takes the trophy.</p>
      </>
    ),
    visual: <Grid cards={[c('9', 'S', false), c('4', 'H', true), c('J', 'C', false), c('K', 'D', true), c('6', 'S', false), c('A', 'H', false)]} />,
  },
  {
    title: 'Every card is a stroke against you.',
    body: (
      <>
        <p>Small is good. Twos are actually <em>negative</em>, kings cost nothing, and the face cards jack and queen are the ones you want gone.</p>
        <p>A useful habit: anything 5 or under is a keeper; 8 and up should be swapped out when you can.</p>
      </>
    ),
    visual: (
      <div className="h-values">
        {VALUES.map((v) => (
          <div key={v.value + v.note} className="h-value">
            <div className="h-value-cards">{v.cards.map((card) => <PlayingCard key={card.id} card={card} size="sm" />)}</div>
            <div className="h-value-num mono">{v.value}</div>
            <div className="h-value-note">{v.note}</div>
          </div>
        ))}
      </div>
    ),
  },
  {
    title: 'Match a column, wipe it to zero.',
    body: (
      <>
        <p>Columns are the two cards stacked on top of each other. If both cards in a column have the <strong>same rank</strong> — two 7s, two queens — that whole column scores <strong>0</strong>.</p>
        <p>This is the big idea in Golf. A pair of queens would cost 20; paired, it costs nothing. So a high card is sometimes worth keeping if you're hunting its partner.</p>
        <p className="h-math mono">7+7 → 0 · Q+K → 10 · A+2 → −1 · total {scoreGrid([c('7', 'H'), c('Q', 'S'), c('A', 'D'), c('7', 'C'), c('K', 'H'), c('2', 'C')], true)}</p>
      </>
    ),
    visual: <Grid cards={[c('7', 'H'), c('Q', 'S'), c('A', 'D'), c('7', 'C'), c('K', 'H'), c('2', 'C')]} />,
  },
  {
    title: 'Draw one, keep the better card.',
    body: (
      <ol className="h-steps">
        <li><strong>Draw.</strong> Take the top card of the face-down <em>deck</em>, or the face-up card on top of the <em>discard pile</em>.</li>
        <li><strong>Swap it in</strong> for any card in your grid — face up or face down. The card you replace goes onto the discard pile.</li>
        <li><strong>Or toss it.</strong> If you drew from the deck and don't like it, discard it — but then you must <strong>flip one</strong> of your face-down cards.</li>
      </ol>
    ),
    visual: (
      <div className="h-turn">
        <div className="h-pile"><PlayingCard card={c('A', 'S', false, 9)} size="md" /><span className="mono">DECK</span></div>
        <div className="h-pile"><PlayingCard card={c('2', 'D', true, 9)} size="md" /><span className="mono">DISCARD</span></div>
        <div className="h-arrow" aria-hidden>
          <svg width="120" height="40" viewBox="0 0 120 40"><path d="M5 30 C 40 0, 80 0, 112 26" fill="none" stroke="var(--brass)" strokeWidth="2" strokeDasharray="5 5" /><path d="M104 18 l9 9 -12 3" fill="none" stroke="var(--brass)" strokeWidth="2" /></svg>
        </div>
        <div className="h-pile"><PlayingCard card={c('Q', 'C', true, 9)} size="md" highlight="bad" /><span className="mono">YOUR Q</span></div>
      </div>
    ),
  },
  {
    title: 'Last card up — everyone gets one more shot.',
    body: (
      <>
        <p>As soon as someone has all six cards face up, they've <strong>closed</strong> the hole. Every other player gets exactly one final turn.</p>
        <p>Then all hands are revealed and scored. Face-down cards still count — whatever they are.</p>
        <p><strong>Caddie's tip:</strong> only close when you're confident you're ahead. Closing with a high hand hands the hole to everyone else.</p>
      </>
    ),
    visual: <Grid cards={[c('3', 'S', true, 5), c('K', 'H', true, 5), c('5', 'D', true, 5), c('3', 'C', true, 5), c('A', 'S', true, 5), c('4', 'H', true, 5)]} />,
  },
];

export default function HowToPlay({ onBack }: { onBack: () => void }) {
  const [page, setPage] = useState(0);
  const [answer, setAnswer] = useState<number | null>(null);
  const total = LESSONS.length + 1;
  const isQuiz = page === LESSONS.length;
  const L = LESSONS[page];

  const options = [QUIZ_ANSWER, QUIZ_ANSWER + 14, QUIZ_ANSWER + 7].sort((a, b) => (a * 7) % 5 - (b * 7) % 5);

  return (
    <main className="howto">
      <header className="howto-top">
        <button className="btn btn-ghost btn-sm" onClick={onBack}>← Clubhouse</button>
        <div className="howto-dots" role="tablist" aria-label="Lessons">
          {Array.from({ length: total }, (_, i) => (
            <button key={i} role="tab" aria-selected={i === page} aria-label={i === LESSONS.length ? 'Quiz' : `Lesson ${i + 1}`} className={i === page ? 'on' : ''} onClick={() => setPage(i)} />
          ))}
        </div>
        <span className="mono howto-count">{page + 1} / {total}</span>
      </header>

      <AnimatePresence mode="wait">
        <motion.section
          key={page}
          className="howto-page"
          initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }}
          transition={{ duration: 0.3, ease: [0.2, 0.7, 0.2, 1] }}
        >
          {!isQuiz ? (
            <>
              <div className="howto-text">
                <h1 className="display">{L.title}</h1>
                <div className="howto-body">{L.body}</div>
              </div>
              <div className="howto-visual">{L.visual}</div>
            </>
          ) : (
            <>
              <div className="howto-text">
                <h1 className="display">What does this hand score?</h1>
                <div className="howto-body">
                  <p>All six are face up. Remember: matching columns are zero, twos are minus two, kings are free.</p>
                  <div className="quiz-options">
                    {options.map((o) => (
                      <button key={o} className={`quiz-opt ${answer === o ? (o === QUIZ_ANSWER ? 'right' : 'wrong') : ''}`} onClick={() => setAnswer(o)}>{o}</button>
                    ))}
                  </div>
                  {answer !== null && (
                    <motion.p initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="quiz-feedback">
                      {answer === QUIZ_ANSWER
                        ? `Spot on. Sevens pair off for 0, K + 3 is 3, and Q + 2 is 10 − 2 = 8. Total ${QUIZ_ANSWER}. You're ready.`
                        : `Not quite — sevens pair off for 0, K + 3 is 3, and Q + 2 is 10 − 2 = 8. That's ${QUIZ_ANSWER}.`}
                    </motion.p>
                  )}
                </div>
              </div>
              <div className="howto-visual"><Grid cards={QUIZ_GRID} showPairs={answer !== null} /></div>
            </>
          )}
        </motion.section>
      </AnimatePresence>

      <footer className="howto-nav">
        <button className="btn btn-ghost" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>Previous</button>
        {page < total - 1
          ? <button className="btn btn-primary" onClick={() => setPage((p) => p + 1)}>Next lesson</button>
          : <button className="btn btn-brass" onClick={onBack}>Back to the clubhouse</button>}
      </footer>
    </main>
  );
}
