// =====================================================================
//  GET /api/cron   — run by Vercel Cron (see vercel.json + SETUP.md)
//  Finds public posts whose scheduled publish time has passed and whose
//  subscribers haven't been notified yet, then sends the emails once.
//  Protected by CRON_SECRET (Vercel sends it as a Bearer token).
// =====================================================================
import { db, KEYS, send } from './_lib.js';
import { notifyPost } from './_notify.js';

async function getJSON(r, key, fallback) {
  const v = await r.get(key);
  if (v == null) return fallback;
  if (typeof v === 'object') return v;
  try { return JSON.parse(v); } catch { return fallback; }
}

export default async function handler(req, res) {
  // auth: Vercel Cron attaches `Authorization: Bearer $CRON_SECRET`
  const secret = process.env.CRON_SECRET;
  if (secret) {
    const h = req.headers['authorization'] || '';
    if (h !== `Bearer ${secret}`) return send(res, 401, { error: 'Unauthorised' });
  }
  let r;
  try { r = db(); } catch (e) { return send(res, 500, { error: e.message }); }

  try {
    const posts = await getJSON(r, KEYS.posts, []);
    const now = Date.now();
    const due = posts.filter((p) =>
      (p.visibility || 'public') === 'public' &&
      p.notify === 'yes' &&
      !p.notified &&
      (p.publishAt || p.ts || 0) <= now
    );
    if (!due.length) return send(res, 200, { ok: true, sent: 0 });

    const subs = await getJSON(r, KEYS.subs, []);
    const cfg = await getJSON(r, KEYS.config, {});
    for (const p of due) {
      await notifyPost(p, subs, cfg);
      p.notified = true;
    }
    await r.set(KEYS.posts, JSON.stringify(posts));
    return send(res, 200, { ok: true, sent: due.length });
  } catch (e) {
    return send(res, 500, { error: e.message });
  }
}
