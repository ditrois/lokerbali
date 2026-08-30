# LokerBali

LokerBali is a Bali-focused paid job marketplace. Employers create and pay for job posts, administrators moderate them, and publication creates an idempotent social-distribution job.

## Current foundation

- Responsive Indonesian public marketplace and job details.
- Keyword, region, and category filters.
- SEO metadata and `JobPosting` structured data.
- Employer landing page and dashboard shell.
- Prisma domain model for employers, jobs, plans, orders, payments, moderation, reports, audit logs, and per-channel autopost results.
- Tested publication gates, workflow transitions, and autopost idempotency keys.

This PR intentionally does not pretend that production integrations are configured. Authentication, persistent CRUD, manual payment verification, Cloudinary/Zernio/Resend adapters, workers, admin UI, and Railway deployment remain tracked by issue #2.

## Local development

```bash
npm install
cp .env.example .env
npm run dev
```

Validation:

```bash
npm run lint
npm run typecheck
npm test
npm run build
```

## Safety invariants

- A job cannot publish without a paid order and moderation approval.
- A publication version creates at most one `AutopostJob`.
- Each channel has one result per autopost job, so retrying failed channels does not duplicate successful posts.
- Prices and durations are snapshotted onto orders.
- Candidate recruitment must never require an application fee.
