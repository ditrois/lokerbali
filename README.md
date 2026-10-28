# LokerBali

LokerBali is a Bali-focused paid job marketplace. Employers create and pay for job posts, administrators moderate them, and publication creates an idempotent social-distribution job.

## Current foundation

- Responsive Indonesian public marketplace and job details.
- Keyword, region, and category filters.
- SEO metadata and `JobPosting` structured data.
- Employer landing page and dashboard shell.
- Prisma domain model for employers, jobs, plans, orders, payments, moderation, reports, audit logs, and per-channel autopost results.
- Versioned PostgreSQL migration and repeatable seeds for Bali regions, job categories, and explicitly configured plans, social channels, and an optional admin.
- Tested publication gates, workflow transitions, autopost idempotency keys, and Indonesian transactional email templates.

This foundation intentionally does not pretend that production integrations are configured. Authentication, persistent CRUD, manual payment verification, Cloudinary/Zernio credentials, workers, admin UI, and Railway deployment remain tracked separately.

## Transactional email

Set `RESEND_API_KEY` and `EMAIL_FROM` to activate the Resend transport. Every business event must supply a stable `idempotencyKey`; the delivery store atomically claims that key and records `SENDING`, `SENT`, or `FAILED`, so a successful email cannot be sent twice and a failed email can be retried. In development, open `/email-previews` to inspect all 13 Indonesian templates. The route returns 404 in production.

## Local development

```bash
npm install
cp .env.example .env
npm run db:generate
npm run db:deploy
npm run db:seed
npm run dev
```

Start PostgreSQL and create the `lokerbali` database before running these commands. The default seed does not create commercial plans, social channels, or admin credentials. See [database setup](docs/database.md) for configuration, isolated integration tests, and non-production reset/restore procedures. Final business settings remain tracked in [#4](https://github.com/ditrois/lokerbali/issues/4).

Validation:

```bash
npm run lint
npm run typecheck
npm test
npm run test:database # requires DATABASE_TEST_URL pointing to a separate disposable database
npm run build
```

## Safety invariants

- A job cannot publish without a paid order and moderation approval.
- A publication version creates at most one `AutopostJob`.
- Each channel has one result per autopost job, so retrying failed channels does not duplicate successful posts.
- Prices and durations are snapshotted onto orders.
- Candidate recruitment must never require an application fee.
