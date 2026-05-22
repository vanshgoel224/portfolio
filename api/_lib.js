// =====================================================================
//  _lib.js — shared helpers for all API routes
//  - Upstash Redis client (KV store)
//  - HMAC-signed stateless session tokens (the "2FA" second factor result)
//  - auth guard, body parsing, JSON responses, timing-safe compare
// =====================================================================
import { Redis } from '@upstash/redis';
import crypto from 'node:crypto';

/* ---- Redis -----------------------------------------------------------
   The Upstash integration on Vercel injects credentials as env vars.
   Depending on how you add it you may get either the UPSTASH_* names or
   the legacy KV_* names — we accept whichever is present. */
export function db() {
  const url =
    process.env.UPSTASH_REDIS_REST_URL ||
    process.env.KV_REST_API_URL;
  const token =
    process.env.UPSTASH_REDIS_REST_TOKEN ||
    process.env.KV_REST_API_TOKEN;
  if (!url || !token) {
    throw new Error(
      'Redis is not configured. Add the Upstash integration in Vercel and redeploy (see SETUP.md).'
    );
  }
  return new Redis({ url, token });
}

/* Storage keys */
export const KEYS = {
  config: 'pf:config',
  posts: 'pf:posts',
  subs: 'pf:subs',
  views: 'pf:views',
  otp: (id) => `pf:otp:${id}`,
};

/* ---- JSON / body helpers -------------------------------------------- */
export function send(res, status, obj) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(obj));
}

export async function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body; // Vercel pre-parsed
  if (typeof req.body === 'string' && req.body.length) {
    try { return JSON.parse(req.body); } catch { return {}; }
  }
  // Fallback: read the raw stream
  const chunks = [];
  for await (const c of req) chunks.push(c);
  if (!chunks.length) return {};
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); }
  catch { return {}; }
}

/* ---- timing-safe string compare ------------------------------------- */
export function safeEqual(a, b) {
  const ba = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ba.length !== bb.length) {
    // compare against self to keep timing roughly constant, then fail
    crypto.timingSafeEqual(ba, ba);
    return false;
  }
  return crypto.timingSafeEqual(ba, bb);
}

/* ---- session tokens (HMAC, stateless) -------------------------------
   token = base64url(payloadJSON) + '.' + base64url(hmac)
   Valid for SESSION_TTL_HOURS. No DB lookup needed to verify. */
const SESSION_TTL_HOURS = 12;

function b64url(buf) {
  return Buffer.from(buf).toString('base64')
    .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function hmac(data) {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error('SESSION_SECRET env var is not set (see SETUP.md).');
  return crypto.createHmac('sha256', secret).update(data).digest();
}

export function mintSession() {
  const payload = b64url(JSON.stringify({
    sub: 'owner',
    iat: Date.now(),
    exp: Date.now() + SESSION_TTL_HOURS * 3600 * 1000,
  }));
  const sig = b64url(hmac(payload));
  return `${payload}.${sig}`;
}

export function verifySession(token) {
  if (!token || typeof token !== 'string' || !token.includes('.')) return false;
  const [payload, sig] = token.split('.');
  const expected = b64url(hmac(payload));
  if (!safeEqual(sig, expected)) return false;
  try {
    const data = JSON.parse(Buffer.from(payload.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8'));
    return data.exp && Date.now() < data.exp;
  } catch { return false; }
}

/* Guard: returns true if the request carries a valid owner session. */
export function isOwner(req) {
  const h = req.headers['authorization'] || req.headers['Authorization'] || '';
  const token = h.startsWith('Bearer ') ? h.slice(7) : '';
  return verifySession(token);
}

/* ---- Resend email (optional) ---------------------------------------- */
export async function sendEmail({ to, subject, html }) {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.RESEND_FROM || 'onboarding@resend.dev';
  if (!key) return { skipped: true, reason: 'no RESEND_API_KEY' };
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ from, to, subject, html }),
  });
  if (!r.ok) {
    const t = await r.text().catch(() => '');
    throw new Error(`Resend error ${r.status}: ${t}`);
  }
  return r.json();
}

export function rand6() {
  return String(crypto.randomInt(0, 1000000)).padStart(6, '0');
}
