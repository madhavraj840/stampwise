# Stampwise timeline

Everything in one place: what is done, what we are on now, and what is next.
Tick items off as they get done. Last updated 10 Dec 2026 (day build: new look, posters, starter cards, referrals).

Legend: [x] done · [ ] to do · (you) = your job, no code · (me) = code work

---

## 1. DONE

- [x] Global + email release live (commit bf49051): email codes, any country phone, shop currency and time zone, email reset links.
- [x] Brevo email variables set in Vercel Production. Emails come from Stampwise <no-reply@mail.loyalty.bunkwise.in>.
- [x] Competitor study: Mimo and Highlightcards teardowns, read in full.
  - Mimo: https://claude.ai/artifact/QUfDyYxM3JdwZanH3kjAWW
  - Highlightcards: https://claude.ai/artifact/Hk3j7oLmZdwCbzp83rzWBY
- [x] Decisions agreed for the revamp (details in section 2).
- [x] "Price by shop size" idea parked for later (section 6).
- [x] Night build, 10 Dec 2026, done on this computer only (NOT live yet, nothing committed or pushed): Part 1, most of Part 2, and Part 3 below.
  Tests: 55 old + 40 counter + 34 staff API checks, plus browser walkthroughs. All passing.
- [x] Day build, 10 Dec 2026, also on this computer only (NOT live): new Mimo-style look for the shop and the customer app, new Overview, posters, starter cards, referrals.
  Tests: 25 new referral API checks + a browser walkthrough of every new screen; all earlier suites re-run and passing.
- [x] Reference screenshots of Mimo, Highlightcards, Loopy, BonusQR, Kangaroo, Boomerangme, Square: in Downloads (swref-*.gif, swref-notes.txt, swref-notes-v2.txt).
- [x] Google Wallet demo account (test only, your personal Gmail): Issuer ID 3388000000023263364, service account wallet-issuer@stampwise-wallet.iam.gserviceaccount.com.
  The key is saved in `.env` (never committed). Do NOT finish the "Business Profile" in the Pay & Wallet Console: it would link your Play/AdSense payments profile.

---

## 2. NOW: planning the revamp (no code yet)

Decided so far:
- Stamping: customer scans the shop QR (main way). Backups: shop scans the customer's QR, or types their phone number. Every stamp records how and by whom.
- One stamp per visit for every bill. Typing the bill is optional; it moves the customer up the spend levels the shop sets.
- Plans: Starter / Growth / Premium. Growth is the one we push; Premium is the anchor.
- Trial: 7 days Growth, then 7 days Starter (active shop) or 14 days Starter (quiet shop). One trial per business.
- Country prices: fixed per country group, locked at email confirmation, changed only from admin for all shops.
- Until billing is ready: after the trial, shops stay on free Starter with a subtle "Talk to us". Never cut off. Admin switch turns payments on later.
- Google Wallet: code written but switched off. Apple Wallet: not built. Customers see web cards only.
- Customer notifications: browser web push.

Open right now:
- [ ] (you) Reply on the customer notifications + admin panel proposal ("What's wrong or missing?").
- [ ] (me) Show the ways to build it (keep plain JS split into modules, or a small framework) and recommend one.
- [ ] (me) Write the full design document, get it checked, bring you any last questions.
- [ ] (you) Approve the design document.
- [ ] (me) Turn it into a step-by-step build plan.

### 2b. Waiting for your decision (from the night build)
- [x] (you, 13 Dec) Auto-approve removed: every scan waits for the shop. **Going live changes behaviour for existing shops:** one stamp a day and the scan-abuse limits become ON for every shop (today they are off in production). Shops can switch them off in Settings. OK?
- [ ] (you) **"₹X more to Gold" for customers:** the shop screen already says "Customers never see amounts". Show customers the amount, show only "2 more visits"-style progress, or nothing?
- [ ] (you) Birthday stamps arrive at the start of the birthday week (up to 6 days early) so the customer has a week to come in. OK?
- [x] (you, 13 Dec: yes, shop sets the months) Stamp expiry counts from the last visit (no visit for N months wipes the stamps), not per stamp. OK?
- [x] (you, 13 Dec) Tested and deployed: backed up, pushed, migrations ran.
- [x] (you, 13 Dec: changed) Undoing a friend's only visit now also takes back the inviter's bonus (unless it already paid for a reward). Was: a friend's undone stamp does NOT take back the referrer's bonus (the shop can undo the bonus stamp from that customer's history). OK?
- [x] (you, 13 Dec: yes) Google review prompt now shows from the customer's 2nd visit (was: every approved stamp, once a week). OK?
- [x] (you) Delete the Wallet key file from Downloads (stampwise-wallet-56cfa2c2d674.json): it is already copied into `.env`.

---

## 3. NEXT: building, in this order (me)

Each part is built, run locally for you to test, and only pushed live when you say so.

- [x] Part 1. Counter + waiting states (live)
  - [x] Loading / "Sending code…" / "Saving…" / "Logging in…" on buttons, a thin bar at the top while saving, "Loading…" screen on first open.
  - [x] Approvals tab is now the Counter: type phone (creates the customer if new) or scan the customer's QR, REWARD READY in yellow with "Give it now", 10-second Undo.
  - [x] Customers have a "My QR" button on their card for the staff to scan.
  - [x] Limits are shop settings: one stamp a day (on), scan-abuse limits (on). They apply to every way of stamping.
  - [x] Stamp expiry setting (never, 1, 2, 3 or 6 months without a visit); the customer sees the date on their card.
  - [x] Every stamp records how it was given (scan, card QR, phone, welcome, birthday) and who gave it.
  - [x] New dashboard look: black sidebar with a yellow "Open counter" button, white main panel. Overview = your card + QR + share link,
        "Grow your business" shortcuts, numbers against the period before, stamps-by-day bars, regulars this month, latest at the counter.
  - [x] Customer app in the same look: dark welcome panel, round QR button in the bottom bar, "N to go" on each card.
- [~] Part 2. Customer features
  - [x] Quick filters with counts: birthday this month, not seen in 30 days, close to a reward, new, regulars, rewards waiting, Gold and up.
  - [x] Welcome stamps and birthday stamps (0 to 5 each, shop decides). Birthday stamps go at the start of the birthday week.
  - [x] Private note per customer. Stamp history with "Undo" (needs a reason).
  - [ ] Customer side: "₹X more to Gold" (needs your decision, see section 2b).
- [x] Part 3. Staff logins (live)
  - [x] Owner adds staff in Settings → Staff (name, email, password). Staff log in on the same page and see only Counter and Winners.
  - [x] Staff can undo only their own stamps. Owner sees "by Name" in history and stamps per staff (30 days).
  - [x] Turning access off or changing the password signs them out at once.
  - [ ] Alert on odd volumes: not built yet.
  - [x] Staff limit per plan (Starter 1, Growth 5, Premium 15): built with plans.
- [x] Part 4. Growth tools (live)
  - [x] Starter cards: 12 kinds of shop (Café, Salon, Bakery…), each with a stamp, colours and rewards, shown live on the card before using it.
  - [x] Posters tab: Collect stamps (yellow), Members club (dark gold), How to join (white, 3 steps), Table tent (fold), Instagram story picture.
  - [x] Referrals: on/off, 1-5 bonus stamps, most friends per customer (5-100). Customers share their own link from their card;
        the friend's first approved stamp pays the bonus once. Own link, tampered links and existing customers don't count. Stats + top inviters.
  - [x] Google review prompt: already there; now from the 2nd visit.
- [~] Part 5. Plans, trial, billing switch, admin panel (live since 13 Dec 2026; migration 016)
  - [x] Starter / Growth / Premium with locks: notifications (Starter 0, Growth 2, Premium 4 a week), staff logins (1 / 5 / 15).
  - [x] 7-day Growth trial for every shop (existing shops: from the day 016 runs), then free Starter. Never cut off.
  - [x] Trial pill on Overview, Plan & billing page (upgrade = email to support@bunkwise.in), one-time "your trial ended, you lose X" sheet.
  - [x] Pricing page reads prices from the database, India ₹ / other countries $. Prices are PLACEHOLDERS (₹499/999/1,999, $19/35/59): change them in admin → Plan prices.
  - [x] Admin: plan column, "Set plan (manual payment)" (e.g. growth 12), "Extend Growth trial", Plan prices.
  - [x] (you, 15 Dec) Prices: US$30 / 50 / 100 a month before tax, same in every country, shown in the visitor's currency rounded up (India ₹3,000 / 5,000 / 10,000). Rates fetched daily.
  - [ ] Not built: online checkout (Razorpay/Paddle), payment reminders, price locked per shop at sign-up, the 7-day Starter second trial phase, sales leads list.
- [~] Part 6. Customer web push (live since 13 Dec 2026, migration 015; off until VAPID keys are set on Vercel)
  - [x] Ask on the home screen, send screen with audience counts, 9:00 to 21:00 only, max per week by plan, opt-out (offers switch and "Turn off"), automatic "reward ready" message.
  - [ ] Not built: iPhone "Add to Home Screen" guide, test send to yourself.
- [~] Part 7. Google Wallet: live code, switched off. On only when GOOGLE_WALLET_ISSUER_ID + GOOGLE_WALLET_KEY are set on Vercel. Passes are a snapshot (no live updates yet).

---

## 4. YOUR JOBS IN THE BACKGROUND (no code)

Company and payments:
- [ ] Register the company (OPC or Pvt Ltd).
- [ ] Company bank account.
- [ ] Company email (Zoho or Google Workspace).
- [ ] GST for the company + LUT (zero GST on foreign sales), via a CA.
- [ ] Razorpay account (India payments).
- [x] (15 Dec) Paddle account made. Paddle is the main checkout (most shops are outside India); Razorpay only if Indian shops need it.
- [ ] Google Pay & Wallet Console with the company Gmail, then ask for issuer approval (turns on Google Wallet).
- [ ] Meanwhile: manual payments (your GST or PayPal) can be recorded in admin once Part 5 is built.

Setup before marketing:
- [ ] New Brevo API key: the current one was pasted in a chat. Make a new one, replace it in `.env` and Vercel, delete the old one.
- [ ] Vercel Pro (the free Hobby plan does not allow commercial use).
- [ ] Neon paid plan (longer restore window than 6 hours, more compute).
- [ ] Uptime monitor (free, Better Stack): Create monitor → `https://loyalty.bunkwise.in/healthz`, every 3 minutes, email + phone alerts.
- [ ] Preview database values: in Neon open the `preview` branch → Connect, then add Preview-only variables in Vercel:
  main project `DATABASE_URL` (pooled) + `DATABASE_URL_UNPOOLED` (direct); admin project `STAMPWISE_DATABASE_URL` + `STAMPWISE_DATABASE_URL_UNPOOLED`.
  Until then preview deploys fail to connect (production is not affected).
- [ ] Separate Preview values for `SESSION_SECRET`, `CRON_SECRET`, VAPID keys (today shared with Production).

---

## 5. AFTER THE COMPANY IS READY

- [ ] (me) Connect Paddle checkout (same rounded prices per currency as the pricing page), then switch admin billing to "Checkout" mode.
- [ ] (me) Switch on Google Wallet in admin and fix anything the first real test shows.
- [ ] (me) Apple Wallet (needs a paid Apple developer account).

---

## 6. LATER (parked, not planned yet)

- [ ] Automatic nightly database backup to separate storage (today backups are taken by hand before risky changes).
- [ ] Error tracking (e.g. Sentry).
- [x] (decided 13 Dec) No SMS ever. Phone-only customers keep opening their card with the number alone until they add an email.
- [x] "12,50" is now read as 12.50 (then rounded to 13). Bills stay whole amounts: paise/cents need a migration of the money columns (later, if shops ask).
- [x] Customer import takes Name, Phone, Email, Stamps (phone or email per row).
- [ ] Translations (English only today).
- [x] Retry-safe stamping at the counter: a dropped tap is resent with the same key, never stamped twice.
- [ ] Branches (multiple locations, Premium).
- [ ] Own servers: only when the hosting bills justify it.
- [ ] Price by shop size (decided 9 Dec 2026: not now; prices stay fixed per country and plan, changed only from admin for all shops).
  Idea: bands by active customers (visited in the last 30 days), shown on the pricing page, checked at each renewal (yearly plans once a year), 14 days' notice before a price goes up:
  up to 300 → base price · 301 to 1,000 → 1.5 × base · over 1,000 → 2 × base.
  Note: a Razorpay UPI AutoPay subscription can't change amount; the shop must approve a new mandate. Card subscriptions can be updated.
