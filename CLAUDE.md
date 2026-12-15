# Rules for this repo

## ALWAYS back up the production database before a risky change

The live database is Neon (Postgres 18). Neon can rewind only **6 hours** (free plan), so a mistake noticed later
can only be undone from our own backup. This rule has no exceptions, even for "small" or "obvious" changes.

**Risky = anything that writes to or changes the live database**, including:
- `DELETE`, `UPDATE`, `TRUNCATE`, `DROP`, `ALTER`, `INSERT ... ON CONFLICT DO UPDATE` run by hand (Neon SQL editor, psql, a script)
- running migrations (`node migrate.js`, `node admin/migrate.js`) or adding a new migration file that will run on deploy
- cleanup scripts (e.g. removing test or bot data), bulk imports, data fixes, `pg_restore`
- load or bot tests that create data on the live site

**Before doing any of it:**
1. Take a backup from the repo root (the URL is read from `.env`; never print it):
   ```
   mkdir -p backups && pg_dump "$(node -p "require('dotenv').config();process.env.DATABASE_URL_UNPOOLED")" -Fc -f "backups/stampwise-$(date +%Y%m%d-%H%M%S).dump"
   ```
   This one database also holds the admin panel's `admin` schema, so one dump covers both apps.
2. Check it worked: the file exists and is not empty, and `pg_restore --list <file>` runs without errors.
3. Tell the user the backup file path, then make the change.

**If the backup fails** (pg_dump missing, wrong version, no connection): STOP. Do not make the change.
Tell the user what failed. `pg_dump` must be version 18 to match the database.

To restore: `pg_restore --clean --if-exists -d "<database url>" backups/<file>.dump` (only when the user asks for it, and take a fresh backup first).

`backups/` is gitignored: dumps contain customers' phone numbers. Never commit, upload or share them.

## Generated files: edit the source, never the output

`node site/build.js` rewrites these files on every run, so a hand edit is lost at the next build:
- every public page under `public/` that `site/build.js` makes (`index.html`, `pricing.html`, `terms.html`, `blog/*`, `for/*`, `features/*`, `card-types/*`, …): edit the words in `site/build.js`.
- `public/site.css`: edit `site/site.css`.

`public/site.js` is NOT generated: edit it directly. After any site change, run `node site/build.js` and check `git diff` shows only what you meant to change.
