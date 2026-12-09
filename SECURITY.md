# Source publication safeguards

Internal planning and operational issues are private at
https://github.com/ditrois/lokerbali-issues. The original issues were transferred
natively, not recreated. Their old URLs redirect for authorized viewers.

Do not publish credentials, customer/applicant data, production database copies,
or personal attachments in code, public PRs, CI logs or artifacts. Example
environment variables are not production configuration. The source repository
must remain private until publication review is complete.

PR CI uses standard GitHub-hosted Ubuntu, pinned actions, read-only permissions
and non-persisted checkout credentials. It retains application checks,
production-dependency auditing and all seven Lighthouse pages with unchanged
budgets. Never weaken checks or grant public PRs private-runner access.

As of the December 2026 preparation, the production dependency audit passes;
development tooling still has outstanding advisories. Do not describe this as a
clean full dependency audit or merge solely to work around private CI billing.
No production deployment, credentials or infrastructure are changed here.
