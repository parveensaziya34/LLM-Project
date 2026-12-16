export type ProviderId =
  | 'openai'
  | 'anthropic'
  | 'google'
  | 'mistral'
  | 'deepseek'
  | 'together';

export type TaskType =
  | 'chat'
  | 'classification'
  | 'summarisation'
  | 'code_generation'
  | 'rag_qa'
  | 'agentic';

export type QualityRequirement =
  | 'must_stay_frontier'
  | 'good_enough'
  | 'cheapest_that_works';

export type QualityTier = 'frontier' | 'balanced' | 'economy' | 'ineligible';

export type ModelSizeTier = 'flagship' | 'mid' | 'smallest';

export interface LlmModel {
  id: string;
  provider: ProviderId;
  providerName: string;
  name: string;
  sizeTier: ModelSizeTier;
  contextWindow: number;
  /** USD per 1M input tokens */
  inputPricePer1M: number;
  /** USD per 1M output tokens */
  outputPricePer1M: number;
  /** USD per 1M cached input read tokens, or null if caching not supported */
  cachedInputPricePer1M: number | null;
  /** Minimum prefix tokens required by provider for prompt caching */
  minCacheTokens: number;
  /** Batch API discount fraction (e.g. 0.5 for 50% off, 0 if unsupported) */
  batchDiscount: number;
  /** Quality tier per task type backed by MODEL_TIERS.md */
  taskTiers: Record<TaskType, QualityTier>;
  /** Short trade-off note for model comparison table */
  notes: string;
}

export interface WorkloadLineInput {
  id: string;
  name: string;
  provider: ProviderId;
  modelId: string;
  requestsPerMonth: number;
  avgInputTokens: number;
  avgOutputTokens: number;
  taskType: TaskType;
  qualityRequirement: QualityRequirement;
  /** 0 to 100 percentage */
  cachedPrefixPct: number;
  /** 0 to 100 percentage */
  batchEligiblePct: number;
  /** Fields inferred by plain-English intake */
  inferredFields?: string[];
}

export interface ModelComparisonOption {
  modelId: string;
  modelName: string;
  provider: ProviderId;
  providerName: string;
  qualityTier: QualityTier;
  monthlyCostAfterLevers: number;
  baseMonthlyCost: number;
  savingsVsCurrent: number;
  tradeoff: string;
  isCurrent: boolean;
  isRecommended: boolean;
}

export interface LineOptimizationResult {
  lineId: string;
  lineName: string;
  taskType: TaskType;
  qualityRequirement: QualityRequirement;
  requestsPerMonth: number;
  avgInputTokens: number;
  avgOutputTokens: number;
  cachedPrefixPct: number;
  batchEligiblePct: number;
  currentModelId: string;
  currentModelName: string;
  currentProviderName: string;
  recommendedModelId: string;
  recommendedModelName: string;
  recommendedProviderName: string;
  routingTargetModelId: string | null;
  routingTargetModelName: string | null;
  routingEasySharePct: number;
  currentMonthlyCost: number;
  afterDowngradeCost: number;
  afterCachingCost: number;
  afterBatchCost: number;
  afterRoutingCost: number;
  afterMeterlineCost: number;
  downgradeSavings: number;
  cachingSavings: number;
  batchSavings: number;
  routingSavings: number;
  meterlineCommittedSavings: number;
  totalSelfServeSavings: number;
  totalSavingsWithMeterline: number;
  reasonSummary: string;
  appliedNotes: string[];
  topOptions: ModelComparisonOption[];
}

export interface AuditSummary {
  totalCurrentMonthly: number;
  totalOptimizedMonthly: number;
  totalWithMeterlineMonthly: number;
  monthlySavings: number;
  monthlySavingsWithMeterline: number;
  annualSavings: number;
  annualSavingsWithMeterline: number;
  savingsPct: number;
  downgradeSavingsTotal: number;
  cachingSavingsTotal: number;
  batchSavingsTotal: number;
  routingSavingsTotal: number;
  meterlineSavingsTotal: number;
  lineCount: number;
  totalMonthlyRequests: number;
  tierStatus: 'high_savings' | 'meaningful_savings' | 'already_efficient';
}

export interface AuditReportResult {
  schemaVersion: 1;
  lines: LineOptimizationResult[];
  summary: AuditSummary;
}

export interface PublicSavedReport {
  reportId: string;
  schemaVersion: 1;
  lines: LineOptimizationResult[];
  summary: AuditSummary;
  createdAt?: string;
}

export type SpendBand =
  | 'under_500'
  | '500_2500'
  | '2500_10000'
  | '10000_50000'
  | 'over_50000'
  | 'unspecified';
