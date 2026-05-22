// Shared helper: email all subscribers about a published post.
import { sendEmail } from './_lib.js';

export async function notifyPost(post, subs, cfg) {
  const who = (cfg && cfg.name) || 'the blog';
  await Promise.allSettled((subs || []).map((s) =>
    sendEmail({
      to: s.email,
      subject: `New post: ${post.title}`,
      html: `<div style="font-family:system-ui,sans-serif;max-width:520px;margin:auto">
        <p style="color:#888;font-size:12px;text-transform:uppercase;letter-spacing:1px">${post.cat || 'New post'}</p>
        <h2 style="margin:.2em 0">${post.title}</h2>
        <p style="color:#444">${post.excerpt || ''}</p>
        <p style="color:#aaa;font-size:12px;margin-top:24px">You're receiving this because you subscribed to ${who}.</p>
      </div>`,
    })
  ));
}
