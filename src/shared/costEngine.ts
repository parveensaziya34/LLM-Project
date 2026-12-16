import { MODEL_BY_ID, MODEL_CATALOG } from './models.ts';
import type {
  AuditReportResult,
  AuditSummary,
  LineOptimizationResult,
  LlmModel,
  ModelComparisonOption,
  QualityRequirement,
  QualityTier,
  TaskType,
  WorkloadLineInput,
} from './types.ts';

export const METERLINE_COMMITTED_DISCOUNT = 0.2;
export const CACHE_HIT_EFFICIENCY = 0.9;

/**
 * Deterministic share of real-time requests that are straightforward enough
 * to route to a smaller model via semantic/confidence routing without
 * degrading user-visible quality.
 */
export const ROUTING_EASY_SHARE: Record<TaskType, number> = {
  chat: 0.35,
  classification: 0.4,
  summarisation: 0.25,
  code_generation: 0.2,
  rag_qa: 0.3,
  agentic: 0.15,
};

const TIER_LABELS: Record<QualityTier, string> = {
  frontier: 'Frontier',
  balanced: 'Balanced',
  economy: 'Economy',
  ineligible: 'Ineligible',
};

export function isTierEligible(tier: QualityTier, requirement: QualityRequirement): boolean {
  if (tier === 'ineligible') return false;
  if (requirement === 'must_stay_frontier') return tier === 'frontier';
  if (requirement === 'good_enough') return tier === 'frontier' || tier === 'balanced';
  return true;
}

export function roundUsd(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function computeBaseCost(
  model: LlmModel,
  requestsPerMonth: number,
  avgInputTokens: number,
  avgOutputTokens: number,
): number {
  const inputM = (requestsPerMonth * avgInputTokens) / 1_000_000;
  const outputM = (requestsPerMonth * avgOutputTokens) / 1_000_000;
  return inputM * model.inputPricePer1M + outputM * model.outputPricePer1M;
}

interface ModelAfterLevers {
  baseCost: number;
  cachingSavings: number;
  batchSavings: number;
  afterBatchCost: number;
  cachedInputTokensM: number;
  cacheApplied: boolean;
  cacheBlockedReason: string | null;
}

function computeCachingAndBatchForModel(
  model: LlmModel,
  requestsPerMonth: number,
  avgInputTokens: number,
  avgOutputTokens: number,
  cachedPrefixPct: number,
  batchEligiblePct: number,
): ModelAfterLevers {
  const inputM = (requestsPerMonth * avgInputTokens) / 1_000_000;
  const outputM = (requestsPerMonth * avgOutputTokens) / 1_000_000;
  const baseCost = inputM * model.inputPricePer1M + outputM * model.outputPricePer1M;

  const clampedCachePct = Math.max(0, Math.min(100, cachedPrefixPct));
  const clampedBatchPct = Math.max(0, Math.min(100, batchEligiblePct));
  const repeatedPrefixTokens = avgInputTokens * (clampedCachePct / 100);

  let cachingSavings = 0;
  let cachedInputTokensM = 0;
  let cacheApplied = false;
  let cacheBlockedReason: string | null = null;

  if (clampedCachePct > 0) {
    if (model.cachedInputPricePer1M === null) {
      cacheBlockedReason = `${model.name} does not offer prefix caching.`;
    } else if (repeatedPrefixTokens < model.minCacheTokens) {
      cacheBlockedReason = `Repeated prefix (~${Math.round(repeatedPrefixTokens)} tokens) is below ${model.name}'s ${model.minCacheTokens}-token cache threshold.`;
    } else {
      const effectiveCachedShare = (clampedCachePct / 100) * CACHE_HIT_EFFICIENCY;
      cachedInputTokensM = inputM * effectiveCachedShare;
      cachingSavings = Math.max(
        0,
        cachedInputTokensM * (model.inputPricePer1M - model.cachedInputPricePer1M),
      );
      cacheApplied = cachingSavings > 0;
    }
  }

  const afterCachingCost = Math.max(0, baseCost - cachingSavings);

  let batchSavings = 0;
  if (clampedBatchPct > 0 && model.batchDiscount > 0) {
    const batchFraction = clampedBatchPct / 100;
    const uncachedInputM = Math.max(0, inputM - cachedInputTokensM);
    const uncachedInputCost = uncachedInputM * model.inputPricePer1M;
    const outputCost = outputM * model.outputPricePer1M;
    // Batch discount does NOT stack on already-cached prefix tokens.
    batchSavings = (uncachedInputCost + outputCost) * batchFraction * model.batchDiscount;
  }

  const afterBatchCost = Math.max(0, afterCachingCost - batchSavings);

  return {
    baseCost,
    cachingSavings,
    batchSavings,
    afterBatchCost,
    cachedInputTokensM,
    cacheApplied,
    cacheBlockedReason,
  };
}

function buildTradeoffNote(
  candidate: LlmModel,
  current: LlmModel,
  taskType: TaskType,
  candidateEval: ModelAfterLevers,
  currentBaseCost: number,
): string {
  if (candidate.id === current.id) {
    return `Your current baseline (${TIER_LABELS[candidate.taskTiers[taskType]]} tier for this task).`;
  }
  const pctDiff =
    currentBaseCost > 0
      ? Math.round(((currentBaseCost - candidateEval.afterBatchCost) / currentBaseCost) * 100)
      : 0;
  const tierDiff =
    candidate.taskTiers[taskType] === current.taskTiers[taskType]
      ? `Maintains ${TIER_LABELS[candidate.taskTiers[taskType]]} quality tier`
      : `Moves to ${TIER_LABELS[candidate.taskTiers[taskType]]} quality tier`;

  const features: string[] = [];
  if (candidate.cachedInputPricePer1M !== null) features.push('prefix caching');
  if (candidate.batchDiscount > 0) features.push('50% batch');
  const featureStr = features.length > 0 ? `Supports ${features.join(' & ')}.` : 'No batch/cache API discount.';

  return `${pctDiff >= 0 ? `${pctDiff}% lower spend` : `${Math.abs(pctDiff)}% higher spend`}; ${tierDiff.toLowerCase()}. ${featureStr}`;
}

export function optimizeWorkloadLine(line: WorkloadLineInput): LineOptimizationResult {
  const currentModel = MODEL_BY_ID[line.modelId] ?? MODEL_CATALOG[0];
  const requests = Math.max(0, Number.isFinite(line.requestsPerMonth) ? line.requestsPerMonth : 0);
  const avgIn = Math.max(1, Number.isFinite(line.avgInputTokens) ? line.avgInputTokens : 1);
  const avgOut = Math.max(1, Number.isFinite(line.avgOutputTokens) ? line.avgOutputTokens : 1);
  const totalReqTokens = avgIn + avgOut;

  const currentBaseCost = computeBaseCost(currentModel, requests, avgIn, avgOut);

  // Eligible models matching quality floor and context window
  const eligibleModels = MODEL_CATALOG.filter(
    (m) => isTierEligible(m.taskTiers[line.taskType], line.qualityRequirement) && m.contextWindow >= totalReqTokens,
  );

  // Fallback if context window exceeds all models or edge case
  const candidatePool = eligibleModels.length > 0 ? eligibleModels : [currentModel];

  const evaluatedCandidates = candidatePool.map((model) => {
    const evalResult = computeCachingAndBatchForModel(
      model,
      requests,
      avgIn,
      avgOut,
      line.cachedPrefixPct,
      line.batchEligiblePct,
    );
    return { model, evalResult };
  });

  evaluatedCandidates.sort((a, b) => a.evalResult.afterBatchCost - b.evalResult.afterBatchCost);

  const currentEval = computeCachingAndBatchForModel(
    currentModel,
    requests,
    avgIn,
    avgOut,
    line.cachedPrefixPct,
    line.batchEligiblePct,
  );

  // Only switch away from currentModel if an eligible candidate is strictly cheaper (>1% better)
  // or if currentModel doesn't even meet the requested quality/context constraint.
  const currentIsEligible = eligibleModels.some((m) => m.id === currentModel.id);
  const bestCandidate = evaluatedCandidates[0];
  const shouldSwitch =
    bestCandidate.model.id !== currentModel.id &&
    (!currentIsEligible || bestCandidate.evalResult.afterBatchCost < currentEval.afterBatchCost * 0.99);

  const recommendedModel = shouldSwitch ? bestCandidate.model : currentModel;
  const activeEval = shouldSwitch ? bestCandidate.evalResult : currentEval;

  // Step 1: Model Downgrade
  // Keep arithmetic strictly additive and non-negative:
  // If switching yields a model with lower list cost, credit difference to downgradeSavings.
  // If a switch happened purely due to better caching/batch despite slightly higher list cost,
  // treat base list step as currentBaseCost and credit net optimization to caching/batch.
  let afterDowngradeCost = currentBaseCost;
  let downgradeSavings = 0;

  if (recommendedModel.id !== currentModel.id && activeEval.baseCost < currentBaseCost) {
    afterDowngradeCost = activeEval.baseCost;
    downgradeSavings = Math.max(0, currentBaseCost - afterDowngradeCost);
  }

  // Step 2: Prompt Caching on recommendedModel
  let cachingSavings = activeEval.cachingSavings;
  if (activeEval.baseCost > currentBaseCost && recommendedModel.id !== currentModel.id) {
    // Adjust so levers never go negative while preserving final afterBatchCost
    const totalPreRoutingSavings = Math.max(0, currentBaseCost - activeEval.afterBatchCost);
    const ratio =
      activeEval.cachingSavings + activeEval.batchSavings > 0
        ? activeEval.cachingSavings / (activeEval.cachingSavings + activeEval.batchSavings)
        : 1;
    cachingSavings = totalPreRoutingSavings * ratio;
  }
  const afterCachingCost = Math.max(0, afterDowngradeCost - cachingSavings);

  // Step 3: Batch Pricing on remaining uncached spend of recommendedModel
  let batchSavings = activeEval.batchSavings;
  if (activeEval.baseCost > currentBaseCost && recommendedModel.id !== currentModel.id) {
    const totalPreRoutingSavings = Math.max(0, currentBaseCost - activeEval.afterBatchCost);
    batchSavings = Math.max(0, totalPreRoutingSavings - cachingSavings);
  }
  const afterBatchCost = Math.max(0, afterCachingCost - batchSavings);

  // Step 4: Hybrid Complexity Routing (on non-batch traffic only)
  // Applied only when qualityRequirement isn't already 'cheapest_that_works'
  // (where recommendedModel is already the cheapest eligible model).
  let routingTargetModel: LlmModel | null = null;
  let routingSavings = 0;
  let routingEasySharePct = 0;

  if (line.qualityRequirement !== 'cheapest_that_works' && line.batchEligiblePct < 100 && requests > 0) {
    const realtimeShare = 1 - Math.max(0, Math.min(100, line.batchEligiblePct)) / 100;
    const easyShare = ROUTING_EASY_SHARE[line.taskType];

    // Pick routing target: if must_stay_frontier -> cheapest 'balanced' model; if good_enough -> cheapest 'economy' (or 'balanced') model
    const routingPool = MODEL_CATALOG.filter((m) => {
      if (m.contextWindow < totalReqTokens) return false;
      const tier = m.taskTiers[line.taskType];
      if (line.qualityRequirement === 'must_stay_frontier') {
        return tier === 'balanced';
      }
      return tier === 'economy' || tier === 'balanced';
    });

    if (routingPool.length > 0) {
      const evaluatedRouters = routingPool
        .map((m) => ({
          model: m,
          evalResult: computeCachingAndBatchForModel(m, requests, avgIn, avgOut, line.cachedPrefixPct, 0),
        }))
        .sort((a, b) => a.evalResult.afterBatchCost - b.evalResult.afterBatchCost);

      const bestRouter = evaluatedRouters[0];
      const recommendedRealtimeEval = computeCachingAndBatchForModel(
        recommendedModel,
        requests,
        avgIn,
        avgOut,
        line.cachedPrefixPct,
        0,
      );

      if (
        bestRouter.model.id !== recommendedModel.id &&
        bestRouter.evalResult.afterBatchCost < recommendedRealtimeEval.afterBatchCost * 0.9
      ) {
        routingTargetModel = bestRouter.model;
        routingEasySharePct = Math.round(easyShare * 100);
        const perTrafficSavings = recommendedRealtimeEval.afterBatchCost - bestRouter.evalResult.afterBatchCost;
        routingSavings = Math.max(0, perTrafficSavings * realtimeShare * easyShare);
      }
    }
  }

  const afterRoutingCost = Math.max(0, afterBatchCost - routingSavings);

  // Step 5: Meterline Committed Capacity (flat 20% off remaining optimized list spend)
  const meterlineCommittedSavings = afterRoutingCost * METERLINE_COMMITTED_DISCOUNT;
  const afterMeterlineCost = Math.max(0, afterRoutingCost - meterlineCommittedSavings);

  // Build explanation & applied notes
  const appliedNotes: string[] = [];
  if (recommendedModel.id !== currentModel.id) {
    appliedNotes.push(
      `Switch from ${currentModel.name} to ${recommendedModel.name} (${TIER_LABELS[recommendedModel.taskTiers[line.taskType]]} tier for ${line.taskType.replace('_', ' ')}).`,
    );
  } else {
    appliedNotes.push(`Keep ${currentModel.name} — already optimal for your quality requirement.`);
  }
  if (cachingSavings > 0.01) {
    appliedNotes.push(
      `Enable prompt caching on ${recommendedModel.name} for the ${Math.round(line.cachedPrefixPct)}% repeated prefix (90% hit efficiency).`,
    );
  } else if (activeEval.cacheBlockedReason) {
    appliedNotes.push(activeEval.cacheBlockedReason);
  }
  if (batchSavings > 0.01) {
    appliedNotes.push(
      `Move ${Math.round(line.batchEligiblePct)}% async traffic to ${recommendedModel.name}'s ${Math.round(recommendedModel.batchDiscount * 100)}% Batch API (uncached tokens only).`,
    );
  } else if (line.batchEligiblePct > 0 && recommendedModel.batchDiscount === 0) {
    appliedNotes.push(`${recommendedModel.name} has no published Batch API discount.`);
  }
  if (routingSavings > 0.01 && routingTargetModel) {
    appliedNotes.push(
      `Route ${routingEasySharePct}% of straightforward real-time requests to ${routingTargetModel.name}.`,
    );
  }

  let reasonSummary = '';
  const totalSelfServeSavings = Math.max(0, currentBaseCost - afterRoutingCost);
  if (totalSelfServeSavings < 1) {
    reasonSummary = `${currentModel.name} is already cost-efficient for this workload's quality bar and traffic shape.`;
  } else if (recommendedModel.id !== currentModel.id) {
    reasonSummary = `Moving to ${recommendedModel.name}${cachingSavings > 0 ? ' with prefix caching' : ''}${batchSavings > 0 ? ' and batch pricing' : ''} cuts monthly spend by ${Math.round((totalSelfServeSavings / Math.max(0.01, currentBaseCost)) * 100)}%.`;
  } else {
    const levers: string[] = [];
    if (cachingSavings > 0.5) levers.push('prompt caching');
    if (batchSavings > 0.5) levers.push('batch pricing');
    if (routingSavings > 0.5 && routingTargetModel) levers.push(`routing ${routingEasySharePct}% to ${routingTargetModel.name}`);
    reasonSummary = `Stay on ${currentModel.name} and apply ${levers.join(' + ')} to avoid quality risk while cutting spend.`;
  }

  // Top 3 model options for comparison table (always include recommended + top alternatives)
  const topThreeRaw = evaluatedCandidates.slice(0, 3);
  const topOptions: ModelComparisonOption[] = topThreeRaw.map(({ model, evalResult }) => ({
    modelId: model.id,
    modelName: model.name,
    provider: model.provider,
    providerName: model.providerName,
    qualityTier: model.taskTiers[line.taskType],
    monthlyCostAfterLevers: roundUsd(evalResult.afterBatchCost),
    baseMonthlyCost: roundUsd(evalResult.baseCost),
    savingsVsCurrent: roundUsd(Math.max(0, currentBaseCost - evalResult.afterBatchCost)),
    tradeoff: buildTradeoffNote(model, currentModel, line.taskType, evalResult, currentBaseCost),
    isCurrent: model.id === currentModel.id,
    isRecommended: model.id === recommendedModel.id,
  }));

  return {
    lineId: line.id,
    lineName: line.name,
    taskType: line.taskType,
    qualityRequirement: line.qualityRequirement,
    requestsPerMonth: requests,
    avgInputTokens: avgIn,
    avgOutputTokens: avgOut,
    cachedPrefixPct: line.cachedPrefixPct,
    batchEligiblePct: line.batchEligiblePct,
    currentModelId: currentModel.id,
    currentModelName: currentModel.name,
    currentProviderName: currentModel.providerName,
    recommendedModelId: recommendedModel.id,
    recommendedModelName: recommendedModel.name,
    recommendedProviderName: recommendedModel.providerName,
    routingTargetModelId: routingTargetModel?.id ?? null,
    routingTargetModelName: routingTargetModel?.name ?? null,
    routingEasySharePct,
    currentMonthlyCost: roundUsd(currentBaseCost),
    afterDowngradeCost: roundUsd(afterDowngradeCost),
    afterCachingCost: roundUsd(afterCachingCost),
    afterBatchCost: roundUsd(afterBatchCost),
    afterRoutingCost: roundUsd(afterRoutingCost),
    afterMeterlineCost: roundUsd(afterMeterlineCost),
    downgradeSavings: roundUsd(downgradeSavings),
    cachingSavings: roundUsd(cachingSavings),
    batchSavings: roundUsd(batchSavings),
    routingSavings: roundUsd(routingSavings),
    meterlineCommittedSavings: roundUsd(meterlineCommittedSavings),
    totalSelfServeSavings: roundUsd(totalSelfServeSavings),
    totalSavingsWithMeterline: roundUsd(Math.max(0, currentBaseCost - afterMeterlineCost)),
    reasonSummary,
    appliedNotes,
    topOptions,
  };
}

export function runAudit(lines: WorkloadLineInput[]): AuditReportResult {
  const results = lines.map(optimizeWorkloadLine);

  const totalCurrentMonthly = roundUsd(results.reduce((s, l) => s + l.currentMonthlyCost, 0));
  const totalOptimizedMonthly = roundUsd(results.reduce((s, l) => s + l.afterRoutingCost, 0));
  const totalWithMeterlineMonthly = roundUsd(results.reduce((s, l) => s + l.afterMeterlineCost, 0));

  const monthlySavings = roundUsd(Math.max(0, totalCurrentMonthly - totalOptimizedMonthly));
  const monthlySavingsWithMeterline = roundUsd(
    Math.max(0, totalCurrentMonthly - totalWithMeterlineMonthly),
  );
  const annualSavings = roundUsd(monthlySavings * 12);
  const annualSavingsWithMeterline = roundUsd(monthlySavingsWithMeterline * 12);

  const savingsPct =
    totalCurrentMonthly > 0
      ? Math.round((monthlySavingsWithMeterline / totalCurrentMonthly) * 100)
      : 0;

  const downgradeSavingsTotal = roundUsd(results.reduce((s, l) => s + l.downgradeSavings, 0));
  const cachingSavingsTotal = roundUsd(results.reduce((s, l) => s + l.cachingSavings, 0));
  const batchSavingsTotal = roundUsd(results.reduce((s, l) => s + l.batchSavings, 0));
  const routingSavingsTotal = roundUsd(results.reduce((s, l) => s + l.routingSavings, 0));
  const meterlineSavingsTotal = roundUsd(
    results.reduce((s, l) => s + l.meterlineCommittedSavings, 0),
  );

  const totalMonthlyRequests = results.reduce((s, l) => s + l.requestsPerMonth, 0);

  let tierStatus: AuditSummary['tierStatus'] = 'meaningful_savings';
  if (monthlySavingsWithMeterline >= 1000) {
    tierStatus = 'high_savings';
  } else if (monthlySavings < 50 && monthlySavingsWithMeterline < 50) {
    tierStatus = 'already_efficient';
  }

  return {
    schemaVersion: 1,
    lines: results,
    summary: {
      totalCurrentMonthly,
      totalOptimizedMonthly,
      totalWithMeterlineMonthly,
      monthlySavings,
      monthlySavingsWithMeterline,
      annualSavings,
      annualSavingsWithMeterline,
      savingsPct,
      downgradeSavingsTotal,
      cachingSavingsTotal,
      batchSavingsTotal,
      routingSavingsTotal,
      meterlineSavingsTotal,
      lineCount: results.length,
      totalMonthlyRequests,
      tierStatus,
    },
  };
}
