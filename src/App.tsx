import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { GameConfig } from './game/types';
import { logout, restoreSession, saveProfile, type Profile } from './lib/auth';
import { setSoundEnabled } from './lib/sfx';
import Login from './screens/Login';
import Menu from './screens/Menu';
import HowToPlay from './screens/HowToPlay';
import Game, { clearSavedRound, loadSavedRound, type Table } from './screens/Game';
import { guestProfile } from './lib/auth';

const GUEST_KEY = 'fairway.guest';

type Screen = { name: 'loading' } | { name: 'login' } | { name: 'menu' } | { name: 'howto' } | { name: 'game'; config: GameConfig; key: number; resume?: Table };

export default function App() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [screen, setScreen] = useState<Screen>({ name: 'loading' });

  // Pick up an existing sign-in (server session cookie, or a browser-only account)
  useEffect(() => {
    let cancelled = false;
    void restoreSession().then((p) => {
      if (cancelled) return;
      // A guest who refreshes stays a guest for this browser tab
      const who = p ?? (sessionStorage.getItem(GUEST_KEY) ? guestProfile() : null);
      setProfile(who);
      const saved = who ? loadSavedRound(who.username) : null;
      setScreen(saved ? { name: 'game', config: saved.config, key: Date.now(), resume: saved.table } : who ? { name: 'menu' } : { name: 'login' });
    });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => { setSoundEnabled(profile?.prefs.sound ?? true); }, [profile?.prefs.sound]);

  const updateProfile = useCallback((p: Profile) => {
    setProfile(p);
    saveProfile(p);
  }, []);

  const signOut = () => {
    void logout(profile);
    sessionStorage.removeItem(GUEST_KEY);
    clearSavedRound();
    setProfile(null);
    setScreen({ name: 'login' });
  };

  return (
    <div className="felt">
      <AnimatePresence mode="wait">
        <motion.div
          key={screen.name === 'game' ? `game-${screen.key}` : screen.name}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.28, ease: [0.2, 0.7, 0.2, 1] }}
          style={{ minHeight: '100dvh' }}
        >
          {screen.name === 'loading' && <div className="app-loading" role="status" aria-label="Loading" />}
          {screen.name === 'login' && (
            <Login onDone={(p) => { if (p.guest) sessionStorage.setItem(GUEST_KEY, '1'); else sessionStorage.removeItem(GUEST_KEY); setProfile(p); setScreen({ name: 'menu' }); }} />
          )}
          {screen.name === 'menu' && profile && (
            <Menu
              profile={profile}
              onUpdateProfile={updateProfile}
              onStart={(config) => setScreen({ name: 'game', config, key: Date.now() })}
              onHowTo={() => setScreen({ name: 'howto' })}
              onSignOut={signOut}
            />
          )}
          {screen.name === 'howto' && (
            <HowToPlay onBack={() => setScreen(profile ? { name: 'menu' } : { name: 'login' })} />
          )}
          {screen.name === 'game' && profile && (
            <Game
              config={screen.config}
              profile={profile}
              onUpdateProfile={updateProfile}
              resume={screen.resume}
              onExit={() => { clearSavedRound(); setScreen({ name: 'menu' }); }}
              onRestart={() => { clearSavedRound(); setScreen({ name: 'game', config: screen.config, key: Date.now() }); }}
            />
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
