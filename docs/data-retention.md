# Data retention and privacy operations

The public policy pages are `/privasi`, `/ketentuan`, and `/hak-data`. Dates and policy versions must be updated when material behavior changes.

## Consent record

An internal application must store: policy version, purpose, timestamp, job/company recipient, and the minimum identity needed to prove who consented. Marketing consent is separate and optional. Never log application content, passwords, OTPs, access tokens, or payment evidence.

## Export or deletion request

1. Create a tracked privacy request.
2. Verify the requester using their existing account channel; never request a password or OTP.
3. Inventory account, employer, application, payment, consent, and audit references.
4. Export readable data when requested.
5. Delete or anonymize eligible data; document any narrow legal/security hold.
6. Write an audit event containing identifiers and outcome, not copied personal content.
7. Notify the requester of completion.

## Retention worker contract

`runRetentionJob` computes cutoffs from the canonical rules, applies delete/anonymize actions through a repository adapter, and writes one audit event per item. Adapters must make `apply` idempotent. The production adapter and scheduled endpoint belong with the database/cron implementation issues (#5 and #18).
