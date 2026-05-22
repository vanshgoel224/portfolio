// =====================================================================
//  POST /api/auth-verify   { challengeId, otp }  ->  { token }
//  Step 2 of 2FA: check the emailed code, then mint a session token.
// =====================================================================
import { db, KEYS, send, readBody, mintSession } from './_lib.js';
import crypto from 'node:crypto';

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
  try {
    const { challengeId, otp } = await readBody(req);
    if (!challengeId || !otp) return send(res, 400, { error: 'Missing code.' });

    const k = KEYS.otp(challengeId);
    const raw = await db().get(k);
    if (!raw) return send(res, 401, { error: 'Code expired — start again.' });

    const rec = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (rec.tries >= 5) { await db().del(k); return send(res, 429, { error: 'Too many attempts — start again.' }); }

    const hash = crypto.createHash('sha256').update(String(otp).trim()).digest('hex');
    if (hash !== rec.hash) {
      await db().set(k, JSON.stringify({ ...rec, tries: rec.tries + 1 }), { ex: 300, keepTtl: true });
      return send(res, 401, { error: 'Incorrect code.' });
    }

    await db().del(k); // one-time use
    return send(res, 200, { token: mintSession() });
  } catch (e) {
    return send(res, 500, { error: e.message || 'Server error' });
  }
}
