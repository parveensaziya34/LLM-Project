# TokenAudit by Meterline

**TokenAudit** is a free, zero-login LLM API cost optimizer built for engineering leads and founders at Seed–Series B teams whose monthly OpenAI, Anthropic, or Gemini bills are growing faster than product margins. Describe a multi-line AI workload in plain English (or upload a usage CSV) to get an instant, deterministic breakdown across 6 providers, prompt caching, batch pricing, hybrid routing, and Meterline committed capacity—complete with a PII-free shareable report URL and dynamic social preview card.

- **Live Deployed URL:** https://ais-pre-jlpjkbgmwb7yiyj4vrbvbt-233818607553.asia-southeast1.run.app *(replace with your final public deployment URL if re-hosting on Vercel/Render/Fly.io)*
- **Demo Video:** `[Add 2–3 minute walkthrough video URL (Loom / YouTube)]`

---

## Screenshots

| Workload Intake & Hero | Results & Lever Waterfall | Shared Report & OG Card |
| --- | --- | --- |
| `![Workload Intake](./docs/screenshots/01-intake.png)` | `![Results Breakdown](./docs/screenshots/02-results.png)` | `![Shared Report](./docs/screenshots/03-share-card.png)` |

*(Add 3+ PNG screenshots under `docs/screenshots/` before final submission.)*

---

## Quick Start

### 1. Prerequisites
- Node.js `>= 20` (CI runs Node 22)
- A Gemini API key (`GEMINI_API_KEY`) for plain-English intake (the calculator works 100% deterministically in manual/CSV mode even without an API key)
- Optional: a Resend API key (`RESEND_API_KEY`) for transactional report emails

### 2. Install & Run Locally
```bash
npm install
cp .env.example .env
# Add GEMINI_API_KEY (and optional RESEND_API_KEY / RESEND_FROM_EMAIL) to .env
npm run dev
```
The server runs on `http://localhost:3000`, mounting Vite middleware alongside Express API routes (`/api/intake/parse`, `/api/leads/notify`, `/api/og/:reportId.png`, and SSR `/r/:reportId`).

### 3. Verify & Test
```bash
npm run lint    # TypeScript type-checking (tsc --noEmit)
npm test        # Vitest unit tests (12 tests)
npm run build   # Vite client bundle + esbuild server bundle -> dist/ & server.js
```

### 4. Deploy
```bash
npm run build
npm start       # Runs NODE_ENV=production node server.js on port 3000
```
Deployable as a single Node.js service on **Cloud Run, Render, Fly.io, or Railway** (configure the environment variables below in your host's secret manager).

### Environment Variables
| Variable | Required | Purpose |
| --- | --- | --- |
| `GEMINI_API_KEY` | Optional (needed for AI intake) | Server-side Gemini API key for plain-English workload parsing |
| `APP_URL` | Recommended in prod | Canonical origin for share links and OpenGraph `og:url` / `og:image` tags |
| `RESEND_API_KEY` | Optional | Enables transactional report links via Resend on lead capture |
| `RESEND_FROM_EMAIL` | Optional | Verified sender address (defaults to `TokenAudit by Meterline <reports@meterline.dev>`) |

---

## Decisions (5 Key Trade-Offs)

1. **Deterministic Cost Engine + Single Constrained LLM Call (vs. End-to-End LLM Recommendations)**
   - *Trade-off:* Using an LLM for math or model selection risks hallucinated token prices, double-counted caching/batch savings, and unpredictable output. We isolate Gemini strictly to plain-English extraction (`/api/intake/parse`) with JSON Schema validation and user review *before* calculation, while all pricing and ranking run in pure TypeScript (`src/shared/costEngine.ts`).

2. **Split Firestore Collections (`/reports` vs `/leads`) Instead of One Report Document**
   - *Trade-off:* Storing email and company name on the same document as cost metrics risks leaking PII on `/r/:reportId`. Splitting into `/reports/{reportId}` (strictly PII-free via `firestore.rules` `hasOnly(...)`) and write-only `/leads/{leadId}` guarantees zero PII ever reaches public links or OG image endpoints.

3. **Express + Vite SPA (vs. Next.js Full-Stack)**
   - *Trade-off:* Next.js gives built-in SSR routes, but adds framework overhead and slower slider interactions. A single Express `server.ts` serving a React 19 Vite SPA keeps every slider/input recalculation instant in the browser while still providing server-side OG meta injection for `/r/:reportId` and `@resvg/resvg-js` PNG rendering for `/api/og/:id.png`.

4. **Strict Sequential Lever Ordering (Downgrade → Cache → Batch → Routing → Meterline)**
   - *Trade-off:* Multiplying independent lever percentages would overstate savings (e.g., claiming caching savings on a model you just replaced, or stacking batch discounts on cached tokens). Sequential evaluation ensures `downgrade + cache + batch + routing === totalSelfServeSavings` down to the cent, preserving trust with technical buyers.

5. **Conservative 90% Cache Hit Efficiency & Hard $5/Day LLM Spend Cap**
   - *Trade-off:* Assuming 100% cache hits looks flashier in a demo, but real workloads miss caches on TTL expiry and cold starts—so we model 90% efficiency and enforce provider minimum prefix thresholds (`512–2,048` tokens). Similarly, capping `/api/intake/parse` at `$5/day`, `1,500` chars, and per-IP sliding windows protects API keys against bot abuse while gracefully falling back to manual/CSV entry.
