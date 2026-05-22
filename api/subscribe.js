// =====================================================================
//  POST /api/subscribe   { email }  ->  { ok, count }
//  Public. Adds a subscriber (deduped). Optional welcome email.
// =====================================================================
import { db, KEYS, send, readBody } from './_lib.js';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
  try {
    const { email } = await readBody(req);
    const clean = String(email || '').trim().toLowerCase();
    if (!EMAIL_RE.test(clean)) return send(res, 400, { error: 'Please enter a valid email.' });

    const r = db();
    const subs = (await r.get(KEYS.subs)) || [];
    const list = typeof subs === 'string' ? JSON.parse(subs) : subs;

    if (!list.some((s) => s.email === clean)) {
      list.push({ email: clean, date: new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) });
      await r.set(KEYS.subs, JSON.stringify(list));
    }
    return send(res, 200, { ok: true, count: list.length });
  } catch (e) {
    return send(res, 500, { error: e.message || 'Server error' });
  }
}
