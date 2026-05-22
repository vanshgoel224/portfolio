# Portfolio — Complete Setup & Deployment Guide

A single-page editorial portfolio with a secure admin Control Room (long passkey + emailed one-time code), a blog with subscriber emails, scheduled posts, public/unlisted/hidden visibility, an affiliate shelf, a Razorpay tip jar, testimonials, a /now page, a reading list, an RSS feed, view counts, two search bars, and a configurable mega footer.

Everything visible on the site is editable from the admin panel — no code changes needed after deploy.

---

## 0. What's in this folder

```
portfolio/
├── index.html          ← the entire frontend (one file)
├── vercel.json         ← clean URLs, /rss.xml rewrite, cron schedule
├── package.json        ← one dependency (@upstash/redis)
├── SETUP.md            ← this guide
└── api/                ← serverless functions (Vercel auto-detects these)
    ├── _lib.js         ← shared: Redis client, HMAC sessions, auth guard, email
    ├── _notify.js      ← shared: subscriber email helper
    ├── auth-request.js ← step 1 of login: verify passkey, email a 6-digit code
    ├── auth-verify.js  ← step 2 of login: verify code, mint a session token
    ├── content.js      ← public read + owner-guarded writes (config, posts) + views
    ├── subscribe.js    ← add a subscriber
    ├── view.js         ← increment a post's view counter
    ├── hit.js          ← increment the global visitor counter
    ├── rss.js          ← RSS 2.0 feed of public posts (served at /rss.xml)
    ├── cron.js         ← emails subscribers when scheduled posts go live
    └── coffee-order.js ← creates a Razorpay order for custom tip amounts
```

---

## 1. How it works — two modes

The site switches automatically:

- **Demo mode** — open `index.html` directly (or before you finish the backend) and everything is stored in that one browser via `localStorage`. Great for previewing. Nothing is shared or secure: the demo passkey is `demo-passkey` and the login code is shown on screen.
- **Live mode** — once deployed to Vercel **with** the API routes and environment variables below, the site talks to real serverless functions. Content, subscribers, view counts and the visitor counter are shared across all visitors; the passkey is checked on the server; the login code is emailed to you.

> Security note: the passkey and session secret never reach the browser. The old "password in the HTML" pattern was insecure — this design avoids it entirely.

---

## 2. Preview locally (optional)

```bash
cd portfolio
python3 -m http.server 8000   # then open http://localhost:8000
```

Click **Admin** (footer) → passkey `demo-passkey` → the code shows on screen. Explore every tab. All edits stay in your browser until you deploy.

---

## 3. Personalise everything from the admin panel

Open Admin → sign in. Tabs:

- **Write** — new post: title, category, **visibility** (public / unlisted / hidden), optional **schedule**, notify-subscribers toggle, excerpt, Markdown body.
- **Posts** — every post with visibility/schedule badges, a 🔗 copy-link for unlisted/hidden posts, and delete.
- **Identity** — name, initials (drives the SVG logomark), hero eyebrow/headline/subtext, contact email, footer line, hero background animation (mesh / particles / waves / video / none), social links, and the whole **mega footer** (link columns, connect column, call line, bottom line, "stamp updated", and the bottom keyword→link search map).
- **Sections** — projects (4 categories), experience, interests, certificates (tech / non-tech / fun).
- **Gallery** — tabbed photo collage (paste image URLs).
- **SWOT** — your SWOT chart.
- **Résumé** — summary, download/view links, "updated" stamp, upcoming items, currently-exploring text.
- **Testimonials** — quotes with name, role, avatar/initials, optional link.
- **Now** — intro, "updated" stamp, and current-focus items.
- **Reading** — books with author, status (reading/done/queue), rating, note, link.
- **Affiliates & Ads** — the toolkit shelf and the subtle in-blog sponsor slots.
- **Coffee** — tip-jar provider and amounts.
- **Subscribers** — view + export CSV.
- **Theme** — live colour pickers.
- **Raw** — the entire config as JSON (good for backups).

Click **Save** to persist. (In live mode this writes to the server for all visitors; in demo mode it saves to your browser.)

**Résumé / image files:** host your PDF and photos somewhere public (commit `resume.pdf` into the repo and use `/resume.pdf`, or use a Drive/Dropbox public link) and paste the URLs into the relevant fields.

---

## 4. Deploy to Vercel

**GitHub route (recommended):**
1. Push the `portfolio/` folder to a GitHub repo.
2. vercel.com → **Add New → Project** → import the repo.
3. Framework preset: **Other**. Deploy.

You're live at `your-project.vercel.app` with automatic HTTPS. It runs in demo mode until you finish steps 5–7.

**CLI route:**
```bash
npm i -g vercel
cd portfolio
vercel          # preview
vercel --prod   # production
```

---

## 5. Add the database (Upstash Redis — free tier)

1. Vercel project → **Storage** → **Create / Connect Store** → **Upstash → Redis**.
2. Choose the free plan and connect it to this project.
3. Vercel injects the credentials automatically (either `UPSTASH_REDIS_REST_URL` / `UPSTASH_REDIS_REST_TOKEN` or `KV_REST_API_URL` / `KV_REST_API_TOKEN` — the code accepts both).
4. **Redeploy.**

This stores config, posts, subscribers, view counts, and the visitor counter.

---

## 6. Add email (Resend)

1. Sign up at resend.com → **API Keys** → create one.
2. **Real use:** add and verify your domain (Domains), then set `RESEND_FROM` to an address on it (e.g. `you@yourdomain.com`).
   **Quick test:** leave `RESEND_FROM` unset — it defaults to Resend's `onboarding@resend.dev`, which only delivers to your own Resend-account email. Fine for testing the login code; verify a domain before expecting subscriber emails to land.

---

## 7. Environment variables

Vercel → project → **Settings → Environment Variables**. Add these, then **redeploy**.

| Variable | Needed for | What it is |
|---|---|---|
| `ADMIN_PASSKEY` | login (required) | Your long secret passkey — factor #1. Make it long (a full phrase or 30+ random chars). |
| `OWNER_EMAIL` | login (required) | Where the 6-digit login code is emailed. |
| `SESSION_SECRET` | login (required) | Random string that signs sessions. Generate: `openssl rand -hex 32` |
| `RESEND_API_KEY` | login + subscriber email | From Resend (step 6). |
| `RESEND_FROM` | optional | Verified sender address. Defaults to `onboarding@resend.dev` (testing only). |
| `CRON_SECRET` | scheduled posts | Random string protecting `/api/cron`. Vercel sends it automatically on cron runs. |
| `SITE_URL` | RSS / share links | Your canonical URL, e.g. `https://yourname.com`, so RSS and copy-links use the real domain. Optional — falls back to the request host. |
| `RAZORPAY_KEY_ID` | tip jar (custom amount) | Only for Razorpay custom-amount checkout (§9b). |
| `RAZORPAY_KEY_SECRET` | tip jar (custom amount) | The secret half — never exposed to the browser. |
| `UPSTASH_REDIS_REST_URL` | database (auto) | Set for you by the Upstash integration (§5). |
| `UPSTASH_REDIS_REST_TOKEN` | database (auto) | Set for you by the Upstash integration (§5). |

After redeploy: open the site → **Admin** → enter your real passkey → check email for the code. The status dot turns **green** when the backend is live.

---

## 8. Feature notes

### Blog visibility (set per post in Write)
- **Public** — appears in the blog grid; anyone can read.
- **Unlisted (private)** — never listed; only people with the direct `…/#post/<id>` link can read it. Use the 🔗 "Copy link" button in Posts or the reader.
- **Hidden** — visible only when you're signed into the Control Room.

Privacy is enforced **server-side**: the public API never lists hidden/unlisted posts; unlisted posts are fetched one-by-one by id; hidden posts require your session.

### Scheduled delivery
Set a future date/time in Write. The post stays hidden from the public until then. The included **Vercel Cron** hits `/api/cron` and emails subscribers exactly once when a scheduled public post goes live.
- `vercel.json` declares the cron (`0 * * * *` = hourly).
- **Plan note:** Vercel's Hobby plan runs crons about once per day; Pro allows frequent schedules. On Hobby, change the schedule to e.g. `0 9 * * *` (daily 9am). Posts still go *live* on time in the browser; only the email blast waits for the next cron run.

### RSS feed
Served at **`/rss.xml`** (rewritten to `/api/rss`). It lists your public, live posts. The page advertises it via a `<link rel="alternate">` tag and an "or grab the RSS feed →" link in the subscribe box. Set `SITE_URL` so the feed's links use your real domain.

### View counts + read time
Every post shows ⏱ read time (computed from length) and 👁 views on both the blog cards and the article header. Views increment via `/api/view` (a Redis counter); in demo mode they count locally per browser.

### Two search bars
- **Top search** (nav "Search" button, or press `/`): a command palette over everything — posts, projects, skills, experience, certificates, interests, gallery, testimonials, reading, links — that jumps you straight there.
- **Bottom search** (footer): a keyword → destination jumper you control in admin (Identity → footer). Map keywords to a `#section`, an `https://` URL, or a `mailto:`.

### Testimonials · Now · Reading
All three are full sections with their own admin tabs, driven entirely by config — add, edit, reorder, delete from the panel.

---

## 9. Tip jar — "buy me a coffee" (Razorpay)

Razorpay is ideal for India (UPI, cards, net-banking, wallets; RBI-licensed; PCI-DSS L1). Pick one mode in the Coffee tab.

**9a. Payment Button — no code (easiest).** Razorpay Dashboard → Payment Buttons → create one → copy its Button ID (`pl_…`). Admin → Coffee → provider **Razorpay Button** → paste the ID. No keys, no env vars.

**9b. Custom-amount Checkout — in-page.** Razorpay → Settings → API Keys → generate. Add `RAZORPAY_KEY_ID` + `RAZORPAY_KEY_SECRET` (§7), redeploy. Admin → Coffee → provider **Razorpay Checkout** → paste your Key ID. Uses `/api/coffee-order` so your secret stays server-side. Use test keys (`rzp_test_…`) first, then live keys after KYC.

**9c. External link.** Admin → Coffee → provider **Link** → paste a Ko-fi / Buy Me a Coffee / Stripe / PayPal URL.

---

## 10. Custom domain (optional)

Vercel → project → **Settings → Domains** → add your domain and follow the DNS steps. HTTPS is automatic. Then set `SITE_URL` to that domain so RSS/share links are canonical.

---

## 11. Security notes

- **Two factors:** the long passkey (something you know) + the emailed code (something you have). Both checked server-side; the passkey uses a timing-safe compare; the code is hashed, 5-minute TTL, single-use, max 5 tries.
- Sessions are short-lived (12h), signed with `SESSION_SECRET`, and live only in the current browser tab.
- Subscriber emails are private — the public API never returns them; only an authenticated owner session does.
- Rotate `ADMIN_PASSKEY` / `SESSION_SECRET` anytime by changing the env vars and redeploying. Never commit secrets to Git — always use Vercel's env var UI.

---

## 12. Troubleshooting

- **Stuck in demo mode / orange status dot** → backend unreachable. Confirm the Upstash store is connected and you **redeployed** after adding env vars.
- **"Redis is not configured"** → the Upstash vars aren't present; reconnect the store and redeploy.
- **No login code email** → check `RESEND_API_KEY`; with the default sender, the code only reaches your own Resend-account email until you verify a domain.
- **Scheduled emails not sending** → set `CRON_SECRET`; on Hobby, remember crons run ~daily (adjust the schedule).
- **RSS shows the wrong domain** → set `SITE_URL`.
- **Coffee checkout error** → mode 9b needs both Razorpay env vars + redeploy; mode 9a only needs the Button ID pasted in the Coffee tab.
- **Edits don't persist for others** → still in demo mode; finish §5–§7.

---

Built to be edited, not re-coded. Once §4–§7 are done, run everything else from the admin panel. Enjoy. ☕
