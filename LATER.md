# Left for later

Things we decided to postpone (9 Dec 2026). Tick them off as they get done.

## Setup (no code)
- [ ] **Uptime monitor** (free, Better Stack): Uptime → Create monitor → `https://loyalty.bunkwise.in/healthz`, every 3 minutes, email + phone-app alerts. Optional public status page. `/healthz` already checks the database.
- [ ] **Preview database values**: in Neon open the `preview` branch → Connect, then add Preview-only variables in Vercel:
  main project `DATABASE_URL` (pooled) + `DATABASE_URL_UNPOOLED` (direct); admin project `STAMPWISE_DATABASE_URL` + `STAMPWISE_DATABASE_URL_UNPOOLED`.
  Until then preview deploys fail to connect (production is not affected).
- [ ] Separate Preview values for `SESSION_SECRET`, `CRON_SECRET`, VAPID keys (today they are shared with Production).
- [ ] **New Brevo API key**: the current one was pasted in a chat. Generate a new one, replace it in `.env` and Vercel, delete the old one.
- [ ] **Vercel Pro** before real marketing (the Hobby plan does not allow commercial use).
- [ ] **Neon paid plan** (longer point-in-time restore than 6 hours, more compute).
- [ ] Automatic nightly database backup to separate storage (today backups are taken by hand before risky changes).
- [ ] Error tracking (e.g. Sentry).

## Product
- [ ] **Google Wallet pass** (Apple Wallet after). Start the Google Pay & Wallet issuer approval a few days before building it.
- [ ] **Billing** for shops (payment provider approval takes days): free trial first, plans, grace period, webhooks. Second gateway later.
- [ ] Phone-only customers (joined before emails) still open their card with the number alone until they add an email. Closing this needs SMS or WhatsApp codes.
- [ ] Bills are whole amounts (12.50 is rounded to 13; European "12,50" is read as 1250).
- [ ] Customer CSV import: phone only (no email column yet).
- [ ] Translations (English only today).
- [ ] Ideas from the Mimo teardown: wallet campaigns with quiet hours and a weekly cap, referral bonus on the friend's first visit, business-type templates, QR posters, retry-safe stamping on bad Wi-Fi, stamp undo.
- [ ] Own servers: only when the hosting bills justify it.
