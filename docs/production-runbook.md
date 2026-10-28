# Production runbook

## Release prerequisites

The repository includes the application and provider adapters. A successful local
test run does not establish a live deployment or prove provider authorization.
Before opening checkout, confirm the domain, pricing/duration/benefits, refund
terms, salary policy, company-verification policy, and initial social channels
tracked in #4. Existing LokerBali branding is retained pending those decisions.
The initial migration/seed never sells an example plan or enables an unverified
channel automatically.

Required services: Railway PostgreSQL, a web service, a worker service, Cloudinary,
Resend with a verified sending domain, and Zernio with the official LokerBali
accounts connected. Midtrans is an optional implemented gateway adapter; choosing
it as the commercial payment provider and running its live/sandbox acceptance
tests still requires an operator decision and credentials. Manual payment is the
MVP path and requires approved transfer/QRIS instructions.

## Railway services

1. Connect the GitHub repository to a Railway project and add PostgreSQL 17.
2. Deploy the web service using `railway.toml` and the Dockerfile. Set
   `NEXT_PUBLIC_APP_URL` as a build and runtime variable to the approved HTTPS
   origin. Set `AUTH_URL` to the same origin, and `AUTH_TRUST_HOST=true` only behind
   the controlled Railway reverse proxy. Do not cache/rewrite authenticated pages.
3. Bind `DATABASE_URL` to the Railway private PostgreSQL URL. Configure a different
   disposable database for local/CI tests; never run browser fixtures in production.
4. Set strong independent `AUTH_SECRET`, `CRON_SECRET`, and
   `ZERNIO_WEBHOOK_SECRET` values (at least 32 random characters). Configure
   `STORAGE_DRIVER=cloudinary`, `CLOUDINARY_URL`, `RESEND_API_KEY`, `EMAIL_FROM`,
   and `ZERNIO_API_KEY`. Secret values belong in service variables, not Git.
5. Optionally set `SEED_ADMIN_EMAIL` to the intended administrator's address.
   Startup runs `prisma migrate deploy` and the insert-only seed before listening.
   Failed migrations stop the release; they are never ignored or replaced by
   `db push`. Do not edit checksums of applied migrations.
6. Create a second service from the same source, selecting
   `railway.worker.toml`. It runs the durable worker continuously; it needs the
   same database, application origin, provider credentials, and encryption secret
   as the web service. Deploy migrations before starting workers on a new release.
7. Attach the approved domain, verify DNS/SSL, and run `npm run check:env` with
   the production variables. This checks presence/format only, not live access.
8. Use `/akun/lupa` to activate the seeded admin through its mailbox. Verify the
   reset and login flow, then configure the contact email, commercial plans,
   payment instructions, approved refund text, business policies, and channels in
   `/admin`. Refund text starts blank and blocks checkout. Keep checkout closed
   until the user's remaining release decisions have been completed.
9. Enable checkout only after an operator has reviewed those values and completed
   the live smoke checks below. A database-connected `/api/health` alone is not a
   launch-readiness signal.

The Docker build accepts an optional `proxy_ca` build secret for managed cloud
executors. It extends Node trust with that CA; TLS verification remains enabled.
On Railway the standard public trust store is used. Local example:

```bash
docker build --secret id=proxy_ca,src="$CODEX_PROXY_CERT" \
  --build-arg NEXT_PUBLIC_APP_URL=https://your-approved-domain.example \
  -t lokerbali:release .
```

## Workers and schedules

The worker runs one maintenance cycle, then waits approximately one minute after
completion. Use one worker initially. Multiple workers are supported by database
claims/idempotency, but increase provider traffic and database load.

Each cycle:

- Expires overdue jobs; application routes also reject overdue jobs immediately,
  without waiting for this scan.
- Publishes due schedules after rechecking the approving admin, payment,
  company/account status, and content revision.
- Queues one reminder three days before expiry, and one expiry notification.
- Applies bounded retention batches, respects legal holds, and audits each record.
- Deletes temporary media older than one hour, expired account tokens/rate-limit
  buckets, and analytics aggregates older than 90 days. Email recipient/payload
  data is scrubbed after 30 days while redacted delivery tombstones remain.
- Reconciles payment statuses in least-recently-checked order.
- Processes social and email queues if their providers are configured. Missing
  configuration leaves messages queued; it is not reported as successful delivery.

All stored timestamps and worker comparisons use UTC. User-entered publication
times are labelled WITA and converted using UTC+08:00 (`Asia/Makassar`). Reminder
dates are formatted in WITA. Restarting a worker is safe; social leases expire
after ten minutes, and stale email claims after five minutes.

An external scheduler may POST `/api/cron` with
`Authorization: Bearer <CRON_SECRET>` instead of running the worker. GET requests
do not perform maintenance. Keep the secret out of URLs and access logs. Concurrent
ticks are safe, but do not configure redundant schedulers without an operational
reason. The endpoint is limited to six authorized calls per minute.

## Provider configuration and live smoke checks

Use a designated test employer, candidate mailbox, payment sandbox, and approved
test social accounts. Local tests inject providers and never send live messages.

1. Check `/api/health`, public listing/search, protected-route redirects, and
   unauthorized file/cron access. Confirm the production canonical URLs and
   sitemap use the approved domain, and non-production environments are not indexed.
2. Register/verify an employer, complete a company profile, verify it in admin,
   create/preview a draft, and confirm it is absent from search/sitemap/direct URLs.
3. Checkout an approved plan, upload a private payment proof, reject/re-upload it,
   and approve the correct proof. Verify the old price/duration snapshot survives
   a plan edit. Confirm the refund text is shown before checkout and saved on the
   order; an outdated policy version requires refreshing the checkout page.
   Later policy edits must not overwrite old orders. Check proof access as owner,
   admin, unrelated employer, and anonymous.
4. Request a content revision, resubmit, approve, and publish. Verify one queue task
   per publication version; re-clicking publish must not extend the paid term.
5. In `/admin/kanal`, enter the actual account ID/platform and save. The adapter
   checks Zernio's connected-account list before marking a channel verified. Only
   the adapter's supported image platforms may be enabled; do not assume video-
   only platforms or every account permission is supported.
6. Confirm square/story renders, Cloudinary storage, one post per active channel,
   and persisted external IDs/URLs. Trigger one channel failure and prove retry
   polls/retries that original post without duplicating a successful channel.
7. Verify private resume delivery, owner-only candidate management, transactional
   email delivery status, expiry/reminder behavior, report takedown, suspension,
   analytics consent withdrawal, and mailbox-confirmed data export/deletion.

Zernio webhook URL: `/api/webhooks/zernio`. Configure the shared secret and the
documented `X-Zernio-Signature` HMAC-SHA256 of the raw body. Signed events wake
status reconciliation; provider GET remains authoritative. Replayed event IDs
are deduplicated. A disconnected account disables its local channel.

For Midtrans, keep `MIDTRANS_PRODUCTION=false` until sandbox acceptance is proven.
Configure `MIDTRANS_SERVER_KEY` and webhook `/api/webhooks/midtrans`. Verify the
SHA-512 signature, amount, and authoritative status read. Exercise paid, expired,
denied, cancelled, refunded, duplicate, and out-of-order notifications. A capture
with fraud challenge is not accepted as paid. Refunds withdraw application intake.
Enable production only after business approval and a controlled provider smoke test.

Manual fallback from a gateway invoice is locked until an administrator obtains
provider-confirmed cancellation. An ambiguous create is not blindly repeated with
a new order ID. Investigate it in the provider dashboard and reconcile the original
order. Never approve manual payment while an active/unknown gateway invoice could
still settle.

## Retry and incident handling

The social worker snapshots public content and channel targets for each publication.
It checks current job/company/account/channel eligibility before each send.
Publication edits or takedown stop new sends. A provider call already in flight
cannot be recalled; inspect the provider and remove any already-published scam
post through that provider's controls.

One Zernio create uses one stable key per result; creates are not repeated after
23 hours of unknown outcome because Zernio's documented dedup window is 24 hours.
Inspect terminal `IDEMPOTENCY_WINDOW_EXPIRED` results manually. Do not delete the
row or generate a new key to bypass this guard. Known provider posts are polled
before retrying the original failed post. Use `/admin/antrean` for safe retries. For an unknown result beyond the dedup window, enter the known original provider post ID in the reconciliation form; the server verifies its target account and matching publication content before attaching it.
Email retries also stop before the Resend 24-hour dedup window. Provider failures
are stored as bounded static codes, never raw payloads or credential-bearing URLs.

On outage, leave the queues intact and disable affected channels if needed. Restore
the provider, confirm authorization, and retry eligible results. Successful results
are never reset. Do not manually edit `SUCCEEDED` rows back to pending.

Logs are structured operational event names, record IDs, and counts. Alert on
sustained HTTP 5xx, failed health checks, payment reconciliation failures, overdue
maintenance, terminal delivery failures, and growing queue age. Configure these
alerts in Railway/your monitoring service after deployment. Do not route candidate
data, token URLs, or provider response bodies into alerts. Sentry is optional and
is not configured by this repository.

## Backup, restore, and rollback

Enable scheduled PostgreSQL backups in Railway with the organization's approved
retention policy. Complete a restore drill before launch; a backup existing is not
proof it can be restored. Use an isolated restoration database and PostgreSQL
client tools; see [database.md](database.md) for local commands. Keep encrypted
backups outside Git, restrict operators, and record drill time/result.

During a drill, verify migration checksums/status, representative users/jobs/order
snapshots, queue uniqueness, audit counts, and private-file references. Prevent
the restored environment from contacting real providers until reconciliation is
reviewed: turn off the worker and remove live provider credentials. A database
restore can resurrect unsent-looking rows whose external messages already exist;
never replay them without reconciling provider IDs and dedup-window limits.

For application rollback, pause the worker, deploy the previous healthy image,
verify schema compatibility, and run smoke checks. These migrations preserve the
original initial migration. The refund-policy migration adds blank policy/snapshot
fields and closes legacy checkout settings; it never assigns invented terms to
old orders. Keep checkout closed when rolling back to code that predates the
policy guard. Do not reset/drop a production
database or attempt destructive down-migrations to roll back application code.
For data rollback, restore to a new database and reconcile external side effects
before switching connections. Document the incident and affected publication/order
IDs without copying personal data.

## Secrets and privacy operations

Rotate provider keys through their dashboards and Railway variables, then verify
authorized status reads before resuming deliveries. Keep a consistent `AUTH_SECRET`
across replicas. Reset/suspension/closure also invalidates existing sessions through
the user's session version. The current outbox encryption key is derived from
`AUTH_SECRET`: drain pending encrypted deliveries before a planned rotation, or
perform an explicit offline re-encryption under maintenance before switching all
replicas. Never rotate one replica independently and strand ciphertext. In an
emergency compromise, revoke sessions immediately and account explicitly for
queued notifications that require secure reissue.

Data subjects use `/hak-data`; requests require proof of their mailbox through a
single-use, expiring link. Deletion does not run on an email link GET; confirmation
requires a POST. Administrators set and release audited legal/security holds in `/admin/data`. Legal holds block automatic erasure. Review exceptional/large
requests with an audit trail, and disclose any legal retention rather than falsely
marking erasure complete. Closed accounts are anonymized after 30 days; transaction
evidence follows the documented five-year policy.
