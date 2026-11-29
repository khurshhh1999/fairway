// Accounts. Real accounts live on the server (/api/account): salted scrypt hashes in the database and an
// HttpOnly session cookie, so one login works on every device. If the server has no database configured,
// sign-up falls back to accounts kept in this browser only, and the UI says so.
export interface Stats {
  gamesPlayed: number;
  wins: number;
  bestTotal: number | null; // lowest total in a completed game
  holesPlayed: number;
  pairsMade: number;
}

export interface Profile {
  username: string;
  displayName: string;
  createdAt: number;
  guest?: boolean;
  local?: boolean; // stored in this browser only
  stats: Stats;
  prefs: { caddieTips: boolean; sound: boolean };
}

export const emptyStats = (): Stats => ({ gamesPlayed: 0, wins: 0, bestTotal: null, holesPlayed: 0, pairsMade: 0 });

export function guestProfile(): Profile {
  return { username: 'guest', displayName: 'Guest', createdAt: Date.now(), guest: true, stats: emptyStats(), prefs: { caddieTips: true, sound: true } };
}

// ---- server accounts --------------------------------------------------------
let serverAccounts: boolean | null = null; // null = not checked yet
export const accountsAreOnline = () => serverAccounts === true;

async function post(body: Record<string, unknown>): Promise<{ ok: boolean; status: number; data: { profile?: Profile; error?: string } }> {
  const r = await fetch('/api/account', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify(body),
  });
  let data: { profile?: Profile; error?: string } = {};
  try { data = await r.json(); } catch { /* non-JSON error page */ }
  return { ok: r.ok, status: r.status, data };
}

/** Who is signed in? Checks the server session first, then a browser-only account. */
export async function restoreSession(): Promise<Profile | null> {
  try {
    const r = await fetch('/api/account', { credentials: 'same-origin' });
    const d = (await r.json()) as { available?: boolean; profile?: Profile | null };
    serverAccounts = Boolean(d.available);
    if (d.profile) return d.profile;
  } catch {
    serverAccounts = false;
  }
  return serverAccounts ? null : localCurrent();
}

export async function register(username: string, password: string, displayName?: string): Promise<Profile> {
  if (serverAccounts === false) return localRegister(username, password, displayName);
  const { ok, status, data } = await post({ action: 'register', username, password, displayName });
  if (status === 503 && data.error === 'unavailable') { serverAccounts = false; return localRegister(username, password, displayName); }
  if (!ok || !data.profile) throw new Error(data.error && data.error !== 'forbidden' ? data.error : 'Could not create the account. Try again.');
  return data.profile;
}

export async function login(username: string, password: string): Promise<Profile> {
  if (serverAccounts === false) return localLogin(username, password);
  const { ok, status, data } = await post({ action: 'login', username, password });
  if (status === 503 && data.error === 'unavailable') { serverAccounts = false; return localLogin(username, password); }
  if (!ok || !data.profile) throw new Error(data.error && data.error !== 'forbidden' ? data.error : 'Could not sign in. Try again.');
  return data.profile;
}

export async function logout(p: Profile | null): Promise<void> {
  localStorage.removeItem(SESSION_KEY);
  if (p && !p.guest && !p.local) { try { await post({ action: 'logout' }); } catch { /* offline: cookie expires on its own */ } }
}

/** Save stats and settings. Fire-and-forget: a failed save never interrupts play. */
export function saveProfile(p: Profile) {
  if (p.guest) return;
  if (p.local) { localSave(p); return; }
  void post({ action: 'save', stats: p.stats, prefs: p.prefs }).catch(() => undefined);
}

// ---- browser-only fallback --------------------------------------------------
interface StoredUser { profile: Profile; salt: string; hash: string }
const USERS_KEY = 'fairway.users.v1';
const SESSION_KEY = 'fairway.session.v1';

function loadUsers(): Record<string, StoredUser> {
  try { return JSON.parse(localStorage.getItem(USERS_KEY) || '{}'); } catch { return {}; }
}
const saveUsers = (u: Record<string, StoredUser>) => localStorage.setItem(USERS_KEY, JSON.stringify(u));

async function hash(password: string, salt: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}:${password}`));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
}
const randomSalt = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
const norm = (s: string) => s.trim().toLowerCase();

async function localRegister(username: string, password: string, displayName?: string): Promise<Profile> {
  const key = norm(username);
  if (!/^[a-z0-9_.-]{3,20}$/.test(key)) throw new Error('Username must be 3–20 letters, numbers, dots, dashes or underscores.');
  if (password.length < 8) throw new Error('Password needs at least 8 characters.');
  const users = loadUsers();
  if (users[key]) throw new Error('That username is taken on this device.');
  const salt = randomSalt();
  const profile: Profile = { username: key, displayName: (displayName || username).trim().slice(0, 24), createdAt: Date.now(), local: true, stats: emptyStats(), prefs: { caddieTips: true, sound: true } };
  users[key] = { profile, salt, hash: await hash(password, salt) };
  saveUsers(users);
  localStorage.setItem(SESSION_KEY, key);
  return profile;
}

async function localLogin(username: string, password: string): Promise<Profile> {
  const key = norm(username);
  const u = loadUsers()[key];
  if (!u || (await hash(password, u.salt)) !== u.hash) throw new Error('Username or password is incorrect.');
  localStorage.setItem(SESSION_KEY, key);
  return { ...u.profile, local: true };
}

function localCurrent(): Profile | null {
  const key = localStorage.getItem(SESSION_KEY);
  const u = key ? loadUsers()[key] : undefined;
  return u ? { ...u.profile, local: true } : null;
}

function localSave(p: Profile) {
  const users = loadUsers();
  if (!users[p.username]) return;
  users[p.username].profile = p;
  saveUsers(users);
}
