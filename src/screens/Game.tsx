import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { AnimatePresence, LayoutGroup, motion } from 'framer-motion';
import type { Action, Card, GameConfig, GameState } from '../game/types';
import { createGame, reduce, scoreGrid, columnPairs, totalScore, winnerIndices } from '../game/engine';
import { chooseAction, adviseHuman } from '../game/ai';
import type { Profile } from '../lib/auth';
import { sfx } from '../lib/sfx';
import { narrateAction, short } from '../lib/describe';
import PlayingCard from '../ui/PlayingCard';
import Caddie from './Caddie';
import Scorecard from './Scorecard';
import RulesSheet from './RulesSheet';
import './Game.css';

type HL = 'none' | 'target' | 'good' | 'bad' | 'hint';

interface Props {
  config: GameConfig;
  profile: Profile;
  onUpdateProfile: (p: Profile) => void;
  onExit: () => void;
  onRestart: () => void;
  resume?: Table; // a saved round to pick up
}

const AI_DELAY = { setup: 420, draw: 850, holding: 950, flip: 700 } as const;

function sameAction(a: Action | undefined, b: Action) {
  return !!a && JSON.stringify(a) === JSON.stringify(b);
}

export interface Table { game: GameState; log: string[] } // log is newest first

// A round in progress is kept in this browser so a refresh (or an accidental swipe-back) doesn't lose it.
const ROUND_KEY = 'fairway.round.v1';
export function loadSavedRound(username: string): { config: GameConfig; table: Table } | null {
  try {
    const d = JSON.parse(localStorage.getItem(ROUND_KEY) || 'null');
    if (!d || d.user !== username || !d.table?.game?.players || d.table.game.phase === 'game-over') return null;
    return { config: d.config, table: d.table };
  } catch { return null; }
}
export const clearSavedRound = () => localStorage.removeItem(ROUND_KEY);

function tableReducer(t: Table, action: Action): Table {
  const game = reduce(t.game, action);
  if (game === t.game) return t;
  return { game, log: [...narrateAction(t.game, action, game).reverse(), ...t.log].slice(0, 30) };
}

export default function Game({ config, profile, onUpdateProfile, onExit, onRestart, resume }: Props) {
  const [table, dispatch] = useReducer(tableReducer, config, (c): Table => resume ?? { game: createGame(c), log: ['Hole 1: cards are dealt.'] });
  const { game: state, log } = table;

  useEffect(() => {
    if (state.phase === 'game-over') { clearSavedRound(); return; }
    try { localStorage.setItem(ROUND_KEY, JSON.stringify({ user: profile.username, config, table })); } catch { /* storage full or blocked: play on */ }
  }, [table, state.phase, config, profile.username]);
  const [showHint, setShowHint] = useState(profile.prefs.caddieTips);
  const [overlay, setOverlay] = useState<'none' | 'hole' | 'final'>('none');
  const [confirmExit, setConfirmExit] = useState(false);
  const [rulesOpen, setRulesOpen] = useState(false);
  const statsDone = useRef(false);
  const holeCounted = useRef(resume?.game.phase === 'hole-over' ? resume.game.hole : 0); // don't count a resumed hole twice


  // Pass-and-play: several humans share the device. The bottom seat always shows whoever is acting.
  const multi = state.players.filter((p) => p.isHuman).length > 1;
  const you = multi ? -1 : 0; // seat addressed as "You"; nobody in pass-and-play
  const turnPhase = state.phase === 'draw' || state.phase === 'holding' || state.phase === 'flip';
  const activeHuman = state.phase === 'setup'
    ? state.players.findIndex((p, i) => p.isHuman && state.setupFlips[i] < 2)
    : turnPhase && state.players[state.current].isHuman ? state.current : -1;
  const lastViewer = useRef(0);
  const viewer = activeHuman >= 0 ? activeHuman : lastViewer.current;
  lastViewer.current = viewer;
  const [handoff, setHandoff] = useState<string | null>(null);

  const me = state.players[viewer];
  const myTurn = turnPhase && state.current === viewer && me.isHuman;
  const tipsOn = profile.prefs.caddieTips;
  // With the caddie switched off there is no advice at all: nothing is computed, highlighted or shown.
  const advice = useMemo(() => (tipsOn ? adviseHuman(state, viewer) : null), [state, viewer, tipsOn]);
  const hintAction = tipsOn && showHint ? advice?.action : undefined;

  // Sounds from engine events
  useEffect(() => {
    const e = state.lastEvent;
    if (!e) return;
    if (e.kind === 'draw' || e.kind === 'swap' || e.kind === 'discard') sfx.snap();
    if (e.kind === 'flip' || e.kind === 'setup-flip') sfx.flip();
    if (e.kind === 'reshuffle' || e.kind === 'deal') sfx.shuffle();
    if (e.kind === 'close') sfx.chime();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.lastEvent]);

  // AI driver (paused while the rules sheet is open, so nothing happens behind it)
  useEffect(() => {
    if (rulesOpen) return;
    if (state.phase === 'hole-over' || state.phase === 'game-over') return;
    let actor: number | null = null;
    if (state.phase === 'setup') {
      const i = state.players.findIndex((p, idx) => !p.isHuman && state.setupFlips[idx] < 2);
      actor = i >= 0 ? i : null;
    } else if (!state.players[state.current].isHuman) {
      actor = state.current;
    }
    if (actor === null) return;
    const t = setTimeout(() => dispatch(chooseAction(state, actor!)), AI_DELAY[state.phase as keyof typeof AI_DELAY] ?? 700);
    return () => clearTimeout(t);
  }, [state, rulesOpen]);

  useEffect(() => {
    if (!rulesOpen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setRulesOpen(false); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [rulesOpen]);

  // Hole end → overlay (after reveal animation) + stats
  useEffect(() => {
    if (state.phase !== 'hole-over') { setOverlay('none'); return; }
    if (holeCounted.current !== state.hole) {
      holeCounted.current = state.hole;
      const pairs = columnPairs(me.grid).filter(Boolean).length;
      if (!multi) onUpdateProfile({ ...profile, stats: { ...profile.stats, holesPlayed: profile.stats.holesPlayed + 1, pairsMade: profile.stats.pairsMade + pairs } });
    }
    const t = setTimeout(() => { setOverlay('hole'); sfx.chime(); }, 1300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phase, state.hole]);

  useEffect(() => {
    if (state.phase !== 'game-over' || statsDone.current) return;
    statsDone.current = true;
    setOverlay('final');
    const won = multi || winnerIndices(state).includes(0);
    if (won) sfx.win(); else sfx.chime();
    if (multi) return; // member stats only track solo rounds
    const total = totalScore(state.players[0]);
    const s = profile.stats;
    onUpdateProfile({ ...profile, stats: { ...s, gamesPlayed: s.gamesPlayed + 1, wins: s.wins + (won ? 1 : 0), bestTotal: s.bestTotal === null ? total : Math.min(s.bestTotal, total) } });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.phase]);

  // Pass-and-play: announce whose turn it is when the seat changes
  useEffect(() => {
    if (!multi || state.phase === 'hole-over' || state.phase === 'game-over') return;
    setHandoff(state.players[viewer].name);
    const t = setTimeout(() => setHandoff(null), 1700);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewer, multi, state.hole]);

  // Hide the hint again after each human action, so "show me" is per-decision
  useEffect(() => { setShowHint(profile.prefs.caddieTips); }, [state.phase, state.current, profile.prefs.caddieTips]);

  const act = (a: Action) => dispatch(a);

  // --- human click targets -------------------------------------------------
  function gridTarget(index: number): { onClick?: () => void; highlight: HL } {
    const card = me.grid[index];
    let action: Action | null = null;
    if (state.phase === 'setup' && activeHuman === viewer && !card.faceUp) action = { type: 'SETUP_FLIP', player: viewer, index };
    else if (myTurn && state.phase === 'holding') action = { type: 'SWAP', index };
    else if (myTurn && state.phase === 'flip' && !card.faceUp) action = { type: 'FLIP', index };
    if (!action) return { highlight: 'none' };
    const a = action;
    return { onClick: () => act(a), highlight: sameAction(hintAction, a) ? 'hint' : 'target' };
  }

  const deckTop = state.deck[state.deck.length - 1] ?? null;
  const discardTop = state.discard[state.discard.length - 1] ?? null;
  const discardUnder = state.discard[state.discard.length - 2] ?? null;

  const deckAction: Action | null = myTurn && state.phase === 'draw' && deckTop ? { type: 'DRAW_DECK' } : null;
  const discardAction: Action | null = myTurn
    ? state.phase === 'draw' && discardTop ? { type: 'DRAW_DISCARD' }
      : state.phase === 'holding' && state.held?.from === 'deck' ? { type: 'DISCARD_HELD' } : null
    : null;
  const hlFor = (a: Action | null): HL => (a ? (sameAction(hintAction, a) ? 'hint' : 'target') : 'none');

  const instruction = getInstruction(state, viewer, multi);
  const others = state.players.map((_, k) => (viewer + k) % state.players.length).slice(1);
  const currentName = state.current === you ? 'Your' : `${state.players[state.current].name}'s`;

  return (
    <main className="game">
      <header className="game-top">
        <div className="game-top-actions">
          <button className="btn btn-ghost btn-sm" onClick={() => (state.phase === 'game-over' ? onExit() : setConfirmExit(true))}>← Clubhouse</button>
          <button className="btn btn-ghost btn-sm" aria-haspopup="dialog" onClick={() => setRulesOpen(true)}>Rules</button>
        </div>
        <div className="game-hole">
          <span className="game-hole-label">Hole</span>
          <span className="display game-hole-num">{state.hole}<small> / {config.holes}</small></span>
        </div>
        <div className="game-turn mono" aria-live="polite">
          {state.phase === 'setup' ? 'TEEING UP' : state.phase === 'hole-over' ? 'HOLE COMPLETE' : state.phase === 'game-over' ? 'ROUND OVER' : `${currentName.toUpperCase()} SHOT`}
          {state.closer !== null && state.phase !== 'hole-over' && state.phase !== 'game-over' && <span className="final-tag">FINAL TURNS</span>}
        </div>
      </header>

      <div className="game-layout">
        <LayoutGroup id={`hole-${state.hole}`}>
          <section className="table" key={state.hole}>
            <div className={`opponents n${state.players.length - 1}`}>
              {others.map((i) => {
                const p = state.players[i];
                const pairs = columnPairs(p.grid);
                return (
                  <div key={p.id} className={`seat ${state.current === i && state.phase !== 'setup' && state.phase !== 'hole-over' ? 'active' : ''}`}>
                    <div className="seat-head">
                      <span className="seat-name display">{p.name}</span>
                      {p.difficulty && <span className={`seat-tag ${p.difficulty}`}>{p.difficulty}</span>}
                      <span className="seat-score mono" title="Visible score">{scoreGrid(p.grid, state.phase === 'hole-over' || state.phase === 'game-over')}</span>
                    </div>
                    <div className="grid grid-sm">
                      {p.grid.map((c, idx) => (
                        <DealIn key={c.id} delay={(i * 6 + idx) * 0.03}>
                          <PlayingCard card={c} size="sm" layoutId={c.id} paired={pairs[idx % 3]} />
                        </DealIn>
                      ))}
                    </div>
                    {state.closer === i && <span className="seat-closed mono">CLOSED</span>}
                  </div>
                );
              })}
            </div>

            <div className="center">
              <div className="pile">
                <div className="deck-stack" aria-hidden>
                  {state.deck.length > 1 && <div className="deck-shadow" style={{ height: Math.min(14, state.deck.length / 3) }} />}
                </div>
                {deckTop ? (
                  <PlayingCard key={deckTop.id} card={deckTop} faceUp={false} size="md" layoutId={deckTop.id}
                    onClick={deckAction ? () => act(deckAction) : undefined} highlight={hlFor(deckAction)} label="Draw from the deck" />
                ) : <PlayingCard card={null} size="md" />}
                <span className="pile-label mono">DECK · {state.deck.length}</span>
              </div>

              <div className="pile held-slot">
                {/* Fixed-size box: the drawn card sits on top of the empty outline, so the row never changes height */}
                <div className="held-box">
                  <AnimatePresence>
                    {state.held && (
                      <motion.div key={state.held.card.id} className="held-wrap" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                        <PlayingCard card={state.held.card} faceUp size="lg" layoutId={state.held.card.id} highlight={state.players[state.current].isHuman ? 'good' : 'none'} />
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
                <span className="pile-label mono">{state.held ? (state.current === you || (multi && state.current === viewer) ? 'IN YOUR HAND' : `${state.players[state.current].name.toUpperCase()} HOLDS`) : 'DRAWN CARD'}</span>
              </div>

              <div className="pile">
                <div className="discard-stack">
                  {discardUnder && <div className="under"><PlayingCard key={discardUnder.id} card={discardUnder} faceUp size="md" layoutId={discardUnder.id} /></div>}
                  <div className="top">
                  {discardTop ? (
                    <PlayingCard key={discardTop.id} card={discardTop} faceUp size="md" layoutId={discardTop.id}
                      onClick={discardAction ? () => act(discardAction) : undefined} highlight={hlFor(discardAction)}
                      label={discardAction?.type === 'DISCARD_HELD' ? 'Discard the drawn card' : `Take ${short(discardTop)} from the discard pile`} />
                  ) : <PlayingCard card={null} size="md" />}
                  </div>
                  {discardAction?.type === 'DISCARD_HELD' && (
                    <button className="toss-btn" onClick={() => act({ type: 'DISCARD_HELD' })}>Toss it</button>
                  )}
                </div>
                <span className="pile-label mono">DISCARD</span>
              </div>
            </div>

            <div className={`my-seat ${myTurn || (state.phase === 'setup' && activeHuman === viewer) ? 'active' : ''}`}>
              {/* The paper strip stays put (fixed height on phones); only its text fades between messages */}
              <div className={`instruction ${tipsOn ? 'with-tip' : ''}`}>
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div key={instruction} className="instruction-body" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -3 }} transition={{ duration: 0.16 }}>
                    <span className="instruction-text">{instruction}</span>
                    {advice && (
                      <span className="instruction-tip">
                        <strong>Caddie:</strong> <span className="tip-full">{advice.reason}</span><span className="tip-short">{tipHeadline(advice.reason)}</span>
                      </span>
                    )}
                  </motion.div>
                </AnimatePresence>
              </div>
              <div className="grid grid-md">
                {me.grid.map((c, idx) => {
                  const t = gridTarget(idx);
                  return (
                    <DealIn key={c.id} delay={0.2 + idx * 0.05}>
                      <PlayingCard card={c} size="md" layoutId={c.id} onClick={t.onClick} highlight={t.highlight} paired={columnPairs(me.grid)[idx % 3]} />
                    </DealIn>
                  );
                })}
              </div>
              <div className="my-head">
                <span className="display">{me.name}</span>
                <span className="mono my-score">Showing <strong>{scoreGrid(me.grid, state.phase === 'hole-over' || state.phase === 'game-over')}</strong></span>
                <span className="mono my-score">Total <strong>{totalScore(me)}</strong></span>
              </div>
            </div>
          </section>
        </LayoutGroup>

        <aside className="side">
          <Caddie
            state={state}
            advice={advice}
            seat={viewer}
            tipsOn={tipsOn}
            showHint={showHint}
            onToggleHint={() => setShowHint((v) => !v)}
            onToggleTips={() => onUpdateProfile({ ...profile, prefs: { ...profile.prefs, caddieTips: !profile.prefs.caddieTips } })}
          />
          <Scorecard state={state} you={you} />
          <div className="log paper">
            <div className="log-head mono">PLAY-BY-PLAY</div>
            <ol>
              {log.slice(0, 7).map((l, i) => <li key={log.length - i} style={{ opacity: 1 - i * 0.11 }}>{l}</li>)}
            </ol>
          </div>
        </aside>
      </div>

      <AnimatePresence>
        {overlay === 'hole' && state.phase === 'hole-over' && (
          <HoleSummary key="hole-summary" state={state} you={you} onNext={() => { setOverlay('none'); act({ type: 'NEXT_HOLE' }); }} />
        )}
        {overlay === 'final' && state.phase === 'game-over' && (
          <FinalSummary key="final-summary" state={state} you={you} onAgain={onRestart} onExit={onExit} />
        )}
        {handoff && (
          <motion.div key={`handoff-${handoff}`} className="handoff" initial={{ opacity: 0, y: -16, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -10 }} transition={{ type: 'spring', stiffness: 260, damping: 22 }} role="status">
            <span className="display">{handoff}</span> — you're up
          </motion.div>
        )}
        {rulesOpen && <RulesSheet key="rules" onClose={() => setRulesOpen(false)} />}
        {confirmExit && (
          <motion.div key="confirm-exit" className="modal-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setConfirmExit(false)}>
            <motion.div className="modal paper small" role="dialog" aria-modal="true" initial={{ y: 20 }} animate={{ y: 0 }} onClick={(e) => e.stopPropagation()}>
              <h2 className="display">Leave the course?</h2>
              <p style={{ color: 'var(--ink-soft)', margin: 0 }}>This round won't be saved.</p>
              <div className="ng-actions">
                <button className="btn btn-ghost" style={{ color: 'var(--ink)', boxShadow: 'inset 0 0 0 1px #cfc4a8' }} onClick={() => setConfirmExit(false)}>Keep playing</button>
                <button className="btn btn-ghost" style={{ color: 'var(--ink)', boxShadow: 'inset 0 0 0 1px #cfc4a8' }} onClick={onRestart}>Restart round</button>
                <button className="btn btn-primary" autoFocus onClick={onExit}>Leave</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}

function DealIn({ children, delay }: { children: React.ReactNode; delay: number }) {
  return (
    <motion.div initial={{ opacity: 0, y: -30, scale: 0.85 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ delay, type: 'spring', stiffness: 260, damping: 22 }}>
      {children}
    </motion.div>
  );
}

/** The first clause of a caddie reason ("Swap the Queen for your face-up 9"), for the short tip on phones. */
function tipHeadline(reason: string): string {
  const head = reason.split(/[:.]/, 1)[0].trim();
  return head ? `${head}.` : reason;
}

function getInstruction(s: GameState, seat: number, multi: boolean): string {
  const me = s.players[seat];
  const who = multi ? `${me.name}: ` : '';
  if (s.phase === 'setup') {
    const left = 2 - s.setupFlips[seat];
    if (left > 0) return who + (left === 2 ? (multi ? 'tap any two of your cards to turn them face up.' : 'Tee up: tap any two of your cards to turn them face up.') : (multi ? 'one more — tap a second card.' : 'One more — tap a second card to turn it up.'));
    return 'Waiting for the others to turn up their two cards…';
  }
  if (s.phase === 'hole-over') return 'Hole complete — all cards revealed.';
  if (s.phase === 'game-over') return 'That\'s the round!';
  if (s.current !== seat || !me.isHuman) return `${s.players[s.current].name} is thinking…`;
  const top = s.discard[s.discard.length - 1];
  const finalNote = s.closer !== null ? ' Your final turn!' : '';
  if (s.phase === 'draw') return `${multi ? `${me.name}, your` : 'Your'} shot: draw from the deck, or take the ${top ? short(top) : 'top card'} from the discard.${finalNote}`;
  if (s.phase === 'holding') {
    if (s.held?.from === 'discard') return `${who}Tap one of your cards to swap the ${short(s.held.card)} in. (Discard pickups must be kept.)`;
    return `${who}Swap the ${s.held ? short(s.held.card) : 'card'} into your grid — or toss it on the discard pile.`;
  }
  if (s.phase === 'flip') return `${who}You tossed it — now tap one of your face-down cards to flip it. (${me.grid.filter((c: Card) => !c.faceUp).length} left)`;
  return '';
}

function HoleSummary({ state, you, onNext }: { state: GameState; you: number; onNext: () => void }) {
  const [peek, setPeek] = useState(false);
  const last = state.hole;
  const rows = state.players.map((p, i) => ({ i, name: p.name, hole: p.holeScores[last - 1], total: totalScore(p) })).sort((a, b) => a.hole - b.hole);
  const isLast = state.hole >= state.config.holes;
  if (peek) {
    return (
      <motion.div className="peek-bar" initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ opacity: 0 }}>
        <button className="btn btn-brass btn-sm" onClick={() => setPeek(false)}>Show the scores</button>
      </motion.div>
    );
  }
  return (
    <motion.div className="modal-scrim soft" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div className="modal paper" role="dialog" aria-modal="true" initial={{ y: 40, rotate: -1 }} animate={{ y: 0, rotate: 0 }} transition={{ type: 'spring', stiffness: 180, damping: 20 }}>
        <h2 className="display">{rows[0].i === you ? `You took hole ${last}.` : `${rows[0].name} took hole ${last}.`}</h2>
        <table className="sum-table">
          <thead><tr><th>Player</th><th>This hole</th><th>Total</th></tr></thead>
          <tbody>
            {rows.map((r, k) => (
              <motion.tr key={r.i} className={r.i === you ? 'me' : ''} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 + k * 0.08 }}>
                <td>{r.name}</td><td className="mono">{r.hole}</td><td className="mono">{r.total}</td>
              </motion.tr>
            ))}
          </tbody>
        </table>
        <div className="ng-actions">
          <button className="btn btn-ghost peek-btn" style={{ color: 'var(--ink)', boxShadow: 'inset 0 0 0 1px #cfc4a8' }} onClick={() => setPeek(true)}>See the table</button>
          <button className="btn btn-primary" autoFocus onClick={onNext}>{isLast ? 'Sign the final card' : `Walk to hole ${last + 1}`}</button>
        </div>
      </motion.div>
    </motion.div>
  );
}

function FinalSummary({ state, you, onAgain, onExit }: { state: GameState; you: number; onAgain: () => void; onExit: () => void }) {
  const winners = winnerIndices(state);
  const youWon = winners.includes(you);
  const rows = state.players.map((p, i) => ({ i, name: p.name, total: totalScore(p) })).sort((a, b) => a.total - b.total);
  return (
    <motion.div className="modal-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div className="modal paper final" role="dialog" aria-modal="true" initial={{ scale: 0.9, y: 30 }} animate={{ scale: 1, y: 0 }} transition={{ type: 'spring', stiffness: 160, damping: 16 }}>
        <motion.div className="trophy" initial={{ rotate: -20, scale: 0 }} animate={{ rotate: 0, scale: 1 }} transition={{ delay: 0.2, type: 'spring' }} aria-hidden>
          <svg width="64" height="64" viewBox="0 0 64 64"><path d="M20 10h24v10a12 12 0 0 1-24 0z" fill="var(--brass)" /><path d="M20 14h-7a7 7 0 0 0 7 9M44 14h7a7 7 0 0 1-7 9" fill="none" stroke="var(--brass)" strokeWidth="3" /><rect x="29" y="32" width="6" height="10" fill="var(--brass)" /><rect x="22" y="42" width="20" height="6" rx="1" fill="var(--oxblood)" /></svg>
        </motion.div>
        <h2 className="display" style={{ textAlign: 'center' }}>{youWon ? (winners.length > 1 ? 'A shared win!' : 'You win the round!') : winners.length > 1 ? `${winners.map((w) => state.players[w].name).join(' & ')} share it.` : `${state.players[winners[0]].name} wins it.`}</h2>
        <table className="sum-table">
          <thead><tr><th>#</th><th>Player</th><th>Total</th></tr></thead>
          <tbody>{rows.map((r, k) => <tr key={r.i} className={r.i === you ? 'me' : ''}><td className="mono">{k + 1}</td><td>{r.name}</td><td className="mono">{r.total}</td></tr>)}</tbody>
        </table>
        <div className="ng-actions">
          <button className="btn btn-ghost" style={{ color: 'var(--ink)', boxShadow: 'inset 0 0 0 1px #cfc4a8' }} onClick={onExit}>Clubhouse</button>
          <button className="btn btn-primary" autoFocus onClick={onAgain}>Play again</button>
        </div>
      </motion.div>
    </motion.div>
  );
}
