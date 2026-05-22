// =====================================================================
//  POST /api/auth-request   { passkey }  ->  { challengeId }
//  Step 1 of 2FA: verify the long passkey, then email a 6-digit OTP.
// =====================================================================
import { db, KEYS, send, readBody, safeEqual, sendEmail, rand6 } from './_lib.js';
import crypto from 'node:crypto';

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
  try {
    const { passkey } = await readBody(req);
    const expected = process.env.ADMIN_PASSKEY;
    if (!expected) return send(res, 500, { error: 'ADMIN_PASSKEY not configured on the server (see SETUP.md).' });

    // Always run a comparison (constant-ish timing) but only proceed if valid.
    const ok = passkey && safeEqual(passkey, expected);
    if (!ok) return send(res, 401, { error: 'Incorrect passkey.' });

    const otp = rand6();
    const challengeId = crypto.randomUUID();
    const owner = process.env.OWNER_EMAIL;
    if (!owner) return send(res, 500, { error: 'OWNER_EMAIL not configured on the server (see SETUP.md).' });

    // Store hashed OTP with a 5-minute TTL. Never store the raw code.
    const hash = crypto.createHash('sha256').update(otp).digest('hex');
    await db().set(KEYS.otp(challengeId), JSON.stringify({ hash, tries: 0 }), { ex: 300 });

    await sendEmail({
      to: owner,
      subject: `Your admin sign-in code: ${otp}`,
      html: `<div style="font-family:system-ui,sans-serif;max-width:420px;margin:auto">
        <h2 style="margin:0 0 8px">Admin sign-in</h2>
        <p style="color:#555">Use this code to unlock your portfolio control room. It expires in 5 minutes.</p>
        <div style="font-size:32px;font-weight:700;letter-spacing:6px;padding:16px 0">${otp}</div>
        <p style="color:#999;font-size:12px">If you didn't request this, someone has your passkey — change it in your Vercel env vars.</p>
      </div>`,
    }).catch((e) => { throw new Error('Could not send the code email: ' + e.message); });

    return send(res, 200, { challengeId });
  } catch (e) {
    return send(res, 500, { error: e.message || 'Server error' });
  }
}
