# Unit Economics (`UNIT_ECONOMICS.md`)

## What a Converted Customer Is Worth to Meterline
Meterline generates revenue in two ways: reselling **committed-use LLM capacity** at a 20% discount off provider list prices (earning an ~18% blended wholesale spread via volume commitments) and taking a **routing gateway platform fee / share of savings** on routed workloads.

Assume a target Seed–Series B customer arrives via TokenAudit spending **$8,000/month** today and saves ~55% self-serve + Meterline committed capacity, settling at **$3,600/month** in ongoing API volume routed through Meterline (conservative baseline; larger accounts spend $15k–$40k/mo):
- **Average Monthly Revenue per Account (ARPA):** **$650/month** (~18% gross spread on $3,600/mo committed throughput, or $7,800 ACV).
- **Gross Margin (after gateway compute, observability, and support):** **78%**, yielding **$507/month** gross profit (~**$6,084/year**).
- **Expected Retention / Lifetime:** With typical SaaS/infra churn of ~3%/month (33-month average lifetime, conservatively capped at **24 months** for early-stage forecasting):
  - **Customer Lifetime Value (LTV):** `$507 × 24 = $12,168` gross profit per customer (or **$15,600** cumulative revenue).

## Customer Acquisition Cost (CAC) by GTM Channel
Because TokenAudit is a free engineering utility with zero ad spend in Month 1, direct CAC consists of founder/AE sales time plus minimal infra costs (`< $35/mo` for Cloud Run + Firestore + Resend + `$5/day` LLM cap):
1. **Organic Community / `Show HN` / X Share Loop (`/r/:id`):**
   - Infra + creator engineering time amortized over leads: **~$120 CAC** per closed account (mostly 45 minutes of founder/solutions-engineer discovery call time per 3–4 calls).
2. **CSV Audit Outreach & Dev Newsletter Sponsorships (post-validation):**
   - Assuming $1,000/newsletter placement yielding 150 audits, 10 qualified leads, and 2 closed customers: **~$500 CAC**.
3. **Meterline Benchmark Digest (Proprietary Telemetry Channel):**
   - Content/data-prep cost (~$1,500/quarter) driving ~10 closed deals/quarter: **~$150 CAC**.
- **Blended Target CAC:** **~$250–$450** (LTV:CAC ratio **> 25:1**, payback period **< 1 month**).

## Required Conversion Funnel for Profitability
Even if Meterline later adds paid developer distribution at **$1,500 CAC** (for an 8:1 LTV:CAC), let's model the funnel from report to revenue:
- **1,000 completed audits** -> **15% email capture rate** = **150 saved leads**
- Suppose **35% of saved leads** (`~52 teams`) fall in the `>$1,000/mo` savings tier and see the prominent Meterline call offer.
- **25% book a call** = **13 discovery calls**
- **25% close into committed capacity / gateway pilot** = **3.25 paying customers**
- **Revenue yield per 1,000 audits:** `3.25 × $7,800 ACV = $25,350 ARR` (~`3.25 × $12,168 = $39,546` lifetime gross profit).
- **Break-even constraint:** As long as cost per 1,000 audits stays below ~$39k (actual infra cost for 1,000 audits is **< $5**, even with AI intake enabled), the funnel is profitable from customer #1.

## Path to $1M ARR in 18 Months
To generate **$1,000,000 incremental ARR** within 18 months solely from TokenAudit:
- At **$7,800 ACV** (`$650/mo` gross margin revenue) -> requires **128 net new paying customers** (~7 new customers/month). Or if mid-market accounts averaging **$1,500/mo** ARPA (`$18,000 ACV`) make up 40% of closes, blended ACV rises to **~$11,880**, requiring **84 customers** (~5/month).
- Working backward at **0.325% audit-to-customer conversion** (`15% email × 35% high-savings × 25% call × 25% close`):
  - `84 customers / 0.00325 ≈ 25,850` completed audits over 18 months (**~1,440 audits/month**).
- What must be true:
  1. The `/r/:id` OG share loop generates a **>= 1.25x referral multiplier** in developer Slacks/PR reviews.
  2. Average ACV stays **>= $10k/yr** by prioritizing `>$1,000/mo` savings leads rather than sub-$50 hobbyist accounts.
  3. Meterline's routing gateway delivers the promised savings in a <1-hour drop-in OpenAI-compatible swap so call-to-close exceeds 25%.
