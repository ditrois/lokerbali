# LokerBali

A Bali-focused paid job marketplace with employer accounts, admin moderation,
manual payments, and durable distribution to official LokerBali social channels.

## Implemented application

- PostgreSQL-backed public search, region/category/work type/workplace/experience/
  salary filters, pagination, company pages, canonical URLs, sitemap, social previews,
  and `JobPosting` data for active jobs only. Drafts are private; expired jobs reject
  applications immediately even before the expiry worker runs.
- Auth.js credentials accounts, verified email, single-use password recovery,
  scrypt password hashes, role checks, suspension, and session revocation.
- Employer company profiles, private draft preview/edit/delete, checkout, order
  history, private payment proofs, and candidate management.
- Internal applications with explicit versioned consent and private CVs, plus
  validated WhatsApp, email, and HTTPS external application methods.
- Admin company verification, payment review, revision/rejection/approval,
  immediate/scheduled publication, plans, catalogues, channel verification,
  reports/takedown, accounts, retention holds, delivery queues, and searchable audit.
- Price, duration, name, benefit, and promotion snapshots on orders. Publishing
  requires a paid order and approval of the current content revision.
- Refund terms must be configured and displayed before checkout; new orders
  retain that policy text. Missing terms keep checkout blocked, and changing the
  policy does not rewrite existing orders.
- Deterministic square/story assets, Cloudinary public/private media storage, and
  a Zernio adapter with per-channel status, stable idempotency keys, safe retries,
  lease recovery, and operator reconciliation of unknown outcomes.
- An encrypted transactional email outbox with 14 Indonesian templates and Resend
  idempotency keys. `/email-previews` is unavailable in production.
- Expiry, reminders, scheduled publication, payment reconciliation, temporary-file
  cleanup, audited retention, and mailbox-confirmed data export/deletion.
- Consent-gated aggregate analytics and source attribution without raw search
  terms, candidate identities, or cross-session tracking.
- An optional Midtrans adapter with signature verification, authoritative status
  reads, refund/expiry mapping, and controlled manual fallback. It remains a
  candidate provider pending the business choice and live sandbox acceptance.

## Local development

Use Node.js 22 and PostgreSQL 17. Create development and disposable test databases,
then:

```bash
npm ci
cp .env.example .env
npm run db:generate
npm run db:deploy
npm run db:seed
npm run dev
```

Before starting, edit `.env`: set your database URLs and independent strong
`AUTH_SECRET`/`CRON_SECRET` values (at least 32 random characters each). Use
`STORAGE_DRIVER=database` only for local development. A production Railway service
requires Cloudinary storage. Public application queries always use PostgreSQL;
the old catalogue in `lib/jobs.ts` is a test fixture, never a public fallback.

No commercial prices, live channels, bank instructions, or shared admin password
are seeded automatically. Set `SEED_ADMIN_EMAIL` explicitly to create a passwordless
admin, configure Resend, run the worker, then activate it through `/akun/lupa`.
An existing employer is never silently promoted by the seed.

Use `/admin/pengaturan` and `/admin/paket` to configure approved business settings.
Checkout starts disabled. Channels are verified against Zernio's connected accounts
before activation; employer-owned social accounts are not used.

## Verification

```bash
npm run lint
npm run typecheck
npm test
DATABASE_TEST_URL=postgresql://postgres:postgres@localhost:5432/lokerbali_test npm run test:database
npm run build
npm run test:e2e
npm run audit:web
npm audit --omit=dev
```

The browser commands read `.env` for `DATABASE_TEST_URL`, create a unique disposable
schema, provision explicit test fixtures, and remove that schema after completion.
They clear live provider keys and never send live emails, payments, or social posts.
The database suite requires `DATABASE_TEST_URL` in the command environment and never
falls back to `DATABASE_URL`. For an installed browser, optionally set `CHROME_PATH`;
otherwise run `npx playwright install chromium` first.

The five browser scenarios include the complete employer-to-candidate journey,
expired pages, every application method, analytics consent, and axe checks at
1280px/390px plus employer/admin/moderation/checkout screens. CI keeps the existing
validation/gate jobs, uses isolated PostgreSQL, and preserves browser failure artifacts.

## Deployment and operations

The Docker image runs as a non-root user, applies migrations and insert-only seed
before serving, and exposes `/api/health`. A second Railway service runs
`npm run worker` with `railway.worker.toml`. An authenticated POST `/api/cron` is an
alternative scheduler entrypoint. Provider configuration is checked at runtime;
missing providers leave work queued rather than pretending delivery succeeded.

- [Database setup and non-production restore](docs/database.md)
- [Railway, provider setup, smoke tests, backups, incidents, and rollback](docs/production-runbook.md)
- [Implementation status and remaining live-release requirements](docs/implementation-status.md)
- [Existing product proposals and the exact launch decisions/access needed](docs/launch-decisions.md)

A local test run is not proof of live provider access or a deployed service.
Issue #4 still owns the approved domain, commercial package settings, final channels,
and payment-provider decision. Production release also requires actual service
connections, provider smoke tests, SSL, a restore drill, and monitoring configuration.
