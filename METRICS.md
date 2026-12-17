# Product Metrics (`METRICS.md`)

## North Star Metric
**Qualified High-Savings Reports Generated per Week (`savings >= $1,000/mo`)**

Why this over Daily Active Users (DAU): TokenAudit is a periodic financial diagnostic tool, not a daily habit product. A healthy founder runs an audit once per quarter or after an API bill spike, shares the link in Slack with their CTO, and moves on. Optimizing for DAU would encourage noisy gimmicks, whereas **Qualified High-Savings Reports** directly measures whether the right ICP teams (teams actually burning $1k+/mo in avoidable spend) are reaching an actionable "aha!" moment that fuels Meterline's sales pipeline.

## 3 Input Metrics That Drive the North Star
1. **Intake-to-Audit Completion Rate (`%` of visitors who edit/parse/upload a custom workload and click Calculate):** Measures friction in the hardest step—translating messy real-world traffic into structured token counts via Plain-English AI intake or CSV import.
2. **Share & Email-Save Rate (`%` of completed audits creating a `/r/:id` link or submitting an email):** Tracks whether users trust the deterministic math enough to send the breakdown to a co-founder, finance lead, or engineering channel.
3. **High-Savings Call Booking Rate (`%` of `>= $1,000/mo` reports that book a Meterline conversation):** Validates whether Meterline's 20% committed-capacity + routing value proposition resonates once self-serve savings are exposed.

## What We Would Instrument First
Before adding complex attribution, instrument four lightweight, privacy-safe funnel events (no prompt text logged):
1. `intake_submitted` (`method: 'ai' | 'csv' | 'manual'`, `line_count`)
2. `audit_calculated` (`total_current_monthly_usd`, `total_savings_monthly_usd`, `tier_status: 'high_savings' | 'standard' | 'already_efficient'`)
3. `report_shared` (`report_id`, `channel: 'copy_link' | 'x_share'`)
4. `lead_captured` (`tier_status`, `spend_band`, `email_sent_status`)

## What Number Would Make Us Change Direction
- **Trigger to pivot positioning/intake:** If **Intake-to-Audit Completion drops below 12%** despite steady traffic, users are bouncing on token estimation—meaning we should make CSV/billing-PDF upload the primary hero input and simplify manual sliders.
- **Trigger to pivot Meterline offer:** If **>= 20% of audits hit `$1,000+/mo` savings** and save their email, yet **Call Booking Rate stays below 5%** across 100+ qualified leads, teams believe self-serve model swaps are enough and don't see why they need Meterline's gateway—requiring us to reposition around guaranteed latency SLAs, zero-downtime fallback, and automatic model routing rather than raw token discounts.
