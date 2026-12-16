import { Resvg } from '@resvg/resvg-js';
import type { PublicSavedReport } from '../shared/types.ts';

function escapeXml(str: string): string {
  return str
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function formatMoney(val: number): string {
  if (val >= 1000) {
    return `$${Math.round(val).toLocaleString('en-US')}`;
  }
  return `$${val.toFixed(0)}`;
}

export function renderOgPng(report: PublicSavedReport | null): Buffer {
  const hasReport = Boolean(report && report.summary);
  const annualSavings = hasReport ? report!.summary.annualSavingsWithMeterline : 48240;
  const currentMonthly = hasReport ? report!.summary.totalCurrentMonthly : 6200;
  const optimizedMonthly = hasReport ? report!.summary.totalWithMeterlineMonthly : 2180;
  const savingsPct = hasReport ? report!.summary.savingsPct : 65;
  const lineCount = hasReport ? report!.summary.lineCount : 2;
  const topLine = hasReport && report!.lines[0]
    ? `${report!.lines[0].currentModelName} -> ${report!.lines[0].recommendedModelName}`
    : 'GPT-4o -> GPT-5 nano + Caching + Batch';

  const heroValue = hasReport
    ? annualSavings >= 600
      ? `${formatMoney(annualSavings)}/yr`
      : 'Already Lean'
    : 'Save up to 78%';

  const subHeadline = hasReport
    ? annualSavings >= 600
      ? `Potential annual LLM API savings (${savingsPct}% reduction across ${lineCount} workload${lineCount === 1 ? '' : 's'})`
      : `Audited ${lineCount} workload${lineCount === 1 ? '' : 's'} — minimal waste detected`
    : 'Free LLM Spend Audit across 6 providers, caching, batching, and routing';

  const currentBarW = 540;
  const optRatio = currentMonthly > 0 ? Math.max(0.08, Math.min(1, optimizedMonthly / currentMonthly)) : 0.35;
  const optBarW = Math.round(currentBarW * optRatio);

  const svg = `<svg width="1200" height="630" viewBox="0 0 1200 630" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0F172A"/>
      <stop offset="100%" stop-color="#0B1324"/>
    </linearGradient>
    <linearGradient id="accent" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#14B8A6"/>
      <stop offset="100%" stop-color="#0D9488"/>
    </linearGradient>
  </defs>

  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect x="44" y="44" width="1112" height="542" rx="16" fill="#131C31" stroke="#24324D" stroke-width="2"/>

  <!-- Top Brand Row -->
  <text x="88" y="106" fill="#F8FAFC" font-family="sans-serif" font-size="30" font-weight="700">TokenAudit</text>
  <text x="266" y="106" fill="#94A3B8" font-family="sans-serif" font-size="22" font-weight="500">by Meterline</text>
  <text x="1112" y="106" text-anchor="end" fill="#5EEAD4" font-family="monospace" font-size="20" font-weight="600">DETERMINISTIC SPEND AUDIT</text>

  <line x1="88" y1="136" x2="1112" y2="136" stroke="#24324D" stroke-width="1.5"/>

  <!-- Headline Savings Figure -->
  <text x="88" y="255" fill="#5EEAD4" font-family="sans-serif" font-size="96" font-weight="800">${escapeXml(heroValue)}</text>
  <text x="88" y="308" fill="#CBD5E1" font-family="sans-serif" font-size="26" font-weight="500">${escapeXml(subHeadline)}</text>

  <!-- Spend Comparison Bars -->
  <text x="88" y="388" fill="#94A3B8" font-family="sans-serif" font-size="20" font-weight="600">Current Monthly Spend</text>
  <rect x="340" y="366" width="${currentBarW}" height="32" rx="6" fill="#334155"/>
  <text x="902" y="389" fill="#F8FAFC" font-family="monospace" font-size="24" font-weight="700">${escapeXml(formatMoney(currentMonthly))}/mo</text>

  <text x="88" y="444" fill="#5EEAD4" font-family="sans-serif" font-size="20" font-weight="600">Optimized + Meterline</text>
  <rect x="340" y="422" width="${optBarW}" height="32" rx="6" fill="url(#accent)"/>
  <text x="${340 + optBarW + 22}" y="445" fill="#5EEAD4" font-family="monospace" font-size="24" font-weight="700">${escapeXml(formatMoney(optimizedMonthly))}/mo</text>

  <!-- Footer Highlight -->
  <line x1="88" y1="496" x2="1112" y2="496" stroke="#24324D" stroke-width="1.5"/>
  <text x="88" y="542" fill="#94A3B8" font-family="monospace" font-size="20">${escapeXml(topLine)}</text>
  <text x="1112" y="542" text-anchor="end" fill="#E2E8F0" font-family="sans-serif" font-size="20" font-weight="600">Audit your LLM bill free</text>
</svg>`;

  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: 1200 },
  });
  return Buffer.from(resvg.render().asPng());
}
