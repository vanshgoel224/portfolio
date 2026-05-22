// =====================================================================
//  POST /api/view   { id }  ->  { count }
//  Increments the view counter for a post. Public.
// =====================================================================
import { db, KEYS, send, readBody } from './_lib.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Method not allowed' });
  try {
    const { id } = await readBody(req);
    if (!id || typeof id !== 'string') return send(res, 400, { error: 'Missing post id.' });
    const count = await db().hincrby(KEYS.views, id, 1);
    return send(res, 200, { count });
  } catch (e) {
    return send(res, 200, { count: null, error: e.message });
  }
}
