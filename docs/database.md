# PostgreSQL setup and migrations

Use PostgreSQL 17 (the same major version exercised in CI), Node.js 22, and `npm ci`.
The checked-in initial migration includes the existing domain models, email
delivery tracking, and new `BaliRegion`/`JobCategory` reference tables. Migrations
are the database history; commit future migrations with their schema changes.
Do not use `prisma db push` as a release process.

## Local setup

Create separate development and test databases, using local PostgreSQL tools:

```bash
createdb lokerbali
createdb lokerbali_test
cp .env.example .env
```

Edit `.env` for your local database user/password, then run:

```bash
npm ci
npm run db:generate
npm run db:deploy
npm run db:seed
```

`db:deploy` applies only pending checked-in migrations and is safe to repeat.
`db:migrate -- --name describe_change` creates a new migration against a local
development database. The database role needs the normal Prisma migration
permissions (including a shadow database for `migrate dev`). `migrate deploy`
does not need a shadow database. Initial setup requires an empty database; for an
existing database created with `db push`, first assess/baseline its schema rather
than marking the initial migration applied without checking it.

## Seed behavior

`npm run db:seed` runs one transaction and inserts missing rows by unique key:

- All nine Bali kabupaten/kota, identified by stable slugs.
- Twelve initial job categories, including every category in the sample catalogue.
- Posting plans and social channels **only** from an explicit JSON configuration.
- An optional passwordless `ADMIN` **only** when `SEED_ADMIN_EMAIL` is supplied.

Repeated or concurrent runs preserve IDs, edited names, prices, durations,
active flags, password hashes, and suspension state. Seeds never update or delete
existing records. Renaming a plan (its unique seed key) makes its former name a
new record on a later seed; remove obsolete entries from your config when
renaming. Operational changes are available in the admin console, including plans, catalogues, and channel configuration.
Order price/duration snapshots remain unchanged.

Regions/categories are reference catalogues. The existing `Job.region` and
`Job.category` fields remain strings; employer forms validate them against these catalogues, and public search queries PostgreSQL directly. No example jobs or payments are seeded.

### Plans and social channels

Issue [#4](https://github.com/ditrois/lokerbali/issues/4) owns product decisions.
[Standard is now approved](standard-package.md) at Rp100,000 for 30 days with a
website listing and verified official social distribution. Its explicit
`prisma/seed.standard.json` keeps the plan inactive and seeds no channels. Use it
only through an operator-selected `LOKERBALI_SEED_CONFIG` path; the default seed
does not load it. Finish its description/benefits in admin, and keep checkout
closed while refund terms remain undecided. Other package and actual account
choices are still open. For local development, copy the separate inactive examples:

```bash
cp prisma/seed.example.json prisma/seed.local.json
LOKERBALI_SEED_CONFIG=prisma/seed.local.json npm run db:seed
```

The example price is a development fixture, **not an approved commercial price**.
The example channels are unverified; they do not establish Zernio support.
Keep `active: false` until the relevant business/provider decisions are confirmed.
On a new environment, pass an operator-reviewed configuration path explicitly;
the seed never automatically reads the example file.

The JSON object accepts only `plans` and `channels` (both optional arrays):

- Plan: `name`, integer `price` in IDR (1–2147483647), integer `durationDays`
  (1–3650), optional boolean `active` (defaults to false).
- Channel: lowercase `key` matching `[a-z][a-z0-9_-]{0,49}`, `name`, optional
  boolean `active` (defaults to false).
- Names are trimmed, 1–100 characters. Duplicate plan names (case-insensitive),
  duplicate channel keys, unknown fields, and invalid values fail before writes.

Changing seed configuration does not reconfigure existing rows. Confirm approval
before initially seeding active plans/channels in any shared environment.

The refund-policy migration adds a blank `SiteSettings.refundPolicy` and blank
historical `Order.refundPolicySnapshot` values. It closes existing checkout
settings rather than inventing terms. Blank policy text blocks enabling checkout
and creating orders on the server. Approved text belongs in admin settings;
it is not supplied by either seed example or the approved inactive Standard seed.
New orders snapshot the version displayed at checkout, while old snapshots remain
unchanged. Recording a future policy does not by itself enable checkout.

### Bootstrap admin

For a new account:

```bash
SEED_ADMIN_EMAIL=admin@example.com npm run db:seed
```

Replace the example with the intended operator address. Email is trimmed and
lowercased. No default admin email, shared password, or credential is committed.
A new admin has `passwordHash: null` and cannot use password login; secure
activation is available through `/akun/lupa` after Resend is configured and the worker is running. The reset link proves mailbox ownership, sets a password, and verifies the email. The seed itself does not send email. If the email already belongs to an `EMPLOYER`, the whole seed
transaction rolls back instead of granting admin access. An existing admin's
credentials and suspension remain untouched. Standardized output contains only
insert counts; errors do not print configuration, emails, or connection strings.

## Database verification

Create a disposable `lokerbali_test` database, then set the dedicated test URL:

```bash
DATABASE_TEST_URL=postgresql://postgres:postgres@localhost:5432/lokerbali_test npm run test:database
```

The test command requires `DATABASE_TEST_URL`; it never falls back to
`DATABASE_URL`. It creates a unique schema, deploys the real migration, re-runs
deployment, checks for schema drift, verifies seed idempotence/concurrency and
rollback, and checks publication/channel uniqueness and foreign keys. It removes
only that generated schema after the suite. If a process is killed, an abandoned
`lokerbali_test_*` schema can be removed from the disposable test database.
Never point test tooling at a production database.

`npm test` runs unit tests without PostgreSQL. CI uses a PostgreSQL service and
runs both suites in the existing validation job, preserving its check/gate names.

## Reset and restore (non-production only)

For a local database with disposable data, confirm the host/database in
`DATABASE_URL`, then run the interactive reset:

```bash
npx prisma migrate reset --skip-seed
npm run db:seed
```

This destroys local data and replays migrations. It deliberately has no `--force`
and is not a deployment command. Reapply your explicit seed config/admin email
if needed; do not rely on a previously exported value.

Before a non-production restore drill, create a custom-format backup using the
PostgreSQL tools (use a standard PostgreSQL connection string without Prisma-only
URL query parameters):

```bash
pg_dump --dbname="$DATABASE_URL" --format=custom --file=lokerbali-local.dump
createdb lokerbali_restore
pg_restore --dbname=postgresql://localhost/lokerbali_restore --no-owner --no-acl lokerbali-local.dump
```

Restore into a separate empty local database. Set `DATABASE_URL` to that restore
database and run `npx prisma migrate status`, `npm run db:deploy`, and
`npm run db:seed` as a smoke check. Check expected row counts and order snapshots
before switching a local application to the restored database. Backups can contain
personal data; keep them out of version control and delete disposable copies when
the drill ends. See [the production runbook](production-runbook.md) for production backup, rollback, and restore procedures.
