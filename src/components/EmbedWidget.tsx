import { ArrowUpRight } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { optimizeWorkloadLine } from '../shared/costEngine.ts';
import { getModelsForProvider, PROVIDERS, TASK_TYPE_LABELS } from '../shared/models.ts';
import type { ProviderId, TaskType, WorkloadLineInput } from '../shared/types.ts';

function fmtUsd(value: number): string {
  return `$${value.toLocaleString('en-US', {
    minimumFractionDigits: value < 100 ? 2 : 0,
    maximumFractionDigits: value < 100 ? 2 : 0,
  })}`;
}

export function EmbedWidget() {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [provider, setProvider] = useState<ProviderId>('openai');
  const [modelId, setModelId] = useState('openai-gpt-4o');
  const [taskType, setTaskType] = useState<TaskType>('chat');
  const [requestsPerMonth, setRequestsPerMonth] = useState(50_000);
  const [cachedPrefixPct, setCachedPrefixPct] = useState(50);

  const models = useMemo(() => getModelsForProvider(provider), [provider]);

  const result = useMemo(() => {
    const line: WorkloadLineInput = {
      id: 'embed_line',
      name: 'Embedded Workload',
      provider,
      modelId,
      requestsPerMonth,
      avgInputTokens: taskType === 'classification' ? 500 : 2000,
      avgOutputTokens: taskType === 'classification' ? 50 : 350,
      taskType,
      qualityRequirement: 'good_enough',
      cachedPrefixPct,
      batchEligiblePct: taskType === 'classification' || taskType === 'summarisation' ? 50 : 0,
    };
    return optimizeWorkloadLine(line);
  }, [provider, modelId, taskType, requestsPerMonth, cachedPrefixPct]);

  useEffect(() => {
    const postHeight = () => {
      if (!rootRef.current || window.parent === window) return;
      const height = rootRef.current.getBoundingClientRect().height + 16;
      window.parent.postMessage({ type: 'tokenaudit:resize', height }, '*');
    };
    postHeight();
    window.addEventListener('resize', postHeight);
    return () => window.removeEventListener('resize', postHeight);
  }, [result]);

  function handleProviderChange(next: ProviderId) {
    setProvider(next);
    const first = getModelsForProvider(next)[0];
    if (first) setModelId(first.id);
  }

  return (
    <div ref={rootRef} className="min-h-screen bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 p-4 sm:p-5">
      <div className="max-w-xl mx-auto space-y-4">
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
          <div>
            <h1 className="text-sm font-bold text-slate-900 dark:text-white">
              LLM API Cost Calculator
            </h1>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Powered by TokenAudit by Meterline
            </p>
          </div>
          <a
            href="/"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-teal-500 text-white dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-teal-400 transition-colors whitespace-nowrap shrink-0"
          >
            Full Audit
            <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
          </a>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="embed-provider" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Provider
            </label>
            <select
              id="embed-provider"
              value={provider}
              onChange={(e) => handleProviderChange(e.target.value as ProviderId)}
              className="w-full h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-900 dark:text-slate-100"
            >
              {PROVIDERS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="embed-model" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Current Model
            </label>
            <select
              id="embed-model"
              value={modelId}
              onChange={(e) => setModelId(e.target.value)}
              className="w-full h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-900 dark:text-slate-100"
            >
              {models.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="embed-task" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Task Type
            </label>
            <select
              id="embed-task"
              value={taskType}
              onChange={(e) => setTaskType(e.target.value as TaskType)}
              className="w-full h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs text-slate-900 dark:text-slate-100"
            >
              {Object.entries(TASK_TYPE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="embed-req" className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              Requests / Month
            </label>
            <input
              id="embed-req"
              type="number"
              min={1000}
              max={100000000}
              step={5000}
              value={requestsPerMonth}
              onChange={(e) => setRequestsPerMonth(Math.max(100, Number(e.target.value) || 1000))}
              className="w-full h-9 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 text-xs font-mono tabular-nums text-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
            <label htmlFor="embed-cache">Repeated System Prompt / Context</label>
            <span className="font-mono tabular-nums text-teal-800 dark:text-teal-400">{cachedPrefixPct}%</span>
          </div>
          <input
            id="embed-cache"
            type="range"
            min={0}
            max={90}
            step={5}
            value={cachedPrefixPct}
            onChange={(e) => setCachedPrefixPct(Number(e.target.value))}
            className="w-full accent-teal-700 dark:accent-teal-400 cursor-pointer"
          />
        </div>

        <div className="rounded-xl bg-slate-950 text-white p-4 grid grid-cols-3 gap-3 text-center">
          <div>
            <div className="text-[11px] text-slate-300">Current</div>
            <div className="text-base font-bold font-mono tabular-nums">{fmtUsd(result.currentMonthlyCost)}/mo</div>
          </div>
          <div>
            <div className="text-[11px] text-slate-300">Optimised</div>
            <div className="text-base font-bold font-mono tabular-nums text-slate-100">
              {fmtUsd(result.afterRoutingCost)}/mo
            </div>
          </div>
          <div>
            <div className="text-[11px] text-teal-300">With Meterline</div>
            <div className="text-base font-bold font-mono tabular-nums text-teal-400">
              {fmtUsd(result.afterMeterlineCost)}/mo
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
          Recommended: <strong className="text-slate-900 dark:text-slate-100">{result.recommendedModelName}</strong> —{' '}
          {result.reasonSummary}
        </p>
      </div>
    </div>
  );
}
