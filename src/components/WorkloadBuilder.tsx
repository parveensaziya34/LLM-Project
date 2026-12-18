import { ArrowRight, Copy, Plus, RotateCcw, Trash2 } from 'lucide-react';
import { optimizeWorkloadLine } from '../shared/costEngine.ts';
import { getModelsForProvider, PROVIDERS, TASK_TYPE_LABELS } from '../shared/models.ts';
import type { ProviderId, QualityRequirement, TaskType, WorkloadLineInput } from '../shared/types.ts';

interface WorkloadBuilderProps {
  lines: WorkloadLineInput[];
  reviewBanner: string | null;
  onChangeLines: (next: WorkloadLineInput[]) => void;
  onResetSample: () => void;
  onCalculate: () => void;
}

const QUALITY_OPTIONS: Array<{ value: QualityRequirement; label: string }> = [
  { value: 'must_stay_frontier', label: 'Must stay frontier' },
  { value: 'good_enough', label: 'Good enough is fine' },
  { value: 'cheapest_that_works', label: 'Cheapest that works' },
];

function fmtUsd(value: number): string {
  return `$${value.toLocaleString('en-US', {
    minimumFractionDigits: value < 100 ? 2 : 0,
    maximumFractionDigits: value < 100 ? 2 : 0,
  })}`;
}

export function WorkloadBuilder({
  lines,
  reviewBanner,
  onChangeLines,
  onResetSample,
  onCalculate,
}: WorkloadBuilderProps) {
  function updateLine(id: string, patch: Partial<WorkloadLineInput>) {
    onChangeLines(
      lines.map((line) => {
        if (line.id !== id) return line;
        const next = { ...line, ...patch };
        if (next.inferredFields) {
          const editedKeys = Object.keys(patch);
          next.inferredFields = next.inferredFields.filter((f) => !editedKeys.includes(f));
        }
        return next;
      }),
    );
  }

  function handleProviderChange(line: WorkloadLineInput, nextProvider: ProviderId) {
    const providerModels = getModelsForProvider(nextProvider);
    const fallbackModel = providerModels[0];
    updateLine(line.id, {
      provider: nextProvider,
      modelId: fallbackModel ? fallbackModel.id : line.modelId,
    });
  }

  function addLine() {
    if (lines.length >= 15) return;
    const nextLine: WorkloadLineInput = {
      id: `line_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: `Workload ${lines.length + 1}`,
      provider: 'openai',
      modelId: 'openai-gpt-5',
      requestsPerMonth: 50_000,
      avgInputTokens: 1500,
      avgOutputTokens: 300,
      taskType: 'chat',
      qualityRequirement: 'good_enough',
      cachedPrefixPct: 25,
      batchEligiblePct: 0,
    };
    onChangeLines([...lines, nextLine]);
  }

  function duplicateLine(line: WorkloadLineInput) {
    if (lines.length >= 15) return;
    onChangeLines([
      ...lines,
      {
        ...line,
        id: `line_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        name: `${line.name} (Copy)`,
      },
    ]);
  }

  function removeLine(id: string) {
    if (lines.length <= 1) return;
    onChangeLines(lines.filter((l) => l.id !== id));
  }

  function renderFieldLabel(line: WorkloadLineInput, fieldKey: string, text: string, htmlFor: string) {
    const isInferred = line.inferredFields?.includes(fieldKey);
    return (
      <label
        htmlFor={htmlFor}
        className="flex items-center justify-between gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
      >
        <span>{text}</span>
        {isInferred && <span className="text-[11px] font-medium text-teal-800 dark:text-teal-400">Inferred</span>}
      </label>
    );
  }

  const lineEstimates = lines.map((l) => optimizeWorkloadLine(l));
  const totalCurrentLive = lineEstimates.reduce((acc, r) => acc + r.currentMonthlyCost, 0);

  return (
    <section id="workload-builder" aria-labelledby="builder-heading" className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h2 id="builder-heading" className="text-xl font-bold text-slate-900 dark:text-slate-100">
            02. Configure workload lines ({lines.length})
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Split each job separately so caching, 24h batching, and model routing are calculated accurately.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onResetSample}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            Load Sample Stack
          </button>
          <button
            type="button"
            onClick={addLine}
            disabled={lines.length >= 15}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            Add Workload Line
          </button>
        </div>
      </div>

      {reviewBanner && (
        <div
          role="status"
          className="rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/80 dark:bg-teal-950/50 px-4 py-3 text-sm text-teal-950 dark:text-teal-200"
        >
          {reviewBanner}
        </div>
      )}

      <div className="space-y-4">
        {lines.map((line, index) => {
          const providerModels = getModelsForProvider(line.provider);
          const est = lineEstimates[index];
          return (
            <div
              key={line.id}
              className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden"
            >
              {/* Line Header Strip */}
              <div className="px-5 sm:px-6 py-3.5 bg-slate-50/70 dark:bg-slate-800/40 border-b border-slate-200/80 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <span className="text-xs font-mono font-semibold text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <label htmlFor={`name-${line.id}`} className="sr-only">
                    Workload name
                  </label>
                  <input
                    id={`name-${line.id}`}
                    type="text"
                    maxLength={80}
                    value={line.name}
                    onChange={(e) => updateLine(line.id, { name: e.target.value })}
                    className="w-full max-w-md font-semibold text-base text-slate-900 dark:text-slate-100 bg-transparent border-b border-transparent hover:border-slate-300 dark:hover:border-slate-600 focus:border-teal-700 dark:focus:border-teal-400 focus:outline-none py-0.5 transition-colors"
                    placeholder="e.g., Support Chat Assistant"
                  />
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                  <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    Current:{' '}
                    <span className="font-semibold text-slate-900 dark:text-slate-100">
                      {fmtUsd(est.currentMonthlyCost)}/mo
                    </span>
                    {est.totalSavingsWithMeterline >= 1 && (
                      <>
                        <span className="mx-1.5 text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
                        <span className="text-teal-800 dark:text-teal-400 font-semibold">
                          -{fmtUsd(est.totalSavingsWithMeterline)}/mo est.
                        </span>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => duplicateLine(line)}
                      disabled={lines.length >= 15}
                      aria-label={`Duplicate ${line.name}`}
                      className="p-2 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white rounded-lg hover:bg-slate-200/60 dark:hover:bg-slate-700 transition-colors cursor-pointer"
                    >
                      <Copy className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeLine(line.id)}
                      disabled={lines.length <= 1}
                      aria-label={`Remove ${line.name}`}
                      className="p-2 text-slate-500 dark:text-slate-400 hover:text-rose-700 dark:hover:text-rose-400 disabled:opacity-30 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>

              <div className="p-5 sm:p-6 space-y-5">
                {/* Row 1: Provider, Model, Task, Quality */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <div>
                    {renderFieldLabel(line, 'provider', 'Current Provider', `provider-${line.id}`)}
                    <select
                      id={`provider-${line.id}`}
                      value={line.provider}
                      onChange={(e) => handleProviderChange(line, e.target.value as ProviderId)}
                      className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100 focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                    >
                      {PROVIDERS.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    {renderFieldLabel(line, 'modelId', 'Current Model', `model-${line.id}`)}
                    <select
                      id={`model-${line.id}`}
                      value={line.modelId}
                      onChange={(e) => updateLine(line.id, { modelId: e.target.value })}
                      className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100 focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                    >
                      {providerModels.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.name} (${m.inputPricePer1M} / ${m.outputPricePer1M})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    {renderFieldLabel(line, 'taskType', 'Task Type', `task-${line.id}`)}
                    <select
                      id={`task-${line.id}`}
                      value={line.taskType}
                      onChange={(e) => updateLine(line.id, { taskType: e.target.value as TaskType })}
                      className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100 focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                    >
                      {Object.entries(TASK_TYPE_LABELS).map(([val, label]) => (
                        <option key={val} value={val}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    {renderFieldLabel(line, 'qualityRequirement', 'Quality Requirement', `quality-${line.id}`)}
                    <select
                      id={`quality-${line.id}`}
                      value={line.qualityRequirement}
                      onChange={(e) =>
                        updateLine(line.id, { qualityRequirement: e.target.value as QualityRequirement })
                      }
                      className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm text-slate-900 dark:text-slate-100 focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                    >
                      {QUALITY_OPTIONS.map((q) => (
                        <option key={q.value} value={q.value}>
                          {q.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Row 2: Volume, Token Averages, Caching %, Batch % */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                  <div>
                    {renderFieldLabel(line, 'requestsPerMonth', 'Requests / month', `req-${line.id}`)}
                    <input
                      id={`req-${line.id}`}
                      type="number"
                      min={1}
                      max={10000000000}
                      value={line.requestsPerMonth}
                      onChange={(e) =>
                        updateLine(line.id, {
                          requestsPerMonth: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                      className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                    />
                  </div>

                  <div>
                    {renderFieldLabel(line, 'avgInputTokens', 'Avg input tokens', `in-${line.id}`)}
                    <input
                      id={`in-${line.id}`}
                      type="number"
                      min={1}
                      max={1000000}
                      value={line.avgInputTokens}
                      onChange={(e) =>
                        updateLine(line.id, {
                          avgInputTokens: Math.max(1, Number(e.target.value) || 1),
                        })
                      }
                      className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                    />
                  </div>

                  <div>
                    {renderFieldLabel(line, 'avgOutputTokens', 'Avg output tokens', `out-${line.id}`)}
                    <input
                      id={`out-${line.id}`}
                      type="number"
                      min={1}
                      max={200000}
                      value={line.avgOutputTokens}
                      onChange={(e) =>
                        updateLine(line.id, {
                          avgOutputTokens: Math.max(1, Number(e.target.value) || 1),
                        })
                      }
                      className="w-full h-10 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 text-sm font-mono tabular-nums text-slate-900 dark:text-slate-100 focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-700/15"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      <label htmlFor={`cache-${line.id}`}>
                        Repeated prefix
                        {line.inferredFields?.includes('cachedPrefixPct') && (
                          <span className="ml-1.5 text-[11px] text-teal-800 dark:text-teal-400">Inferred</span>
                        )}
                      </label>
                      <span className="font-mono tabular-nums font-semibold text-teal-800 dark:text-teal-400">
                        {line.cachedPrefixPct}%
                      </span>
                    </div>
                    <input
                      id={`cache-${line.id}`}
                      type="range"
                      min={0}
                      max={95}
                      step={5}
                      value={line.cachedPrefixPct}
                      onChange={(e) => updateLine(line.id, { cachedPrefixPct: Number(e.target.value) })}
                      className="w-full h-10 accent-teal-700 dark:accent-teal-400 cursor-pointer"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                      <label htmlFor={`batch-${line.id}`}>
                        Can wait 24h (Batch)
                        {line.inferredFields?.includes('batchEligiblePct') && (
                          <span className="ml-1.5 text-[11px] text-teal-800 dark:text-teal-400">Inferred</span>
                        )}
                      </label>
                      <span className="font-mono tabular-nums font-semibold text-teal-800 dark:text-teal-400">
                        {line.batchEligiblePct}%
                      </span>
                    </div>
                    <input
                      id={`batch-${line.id}`}
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      value={line.batchEligiblePct}
                      onChange={(e) => updateLine(line.id, { batchEligiblePct: Number(e.target.value) })}
                      className="w-full h-10 accent-teal-700 dark:accent-teal-400 cursor-pointer"
                    />
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Action Footer Bar */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="text-xs text-slate-600 dark:text-slate-400">
          Live estimated baseline:{' '}
          <span className="font-mono font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
            {fmtUsd(totalCurrentLive)}/mo
          </span>
          <span className="mx-2 text-slate-300 dark:text-slate-600" aria-hidden="true">·</span>
          <span>Inputs persist automatically in your browser.</span>
        </div>
        <button
          type="button"
          onClick={onCalculate}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold rounded-lg bg-teal-700 dark:bg-teal-500 text-white dark:text-slate-950 hover:bg-teal-800 dark:hover:bg-teal-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          Calculate Savings &amp; Breakdown
          <ArrowRight className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>
    </section>
  );
}
