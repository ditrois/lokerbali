# Standard package: approved terms and market research

Reviewed 28 October 2026 (WITA). This supports the existing pricing decision in
[#4](https://github.com/ditrois/lokerbali/issues/4), not a live commercial offer.

## Approved package terms

- Name: **Standard**.
- Price: **Rp100,000 per posting**.
- Listing duration: **30 days**, beginning at actual publication.
- Standard includes one website listing plus distribution to verified official
  social channels, without Featured or Urgent placement.
- Refund policy will be chosen later. **Keep checkout closed.**

The policy field defaults to blank. Both enabling checkout and creating a new
order are blocked while it is blank; the approved price alone does not open sales.
New orders retain the policy version displayed before checkout. The refund-policy
migration closes legacy checkout settings and leaves old order terms unfilled
rather than inventing them.

The user selected these price/duration and inclusion terms on 28 October 2026
(WITA), after reviewing the comparison below. This approval does not activate
sales, choose official channel accounts, or approve a refund policy.

The user has no official social accounts yet. Instagram, TikTok, X/Twitter and
Threads are intended targets, with no accounts connected or verified. TikTok
still needs implementation. See the [social account launch plan](social-launch.md);
these intentions are not evidence that all four distribution routes are available.

The explicit [Standard seed configuration](../prisma/seed.standard.json) prepares
the approved name, price, and duration with `active: false` and no channels. The
default seed does not automatically load it. It inserts missing records only and
does not change existing plans or checkout settings. Description and benefits
must be entered in `/admin/paket` before activation because the seed format only
accepts the basic plan fields. Suggested copy reflecting the approved scope:

- Description: `Satu lowongan tayang selama 30 hari dengan distribusi ke kanal sosial resmi LokerBali yang terverifikasi.`
- Benefit: `Satu lowongan di website selama 30 hari`.
- Benefit: `Distribusi ke kanal sosial resmi yang terverifikasi`.
- Keep Featured and Urgent disabled.

## Published market benchmarks

These are advertised prices on the linked operators' own pages, not negotiated
quotes or proof of their reach, conversion, tax treatment, or service quality.

| Operator / offer | Advertised price | Duration | Included scope and comparison limits |
| --- | --- | --- | --- |
| [Infolokerbali Starter](https://infolokerbali.id/paket-iklan) | Rp35,000 per package | Package card says 30 days on the website | One web post, one Instagram feed post, one Instagram story, tagging, and one Telegram channel post. The general notes also say unlimited display, so the exact retention term needs confirmation |
| [LowonganHotelBali](https://www.lowonganhotelbali.com/rate-card-id/) | Rp100,000 per advertisement | Not specified on the rate card | One website post, one Instagram feed post, one Instagram story; up to three positions and three carousel slides. Default-image preparation adds Rp35,000 if no image is supplied. This is not a per-position quote |
| [HHRMA Bali pay-per-job](https://www.hhrmabali.com/packages/) | Rp200,000 per position | Each job follows its application deadline; no fixed 30-day term shown | Company-linked listing and recruiter dashboard/applicant CV access. The opened page also offers 10 prepaid credits for Rp1,500,000 and 30 for Rp3,000,000, with no unused-credit expiry. Social distribution is not listed as an inclusion on that page |
| [Jobstreet / SEEK Lite](https://id.employer.seek.com/id) | Free Lite ads | Not established by the reviewed landing page | Free entry-level advertising with paid upgrades available. Do not assume the same local social-distribution service |
| [Loker.id Free / Pro](https://www.loker.id/pricing) | Free: five active ads. Pro: displayed Rp49,500/month, **billed annually** | Subscription rather than a single 30-day posting | Pro includes ten active ads and one Spotlight. The monthly equivalent is not the price of one individually purchased month or one job |
| [KitaLulus employer FAQ](https://id.kitalulus.com/faq-employer-kitalulus) | Free job advertising in the reviewed FAQ | According to employer needs, with extension requests described | Website/app exposure. The FAQ also describes social exposure assistance if candidates are not obtained in two days; premium products are separate |

The Infolokerbali page also advertises higher 30-day package cards at Rp70,000,
Rp80,000, and Rp100,000, adding repeat social posts and, at the top tier,
highlighting. These are different deliverables from one initial distribution.

Some source pages and search-index versions differ. In particular, the opened
HHRMA package page above supersedes an older indexed volume-price snippet.
Infolokerbali's advertising-policy page is dated 2022, contains references to
another operator, and conflicts with its package cards on duration. Its package
cards are useful advertised-price evidence; those policies should not be copied
as our contract or refund terms.

No sales team was contacted and no purchase/account creation was performed.
Prices, taxes, eligibility, and availability should be reconfirmed before relying
on a competitor quote in a purchasing decision. Pricing at `lokerbali.id` could
not be verified through its public verification screen and is excluded above.

## Activation still pending

Before paid activation, confirm the included accounts/formats, measure their
audience, check provider and moderation costs per order, and approve the refund
terms. Free national alternatives mean a website listing alone is a weak paid
proposition. No applicant count, reach, or hiring outcome is guaranteed by this
package. The approved price is a business choice, not a finding of profitability
or proven customer willingness to pay.

No live database, provider account, or checkout setting has been changed. The
existing inactive Rp100,000/30-day development fixture remains a separate example;
the matching approved Standard terms derive from the user's explicit decision.
