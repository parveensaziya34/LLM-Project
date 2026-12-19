import { optimizeWorkloadLine, roundUsd, runAudit } from './costEngine.ts';
import type {
  AuditReportResult,
  LineOptimizationResult,
  WorkloadLineInput,
} from './types.ts';

export interface PriceAlertLineDiff {
  lineId: string;
  lineName: string;
  previousRecommendedModelId: string;
  previousRecommendedModelName: string;
  newRecommendedModelId: string;
  newRecommendedModelName: string;
  modelChanged: boolean;
  previousMonthlyOptimizedCost: number;
  newMonthlyOptimizedCost: number;
  monthlyCostDelta: number;
}

export interface PriceAlertEvaluation {
  shouldNotify: boolean;
  reason: string;
  previousAnnualSavings: number;
  newAnnualSavings: number;
  monthlySavingsDelta: number;
  annualSavingsDelta: number;
  changedLines: PriceAlertLineDiff[];
  recomputedReport: AuditReportResult;
}

export const DEFAULT_PRICE_ALERT_THRESHOLD_MONTHLY_USD = 25;

/**
 * Reconstructs workload inputs from a saved PII-free report snapshot so
 * TokenAudit can deterministically re-audit saved reports after rate cuts.
 */
export function extractWorkloadInputsFromReport(
  report: Pick<AuditReportResult, 'lines'>,
): WorkloadLineInput[] {
  return report.lines.map((line: LineOptimizationResult) => ({
    id: line.lineId,
    name: line.lineName,
    provider: 'openai', // Resolved authoritatively from modelId inside costEngine
    modelId: line.currentModelId,
    requestsPerMonth: line.requestsPerMonth,
    avgInputTokens: line.avgInputTokens,
    avgOutputTokens: line.avgOutputTokens,
    taskType: line.taskType,
    qualityRequirement: line.qualityRequirement,
    cachedPrefixPct: line.cachedPrefixPct,
    batchEligiblePct: line.batchEligiblePct,
  }));
}

/**
 * Compares a previously saved audit report against a fresh deterministic
 * audit (or an explicit updated rate-card simulation) and decides whether
 * a price-change alert email should be dispatched.
 */
export function evaluatePriceChangeAlert(
  previousReport: AuditReportResult,
  options?: {
    thresholdMonthlyUsd?: number;
    overrideReport?: AuditReportResult;
  },
): PriceAlertEvaluation {
  const threshold = Math.max(0, options?.thresholdMonthlyUsd ?? DEFAULT_PRICE_ALERT_THRESHOLD_MONTHLY_USD);
  const recomputedReport =
    options?.overrideReport ?? runAudit(extractWorkloadInputsFromReport(previousReport));

  const previousById = new Map(previousReport.lines.map((l) => [l.lineId, l]));
  const changedLines: PriceAlertLineDiff[] = [];

  for (const nextLine of recomputedReport.lines) {
    const prevLine = previousById.get(nextLine.lineId);
    if (!prevLine) continue;

    const modelChanged = prevLine.recommendedModelId !== nextLine.recommendedModelId;
    const costDelta = roundUsd(prevLine.afterMeterlineCost - nextLine.afterMeterlineCost);

    if (modelChanged || Math.abs(costDelta) >= 1) {
      changedLines.push({
        lineId: nextLine.lineId,
        lineName: nextLine.lineName,
        previousRecommendedModelId: prevLine.recommendedModelId,
        previousRecommendedModelName: prevLine.recommendedModelName,
        newRecommendedModelId: nextLine.recommendedModelId,
        newRecommendedModelName: nextLine.recommendedModelName,
        modelChanged,
        previousMonthlyOptimizedCost: prevLine.afterMeterlineCost,
        newMonthlyOptimizedCost: nextLine.afterMeterlineCost,
        monthlyCostDelta: costDelta,
      });
    }
  }

  const monthlySavingsDelta = roundUsd(
    recomputedReport.summary.monthlySavingsWithMeterline -
      previousReport.summary.monthlySavingsWithMeterline,
  );
  const annualSavingsDelta = roundUsd(monthlySavingsDelta * 12);
  const hasModelSwitch = changedLines.some((c) => c.modelChanged);
  const meetsSavingsThreshold = Math.abs(monthlySavingsDelta) >= threshold;
  const shouldNotify = meetsSavingsThreshold || hasModelSwitch;

  let reason = 'No material pricing or model-tier change detected since this report was generated.';
  if (hasModelSwitch && meetsSavingsThreshold) {
    reason = `New recommended model available and monthly savings changed by $${Math.abs(monthlySavingsDelta).toFixed(2)}/mo.`;
  } else if (hasModelSwitch) {
    reason = 'A newer or lower-cost eligible model now outperforms the previous recommendation.';
  } else if (meetsSavingsThreshold) {
    reason = `Monthly savings shifted by $${Math.abs(monthlySavingsDelta).toFixed(2)}/mo (threshold: $${threshold.toFixed(2)}/mo).`;
  }

  return {
    shouldNotify,
    reason,
    previousAnnualSavings: previousReport.summary.annualSavingsWithMeterline,
    newAnnualSavings: recomputedReport.summary.annualSavingsWithMeterline,
    monthlySavingsDelta,
    annualSavingsDelta,
    changedLines,
    recomputedReport,
  };
}

/**
 * Formats an audit report as clean Markdown suitable for pasting into
 * GitHub PRs, Notion docs, or Slack engineering reviews.
 */
export function formatReportAsMarkdown(report: AuditReportResult, shareUrl?: string | null): string {
  const { summary, lines } = report;
  const header = [
    '# TokenAudit LLM Cost Report',
    '',
    `- **Current monthly spend:** $${summary.totalCurrentMonthly.toLocaleString('en-US')}/mo`,
    `- **Optimised self-serve spend:** $${summary.totalOptimizedMonthly.toLocaleString('en-US')}/mo`,
    `- **With Meterline (20% committed):** $${summary.totalWithMeterlineMonthly.toLocaleString('en-US')}/mo`,
    `- **Projected annual savings:** $${summary.annualSavingsWithMeterline.toLocaleString('en-US')}/yr (${summary.savingsPct}%)`,
  ];

  if (shareUrl) {
    header.push(`- **Public report link:** ${shareUrl}`);
  }

  const rows = [
    '',
    '## Workload Breakdown',
    '',
    '| Workload | Current Model | Current / mo | Recommended | Optimised / mo | Saved / mo |',
    '| --- | --- | ---: | --- | ---: | ---: |',
    ...lines.map((l) => {
      const safeName = l.lineName.replaceAll('|', '/');
      return `| ${safeName} | ${l.currentModelName} | $${l.currentMonthlyCost.toLocaleString('en-US')} | ${l.recommendedModelName} | $${l.afterMeterlineCost.toLocaleString('en-US')} | $${l.totalSavingsWithMeterline.toLocaleString('en-US')} |`;
    }),
    '',
    '## Lever Totals (Sequential, Non-Overlapping)',
    '',
    `- Model downgrade: $${summary.downgradeSavingsTotal.toLocaleString('en-US')}/mo`,
    `- Prompt caching: $${summary.cachingSavingsTotal.toLocaleString('en-US')}/mo`,
    `- Async batch pricing: $${summary.batchSavingsTotal.toLocaleString('en-US')}/mo`,
    `- Hybrid routing: $${summary.routingSavingsTotal.toLocaleString('en-US')}/mo`,
    `- Meterline committed capacity (20%): $${summary.meterlineSavingsTotal.toLocaleString('en-US')}/mo`,
  ];

  return [...header, ...rows].join('\n');
}

/**
 * Helper used in tests and dry-run simulations to compute a single line delta
 * without mutating the global rate card.
 */
export function reAuditLine(line: WorkloadLineInput): LineOptimizationResult {
  return optimizeWorkloadLine(line);
}
