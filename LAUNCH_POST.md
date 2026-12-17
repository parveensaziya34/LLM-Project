# Launch Post (`LAUNCH_POST.md`) — Bonus Deliverable

## X / Twitter Launch Thread

**1/** Most teams pick one frontier LLM at launch and never revisit it. Every support chat, ticket tag, and nightly summary hits the same expensive model—no caching, no batching, no routing.

Today we're launching **TokenAudit by Meterline**, a free calculator that shows what your LLM bill *should* cost in 30 seconds (no login required).

**2/** Why existing LLM calculators feel broken:
- They force you to guess exact input/output token averages
- They multiply caching + batching + downgrade percentages independently (double-counting savings)
- They recommend tiny 3B models for multi-step coding agents where quality silently collapses

**3/** How TokenAudit works:
1. Describe your workload in plain English (or drop in an OpenAI / Anthropic usage CSV).
2. Review every inferred field before any math runs.
3. Our deterministic engine checks 19 models across 6 providers (`OpenAI`, `Anthropic`, `Google Gemini`, `Mistral`, `DeepSeek`, `Together/Llama`) in strict non-overlapping order:
   `Model Downgrade -> Prompt Caching (90% hit, real min thresholds) -> Batch Pricing -> Hybrid Routing -> Meterline 20%`.

**4/** No inflated savings.
If your stack is already lean (`<$50/mo` recoverable), TokenAudit tells you honestly and offers price-drop alerts instead of a sales pitch.
If you're leaving `$1,000+/mo` on the table, you get a clean PII-free shareable report URL (`/r/:id`) with an instant PNG summary card for your CTO or finance review.

**5/** Try it free (zero signup):
-> https://ais-pre-jlpjkbgmwb7yiyj4vrbvbt-233818607553.asia-southeast1.run.app

Built for founders and eng leads who'd rather ship product than maintain spreadsheet rate cards. Feedback welcome!
