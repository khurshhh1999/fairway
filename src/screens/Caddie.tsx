import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { Advice, GameState } from '../game/types';
import { scoreGrid } from '../game/engine';
import { summarizeForCoach } from '../lib/describe';

interface Props {
  state: GameState;
  advice: Advice | null;
  seat: number;
  tipsOn: boolean;
  showHint: boolean;
  onToggleHint: () => void;
  onToggleTips: () => void;
}

interface Msg { from: 'you' | 'caddie'; text: string; note?: string }

const QUICK = ['What should I do here?', 'How do pairs work?', 'When should I close the hole?'];

/** Rules answers that work with no Claude connection. */
function offlineAnswer(q: string, state: GameState, advice: Advice | null, seat: number): string {
  const s = q.toLowerCase();
  if (/pair|column|match/.test(s)) return 'Two cards of the same rank stacked in one column cancel out to zero. So a second queen under your queen turns 20 strokes into none.';
  if (/close|end|finish|last card|go out/.test(s)) return 'The hole ends after someone turns their sixth card face up — everyone else then gets one last turn. Only close when your showing score is lower than what the others are likely holding.';
  if (/value|worth|point|score|king|two|ace|jack|queen/.test(s)) return `Aces are 1, twos are minus 2, 3 to 10 count as printed, jacks and queens are 10, kings are 0. You are showing ${scoreGrid(state.players[seat].grid)} right now.`;
  if (/discard|deck|draw|toss|flip/.test(s)) return 'Take the discard only when you know where it goes — you must keep it. A deck card can be swapped in or tossed; if you toss it, you flip one of your face-down cards.';
  if (advice) return advice.reason;
  return 'Low cards good, high cards bad, pairs in a column are free. Ask me about a specific move when it is your turn.';
}

export default function Caddie({ state, advice, seat, tipsOn, showHint, onToggleHint, onToggleTips }: Props) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);
  const [live, setLive] = useState<boolean | null>(null);
  const scroller = useRef<HTMLDivElement>(null);

  // Only look for Claude once the caddie is switched on; with tips off the panel makes no requests at all.
  useEffect(() => {
    if (!tipsOn || live !== null) return;
    let gone = false;
    fetch('/api/coach').then((r) => r.json()).then((d) => { if (!gone) setLive(Boolean(d.configured)); }).catch(() => { if (!gone) setLive(false); });
    return () => { gone = true; };
  }, [tipsOn, live]);
  useEffect(() => { scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' }); }, [msgs, busy]);

  async function ask(question: string) {
    const text = question.trim();
    if (!text || busy || !tipsOn) return;
    setQ('');
    setMsgs((m) => [...m, { from: 'you', text }]);
    setBusy(true);
    try {
      const r = await fetch('/api/coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: text, state: summarizeForCoach(state, advice?.reason, seat) }),
      });
      const d = await r.json();
      if (r.status === 429) {
        setMsgs((m) => [...m, { from: 'caddie', text: offlineAnswer(text, state, advice, seat), note: 'from the rulebook — the caddie needs a breather, try again shortly' }]);
        return;
      }
      if (!r.ok || !d.text) throw new Error(d.error || 'failed');
      setLive(true);
      setMsgs((m) => [...m, { from: 'caddie', text: d.text }]);
    } catch {
      setLive(false);
      setMsgs((m) => [...m, { from: 'caddie', text: offlineAnswer(text, state, advice, seat), note: "from the rulebook — Claude isn't connected" }]);
    } finally {
      setBusy(false);
    }
  }

  const submit = (e: FormEvent) => { e.preventDefault(); void ask(q); };

  return (
    <section className={`caddie ${tipsOn ? '' : 'off'}`} aria-label="Caddie">
      <header className="caddie-head">
        <div className="caddie-avatar" aria-hidden>
          <svg width="30" height="30" viewBox="0 0 30 30"><circle cx="15" cy="17" r="8" fill="var(--ivory-shade)" /><path d="M6 14c0-6 4-9 9-9s9 3 9 9z" fill="var(--oxblood)" /><path d="M5 14h17c3 0 5 1 6 2H5z" fill="var(--oxblood-deep)" /></svg>
        </div>
        <div>
          <div className="display caddie-title">The Caddie</div>
          <div className="caddie-status mono">{!tipsOn ? 'OFF' : live === null ? 'CHECKING…' : live ? 'CLAUDE CONNECTED' : 'RULEBOOK MODE'}</div>
        </div>
        <label className="caddie-switch" title="Turn the caddie's advice on or off">
          <input type="checkbox" checked={tipsOn} onChange={onToggleTips} />
          <span>Tips</span>
        </label>
      </header>

      {!tipsOn ? (
        <p className="caddie-off">The caddie is off for this round.</p>
      ) : (
        <>
          <AnimatePresence mode="wait">
            {advice && (
              <motion.div key={advice.reason} className="caddie-tip" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
                <p>{advice.reason}</p>
                <button className="link-btn" onClick={onToggleHint}>{showHint ? 'Hide the highlight' : 'Show me where'}</button>
              </motion.div>
            )}
          </AnimatePresence>

          {msgs.length > 0 && (
            <div className="caddie-chat" ref={scroller}>
              {msgs.map((m, i) => (
                <motion.div key={i} className={`bubble ${m.from}`} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
                  {m.text}
                  {m.note && <span className="bubble-note">{m.note}</span>}
                </motion.div>
              ))}
              {busy && <div className="bubble caddie typing"><i /><i /><i /></div>}
            </div>
          )}

          <div className="caddie-quick">
            {QUICK.map((t) => <button key={t} onClick={() => void ask(t)} disabled={busy}>{t}</button>)}
          </div>
          <form className="caddie-ask" onSubmit={submit}>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask the caddie anything…" aria-label="Ask the caddie" maxLength={300} />
            <button className="btn btn-brass btn-sm" disabled={busy || !q.trim()}>Ask</button>
          </form>
        </>
      )}
    </section>
  );
}
