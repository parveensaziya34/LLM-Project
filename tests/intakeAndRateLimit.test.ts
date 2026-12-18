import { describe, expect, it } from 'vitest';
import { buildEmbedScript } from '../src/server/embedScript.ts';
import { validateParsedWorkloadLines } from '../src/server/intakeValidator.ts';
import { renderOgPng } from '../src/server/ogRenderer.ts';
import { DailySpendCapTracker, SlidingWindowRateLimiter } from '../src/server/rateLimiter.ts';

describe('Intake schema validator', () => {
  it('validates and clamps AI-parsed workload lines safely', () => {
    const validated = validateParsedWorkloadLines([
      {
        name: 'Support Bot',
        modelId: 'openai-gpt-4o',
        requestsPerMonth: 40000,
        avgInputTokens: 2400,
        avgOutputTokens: 300,
        taskType: 'chat',
        qualityRequirement: 'good_enough',
        cachedPrefixPct: 140, // out of range -> clamped to 100
        batchEligiblePct: -5, // out of range -> clamped to 0
        inferredFields: ['avgInputTokens'],
      },
    ]);

    expect(validated.length).toBe(1);
    expect(validated[0].cachedPrefixPct).toBe(100);
    expect(validated[0].batchEligiblePct).toBe(0);
    expect(validated[0].provider).toBe('openai');
  });

  it('rejects empty or non-array payloads', () => {
    expect(() => validateParsedWorkloadLines([])).toThrow();
    expect(() => validateParsedWorkloadLines(null)).toThrow();
  });
});

describe('Abuse protection: rate limiter and $5/day LLM spend cap', () => {
  it('enforces sliding window limits per IP', () => {
    const limiter = new SlidingWindowRateLimiter(2, 60_000);
    expect(limiter.check('1.2.3.4', 1000).allowed).toBe(true);
    expect(limiter.check('1.2.3.4', 2000).allowed).toBe(true);
    const third = limiter.check('1.2.3.4', 3000);
    expect(third.allowed).toBe(false);
    expect(third.retryAfterSeconds).toBeGreaterThan(0);
    // Different IP stays allowed
    expect(limiter.check('5.6.7.8', 3000).allowed).toBe(true);
  });

  it('blocks calls once the $5/day spend cap is reached', () => {
    const cap = new DailySpendCapTracker(0.01, 2500);
    expect(cap.canSpend(0.004).allowed).toBe(true);
    cap.recordCall(1000, 1000);
    cap.recordCall(1000, 1000);
    cap.recordCall(1000, 1000);
    expect(cap.canSpend(0.004).allowed).toBe(false);
  });
});

describe('Dynamic OG PNG renderer', () => {
  it('renders a valid PNG buffer for default and report cards', () => {
    const png = renderOgPng(null);
    expect(png.subarray(0, 4).toString('hex')).toBe('89504e47');
    expect(png.length).toBeGreaterThan(5000);
  });
});

describe('Embeddable blogger widget script', () => {
  it('generates a valid iframe loader scoped to the normalized app origin', () => {
    const js = buildEmbedScript('https://tokenaudit.meterline.dev/');
    expect(js).toContain('"https://tokenaudit.meterline.dev"');
    expect(js).toContain('tokenaudit-widget');
    expect(js).toContain('tokenaudit:resize');
    expect(js).toContain('/?embed=1');
  });
});
