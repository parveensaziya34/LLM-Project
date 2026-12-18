import { ArrowRight } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { EmbedWidget } from './components/EmbedWidget.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { MethodologySection } from './components/MethodologySection.tsx';
import { PlainEnglishIntake } from './components/PlainEnglishIntake.tsx';
import { ResultsView } from './components/ResultsView.tsx';
import { ThemeToggle, type ThemeMode } from './components/ThemeToggle.tsx';
import { WorkloadBuilder } from './components/WorkloadBuilder.tsx';
import { loadPublicReport, savePublicReport } from './lib/firebase.ts';
import { runAudit } from './shared/costEngine.ts';
import type { AuditReportResult, WorkloadLineInput } from './shared/types.ts';

const STORAGE_KEY = 'tokenaudit_workload_v1';
const THEME_STORAGE_KEY = 'tokenaudit_theme_v1';

const DEFAULT_SAMPLE_LINES: WorkloadLineInput[] = [
  {
    id: 'sample_support_chat',
    name: 'Customer Support Chat',
    provider: 'openai',
    modelId: 'openai-gpt-4o',
    requestsPerMonth: 40_000,
    avgInputTokens: 2400,
    avgOutputTokens: 320,
    taskType: 'chat',
    qualityRequirement: 'good_enough',
    cachedPrefixPct: 65,
    batchEligiblePct: 0,
  },
  {
    id: 'sample_ticket_tagging',
    name: 'Nightly Ticket Classification',
    provider: 'openai',
    modelId: 'openai-gpt-4o',
    requestsPerMonth: 200_000,
    avgInputTokens: 500,
    avgOutputTokens: 45,
    taskType: 'classification',
    qualityRequirement: 'cheapest_that_works',
    cachedPrefixPct: 30,
    batchEligiblePct: 100,
  },
];

function loadInitialLines(): WorkloadLineInput[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SAMPLE_LINES;
    const parsed = JSON.parse(raw) as unknown;
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed as WorkloadLineInput[];
    }
  } catch {
    // Ignore storage read errors
  }
  return DEFAULT_SAMPLE_LINES;
}

function loadInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_STORAGE_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
    if (window.matchMedia?.('(prefers-color-scheme: dark)').matches) return 'dark';
  } catch {
    // Ignore
  }
  return 'light';
}

function getRouteReportId(): string | null {
  const match = window.location.pathname.match(/^\/r\/([a-zA-Z0-9_-]{8,64})$/);
  return match ? match[1] : null;
}

function fmtUsd(value: number): string {
  return `$${value.toLocaleString('en-US', {
    minimumFractionDigits: value < 100 ? 2 : 0,
    maximumFractionDigits: value < 100 ? 2 : 0,
  })}`;
}

function TokenAuditApp() {
  const [theme, setTheme] = useState<ThemeMode>(loadInitialTheme);
  const [routeReportId, setRouteReportId] = useState<string | null>(() => getRouteReportId());
  const [lines, setLines] = useState<WorkloadLineInput[]>(loadInitialLines);
  const [reviewBanner, setReviewBanner] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'builder' | 'results'>('builder');
  const [activeReport, setActiveReport] = useState<AuditReportResult | null>(null);
  const [savedReportId, setSavedReportId] = useState<string | null>(null);
  const [publicLoading, setPublicLoading] = useState<boolean>(() => Boolean(getRouteReportId()));
  const [publicError, setPublicError] = useState<string | null>(null);

  const livePreview = useMemo(() => runAudit(lines), [lines]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(lines));
    } catch {
      // Ignore quota errors
    }
  }, [lines]);

  useEffect(() => {
    if (!routeReportId) {
      setPublicLoading(false);
      return;
    }

    let cancelled = false;
    setPublicLoading(true);
    setPublicError(null);

    loadPublicReport(routeReportId)
      .then((report) => {
        if (cancelled) return;
        if (!report) {
          setPublicError('This shared report could not be found or has expired.');
        } else {
          setActiveReport({ schemaVersion: 1, lines: report.lines, summary: report.summary });
          setSavedReportId(report.reportId);
          setViewMode('results');
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPublicError('Unable to load this shared report right now.');
        }
      })
      .finally(() => {
        if (!cancelled) setPublicLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [routeReportId]);

  function handleLinesExtracted(
    extracted: WorkloadLineInput[],
    _source: 'ai' | 'csv',
    note?: string,
  ) {
    setLines(extracted);
    setReviewBanner(note ?? 'Review extracted workload fields below before calculating savings.');
    setViewMode('builder');
    setSavedReportId(null);
    setTimeout(() => {
      document.getElementById('workload-builder')?.scrollIntoView({ behavior: 'smooth' });
    }, 80);
  }

  function handleCalculate() {
    const result = runAudit(lines);
    setActiveReport(result);
    setSavedReportId(null);
    setViewMode('results');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleEnsurePublicReport(): Promise<string> {
    if (savedReportId) return savedReportId;
    if (!activeReport) {
      throw new Error('No report calculated yet.');
    }
    const newId = await savePublicReport(activeReport);
    setSavedReportId(newId);
    return newId;
  }

  function handleBackToEditor() {
    if (routeReportId) {
      window.history.pushState({}, '', '/');
      setRouteReportId(null);
      setPublicError(null);
    }
    setViewMode('builder');
  }

  const currentBarWidth = 100;
  const optBarWidth =
    livePreview.summary.totalCurrentMonthly > 0
      ? Math.max(
          8,
          Math.round(
            (livePreview.summary.totalWithMeterlineMonthly / livePreview.summary.totalCurrentMonthly) * 100,
          ),
        )
      : 35;

  return (
    <div id="top" className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:px-4 focus:py-2 focus:rounded-lg focus:bg-slate-900 focus:text-white focus:text-xs focus:font-semibold"
      >
        Skip to main content
      </a>
      {/* Strict 3-zone Top Bar Contract */}
      <header className="bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          <a
            href="/"
            onClick={(e) => {
              if (routeReportId || viewMode === 'results') {
                e.preventDefault();
                handleBackToEditor();
              }
            }}
            className="text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
          >
            TokenAudit
          </a>

          <nav
            aria-label="Primary"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-400"
          >
            <a
              href="#workload-builder"
              onClick={() => {
                if (viewMode === 'results') handleBackToEditor();
              }}
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Calculator
            </a>
            <a
              href="#methodology"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Methodology
            </a>
            <a
              href="#model-tiers"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Model Tiers
            </a>
            <a
              href="#for-teams"
              className="hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Meterline
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => {
                if (viewMode === 'results') {
                  handleBackToEditor();
                } else {
                  handleCalculate();
                }
              }}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-teal-500 text-white dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-teal-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {viewMode === 'results' ? 'New Audit' : 'Calculate Savings'}
            </button>
          </div>
        </div>
      </header>

      {/* Architectural Hero Band on Builder View */}
      {!publicLoading && !publicError && viewMode === 'builder' && (
        <section className="bg-white dark:bg-slate-900 bg-architectural-grid border-b border-slate-200 dark:border-slate-800">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-14 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            {/* Left: Editorial Value Proposition + Workspace Theme Switcher */}
            <div className="lg:col-span-7 flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs font-medium text-teal-800 dark:text-teal-400">
                    TokenAudit by Meterline · Free LLM API Cost Optimizer
                  </div>
                  <ThemeToggle theme={theme} onChange={setTheme} />
                </div>
                <h1
                  className="text-3xl sm:text-5xl font-extrabold tracking-tight text-slate-900 dark:text-white leading-[1.08]"
                  style={{ textWrap: 'balance' }}
                >
                  Find out what your LLM API bill should actually cost.
                </h1>
                <p className="text-base text-slate-600 dark:text-slate-300 leading-relaxed max-w-xl">
                  Most teams pick one frontier model at launch and never revisit it. Audit your workload across 6 providers, prompt caching, batch pricing, and hybrid routing — zero login required.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-x-6 gap-y-3 pt-2 border-t border-slate-200/80 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
                <div>
                  <span className="font-mono font-bold text-slate-900 dark:text-white text-sm">6</span> providers covered
                </div>
                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                <div>
                  <span className="font-mono font-bold text-slate-900 dark:text-white text-sm">19</span> active models
                </div>
                <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">·</span>
                <div>
                  <span className="font-mono font-bold text-slate-900 dark:text-white text-sm">5</span> non-overlapping levers
                </div>
              </div>
            </div>

            {/* Right: Live Architectural Preview Card */}
            <div className="lg:col-span-5 flex">
              <div className="w-full bg-slate-950 dark:bg-slate-950 border border-slate-900 dark:border-slate-800 text-white rounded-2xl p-6 flex flex-col justify-between space-y-5">
                <div className="space-y-1">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span>Live Stack Preview</span>
                    <span className="font-mono tabular-nums">{livePreview.summary.lineCount} lines</span>
                  </div>
                  <div className="text-3xl sm:text-4xl font-extrabold font-mono tabular-nums text-teal-400 pt-1">
                    {fmtUsd(livePreview.summary.annualSavingsWithMeterline)}
                    <span className="text-base font-medium text-teal-300">/yr saved</span>
                  </div>
                  <div className="text-xs text-slate-300 font-mono tabular-nums">
                    {livePreview.summary.savingsPct}% reduction ·{' '}
                    {fmtUsd(livePreview.summary.monthlySavingsWithMeterline)}/mo
                  </div>
                </div>

                {/* Before vs After Proportional Bars */}
                <div className="space-y-3 pt-2 border-t border-white/10">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-300">Current monthly</span>
                      <span className="font-mono font-semibold tabular-nums">
                        {fmtUsd(livePreview.summary.totalCurrentMonthly)}/mo
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-white/10 overflow-hidden">
                      <div className="h-full bg-slate-400 rounded-full" style={{ width: `${currentBarWidth}%` }} />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-teal-300">Optimised + Meterline</span>
                      <span className="font-mono font-semibold tabular-nums text-teal-400">
                        {fmtUsd(livePreview.summary.totalWithMeterlineMonthly)}/mo
                      </span>
                    </div>
                    <div className="h-2.5 w-full rounded-full bg-white/10 overflow-hidden">
                      <div
                        className="h-full bg-teal-400 rounded-full transition-all duration-200"
                        style={{ width: `${optBarWidth}%` }}
                      />
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={handleCalculate}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold rounded-lg bg-teal-400 text-slate-950 hover:bg-teal-300 transition-colors whitespace-nowrap cursor-pointer"
                >
                  Inspect Full Breakdown
                  <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          </div>
        </section>
      )}

      <main id="main-content" className="flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-10">
        {publicLoading ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-10 text-center space-y-3">
            <div className="text-sm font-medium text-slate-700 dark:text-slate-300">
              Loading shared cost report...
            </div>
          </div>
        ) : publicError ? (
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-8 max-w-lg mx-auto text-center space-y-4">
            <h1 className="text-lg font-semibold text-slate-900 dark:text-slate-100">Report not available</h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">{publicError}</p>
            <button
              type="button"
              onClick={handleBackToEditor}
              className="px-5 py-2.5 text-sm font-semibold rounded-lg bg-slate-900 dark:bg-teal-500 text-white dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-teal-400 transition-colors cursor-pointer"
            >
              Audit Your Stack
            </button>
          </div>
        ) : viewMode === 'results' && activeReport ? (
          <ResultsView
            report={activeReport}
            savedReportId={savedReportId}
            isPublicView={Boolean(routeReportId)}
            theme={theme}
            onChangeTheme={setTheme}
            onEnsurePublicReport={handleEnsurePublicReport}
            onBackToEditor={handleBackToEditor}
          />
        ) : (
          <>
            <PlainEnglishIntake
              onLinesExtracted={handleLinesExtracted}
              onJumpToManual={() =>
                document.getElementById('workload-builder')?.scrollIntoView({ behavior: 'smooth' })
              }
            />

            <WorkloadBuilder
              lines={lines}
              reviewBanner={reviewBanner}
              onChangeLines={(next) => {
                setLines(next);
                setReviewBanner(null);
              }}
              onResetSample={() => {
                setLines(DEFAULT_SAMPLE_LINES);
                setReviewBanner(
                  'Loaded sample workload: 40k GPT-4o support chats + 200k nightly ticket classifications.',
                );
              }}
              onCalculate={handleCalculate}
            />
          </>
        )}

        <MethodologySection />
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 mt-12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <div>TokenAudit by Meterline · Deterministic LLM spend analysis</div>
          <div className="flex flex-wrap items-center gap-4">
            <a href="#methodology" className="hover:text-slate-900 dark:hover:text-white">
              Methodology
            </a>
            <a href="#model-tiers" className="hover:text-slate-900 dark:hover:text-white">
              Model Rate Card
            </a>
            <a href="#for-teams" className="hover:text-slate-900 dark:hover:text-white">
              Meterline
            </a>
            <ThemeToggle theme={theme} onChange={setTheme} />
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  const params = new URLSearchParams(window.location.search);
  const isEmbed = params.get('embed') === '1';
  const embedTheme = params.get('theme');

  useEffect(() => {
    if (isEmbed && (embedTheme === 'dark' || embedTheme === 'light')) {
      document.documentElement.classList.toggle('dark', embedTheme === 'dark');
    }
  }, [isEmbed, embedTheme]);

  return (
    <ErrorBoundary>
      {isEmbed ? <EmbedWidget /> : <TokenAuditApp />}
    </ErrorBoundary>
  );
}
