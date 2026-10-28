# Launch decisions and access

Checked 28 October 2026 against the existing [MVP plan (#2)](https://github.com/ditrois/lokerbali/issues/2),
[decision issue (#4)](https://github.com/ditrois/lokerbali/issues/4), their comments,
[#11](https://github.com/ditrois/lokerbali/issues/11),
[#21](https://github.com/ditrois/lokerbali/issues/21), and this repository.
This is the release worksheet for [PR #34](https://github.com/ditrois/lokerbali/pull/34),
not a replacement project plan or approval of commercial settings.

## Existing proposals and defaults

| Topic | Documented position | What the owner must supply or decide |
| --- | --- | --- |
| Packages | Standard is approved at Rp100,000 per posting for 30 days, with website and verified official social distribution, without Featured/Urgent placement; other packages remain TBD | Decide any additional launch packages; complete the activation requirements below for Standard |
| Numeric price example | `prisma/seed.example.json` remains a development fixture. The matching approved Standard values are separately recorded in `prisma/seed.standard.json`, inactive | The user's explicit decision approves Standard's price/duration; it does not approve selling the example plan or opening checkout |
| Manual payment | #2/#11 specify bank transfer/QRIS, evidence upload, and admin approval for MVP | Approved bank/account holder/account number or merchant QRIS/instructions, contact, payment reviewer, and review expectations |
| Gateway | #21 places gateway adoption after manual MVP; PR #34 implements Midtrans as a candidate adapter | Gateway selection can wait for a manual-payment launch. If adopting Midtrans, approve that choice and provide sandbox access before activation |
| Refunds | The user deferred the policy. Its configuration starts blank, which blocks enabling checkout and new orders; policy text is preserved on each new order | Decide the eligibility, amount/fees, timing, method, and operator questions below before filling the policy or opening checkout |
| Domain and brand | #4 leaves both open; current LokerBali identity is retained | Approved production origin, ownership/DNS access, and whether the current name/visual identity may launch |
| Application method | #2 leaves internal form/WhatsApp/email/external choice open; current configurable default is internal | Confirm the default; employers can still choose a supported method per job |
| Salary | #4 leaves required display open; current default permits omission | Confirm whether a salary range must be supplied |
| Company verification | #2 asks before checkout versus before publish; current enabled setting checks both | Keep the current before-checkout rule, or specify another stage and verification evidence/reviewer |
| Social distribution | The user has no official accounts yet; intended targets are Instagram, TikTok, X/Twitter and Threads, with further platforms unspecified. None is connected or verified | Choose a handle, create the official accounts, finish TikTok-specific implementation, confirm X usage costs, connect/verify the actual Zernio accounts, and authorize a designated test target |
| Operations and privacy | No live admin, support, privacy, payment reviewer, or alert recipient is configured | Bootstrap admin email, support/privacy contact, payment/moderation owner, and alert destination |

Approved Standard terms are recorded in the repository with an inactive explicit
seed configuration. No live settings have been applied. Checkout defaults to
disabled, and the default seed creates no packages or live channels.

## Standard package discussion

On 28 October 2026, the user selected **Rp100,000 for 30 days**, a website listing
plus verified official social channels, and no Featured/Urgent placement for
Standard. They deferred the refund policy and explicitly requested that checkout
remain closed. See the [approved terms and sourced comparison](standard-package.md).
The [official social launch plan](social-launch.md) records the intended platforms,
current implementation limits, account setup sequence, and draft profile copy.

## Refund decisions still deferred

No rules below have been selected, and none is prefilled as a default:

| Situation or detail | Exact decision still needed |
| --- | --- |
| Paid job rejected before any publication | Offer revision first, return the payment, or another approved resolution; specify eligibility and the refundable amount |
| Employer cancellation | Eligibility before scheduled publication and after website/social publication; any partial or prorated amount |
| Website published but a social channel fails | Retry/service remedy, credit, partial refund, or other resolution; define when delivery counts as complete |
| Takedown for prohibited or misleading content | Whether/how the approved policy treats an employer's violation differently from a platform delivery failure |
| Amount and fees | Full/partial amount, any deductions, and handling of duplicate payments or overpayments |
| Timing and responsibility | Request deadline, processing time, approving operator/contact, and destination/method for returning money |

The implementation supplies only a blank policy field and a checkout guard, not
the answers. The policy shown before checkout is version-checked and copied onto
the order; subsequent edits do not rewrite that order. Historical orders without
recorded terms remain blank and are identified as such. Refund-state mapping is
not a refund-issuance feature. The user's instruction to leave checkout closed
continues to apply even after a future policy text is recorded.

## Follow-through that depends on those decisions

- Current orders purchase **one posting per order**. Featured/Urgent are configurable
  plan flags. A reusable bundle/credit balance and redemption ledger are not
  implemented. If bundle credits are retained for launch, specify quantity,
  eligibility, expiry, and refund/redemption rules, then implement and test that
  flow under the existing monetization work. A bundle is not just a renamed plan.
- A publish-only verification rule needs a distinct stage setting: the current
  boolean controls both checkout and publication. Do not disable it and describe
  the result as publish-only verification.
- Approved refund terms must be published in the terms/payment flow before sales.
  The Midtrans adapter reconciles externally reported refunds, including treating
  a partial refund as refunded and stopping application intake. It does not issue
  a refund or determine commercial eligibility. Confirm that behavior if selecting
  the gateway; implement any required alternative before activation.
- The current image adapter permits Instagram, Facebook, LinkedIn, X (`twitter`),
  Threads, Bluesky, Pinterest, Telegram, and Discord. Actual connected accounts
  must verify successfully. TikTok is an intended target but is not implemented:
  its provider supports photos/video and requires distinct preview, consent,
  and creator-privacy handling. Do not enable it by merely editing the allowlist.

## Access and ownership needed

| Service | Exact input or action needed | Current evidence |
| --- | --- | --- |
| GitHub Actions | The account billing owner resolves failed payments or the approved spending limit, then CI is rerun | [Run 40634422065](https://github.com/ditrois/lokerbali/actions/runs/40634422065) failed before any steps started; annotation says recent account payments failed or the spending limit needs increasing |
| Railway | Connect the Railway integration or supply an authorized deployment credential through the secret store; identify project and staging/production environment and the intended PostgreSQL/web/worker services | Railway plugin discovery reports `installed: false`; no Railway credential/target variables are configured here |
| Domain/DNS | Identify the domain/DNS owner and provide access for the approved hostname and Resend verification records | No approved domain or DNS access recorded in #4 |
| PostgreSQL | Bind the real `DATABASE_URL` in the target services; identify the backup owner and production restore-drill target | Only disposable local databases were verified; no production connection is configured |
| Resend | Set `RESEND_API_KEY` and a verified `EMAIL_FROM`; identify the sender domain and test/admin mailboxes | Neither variable is configured in this workspace |
| Cloudinary | Set the intended account's `CLOUDINARY_URL`; authorize public images, authenticated private uploads/downloads, and cleanup testing | No Cloudinary credential is configured here |
| Zernio | Set `ZERNIO_API_KEY`, connect the selected official accounts with posting permissions, and configure the signed webhook | No Zernio credential or approved connected account is configured here |
| Midtrans, if selected | Set sandbox `MIDTRANS_SERVER_KEY`, keep `MIDTRANS_PRODUCTION=false`, and identify the merchant/test payment route | Optional for manual MVP; no gateway credential is configured here |

Configure credential values in the authorized service/environment secret store,
not this worksheet or chat. `AUTH_SECRET`, `CRON_SECRET`, and
`ZERNIO_WEBHOOK_SECRET` can be generated during authorized setup; they are not
business decisions. Web and worker must use the same application/encryption
secret. See the [runbook](production-runbook.md) for rotation and setup details.

The managed environment reports no configured secrets/outbound identities, and a
presence-only check found none of the production provider/target variables above.
This does not establish whether the organization already owns those accounts.

## Next steps

1. Return the package/policy choices above and the target project/domain/admin
   identities. Gateway adoption may be deferred; decide whether bundle credits
   are included so remaining engineering is explicit.
2. Have the relevant owners restore Actions capacity and connect the required
   project/provider access. No billing or security settings were changed here.
3. Apply approved product terms/configuration and any selected bundle or
   verification-stage follow-through; rerun CI. Deploy only within the authorized
   target and scope, then run the runbook's designated acceptance, DNS/SSL,
   production restore, and alert checks before enabling checkout.

Local verification already passed 101 tests, the production build, seven
Lighthouse route budgets, the dependency audit, non-root Docker/worker/image
smoke checks, and an isolated backup/restore. Those checks remain distinct from
live provider and production acceptance; this inspection made no deployment.
