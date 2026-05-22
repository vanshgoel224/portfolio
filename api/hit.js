// =====================================================================
//  GET /api/hit  -> { count }
//  Increments a global visitor counter in Redis and returns the total.
// =====================================================================
import { db, send } from './_lib.js';

export default async function handler(req, res) {
  try {
    const r = db();
    const count = await r.incr('pf:visits');
    return send(res, 200, { count });
  } catch (e) {
    // Non-fatal: the frontend falls back to a local count if this fails.
    return send(res, 200, { count: null, error: e.message });
  }
}
