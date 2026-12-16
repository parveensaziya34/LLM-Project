import type { AuditSummary } from '../shared/types.ts';

interface LeverChartProps {
  summary: AuditSummary;
}

function fmtUsd(n: number): string {
  return `$${n.toLocaleString('en-US', {
    minimumFractionDigits: n < 100 ? 2 : 0,
    maximumFractionDigits: n < 100 ? 2 : 0,
  })}`;
}

export function LeverChart({ summary }: LeverChartProps) {
  const levers = [
    {
      id: 'downgrade',
      label: '01. Model Downgrade',
      detail: 'Cheaper model meeting task quality floor',
      amount: summary.downgradeSavingsTotal,
      colorClass: 'bg-teal-700 dark:bg-teal-500',
      swatchClass: 'bg-teal-700 dark:bg-teal-500',
    },
    {
      id: 'caching',
      label: '02. Prompt Caching',
      detail: '90% hit rate on repeated prefix of target model',
      amount: summary.cachingSavingsTotal,
      colorClass: 'bg-teal-500 dark:bg-teal-400',
      swatchClass: 'bg-teal-500 dark:bg-teal-400',
    },
    {
      id: 'batch',
      label: '03. Batch Pricing',
      detail: '50% async discount on uncached batchable traffic',
      amount: summary.batchSavingsTotal,
      colorClass: 'bg-cyan-600 dark:bg-cyan-500',
      swatchClass: 'bg-cyan-600 dark:bg-cyan-500',
    },
    {
      id: 'routing',
      label: '04. Hybrid Complexity Routing',
      detail: 'Easy real-time traffic routed to small model',
      amount: summary.routingSavingsTotal,
      colorClass: 'bg-sky-600 dark:bg-sky-500',
      swatchClass: 'bg-sky-600 dark:bg-sky-500',
    },
    {
      id: 'meterline',
      label: '05. Meterline Committed Capacity',
      detail: 'Flat 20% discount applied on remaining spend',
      amount: summary.meterlineSavingsTotal,
      colorClass: 'bg-slate-800 dark:bg-slate-400',
      swatchClass: 'bg-slate-800 dark:bg-slate-400',
    },
  ];

  const totalCurrent = Math.max(0.01, summary.totalCurrentMonthly);
  const totalSaved = Math.max(0.01, summary.monthlySavingsWithMeterline);
  const maxLever = Math.max(1, ...levers.map((l) => l.amount));

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs p-6 sm:p-7 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
        <div>
          <h3 className="text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-100">
            Savings Contribution by Lever (Monthly)
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
            Applied sequentially 01 → 05 so levers never double-count overlapping tokens.
          </p>
        </div>
        <div className="text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300">
          {fmtUsd(summary.totalCurrentMonthly)}/mo → {fmtUsd(summary.totalWithMeterlineMonthly)}/mo
        </div>
      </div>

      {/* Stacked Proportional Waterfall Bar */}
      <div className="space-y-2.5">
        <div
          className="h-9 w-full rounded-xl bg-slate-100 dark:bg-slate-800 overflow-hidden flex border border-slate-200 dark:border-slate-700"
          role="img"
          aria-label={`Monthly spend waterfall: ${fmtUsd(summary.totalWithMeterlineMonthly)} remaining spend and ${fmtUsd(summary.monthlySavingsWithMeterline)} total monthly savings`}
        >
          <div
            style={{
              width: `${Math.max(5, Math.round((summary.totalWithMeterlineMonthly / totalCurrent) * 100))}%`,
            }}
            className="bg-slate-300 dark:bg-slate-700 h-full transition-all duration-200 flex items-center justify-center text-[11px] font-mono font-semibold text-slate-700 dark:text-slate-100 truncate px-2"
            title={`Remaining Spend: ${fmtUsd(summary.totalWithMeterlineMonthly)}/mo`}
          >
            {Math.round((summary.totalWithMeterlineMonthly / totalCurrent) * 100) >= 14 &&
              `${fmtUsd(summary.totalWithMeterlineMonthly)}`}
          </div>
          {levers.map((lever) => {
            const pct = (lever.amount / totalCurrent) * 100;
            if (pct <= 0.4) return null;
            return (
              <div
                key={lever.id}
                style={{ width: `${pct}%` }}
                className={`${lever.colorClass} h-full border-l border-white/40 dark:border-slate-950/50 transition-all duration-200`}
                title={`${lever.label}: -${fmtUsd(lever.amount)}/mo`}
              />
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
          <span>
            Remaining spend:{' '}
            <strong className="text-slate-800 dark:text-slate-200 font-mono tabular-nums">
              {fmtUsd(summary.totalWithMeterlineMonthly)}/mo
            </strong>
          </span>
          <span>
            Total recovered:{' '}
            <strong className="text-teal-800 dark:text-teal-400 font-mono tabular-nums">
              -{fmtUsd(summary.monthlySavingsWithMeterline)}/mo ({summary.savingsPct}%)
            </strong>
          </span>
        </div>
      </div>

      {/* Per-Lever Horizontal Bars */}
      <div className="space-y-4 pt-3 border-t border-slate-100 dark:border-slate-800">
        {levers.map((lever) => {
          const widthPct = lever.amount > 0 ? Math.max(2, Math.round((lever.amount / maxLever) * 100)) : 0;
          const shareOfSavings =
            summary.monthlySavingsWithMeterline > 0
              ? Math.round((lever.amount / totalSaved) * 100)
              : 0;
          return (
            <div key={lever.id} className="grid grid-cols-1 md:grid-cols-12 items-center gap-2 md:gap-4">
              <div className="md:col-span-5 flex items-start gap-2.5">
                <span className={`mt-1.5 w-2.5 h-2.5 rounded-xs shrink-0 ${lever.swatchClass}`} aria-hidden="true" />
                <div>
                  <div className="text-sm font-medium text-slate-900 dark:text-slate-100">{lever.label}</div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">{lever.detail}</div>
                </div>
              </div>
              <div className="md:col-span-4 h-3 bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
                <div
                  className={`h-full rounded-full ${lever.colorClass} transition-all duration-200`}
                  style={{ width: `${widthPct}%` }}
                />
              </div>
              <div className="md:col-span-3 flex items-center justify-between md:justify-end gap-3 font-mono text-sm tabular-nums">
                <span className="text-xs text-slate-400 dark:text-slate-500">{shareOfSavings}% of total</span>
                <span className="font-semibold text-slate-900 dark:text-slate-100 min-w-[72px] text-right">
                  {lever.amount > 0 ? `-${fmtUsd(lever.amount)}` : '$0'}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
