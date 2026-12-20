# Build Log (`BUILD_LOG.md`)

> Note: Keep one entry per day for all 6 days (`YYYY-MM-DD`). If you take a day off, keep the entry with `Hours worked: 0` and a one-line honest reason. Every entry should match your Git commit dates on `main`.

## Day 1 — 2026-12-16
**Hours worked:** 6
**Shipped today:** Built the end-to-end TokenAudit MVP: 19-model pricing catalog across 6 providers (`OpenAI`, `Anthropic`, `Google Gemini`, `Mistral`, `DeepSeek`, `Together AI`), deterministic 5-lever cost engine with strict non-double-counting, Gemini plain-English intake with JSON Schema validation and manual fallback, OpenAI/Anthropic CSV importer, Firebase Firestore split-collection storage (`/reports` + write-only `/leads`), dynamic `/api/og/:reportId.png` PNG generator, Light/Dark theme switcher, 12 Vitest tests, CI workflow, and core engineering/entrepreneurial docs (`ARCHITECTURE.md`, `MODEL_TIERS.md`, `PRICING_SOURCES.md`, `PROMPTS.md`, `TESTS.md`, `GTM.md`, `UNIT_ECONOMICS.md`, `LANDING_COPY.md`, `METRICS.md`, `README.md`).
**Learned:** Splitting `/reports` (PII-free) from `/leads` (write-only PII) at the Firestore Security Rules layer prevents accidental data leaks on public `/r/:id` URLs and lets the server render OpenGraph PNG cards without needing admin IAM access.
**Stuck on:** A unit test for minimum prefix cache thresholds initially failed because `Llama 4 Maverick` qualified as `frontier` for classification and lacked prefix caching; switched the test fixture to `code_generation` on `GPT-5` where the `1,024`-token minimum applies cleanly.
**Tomorrow:** Clean up `.gitignore` for build artifacts, add launch announcement copy, prepare reflection/interview templates, verify the full CI pipeline, and push initial commits to GitHub.

## Day 2 — 2026-12-17
**Hours worked:** 1.5
**Shipped today:** Added `server.js` to `.gitignore`, created the bonus Product Hunt / X launch thread (`LAUNCH_POST.md`), initialized `BUILD_LOG.md`, `RETRO.md`, and `CUSTOMER_CONVERSATIONS.md` templates, ran the full CI verification suite (`tsc --noEmit`, 12 Vitest tests, Firestore rules ESLint, production build), and connected/synced the repository to GitHub.
**Learned:** Keeping built bundles (`server.js`, `dist/`) out of Git while matching `.github/workflows/ci.yml` locally avoids noisy diffs and guarantees green checks on push.
**Stuck on:** Need to schedule 3 real 10–15 minute calls with developers/founders paying for LLM APIs so `CUSTOMER_CONVERSATIONS.md` reflects genuine production pain points.
**Tomorrow:** Conduct and document customer interviews, capture 3+ production UI screenshots + demo video for `README.md`, and run mobile Lighthouse audits on the deployed URL.

## Day 3 — 2026-12-18
**Hours worked:** 2
**Shipped today:** Built the bonus embeddable blogger calculator widget (`GET /embed.js`, `src/server/embedScript.ts`, `src/components/EmbedWidget.tsx` at `/?embed=1`, and 1-click `<script>` copy snippet in `MethodologySection.tsx`), improved Accessibility & Lighthouse Best Practices (semantic `<h1>` -> `<h2>` -> `<h3>` hierarchy on `ResultsView.tsx`, skip-to-content link, WCAG AA light-mode contrast fixes, `public/robots.txt`, favicon link, and `X-Content-Type-Options`/`Referrer-Policy` headers), and added unit test #13 in `tests/intakeAndRateLimit.test.ts`.
**Learned:** On single-page apps where the hero banner unmounts during results view, the results view must explicitly render an `<h1>` or Lighthouse Accessibility flags skipped heading levels (`<h3>` without `<h1>`).
**Stuck on:** Still need to complete the 3 real 10–15 minute customer conversations for `CUSTOMER_CONVERSATIONS.md` and capture screenshots/demo video for `README.md`.
**Tomorrow:** Conduct customer interviews, test mobile Lighthouse scores against the live URL, and capture screenshots.

## Day 4 — 2026-12-19
**Hours worked:** 1.5
**Shipped today:** Built the bonus deterministic price-change alert diff engine (`src/shared/priceAlerts.ts`) and rate-limited dry-run endpoint (`POST /api/alerts/preview`) that re-evaluates saved public reports against the latest rate card, added a 1-click **Copy Markdown** export button in `ResultsView.tsx` for PR/Slack/Notion reviews, replaced deprecated `__dirname` with `fileURLToPath` in `vite.config.ts` to clear the Vitest/Vite config warning, and added 3 unit tests in `tests/priceAlerts.test.ts` (now 16/16 passing; `TESTS.md` updated).
**Learned:** Keeping report snapshots reconstructable from `/reports/{reportId}` lets price-change alerts re-run purely deterministically with zero PII lookup until an alert threshold is actually crossed.
**Stuck on:** Still need the 3 real 10–15 minute customer interviews (`CUSTOMER_CONVERSATIONS.md`), final screenshots/demo video (`README.md`), and live mobile Lighthouse run.
**Tomorrow:** Run real customer conversations, verify live mobile Lighthouse scores, and polish `RETRO.md` drafts.

## Day 5 — 2026-12-20
**Hours worked:** 1.5
**Shipped today:** Fixed real edge-case bugs in `src/shared/csvParser.ts` (`gpt-4o-mini`/`gpt-4.1-mini`/`o3-mini` were previously matching `gpt-4` as legacy GPT-4o; added Anthropic `cache_creation_input_tokens` support and comma-safe numeric parsing), fixed skipped heading hierarchy (`<h3>` -> `<h2>`) and WCAG AA contrast on `LeverChart.tsx`, added `GET /api/health` readiness endpoint in `server.ts`, and added 3 regression tests in `tests/csvParser.test.ts` (now 19/19 passing; `TESTS.md` updated).
**Learned:** Broad substring matching (`includes('gpt-4')`) must always come *after* specific mini/nano suffixes in model normalizers, or cheaper tiers get wildly overpriced during CSV imports.
**Stuck on:** Final submission items requiring human input remain: 3 real customer interviews (`CUSTOMER_CONVERSATIONS.md`), final `RETRO.md` reflection answers, screenshots/demo video (`README.md`), and live mobile Lighthouse audit.
**Tomorrow:** Complete final Day 6 polish, verify live deployment & mobile Lighthouse scores (`>= 85/90/90`), record screenshots/demo video, and submit.

## Day 6 — 2026-12-21
**Hours worked:** [Fill in real hours]
**Shipped today:** [Final polish, Lighthouse mobile audit >= 85/90/90, screenshots, demo video, final deploy verification]
**Learned:** [Final reflection]
**Stuck on:** None
**Tomorrow:** Submit final GitHub URL + Live URL.
