// =====================================================================
//  /api/content
//    GET                      -> { config, posts, subs }
//        public: posts filtered to visibility:'public' AND publishAt<=now
//        owner : ALL posts (incl. private, hidden, scheduled) + subs
//    GET ?id=<postId>         -> { post }  single post by id
//        public : allowed if public&live, or private (unlisted link)
//        hidden : owner only
//    POST { action, ... }     -> owner-guarded mutations
//        action:'saveConfig', config
//        action:'addPost',    post   (emails subs if notify==='yes' && public && live)
//        action:'delPost',    id     (also accepts legacy index)
// =====================================================================
import { db, KEYS, send, readBody, isOwner } from './_lib.js';
import { notifyPost } from './_notify.js';

async function getJSON(r, key, fallback) {
  const v = await r.get(key);
  if (v == null) return fallback;
  if (typeof v === 'object') return v;
  try { return JSON.parse(v); } catch { return fallback; }
}
const isLive = (p) => (p.publishAt || p.ts || 0) <= Date.now();

export default async function handler(req, res) {
  let r;
  try { r = db(); }
  catch (e) { return send(res, 500, { error: e.message }); }
  const owner = isOwner(req);

  if (req.method === 'GET') {
    try {
      // single post by id (for private/unlisted share links)
      const url = new URL(req.url, 'http://x');
      const id = url.searchParams.get('id');
      if (id) {
        const posts = await getJSON(r, KEYS.posts, []);
        const p = posts.find((x) => x.id === id);
        if (!p) return send(res, 404, { error: 'Post not found.' });
        const vis = p.visibility || 'public';
        if (vis === 'hidden' && !owner) return send(res, 404, { error: 'Post not found.' });
        if (vis === 'public' && !isLive(p) && !owner) return send(res, 404, { error: 'Post not found.' });
        return send(res, 200, { post: p });   // private => returned to anyone with the link
      }

      const [config, posts, subs] = await Promise.all([
        getJSON(r, KEYS.config, null),
        getJSON(r, KEYS.posts, []),
        getJSON(r, KEYS.subs, []),
      ]);
      const views = (await r.hgetall(KEYS.views)) || {};
      const visiblePosts = owner
        ? posts
        : posts.filter((p) => (p.visibility || 'public') === 'public' && isLive(p));
      return send(res, 200, { config, posts: visiblePosts, subs: owner ? subs : [], views });
    } catch (e) {
      return send(res, 500, { error: e.message });
    }
  }

  if (req.method === 'POST') {
    if (!owner) return send(res, 401, { error: 'Not authorised. Sign in again.' });
    try {
      const body = await readBody(req);
      const action = body.action;

      if (action === 'saveConfig') {
        await r.set(KEYS.config, JSON.stringify(body.config || {}));
        return send(res, 200, { ok: true });
      }

      if (action === 'addPost') {
        const posts = await getJSON(r, KEYS.posts, []);
        const post = body.post || {};
        const live = isLive(post);
        const pub = (post.visibility || 'public') === 'public';
        // notify now only if a public post that is already live
        if (post.notify === 'yes' && pub && live) {
          const subs = await getJSON(r, KEYS.subs, []);
          const cfg = await getJSON(r, KEYS.config, {});
          await notifyPost(post, subs, cfg);
          post.notified = true;
        }
        posts.push(post);
        await r.set(KEYS.posts, JSON.stringify(posts));
        return send(res, 200, { posts });
      }

      if (action === 'delPost') {
        const posts = await getJSON(r, KEYS.posts, []);
        let next = posts;
        if (body.id != null) next = posts.filter((p) => p.id !== body.id);
        else {
          const i = Number(body.index);
          if (Number.isInteger(i) && i >= 0 && i < posts.length) { posts.splice(i, 1); next = posts; }
        }
        await r.set(KEYS.posts, JSON.stringify(next));
        return send(res, 200, { posts: next });
      }

      return send(res, 400, { error: 'Unknown action.' });
    } catch (e) {
      return send(res, 500, { error: e.message });
    }
  }

  return send(res, 405, { error: 'Method not allowed' });
}
