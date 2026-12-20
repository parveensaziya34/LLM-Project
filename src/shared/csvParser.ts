import { MODEL_BY_ID, MODEL_CATALOG } from './models.ts';
import type { ProviderId, TaskType, WorkloadLineInput } from './types.ts';

function splitCsvLine(line: string): string[] {
  const cells: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function parseCsvNumber(raw: string | undefined): number {
  if (!raw) return 0;
  const cleaned = raw.replaceAll(',', '').trim();
  const parsed = Number(cleaned);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function mapRawModelName(raw: string): { provider: ProviderId; modelId: string } {
  const lower = raw.toLowerCase();
  if (lower.includes('gpt-5-nano') || lower.includes('gpt5-nano') || lower.includes('gpt-4.1-nano')) {
    return { provider: 'openai', modelId: 'openai-gpt-5-nano' };
  }
  if (
    lower.includes('gpt-5-mini') ||
    lower.includes('gpt5-mini') ||
    lower.includes('gpt-4o-mini') ||
    lower.includes('gpt-4.1-mini') ||
    lower.includes('o4-mini') ||
    lower.includes('o3-mini')
  ) {
    return { provider: 'openai', modelId: 'openai-gpt-5-mini' };
  }
  if (lower.includes('gpt-5')) {
    return { provider: 'openai', modelId: 'openai-gpt-5' };
  }
  if (lower.includes('gpt-4') || lower.includes('o1') || lower.includes('o3')) {
    return { provider: 'openai', modelId: 'openai-gpt-4o' };
  }
  if (lower.includes('opus')) {
    return { provider: 'anthropic', modelId: 'anthropic-claude-opus-5-5' };
  }
  if (lower.includes('sonnet')) {
    return { provider: 'anthropic', modelId: 'anthropic-claude-sonnet-5-5' };
  }
  if (lower.includes('haiku')) {
    return { provider: 'anthropic', modelId: 'anthropic-claude-haiku-5-5' };
  }
  if (lower.includes('gemini') && lower.includes('lite')) {
    return { provider: 'google', modelId: 'google-gemini-2-5-flash-lite' };
  }
  if (lower.includes('gemini') && lower.includes('flash')) {
    return { provider: 'google', modelId: 'google-gemini-2-5-flash' };
  }
  if (lower.includes('gemini')) {
    return { provider: 'google', modelId: 'google-gemini-2-5-pro' };
  }
  if (lower.includes('ministral')) {
    return { provider: 'mistral', modelId: 'mistral-ministral-3b' };
  }
  if (lower.includes('mistral-small')) {
    return { provider: 'mistral', modelId: 'mistral-small-4' };
  }
  if (lower.includes('mistral')) {
    return { provider: 'mistral', modelId: 'mistral-large-4' };
  }
  if (lower.includes('deepseek') && lower.includes('flash')) {
    return { provider: 'deepseek', modelId: 'deepseek-v4-1-flash' };
  }
  if (lower.includes('deepseek') && (lower.includes('v3') || lower.includes('chat'))) {
    return { provider: 'deepseek', modelId: 'deepseek-v3-2-chat' };
  }
  if (lower.includes('deepseek')) {
    return { provider: 'deepseek', modelId: 'deepseek-v4-pro' };
  }
  if (lower.includes('3b') || lower.includes('8b')) {
    return { provider: 'together', modelId: 'together-llama-3-2-3b' };
  }
  if (lower.includes('scout')) {
    return { provider: 'together', modelId: 'together-llama-4-scout' };
  }
  if (lower.includes('llama') || lower.includes('maverick')) {
    return { provider: 'together', modelId: 'together-llama-4-maverick' };
  }
  return { provider: 'openai', modelId: MODEL_CATALOG[0].id };
}

function inferTaskFromAvgTokens(avgIn: number, avgOut: number): TaskType {
  if (avgOut <= 60 && avgIn <= 800) return 'classification';
  if (avgIn >= 3500 && avgOut <= 400) return 'summarisation';
  if (avgIn >= 2500 && avgOut >= 300) return 'rag_qa';
  if (avgOut >= 600) return 'code_generation';
  return 'chat';
}

export function parseUsageCsv(csvText: string): { lines: WorkloadLineInput[]; warnings: string[] } {
  const rawLines = csvText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0);

  if (rawLines.length < 2) {
    throw new Error('CSV must contain a header row and at least one usage row.');
  }

  const headers = splitCsvLine(rawLines[0]).map((h) => h.toLowerCase());
  const modelIdx = headers.findIndex((h) => h === 'model' || h === 'model_id' || h === 'model_name');
  const reqIdx = headers.findIndex((h) =>
    ['n_requests', 'requests', 'num_requests', 'request_count'].includes(h),
  );
  const inIdx = headers.findIndex((h) =>
    ['n_context_tokens_total', 'input_tokens', 'prompt_tokens', 'uncached_input_tokens'].includes(h),
  );
  const outIdx = headers.findIndex((h) =>
    ['n_generated_tokens_total', 'output_tokens', 'completion_tokens'].includes(h),
  );
  const cachedIdx = headers.findIndex((h) =>
    ['cached_tokens', 'cache_read_input_tokens', 'n_cached_context_tokens_total'].includes(h),
  );
  const cacheCreateIdx = headers.findIndex((h) =>
    ['cache_creation_input_tokens', 'cache_write_input_tokens'].includes(h),
  );
  const dateIdx = headers.findIndex((h) => h === 'date' || h === 'day' || h === 'timestamp');

  if (modelIdx === -1 || inIdx === -1 || outIdx === -1) {
    throw new Error(
      'Unsupported CSV columns. Expected model, input_tokens (or n_context_tokens_total), and output_tokens (or n_generated_tokens_total).',
    );
  }

  const grouped = new Map<
    string,
    { requests: number; inputTokens: number; outputTokens: number; cachedTokens: number; days: Set<string> }
  >();

  for (let i = 1; i < Math.min(rawLines.length, 2000); i++) {
    const cols = splitCsvLine(rawLines[i]);
    const rawModel = cols[modelIdx];
    if (!rawModel) continue;

    const mapped = mapRawModelName(rawModel);
    const cacheWriteTok = cacheCreateIdx !== -1 ? parseCsvNumber(cols[cacheCreateIdx]) : 0;
    const inTok = parseCsvNumber(cols[inIdx]) + cacheWriteTok;
    const outTok = parseCsvNumber(cols[outIdx]);
    const cachedTok = cachedIdx !== -1 ? parseCsvNumber(cols[cachedIdx]) : 0;
    const reqs =
      reqIdx !== -1
        ? Math.max(1, parseCsvNumber(cols[reqIdx]) || 1)
        : Math.max(1, Math.round((inTok + cachedTok + outTok) / 1200));

    const entry = grouped.get(mapped.modelId) ?? {
      requests: 0,
      inputTokens: 0,
      outputTokens: 0,
      cachedTokens: 0,
      days: new Set<string>(),
    };
    entry.requests += reqs;
    entry.inputTokens += inTok;
    entry.outputTokens += outTok;
    entry.cachedTokens += cachedTok;
    if (dateIdx !== -1 && cols[dateIdx]) {
      entry.days.add(cols[dateIdx].slice(0, 10));
    }
    grouped.set(mapped.modelId, entry);
  }

  if (grouped.size === 0) {
    throw new Error('No valid model usage rows found in CSV.');
  }

  const warnings: string[] = [];
  const lines: WorkloadLineInput[] = [];

  for (const [modelId, stats] of grouped.entries()) {
    const model = MODEL_BY_ID[modelId] ?? MODEL_CATALOG[0];
    // Scale to 30-day month if CSV contains fewer than 28 distinct days
    const dayCount = stats.days.size;
    const scaleFactor = dayCount > 0 && dayCount < 28 ? 30 / dayCount : 1;
    if (scaleFactor > 1) {
      warnings.push(
        `Scaled ${dayCount}-day CSV sample for ${model.name} by ${scaleFactor.toFixed(1)}x to estimate 30-day monthly spend.`,
      );
    }

    const requestsPerMonth = Math.max(1, Math.round(stats.requests * scaleFactor));
    const avgInputTokens = Math.max(1, Math.round((stats.inputTokens + stats.cachedTokens) / stats.requests));
    const avgOutputTokens = Math.max(1, Math.round(stats.outputTokens / stats.requests));
    const cachedPrefixPct =
      stats.cachedTokens > 0
        ? Math.min(90, Math.round((stats.cachedTokens / Math.max(1, stats.inputTokens + stats.cachedTokens)) * 100))
        : avgInputTokens >= 1500
          ? 40
          : 0;

    lines.push({
      id: `csv_${model.id}`,
      name: `${model.name} Imported Workload`,
      provider: model.provider,
      modelId: model.id,
      requestsPerMonth,
      avgInputTokens,
      avgOutputTokens,
      taskType: inferTaskFromAvgTokens(avgInputTokens, avgOutputTokens),
      qualityRequirement: 'good_enough',
      cachedPrefixPct,
      batchEligiblePct: 0,
      inferredFields: ['taskType', 'qualityRequirement', 'batchEligiblePct'],
    });
  }

  return { lines: lines.slice(0, 15), warnings };
}
