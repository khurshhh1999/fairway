// Vercel serverless function: GET = status, POST = ask the caddie.
import type { IncomingMessage, ServerResponse } from 'node:http';
import { askCoach, coachStatus } from './_coach.js';

export const config = { maxDuration: 60 };

export default async function handler(req: IncomingMessage & { body?: unknown }, res: ServerResponse) {
  let result;
  if (req.method === 'GET') result = coachStatus();
  else if (req.method === 'POST') {
    let body = req.body;
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch { body = null; } }
    const h = req.headers;
    const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
    const ip = one(h['x-real-ip']) || one(h['x-forwarded-for'])?.split(',')[0].trim() || req.socket?.remoteAddress || 'unknown';
    result = await askCoach(body, { ip, origin: one(h.origin), host: one(h['x-forwarded-host']) || one(h.host), secFetchSite: one(h['sec-fetch-site']), contentType: one(h['content-type']) });
  } else result = { status: 405, body: { error: 'method not allowed' } };
  res.statusCode = result.status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.end(JSON.stringify(result.body));
}
