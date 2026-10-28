# Implementation and release status

Updated 28 October 2026. This records what is implemented in the repository and
what still requires external configuration/verification. It does not mark a
production deployment or a live provider test complete.

| Work item | Repository implementation | Remaining release work |
| --- | --- | --- |
| #4 Product decisions | Standard approved at Rp100,000/30 days with website and verified official social distribution; inactive explicit seed prepared; existing branding retained | Approved domain, refund rules, salary/verification policies, actual social accounts, and any additional package decisions; gateway choice optional for manual MVP |
| #5 Database | Versioned migrations, nine Bali regions, twelve categories, explicit plan/channel configuration, safe bootstrap admin, repeat-safe/concurrent seed tests | Apply to the actual Railway database and supply approved configuration |
| #6 Accounts | Auth.js credentials, verified registration, single-use reset/activation, scrypt, roles, suspension and session revocation | Verify the real Resend sending domain/mailbox flow |
| #7 Company profiles | Ownership checks, logo/contact/address/profile editing, public company pages, audited admin verification | Review real company records and verification policy |
| #8 Job workflow | Private draft create/edit/preview/delete, revision guards, submit/review/reject/revise, paid/current-revision publish gates and schedules | Operational smoke test on staging |
| #9 Marketplace/SEO | PostgreSQL search/filters/pagination, public company pages, sitemap/canonical/OG, active-only JobPosting, private drafts and SEO-safe expired pages | Verify the real domain/URLs after deployment |
| #10 Applications | Internal form/private CV/consent/notifications/candidate status; guarded WhatsApp/email/HTTPS redirects | Designated candidate/employer live smoke test |
| #11 Monetization | Admin-editable single-post plans, approved inactive Standard seed, durable package and displayed-refund-policy snapshots, missing-policy checkout guard, private evidence, approve/reject/re-upload, expired invoice recovery and publish gates | Refund decisions/text and transfer/QRIS instructions; real payment verification smoke test; bundle rules and a credit/redemption implementation if included at launch; keep checkout closed |
| #12 Admin operations | Company/account/catalogue/plan/channel controls, moderation/payment/report queues, takedown/suspension, audit search, delivery monitoring/reconciliation, legal holds | Bootstrap and activate real admins; confirm operational owners |
| #13 Social assets/media | Deterministic 1080px square and 1080x1920 story rendering, version reuse, alt/CTA metadata, Cloudinary public/private storage adapter | Real Cloudinary upload/private-download/cleanup test |
| #14 Zernio | Connected-account verification, image-platform allowlist, per-channel create/get/retry, signed webhook dedup and reconciliation | No official accounts exist yet; intended Instagram/TikTok/X/Threads targets need account creation and access, TikTok-specific implementation, X cost approval, and authorized publication tests |
| #15 Durable delivery | Atomic claims, leases/stale recovery, channel snapshots, one result per target, bounded idempotent retry, unknown-outcome reconciliation and manual controls | Provider-account acceptance test; preserve 24-hour dedup assumptions during operations |
| #16 Email follow-through | 14 Indonesian templates, encrypted transactional outbox, atomic claims, bounded Resend HTTP requests and stable keys, redacted errors and retry caps | Verify sender domain and designated mailboxes; monitor delivery |
| #17 Security | Role/ownership checks on mutations, session invalidation, durable rate limits, typed validation, URL/file validation, private asset access, CSP/headers, redacted operational logs | Confirm trusted proxy setup and production secrets |
| #18 Maintenance | Expiry, reminders, scheduled publishing, payment reconciliation, cleanup and audited retention; protected POST cron or continuous worker | Run the production worker/scheduler and verify alerts/timezone |
| #19 Test automation | Unit/PostgreSQL/browser coverage, isolated schemas, test-only fixtures, axe checks, CI failure artifacts | GitHub Actions billing/spending capacity prevents jobs starting; restore capacity and pass CI on the final PR head |
| #20 Production | Dockerfile/non-root pruned runtime, Railway web/worker configuration, DB health, preflight and production runbook | Railway connection/deployment, domain/SSL, provider access, backup/restore drill and alerts |
| #21 Gateway | Optional Midtrans invoice/status/cancel adapter, SHA-512 webhook verification, authoritative reconciliation, paid/expired/failed/refunded mapping and safe manual fallback | Business provider choice, sandbox credentials and acceptance, production activation |
| #22 Privacy follow-through | Published policies, versioned consent, mailbox-confirmed export/deletion, retention/anonymization, legal holds and audit | Confirm operational/legal contacts and exercise production deletion/restore procedures |
| #23 Metrics | Consented search/detail/apply events, operation totals, allowlisted source/medium/campaign attribution, admin 30-day view and 90-day retention | Validate real source links after live channels are connected |
| #24 Accessibility/performance | Keyboard/focus/labels/error/loading states; desktop/mobile axe checks including forms/moderation/checkout; Lighthouse budgets | Keep the same checks enforced for future changes |

## Verification boundaries

The automated suite contains 51 unit tests, 51 PostgreSQL integration tests, and
five browser scenarios. Browser scenarios include the complete employer journey,
application methods, expiry, consent withdrawal, private-file isolation, suspension,
and accessibility at desktop/mobile widths. Fixtures use only disposable schemas
and injected provider responses. They do not deliver live messages or take money.

Local release verification also passed the Node.js 22 production build, lint,
type checks, all seven Lighthouse route budgets, and the production dependency
audit (zero vulnerabilities). The final Docker image passed fresh migration/seed,
database-backed HTTP, native social-image rendering, and worker smoke checks as a
non-root user with development tools removed. An isolated PostgreSQL dump/restore
preserved representative counts (3 users, 7 jobs, 6 orders, 6 payments, 9 regions)
and had no pending migrations. These are local checks, not production acceptance.

The refund-policy follow-through was verified with 107 passing tests (51 unit,
51 PostgreSQL, five browser scenarios), including displayed-policy version checks
and immutable order terms. A fresh pruned Docker runtime seeded Standard at
Rp100,000/30 days inactive, exposed no active commercial plan, and kept checkout
closed with zero channels. A disposable upgrade from the prior schema changed
the legacy checkout flag from enabled to closed and left historical policy
snapshots blank; representative row counts and restored migration state matched.

Funnel totals are aggregate event counts, not unique-user cohorts or a claim of
person-level conversion attribution. Unsupported image/video formats cannot be
activated merely by entering a channel name. A successful HTTP response from a
provider is not treated as a successful social post without its target result.

The default production seed creates neither commercial plans nor live channels,
and checkout remains disabled until configured. No domain, bank account, provider
permission, deployment, SSL certificate, backup, or alert has been fabricated.

## Inputs needed to finish the live release

1. A GitHub account billing owner to resolve the Actions payment/spending-limit
   block, then a successful CI run. No checks have been bypassed.
2. An installed/connected Railway integration (or equivalent configured deployment
   credentials), the intended project, and the approved domain/DNS access.
3. Refund rules, salary/verification policies, and transfer/QRIS instructions.
   Standard is approved at Rp100,000/30 days with website and verified official
   social distribution; checkout stays closed. Additional packages are undecided.
   Gateway selection is optional for a
   manual-payment launch. Bundle credits and publish-only verification require
   further implementation if selected; they are not configuration-only choices.
4. Resend, Cloudinary, Zernio and optional payment sandbox credentials, verified
   sender/official social accounts, and designated test mailboxes/channels.

These inputs were requested while implementation continued. Repository work can
be reviewed independently; live acceptance remains open until it is actually run.
See [the runbook](production-runbook.md) for the exact release and smoke-test steps.
The [decision and access worksheet](launch-decisions.md) records the existing
proposals, current defaults, exact missing inputs, and dependent implementation.
