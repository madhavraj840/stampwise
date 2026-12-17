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

## Verdict: is Mimo's set-up better? (18 Dec 2026)

| Area | Better | Why | Done |
| --- | --- | --- | --- |
| Staff access levels ("Scanner only" / "Scanner and workspace") | **Mimo** | Owners can let a manager see customers without giving the owner login | Yes: staff are "Counter only" or "Counter and Customers" (migration 021). Remove, import, export, plans, settings stay owner-only |
| Counter guide (`/merchant-guide`) | **Mimo** | Printable how-to for new staff | Not yet: needs the wording of our two QR flows checked by you first |
| Workspace URL | **Us** | Mimo's URL never changes; we have `/shop` and `/counter`, and `/login`, `/staff` as their own doors | Nothing to do |
| Join link `/join/<slug>` | **Us** | Our `/s/<slug>` QR is used to join AND to ask for a stamp on every visit, so "join" would be the wrong word; it is printed on live posters | Keep `/s/` |
| Customer card | **Us** | Mimo: `/card/<token>`, the link itself is the key (leaks via screenshots, shared links, history). Us: one account across shops, opened with an email code | Keep |
| Find my card (`/cards`) | **Us** | Mimo needs the pasted secret link; we sign in with email | Keep |
| Partner portal (`/referrer`) | n/a | We have no partner programme | Skip |

