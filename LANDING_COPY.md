# Landing Copy (`LANDING_COPY.md`)

## Hero Copy
- **Hero Headline (9 words):**
  > Find out what your LLM API bill should actually cost.
- **Subheadline (23 words):**
  > Audit your workload across 6 providers, prompt caching, batch pricing, and hybrid routing — instant breakdown across every lever, zero login required.
- **Primary CTA Copy:**
  - `Calculate Savings` *(top bar)* / `Inspect Full Breakdown` *(hero live preview card)* / `Calculate Savings & Optimize` *(workload builder)*

---

## Social Proof Block *(Mocked — Labeled as Mocked)*
> **Mocked Social Proof Preview (Placeholder for Launch Week)**
> - *"Cut our monthly support bot + nightly tagging bill from $4,820 to $940 in one afternoon without touching response quality."* — **M.K., VP Engineering at HelpFlow (Series A) [Mocked]**
> - *"We didn't realize 65% of our system prompt wasn't hitting OpenAI cache thresholds. TokenAudit caught it in 30 seconds."* — **R.D., Co-Founder at BriefStack (Seed) [Mocked]**
> - **Mocked Aggregate Stat:** *1,420+ production workloads audited · $38,400 average annual savings uncovered [Mocked]*

---

## Frequently Asked Questions (5 Real Questions)

### 1. Is my data stored?
Only if you choose to save or share your report. While you edit workloads on the calculator, everything stays in your browser's `localStorage` and runs deterministically in client-side TypeScript. If you use the plain-English parser, your short text description is sent once to Gemini to extract token counts and is never logged to a database. When you generate a public share link (`/r/:id`), we store **only** model names, request volumes, and cost numbers—your email address and company name are stored separately in a write-only collection and are strictly stripped from public report pages and social preview images.

### 2. How accurate is this?
Every token rate comes directly from official provider pricing pages (documented in `PRICING_SOURCES.md`), and every model quality placement maps to public benchmarks such as Chatbot Arena, SWE-bench, and MMMU (`MODEL_TIERS.md`). Unlike naive calculators that multiply percentages independently, TokenAudit applies levers sequentially—model downgrade first, then prompt caching (respecting each provider's minimum 512–2,048 token cache threshold at a realistic 90% hit rate), then batch pricing strictly on uncached tokens, and finally hybrid routing—so savings are never double-counted. Your real savings depend on prompt complexity and actual cache-hit stability, so treat the output as an engineering-grade baseline within ~10–15% of production telemetry.

### 3. Why doesn't TokenAudit always recommend the cheapest model on the market?
Cheap models fail silently on complex agentic loops and multi-file code generation. Every model is scored per task type (`Frontier`, `Balanced`, `Economy`, or `Ineligible`), and your chosen quality bar acts as a hard floor. For example, 3B edge models are explicitly blocked from `Code Generation` and `Agentic` recommendations regardless of price.

### 4. What happens if I don't want to type token counts manually?
You can describe your stack in plain English (e.g., *"40k support chats a month on GPT-4o with a long system prompt"*), or upload a usage CSV exported straight from your OpenAI or Anthropic console. When AI parsing runs, every inferred field is visibly badged for your review before any savings calculation happens—and if AI is unavailable, manual editing and CSV import still work offline.

### 5. What if my LLM stack is already optimized?
We won't invent fake savings. If your total recoverable savings are under **$50/month**, TokenAudit tells you honestly that your current architecture is already lean and offers a lightweight **price-drop alert** signup instead of a sales pitch.
