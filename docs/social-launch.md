# Official social account launch

Updated 28 October 2026 (WITA). The user has **no official social accounts yet**
and intends to use Instagram, TikTok, X/Twitter, Threads, and potentially other
platforms. These are intended targets, not connected accounts or available
distribution. Further platforms remain unspecified.

Standard remains approved at **Rp100,000 for 30 days**, with a website listing
and verified official social distribution, without Featured/Urgent placement.
The plan stays inactive and checkout stays closed while refund terms are pending.
No channel has been created, connected, verified, or enabled by this work.

## Intended channels and current readiness

| Intended platform | Current application support | Setup or implementation still needed |
| --- | --- | --- |
| Instagram | Image-post adapter exists; no live verification | Create an official Business or Creator account and authorize posting through Zernio. Its default Instagram Login does not require a Facebook Page; the Facebook Login route does |
| Threads | Image-post adapter exists; no live verification | Create/enable the official Threads profile and complete its Zernio connection. Zernio's guide describes an Instagram professional account with Threads enabled |
| X / Twitter | Image-post adapter exists; no live verification | Create the official account, then authorize Zernio. X API usage has pass-through charges and Zernio requires a card on file for connection; account creation does not establish a free automated-posting route |
| TikTok | **Not enabled or implemented in the current adapter** | Create the official account; implement and test TikTok-specific media, creator privacy, preview and express-consent handling before enabling it |

Sources checked against current Zernio platform documentation:
[Instagram](https://docs.zernio.com/platforms/instagram),
[Threads](https://docs.zernio.com/platforms/threads),
[X](https://docs.zernio.com/platforms/twitter), and
[TikTok](https://docs.zernio.com/platforms/tiktok).
These are provider requirements, not evidence of access to the user's accounts.

TikTok's current documentation supports photo posts/carousels as well as video.
Do not describe TikTok as video-only, or add it to the generic image allowlist
without its required controls. Each post needs the provider's content-preview
confirmation and express consent, plus a privacy value allowed for that creator.
Creator Inbox drafts are awaiting action, not proof of successful publication.
A photo-based implementation is a candidate; its format and request behavior need
provider acceptance before being promised in the paid package.

## TikTok implementation and test gaps

| Area | Work still required before activation |
| --- | --- |
| Creator capabilities | Fetch the real account's creator info and validate its allowed privacy, interaction, commercial-content and posting-capacity values |
| Preview and consent | Provide an operator preview and explicit consent tied to the actual account/content revision; invalidate approval when either changes |
| Request and media | Add TikTok-specific request fields and select/test photo or video handling. The current generic image interface cannot carry those settings |
| Delivery interpretation | Preserve draft metadata. TikTok Inbox upload can return `published` with `isDraft: true` while nothing is public; the generic parser currently drops that metadata |
| Reconciliation | Distinguish drafts, queued/moderated posts and direct publication; accept the eventual URL-resolution event without creating another post |
| Acceptance coverage | Test invalid privacy/missing consent, changed revisions, media rejection, delayed results, drafts, duplicate webhooks and retries; then run an authorized live test on the real account |

See the provider's [TikTok post contract](https://docs.zernio.com/platforms/tiktok/posts)
and [platform fields](https://docs.zernio.com/platforms/tiktok/fields).
The current regression tests verify that both admin activation and generic image
sending reject TikTok before making a provider request. They do not claim TikTok
publishing works. Threads caption handling now respects its 500-character limit
and retains the application link; live account acceptance is still outstanding.

## Account setup sequence

1. Choose a preferred common handle. Availability and ownership are unverified;
   public search alone cannot reserve a username. Keep display name/profile copy
   consistent where possible. The user has been asked for a preferred handle.
2. Complete official account registrations under the user's ownership. Start
   with professional Instagram and its Threads profile, then reserve the chosen
   identity on TikTok and X. Email/phone verification remains with the account
   owner; no passwords or verification codes belong in this document.
3. Use the draft profile copy below and the approved brand assets. Add the
   website link only after the production domain has been selected. Do not
   advertise checkout or paid placement as available while sales are closed.
4. Connect the actual accounts in the intended Zernio team/profile and inspect
   their posting capabilities. Confirm X's operating budget with the billing
   owner before enabling chargeable API use; no billing setup is authorized by
   this document.
5. Finish TikTok-specific implementation. Test a designated sample on each
   intended channel with the owner's authorization, including provider status,
   public URL and retry behavior. Record the verified account IDs in admin only
   after connection; keep failed/unready channels disabled.
6. Confirm the exact account/format coverage included in Standard and establish
   the accounts' real audience. Platform support is not a reach guarantee. Open
   checkout only after the remaining refund and release requirements are met.

## Draft profile copy

- Display name: **LokerBali | Lowongan Bali**.
- Handle: pending the user's preference and actual registration availability.
- Bio: **Segera hadir. Lowongan kerja Bali. Gratis untuk pelamar.**
- Website: pending approved domain; no placeholder link should be published.

This copy prepares the accounts without claiming an existing audience, active
paid service, verified employers, or guaranteed hiring results. It has not been
published. Account creation, OAuth connections, posting tests, and any billing
changes remain outstanding.
