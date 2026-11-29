// Tiny key-value store. In production it talks to an Upstash Redis database over its REST API
// (env vars are added by the Vercel integration). With no database configured it reports
// `available: false` on Vercel, and uses a local JSON file during development.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

// Tolerate values pasted with surrounding quotes or spaces.
const env = (v: string | undefined) => v?.trim().replace(/^["']+|["']+$/g, '').trim() || undefined;
const URL_ = env(process.env.KV_REST_API_URL) || env(process.env.UPSTASH_REDIS_REST_URL);
const TOKEN = env(process.env.KV_REST_API_TOKEN) || env(process.env.UPSTASH_REDIS_REST_TOKEN);
const ON_VERCEL = Boolean(process.env.VERCEL);

export const storeAvailable = Boolean(URL_ && TOKEN) || !ON_VERCEL;
export const storeKind = URL_ && TOKEN ? 'redis' : ON_VERCEL ? 'none' : 'dev-file';

async function redis<T>(...command: (string | number)[]): Promise<T> {
  const r = await fetch(URL_!, {
    method: 'POST',
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(command),
  });
  if (!r.ok) throw new Error(`store-${r.status}`);
  return ((await r.json()) as { result: T }).result;
}

// ---- development fallback (never used on Vercel) ----
const FILE = join(process.cwd(), '.data', 'dev-store.json');
type Row = { v: string; exp?: number };
function load(): Record<string, Row> {
  try { return existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : {}; } catch { return {}; }
}
function save(d: Record<string, Row>) {
  mkdirSync(dirname(FILE), { recursive: true });
  writeFileSync(FILE, JSON.stringify(d));
}
function live(d: Record<string, Row>, k: string): Row | undefined {
  const row = d[k];
  if (row?.exp && row.exp < Date.now()) { delete d[k]; return undefined; }
  return row;
}

export const store = {
  async get(key: string): Promise<string | null> {
    if (storeKind === 'redis') return redis<string | null>('GET', key);
    return live(load(), key)?.v ?? null;
  },
  /** Returns false when `onlyIfNew` is set and the key already exists. */
  async set(key: string, value: string, opts: { ttlSeconds?: number; onlyIfNew?: boolean } = {}): Promise<boolean> {
    if (storeKind === 'redis') {
      const cmd: (string | number)[] = ['SET', key, value];
      if (opts.ttlSeconds) cmd.push('EX', opts.ttlSeconds);
      if (opts.onlyIfNew) cmd.push('NX');
      return (await redis<string | null>(...cmd)) === 'OK';
    }
    const d = load();
    if (opts.onlyIfNew && live(d, key)) return false;
    d[key] = { v: value, exp: opts.ttlSeconds ? Date.now() + opts.ttlSeconds * 1000 : undefined };
    save(d);
    return true;
  },
  async del(key: string): Promise<void> {
    if (storeKind === 'redis') { await redis('DEL', key); return; }
    const d = load(); delete d[key]; save(d);
  },
  /** Increment a counter that expires `ttlSeconds` after its first hit. Returns the new count. */
  async hit(key: string, ttlSeconds: number): Promise<number> {
    if (storeKind === 'redis') {
      const n = await redis<number>('INCR', key);
      if (n === 1) await redis('EXPIRE', key, ttlSeconds);
      return n;
    }
    const d = load();
    const row = live(d, key);
    const n = (row ? Number(row.v) : 0) + 1;
    d[key] = { v: String(n), exp: row?.exp ?? Date.now() + ttlSeconds * 1000 };
    save(d);
    return n;
  },
};
