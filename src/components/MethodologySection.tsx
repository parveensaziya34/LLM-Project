import { MODEL_CATALOG } from '../shared/models.ts';

export function MethodologySection() {
  return (
    <section id="methodology" className="space-y-12 pt-8 border-t border-slate-200 dark:border-slate-800">
      {/* Lever Order Explanation */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-4 space-y-2">
          <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            How TokenAudit calculates savings
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
            Pricing levers interact. Applying caching savings to a model you&apos;re about to replace inflates projections. TokenAudit applies five deterministic steps in strict order.
          </p>
        </div>

        <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-5">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs p-5 space-y-1.5">
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              01. Model Downgrade First
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Filters all 19 models across 6 providers by task-specific quality tier (Frontier, Balanced, Economy) and context window, selecting the lowest-cost model that satisfies your quality bar.
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs p-5 space-y-1.5">
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              02. Prompt Caching on Target Model
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Applies provider-specific cache read rates (with 90% hit efficiency) only when your repeated prefix meets the target model&apos;s minimum cache threshold (512–2,048 tokens).
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs p-5 space-y-1.5">
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              03. Non-Stacking Batch Pricing
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Applies 50% async batch discounts exclusively to uncached input tokens and output tokens on supported providers, never double-discounting cached prefixes.
            </p>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs p-5 space-y-1.5">
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              04. Routing &amp; 05. Committed Capacity
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Routes 15%–40% of simple real-time requests (by task type) to a small model, then applies Meterline&apos;s flat 20% committed-capacity rate on remaining spend.
            </p>
          </div>
        </div>
      </div>

      {/* Reference Rate Card Table */}
      <div
        id="model-tiers"
        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs p-6 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Verified Provider Rate Card (USD per 1M Tokens)
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Flagship, mid-tier, and smallest active models across OpenAI, Anthropic, Google Gemini, Mistral, DeepSeek, and Together AI.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <th className="py-2 pr-4 font-medium">Provider</th>
                <th className="py-2 px-3 font-medium">Model</th>
                <th className="py-2 px-3 font-medium">Size Tier</th>
                <th className="py-2 px-3 font-medium text-right">Input / 1M</th>
                <th className="py-2 px-3 font-medium text-right">Output / 1M</th>
                <th className="py-2 px-3 font-medium text-right">Cached Read</th>
                <th className="py-2 pl-3 font-medium text-right">Batch Discount</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {MODEL_CATALOG.map((m) => (
                <tr key={m.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="py-2 pr-4 text-slate-600 dark:text-slate-400 whitespace-nowrap">
                    {m.providerName}
                  </td>
                  <td className="py-2 px-3 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    {m.name}
                  </td>
                  <td className="py-2 px-3 text-slate-600 dark:text-slate-300 capitalize whitespace-nowrap">
                    {m.sizeTier}
                  </td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    ${m.inputPricePer1M.toFixed(2)}
                  </td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap">
                    ${m.outputPricePer1M.toFixed(2)}
                  </td>
                  <td className="py-2 px-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {m.cachedInputPricePer1M !== null ? `$${m.cachedInputPricePer1M.toFixed(3)}` : '—'}
                  </td>
                  <td className="py-2 pl-3 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {m.batchDiscount > 0 ? `${Math.round(m.batchDiscount * 100)}%` : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* For Teams Footer Callout */}
      <div
        id="for-teams"
        className="bg-slate-900 dark:bg-slate-900 border border-slate-900 dark:border-slate-800 text-white rounded-2xl shadow-xs p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6"
      >
        <div className="space-y-1.5 max-w-2xl">
          <h3 className="text-lg font-bold">Built by Meterline</h3>
          <p className="text-sm text-slate-300">
            Meterline provides committed-use LLM capacity at a flat 20% discount and a drop-in routing gateway that automatically sends each request to the lowest-cost model that preserves quality.
          </p>
        </div>
        <a
          href="#top"
          className="px-4 py-2.5 text-xs font-semibold rounded-lg bg-white text-slate-900 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
        >
          Audit Your Stack
        </a>
      </div>
    </section>
  );
}
