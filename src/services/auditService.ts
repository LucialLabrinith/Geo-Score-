import {
  buildGroundedGeoAuditPrompt,
  extractJsonFromGroundedText,
  normalizeAuditResult,
} from '../lib/geoSchema';
import type {
  ApiSettings,
  AuditInput,
  GeoAuditResult,
  GroundingSource,
} from '../types/geo';

export const API_KEY_STORAGE_KEY = 'geo_score_pro_gemini_api_key';
export const LICENSE_STORAGE_KEY = 'geo_score_pro_license_key';
export const CHECKLIST_STORAGE_PREFIX = 'geo_score_pro_checklist_';
export const LIVE_SEARCH_STORAGE_KEY = 'geo_score_pro_live_search';
export const PRO_MODE_STORAGE_KEY = 'geo_score_pro_paid_mode';

export const FREE_TIER_MODE_BADGE =
  'Generated in Free-Tier Mode (Add Tier 1 billing in AI Studio for Live Web Search)';

export function sanitizeApiKey(rawKey: string): string {
  return rawKey
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .trim()
    .replace(/^["']+|["']+$/g, '')
    .trim()
    .replace(/^GEMINI_API_KEY\s*=\s*/i, '')
    .replace(/^API_KEY\s*=\s*/i, '')
    .replace(/^Bearer\s+/i, '')
    .replace(/^["']+|["']+$/g, '')
    .trim();
}

export function getStoredApiKey(): string {
  try {
    const raw = localStorage.getItem(API_KEY_STORAGE_KEY) || '';
    return sanitizeApiKey(raw);
  } catch {
    return '';
  }
}

export function saveStoredApiKey(key: string): void {
  try {
    const cleaned = sanitizeApiKey(key);
    if (cleaned) {
      localStorage.setItem(API_KEY_STORAGE_KEY, cleaned);
    } else {
      localStorage.removeItem(API_KEY_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function getStoredApiSettings(): ApiSettings {
  try {
    const liveSearchRaw = localStorage.getItem(LIVE_SEARCH_STORAGE_KEY);
    const proModeRaw = localStorage.getItem(PRO_MODE_STORAGE_KEY);
    return {
      liveWebSearch: liveSearchRaw === null ? true : liveSearchRaw === 'true',
      proPaidMode: proModeRaw === 'true',
    };
  } catch {
    return { liveWebSearch: true, proPaidMode: false };
  }
}

export function saveStoredApiSettings(settings: ApiSettings): void {
  try {
    localStorage.setItem(
      LIVE_SEARCH_STORAGE_KEY,
      settings.liveWebSearch ? 'true' : 'false'
    );
    localStorage.setItem(
      PRO_MODE_STORAGE_KEY,
      settings.proPaidMode ? 'true' : 'false'
    );
  } catch {
    // Ignore storage errors
  }
}

interface GeminiRestGroundingChunk {
  web?: {
    uri?: string;
    title?: string;
  };
}

interface GeminiRestCandidate {
  content?: {
    parts?: Array<{ text?: string }>;
  };
  groundingMetadata?: {
    groundingChunks?: GeminiRestGroundingChunk[];
    webSearchQueries?: string[];
  };
}

interface GeminiRestResponse {
  candidates?: GeminiRestCandidate[];
  error?: {
    code?: number;
    message?: string;
    status?: string;
  };
}

function isInvalidKeyError(status: number, payload: GeminiRestResponse | null): boolean {
  const msg = (payload?.error?.message || '').toLowerCase();
  const errStatus = (payload?.error?.status || '').toUpperCase();
  if (
    msg.includes('api key not valid') ||
    msg.includes('api_key_invalid') ||
    msg.includes('invalid api key') ||
    msg.includes('key expired') ||
    errStatus === 'UNAUTHENTICATED'
  ) {
    return true;
  }
  return status === 401;
}

function isQuotaOrToolPermissionError(
  status: number,
  payload: GeminiRestResponse | null
): boolean {
  if (status === 429 || status === 400 || status === 403) return true;
  const msg = (payload?.error?.message || '').toLowerCase();
  const errStatus = (payload?.error?.status || '').toUpperCase();
  return (
    errStatus === 'RESOURCE_EXHAUSTED' ||
    errStatus === 'PERMISSION_DENIED' ||
    msg.includes('quota') ||
    msg.includes('rate limit') ||
    msg.includes('too many requests') ||
    msg.includes('billing') ||
    msg.includes('search')
  );
}

function isQuotaError(status: number, payload: GeminiRestResponse | null): boolean {
  if (status === 429) return true;
  const msg = (payload?.error?.message || '').toLowerCase();
  const errStatus = (payload?.error?.status || '').toUpperCase();
  return (
    errStatus === 'RESOURCE_EXHAUSTED' ||
    msg.includes('quota') ||
    msg.includes('rate limit') ||
    msg.includes('too many requests')
  );
}

function getModelCascade(proPaidMode: boolean): string[] {
  if (proPaidMode) {
    // Only use gemini-2.5-pro when user explicitly enables Pro / Paid API Key Mode
    return ['gemini-2.5-pro', 'gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-4-hydrogen'];
  }
  // Free-tier default: gemini-2.5-flash with automatic fallback to gemini-2.5-flash-lite (and 3.5-flash-lite for newer keys)
  return ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-3.5-flash-lite'];
}

async function callGeminiGenerateContent(
  model: string,
  apiKey: string,
  systemInstruction: string,
  userPrompt: string,
  useSearchGrounding: boolean
): Promise<{ status: number; payload: GeminiRestResponse | null }> {
  const isGemini4 = model.startsWith('gemini-4-');
  const generationConfig: Record<string, unknown> = {};

  if (!isGemini4) {
    generationConfig.temperature = 0.25;
  }
  if (!useSearchGrounding) {
    generationConfig.responseMimeType = 'application/json';
  }

  const response = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: {
          parts: [{ text: systemInstruction }],
        },
        contents: [
          {
            role: 'user',
            parts: [{ text: userPrompt }],
          },
        ],
        ...(useSearchGrounding ? { tools: [{ googleSearch: {} }] } : {}),
        ...(Object.keys(generationConfig).length > 0 ? { generationConfig } : {}),
      }),
    }
  );

  const payload = (await response.json().catch(() => null)) as GeminiRestResponse | null;
  return { status: response.status, payload };
}

export interface ApiKeyVerificationResult {
  status: 'valid-grounded' | 'valid-direct' | 'invalid-key' | 'quota-exhausted' | 'network-error';
  headline: string;
  detail: string;
  workingModel?: string;
}

export async function verifyGeminiApiKey(
  rawKey: string,
  settings: ApiSettings = getStoredApiSettings()
): Promise<ApiKeyVerificationResult> {
  const apiKey = sanitizeApiKey(rawKey);
  if (!apiKey || apiKey.length < 20) {
    return {
      status: 'invalid-key',
      headline: 'Key format looks incomplete',
      detail:
        'Paste the full Gemini API key starting with AIza... from Google AI Studio without extra words.',
    };
  }

  try {
    const listRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`
    );
    const listPayload = (await listRes.json().catch(() => null)) as GeminiRestResponse | null;
    if (!listRes.ok) {
      if (isInvalidKeyError(listRes.status, listPayload) || listRes.status === 400 || listRes.status === 403) {
        return {
          status: 'invalid-key',
          headline: 'API Key rejected by Google AI Studio',
          detail:
            listPayload?.error?.message ||
            'Verify that the key was copied accurately and that the Generative Language API is enabled.',
        };
      }
    }

    const candidates = getModelCascade(settings.proPaidMode);
    let workingDirectModel = '';
    let lastQuotaMessage = '';

    for (const model of candidates) {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts: [{ text: 'Reply with OK' }] }],
          }),
        }
      );
      const data = (await res.json().catch(() => null)) as GeminiRestResponse | null;
      if (res.ok) {
        workingDirectModel = model;
        break;
      }
      if (isInvalidKeyError(res.status, data)) {
        return {
          status: 'invalid-key',
          headline: 'API Key rejected by Google AI Studio',
          detail: data?.error?.message || 'The key is invalid or revoked.',
        };
      }
      if (isQuotaError(res.status, data)) {
        lastQuotaMessage = data?.error?.message || 'Quota limit reached (429).';
      }
    }

    if (!workingDirectModel) {
      return {
        status: 'quota-exhausted',
        headline: 'Key recognized, but Google returned 429 quota limit on all models',
        detail:
          lastQuotaMessage ||
          'New Google Cloud / AI Studio projects sometimes take a few minutes to activate free quota, or require billing to be linked in Google AI Studio.',
      };
    }

    if (!settings.liveWebSearch) {
      return {
        status: 'valid-direct',
        workingModel: workingDirectModel,
        headline: `Verified & Ready in Free-Tier Mode (${workingDirectModel})`,
        detail:
          'Live Web Search is disabled, so audits run directly on your Gemini key with zero grounding quota overhead.',
      };
    }

    const searchProbe = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${workingDirectModel}:generateContent?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ role: 'user', parts: [{ text: 'Reply OK' }] }],
          tools: [{ googleSearch: {} }],
        }),
      }
    );

    if (searchProbe.ok) {
      return {
        status: 'valid-grounded',
        workingModel: workingDirectModel,
        headline: `Verified & Ready (${workingDirectModel})`,
        detail:
          'Both Direct Gemini Audits and real-time Google Search Grounding are active on this API key.',
      };
    }

    return {
      status: 'valid-direct',
      workingModel: workingDirectModel,
      headline: `Accepted & Ready (${workingDirectModel})`,
      detail: FREE_TIER_MODE_BADGE,
    };
  } catch (err) {
    return {
      status: 'network-error',
      headline: 'Could not reach Google AI Studio from browser',
      detail:
        err instanceof Error
          ? err.message
          : 'Check your internet connection or ad/tracker blockers.',
    };
  }
}

async function runClientSideByokAudit(
  input: AuditInput,
  rawApiKey: string,
  settings: ApiSettings
): Promise<GeoAuditResult> {
  const apiKey = sanitizeApiKey(rawApiKey);
  const { systemInstruction, userPrompt } = buildGroundedGeoAuditPrompt(input);
  const modelCascade = getModelCascade(settings.proPaidMode);

  let succeededPayload: GeminiRestResponse | null = null;
  let usedGroundSearch = false;
  let freeTierFallback = !settings.liveWebSearch;
  let modelUsed = modelCascade[0];
  let lastStatus = 0;
  let lastPayload: GeminiRestResponse | null = null;

  // Phase 1: Attempt WITH Google Search Grounding ONLY if user enabled "Live Web Search"
  if (settings.liveWebSearch) {
    for (const model of modelCascade) {
      const { status, payload } = await callGeminiGenerateContent(
        model,
        apiKey,
        systemInstruction,
        userPrompt,
        true
      );
      lastStatus = status;
      lastPayload = payload;

      if (isInvalidKeyError(status, payload)) {
        const err = new Error(
          payload?.error?.message ||
            'Your saved Gemini API key was rejected by Google AI Studio. Open the API Key Vault to update it.'
        ) as Error & { code?: string };
        err.code = 'INVALID_API_KEY';
        throw err;
      }

      if (status >= 200 && status < 300 && payload?.candidates?.[0]) {
        succeededPayload = payload;
        usedGroundSearch = true;
        modelUsed = model;
        break;
      }

      // Immediately catch 429 or 400 quota/permission error on googleSearch so we can retry without tools
      if (isQuotaOrToolPermissionError(status, payload)) {
        freeTierFallback = true;
        break;
      }
      // On 404 (e.g. gemini-2.5-flash unavailable on newest projects), try next model in cascade
    }
  }

  // Phase 2: Retry exact request WITHOUT tools: [{ googleSearch: {} }] using gemini-2.5-flash
  // (with automatic fallback to gemini-2.5-flash-lite / 3.5-flash-lite if 2.5-flash hits 429 or 404)
  if (!succeededPayload) {
    const directInstruction = `${systemInstruction}\n\nNOTE: External web search grounding is disabled or in Free-Tier Mode for this request. Complete every JSON audit field thoroughly using your training knowledge, brand positioning benchmarks, and GEO best practices.`;

    for (const model of modelCascade) {
      const { status, payload } = await callGeminiGenerateContent(
        model,
        apiKey,
        directInstruction,
        userPrompt,
        false
      );
      lastStatus = status;
      lastPayload = payload;

      if (isInvalidKeyError(status, payload)) {
        const err = new Error(
          payload?.error?.message ||
            'Your saved Gemini API key was rejected by Google AI Studio. Open the API Key Vault to check it.'
        ) as Error & { code?: string };
        err.code = 'INVALID_API_KEY';
        throw err;
      }

      if (status >= 200 && status < 300 && payload?.candidates?.[0]) {
        succeededPayload = payload;
        modelUsed = model;
        freeTierFallback = true;
        break;
      }
    }
  }

  if (!succeededPayload) {
    if (isQuotaError(lastStatus, lastPayload)) {
      const err = new Error(
        `All free-tier models (${modelCascade.join(', ')}) returned a 429 rate limit on your key. Wait 30–60 seconds or clear your saved key to try the workspace key.`
      ) as Error & { code?: string };
      err.code = 'QUOTA_EXCEEDED';
      throw err;
    }

    const message =
      lastPayload?.error?.message ||
      `Gemini API returned status ${lastStatus}. Verify your API key in the API Key Vault.`;
    throw new Error(message);
  }

  const candidate = succeededPayload.candidates?.[0];
  const rawText = (candidate?.content?.parts ?? [])
    .map((part) => part.text || '')
    .join('\n')
    .trim();

  if (!rawText) {
    throw new Error('Gemini returned an empty response. Please try again.');
  }

  const chunks = usedGroundSearch
    ? candidate?.groundingMetadata?.groundingChunks ?? []
    : [];
  const groundingSources: GroundingSource[] = chunks
    .map((chunk) => ({
      url: chunk.web?.uri || '',
      title: chunk.web?.title || '',
    }))
    .filter((item) => Boolean(item.url));

  const searchQueries = usedGroundSearch
    ? candidate?.groundingMetadata?.webSearchQueries ?? []
    : [];

  const parsed = extractJsonFromGroundedText(rawText);
  if (freeTierFallback && !usedGroundSearch) {
    parsed.freeTierMode = true;
    parsed.groundingNotice = FREE_TIER_MODE_BADGE;
  }
  parsed.modelUsed = modelUsed;

  return normalizeAuditResult(
    parsed,
    input,
    'byok',
    groundingSources,
    searchQueries
  );
}

async function runServerAudit(
  input: AuditInput,
  settings: ApiSettings
): Promise<GeoAuditResult> {
  const response = await fetch('/api/audit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      ...input,
      liveWebSearch: settings.liveWebSearch,
      proPaidMode: settings.proPaidMode,
    }),
  });

  const payload = await response.json().catch(() => null);

  if (!response.ok) {
    const err = new Error(
      payload?.error || `Audit service error (${response.status}).`
    ) as Error & { code?: string };
    err.code = payload?.code;
    throw err;
  }

  const serverResult = payload as GeoAuditResult;
  return normalizeAuditResult(
    serverResult,
    input,
    'server',
    serverResult.groundingSources ?? [],
    serverResult.searchQueries ?? []
  );
}

export async function runDeepGeoAudit(
  input: AuditInput,
  settings: ApiSettings = getStoredApiSettings()
): Promise<GeoAuditResult> {
  const byokKey = getStoredApiKey();
  if (byokKey) {
    return runClientSideByokAudit(input, byokKey, settings);
  }
  return runServerAudit(input, settings);
}

export function buildMarkdownReport(
  input: AuditInput,
  result: GeoAuditResult
): string {
  const dateStr = result.generatedAt
    ? new Date(result.generatedAt).toLocaleString()
    : new Date().toLocaleString();

  const lines: string[] = [
    `# GEO Score Pro — Live Search-Grounded AI Citation Audit`,
    ``,
    `**Brand:** ${input.brandName}`,
    `**Website:** ${input.websiteUrl}`,
    `**Industry:** ${input.industry}`,
    `**Target Region:** ${input.targetRegion}`,
    `**Primary Offer:** ${input.primaryOffer}`,
    `**Strategic Goal:** ${input.goal}`,
    `**Competitors:** ${[input.competitorOne, input.competitorTwo].filter(Boolean).join(', ') || 'None specified'}`,
    `**Generated:** ${dateStr}`,
    ``,
    `---`,
    ``,
    `## Overall AI Citation Score: ${result.overallScore}/100 (Grade ${result.grade})`,
    ``,
    `${result.executiveSummary}`,
    ``,
    `### Dimension Breakdown`,
    `- **Entity Clarity:** ${result.subScores.entityClarity.score}/100 — ${result.subScores.entityClarity.verdict}`,
    `- **Schema Readiness:** ${result.subScores.schemaReadiness.score}/100 — ${result.subScores.schemaReadiness.verdict}`,
    `- **Quotable Authority:** ${result.subScores.quotableAuthority.score}/100 — ${result.subScores.quotableAuthority.verdict}`,
    `- **Competitor Edge:** ${result.subScores.competitorEdge.score}/100 — ${result.subScores.competitorEdge.verdict}`,
    ``,
    `---`,
    ``,
    `## Live Grounding Proof (Web Search Sources)`,
    ``,
  ];

  if (result.groundingNotice) {
    lines.push(`> ${result.groundingNotice}`, ``);
  }

  if (result.groundingSummary) {
    lines.push(result.groundingSummary, ``);
  }

  if (result.searchQueries.length > 0) {
    lines.push(`**Live Queries Executed:**`);
    result.searchQueries.forEach((q) => lines.push(`- \`${q}\``));
    lines.push(``);
  }

  if (result.groundingSources.length > 0) {
    lines.push(`**Sources & Citations Found on the Web (${result.groundingSources.length}):**`);
    result.groundingSources.forEach((s) =>
      lines.push(`- [${s.title}](${s.url})`)
    );
  } else {
    lines.push(`**Alert:** 0 live web citations were returned during search grounding.`);
  }

  lines.push(
    ``,
    `---`,
    ``,
    `## 1. Critical AI Blindspots & Fixes`,
    ``
  );

  result.blindspots.forEach((b, idx) => {
    lines.push(`### ${idx + 1}. ${b.title} [${b.severity}]`);
    lines.push(`- **Affected Engines:** ${b.affectedEngines.join(', ')}`);
    lines.push(`- **Expected Lift:** ${b.expectedLift}`);
    lines.push(`- **Why AI Skips This Brand:** ${b.whySkipped}`);
    lines.push(`- **Step-by-Step Fixes:**`);
    b.exactFixSteps.forEach((s) => lines.push(`  - ${s}`));
    lines.push(``);
  });

  lines.push(`---`, ``, `## 2. AI-Quotable Rewrites & FAQ Engine`, ``);
  lines.push(`### Hero Headline`);
  lines.push(`- **Before (Vague):** ${result.rewrites.heroHeadline.beforeVague}`);
  lines.push(`- **After (LLM-Optimized):** ${result.rewrites.heroHeadline.afterOptimized}`);
  lines.push(`- **Why It Works:** ${result.rewrites.heroHeadline.whyItWorks}`);
  lines.push(``);
  lines.push(`### Authority Bio`);
  lines.push(`- **Before (Vague):** ${result.rewrites.authorityBio.beforeVague}`);
  lines.push(`- **After (LLM-Optimized):** ${result.rewrites.authorityBio.afterOptimized}`);
  lines.push(`- **Why It Works:** ${result.rewrites.authorityBio.whyItWorks}`);
  lines.push(``);
  lines.push(`### High-Intent AI Extraction FAQs`);
  result.rewrites.faqs.forEach((faq, idx) => {
    lines.push(`**Q${idx + 1} (${faq.intentType}): ${faq.question}**`);
    lines.push(`${faq.answer}`);
    lines.push(``);
  });

  lines.push(`---`, ``, `## 3. Ready-to-Paste JSON-LD Schema`, ``);
  lines.push('```html');
  lines.push('<script type="application/ld+json">');
  lines.push(result.jsonLdSchema);
  lines.push('</script>');
  lines.push('```', ``);

  lines.push(`---`, ``, `## 4. Buyer Prompt Simulator`, ``);
  result.promptSimulations.forEach((p, idx) => {
    lines.push(`### Prompt ${idx + 1}: "${p.prompt}"`);
    lines.push(`- **Intent:** ${p.buyerIntent} | **Platform:** ${p.targetPlatform} | **Citation Likelihood:** ${p.citationLikelihood}`);
    lines.push(`- **Predicted AI Behavior:** ${p.predictedBehavior}`);
    lines.push(`- **Winning Move:** ${p.winningMove}`);
    lines.push(``);
  });

  lines.push(`---`, ``, `## 5. 30-Day Authority Checklist`, ``);
  result.checklist.forEach((item) => {
    lines.push(`- [ ] **${item.week} (${item.dayWindow}):** ${item.task} _(${item.impactArea})_`);
  });

  return lines.join('\n');
}
