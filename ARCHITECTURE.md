# TokenAudit Architecture & Engineering Trade-Offs

## 1. Product & Stack Justification
- **Frontend**: **React 19 + TypeScript + Vite + Tailwind CSS v4**. Chosen over Next.js or heavier frameworks for zero-latency client-side cost recalculation, instant form responsiveness without server round-trips on slider/input edits, and a tiny JS bundle that sustains high Lighthouse mobile performance.
- **Backend**: **Express (`server.ts`)** integrated with Vite middlewares in development and serving static built assets + SSR-injected Open Graph tags in production.
- **Persistence**: **Firebase Firestore** with strict split-collection PII isolation:
  - `/reports/{reportId}`: Publicly readable by exact ID (`allow get`), immutable (`allow update, delete: if false`), and **strictly PII-free** (enforced at the Firestore Security Rules layer via `hasOnly(...)`).
  - `/leads/{leadId}`: Write-only (`allow read, update, delete: if false`) with referential integrity (`exists(/databases/.../reports/...)`). Emails, company names, and spend bands are never exposed on public report URLs.

## 1b. System Diagram & Data Flow

```mermaid
flowchart LR
  U[Visitor Browser / React 19 SPA] -->|1. Plain-English text <= 1,500 chars| API[/api/intake/parse - Express/]
  API -->|Rate limit + $5/day cap| GEM[Gemini API - JSON Schema]
  GEM -->|Validated WorkloadLines + inferredFlags| U
  U -->|CSV import / Manual edit| U
  U -->|2. Deterministic audit| ENG[costEngine.ts - 5 sequential levers]
  ENG -->|Instant results| U
  U -->|3. Share / Save report| FS1[(Firestore /reports/id - PII-free)]
  U -->|4. Optional lead capture| FS2[(Firestore /leads/id - Write-only PII)]
  U -->|5. Report link email| MAIL[/api/leads/notify -> Resend API/]
  BOT[X / Slack / HN Crawler] -->|GET /r/reportId| SSR[Express SSR Meta Injector]
  SSR -->|Reads PII-free summary| FS1
  BOT -->|og:image| OG[/api/og/reportId.png - resvg PNG/]
```

**Data Flow (Plain-English Input to Final Report):**
1. Visitor enters a plain-English description (or drops in an OpenAI/Anthropic CSV).
2. `/api/intake/parse` checks per-IP sliding-window limits and the `$5/day` UTC spend ledger, calls Gemini with a strict JSON Schema, validates and clamps returned lines via `intakeValidator.ts`, and marks inferred fields (`avgInputTokens`, `cachedPrefixPct`, etc.) so the user reviews/edits before any math runs. If AI fails, times out, or hits the cap, the UI falls back seamlessly to manual inputs.
3. Clicking **Calculate Savings** runs `runAudit()` deterministically on the client, rendering headline monthly/annual savings, lever waterfall charts, per-line trade-offs, and Meterline CTA tiers (`>$1,000/mo` vs `<$50/mo`).
4. Sharing or saving creates an immutable PII-free document in `/reports/{reportId}`. If the visitor enters their email, `/leads/{leadId}` stores lead metadata privately and `/api/leads/notify` dispatches the report link via Resend.
5. Opening `/r/{reportId}` triggers Express to fetch the sanitized `/reports/{reportId}` document via Firestore REST, inject dynamic OpenGraph/Twitter tags, and render a `1200x630` PNG card via `@resvg/resvg-js`.

## 2. Deterministic Cost Engine & Lever Ordering
To prevent double-counting savings across interacting pricing levers, `src/shared/costEngine.ts` applies levers sequentially in strict order:
1. **Baseline Current Spend**: Computes current monthly USD spend at published input/output list rates.
2. **Model Downgrade**: Filters `MODEL_CATALOG` to models meeting the line's `taskType` quality floor (`must_stay_frontier` -> Frontier; `good_enough` -> Frontier/Balanced; `cheapest_that_works` -> Frontier/Balanced/Economy) and context window. Evaluates each candidate's post-caching/post-batch spend to select the cheapest eligible model. All subsequent levers run on the **recommended model**, never the replaced model.
3. **Prompt Caching**: Applied on the recommended model only if `cachedInputPricePer1M !== null` and the repeated prefix meets `minCacheTokens`. Uses a conservative **90% cache hit efficiency** to reflect periodic cache write/TTL overhead.
4. **Batch Pricing**: Applied on the `batchEligiblePct` share of **uncached input tokens and output tokens only** — never stacked on already-cached prefix tokens.
5. **Hybrid Complexity Routing**: Applied only to real-time (`1 - batchEligiblePct`) traffic when `qualityRequirement !== 'cheapest_that_works'`. Uses explicit, task-dependent easy-request fractions (15%–40%) routed to a task-eligible smaller model.
6. **Meterline Committed Capacity**: Applies a flat **20% discount** on top of remaining optimized list spend, clearly separated from self-serve savings.

## 3. Abuse Protection & $5/Day LLM Cost Safety Cap
1. **Per-IP Rate Limiting**:
   - `/api/intake/parse`: Sliding-window limiter of **10 requests / 15 minutes** and **30 requests / day** per client IP (`x-forwarded-for` / `req.ip`).
   - `/api/leads`: **8 submissions / hour** per client IP to prevent email-bombing via Resend.
2. **Input Length Caps**: Plain-English description is strictly capped at **1,500 characters** on both client and server; structured outputs are capped at 8 workload lines.
3. **Hard $5.00/Day LLM Spend Cap**:
   - Server maintains a UTC daily ledger tracking cumulative estimated token cost (billed conservatively at upper-bound Gemini Flash/Hydrogen rates + fixed $0.002 safety margin per call) plus a hard request ceiling (`2,500` requests/day max).
   - Once the $5.00/day ceiling is reached (or when `GEMINI_API_KEY` is unavailable), `/api/intake/parse` returns HTTP `429` (`DAILY_CAP_REACHED`) with a clear explanation, and the frontend smoothly guides the user to the manual workload editor and CSV importer so the core calculator never goes down.

## 4. Dynamic Open Graph & Shareable URLs
- Express intercepts `GET /r/:reportId`, fetches the sanitized public report from Firestore via the Firestore REST API (zero PII stored on `/reports`), and injects dynamic `<title>`, `<meta property="og:title">`, `<meta property="og:description">`, and `<meta property="og:image" content="/api/og/:reportId.png">` tags before serving `index.html`.
- `GET /api/og/:reportId.png` renders a custom 1200x630 PNG social card using `@resvg/resvg-js` displaying exact annual savings, current vs. optimized monthly spend, and Meterline branding.

## 5. Transactional Email Delivery
- `POST /api/leads/notify` validates the payload, checks rate limits, and sends a crisp report link email via **Resend** (`https://api.resend.com/emails`) whenever `RESEND_API_KEY` is configured in server environment secrets. When `RESEND_API_KEY` is omitted (e.g., local preview), it returns `{ emailStatus: 'not_configured_in_preview' }` cleanly without failing lead persistence in Firestore.

## 6. Scaling to 10,000 Reports a Day
1. **Distributed Rate Limiting & Spend Ledger**: Today's `SlidingWindowRateLimiter` and `DailySpendCapTracker` live in process memory (`src/server/rateLimiter.ts`), which resets on restarts and does not coordinate across horizontal replicas. At 10k reports/day, move both into **Redis / Upstash** atomic counters (`INCR` + `EXPIRE`) so multi-instance deployments share exact per-IP and daily LLM spend state.
2. **Pre-Rendered & Edge-Cached OG Images**: Rendering `@resvg/resvg-js` PNGs on every crawler hit wastes CPU during Hacker News or X spikes. Cache `/api/og/:reportId.png` in **Cloudflare R2 / GCS behind a CDN** with `Cache-Control: public, max-age=31536000, immutable` since reports are write-once.
3. **LLM Intake Caching & Quota Tiering**: Hash normalized plain-English prompts (after trimming whitespace) in Redis for 24h to serve repeat demo inputs at `$0` LLM cost, and raise or dynamically budget-split the `$5/day` cap behind Turnstile bot verification for bursty launch days.
4. **Async Email & Webhook Queue**: Offload Resend email sends and Meterline CRM Slack/HubSpot webhooks onto a lightweight queue (**Cloud Tasks / BullMQ**) with retries so third-party email latency never slows `/api/leads/notify`.
