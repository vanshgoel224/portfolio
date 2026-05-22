// =====================================================================
//  GET /api/rss  (also served at /rss.xml via vercel.json rewrite)
//  Emits an RSS 2.0 feed of public, already-published posts.
// =====================================================================
import { db, KEYS } from './_lib.js';

async function getJSON(r, key, fallback) {
  const v = await r.get(key);
  if (v == null) return fallback;
  if (typeof v === 'object') return v;
  try { return JSON.parse(v); } catch { return fallback; }
}
const xml = (s) => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&apos;');

export default async function handler(req, res) {
  try {
    const r = db();
    const [posts, cfg] = await Promise.all([
      getJSON(r, KEYS.posts, []),
      getJSON(r, KEYS.config, {}),
    ]);
    const now = Date.now();
    const proto = (req.headers['x-forwarded-proto'] || 'https').split(',')[0];
    const host = req.headers['x-forwarded-host'] || req.headers.host || 'localhost';
    const base = process.env.SITE_URL || `${proto}://${host}`;
    const name = (cfg && cfg.name) || 'Portfolio';
    const desc = (cfg && cfg.sub) || 'Latest posts';

    const live = posts
      .filter((p) => (p.visibility || 'public') === 'public' && (p.publishAt || p.ts || 0) <= now)
      .sort((a, b) => (b.publishAt || b.ts) - (a.publishAt || a.ts))
      .slice(0, 30);

    const items = live.map((p) => {
      const link = `${base}/#post/${encodeURIComponent(p.id)}`;
      const pub = new Date(p.publishAt || p.ts || now).toUTCString();
      const summary = p.excerpt || (p.body || '').replace(/[#>*`_]/g, '').slice(0, 280);
      return `    <item>
      <title>${xml(p.title)}</title>
      <link>${xml(link)}</link>
      <guid isPermaLink="false">${xml(p.id)}</guid>
      <category>${xml(p.cat || '')}</category>
      <pubDate>${pub}</pubDate>
      <description>${xml(summary)}</description>
    </item>`;
    }).join('\n');

    const feed = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>${xml(name)} — Blog</title>
    <link>${xml(base)}</link>
    <atom:link href="${xml(base)}/rss.xml" rel="self" type="application/rss+xml"/>
    <description>${xml(desc)}</description>
    <language>en</language>
    <lastBuildDate>${new Date(now).toUTCString()}</lastBuildDate>
${items}
  </channel>
</rss>`;

    res.setHeader('Content-Type', 'application/rss+xml; charset=utf-8');
    res.setHeader('Cache-Control', 's-maxage=3600, stale-while-revalidate');
    res.statusCode = 200;
    res.end(feed);
  } catch (e) {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'text/plain');
    res.end('RSS error: ' + e.message);
  }
}
