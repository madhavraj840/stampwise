# Plan: app routes, following how Mimo splits its app (plan only, no code yet)

Source: the Mimo studies in Downloads (site-structure research, studies 2 and 3). Written 18 Dec 2026.

## How Mimo splits it

| Who | Mimo URL | What it is |
| --- | --- | --- |
| Owner log in | `/login` | Business sign-in only |
| Owner workspace | `/merchant` | One single-page app. The URL never changes between menu pages |
| Counter | `/scan` | Scanner + search a member, add stamp, redeem. Own page, not inside the workspace |
| Counter guide | `/merchant-guide` | Printable setup guide per card type |
| Staff log in | `/staff/login` | Separate door for staff. Staff are invited by email with "Scanner only" or "Scanner + chosen pages" |
| Partners | `/referrer`, `/referrer/login` | Referral partner portal (we have no partner programme: skip) |
| Customer join | `/join/<shop-slug>` | Public join page the poster QR opens |
| Customer card | `/card/<token>` | The card. The token in the URL is the key; no customer login |
| Find my card | `/cards` | Paste a saved card link |
| Card design gallery | `/start` | Template gallery before sign-up |

`/merchant` is blocked in Mimo's robots.txt. Card URLs are private tokens.

## What we have today

| Who | Our URL | File |
| --- | --- | --- |
| Owner log in, sign-up, dashboard | `/login`, `/shop` | shop.html (one SPA, tabs in the hash) |
| Staff log in | `/staff` | shop.html (STAFFP mode) |
| Counter | `/counter` | shop.html (counter view) |
| Customer join | `/s/<slug>` | customer.html |
| Customer card(s) | `/card` | customer.html, cookie session + email code, one account holds all shops |
| Card studio | `/start` | start.html |

We already have Mimo's split in all but name, plus two things Mimo lacks: one customer account for every shop, and sign-in by email code instead of a bearer link. Keep both: a token-in-URL card leaks through screenshots, shared links and browser history.

## Proposed changes (smallest first)

1. **Rename nothing that is printed.** `/s/<slug>` is on every printed poster: it stays forever. Add `/join/<slug>` as an alias only if we want the nicer word for new posters.
2. **Owner area at `/shop`, tabs in the path, not the hash** (`/shop/customers`, `/shop/card`, `/shop/plan`). Gains: real back button, shareable deep links for support ("open /shop/plan"). Cost: one Express route `app.get('/shop/*', shop.html)` and the tab router reads `location.pathname`. Old `#tab` links keep working by redirecting in the client.
3. **Counter as its own page `/counter`** already exists; give it its own small HTML file later only if shop.html gets too heavy to load on a counter phone (measure first: today it loads in under a second).
4. **Staff:** keep `/staff`. Add page-level permissions (scanner only / scanner + customers) only when a shop asks for it. Today staff are counter-only, which is the safe default.
5. **robots.txt:** disallow `/shop`, `/counter`, `/staff`, `/card`, `/api/` (check the current file; add the missing ones).
6. **Counter guide `/shop/guide`:** a printable page per card type, reusing the poster print code. Low priority.
7. **Skip:** `/referrer` (no partner programme), `/cards` paste-a-link (our customers sign in with email instead).

## Security rules that come with it (already true, keep true)

- Every `/api/shop/*` route takes the shop from the signed session cookie (`req.uid`), never from the URL or body. Ids in URLs (`/customers/:id`, `/rewards/:id`…) are always checked with `and shop_id=$shop` in the same SQL. Checked on 18 Dec 2026: a second shop tried every id route with ids 1–25 against the test shop; nothing was read or changed (scratchpad `sec.mjs`, keep it as a pre-release check).
- Public by design, nothing private in them: `/api/logo/:id`, `/api/card-img/:id`, `/api/reward-img/:id`, `/api/shop-public/:key`.
- Moving tabs to paths changes nothing on the server: pages are only shells; the data still comes from the session-checked APIs.

## Order of work

1. robots.txt check (minutes).
2. Path-based tabs in shop.html (half a day, with redirect of old hash links).
3. `/join/<slug>` alias + new posters print it (an hour).
4. Counter guide (when asked).
