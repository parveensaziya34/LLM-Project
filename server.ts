import { GoogleGenAI } from '@google/genai';
import dotenv from 'dotenv';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import firebaseConfig from './firebase-applet-config.json' with { type: 'json' };
import { validateParsedWorkloadLines } from './src/server/intakeValidator.ts';
import { buildEmbedScript } from './src/server/embedScript.ts';
import { renderOgPng } from './src/server/ogRenderer.ts';
import { DailySpendCapTracker, SlidingWindowRateLimiter } from './src/server/rateLimiter.ts';
import { evaluatePriceChangeAlert } from './src/shared/priceAlerts.ts';
import type { PublicSavedReport } from './src/shared/types.ts';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const isProd = process.env.NODE_ENV === 'production';
const PORT = Number(process.env.PORT) || 3000;

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

const intakeBurstLimiter = new SlidingWindowRateLimiter(10, 15 * 60 * 1000);
const intakeDailyIpLimiter = new SlidingWindowRateLimiter(30, 24 * 60 * 60 * 1000);
const leadIpLimiter = new SlidingWindowRateLimiter(8, 60 * 60 * 1000);
const dailySpendCap = new DailySpendCapTracker(5.0, 2500);

const VALID_REPORT_ID = /^[a-zA-Z0-9_-]{8,64}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const PARSER_SYSTEM_INSTRUCTION = `You are a precise LLM infrastructure workload parser for TokenAudit by Meterline.
Convert the user's plain-English description of their LLM API usage into 1 to 8 structured workload lines.

Allowed modelId values (choose the closest match):
- openai-gpt-5 (GPT-5)
- openai-gpt-4o (GPT-4o / GPT-4 / GPT-4 Turbo)
- openai-gpt-5-mini (GPT-5 mini / GPT-4o mini)
- openai-gpt-5-nano (GPT-5 nano)
- anthropic-claude-opus-5-5 (Claude Opus)
- anthropic-claude-sonnet-5-5 (Claude Sonnet)
- anthropic-claude-haiku-5-5 (Claude Haiku)
- google-gemini-2-5-pro (Gemini Pro)
- google-gemini-2-5-flash (Gemini Flash)
- google-gemini-2-5-flash-lite (Gemini Flash-Lite)
- mistral-large-4 (Mistral Large)
- mistral-small-4 (Mistral Small)
- mistral-ministral-3b (Ministral 3B)
- deepseek-v4-pro (DeepSeek R1 / Pro / Reasoner)
- deepseek-v3-2-chat (DeepSeek V3 / Chat)
- deepseek-v4-1-flash (DeepSeek Flash)
- together-llama-4-maverick (Llama 4 Maverick / Llama 70B / 405B)
- together-llama-4-scout (Llama 4 Scout)
- together-llama-3-2-3b (Llama 3.2 3B / 8B)

Allowed taskType values: chat, classification, summarisation, code_generation, rag_qa, agentic
Allowed qualityRequirement values: must_stay_frontier, good_enough, cheapest_that_works

Rules:
1. Split distinct jobs (e.g. "support bot" + "nightly ticket tagging") into separate lines.
2. Convert daily/weekly volumes into monthly requests (30 days/month, 4.3 weeks/month).
3. Estimate realistic avgInputTokens and avgOutputTokens when not explicitly given:
   - Short chat: ~800 in / ~250 out
   - Long system prompt support chat: ~2400 in / ~300 out
   - Ticket classification/tagging: ~450 in / ~40 out
   - Document summarisation: ~4000 in / ~350 out
   - RAG Q&A: ~3200 in / ~350 out
   - Code generation: ~2200 in / ~650 out
   - Agentic multi-step: ~4500 in / ~800 out
4. Set cachedPrefixPct (0-90): 50-80 if user mentions long system prompts, shared docs, or repeated context; 0-20 otherwise.
5. Set batchEligiblePct (0-100): 80-100 if user mentions nightly, offline, async, cron, or batch jobs; 0 for real-time chat.
6. Record every field name that you estimated or inferred rather than read verbatim in inferredFields.`;

const PARSER_SCHEMA = {
  type: 'object',
  properties: {
    lines: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          modelId: { type: 'string' },
          requestsPerMonth: { type: 'integer' },
          avgInputTokens: { type: 'integer' },
          avgOutputTokens: { type: 'integer' },
          taskType: { type: 'string' },
          qualityRequirement: { type: 'string' },
          cachedPrefixPct: { type: 'integer' },
          batchEligiblePct: { type: 'integer' },
          inferredFields: { type: 'array', items: { type: 'string' } },
        },
        required: [
          'name',
          'modelId',
          'requestsPerMonth',
          'avgInputTokens',
          'avgOutputTokens',
          'taskType',
          'qualityRequirement',
          'cachedPrefixPct',
          'batchEligiblePct',
          'inferredFields',
        ],
      },
    },
  },
  required: ['lines'],
};

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function decodeFirestoreValue(val: Record<string, unknown>): unknown {
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return Number(val.doubleValue);
  if ('booleanValue' in val) return Boolean(val.booleanValue);
  if ('timestampValue' in val) return val.timestampValue;
  if ('nullValue' in val) return null;
  if ('arrayValue' in val) {
    const arr = (val.arrayValue as { values?: Record<string, unknown>[] }).values ?? [];
    return arr.map(decodeFirestoreValue);
  }
  if ('mapValue' in val) {
    const fields = (val.mapValue as { fields?: Record<string, Record<string, unknown>> }).fields ?? {};
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return null;
}

async function fetchPublicReportFromFirestore(reportId: string): Promise<PublicSavedReport | null> {
  if (!VALID_REPORT_ID.test(reportId)) return null;
  const projectId = firebaseConfig.projectId;
  const dbId = firebaseConfig.firestoreDatabaseId || '(default)';
  const apiKey = firebaseConfig.apiKey;
  if (!projectId || !apiKey) return null;

  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(dbId)}/documents/reports/${encodeURIComponent(reportId)}?key=${encodeURIComponent(apiKey)}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4000);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    const json = (await res.json()) as { fields?: Record<string, Record<string, unknown>> };
    if (!json.fields) return null;
    const decoded = decodeFirestoreValue({ mapValue: { fields: json.fields } }) as PublicSavedReport;
    if (!decoded || !decoded.summary || !Array.isArray(decoded.lines)) return null;
    return decoded;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function resolveAppBaseUrl(req: express.Request): string {
  if (process.env.APP_URL && process.env.APP_URL !== 'MY_APP_URL') {
    return process.env.APP_URL.replace(/\/$/, '');
  }
  const proto = req.headers['x-forwarded-proto'] || req.protocol || 'https';
  const host = req.headers['x-forwarded-host'] || req.headers.host || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function injectReportMetaTags(
  html: string,
  reportId: string,
  report: PublicSavedReport | null,
  baseUrl: string,
): string {
  const safeId = encodeURIComponent(reportId);
  const ogImageUrl = `${baseUrl}/api/og/${safeId}.png`;
  const canonicalUrl = `${baseUrl}/r/${safeId}`;

  let title = 'TokenAudit Report – LLM Cost Optimization Breakdown';
  let description =
    'Public TokenAudit spend analysis showing current vs. optimized LLM API costs across model routing, prompt caching, and batch pricing.';

  if (report?.summary) {
    const annual = Math.round(report.summary.annualSavingsWithMeterline).toLocaleString('en-US');
    const monthlyCurrent = Math.round(report.summary.totalCurrentMonthly).toLocaleString('en-US');
    const monthlyOpt = Math.round(report.summary.totalWithMeterlineMonthly).toLocaleString('en-US');
    if (report.summary.annualSavingsWithMeterline >= 600) {
      title = `Save $${annual}/yr on LLM APIs – TokenAudit by Meterline`;
      description = `Cut monthly LLM spend from $${monthlyCurrent}/mo to $${monthlyOpt}/mo (${report.summary.savingsPct}% savings) across ${report.summary.lineCount} workload${report.summary.lineCount === 1 ? '' : 's'}.`;
    } else {
      title = 'Lean LLM Stack Verified – TokenAudit by Meterline';
      description = `Audited ${report.summary.lineCount} LLM workload${report.summary.lineCount === 1 ? '' : 's'} ($${monthlyCurrent}/mo). Stack is already well-optimized.`;
    }
  }

  const safeTitle = escapeHtml(title);
  const safeDesc = escapeHtml(description);
  const safeImg = escapeHtml(ogImageUrl);
  const safeUrl = escapeHtml(canonicalUrl);

  return html
    .replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`)
    .replace(/<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i, `<meta name="description" content="${safeDesc}" />`)
    .replace(/<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:title" content="${safeTitle}" />`)
    .replace(/<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:description" content="${safeDesc}" />`)
    .replace(
      /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
      `<meta property="og:image" content="${safeImg}" />\n    <meta property="og:url" content="${safeUrl}" />`,
    )
    .replace(/<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:title" content="${safeTitle}" />`)
    .replace(/<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:description" content="${safeDesc}" />`)
    .replace(/<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:image" content="${safeImg}" />`);
}

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '64kb' }));
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'tokenaudit' });
  });

  app.get('/embed.js', (req, res) => {
    const baseUrl = resolveAppBaseUrl(req);
    res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.send(buildEmbedScript(baseUrl));
  });

  // Plain-English workload intake (only LLM call in the entire application)
  app.post('/api/intake/parse', async (req, res) => {
    const ip = req.ip || 'unknown';
    const burst = intakeBurstLimiter.check(ip);
    if (!burst.allowed) {
      res.setHeader('Retry-After', String(burst.retryAfterSeconds));
      return res.status(429).json({
        error: `Too many requests from your IP. Please wait ${burst.retryAfterSeconds}s or use the manual editor.`,
        code: 'RATE_LIMITED',
        fallbackToManual: true,
      });
    }

    const daily = intakeDailyIpLimiter.check(ip);
    if (!daily.allowed) {
      res.setHeader('Retry-After', String(daily.retryAfterSeconds));
      return res.status(429).json({
        error: 'Daily per-IP AI parser limit reached. Please use the manual form or CSV import.',
        code: 'IP_DAILY_LIMITED',
        fallbackToManual: true,
      });
    }

    const description = typeof req.body?.description === 'string' ? req.body.description.trim() : '';
    if (description.length < 10) {
      return res.status(400).json({
        error: 'Please enter at least 10 characters describing your LLM workload.',
        code: 'INPUT_TOO_SHORT',
        fallbackToManual: false,
      });
    }
    if (description.length > 1500) {
      return res.status(400).json({
        error: 'Workload description exceeds the 1,500-character limit.',
        code: 'INPUT_TOO_LONG',
        fallbackToManual: false,
      });
    }

    const budget = dailySpendCap.canSpend();
    if (!budget.allowed) {
      return res.status(429).json({
        error:
          'Daily AI parser spend cap ($5.00/day) reached. The calculator remains 100% functional via manual entry and CSV import.',
        code: 'DAILY_CAP_REACHED',
        fallbackToManual: true,
      });
    }

    if (!ai) {
      return res.status(503).json({
        error: 'AI workload parser is unavailable right now. Please enter your workload lines manually.',
        code: 'AI_UNAVAILABLE',
        fallbackToManual: true,
      });
    }

    try {
      const timeoutPromise = new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error('LLM request timed out')), 12_000),
      );

      const apiPromise = ai.interactions.create({
        model: 'gemini-4-hydrogen',
        input: `Parse this LLM workload description into structured workload lines:\n"""\n${description}\n"""`,
        system_instruction: PARSER_SYSTEM_INSTRUCTION,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: PARSER_SCHEMA,
        },
        store: false,
      });

      const interaction = await Promise.race([apiPromise, timeoutPromise]);
      const rawText = interaction.output_text?.trim() || '';
      dailySpendCap.recordCall(description.length, rawText.length);

      if (!rawText) {
        throw new Error('Empty parser output');
      }

      const parsedJson = JSON.parse(rawText) as { lines?: unknown };
      const validatedLines = validateParsedWorkloadLines(parsedJson.lines);

      return res.json({
        lines: validatedLines,
        spendCapSnapshot: dailySpendCap.getSnapshot(),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Parser error';
      console.error('Plain-English intake error:', message);
      return res.status(502).json({
        error:
          'Could not automatically structure that description. Switched you to the manual form so you can review or enter numbers directly.',
        code: 'PARSER_FAILED',
        fallbackToManual: true,
      });
    }
  });

  // Transactional email notification & rate-limit guard for lead capture
  app.post('/api/leads/notify', async (req, res) => {
    const ip = req.ip || 'unknown';
    const ipLimit = leadIpLimiter.check(ip);
    if (!ipLimit.allowed) {
      res.setHeader('Retry-After', String(ipLimit.retryAfterSeconds));
      return res.status(429).json({
        error: 'Too many report emails sent from this IP. Please try again later.',
      });
    }

    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    const reportId = typeof req.body?.reportId === 'string' ? req.body.reportId.trim() : '';
    const companyName = typeof req.body?.companyName === 'string' ? req.body.companyName.trim().slice(0, 120) : '';
    const annualSavings = Number(req.body?.annualSavings) || 0;
    const monthlySavings = Number(req.body?.monthlySavings) || 0;
    const wantsMeterlineCall = Boolean(req.body?.wantsMeterlineCall);
    const wantsPriceAlerts = Boolean(req.body?.wantsPriceAlerts);

    if (!EMAIL_REGEX.test(email) || email.length > 254) {
      return res.status(400).json({ error: 'Please provide a valid email address.' });
    }
    if (!VALID_REPORT_ID.test(reportId)) {
      return res.status(400).json({ error: 'Invalid report identifier.' });
    }

    const baseUrl = resolveAppBaseUrl(req);
    const reportUrl = `${baseUrl}/r/${encodeURIComponent(reportId)}`;
    const resendApiKey = process.env.RESEND_API_KEY;
    const fromEmail = process.env.RESEND_FROM_EMAIL || 'TokenAudit by Meterline <reports@meterline.dev>';

    if (!resendApiKey) {
      return res.json({
        ok: true,
        emailStatus: 'preview_skipped',
        reportUrl,
      });
    }

    const safeAnnual = Math.round(annualSavings).toLocaleString('en-US');
    const safeMonthly = Math.round(monthlySavings).toLocaleString('en-US');
    const safeCompany = escapeHtml(companyName || 'your team');
    const safeReportUrl = escapeHtml(reportUrl);

    const htmlBody = `
      <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; max-width: 560px; margin: 0 auto; color: #0f172a; line-height: 1.55;">
        <h2 style="margin-bottom: 8px;">Your TokenAudit LLM Cost Report</h2>
        <p style="color: #475569; margin-top: 0;">Prepared for ${safeCompany} by Meterline</p>
        <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 20px; margin: 20px 0;">
          <div style="font-size: 13px; color: #64748b;">Estimated Annual Savings</div>
          <div style="font-size: 32px; font-weight: 700; color: #0f766e;">$${safeAnnual}/yr</div>
          <div style="font-size: 14px; color: #334155;">$${safeMonthly}/month in combined routing, caching, batch, and committed-capacity optimization.</div>
        </div>
        <p><a href="${safeReportUrl}" style="display: inline-block; background: #0f172a; color: #ffffff; text-decoration: none; padding: 12px 20px; border-radius: 8px; font-weight: 600;">View Shareable Report</a></p>
        ${wantsPriceAlerts ? '<p style="font-size: 13px; color: #475569;">Price-change alerts are enabled: we will notify you if provider price cuts further reduce your stack spend.</p>' : ''}
        ${wantsMeterlineCall ? '<p style="font-size: 13px; color: #475569;">A Meterline solutions engineer will follow up regarding committed-capacity pricing and managed routing.</p>' : ''}
      </div>
    `;

    try {
      const emailRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [email],
          subject:
            annualSavings >= 600
              ? `Your TokenAudit Report: Save $${safeAnnual}/yr on LLM APIs`
              : 'Your TokenAudit LLM Cost Report',
          html: htmlBody,
        }),
      });

      if (!emailRes.ok) {
        const text = await emailRes.text();
        console.error('Resend API error:', text);
        return res.json({ ok: true, emailStatus: 'provider_error', reportUrl });
      }

      return res.json({ ok: true, emailStatus: 'sent', reportUrl });
    } catch (err) {
      console.error('Resend request failed:', err);
      return res.json({ ok: true, emailStatus: 'provider_error', reportUrl });
    }
  });

  // Price-change alert dry-run checker for saved public reports
  app.post('/api/alerts/preview', async (req, res) => {
    const ip = req.ip || 'unknown';
    const ipLimit = leadIpLimiter.check(ip);
    if (!ipLimit.allowed) {
      res.setHeader('Retry-After', String(ipLimit.retryAfterSeconds));
      return res.status(429).json({ error: 'Too many alert checks from this IP. Try again later.' });
    }

    const reportId = typeof req.body?.reportId === 'string' ? req.body.reportId.trim() : '';
    const rawThreshold = req.body?.thresholdMonthlyUsd;
    const thresholdMonthlyUsd =
      typeof rawThreshold === 'number' && Number.isFinite(rawThreshold)
        ? Math.max(0, Math.min(100_000, rawThreshold))
        : 25;

    if (!VALID_REPORT_ID.test(reportId)) {
      return res.status(400).json({ error: 'Please provide a valid reportId.' });
    }

    const savedReport = await fetchPublicReportFromFirestore(reportId);
    if (!savedReport) {
      return res.status(404).json({ error: 'Public report not found.' });
    }

    const evaluation = evaluatePriceChangeAlert(
      { schemaVersion: savedReport.schemaVersion, lines: savedReport.lines, summary: savedReport.summary },
      { thresholdMonthlyUsd },
    );

    return res.json({
      reportId,
      shouldNotify: evaluation.shouldNotify,
      reason: evaluation.reason,
      previousAnnualSavings: evaluation.previousAnnualSavings,
      newAnnualSavings: evaluation.newAnnualSavings,
      monthlySavingsDelta: evaluation.monthlySavingsDelta,
      annualSavingsDelta: evaluation.annualSavingsDelta,
      changedLines: evaluation.changedLines,
    });
  });

  // Dynamic Open Graph PNG card generator
  app.get('/api/og/:reportFile', async (req, res) => {
    const rawParam = req.params.reportFile.replace(/\.png$/i, '');
    const report = rawParam === 'default' ? null : await fetchPublicReportFromFirestore(rawParam);
    const pngBuffer = renderOgPng(report);
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.send(pngBuffer);
  });

  let vite: Awaited<ReturnType<typeof import('vite').createServer>> | null = null;
  if (!isProd) {
    const { createServer } = await import('vite');
    vite = await createServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, 'dist'), { index: false }));
  }

  // Shareable report route with dynamic OG & Twitter tags
  app.get('/r/:reportId', async (req, res, next) => {
    const reportId = req.params.reportId;
    try {
      const templatePath = isProd
        ? path.resolve(__dirname, 'dist', 'index.html')
        : path.resolve(__dirname, 'index.html');
      let html = fs.readFileSync(templatePath, 'utf-8');
      if (vite) {
        html = await vite.transformIndexHtml(req.originalUrl, html);
      }
      const report = await fetchPublicReportFromFirestore(reportId);
      const baseUrl = resolveAppBaseUrl(req);
      const injected = injectReportMetaTags(html, reportId, report, baseUrl);
      res.status(200).set({ 'Content-Type': 'text/html' }).end(injected);
    } catch (err) {
      next(err);
    }
  });

  // Catch-all SPA fallback
  app.get('*', async (req, res, next) => {
    if (req.path.startsWith('/api/')) {
      return res.status(404).json({ error: 'Not found' });
    }
    try {
      const templatePath = isProd
        ? path.resolve(__dirname, 'dist', 'index.html')
        : path.resolve(__dirname, 'index.html');
      let html = fs.readFileSync(templatePath, 'utf-8');
      if (vite) {
        html = await vite.transformIndexHtml(req.originalUrl, html);
      }
      res.status(200).set({ 'Content-Type': 'text/html' }).end(html);
    } catch (err) {
      next(err);
    }
  });

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`TokenAudit server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
