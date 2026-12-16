import { describe, expect, it } from 'vitest';
import { optimizeWorkloadLine, runAudit } from '../src/shared/costEngine.ts';
import { parseUsageCsv } from '../src/shared/csvParser.ts';
import { MODEL_CATALOG, PROVIDERS } from '../src/shared/models.ts';

describe('Model catalog coverage', () => {
  it('covers at least 6 providers each with flagship, mid, and smallest models', () => {
    expect(PROVIDERS.length).toBeGreaterThanOrEqual(6);
    for (const p of PROVIDERS) {
      const models = MODEL_CATALOG.filter((m) => m.provider === p.id);
      expect(models.some((m) => m.sizeTier === 'flagship')).toBe(true);
      expect(models.some((m) => m.sizeTier === 'mid')).toBe(true);
      expect(models.some((m) => m.sizeTier === 'smallest')).toBe(true);
    }
  });
});

describe('Deterministic cost engine & non-double-counting', () => {
  it('maintains strict additive lever identity across downgrade, cache, batch, and routing', () => {
    const line = optimizeWorkloadLine({
      id: 'l1',
      name: 'Support Bot',
      provider: 'openai',
      modelId: 'openai-gpt-4o',
      requestsPerMonth: 40_000,
      avgInputTokens: 2400,
      avgOutputTokens: 320,
      taskType: 'chat',
      qualityRequirement: 'good_enough',
      cachedPrefixPct: 60,
      batchEligiblePct: 20,
    });

    const leverSum =
      line.downgradeSavings + line.cachingSavings + line.batchSavings + line.routingSavings;
    expect(Math.abs(line.currentMonthlyCost - leverSum - line.afterRoutingCost)).toBeLessThanOrEqual(0.05);
    expect(line.afterMeterlineCost).toBeCloseTo(line.afterRoutingCost * 0.8, 1);
    expect(line.topOptions.length).toBe(3);
  });

  it('respects provider minimum cache prefix thresholds', () => {
    const shortPrefix = optimizeWorkloadLine({
      id: 'l2',
      name: 'Short Code Helper',
      provider: 'openai',
      modelId: 'openai-gpt-5',
      requestsPerMonth: 100_000,
      avgInputTokens: 400,
      avgOutputTokens: 120,
      taskType: 'code_generation',
      qualityRequirement: 'must_stay_frontier',
      cachedPrefixPct: 50, // 200 tokens < 1024 minimum
      batchEligiblePct: 0,
    });

    expect(shortPrefix.cachingSavings).toBe(0);
    expect(shortPrefix.appliedNotes.some((n) => n.includes('threshold'))).toBe(true);
  });

  it('never recommends ineligible 3B edge models for code_generation or agentic tasks', () => {
    const codeAudit = optimizeWorkloadLine({
      id: 'l3',
      name: 'Code Agent',
      provider: 'anthropic',
      modelId: 'anthropic-claude-opus-5-5',
      requestsPerMonth: 20_000,
      avgInputTokens: 3000,
      avgOutputTokens: 700,
      taskType: 'code_generation',
      qualityRequirement: 'cheapest_that_works',
      cachedPrefixPct: 50,
      batchEligiblePct: 0,
    });

    expect(codeAudit.recommendedModelId).not.toBe('mistral-ministral-3b');
    expect(codeAudit.recommendedModelId).not.toBe('together-llama-3-2-3b');
  });

  it('honestly detects an already-efficient workload under $50/mo savings', () => {
    const leanReport = runAudit([
      {
        id: 'l4',
        name: 'Lean Classifier',
        provider: 'together',
        modelId: 'together-llama-3-2-3b',
        requestsPerMonth: 100_000,
        avgInputTokens: 300,
        avgOutputTokens: 30,
        taskType: 'classification',
        qualityRequirement: 'cheapest_that_works',
        cachedPrefixPct: 0,
        batchEligiblePct: 0,
      },
    ]);

    expect(leanReport.summary.tierStatus).toBe('already_efficient');
    expect(leanReport.summary.monthlySavingsWithMeterline).toBeLessThan(50);
  });

  it('flags high_savings when monthly recoverable spend exceeds $1,000/mo', () => {
    const highReport = runAudit([
      {
        id: 'l5',
        name: 'Heavy Opus Agent',
        provider: 'anthropic',
        modelId: 'anthropic-claude-opus-5-5',
        requestsPerMonth: 200_000,
        avgInputTokens: 3000,
        avgOutputTokens: 600,
        taskType: 'classification',
        qualityRequirement: 'good_enough',
        cachedPrefixPct: 60,
        batchEligiblePct: 100,
      },
    ]);

    expect(highReport.summary.tierStatus).toBe('high_savings');
    expect(highReport.summary.monthlySavingsWithMeterline).toBeGreaterThanOrEqual(1000);
  });
});

describe('Deterministic CSV usage parser', () => {
  it('parses OpenAI usage CSV exports into workload lines', () => {
    const csv = [
      'date,model,n_requests,n_context_tokens_total,n_generated_tokens_total',
      '2026-12-01,gpt-4o,1000,1500000,300000',
      '2026-12-02,gpt-4o,1000,1500000,300000',
    ].join('\n');

    const result = parseUsageCsv(csv);
    expect(result.lines.length).toBe(1);
    expect(result.lines[0].modelId).toBe('openai-gpt-4o');
    expect(result.lines[0].avgInputTokens).toBe(1500);
    expect(result.lines[0].avgOutputTokens).toBe(300);
    // Scaled from 2 days to 30 days (15x)
    expect(result.lines[0].requestsPerMonth).toBe(30_000);
  });
});
