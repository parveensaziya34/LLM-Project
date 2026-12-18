import { Download, FileSpreadsheet, Sparkles, Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { parseUsageCsv } from '../shared/csvParser.ts';
import type { WorkloadLineInput } from '../shared/types.ts';

interface PlainEnglishIntakeProps {
  onLinesExtracted: (lines: WorkloadLineInput[], source: 'ai' | 'csv', note?: string) => void;
  onJumpToManual: () => void;
}

const EXAMPLE_PROMPTS = [
  {
    label: 'Support bot + nightly tagger',
    text: 'We run a customer support bot on GPT-4o handling about 40k chats a month with a long 2,500-token system prompt, plus a nightly batch job that classifies and tags 200k support tickets.',
  },
  {
    label: 'Coding assistant + RAG docs',
    text: 'Our engineering team uses Claude Opus for 15k code generation sessions per month (3k input, 800 output), and we run a product docs RAG Q&A bot on Gemini 2.5 Pro with 120k queries monthly.',
  },
  {
    label: 'Overnight PDF summariser',
    text: 'We summarise 60k PDF financial filings overnight on GPT-5, averaging 6,000 input tokens and 400 output tokens per document. All summaries can wait up to 24 hours.',
  },
];

const SAMPLE_CSV_CONTENT = [
  'date,model,n_requests,n_context_tokens_total,n_generated_tokens_total',
  '2026-12-01,gpt-4o,2500,5200000,750000',
  '2026-12-02,gpt-4o,2700,5600000,810000',
  '2026-12-01,claude-sonnet-5-5,1800,3600000,900000',
  '2026-12-02,claude-sonnet-5-5,1900,3800000,950000',
].join('\n');

export function PlainEnglishIntake({ onLinesExtracted, onJumpToManual }: PlainEnglishIntakeProps) {
  const [description, setDescription] = useState('');
  const [isParsing, setIsParsing] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: 'error' | 'info'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  async function handleParse(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = description.trim();
    if (trimmed.length < 10) {
      setStatusMessage({
        type: 'error',
        text: 'Describe your model, approximate monthly volume, and task (at least 10 characters).',
      });
      return;
    }

    setIsParsing(true);
    setStatusMessage(null);

    try {
      const res = await fetch('/api/intake/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ description: trimmed }),
      });

      const data = (await res.json()) as {
        lines?: WorkloadLineInput[];
        error?: string;
        fallbackToManual?: boolean;
      };

      if (!res.ok || !Array.isArray(data.lines) || data.lines.length === 0) {
        setStatusMessage({
          type: 'error',
          text:
            data.error ||
            'Could not parse that description automatically. Enter or adjust your workload lines manually below.',
        });
        if (data.fallbackToManual) {
          onJumpToManual();
        }
        return;
      }

      onLinesExtracted(
        data.lines,
        'ai',
        'Review the extracted fields below before calculating. Fields marked "Inferred" were estimated from your description.',
      );
    } catch {
      setStatusMessage({
        type: 'error',
        text: 'Network error reaching the workload parser. You can enter your workload lines manually below.',
      });
      onJumpToManual();
    } finally {
      setIsParsing(false);
    }
  }

  function handleCsvFile(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setStatusMessage({ type: 'error', text: 'CSV file must be smaller than 2 MB.' });
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      try {
        const text = String(reader.result || '');
        const { lines, warnings } = parseUsageCsv(text);
        onLinesExtracted(
          lines,
          'csv',
          warnings[0] || `Imported ${lines.length} workload line${lines.length === 1 ? '' : 's'} from ${file.name}. Review task types before calculating.`,
        );
        setStatusMessage(null);
      } catch (err) {
        setStatusMessage({
          type: 'error',
          text: err instanceof Error ? err.message : 'Unable to parse CSV file.',
        });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  function handleDownloadSampleCsv() {
    const blob = new Blob([SAMPLE_CSV_CONTENT], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'sample-llm-usage.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  return (
    <section
      aria-labelledby="intake-heading"
      className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl shadow-xs overflow-hidden"
    >
      <div className="px-6 py-5 border-b border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 bg-slate-50/60 dark:bg-slate-800/40">
        <div>
          <h2 id="intake-heading" className="text-base sm:text-lg font-semibold text-slate-900 dark:text-slate-100">
            01. Describe your workload in plain English
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-0.5">
            Don&apos;t guess token counts—describe your stack or upload a usage CSV, then review before calculating.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleCsvFile}
            className="hidden"
            aria-label="Import OpenAI or Anthropic usage CSV"
          />
          <button
            type="button"
            onClick={handleDownloadSampleCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            Sample CSV
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-slate-100 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" aria-hidden="true" />
            Import Usage CSV
          </button>
        </div>
      </div>

      <form onSubmit={handleParse} className="p-6 space-y-4">
        <div>
          <label htmlFor="plain-english-input" className="sr-only">
            Plain-English LLM workload description
          </label>
          <textarea
            id="plain-english-input"
            rows={3}
            maxLength={1500}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder='e.g. "We run a support bot on GPT-4o, about 40k chats a month, long system prompt, and a nightly job that tags 200k tickets."'
            className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950 px-4 py-3.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:bg-white dark:focus:bg-slate-950 focus:border-teal-700 dark:focus:border-teal-500 focus:outline-none focus:ring-2 focus:ring-teal-700/15 dark:focus:ring-teal-500/20 transition-colors"
          />
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
              <span className="text-slate-500 dark:text-slate-400">Quick prompts:</span>
              {EXAMPLE_PROMPTS.map((ex) => (
                <button
                  key={ex.label}
                  type="button"
                  onClick={() => {
                    setDescription(ex.text);
                    setStatusMessage(null);
                  }}
                  className="text-xs font-medium text-teal-800 dark:text-teal-400 hover:text-teal-950 dark:hover:text-teal-300 underline decoration-teal-700/40 dark:decoration-teal-500/40 underline-offset-4 hover:decoration-teal-900 cursor-pointer whitespace-nowrap"
                >
                  {ex.label}
                </button>
              ))}
            </div>
            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">{description.length}/1500</span>
          </div>
        </div>

        {statusMessage && (
          <div
            role="alert"
            className={`rounded-lg border px-4 py-3 text-sm ${
              statusMessage.type === 'error'
                ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200'
                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
            }`}
          >
            {statusMessage.text}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <FileSpreadsheet className="w-3.5 h-3.5 shrink-0 text-slate-400 dark:text-slate-500" aria-hidden="true" />
            <span>Supports OpenAI &amp; Anthropic usage CSV exports, or customize rows directly below.</span>
          </div>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onJumpToManual}
              className="px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Edit manually below
            </button>
            <button
              type="submit"
              disabled={isParsing}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-slate-900 dark:bg-teal-500 text-white dark:text-slate-950 hover:bg-slate-800 dark:hover:bg-teal-400 disabled:opacity-60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Sparkles className="w-4 h-4 text-teal-400 dark:text-slate-950" aria-hidden="true" />
              {isParsing ? 'Extracting lines...' : 'Extract Workload Lines'}
            </button>
          </div>
        </div>
      </form>
    </section>
  );
}
