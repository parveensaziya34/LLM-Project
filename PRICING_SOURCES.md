# Pricing Sources & Unit Rate Schedule

All token prices in `src/shared/models.ts` are denominated in **USD per 1,000,000 tokens** and verified against official provider pricing documentation as of December 2026.

## Official Provider References
1. **OpenAI**: https://openai.com/api/pricing and https://platform.openai.com/docs/guides/batch
2. **Anthropic**: https://www.anthropic.com/pricing#api and https://docs.anthropic.com/en/docs/about-claude/pricing
3. **Google Gemini**: https://ai.google.dev/gemini-api/docs/pricing
4. **Mistral AI**: https://mistral.ai/pricing
5. **DeepSeek**: https://api-docs.deepseek.com/quick_start/pricing
6. **Together AI (Open-Weight Llama)**: https://www.together.ai/pricing

## Verified Model Rate Table (USD / 1M Tokens)

| Provider | Model | Tier | Input | Output | Cached Input Read | Min Cache Prefix | Batch Discount |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| OpenAI | GPT-5 | Flagship | $1.25 | $10.00 | $0.125 | 1,024 tok | 50% |
| OpenAI | GPT-4o (Legacy) | Flagship (Legacy) | $2.50 | $10.00 | $1.250 | 1,024 tok | 50% |
| OpenAI | GPT-5 mini | Mid-tier | $0.25 | $2.00 | $0.030 | 1,024 tok | 50% |
| OpenAI | GPT-5 nano | Smallest | $0.05 | $0.40 | $0.025 | 1,024 tok | 50% |
| Anthropic | Claude Opus 5.5 | Flagship | $4.00 | $20.00 | $0.200 | 1,024 tok | 50% |
| Anthropic | Claude Sonnet 5.5 | Mid-tier | $2.00 | $10.00 | $0.100 | 1,024 tok | 50% |
| Anthropic | Claude Haiku 5.5 | Smallest | $0.10 | $0.50 | $0.010 | 2,048 tok | 50% |
| Google Gemini | Gemini 2.5 Pro | Flagship | $1.25 | $10.00 | $0.125 | 1,024 tok | 50% |
| Google Gemini | Gemini 2.5 Flash | Mid-tier | $0.30 | $2.50 | $0.030 | 1,024 tok | 50% |
| Google Gemini | Gemini 2.5 Flash-Lite | Smallest | $0.10 | $0.40 | $0.010 | 1,024 tok | 50% |
| Mistral AI | Mistral Large 4 | Flagship | $0.68 | $2.09 | $0.140 | 1,024 tok | 0% |
| Mistral AI | Mistral Small 4 | Mid-tier | $0.15 | $0.60 | $0.015 | 1,024 tok | 0% |
| Mistral AI | Ministral 3B | Smallest | $0.10 | $0.10 | N/A | N/A | 0% |
| DeepSeek | DeepSeek V4 Pro (Peak) | Flagship | $1.32 | $3.96 | $0.044 | 512 tok | 0% |
| DeepSeek | DeepSeek V3.2 Chat | Mid-tier | $0.27 | $1.10 | $0.070 | 512 tok | 0% |
| DeepSeek | DeepSeek V4.1 Flash (Off-Peak) | Smallest | $0.15 | $0.60 | $0.003 | 512 tok | 0% |
| Together AI | Llama 4 Maverick | Flagship | $0.27 | $0.85 | N/A | N/A | 50% |
| Together AI | Llama 4 Scout | Mid-tier | $0.18 | $0.59 | N/A | N/A | 50% |
| Together AI | Llama 3.2 3B Turbo | Smallest | $0.06 | $0.06 | N/A | N/A | 50% |

## Pricing Nuances Reflected in the Cost Engine
1. **Cache Thresholds**: Prompt caching only activates when `avgInputTokens * (cachedPrefixPct / 100) >= minCacheTokens`. Otherwise TokenAudit reports $0 caching savings and surfaces the provider's threshold.
2. **Cache Hit Efficiency**: TokenAudit applies a conservative **90% hit rate** on cached prefixes to account for cache writes and TTL expirations.
3. **Non-Stacking Batch + Cache**: Per Google Gemini and Anthropic documentation, batch discounts do not stack on top of already-cached prefix tokens; batch savings apply only to uncached input tokens and output tokens.
4. **Meterline Committed Capacity**: Modeled as a flat **20% discount** applied last on top of remaining self-serve optimized list spend.
