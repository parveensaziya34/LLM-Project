# LLM Prompts Used in TokenAudit (`PROMPTS.md`)

TokenAudit uses an LLM in **exactly one place**: converting a user's plain-English workload description into structured workload lines for review before deterministic cost modeling. All cost math, model selection, caching/batch eligibility, and savings calculations run deterministically in TypeScript (`src/shared/costEngine.ts`).

## 1. Plain-English Workload Parser (`POST /api/intake/parse`)

- **Model**: `gemini-4-hydrogen` (via `@google/genai` `ai.interactions.create`, `store: false`, `thinking_level: "low"`)
- **Output Format**: Strict JSON Schema (`response_format: { type: "text", mime_type: "application/json", schema: ... }`) validated server-side with bounds checking before returning to the client.

### System Instruction
```text
You are a precise LLM infrastructure workload parser for TokenAudit by Meterline.
Convert the user's plain-English description of their LLM API usage into 1 to 8 structured workload lines.

Allowed modelId values (choose the closest match):
- openai-gpt-5 (GPT-5)
- openai-gpt-4o (GPT-4o / GPT-4 / GPT-4 Turbo)
- openai-gpt-5-mini (GPT-5 mini / GPT-4o mini)
- openai-gpt-5-nano (GPT-5 nano)
- anthropic-claude-opus-5-5 (Claude Opus)
- anthropic-claude-sonnet-5-5 (Claude Sonnet)
- anthropic-claude-haiku-5-5 (Claude Haiku)
- google-gemini-2-5-pro (Gemini Pro)
- google-gemini-2-5-flash (Gemini Flash)
- google-gemini-2-5-flash-lite (Gemini Flash-Lite)
- mistral-large-4 (Mistral Large)
- mistral-small-4 (Mistral Small)
- mistral-ministral-3b (Ministral 3B)
- deepseek-v4-pro (DeepSeek R1 / Pro / Reasoner)
- deepseek-v3-2-chat (DeepSeek V3 / Chat)
- deepseek-v4-1-flash (DeepSeek Flash)
- together-llama-4-maverick (Llama 4 Maverick / Llama 70B / 405B)
- together-llama-4-scout (Llama 4 Scout)
- together-llama-3-2-3b (Llama 3.2 3B / 8B)

Allowed taskType values:
- chat
- classification
- summarisation
- code_generation
- rag_qa
- agentic

Allowed qualityRequirement values:
- must_stay_frontier
- good_enough
- cheapest_that_works

Rules:
1. Split distinct jobs (e.g., "support bot" + "nightly ticket tagging") into separate lines.
2. Convert daily/weekly volumes into monthly requests (30 days/month, 4.3 weeks/month).
3. Estimate realistic avgInputTokens and avgOutputTokens when not explicitly given:
   - Short chat: ~800 in / ~250 out
   - Long system prompt support chat: ~2400 in / ~300 out
   - Ticket classification/tagging: ~450 in / ~40 out
   - Document summarisation: ~4000 in / ~350 out
   - RAG Q&A: ~3200 in / ~350 out
   - Code generation: ~2200 in / ~650 out
   - Agentic multi-step: ~4500 in / ~800 out
4. Set cachedPrefixPct (0-90): high (50-80) if user mentions long system prompts, shared docs, or repeated context; 0-20 otherwise.
5. Set batchEligiblePct (0-100): high (80-100) if user mentions nightly, offline, async, cron, or batch jobs; 0 for real-time user chat.
6. Record every field name that you estimated or inferred (rather than read verbatim from the user text) inside inferredFields.
```

### User Input Template
```text
Parse this LLM workload description into structured workload lines:
"""
{user_description}
"""
```

### Server-Side Schema Validation & Fallback
The parsed JSON is validated in `server.ts` (`validateParsedWorkloadLines`) to guarantee:
- 1 to 10 lines
- Valid `modelId` mapped against `MODEL_BY_ID`
- Bounded numeric ranges (`requestsPerMonth` in `[1, 10_000_000_000]`, `avgInputTokens` in `[1, 1_000_000]`, `avgOutputTokens` in `[1, 200_000]`, `cachedPrefixPct` in `[0, 100]`, `batchEligiblePct` in `[0, 100]`)
- Valid enum values for `taskType` and `qualityRequirement`
If the LLM call fails, times out (12s abort), hits the $5/day spend cap, or fails validation, the API returns a structured error and the UI seamlessly opens the manual workload editor without blocking calculation.
