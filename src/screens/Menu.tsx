import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { Difficulty, GameConfig, Card } from '../game/types';
import type { Profile } from '../lib/auth';
import Logo from '../ui/Logo';
import PlayingCard from '../ui/PlayingCard';
import './Menu.css';

const ROSTER: Record<Difficulty, string[]> = {
  rookie: ['Marjorie', 'Pip', 'Teddy'],
  club: ['Colonel Hale', 'Ines', 'Rufus'],
  pro: ['Dev', 'Ottilie', 'The Marshal'],
};

const FAN: Card[] = [
  { id: 'fan-k', rank: 'K', suit: 'S', faceUp: true },
  { id: 'fan-2', rank: '2', suit: 'H', faceUp: true },
  { id: 'fan-7a', rank: '7', suit: 'C', faceUp: true },
  { id: 'fan-7b', rank: '7', suit: 'D', faceUp: true },
  { id: 'fan-x', rank: 'A', suit: 'S', faceUp: false },
];

interface Props {
  profile: Profile;
  onUpdateProfile: (p: Profile) => void;
  onStart: (c: GameConfig) => void;
  onHowTo: () => void;
  onSignOut: () => void;
}

export default function Menu({ profile, onUpdateProfile, onStart, onHowTo, onSignOut }: Props) {
  const [setupOpen, setSetupOpen] = useState(false);
  const [partyOpen, setPartyOpen] = useState(false);
  const s = profile.stats;

  return (
    <main className="menu">
      <header className="menu-top">
        <div className="menu-brand"><Logo size={34} /><span className="display">Fairway</span></div>
        <div className="menu-options" role="group" aria-label="Options">
          <Switch label="Caddie tips" on={profile.prefs.caddieTips} onChange={(v) => onUpdateProfile({ ...profile, prefs: { ...profile.prefs, caddieTips: v } })} />
          <Switch label="Sounds" on={profile.prefs.sound} onChange={(v) => onUpdateProfile({ ...profile, prefs: { ...profile.prefs, sound: v } })} />
        </div>
        <div className="menu-user">
          <span>Signed in as <strong>{profile.displayName}</strong>{profile.guest && ' (guest)'}{profile.local && ' (this device only)'}</span>
          <button className="btn btn-ghost btn-sm" onClick={onSignOut}>{profile.guest ? 'Sign in' : 'Sign out'}</button>
        </div>
      </header>

      <section className="menu-body">
        <div className="menu-left">
          <h1 className="display menu-title">Good to see you,<br /><em>{profile.displayName}.</em></h1>
          <p className="menu-sub">Pull up a chair. Golf is a card game where low is good, pairs are gold, and the last flip can turn everything around.</p>

          <nav className="menu-nav" aria-label="Main menu">
            <button className="menu-item primary" aria-label="New game: pick your opponents and number of holes" onClick={() => setSetupOpen(true)}>
              <span className="mi-num mono">I</span>
              <span className="mi-text"><span className="mi-title display">New game</span><span className="mi-desc">Pick your opponents and number of holes</span></span>
              <span className="mi-arrow" aria-hidden>→</span>
            </button>
            <button className="menu-item" aria-label="Pass and play: 2 to 4 friends sharing this device" onClick={() => setPartyOpen(true)}>
              <span className="mi-num mono">II</span>
              <span className="mi-text"><span className="mi-title display">Pass &amp; play</span><span className="mi-desc">2–4 friends sharing this device</span></span>
              <span className="mi-arrow" aria-hidden>→</span>
            </button>
            <button className="menu-item" aria-label="How to play: five short lessons" onClick={onHowTo}>
              <span className="mi-num mono">III</span>
              <span className="mi-text"><span className="mi-title display">How to play</span><span className="mi-desc">Five short lessons with real cards</span></span>
              <span className="mi-arrow" aria-hidden>→</span>
            </button>
          </nav>
        </div>

        <div className="menu-right">
          <div className="menu-fan" aria-hidden>
            {FAN.map((c, i) => (
              <motion.div
                key={c.id}
                className="fan-card"
                initial={{ rotate: 0, x: 0, y: 40, opacity: 0 }}
                animate={{ rotate: (i - 2) * 9, x: (i - 2) * 46, y: Math.abs(i - 2) * 9, opacity: 1 }}
                transition={{ delay: 0.15 + i * 0.07, type: 'spring', stiffness: 120, damping: 15 }}
                whileHover={{ y: Math.abs(i - 2) * 9 - 14 }}
              >
                <PlayingCard card={c} size="lg" />
              </motion.div>
            ))}
          </div>

          <div className="scorecard paper">
            <div className="sc-head"><span className="mono">MEMBER RECORD</span><span className="mono">{profile.guest ? 'GUEST' : profile.username.toUpperCase()}</span></div>
            <table>
              <tbody>
                <tr><th>Games</th><td>{s.gamesPlayed}</td><th>Wins</th><td>{s.wins}</td></tr>
                <tr><th>Holes</th><td>{s.holesPlayed}</td><th>Pairs</th><td>{s.pairsMade}</td></tr>
                <tr><th colSpan={2}>Best round</th><td colSpan={2}>{s.bestTotal ?? '—'}</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <AnimatePresence>
        {partyOpen && <PassPlayDialog name={profile.displayName} onClose={() => setPartyOpen(false)} onStart={onStart} />}
        {setupOpen && <NewGameDialog name={profile.displayName} onClose={() => setSetupOpen(false)} onStart={onStart} />}
      </AnimatePresence>
    </main>
  );
}

function NewGameDialog({ name, onClose, onStart }: { name: string; onClose: () => void; onStart: (c: GameConfig) => void }) {
  const [count, setCount] = useState(2);
  const [difficulty, setDifficulty] = useState<Difficulty | 'mixed'>('mixed');
  const [holes, setHoles] = useState(3);

  const opponents = Array.from({ length: count }, (_, i) => {
    const d: Difficulty = difficulty === 'mixed' ? (['rookie', 'club', 'pro'] as const)[i % 3] : difficulty;
    return { name: ROSTER[d][i % 3], difficulty: d };
  });

  return (
    <motion.div className="modal-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div
        role="dialog" aria-modal="true" aria-labelledby="ng-title"
        className="modal paper"
        initial={{ y: 30, rotate: 1, opacity: 0 }} animate={{ y: 0, rotate: 0, opacity: 1 }} exit={{ y: 20, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 200, damping: 22 }}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="ng-title" className="display">Book a tee time</h2>

        <div className="ng-row">
          <span className="ng-label">Opponents</span>
          <div className="seg">{[1, 2, 3].map((n) => <button key={n} aria-pressed={count === n} onClick={() => setCount(n)}>{n}</button>)}</div>
        </div>
        <div className="ng-row">
          <span className="ng-label">Skill</span>
          <div className="seg">
            {(['rookie', 'club', 'pro', 'mixed'] as const).map((d) => <button key={d} aria-pressed={difficulty === d} onClick={() => setDifficulty(d)}>{d[0].toUpperCase() + d.slice(1)}</button>)}
          </div>
        </div>
        <div className="ng-row">
          <span className="ng-label">Holes</span>
          <div className="seg">{[1, 3, 9].map((n) => <button key={n} aria-pressed={holes === n} onClick={() => setHoles(n)}>{n}</button>)}</div>
        </div>

        <div className="ng-pairing">
          <span className="ng-label">Your pairing</span>
          <ol>
            <li><strong>{name}</strong> <em>you</em></li>
            {opponents.map((o) => <li key={o.name}>{o.name} <em>{o.difficulty}</em></li>)}
          </ol>
        </div>

        <div className="ng-actions">
          <button className="btn btn-ghost" style={{ color: 'var(--ink)', boxShadow: 'inset 0 0 0 1px #cfc4a8' }} onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" autoFocus onClick={() => onStart({ humanName: name, opponents, holes })}>Tee off</button>
        </div>
      </motion.div>
    </motion.div>
  );
}

// Names are rendered as plain text, so anything printable is fine; only markup brackets and control characters go.
const cleanName = (s: string) => [...s.replace(/[<>\u0000-\u001F\u007F\u200B-\u200F\u202A-\u202E]/g, '')].slice(0, 14).join('');

function PassPlayDialog({ name, onClose, onStart }: { name: string; onClose: () => void; onStart: (c: GameConfig) => void }) {
  const [names, setNames] = useState<string[]>([cleanName(name) || 'Player 1', '']);
  const [bots, setBots] = useState(0);
  const [holes, setHoles] = useState(3);

  const maxBots = 4 - names.length;
  const botCount = Math.min(bots, maxBots);
  const finalNames = names.map((n, i) => n.trim() || `Player ${i + 1}`);
  const duplicate = new Set(finalNames.map((n) => n.toLowerCase())).size !== finalNames.length;
  const setName = (i: number, v: string) => setNames((ns) => ns.map((n, k) => (k === i ? cleanName(v) : n)));

  const start = () => {
    const taken = new Set(finalNames.map((n) => n.toLowerCase()));
    const pool = [...ROSTER.club, ...ROSTER.pro].filter((n) => !taken.has(n.toLowerCase()));
    onStart({
      humanName: finalNames[0],
      extraHumans: finalNames.slice(1),
      opponents: Array.from({ length: botCount }, (_, i) => ({ name: pool[i], difficulty: 'club' as Difficulty })),
      holes,
    });
  };

  return (
    <motion.div className="modal-scrim" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
      <motion.div
        role="dialog" aria-modal="true" aria-labelledby="pp-title"
        className="modal paper"
        initial={{ y: 30, rotate: 1, opacity: 0 }} animate={{ y: 0, rotate: 0, opacity: 1 }} exit={{ y: 20, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 200, damping: 22 }}
        onClick={(e) => e.stopPropagation()}
      >
        <h2 id="pp-title" className="display">Who's playing?</h2>
        <p className="pp-note">Everyone shares this screen. The table turns to whoever's up, so just pass it along.</p>

        <div className="pp-names">
          {names.map((n, i) => (
            <div className="pp-name" key={i}>
              <span className="mono pp-seat">{i + 1}</span>
              <input value={n} onChange={(e) => setName(i, e.target.value)} placeholder={`Player ${i + 1}`} aria-label={`Player ${i + 1} name`} autoFocus={i === 1} />
              {names.length > 2 && <button type="button" className="pp-remove" aria-label={`Remove player ${i + 1}`} onClick={() => setNames((ns) => ns.filter((_, k) => k !== i))}>×</button>}
            </div>
          ))}
          {names.length < 4 && <button type="button" className="pp-add" onClick={() => setNames((ns) => [...ns, ''])}>+ Add a player</button>}
        </div>

        {maxBots > 0 && (
          <div className="ng-row">
            <span className="ng-label">Computer players</span>
            <div className="seg">{Array.from({ length: maxBots + 1 }, (_, n) => <button key={n} aria-pressed={botCount === n} onClick={() => setBots(n)}>{n}</button>)}</div>
          </div>
        )}
        <div className="ng-row">
          <span className="ng-label">Holes</span>
          <div className="seg">{[1, 3, 9].map((n) => <button key={n} aria-pressed={holes === n} onClick={() => setHoles(n)}>{n}</button>)}</div>
        </div>

        {duplicate && <p className="login-error" role="alert" style={{ margin: 0, color: 'var(--oxblood)', fontSize: 14 }}>Two players have the same name — change one so the scorecard makes sense.</p>}

        <div className="ng-actions">
          <button className="btn btn-ghost" style={{ color: 'var(--ink)', boxShadow: 'inset 0 0 0 1px #cfc4a8' }} onClick={onClose}>Cancel</button>
          <button className="btn btn-primary" disabled={duplicate} onClick={start}>Tee off</button>
        </div>
      </motion.div>
    </motion.div>
  );
}

function Switch({ label, on, onChange }: { label: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} className={`switch ${on ? 'on' : ''}`} onClick={() => onChange(!on)}>
      <span className="switch-label">{label}</span>
      <span className="switch-track" aria-hidden><span className="switch-knob" /></span>
      <span className="switch-state mono" aria-hidden>{on ? 'ON' : 'OFF'}</span>
    </button>
  );
}
