// server.ts
import { GoogleGenAI } from "@google/genai";
import dotenv from "dotenv";
import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

// firebase-applet-config.json
var firebase_applet_config_default = {
  projectId: "aerial-xanthometer-rn50x",
  appId: "1:296410383278:web:5c93cde7b2a7cecad4be3f",
  apiKey: "AIzaSyBey_OV6x9_Svc4lDBzEtsjZWGeFUlqhPA",
  authDomain: "aerial-xanthometer-rn50x.firebaseapp.com",
  firestoreDatabaseId: "ai-studio-758a9c94-e6d6-48a6-b714-6e289594c13f",
  storageBucket: "aerial-xanthometer-rn50x.firebasestorage.app",
  messagingSenderId: "296410383278",
  measurementId: "",
  oAuthClientId: "296410383278-h1kt83ugjartvoe1out8kqo5u5qrh457.apps.googleusercontent.com",
  recaptchaSiteKey: ""
};

// src/shared/models.ts
var MODEL_CATALOG = [
  // ========================
  // OpenAI
  // ========================
  {
    id: "openai-gpt-5",
    provider: "openai",
    providerName: "OpenAI",
    name: "GPT-5",
    sizeTier: "flagship",
    contextWindow: 4e5,
    inputPricePer1M: 1.25,
    outputPricePer1M: 10,
    cachedInputPricePer1M: 0.125,
    minCacheTokens: 1024,
    batchDiscount: 0.5,
    taskTiers: {
      chat: "frontier",
      classification: "frontier",
      summarisation: "frontier",
      code_generation: "frontier",
      rag_qa: "frontier",
      agentic: "frontier"
    },
    notes: "High reasoning ceiling & 400K context; 90% automatic prefix caching."
  },
  {
    id: "openai-gpt-4o",
    provider: "openai",
    providerName: "OpenAI",
    name: "GPT-4o (Legacy)",
    sizeTier: "flagship",
    contextWindow: 128e3,
    inputPricePer1M: 2.5,
    outputPricePer1M: 10,
    cachedInputPricePer1M: 1.25,
    minCacheTokens: 1024,
    batchDiscount: 0.5,
    taskTiers: {
      chat: "balanced",
      classification: "frontier",
      summarisation: "frontier",
      code_generation: "balanced",
      rag_qa: "balanced",
      agentic: "balanced"
    },
    notes: "Older generation flagship priced higher than GPT-5 with weaker 50% caching."
  },
  {
    id: "openai-gpt-5-mini",
    provider: "openai",
    providerName: "OpenAI",
    name: "GPT-5 mini",
    sizeTier: "mid",
    contextWindow: 4e5,
    inputPricePer1M: 0.25,
    outputPricePer1M: 2,
    cachedInputPricePer1M: 0.03,
    minCacheTokens: 1024,
    batchDiscount: 0.5,
    taskTiers: {
      chat: "balanced",
      classification: "frontier",
      summarisation: "frontier",
      code_generation: "balanced",
      rag_qa: "balanced",
      agentic: "balanced"
    },
    notes: "80% cheaper output than GPT-5 while keeping strong instruction following."
  },
  {
    id: "openai-gpt-5-nano",
    provider: "openai",
    providerName: "OpenAI",
    name: "GPT-5 nano",
    sizeTier: "smallest",
    contextWindow: 128e3,
    inputPricePer1M: 0.05,
    outputPricePer1M: 0.4,
    cachedInputPricePer1M: 0.025,
    minCacheTokens: 1024,
    batchDiscount: 0.5,
    taskTiers: {
      chat: "economy",
      classification: "balanced",
      summarisation: "balanced",
      code_generation: "economy",
      rag_qa: "economy",
      agentic: "economy"
    },
    notes: "Ultra-low-cost OpenAI tier ideal for high-volume tagging and short extraction."
  },
  // ========================
  // Anthropic
  // ========================
  {
    id: "anthropic-claude-opus-5-5",
    provider: "anthropic",
    providerName: "Anthropic",
    name: "Claude Opus 5.5",
    sizeTier: "flagship",
    contextWindow: 2e5,
    inputPricePer1M: 4,
    outputPricePer1M: 20,
    cachedInputPricePer1M: 0.2,
    minCacheTokens: 1024,
    batchDiscount: 0.5,
    taskTiers: {
      chat: "frontier",
      classification: "frontier",
      summarisation: "frontier",
      code_generation: "frontier",
      rag_qa: "frontier",
      agentic: "frontier"
    },
    notes: "Maximum depth for multi-file engineering and nuance; highest per-token spend."
  },
  {
    id: "anthropic-claude-sonnet-5-5",
    provider: "anthropic",
    providerName: "Anthropic",
    name: "Claude Sonnet 5.5",
    sizeTier: "mid",
    contextWindow: 1e6,
    inputPricePer1M: 2,
    outputPricePer1M: 10,
    cachedInputPricePer1M: 0.1,
    minCacheTokens: 1024,
    batchDiscount: 0.5,
    taskTiers: {
      chat: "frontier",
      classification: "frontier",
      summarisation: "frontier",
      code_generation: "frontier",
      rag_qa: "frontier",
      agentic: "frontier"
    },
    notes: "Frontier coding & agentic reliability at half the price of Opus."
  },
  {
    id: "anthropic-claude-haiku-5-5",
    provider: "anthropic",
    providerName: "Anthropic",
    name: "Claude Haiku 5.5",
    sizeTier: "smallest",
    contextWindow: 2e5,
    inputPricePer1M: 0.1,
    outputPricePer1M: 0.5,
    cachedInputPricePer1M: 0.01,
    minCacheTokens: 2048,
    batchDiscount: 0.5,
    taskTiers: {
      chat: "balanced",
      classification: "balanced",
      summarisation: "balanced",
      code_generation: "economy",
      rag_qa: "balanced",
      agentic: "economy"
    },
    notes: "Fast Anthropic tier with 90% cache read discount (2,048-token cache minimum)."
  },
  // ========================
  // Google Gemini
  // ========================
  {
    id: "google-gemini-2-5-pro",
    provider: "google",
    providerName: "Google Gemini",
    name: "Gemini 2.5 Pro",
    sizeTier: "flagship",
    contextWindow: 1e6,
    inputPricePer1M: 1.25,
    outputPricePer1M: 10,
    cachedInputPricePer1M: 0.125,
    minCacheTokens: 1024,
    batchDiscount: 0.5,
    taskTiers: {
      chat: "frontier",
      classification: "frontier",
      summarisation: "frontier",
      code_generation: "frontier",
      rag_qa: "frontier",
      agentic: "frontier"
    },
    notes: "1M context frontier model; strong long-document RAG and reasoning."
  },
  {
    id: "google-gemini-2-5-flash",
    provider: "google",
    providerName: "Google Gemini",
    name: "Gemini 2.5 Flash",
    sizeTier: "mid",
    contextWindow: 1e6,
    inputPricePer1M: 0.3,
    outputPricePer1M: 2.5,
    cachedInputPricePer1M: 0.03,
    minCacheTokens: 1024,
    batchDiscount: 0.5,
    taskTiers: {
      chat: "balanced",
      classification: "frontier",
      summarisation: "frontier",
      code_generation: "balanced",
      rag_qa: "frontier",
      agentic: "balanced"
    },
    notes: "Balanced price-to-intelligence workhorse with 1M context and 90% cache hits."
  },
  {
    id: "google-gemini-2-5-flash-lite",
    provider: "google",
    providerName: "Google Gemini",
    name: "Gemini 2.5 Flash-Lite",
    sizeTier: "smallest",
    contextWindow: 1e6,
    inputPricePer1M: 0.1,
    outputPricePer1M: 0.4,
    cachedInputPricePer1M: 0.01,
    minCacheTokens: 1024,
    batchDiscount: 0.5,
    taskTiers: {
      chat: "economy",
      classification: "balanced",
      summarisation: "balanced",
      code_generation: "economy",
      rag_qa: "economy",
      agentic: "economy"
    },
    notes: "High-throughput Gemini tier; 90% context cache and 50% batch discount."
  },
  // ========================
  // Mistral AI
  // ========================
  {
    id: "mistral-large-4",
    provider: "mistral",
    providerName: "Mistral AI",
    name: "Mistral Large 4",
    sizeTier: "flagship",
    contextWindow: 256e3,
    inputPricePer1M: 0.68,
    outputPricePer1M: 2.09,
    cachedInputPricePer1M: 0.14,
    minCacheTokens: 1024,
    batchDiscount: 0,
    taskTiers: {
      chat: "balanced",
      classification: "frontier",
      summarisation: "frontier",
      code_generation: "balanced",
      rag_qa: "balanced",
      agentic: "balanced"
    },
    notes: "Strong multilingual & European data-residency flagship; no standard batch discount."
  },
  {
    id: "mistral-small-4",
    provider: "mistral",
    providerName: "Mistral AI",
    name: "Mistral Small 4",
    sizeTier: "mid",
    contextWindow: 128e3,
    inputPricePer1M: 0.15,
    outputPricePer1M: 0.6,
    cachedInputPricePer1M: 0.015,
    minCacheTokens: 1024,
    batchDiscount: 0,
    taskTiers: {
      chat: "economy",
      classification: "balanced",
      summarisation: "balanced",
      code_generation: "economy",
      rag_qa: "economy",
      agentic: "economy"
    },
    notes: "Low-latency mid-tier Mistral model with 90% prefix caching."
  },
  {
    id: "mistral-ministral-3b",
    provider: "mistral",
    providerName: "Mistral AI",
    name: "Ministral 3B",
    sizeTier: "smallest",
    contextWindow: 128e3,
    inputPricePer1M: 0.1,
    outputPricePer1M: 0.1,
    cachedInputPricePer1M: null,
    minCacheTokens: 0,
    batchDiscount: 0,
    taskTiers: {
      chat: "economy",
      classification: "economy",
      summarisation: "economy",
      code_generation: "ineligible",
      rag_qa: "economy",
      agentic: "ineligible"
    },
    notes: "Edge-sized classifier/router model; not suited for complex code or agent loops."
  },
  // ========================
  // DeepSeek
  // ========================
  {
    id: "deepseek-v4-pro",
    provider: "deepseek",
    providerName: "DeepSeek",
    name: "DeepSeek V4 Pro",
    sizeTier: "flagship",
    contextWindow: 1e6,
    inputPricePer1M: 1.32,
    outputPricePer1M: 3.96,
    cachedInputPricePer1M: 0.044,
    minCacheTokens: 512,
    batchDiscount: 0,
    taskTiers: {
      chat: "frontier",
      classification: "frontier",
      summarisation: "frontier",
      code_generation: "frontier",
      rag_qa: "frontier",
      agentic: "frontier"
    },
    notes: "Frontier reasoning & code model with aggressive 96% automatic cache hits (peak rates)."
  },
  {
    id: "deepseek-v3-2-chat",
    provider: "deepseek",
    providerName: "DeepSeek",
    name: "DeepSeek V3.2 Chat",
    sizeTier: "mid",
    contextWindow: 128e3,
    inputPricePer1M: 0.27,
    outputPricePer1M: 1.1,
    cachedInputPricePer1M: 0.07,
    minCacheTokens: 512,
    batchDiscount: 0,
    taskTiers: {
      chat: "balanced",
      classification: "frontier",
      summarisation: "frontier",
      code_generation: "balanced",
      rag_qa: "balanced",
      agentic: "balanced"
    },
    notes: "Strong open-weight MoE balance for chat, code, and RAG."
  },
  {
    id: "deepseek-v4-1-flash",
    provider: "deepseek",
    providerName: "DeepSeek",
    name: "DeepSeek V4.1 Flash",
    sizeTier: "smallest",
    contextWindow: 1e6,
    inputPricePer1M: 0.15,
    outputPricePer1M: 0.6,
    cachedInputPricePer1M: 3e-3,
    minCacheTokens: 512,
    batchDiscount: 0,
    taskTiers: {
      chat: "economy",
      classification: "balanced",
      summarisation: "balanced",
      code_generation: "economy",
      rag_qa: "economy",
      agentic: "economy"
    },
    notes: "High-throughput DeepSeek tier (off-peak rate); $0.003/1M cache read."
  },
  // ========================
  // Together AI (Open-Weight Llama)
  // ========================
  {
    id: "together-llama-4-maverick",
    provider: "together",
    providerName: "Together AI (Llama)",
    name: "Llama 4 Maverick",
    sizeTier: "flagship",
    contextWindow: 1e6,
    inputPricePer1M: 0.27,
    outputPricePer1M: 0.85,
    cachedInputPricePer1M: null,
    minCacheTokens: 0,
    batchDiscount: 0.5,
    taskTiers: {
      chat: "balanced",
      classification: "frontier",
      summarisation: "frontier",
      code_generation: "balanced",
      rag_qa: "balanced",
      agentic: "balanced"
    },
    notes: "Open-weight 17B-active MoE flagship on Together; 50% batch discount, no prefix cache."
  },
  {
    id: "together-llama-4-scout",
    provider: "together",
    providerName: "Together AI (Llama)",
    name: "Llama 4 Scout",
    sizeTier: "mid",
    contextWindow: 1e7,
    inputPricePer1M: 0.18,
    outputPricePer1M: 0.59,
    cachedInputPricePer1M: null,
    minCacheTokens: 0,
    batchDiscount: 0.5,
    taskTiers: {
      chat: "economy",
      classification: "balanced",
      summarisation: "balanced",
      code_generation: "economy",
      rag_qa: "balanced",
      agentic: "economy"
    },
    notes: "Open-weight long-context workhorse for RAG, summarisation, and extraction."
  },
  {
    id: "together-llama-3-2-3b",
    provider: "together",
    providerName: "Together AI (Llama)",
    name: "Llama 3.2 3B Turbo",
    sizeTier: "smallest",
    contextWindow: 131072,
    inputPricePer1M: 0.06,
    outputPricePer1M: 0.06,
    cachedInputPricePer1M: null,
    minCacheTokens: 0,
    batchDiscount: 0.5,
    taskTiers: {
      chat: "economy",
      classification: "economy",
      summarisation: "economy",
      code_generation: "ineligible",
      rag_qa: "economy",
      agentic: "ineligible"
    },
    notes: "Cheapest serverless open-weight tier for binary classification and simple routing."
  }
];
var MODEL_BY_ID = Object.fromEntries(
  MODEL_CATALOG.map((m) => [m.id, m])
);

// src/server/intakeValidator.ts
var VALID_TASKS = [
  "chat",
  "classification",
  "summarisation",
  "code_generation",
  "rag_qa",
  "agentic"
];
var VALID_QUALITIES = [
  "must_stay_frontier",
  "good_enough",
  "cheapest_that_works"
];
function clampNum(val, min, max, fallback) {
  const num = typeof val === "number" ? val : Number(val);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}
function validateParsedWorkloadLines(raw) {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new Error("Parsed output must contain at least one workload line.");
  }
  return raw.slice(0, 8).map((item, idx) => {
    if (!item || typeof item !== "object") {
      throw new Error(`Workload line ${idx + 1} is not an object.`);
    }
    const obj = item;
    const rawModelId = typeof obj.modelId === "string" ? obj.modelId.trim() : "";
    const model = MODEL_BY_ID[rawModelId] ?? MODEL_CATALOG[0];
    const taskType = VALID_TASKS.includes(obj.taskType) ? obj.taskType : "chat";
    const qualityRequirement = VALID_QUALITIES.includes(
      obj.qualityRequirement
    ) ? obj.qualityRequirement : "good_enough";
    const name = typeof obj.name === "string" && obj.name.trim().length > 0 ? obj.name.trim().slice(0, 80) : `Workload Line ${idx + 1}`;
    const inferredFields = Array.isArray(obj.inferredFields) ? obj.inferredFields.filter((f) => typeof f === "string" && f.length <= 40).slice(0, 10) : ["avgInputTokens", "avgOutputTokens"];
    return {
      id: `parsed_${Date.now()}_${idx}`,
      name,
      provider: model.provider,
      modelId: model.id,
      requestsPerMonth: clampNum(obj.requestsPerMonth, 1, 1e10, 1e4),
      avgInputTokens: clampNum(obj.avgInputTokens, 10, 1e6, 1200),
      avgOutputTokens: clampNum(obj.avgOutputTokens, 5, 2e5, 250),
      taskType,
      qualityRequirement,
      cachedPrefixPct: clampNum(obj.cachedPrefixPct, 0, 100, 0),
      batchEligiblePct: clampNum(obj.batchEligiblePct, 0, 100, 0),
      inferredFields
    };
  });
}

// src/server/ogRenderer.ts
import { Resvg } from "@resvg/resvg-js";
function escapeXml(str) {
  return str.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&apos;");
}
function formatMoney(val) {
  if (val >= 1e3) {
    return `$${Math.round(val).toLocaleString("en-US")}`;
  }
  return `$${val.toFixed(0)}`;
}
function renderOgPng(report) {
  const hasReport = Boolean(report && report.summary);
  const annualSavings = hasReport ? report.summary.annualSavingsWithMeterline : 48240;
  const currentMonthly = hasReport ? report.summary.totalCurrentMonthly : 6200;
  const optimizedMonthly = hasReport ? report.summary.totalWithMeterlineMonthly : 2180;
  const savingsPct = hasReport ? report.summary.savingsPct : 65;
  const lineCount = hasReport ? report.summary.lineCount : 2;
  const topLine = hasReport && report.lines[0] ? `${report.lines[0].currentModelName} -> ${report.lines[0].recommendedModelName}` : "GPT-4o -> GPT-5 nano + Caching + Batch";
  const heroValue = hasReport ? annualSavings >= 600 ? `${formatMoney(annualSavings)}/yr` : "Already Lean" : "Save up to 78%";
  const subHeadline = hasReport ? annualSavings >= 600 ? `Potential annual LLM API savings (${savingsPct}% reduction across ${lineCount} workload${lineCount === 1 ? "" : "s"})` : `Audited ${lineCount} workload${lineCount === 1 ? "" : "s"} \u2014 minimal waste detected` : "Free LLM Spend Audit across 6 providers, caching, batching, and routing";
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
    fitTo: { mode: "width", value: 1200 }
  });
  return Buffer.from(resvg.render().asPng());
}

// src/server/rateLimiter.ts
var SlidingWindowRateLimiter = class {
  constructor(maxRequests, windowMs) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
    this.hits = /* @__PURE__ */ new Map();
  }
  check(key, now = Date.now()) {
    const cutoff = now - this.windowMs;
    const timestamps = (this.hits.get(key) ?? []).filter((t) => t > cutoff);
    if (timestamps.length >= this.maxRequests) {
      const oldest = timestamps[0] ?? now;
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1e3));
      this.hits.set(key, timestamps);
      return { allowed: false, retryAfterSeconds, remaining: 0 };
    }
    timestamps.push(now);
    this.hits.set(key, timestamps);
    if (this.hits.size > 5e3) {
      for (const [k, vals] of this.hits.entries()) {
        if (vals.every((t) => t <= cutoff)) {
          this.hits.delete(k);
        }
      }
    }
    return {
      allowed: true,
      retryAfterSeconds: 0,
      remaining: Math.max(0, this.maxRequests - timestamps.length)
    };
  }
};
var DailySpendCapTracker = class {
  constructor(maxDailyUsd = 5, maxDailyCalls = 2500) {
    this.maxDailyUsd = maxDailyUsd;
    this.maxDailyCalls = maxDailyCalls;
    this.currentDayKey = "";
    this.spendUsd = 0;
    this.callCount = 0;
    this.currentDayKey = this.utcDay();
  }
  utcDay() {
    return (/* @__PURE__ */ new Date()).toISOString().slice(0, 10);
  }
  rollOverIfNeeded() {
    const today = this.utcDay();
    if (today !== this.currentDayKey) {
      this.currentDayKey = today;
      this.spendUsd = 0;
      this.callCount = 0;
    }
  }
  canSpend(estimatedReservationUsd = 4e-3) {
    this.rollOverIfNeeded();
    const allowed = this.spendUsd + estimatedReservationUsd <= this.maxDailyUsd && this.callCount < this.maxDailyCalls;
    return {
      allowed,
      remainingUsd: Math.max(0, Number((this.maxDailyUsd - this.spendUsd).toFixed(4)))
    };
  }
  recordCall(inputChars, outputChars) {
    this.rollOverIfNeeded();
    const estInTokens = Math.ceil(inputChars / 3.5) + 600;
    const estOutTokens = Math.ceil(outputChars / 3.5) + 150;
    const estCost = estInTokens / 1e6 * 1.5 + estOutTokens / 1e6 * 6 + 2e-3;
    this.spendUsd += estCost;
    this.callCount += 1;
  }
  getSnapshot() {
    this.rollOverIfNeeded();
    return {
      day: this.currentDayKey,
      spendUsd: Number(this.spendUsd.toFixed(4)),
      maxDailyUsd: this.maxDailyUsd,
      callCount: this.callCount
    };
  }
};

// server.ts
dotenv.config();
var __dirname = path.dirname(fileURLToPath(import.meta.url));
var isProd = process.env.NODE_ENV === "production";
var PORT = Number(process.env.PORT) || 3e3;
var ai = process.env.GEMINI_API_KEY ? new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { "User-Agent": "aistudio-build" } }
}) : null;
var intakeBurstLimiter = new SlidingWindowRateLimiter(10, 15 * 60 * 1e3);
var intakeDailyIpLimiter = new SlidingWindowRateLimiter(30, 24 * 60 * 60 * 1e3);
var leadIpLimiter = new SlidingWindowRateLimiter(8, 60 * 60 * 1e3);
var dailySpendCap = new DailySpendCapTracker(5, 2500);
var VALID_REPORT_ID = /^[a-zA-Z0-9_-]{8,64}$/;
var EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
var PARSER_SYSTEM_INSTRUCTION = `You are a precise LLM infrastructure workload parser for TokenAudit by Meterline.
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
var PARSER_SCHEMA = {
  type: "object",
  properties: {
    lines: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          modelId: { type: "string" },
          requestsPerMonth: { type: "integer" },
          avgInputTokens: { type: "integer" },
          avgOutputTokens: { type: "integer" },
          taskType: { type: "string" },
          qualityRequirement: { type: "string" },
          cachedPrefixPct: { type: "integer" },
          batchEligiblePct: { type: "integer" },
          inferredFields: { type: "array", items: { type: "string" } }
        },
        required: [
          "name",
          "modelId",
          "requestsPerMonth",
          "avgInputTokens",
          "avgOutputTokens",
          "taskType",
          "qualityRequirement",
          "cachedPrefixPct",
          "batchEligiblePct",
          "inferredFields"
        ]
      }
    }
  },
  required: ["lines"]
};
function escapeHtml(value) {
  return value.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;").replaceAll("'", "&#39;");
}
function decodeFirestoreValue(val) {
  if ("stringValue" in val) return val.stringValue;
  if ("integerValue" in val) return Number(val.integerValue);
  if ("doubleValue" in val) return Number(val.doubleValue);
  if ("booleanValue" in val) return Boolean(val.booleanValue);
  if ("timestampValue" in val) return val.timestampValue;
  if ("nullValue" in val) return null;
  if ("arrayValue" in val) {
    const arr = val.arrayValue.values ?? [];
    return arr.map(decodeFirestoreValue);
  }
  if ("mapValue" in val) {
    const fields = val.mapValue.fields ?? {};
    const out = {};
    for (const [k, v] of Object.entries(fields)) {
      out[k] = decodeFirestoreValue(v);
    }
    return out;
  }
  return null;
}
async function fetchPublicReportFromFirestore(reportId) {
  if (!VALID_REPORT_ID.test(reportId)) return null;
  const projectId = firebase_applet_config_default.projectId;
  const dbId = firebase_applet_config_default.firestoreDatabaseId || "(default)";
  const apiKey = firebase_applet_config_default.apiKey;
  if (!projectId || !apiKey) return null;
  const url = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(projectId)}/databases/${encodeURIComponent(dbId)}/documents/reports/${encodeURIComponent(reportId)}?key=${encodeURIComponent(apiKey)}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 4e3);
  try {
    const res = await fetch(url, { signal: controller.signal });
    if (!res.ok) return null;
    const json = await res.json();
    if (!json.fields) return null;
    const decoded = decodeFirestoreValue({ mapValue: { fields: json.fields } });
    if (!decoded || !decoded.summary || !Array.isArray(decoded.lines)) return null;
    return decoded;
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}
function resolveAppBaseUrl(req) {
  if (process.env.APP_URL && process.env.APP_URL !== "MY_APP_URL") {
    return process.env.APP_URL.replace(/\/$/, "");
  }
  const proto = req.headers["x-forwarded-proto"] || req.protocol || "https";
  const host = req.headers["x-forwarded-host"] || req.headers.host || `localhost:${PORT}`;
  return `${proto}://${host}`;
}
function injectReportMetaTags(html, reportId, report, baseUrl) {
  const safeId = encodeURIComponent(reportId);
  const ogImageUrl = `${baseUrl}/api/og/${safeId}.png`;
  const canonicalUrl = `${baseUrl}/r/${safeId}`;
  let title = "TokenAudit Report \u2013 LLM Cost Optimization Breakdown";
  let description = "Public TokenAudit spend analysis showing current vs. optimized LLM API costs across model routing, prompt caching, and batch pricing.";
  if (report?.summary) {
    const annual = Math.round(report.summary.annualSavingsWithMeterline).toLocaleString("en-US");
    const monthlyCurrent = Math.round(report.summary.totalCurrentMonthly).toLocaleString("en-US");
    const monthlyOpt = Math.round(report.summary.totalWithMeterlineMonthly).toLocaleString("en-US");
    if (report.summary.annualSavingsWithMeterline >= 600) {
      title = `Save $${annual}/yr on LLM APIs \u2013 TokenAudit by Meterline`;
      description = `Cut monthly LLM spend from $${monthlyCurrent}/mo to $${monthlyOpt}/mo (${report.summary.savingsPct}% savings) across ${report.summary.lineCount} workload${report.summary.lineCount === 1 ? "" : "s"}.`;
    } else {
      title = "Lean LLM Stack Verified \u2013 TokenAudit by Meterline";
      description = `Audited ${report.summary.lineCount} LLM workload${report.summary.lineCount === 1 ? "" : "s"} ($${monthlyCurrent}/mo). Stack is already well-optimized.`;
    }
  }
  const safeTitle = escapeHtml(title);
  const safeDesc = escapeHtml(description);
  const safeImg = escapeHtml(ogImageUrl);
  const safeUrl = escapeHtml(canonicalUrl);
  return html.replace(/<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`).replace(/<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i, `<meta name="description" content="${safeDesc}" />`).replace(/<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:title" content="${safeTitle}" />`).replace(/<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i, `<meta property="og:description" content="${safeDesc}" />`).replace(
    /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:image" content="${safeImg}" />
    <meta property="og:url" content="${safeUrl}" />`
  ).replace(/<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:title" content="${safeTitle}" />`).replace(/<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:description" content="${safeDesc}" />`).replace(/<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i, `<meta name="twitter:image" content="${safeImg}" />`);
}
async function startServer() {
  const app = express();
  app.set("trust proxy", 1);
  app.use(express.json({ limit: "64kb" }));
  app.post("/api/intake/parse", async (req, res) => {
    const ip = req.ip || "unknown";
    const burst = intakeBurstLimiter.check(ip);
    if (!burst.allowed) {
      res.setHeader("Retry-After", String(burst.retryAfterSeconds));
      return res.status(429).json({
        error: `Too many requests from your IP. Please wait ${burst.retryAfterSeconds}s or use the manual editor.`,
        code: "RATE_LIMITED",
        fallbackToManual: true
      });
    }
    const daily = intakeDailyIpLimiter.check(ip);
    if (!daily.allowed) {
      res.setHeader("Retry-After", String(daily.retryAfterSeconds));
      return res.status(429).json({
        error: "Daily per-IP AI parser limit reached. Please use the manual form or CSV import.",
        code: "IP_DAILY_LIMITED",
        fallbackToManual: true
      });
    }
    const description = typeof req.body?.description === "string" ? req.body.description.trim() : "";
    if (description.length < 10) {
      return res.status(400).json({
        error: "Please enter at least 10 characters describing your LLM workload.",
        code: "INPUT_TOO_SHORT",
        fallbackToManual: false
      });
    }
    if (description.length > 1500) {
      return res.status(400).json({
        error: "Workload description exceeds the 1,500-character limit.",
        code: "INPUT_TOO_LONG",
        fallbackToManual: false
      });
    }
    const budget = dailySpendCap.canSpend();
    if (!budget.allowed) {
      return res.status(429).json({
        error: "Daily AI parser spend cap ($5.00/day) reached. The calculator remains 100% functional via manual entry and CSV import.",
        code: "DAILY_CAP_REACHED",
        fallbackToManual: true
      });
    }
    if (!ai) {
      return res.status(503).json({
        error: "AI workload parser is unavailable right now. Please enter your workload lines manually.",
        code: "AI_UNAVAILABLE",
        fallbackToManual: true
      });
    }
    try {
      const timeoutPromise = new Promise(
        (_, reject) => setTimeout(() => reject(new Error("LLM request timed out")), 12e3)
      );
      const apiPromise = ai.interactions.create({
        model: "gemini-4-hydrogen",
        input: `Parse this LLM workload description into structured workload lines:
"""
${description}
"""`,
        system_instruction: PARSER_SYSTEM_INSTRUCTION,
        generation_config: { thinking_level: "low" },
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: PARSER_SCHEMA
        },
        store: false
      });
      const interaction = await Promise.race([apiPromise, timeoutPromise]);
      const rawText = interaction.output_text?.trim() || "";
      dailySpendCap.recordCall(description.length, rawText.length);
      if (!rawText) {
        throw new Error("Empty parser output");
      }
      const parsedJson = JSON.parse(rawText);
      const validatedLines = validateParsedWorkloadLines(parsedJson.lines);
      return res.json({
        lines: validatedLines,
        spendCapSnapshot: dailySpendCap.getSnapshot()
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Parser error";
      console.error("Plain-English intake error:", message);
      return res.status(502).json({
        error: "Could not automatically structure that description. Switched you to the manual form so you can review or enter numbers directly.",
        code: "PARSER_FAILED",
        fallbackToManual: true
      });
    }
  });
  app.post("/api/leads/notify", async (req, res) => {
    const ip = req.ip || "unknown";
    const ipLimit = leadIpLimiter.check(ip);
    if (!ipLimit.allowed) {
      res.setHeader("Retry-After", String(ipLimit.retryAfterSeconds));
      return res.status(429).json({
        error: "Too many report emails sent from this IP. Please try again later."
      });
    }
    const email = typeof req.body?.email === "string" ? req.body.email.trim() : "";
    const reportId = typeof req.body?.reportId === "string" ? req.body.reportId.trim() : "";
    const companyName = typeof req.body?.companyName === "string" ? req.body.companyName.trim().slice(0, 120) : "";
    const annualSavings = Number(req.body?.annualSavings) || 0;
    const monthlySavings = Number(req.body?.monthlySavings) || 0;
    const wantsMeterlineCall = Boolean(req.body?.wantsMeterlineCall);
    const wantsPriceAlerts = Boolean(req.body?.wantsPriceAlerts);
    if (!EMAIL_REGEX.test(email) || email.length > 254) {
      return res.status(400).json({ error: "Please provide a valid email address." });
    }
    if (!VALID_REPORT_ID.test(reportId)) {
      return res.status(400).json({ error: "Invalid report identifier." });
    }
    const baseUrl = resolveAppBaseUrl(req);
    const reportUrl = `${baseUrl}/r/${encodeURIComponent(reportId)}`;
    const resendApiKey = process.env.RESEND_API_KEY;
    const fromEmail = process.env.RESEND_FROM_EMAIL || "TokenAudit by Meterline <reports@meterline.dev>";
    if (!resendApiKey) {
      return res.json({
        ok: true,
        emailStatus: "preview_skipped",
        reportUrl
      });
    }
    const safeAnnual = Math.round(annualSavings).toLocaleString("en-US");
    const safeMonthly = Math.round(monthlySavings).toLocaleString("en-US");
    const safeCompany = escapeHtml(companyName || "your team");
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
        ${wantsPriceAlerts ? '<p style="font-size: 13px; color: #475569;">Price-change alerts are enabled: we will notify you if provider price cuts further reduce your stack spend.</p>' : ""}
        ${wantsMeterlineCall ? '<p style="font-size: 13px; color: #475569;">A Meterline solutions engineer will follow up regarding committed-capacity pricing and managed routing.</p>' : ""}
      </div>
    `;
    try {
      const emailRes = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${resendApiKey}`,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          from: fromEmail,
          to: [email],
          subject: annualSavings >= 600 ? `Your TokenAudit Report: Save $${safeAnnual}/yr on LLM APIs` : "Your TokenAudit LLM Cost Report",
          html: htmlBody
        })
      });
      if (!emailRes.ok) {
        const text = await emailRes.text();
        console.error("Resend API error:", text);
        return res.json({ ok: true, emailStatus: "provider_error", reportUrl });
      }
      return res.json({ ok: true, emailStatus: "sent", reportUrl });
    } catch (err) {
      console.error("Resend request failed:", err);
      return res.json({ ok: true, emailStatus: "provider_error", reportUrl });
    }
  });
  app.get("/api/og/:reportFile", async (req, res) => {
    const rawParam = req.params.reportFile.replace(/\.png$/i, "");
    const report = rawParam === "default" ? null : await fetchPublicReportFromFirestore(rawParam);
    const pngBuffer = renderOgPng(report);
    res.setHeader("Content-Type", "image/png");
    res.setHeader("Cache-Control", "public, max-age=300");
    res.send(pngBuffer);
  });
  let vite = null;
  if (!isProd) {
    const { createServer } = await import("vite");
    vite = await createServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.resolve(__dirname, "dist"), { index: false }));
  }
  app.get("/r/:reportId", async (req, res, next) => {
    const reportId = req.params.reportId;
    try {
      const templatePath = isProd ? path.resolve(__dirname, "dist", "index.html") : path.resolve(__dirname, "index.html");
      let html = fs.readFileSync(templatePath, "utf-8");
      if (vite) {
        html = await vite.transformIndexHtml(req.originalUrl, html);
      }
      const report = await fetchPublicReportFromFirestore(reportId);
      const baseUrl = resolveAppBaseUrl(req);
      const injected = injectReportMetaTags(html, reportId, report, baseUrl);
      res.status(200).set({ "Content-Type": "text/html" }).end(injected);
    } catch (err) {
      next(err);
    }
  });
  app.get("*", async (req, res, next) => {
    if (req.path.startsWith("/api/")) {
      return res.status(404).json({ error: "Not found" });
    }
    try {
      const templatePath = isProd ? path.resolve(__dirname, "dist", "index.html") : path.resolve(__dirname, "index.html");
      let html = fs.readFileSync(templatePath, "utf-8");
      if (vite) {
        html = await vite.transformIndexHtml(req.originalUrl, html);
      }
      res.status(200).set({ "Content-Type": "text/html" }).end(html);
    } catch (err) {
      next(err);
    }
  });
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`TokenAudit server listening on http://0.0.0.0:${PORT}`);
  });
}
startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
