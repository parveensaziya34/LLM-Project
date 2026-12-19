import { ArrowLeft, Check, Copy, ExternalLink, FileText, Mail, PhoneCall, Share2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { saveLeadCapture } from '../lib/firebase.ts';
import { TASK_TYPE_LABELS } from '../shared/models.ts';
import { formatReportAsMarkdown } from '../shared/priceAlerts.ts';
import type { AuditReportResult, SpendBand } from '../shared/types.ts';
import { LeverChart } from './LeverChart.tsx';
import { ThemeToggle, type ThemeMode } from './ThemeToggle.tsx';

interface ResultsViewProps {
  report: AuditReportResult;
  savedReportId: string | null;
  isPublicView: boolean;
  theme: ThemeMode;
  onChangeTheme: (next: ThemeMode) => void;
  onEnsurePublicReport: () => Promise<string>;
  onBackToEditor: () => void;
}

function fmtUsd(value: number, forceDecimals = false): string {
  const decimals = forceDecimals || value < 100 ? 2 : 0;
  return `$${value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

const TIER_TEXT: Record<string, string> = {
  frontier: 'Frontier',
  balanced: 'Balanced',
  economy: 'Economy',
  ineligible: 'Ineligible',
};

const SPEND_BANDS: Array<{ value: SpendBand; label: string }> = [
  { value: 'unspecified', label: 'Select monthly LLM spend (optional)' },
  { value: 'under_500', label: 'Under $500 / mo' },
  { value: '500_2500', label: '$500 – $2,500 / mo' },
  { value: '2500_10000', label: '$2,500 – $10,000 / mo' },
  { value: '10000_50000', label: '$10,000 – $50,000 / mo' },
  { value: 'over_50000', label: '$50,000+ / mo' },
];

export function ResultsView({
  report,
  savedReportId,
  isPublicView,
  theme,
  onChangeTheme,
  onEnsurePublicReport,
  onBackToEditor,
}: ResultsViewProps) {
  const { summary, lines } = report;
  const isHighSavings = summary.monthlySavingsWithMeterline >= 1000;
  const isAlreadyLean = summary.tierStatus === 'already_efficient';

  const [shareUrl, setShareUrl] = useState<string | null>(
    savedReportId ? `${window.location.origin}/r/${savedReportId}` : null,
  );
  const [isCreatingLink, setIsCreatingLink] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [copiedMarkdown, setCopiedMarkdown] = useState(false);

  const [email, setEmail] = useState('');
  const [companyName, setCompanyName] = useState('');
  const [role, setRole] = useState('');
  const [spendBand, setSpendBand] = useState<SpendBand>('unspecified');
  const [wantsPriceAlerts, setWantsPriceAlerts] = useState(isAlreadyLean);
  const [wantsMeterlineCall, setWantsMeterlineCall] = useState(isHighSavings);
  const [isSubmittingLead, setIsSubmittingLead] = useState(false);
  const [leadStatus, setLeadStatus] = useState<{
    type: 'success' | 'error';
    text: string;
    reportUrl?: string;
  } | null>(null);

  const leadSectionRef = useRef<HTMLDivElement | null>(null);
  const emailInputRef = useRef<HTMLInputElement | null>(null);

  async function handleCopyShareLink() {
    setIsCreatingLink(true);
    try {
      const id = savedReportId || (await onEnsurePublicReport());
      const url = `${window.location.origin}/r/${id}`;
      setShareUrl(url);
      await navigator.clipboard.writeText(url);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      setLeadStatus({
        type: 'error',
        text: 'Could not generate a shareable link right now. Please try again.',
      });
    } finally {
      setIsCreatingLink(false);
    }
  }

  async function handleCopyMarkdown() {
    try {
      const md = formatReportAsMarkdown(report, shareUrl);
      await navigator.clipboard.writeText(md);
      setCopiedMarkdown(true);
      setTimeout(() => setCopiedMarkdown(false), 2500);
    } catch {
      setLeadStatus({
        type: 'error',
        text: 'Clipboard access blocked. Copy the report URL or select the table text directly.',
      });
    }
  }

  async function handleShareOnX() {
    setIsCreatingLink(true);
    try {
      const id = savedReportId || (await onEnsurePublicReport());
      const url = `${window.location.origin}/r/${id}`;
      setShareUrl(url);
      const tweetText =
        summary.annualSavingsWithMeterline >= 600
          ? `Just ran our LLM stack through TokenAudit by Meterline — found ${fmtUsd(summary.annualSavingsWithMeterline)}/yr (${summary.savingsPct}%) in savings across model routing, caching, and batching.`
          : `Checked our LLM API spend with TokenAudit by Meterline — stack is already lean.`;
      window.location.assign(
        `https://twitter.com/intent/tweet?text=${encodeURIComponent(tweetText)}&url=${encodeURIComponent(url)}`,
      );
    } finally {
      setIsCreatingLink(false);
    }
  }

  function jumpToLeadForm(enableCall: boolean) {
    if (enableCall) setWantsMeterlineCall(true);
    leadSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    setTimeout(() => emailInputRef.current?.focus(), 300);
  }

  async function handleLeadSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmedEmail = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setLeadStatus({ type: 'error', text: 'Please enter a valid work or personal email address.' });
      return;
    }

    setIsSubmittingLead(true);
    setLeadStatus(null);

    try {
      const reportId = savedReportId || (await onEnsurePublicReport());
      const url = `${window.location.origin}/r/${reportId}`;
      setShareUrl(url);

      await saveLeadCapture({
        reportId,
        email: trimmedEmail,
        companyName: companyName.trim() || undefined,
        role: role.trim() || undefined,
        monthlySpendBand: spendBand,
        estimatedAnnualSavings: summary.annualSavingsWithMeterline,
        wantsPriceAlerts,
        wantsMeterlineCall,
      });

      const notifyRes = await fetch('/api/leads/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: trimmedEmail,
          reportId,
          companyName: companyName.trim(),
          annualSavings: summary.annualSavingsWithMeterline,
          monthlySavings: summary.monthlySavingsWithMeterline,
          wantsPriceAlerts,
          wantsMeterlineCall,
        }),
      });

      const notifyData = (await notifyRes.json()) as {
        ok?: boolean;
        emailStatus?: string;
        error?: string;
      };

      if (!notifyRes.ok) {
        setLeadStatus({
          type: 'error',
          text: notifyData.error || 'Report saved, but email notification hit a rate limit.',
        });
        return;
      }

      const emailNote =
        notifyData.emailStatus === 'sent'
          ? `We sent the report link to ${trimmedEmail}.`
          : `Report saved for ${trimmedEmail}. Your public link is ready below.`;

      setLeadStatus({
        type: 'success',
        text: `${emailNote}${wantsMeterlineCall ? ' A Meterline engineer will follow up shortly.' : ''}`,
        reportUrl: url,
      });
    } catch (err) {
      setLeadStatus({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to save your report right now.',
      });
    } finally {
      setIsSubmittingLead(false);
    }
  }

  return (
    <div className="space-y-8">
      {/* Top Action Strip */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onBackToEditor}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            {isPublicView ? 'Run Your Own Audit' : 'Edit Workload Inputs'}
          </button>
          {isPublicView && (
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Public snapshot · Email &amp; company name excluded
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <ThemeToggle theme={theme} onChange={onChangeTheme} />
          <button
            type="button"
            onClick={handleCopyMarkdown}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedMarkdown ? (
              <>
                <Check className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                Copied Markdown
              </>
            ) : (
              <>
                <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                Copy Markdown
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleCopyShareLink}
            disabled={isCreatingLink}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copiedLink ? (
              <>
                <Check className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" aria-hidden="true" />
                Copied Share Link
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                {isCreatingLink ? 'Creating Link...' : 'Copy Public Link'}
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleShareOnX}
            disabled={isCreatingLink}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white dark:text-slate-950 bg-slate-900 dark:bg-teal-500 hover:bg-slate-800 dark:hover:bg-teal-400 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
            Share Result
          </button>
        </div>
      </div>

      {/* Share URL Callout when generated */}
      {shareUrl && (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-medium text-slate-700 dark:text-slate-300 shrink-0">Public Report URL:</span>
            <a href={shareUrl} className="font-mono text-teal-800 dark:text-teal-400 hover:underline truncate">
              {shareUrl}
            </a>
          </div>
          <a
            href={`/api/og/${savedReportId || 'default'}.png`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white shrink-0"
          >
            Preview OG Share Card
            <ExternalLink className="w-3 h-3" aria-hidden="true" />
          </a>
        </div>
      )}

      {/* Screenshot-Worthy Executive Summary Banner */}
      <section
        aria-label="Headline cost summary"
        className="bg-slate-950 dark:bg-slate-900 border border-slate-900 dark:border-slate-800 text-white rounded-2xl p-6 sm:p-9 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center"
      >
        <div className="lg:col-span-7 space-y-3">
          <div className="text-xs font-medium text-teal-300">
            TokenAudit Spend Analysis · {summary.lineCount} Workload{summary.lineCount === 1 ? '' : 's'} ·{' '}
            {summary.totalMonthlyRequests.toLocaleString('en-US')} req/mo
          </div>
          <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
            <h1 className="text-4xl sm:text-6xl font-extrabold font-mono tabular-nums tracking-tight text-teal-400">
              {fmtUsd(summary.annualSavingsWithMeterline)}
              <span className="text-xl sm:text-2xl font-semibold text-teal-300">/yr</span>
            </h1>
            <div className="text-sm font-mono tabular-nums text-slate-300">
              {summary.savingsPct}% potential reduction
            </div>
          </div>
          <p className="text-sm text-slate-300 max-w-xl leading-relaxed">
            {isAlreadyLean
              ? `Your current setup (${fmtUsd(summary.totalCurrentMonthly)}/mo) is already tightly tuned. We found ${fmtUsd(summary.monthlySavingsWithMeterline, true)}/mo in incremental adjustments.`
              : `Lowering monthly spend from ${fmtUsd(summary.totalCurrentMonthly)} to ${fmtUsd(summary.totalOptimizedMonthly)} self-serve — and ${fmtUsd(summary.totalWithMeterlineMonthly)} with Meterline's 20% committed-capacity rate.`}
          </p>
        </div>

        <div className="lg:col-span-5 divide-y divide-white/10 border border-white/10 rounded-xl bg-white/[0.03] px-5">
          <div className="py-3.5 flex items-center justify-between gap-4">
            <span className="text-xs text-slate-300">Current Monthly Spend</span>
            <span className="text-lg font-bold font-mono tabular-nums text-white">
              {fmtUsd(summary.totalCurrentMonthly)}/mo
            </span>
          </div>
          <div className="py-3.5 flex items-center justify-between gap-4">
            <span className="text-xs text-slate-300">Optimised Self-Serve</span>
            <span className="text-lg font-bold font-mono tabular-nums text-slate-100">
              {fmtUsd(summary.totalOptimizedMonthly)}/mo
            </span>
          </div>
          <div className="py-3.5 flex items-center justify-between gap-4">
            <span className="text-xs text-teal-300 font-medium">With Meterline (20% off)</span>
            <span className="text-lg font-bold font-mono tabular-nums text-teal-400">
              {fmtUsd(summary.totalWithMeterlineMonthly)}/mo
            </span>
          </div>
        </div>
      </section>

      {/* Conditional Tier Callout */}
      {isHighSavings && (
        <section className="bg-teal-900 dark:bg-teal-950 border border-teal-800 text-white rounded-2xl p-6 sm:p-7 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-1.5 max-w-2xl">
            <div className="text-xs font-medium text-teal-200">
              High-Savings Workload · {fmtUsd(summary.monthlySavingsWithMeterline)}/mo Recoverable
            </div>
            <h2 className="text-xl font-bold text-white" style={{ textWrap: 'balance' }}>
              Capture {fmtUsd(summary.annualSavingsWithMeterline)}/year with Meterline&apos;s routing gateway
            </h2>
            <p className="text-sm text-teal-50/90 leading-relaxed">
              Route simple requests automatically, enforce prefix caching across providers, and layer a flat 20% committed-capacity discount ({fmtUsd(summary.meterlineSavingsTotal)}/mo extra savings) without rewriting your app.
            </p>
          </div>
          <div className="shrink-0">
            <button
              type="button"
              onClick={() => jumpToLeadForm(true)}
              className="inline-flex items-center gap-2 px-5 py-3 text-sm font-semibold rounded-lg bg-white text-slate-950 hover:bg-teal-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <PhoneCall className="w-4 h-4 text-teal-800" aria-hidden="true" />
              Book Meterline Optimization Call
            </button>
          </div>
        </section>
      )}

      {isAlreadyLean && (
        <section className="bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1 max-w-2xl">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Your LLM stack is already lean
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              We only found {fmtUsd(summary.monthlySavingsWithMeterline, true)}/mo in savings ({fmtUsd(summary.monthlySavings, true)}/mo before committed capacity). You&apos;re already running cost-efficient tiers—we won&apos;t fabricate savings.
            </p>
          </div>
          <button
            type="button"
            onClick={() => jumpToLeadForm(false)}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Mail className="w-3.5 h-3.5" aria-hidden="true" />
            Tell me when prices drop
          </button>
        </section>
      )}

      {/* Lever Contribution Chart */}
      <LeverChart summary={summary} />

      {/* Per-Line Breakdown & Top 3 Model Comparisons */}
      <section aria-labelledby="lines-breakdown-heading" className="space-y-5">
        <div>
          <h2 id="lines-breakdown-heading" className="text-lg font-bold text-slate-900 dark:text-slate-100">
            Per-Workload Breakdown &amp; Top 3 Alternatives
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Exact model change, optimization reasoning, and top quality-eligible alternatives for each workload line.
          </p>
        </div>

        <div className="space-y-5">
          {lines.map((line, index) => (
            <article
              key={line.lineId}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden"
            >
              {/* Line Summary Header */}
              <div className="px-6 py-5 bg-slate-50/70 dark:bg-slate-800/40 border-b border-slate-200/80 dark:border-slate-800 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="space-y-1">
                  <div className="flex items-center gap-2.5">
                    <span className="text-xs font-mono font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                      {String(index + 1).padStart(2, '0')}
                    </span>
                    <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{line.lineName}</h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                    <span>{TASK_TYPE_LABELS[line.taskType]}</span>
                    <span aria-hidden="true">·</span>
                    <span>{line.requestsPerMonth.toLocaleString('en-US')} req/mo</span>
                    <span aria-hidden="true">·</span>
                    <span>
                      {line.avgInputTokens.toLocaleString('en-US')} in / {line.avgOutputTokens.toLocaleString('en-US')} out tok
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{line.cachedPrefixPct}% prefix</span>
                    <span aria-hidden="true">·</span>
                    <span>{line.batchEligiblePct}% batchable</span>
                  </div>
                </div>

                {/* Before -> After Price Transition */}
                <div className="flex flex-wrap items-center gap-4 sm:gap-6 shrink-0">
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Current ({line.currentModelName})
                    </div>
                    <div className="text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-slate-100">
                      {fmtUsd(line.currentMonthlyCost)}/mo
                    </div>
                  </div>
                  <div className="text-slate-400 dark:text-slate-500 text-sm" aria-hidden="true">→</div>
                  <div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">
                      Recommended ({line.recommendedModelName})
                    </div>
                    <div className="text-lg font-bold font-mono tabular-nums text-teal-800 dark:text-teal-400">
                      {fmtUsd(line.afterMeterlineCost)}/mo
                    </div>
                  </div>
                  <div className="pl-4 border-l border-slate-200 dark:border-slate-700">
                    <div className="text-[11px] text-slate-500 dark:text-slate-400">Total Saved</div>
                    <div className="text-lg font-bold font-mono tabular-nums text-teal-700 dark:text-teal-400">
                      -{fmtUsd(line.totalSavingsWithMeterline)}/mo
                    </div>
                  </div>
                </div>
              </div>

              <div className="p-6 space-y-5">
                {/* Reason & Lever Notes */}
                <div className="space-y-2">
                  <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{line.reasonSummary}</p>
                  <ul className="grid grid-cols-1 md:grid-cols-2 gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                    {line.appliedNotes.map((note, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="text-teal-700 dark:text-teal-400 font-bold" aria-hidden="true">•</span>
                        <span>{note}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Top 3 Model Options Table */}
                <div className="overflow-x-auto pt-2 border-t border-slate-100 dark:border-slate-800">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                        <th className="py-2.5 pr-4 font-medium">Top Model Options</th>
                        <th className="py-2.5 px-3 font-medium">Quality Tier</th>
                        <th className="py-2.5 px-3 font-medium text-right">Optimised / mo</th>
                        <th className="py-2.5 px-3 font-medium text-right">Savings vs Current</th>
                        <th className="py-2.5 pl-4 font-medium">Trade-off</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {line.topOptions.map((opt) => (
                        <tr
                          key={opt.modelId}
                          className={opt.isRecommended ? 'bg-teal-50/60 dark:bg-teal-950/35' : ''}
                        >
                          <td className="py-2.5 pr-4 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                            {opt.modelName}
                            <span className="ml-1.5 text-slate-500 dark:text-slate-400 font-normal">
                              ({opt.providerName})
                            </span>
                            {opt.isRecommended && (
                              <span className="ml-2 text-[11px] font-semibold text-teal-800 dark:text-teal-400">
                                Recommended
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-slate-700 dark:text-slate-300 whitespace-nowrap">
                            {TIER_TEXT[opt.qualityTier]}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                            {fmtUsd(opt.monthlyCostAfterLevers, true)}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono tabular-nums text-teal-800 dark:text-teal-400 whitespace-nowrap">
                            {opt.savingsVsCurrent > 0 ? `-${fmtUsd(opt.savingsVsCurrent, true)}` : '$0.00'}
                          </td>
                          <td className="py-2.5 pl-4 text-slate-600 dark:text-slate-300 min-w-[240px]">
                            {opt.tradeoff}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Post-Results Lead Capture & Report Email */}
      {!isPublicView && (
        <section
          ref={leadSectionRef}
          aria-labelledby="save-report-heading"
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs p-6 sm:p-8"
        >
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5 space-y-3">
              <h2 id="save-report-heading" className="text-lg font-bold text-slate-900 dark:text-slate-100">
                {isAlreadyLean
                  ? 'Get notified when provider prices drop'
                  : 'Save & email this cost audit'}
              </h2>
              <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                {isAlreadyLean
                  ? 'Receive an automatic alert if OpenAI, Anthropic, Gemini, Mistral, DeepSeek, or Together cuts rates on your workload stack.'
                  : 'Send a copy of this report with a permanent public share link (stripped of your email and company name) for your engineering review.'}
              </p>
              {isHighSavings && (
                <p className="text-xs text-teal-900 dark:text-teal-200 bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 rounded-lg px-3.5 py-2.5">
                  Because your audit surfaced {fmtUsd(summary.monthlySavingsWithMeterline)}/mo in savings, you qualify for Meterline&apos;s 20% committed-capacity rate card and managed routing onboarding.
                </p>
              )}
            </div>

            <form onSubmit={handleLeadSubmit} className="lg:col-span-7 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="lead-email" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Work or personal email *
                  </label>
                  <input
                    ref={emailInputRef}
                    id="lead-email"
                    type="email"
                    required
                    maxLength={254}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="alex@company.com"
                    className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100 focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                  />
                </div>

                <div>
                  <label htmlFor="lead-company" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Company (optional · never shown publicly)
                  </label>
                  <input
                    id="lead-company"
                    type="text"
                    maxLength={120}
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder="Acme AI"
                    className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100 focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                  />
                </div>

                <div>
                  <label htmlFor="lead-role" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Role (optional)
                  </label>
                  <input
                    id="lead-role"
                    type="text"
                    maxLength={80}
                    value={role}
                    onChange={(e) => setRole(e.target.value)}
                    placeholder="Staff Engineer / CTO"
                    className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100 focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                  />
                </div>

                <div>
                  <label htmlFor="lead-spend-band" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Monthly LLM spend band (optional)
                  </label>
                  <select
                    id="lead-spend-band"
                    value={spendBand}
                    onChange={(e) => setSpendBand(e.target.value as SpendBand)}
                    className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100 focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                  >
                    {SPEND_BANDS.map((b) => (
                      <option key={b.value} value={b.value}>
                        {b.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-2 pt-1">
                <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={wantsPriceAlerts}
                    onChange={(e) => setWantsPriceAlerts(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 accent-teal-700 dark:accent-teal-400"
                  />
                  <span>Tell me when provider prices drop for my stack</span>
                </label>

                <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={wantsMeterlineCall}
                    onChange={(e) => setWantsMeterlineCall(e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 dark:border-slate-700 accent-teal-700 dark:accent-teal-400"
                  />
                  <span>
                    Offer me a 15-minute call with Meterline to evaluate committed capacity &amp; routing
                  </span>
                </label>
              </div>

              {leadStatus && (
                <div
                  role="status"
                  className={`rounded-lg border px-4 py-3 text-xs ${
                    leadStatus.type === 'success'
                      ? 'bg-teal-50 dark:bg-teal-950/50 border-teal-200 dark:border-teal-800 text-teal-950 dark:text-teal-200'
                      : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200'
                  }`}
                >
                  <div>{leadStatus.text}</div>
                  {leadStatus.reportUrl && (
                    <a
                      href={leadStatus.reportUrl}
                      className="inline-block mt-1.5 font-mono font-semibold text-teal-800 dark:text-teal-400 underline"
                    >
                      {leadStatus.reportUrl}
                    </a>
                  )}
                </div>
              )}

              <div className="flex justify-end pt-1">
                <button
                  type="submit"
                  disabled={isSubmittingLead}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-slate-900 dark:bg-teal-500 text-white dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-teal-400 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Mail className="w-4 h-4" aria-hidden="true" />
                  {isSubmittingLead ? 'Saving Report...' : 'Save & Email Report'}
                </button>
              </div>
            </form>
          </div>
        </section>
      )}
    </div>
  );
}
