// Vercel serverless function for accounts: GET = who am I, POST = register / login / logout / save.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { accountGet, accountPost, type AccountMeta } from './_accounts.js';

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  const h = req.headers;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const meta: AccountMeta = {
    ip: one(h['x-real-ip']) || one(h['x-forwarded-for'])?.split(',')[0].trim() || req.socket?.remoteAddress || 'unknown',
    origin: one(h.origin),
    host: one(h['x-forwarded-host']) || one(h.host),
    secFetchSite: one(h['sec-fetch-site']),
    cookie: one(h.cookie),
    secure: true,
  };
  let result;
  if (req.method === 'GET') result = await accountGet(meta);
  else if (req.method === 'POST') {
    let body = req.body;
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = null; } }
    result = await accountPost(body, meta);
  } else result = { status: 405, body: { error: 'method not allowed' } };

  res.statusCode = result.status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if ('setCookie' in result && result.setCookie) res.setHeader('Set-Cookie', result.setCookie);
  res.end(JSON.stringify(result.body));
}
