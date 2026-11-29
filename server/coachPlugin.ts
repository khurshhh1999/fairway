// Vite dev/preview middleware that serves /api/coach locally (on Vercel, api/coach.ts does this).
import type { Plugin, Connect } from 'vite';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { askCoach, coachStatus, type CoachResult } from '../api/_coach.ts';
import { accountGet, accountPost, type AccountMeta, type AccountResult } from '../api/_accounts.ts';

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let data = '';
    req.on('data', (c) => {
      data += c;
      if (data.length > 20_000) reject(new Error('too large'));
    });
    req.on('end', () => resolve(data));
    req.on('error', reject);
  });
}

function send(res: ServerResponse, r: CoachResult | AccountResult) {
  res.statusCode = r.status;
  res.setHeader('Cache-Control', 'no-store');
  if ('setCookie' in r && r.setCookie) res.setHeader('Set-Cookie', r.setCookie);
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(r.body));
}

const accountHandler: Connect.NextHandleFunction = async (req, res, next) => {
  if (!req.url?.startsWith('/api/account')) return next();
  const h = req.headers;
  const meta: AccountMeta = {
    ip: req.socket.remoteAddress || 'local',
    origin: h.origin,
    host: h.host,
    secFetchSite: h['sec-fetch-site'] as string | undefined,
    cookie: h.cookie,
    secure: false, // plain http on localhost
  };
  if (req.method === 'GET') return send(res, await accountGet(meta));
  if (req.method !== 'POST') return send(res, { status: 405, body: { error: 'method not allowed' } });
  let parsed: unknown = null;
  try { parsed = JSON.parse(await readBody(req)); } catch { /* handled as bad request */ }
  return send(res, await accountPost(parsed, meta));
};

const handler: Connect.NextHandleFunction = async (req, res, next) => {
  if (!req.url?.startsWith('/api/coach')) return next();
  if (req.method === 'GET') return send(res, coachStatus());
  if (req.method !== 'POST') return send(res, { status: 405, body: { error: 'method not allowed' } });
  let parsed: unknown = null;
  try { parsed = JSON.parse(await readBody(req)); } catch { /* handled as bad request */ }
  const h = req.headers;
  return send(res, await askCoach(parsed, {
    ip: req.socket.remoteAddress || 'local',
    origin: h.origin,
    host: h.host,
    secFetchSite: h['sec-fetch-site'] as string | undefined,
    contentType: h['content-type'],
  }));
};

export default function coachPlugin(): Plugin {
  return {
    name: 'fairway-coach',
    configureServer(server) { server.middlewares.use(accountHandler); server.middlewares.use(handler); },
    configurePreviewServer(server) { server.middlewares.use(accountHandler); server.middlewares.use(handler); },
  };
}
