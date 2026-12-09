# Source publication safeguards

Internal planning and operational issues are private at
https://github.com/ditrois/lokerbali-issues. The original issues were transferred
natively, not recreated. Their old URLs redirect for authorized viewers.

Do not publish credentials, customer/applicant data, production database copies,
or personal attachments in code, public PRs, CI logs or artifacts. Example
environment variables are not production configuration. Code and PRs can be
public after publication review; internal issues remain in the private tracker.

PR CI uses standard GitHub-hosted Ubuntu, pinned actions, read-only permissions
and non-persisted checkout credentials. It retains application checks,
full dependency auditing and all seven Lighthouse pages with unchanged
budgets. Never weaken checks or grant public PRs private-runner access.

The December 2026 preparation upgrades LHCI to 0.16.1 and scopes its
chrome-launcher dependency to 1.2.3 to remove the obsolete rimraf/glob chain.
Node 24 compatibility is verified against LHCI's actual Launcher API before
each browser audit, followed by all seven pages. Never suppress advisories or
apply incompatible blanket overrides to pass CI.
No production deployment, credentials or infrastructure are changed here.
