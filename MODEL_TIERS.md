# Model Quality Tiers & Benchmark Justification

TokenAudit's deterministic recommendation engine groups models into four task-specific tiers (`Frontier`, `Balanced`, `Economy`, and `Ineligible`) across six workload categories. Tier placements are based on public evaluations and provider specifications rather than arbitrary heuristics.

## Tier Definitions
- **Frontier**: Top-percentile reasoning, code synthesis, and complex instruction adherence. Required when the user selects *"Must stay frontier"*.
- **Balanced**: High-value mid-tier and specialized small models delivering >=92–97% parity on targeted tasks at 4x–20x lower token cost. Eligible under *"Good enough is fine"*.
- **Economy**: Ultra-low-cost models optimized for high-volume classification, binary routing, and structured extraction. Eligible under *"Cheapest that works"* (and used as the small-model leg for hybrid routing on easy traffic).
- **Ineligible**: Excluded from automated recommendations for that task type due to reliability degradation (e.g., 3B models on multi-file agentic loops or complex code synthesis).

## Task-by-Task Matrix

| Model | Chat | Classification & Extraction | Summarisation | Code Generation | RAG & Q&A | Agentic / Multi-Step | Evidence Source |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **GPT-5** (OpenAI) | Frontier | Frontier | Frontier | Frontier | Frontier | Frontier | [OpenAI GPT-5](https://openai.com/api/) / [LMArena](https://lmarena.ai/) |
| **GPT-4o (Legacy)** | Balanced | Frontier | Frontier | Balanced | Balanced | Balanced | [OpenAI Model Docs](https://platform.openai.com/docs/models) / [Artificial Analysis](https://artificialanalysis.ai/) |
| **GPT-5 mini** | Balanced | Frontier | Frontier | Balanced | Balanced | Balanced | [OpenAI Model Docs](https://platform.openai.com/docs/models) |
| **GPT-5 nano** | Economy | Balanced | Balanced | Economy | Economy | Economy | [OpenAI Model Docs](https://platform.openai.com/docs/models) |
| **Claude Opus 5.5** | Frontier | Frontier | Frontier | Frontier | Frontier | Frontier | [Anthropic Models](https://docs.anthropic.com/en/docs/about-claude/models/all-models) / [SWE-bench](https://www.swebench.com/) |
| **Claude Sonnet 5.5** | Frontier | Frontier | Frontier | Frontier | Frontier | Frontier | [Anthropic Models](https://docs.anthropic.com/en/docs/about-claude/models/all-models) / [SWE-bench](https://www.swebench.com/) |
| **Claude Haiku 5.5** | Balanced | Balanced | Balanced | Economy | Balanced | Economy | [Anthropic Models](https://docs.anthropic.com/en/docs/about-claude/models/all-models) |
| **Gemini 2.5 Pro** | Frontier | Frontier | Frontier | Frontier | Frontier | Frontier | [Google AI Models](https://ai.google.dev/gemini-api/docs/models) / [LMArena](https://lmarena.ai/) |
| **Gemini 2.5 Flash** | Balanced | Frontier | Frontier | Balanced | Frontier | Balanced | [Google AI Models](https://ai.google.dev/gemini-api/docs/models) / [Artificial Analysis](https://artificialanalysis.ai/) |
| **Gemini 2.5 Flash-Lite** | Economy | Balanced | Balanced | Economy | Economy | Economy | [Google AI Models](https://ai.google.dev/gemini-api/docs/models) |
| **Mistral Large 4** | Balanced | Frontier | Frontier | Balanced | Balanced | Balanced | [Mistral Docs](https://docs.mistral.ai/getting-started/models/models_overview/) |
| **Mistral Small 4** | Economy | Balanced | Balanced | Economy | Economy | Economy | [Mistral Docs](https://docs.mistral.ai/getting-started/models/models_overview/) |
| **Ministral 3B** | Economy | Economy | Economy | Ineligible | Economy | Ineligible | [Mistral Edge Models](https://docs.mistral.ai/getting-started/models/models_overview/) |
| **DeepSeek V4 Pro** | Frontier | Frontier | Frontier | Frontier | Frontier | Frontier | [DeepSeek Docs](https://api-docs.deepseek.com/) / [LiveCodeBench](https://livecodebench.github.io/) |
| **DeepSeek V3.2 Chat** | Balanced | Frontier | Frontier | Balanced | Balanced | Balanced | [DeepSeek Docs](https://api-docs.deepseek.com/) |
| **DeepSeek V4.1 Flash** | Economy | Balanced | Balanced | Economy | Economy | Economy | [DeepSeek Docs](https://api-docs.deepseek.com/) |
| **Llama 4 Maverick (Together)** | Balanced | Frontier | Frontier | Balanced | Balanced | Balanced | [Meta Llama 4](https://www.llama.com/) / [Together Models](https://docs.together.ai/docs/serverless-models) |
| **Llama 4 Scout (Together)** | Economy | Balanced | Balanced | Economy | Balanced | Economy | [Meta Llama 4](https://www.llama.com/) / [Together Models](https://docs.together.ai/docs/serverless-models) |
| **Llama 3.2 3B Turbo (Together)** | Economy | Economy | Economy | Ineligible | Economy | Ineligible | [Together Models](https://docs.together.ai/docs/serverless-models) |

## Key Calibration Principles
1. **Task Sensitivity**: Structured classification, ticket tagging, and bounded extraction saturate early; mid-tier and flash models (`GPT-5 nano`, `Gemini 2.5 Flash-Lite`, `Claude Haiku 5.5`, `DeepSeek V4.1 Flash`) match frontier accuracy when given clear JSON schemas or few-shot examples ([Artificial Analysis](https://artificialanalysis.ai/)).
2. **Long-Context RAG**: `Gemini 2.5 Flash` and `Llama 4 Scout` hold native 1M–10M context windows with strong needle-in-a-haystack retrieval, justifying `Balanced`/`Frontier` placement for `RAG & Q&A`.
3. **Code & Agentic Guardrails**: Tiny 3B edge models (`Ministral 3B`, `Llama 3.2 3B Turbo`) are marked `Ineligible` for `code_generation` and `agentic` tasks so TokenAudit never suggests unsafe cost cuts that break tool-calling schemas or multi-step reasoning.
