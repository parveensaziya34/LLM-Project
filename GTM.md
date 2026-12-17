# Go-To-Market Plan (`GTM.md`)

## Exact Target User
Our primary buyer is the **VP of Engineering, Head of AI, or Technical Co-Founder** at a **Seed-to-Series B B2B SaaS or AI-native workflow company** (10–80 employees) spending **$3,000–$30,000/month** on OpenAI, Anthropic, or Google Gemini APIs. They have already shipped AI features into production—usually a customer-facing copilot plus background classification, extraction, or summarisation pipelines—and now have a lean platform team of 1–3 engineers juggling feature velocity alongside infrastructure reliability.

## The Trigger Moment
They look for TokenAudit immediately after one of three events:
1. Their monthly Anthropic or OpenAI invoice crosses **$5k–$10k/month** and jumps 40%+ after a product launch or customer onboarding wave.
2. A CFO, finance lead, or Seed/Series A board deck asks why gross margins dropped from 78% to 62% due to COGS LLM spend.
3. An engineering manager sees developers hardcoding flagship models (`GPT-4o`, `Claude Opus`, `GPT-5`) for nightly ticket tagging or JSON extraction.

Typical queries they search or ask peers: *"why is our OpenAI bill so high"*, *"LLM API cost calculator"*, *"GPT-4o vs mini cost comparison"*, *"prompt caching savings calculator"*, or *"how to cut Anthropic spend without hurting quality"*.

## Where They Spend Time Online
- **Newsletters & Aggregators:** Hacker News (`Show HN`), *TLDR AI*, *Latent Space*, *Ben's Bites*, and *Pragmatic Engineer* discussions.
- **Communities & Discords:** Latent Space Discord, MLOps Community Slack, LangChain / LlamaIndex Discords,YC Bookface / Indie Hackers SaaS founder groups, and FinOps Foundation AI channels.
- **X (Twitter) Lists & Creators:** Engineering/AI infra practitioners sharing real latency and unit-cost teardowns (Simon Willison, Hamel Husain, swyx, Jason Liu).

## First 100 Users in 30 Days ($0 Paid Budget)
1. **Days 1–7 (`Show HN` + Product Hunt Ship Launch):** Publish TokenAudit alongside a transparent breakdown post (*"We audited 5 common SaaS AI workloads across 19 models—here's where teams burn 60% of their LLM bill"*). Include preloaded one-click templates and CSV upload so visitors get value in 15 seconds.
2. **Days 8–18 (Public Tear-Downs & Community Replies):** Run 10–15 realistic benchmark workloads (support bots, RAG docs, code review, nightly tagging) and share the clean `/r/:id` link previews inside MLOps Slack, Latent Space Discord, and X replies whenever founders complain about API invoices.
3. **Days 19–30 (CSV Audit Challenge for Seed Founders):** Partner with 3 dev-tool newsletters or micro-podcasts to offer a free 5-minute async bill audit—founders export their OpenAI/Anthropic CSV, drop it into TokenAudit, and share their before/after card on X.

## Meterline's Unfair Distribution Channel
Only Meterline operates a **committed-use gateway across multiple providers**. By publishing a quarterly **"State of LLM Overprovisioning"** benchmark derived from anonymized, aggregated gateway traffic (showing what share of classification vs. coding calls actually require frontier models), Meterline turns real production telemetry into recurring PR, backlinks, and direct traffic into TokenAudit—where prospects immediately simulate how Meterline's routing plus 20% committed discount applies to their own stack.

## What Good Week-1 Numbers Look Like
- **Unique visitors:** 1,200–1,800 (from `Show HN` / X)
- **Completed audits (non-default edits or CSV/AI intake):** >= 300 (20%+ visitor-to-audit completion)
- **Public reports generated (`/r/:id`):** >= 75 (25% share/save rate)
- **Qualified leads (> $1,000/mo savings) with email:** 12–18 companies
- **Discovery calls booked with Meterline:** 4–6 qualified teams
