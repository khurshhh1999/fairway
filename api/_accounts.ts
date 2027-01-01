// Server-side accounts: salted scrypt password hashes, random session tokens in an HttpOnly cookie.
import { createHash, randomBytes, scrypt as scryptCb, timingSafeEqual } from 'node:crypto';
import { store, storeAvailable } from './_store.js';

export interface AccountMeta { ip: string; origin?: string; host?: string; secFetchSite?: string; cookie?: string; secure: boolean }
export interface AccountResult { status: number; body: Record<string, unknown>; setCookie?: string }

interface Stats { gamesPlayed: number; wins: number; bestTotal: number | null; holesPlayed: number; pairsMade: number }
interface Prefs { caddieTips: boolean; sound: boolean }
interface UserRow { username: string; displayName: string; createdAt: number; salt: string; hash: string; stats: Stats; prefs: Prefs; lastSeenAt?: number; lastPlayedAt?: number }

const COOKIE = 'fw_session';
const SESSION_DAYS = 30;
const SESSION_TTL = SESSION_DAYS * 86_400;
const MAX_FAILS = 8; // per username and per IP, per 15 minutes
const FAIL_WINDOW = 15 * 60;
const MAX_SIGNUPS_PER_IP = 5; // per day
const SEEN_EVERY = 60 * 60 * 1000;

const USERNAME = /^[a-z0-9_.-]{3,20}$/;
const sha = (s: string) => createHash('sha256').update(s).digest('hex');

function scrypt(password: string, salt: string): Promise<Buffer> {
  return new Promise((resolve, reject) =>
    scryptCb(password.normalize('NFKC'), Buffer.from(salt, 'hex'), 32, { N: 16384, r: 8, p: 1 }, (e, key) => (e ? reject(e) : resolve(key))),
  );
}

const publicProfile = (u: UserRow) => ({ username: u.username, displayName: u.displayName, createdAt: u.createdAt, stats: u.stats, prefs: u.prefs });
const emptyStats = (): Stats => ({ gamesPlayed: 0, wins: 0, bestTotal: null, holesPlayed: 0, pairsMade: 0 });
const cleanName = (s: string) => s.replace(/[^\p{L}\p{N} .'_-]/gu, '').trim().slice(0, 24);

function sameOrigin(meta: AccountMeta): boolean {
  if (meta.secFetchSite && meta.secFetchSite !== 'same-origin') return false;
  if (!meta.origin || !meta.host) return false;
  try { return new URL(meta.origin).host === meta.host; } catch { return false; }
}

function readCookie(header: string | undefined): string | null {
  const m = header?.split(';').map((p) => p.trim()).find((p) => p.startsWith(`${COOKIE}=`));
  const v = m?.slice(COOKIE.length + 1);
  return v && /^[a-f0-9]{64}$/.test(v) ? v : null;
}
const cookie = (value: string, maxAge: number, secure: boolean) =>
  `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure ? '; Secure' : ''}`;

async function getUser(username: string): Promise<UserRow | null> {
  const raw = await store.get(`user:${username}`);
  return raw ? (JSON.parse(raw) as UserRow) : null;
}

async function startSession(u: UserRow, meta: AccountMeta): Promise<AccountResult> {
  const token = randomBytes(32).toString('hex');
  await store.set(`sess:${sha(token)}`, u.username, { ttlSeconds: SESSION_TTL }); // only a hash of the token is stored
  return { status: 200, body: { profile: publicProfile(u) }, setCookie: cookie(token, SESSION_TTL, meta.secure) };
}

async function sessionUser(meta: AccountMeta): Promise<UserRow | null> {
  const token = readCookie(meta.cookie);
  if (!token) return null;
  const username = await store.get(`sess:${sha(token)}`);
  return username ? getUser(username) : null;
}

const int = (v: unknown, max: number) => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= max ? v : null);

export async function accountGet(meta: AccountMeta): Promise<AccountResult> {
  if (!storeAvailable) return { status: 200, body: { available: false, profile: null } };
  try {
    const u = await sessionUser(meta);
    // Note when a signed-in member opens the app (at most one write an hour).
    if (u && Date.now() - (u.lastSeenAt ?? 0) > SEEN_EVERY) {
      u.lastSeenAt = Date.now();
      await store.set(`user:${u.username}`, JSON.stringify(u)).catch(() => undefined);
    }
    return { status: 200, body: { available: true, profile: u ? publicProfile(u) : null } };
  } catch {
    return { status: 200, body: { available: false, profile: null } };
  }
}

export async function accountPost(input: unknown, meta: AccountMeta): Promise<AccountResult> {
  if (!storeAvailable) return { status: 503, body: { error: 'unavailable' } };
  if (!sameOrigin(meta)) return { status: 403, body: { error: 'forbidden' } };
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { status: 400, body: { error: 'bad request' } };
  const b = input as Record<string, unknown>;
  const fail = (status: number, message: string): AccountResult => ({ status, body: { error: message } });

  try {
    switch (b.action) {
      case 'register': {
        const username = typeof b.username === 'string' ? b.username.trim().toLowerCase() : '';
        const password = typeof b.password === 'string' ? b.password : '';
        if (!USERNAME.test(username)) return fail(400, 'Username must be 3–20 letters, numbers, dots, dashes or underscores.');
        if (password.length < 8) return fail(400, 'Password needs at least 8 characters.');
        if (password.length > 200) return fail(400, 'That password is too long.');
        if ((await store.hit(`signup:${meta.ip}`, 86_400)) > MAX_SIGNUPS_PER_IP) return fail(429, 'Too many new accounts from this network today. Try again tomorrow.');

        const salt = randomBytes(16).toString('hex');
        const user: UserRow = {
          username,
          displayName: cleanName(typeof b.displayName === 'string' ? b.displayName : '') || username,
          createdAt: Date.now(),
          salt,
          hash: (await scrypt(password, salt)).toString('hex'),
          stats: emptyStats(),
          prefs: { caddieTips: true, sound: true },
          lastSeenAt: Date.now(),
        };
        if (!(await store.set(`user:${username}`, JSON.stringify(user), { onlyIfNew: true }))) return fail(409, 'That username is taken.');
        return startSession(user, meta);
      }

      case 'login': {
        const username = typeof b.username === 'string' ? b.username.trim().toLowerCase() : '';
        const password = typeof b.password === 'string' ? b.password.slice(0, 200) : '';
        const wrong = () => fail(401, 'Username or password is incorrect.');
        if (!USERNAME.test(username) || !password) return wrong();
        const [byUser, byIp] = await Promise.all([store.get(`fail:u:${username}`), store.get(`fail:ip:${meta.ip}`)]);
        if (Number(byUser) >= MAX_FAILS || Number(byIp) >= MAX_FAILS * 3) return fail(429, 'Too many attempts. Wait 15 minutes and try again.');

        const user = await getUser(username);
        // Hash even when the user doesn't exist, so response time doesn't reveal which usernames are real.
        const candidate = await scrypt(password, user?.salt ?? '00000000000000000000000000000000');
        const ok = Boolean(user) && timingSafeEqual(candidate, Buffer.from(user!.hash, 'hex'));
        if (!ok) {
          await Promise.all([store.hit(`fail:u:${username}`, FAIL_WINDOW), store.hit(`fail:ip:${meta.ip}`, FAIL_WINDOW)]);
          return wrong();
        }
        await store.del(`fail:u:${username}`);
        return startSession(user!, meta);
      }

      case 'logout': {
        const token = readCookie(meta.cookie);
        if (token) await store.del(`sess:${sha(token)}`);
        return { status: 200, body: { ok: true }, setCookie: cookie('', 0, meta.secure) };
      }

      case 'save': {
        const user = await sessionUser(meta);
        if (!user) return fail(401, 'Not signed in.');
        const s = (b.stats ?? {}) as Record<string, unknown>;
        const p = (b.prefs ?? {}) as Record<string, unknown>;
        const gamesPlayed = int(s.gamesPlayed, 1e6), wins = int(s.wins, 1e6), holesPlayed = int(s.holesPlayed, 1e7), pairsMade = int(s.pairsMade, 1e7);
        const bestTotal = s.bestTotal === null ? null : typeof s.bestTotal === 'number' && Number.isInteger(s.bestTotal) && Math.abs(s.bestTotal) < 1000 ? s.bestTotal : undefined;
        if (gamesPlayed === null || wins === null || holesPlayed === null || pairsMade === null || bestTotal === undefined || wins > gamesPlayed) return fail(400, 'bad request');
        // Counters only ever go up, so a late or repeated save can never roll a record back.
        const old = user.stats;
        const played = holesPlayed > old.holesPlayed || gamesPlayed > old.gamesPlayed;
        const bests = [old.bestTotal, bestTotal].filter((v): v is number => v !== null);
        user.stats = {
          gamesPlayed: Math.max(old.gamesPlayed, gamesPlayed),
          wins: Math.max(old.wins, wins),
          bestTotal: bests.length ? Math.min(...bests) : null,
          holesPlayed: Math.max(old.holesPlayed, holesPlayed),
          pairsMade: Math.max(old.pairsMade, pairsMade),
        };
        user.lastSeenAt = Date.now();
        if (played) user.lastPlayedAt = user.lastSeenAt;
        user.prefs = { caddieTips: p.caddieTips !== false, sound: p.sound !== false };
        await store.set(`user:${user.username}`, JSON.stringify(user));
        return { status: 200, body: { profile: publicProfile(user) } };
      }

      default:
        return fail(400, 'bad request');
    }
  } catch {
    return { status: 503, body: { error: 'The clubhouse records are unavailable right now. Try again in a moment.' } };
  }
}
