import { useState, type FormEvent } from 'react';
import { motion } from 'framer-motion';
import { accountsAreOnline, guestProfile, login, register, type Profile } from '../lib/auth';
import Logo from '../ui/Logo';
import './Login.css';

export default function Login({ onDone }: { onDone: (p: Profile) => void }) {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const p = mode === 'signin' ? await login(username, password) : await register(username, password, displayName || username);
      onDone(p);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="login">
      <section className="login-hero">
        <div className="login-brand">
          <Logo size={56} />
          <div>
            <h1 className="display">Fairway</h1>
          </div>
        </div>
      </section>

      <motion.form
        className="login-card paper"
        onSubmit={submit}
        initial={{ rotate: -1.5, y: 20, opacity: 0 }}
        animate={{ rotate: -0.6, y: 0, opacity: 1 }}
        transition={{ type: 'spring', stiffness: 140, damping: 18 }}
      >
        <div className="seg" role="group" aria-label="Sign in or create account">
          <button type="button" aria-pressed={mode === 'signin'} onClick={() => { setMode('signin'); setError(null); }}>Sign in</button>
          <button type="button" aria-pressed={mode === 'signup'} onClick={() => { setMode('signup'); setError(null); }}>Create account</button>
        </div>

        <div className="field">
          <label htmlFor="u">Username</label>
          <input id="u" autoComplete="username" value={username} onChange={(e) => setUsername(e.target.value)} required minLength={3} />
        </div>
        {mode === 'signup' && (
          <div className="field">
            <label htmlFor="d">Name on the scorecard</label>
            <input id="d" value={displayName} onChange={(e) => setDisplayName(e.target.value)} placeholder="e.g. Sam" maxLength={24} />
          </div>
        )}
        <div className="field">
          <label htmlFor="p">Password</label>
          <input id="p" type="password" autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} value={password} onChange={(e) => setPassword(e.target.value)} required minLength={mode === 'signup' ? 8 : 1} />
        </div>

        {error && <p className="login-error" role="alert">{error}</p>}

        <button className="btn btn-primary" type="submit" disabled={busy}>
          {busy ? 'One moment…' : mode === 'signin' ? 'Sign in' : 'Create account & tee off'}
        </button>
        <button className="btn btn-ghost login-guest" type="button" onClick={() => onDone(guestProfile())}>
          Play as a guest
        </button>
        <p className="login-fine">{accountsAreOnline() ? 'Your account works on any device. Guests don\'t keep stats.' : 'Guests don\'t keep stats.'}</p>
      </motion.form>
    </main>
  );
}
