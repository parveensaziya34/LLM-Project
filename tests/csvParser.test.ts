import { describe, expect, it } from 'vitest';
import { parseUsageCsv } from '../src/shared/csvParser.ts';

describe('Extended CSV parser edge cases', () => {
  it('parses Anthropic CSV exports including cache_read and cache_creation tokens', () => {
    const csv = [
      'date,model,uncached_input_tokens,cache_creation_input_tokens,cache_read_input_tokens,output_tokens',
      '2026-12-01,claude-sonnet-5-5,100000,200000,700000,150000',
    ].join('\n');

    const { lines } = parseUsageCsv(csv);
    expect(lines.length).toBe(1);
    expect(lines[0].provider).toBe('anthropic');
    expect(lines[0].modelId).toBe('anthropic-claude-sonnet-5-5');
    // Cached share = 700k / (100k + 200k + 700k) = 70%
    expect(lines[0].cachedPrefixPct).toBe(70);
  });

  it('maps gpt-4o-mini to mid-tier instead of legacy GPT-4o and strips commas from numbers', () => {
    const csv = [
      'date,model,n_requests,n_context_tokens_total,n_generated_tokens_total',
      '2026-12-01,gpt-4o-mini,"1,000","800,000","100,000"',
    ].join('\n');

    const { lines } = parseUsageCsv(csv);
    expect(lines.length).toBe(1);
    expect(lines[0].modelId).toBe('openai-gpt-5-mini');
    expect(lines[0].avgInputTokens).toBe(800);
    expect(lines[0].avgOutputTokens).toBe(100);
  });

  it('rejects header-only or malformed CSV files cleanly', () => {
    expect(() => parseUsageCsv('model,input_tokens,output_tokens')).toThrow();
    expect(() => parseUsageCsv('foo,bar\n1,2')).toThrow();
  });
});
