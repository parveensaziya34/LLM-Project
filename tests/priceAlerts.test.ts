import { describe, expect, it } from 'vitest';
import { runAudit } from '../src/shared/costEngine.ts';
import {
  evaluatePriceChangeAlert,
  formatReportAsMarkdown,
} from '../src/shared/priceAlerts.ts';

const SAMPLE_REPORT = runAudit([
  {
    id: 'line_chat',
    name: 'Support | Bot',
    provider: 'openai',
    modelId: 'openai-gpt-4o',
    requestsPerMonth: 40_000,
    avgInputTokens: 2400,
    avgOutputTokens: 320,
    taskType: 'chat',
    qualityRequirement: 'good_enough',
    cachedPrefixPct: 60,
    batchEligiblePct: 0,
  },
]);

describe('Price-change alert diff engine', () => {
  it('suppresses alerts when rates and model recommendations are unchanged', () => {
    const result = evaluatePriceChangeAlert(SAMPLE_REPORT, { thresholdMonthlyUsd: 25 });
    expect(result.shouldNotify).toBe(false);
    expect(result.monthlySavingsDelta).toBe(0);
    expect(result.changedLines.length).toBe(0);
  });

  it('triggers an alert when monthly savings shift above threshold or recommendation changes', () => {
    const simulatedNewReport = structuredClone(SAMPLE_REPORT);
    simulatedNewReport.lines[0].recommendedModelId = 'google-gemini-2-5-flash-lite';
    simulatedNewReport.lines[0].recommendedModelName = 'Gemini 2.5 Flash-Lite';
    simulatedNewReport.lines[0].afterMeterlineCost = Math.max(
      0,
      simulatedNewReport.lines[0].afterMeterlineCost - 40,
    );
    simulatedNewReport.summary.monthlySavingsWithMeterline += 40;
    simulatedNewReport.summary.annualSavingsWithMeterline += 480;

    const result = evaluatePriceChangeAlert(SAMPLE_REPORT, {
      thresholdMonthlyUsd: 25,
      overrideReport: simulatedNewReport,
    });

    expect(result.shouldNotify).toBe(true);
    expect(result.monthlySavingsDelta).toBe(40);
    expect(result.annualSavingsDelta).toBe(480);
    expect(result.changedLines[0].modelChanged).toBe(true);
  });

  it('formats an audit report as valid Markdown and escapes pipe characters in workload names', () => {
    const md = formatReportAsMarkdown(SAMPLE_REPORT, 'https://tokenaudit.meterline.dev/r/rep_demo1234');
    expect(md).toContain('# TokenAudit LLM Cost Report');
    expect(md).toContain('| Support / Bot |');
    expect(md).toContain('https://tokenaudit.meterline.dev/r/rep_demo1234');
    expect(md).toContain('## Lever Totals (Sequential, Non-Overlapping)');
  });
});
