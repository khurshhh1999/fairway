import { motion } from 'framer-motion';
import PlayingCard from '../ui/PlayingCard';
import { VALUES } from './cardValues';

/** Quick rules reference that opens over the table mid-round. Closing it leaves the round exactly as it was. */
export default function RulesSheet({ onClose }: { onClose: () => void }) {
  return (
    <motion.div className="modal-scrim rules-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div
        className="modal paper rules-sheet" role="dialog" aria-modal="true" aria-labelledby="rules-title"
        initial={{ y: 20 }} animate={{ y: 0 }} onClick={(e) => e.stopPropagation()}
      >
        <div className="rules-head">
          <h2 id="rules-title" className="display">How to play</h2>
          <button className="btn btn-ghost btn-sm rules-close" autoFocus onClick={onClose}>Close</button>
        </div>

        <section>
          <h3 className="display">Lowest score wins</h3>
          <p>You hold six cards in two rows of three, face down. Each hole starts with you turning two of them up; from there, swap big cards for small ones. Add up every hole — the lowest total at the end of the round takes it.</p>
        </section>

        <section>
          <h3 className="display">What cards are worth</h3>
          <ul className="rules-values">
            {VALUES.map((v) => (
              <li key={v.value + v.note}>
                <span className="rules-value-cards">{v.cards.map((card) => <PlayingCard key={card.id} card={card} size="sm" />)}</span>
                <span className="rules-value-num mono">{v.value}</span>
                <span>{v.note}</span>
              </li>
            ))}
          </ul>
          <p>Two cards of the <strong>same rank in one column</strong> cancel out: that column scores 0.</p>
        </section>

        <section>
          <h3 className="display">Your turn</h3>
          <ol className="rules-steps">
            <li><strong>Draw</strong> the top card of the deck, or take the face-up card on the discard pile.</li>
            <li><strong>Swap it in</strong> for any card in your grid, face up or face down. The old card goes on the discard pile.</li>
            <li><strong>Or toss it</strong> — deck cards only — and flip one of your face-down cards instead. A card taken from the discard must be kept.</li>
          </ol>
        </section>

        <section>
          <h3 className="display">Ending a hole</h3>
          <p>When someone turns their sixth card face up, everyone else gets one last turn. Then every card is revealed and scored — face-down cards count too.</p>
        </section>

        <button className="btn btn-primary" onClick={onClose}>Back to the table</button>
      </motion.div>
    </motion.div>
  );
}
