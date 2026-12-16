import { MODEL_BY_ID, MODEL_CATALOG } from '../shared/models.ts';
import type { QualityRequirement, TaskType, WorkloadLineInput } from '../shared/types.ts';

const VALID_TASKS: TaskType[] = [
  'chat',
  'classification',
  'summarisation',
  'code_generation',
  'rag_qa',
  'agentic',
];

const VALID_QUALITIES: QualityRequirement[] = [
  'must_stay_frontier',
  'good_enough',
  'cheapest_that_works',
];

function clampNum(val: unknown, min: number, max: number, fallback: number): number {
  const num = typeof val === 'number' ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

export function validateParsedWorkloadLines(raw: unknown): WorkloadLineInput[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new Error('Parsed output must contain at least one workload line.');
  }

  return raw.slice(0, 8).map((item, idx) => {
    if (!item || typeof item !== 'object') {
      throw new Error(`Workload line ${idx + 1} is not an object.`);
    }
    const obj = item as Record<string, unknown>;
    const rawModelId = typeof obj.modelId === 'string' ? obj.modelId.trim() : '';
    const model = MODEL_BY_ID[rawModelId] ?? MODEL_CATALOG[0];

    const taskType: TaskType = VALID_TASKS.includes(obj.taskType as TaskType)
      ? (obj.taskType as TaskType)
      : 'chat';

    const qualityRequirement: QualityRequirement = VALID_QUALITIES.includes(
      obj.qualityRequirement as QualityRequirement,
    )
      ? (obj.qualityRequirement as QualityRequirement)
      : 'good_enough';

    const name =
      typeof obj.name === 'string' && obj.name.trim().length > 0
        ? obj.name.trim().slice(0, 80)
        : `Workload Line ${idx + 1}`;

    const inferredFields = Array.isArray(obj.inferredFields)
      ? obj.inferredFields
          .filter((f): f is string => typeof f === 'string' && f.length <= 40)
          .slice(0, 10)
      : ['avgInputTokens', 'avgOutputTokens'];

    return {
      id: `parsed_${Date.now()}_${idx}`,
      name,
      provider: model.provider,
      modelId: model.id,
      requestsPerMonth: clampNum(obj.requestsPerMonth, 1, 10_000_000_000, 10_000),
      avgInputTokens: clampNum(obj.avgInputTokens, 10, 1_000_000, 1200),
      avgOutputTokens: clampNum(obj.avgOutputTokens, 5, 200_000, 250),
      taskType,
      qualityRequirement,
      cachedPrefixPct: clampNum(obj.cachedPrefixPct, 0, 100, 0),
      batchEligiblePct: clampNum(obj.batchEligiblePct, 0, 100, 0),
      inferredFields,
    };
  });
}
