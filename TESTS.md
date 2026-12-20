# Automated Test Suite (`TESTS.md`)

TokenAudit runs **19 automated unit tests** using **Vitest** across four test suites (`7` cost-engine & CSV parser tests + `6` intake validation, abuse protection, OG PNG rendering, and embed script tests + `3` price-change alert & Markdown export tests + `3` extended CSV parser edge-case tests).

## How to Run
```bash
npm test
```
To run type-checking, Firestore rules security linting, tests, and production build together (same sequence as `.github/workflows/ci.yml`):
```bash
npm run lint && npm test && npx eslint firestore.rules && npm run build
```

---

## Test Inventory (19 Automated Tests)

### 1. `tests/costEngine.test.ts` (7 Tests)
Covers provider catalog coverage, deterministic pricing math, strict non-double-counting across levers, task-tier safety guards, and CSV usage import.

| # | Describe Block | Test Case | What It Covers & Verifies |
| --- | --- | --- | --- |
| 1 | `Model catalog coverage` | `covers at least 6 providers each with flagship, mid, and smallest models` | Verifies `PROVIDERS` has `>= 6` providers and each provider has at least one `flagship`, `mid`, and `smallest` model in `MODEL_CATALOG`. |
| 2 | `Deterministic cost engine & non-double-counting` | `maintains strict additive lever identity across downgrade, cache, batch, and routing` | **Non-double-counting proof:** runs a mixed chat workload (`40k` req/mo, 60% prefix, 20% batch) and asserts `currentMonthlyCost - (downgradeSavings + cachingSavings + batchSavings + routingSavings) === afterRoutingCost` (within `$0.05` rounding), plus `afterMeterlineCost === 0.8 * afterRoutingCost` and `3` ranked top options. |
| 3 | `Deterministic cost engine & non-double-counting` | `respects provider minimum cache prefix thresholds` | Sends a short `400`-token prompt with `50%` prefix (`200` tokens < OpenAI `1,024` token minimum) and proves `cachingSavings === 0` with an explicit threshold explanation note. |
| 4 | `Deterministic cost engine & non-double-counting` | `never recommends ineligible 3B edge models for code_generation or agentic tasks` | Audits an Anthropic Opus coding workload with `cheapest_that_works` quality and ensures `Ministral 3B` and `Llama 3.2 3B Turbo` (marked `ineligible` for code) are never recommended. |
| 5 | `Deterministic cost engine & non-double-counting` | `honestly detects an already-efficient workload under $50/mo savings` | Audits a lean `Llama 3.2 3B Turbo` classification stack and asserts `tierStatus === 'already_efficient'` and `monthlySavingsWithMeterline < 50`. |
| 6 | `Deterministic cost engine & non-double-counting` | `flags high_savings when monthly recoverable spend exceeds $1,000/mo` | Audits a heavy `200k/mo` Opus classification workload and asserts `tierStatus === 'high_savings'` with savings `>= $1,000/mo`. |
| 7 | `Deterministic CSV usage parser` | `parses OpenAI usage CSV exports into workload lines` | Parses a 2-day OpenAI usage CSV export, validates model mapping (`openai-gpt-4o`), token averages (`1,500` in / `300` out), and 30-day monthly scaling (`30,000` req/mo). |

### 2. `tests/intakeAndRateLimit.test.ts` (6 Tests)
Covers server-side LLM structured output validation, abuse protection limits, dynamic Open Graph card rendering, and embeddable blog widget script generation.

| # | Describe Block | Test Case | What It Covers & Verifies |
| --- | --- | --- | --- |
| 8 | `Intake schema validator` | `validates and clamps AI-parsed workload lines safely` | **LLM output validation:** validates structured JSON lines from the LLM parser, resolves canonical `provider` from `modelId`, and clamps out-of-range percentages (`cachedPrefixPct: 140 -> 100`, `batchEligiblePct: -5 -> 0`). |
| 9 | `Intake schema validator` | `rejects empty or non-array payloads` | **LLM output validation:** asserts `validateParsedWorkloadLines([])` and `validateParsedWorkloadLines(null)` throw validation errors so invalid AI payloads trigger safe manual fallback. |
| 10 | `Abuse protection: rate limiter and $5/day LLM spend cap` | `enforces sliding window limits per IP` | Verifies `SlidingWindowRateLimiter` allows requests up to the IP threshold, blocks subsequent requests with `retryAfterSeconds > 0`, and isolates limits per IP address. |
| 11 | `Abuse protection: rate limiter and $5/day LLM spend cap` | `blocks calls once the $5/day spend cap is reached` | Verifies `DailySpendCapTracker` tracks cumulative spend and hard-blocks further LLM calls once the configured daily USD budget ceiling is exceeded. |
| 12 | `Dynamic OG PNG renderer` | `renders a valid PNG buffer for default and report cards` | Executes `renderOgPng(null)` via `@resvg/resvg-js` and asserts a valid PNG magic header (`89504e47`) and non-trivial image byte size (`> 5,000` bytes). |
| 13 | `Embeddable blogger widget script` | `generates a valid iframe loader scoped to the normalized app origin` | Verifies `buildEmbedScript()` normalizes the host origin and emits a responsive iframe loader supporting `postMessage` auto-resizing (`tokenaudit:resize`). |

### 3. `tests/priceAlerts.test.ts` (3 Tests)
Covers deterministic price-change alert re-auditing and Markdown export generation for Slack/PR engineering reviews.

| # | Describe Block | Test Case | What It Covers & Verifies |
| --- | --- | --- | --- |
| 14 | `Price-change alert diff engine` | `suppresses alerts when rates and model recommendations are unchanged` | Re-runs a saved report against the unchanged catalog and asserts `shouldNotify === false`, `monthlySavingsDelta === 0`, and zero changed lines. |
| 15 | `Price-change alert diff engine` | `triggers an alert when monthly savings shift above threshold or recommendation changes` | Simulates a `$40/mo` price drop plus model switch and verifies `shouldNotify === true`, exact annual delta (`$480`), and `modelChanged === true`. |
| 16 | `Price-change alert diff engine` | `formats an audit report as valid Markdown and escapes pipe characters in workload names` | Verifies `formatReportAsMarkdown()` outputs a complete PR-ready table, escapes `|` characters safely, includes the public share URL, and prints non-overlapping lever totals. |

### 4. `tests/csvParser.test.ts` (3 Tests)
Covers Anthropic cache columns, model-mapping regressions, comma-formatted numeric cells, and malformed CSV errors.

| # | Describe Block | Test Case | What It Covers & Verifies |
| --- | --- | --- | --- |
| 17 | `Extended CSV parser edge cases` | `parses Anthropic CSV exports including cache_read and cache_creation tokens` | Sums `uncached_input_tokens`, `cache_creation_input_tokens`, and `cache_read_input_tokens` and derives the exact 70% cached prefix share. |
| 18 | `Extended CSV parser edge cases` | `maps gpt-4o-mini to mid-tier instead of legacy GPT-4o and strips commas from numbers` | Regression test ensuring `gpt-4o-mini` maps to `openai-gpt-5-mini` instead of legacy `gpt-4o` while handling quoted comma-formatted counts. |
| 19 | `Extended CSV parser edge cases` | `rejects header-only or malformed CSV files cleanly` | Verifies descriptive errors are thrown when rows or required columns are missing. |
