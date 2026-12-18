import {
  buildGroundedGeoAuditPrompt,
  extractJsonFromGroundedText,
  normalizeAuditResult,
} from '../lib/geoSchema';
import type {
  AuditInput,
  GeoAuditResult,
  GroundingSource,
} from '../types/geo';

export const API_KEY_STORAGE_KEY = 'geo_score_pro_gemini_api_key';
export const LICENSE_STORAGE_KEY = 'geo_score_pro_license_key';
export const CHECKLIST_STORAGE_PREFIX = 'geo_score_pro_checklist_';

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
  rawKey: string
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
    // 1. Instant key validation against models endpoint (zero token consumption)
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

    // 2. Test direct generation quota on active fast models
    let workingDirectModel = '';
    let lastQuotaMessage = '';
    for (const model of ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-2.5-flash-lite', 'gemini-4-hydrogen']) {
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

    // 3. Probe whether Google Search Grounding tool is also enabled on this key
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
      headline: `Accepted & Ready for Audits (${workingDirectModel})`,
      detail:
        'Your key works for full GEO Score Pro audits. Note: Google Search Grounding is rate-limited on this free-tier key, so audits will automatically run in Direct Gemini Mode without throwing a 429 error.',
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
  rawApiKey: string
): Promise<GeoAuditResult> {
  const apiKey = sanitizeApiKey(rawApiKey);
  const { systemInstruction, userPrompt } = buildGroundedGeoAuditPrompt(input);

  const groundedModels = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-2.5-flash'];
  const directModels = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-2.5-flash-lite', 'gemini-4-hydrogen'];

  let succeededPayload: GeminiRestResponse | null = null;
  let usedGroundSearch = false;
  let groundingNotice: string | undefined;
  let sawQuotaOnSearch = false;
  let lastStatus = 0;
  let lastPayload: GeminiRestResponse | null = null;

  // Phase 1: Attempt live Google Search Grounding across supported models
  for (const model of groundedModels) {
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
      break;
    }

    if (isQuotaError(status, payload)) {
      sawQuotaOnSearch = true;
    }
  }

  // Phase 2: Free-tier AI Studio keys frequently return 429 for googleSearch tool even when
  // direct model quota is healthy. Automatically fall back to direct JSON audit analysis.
  if (!succeededPayload) {
    const directInstruction = `${systemInstruction}\n\nNOTE: External web search tool is unavailable for this request. Complete every JSON field thoroughly using your knowledge of the brand, market positioning, industry benchmarks, and GEO best practices.`;

    for (const model of directModels) {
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
        groundingNotice = sawQuotaOnSearch
          ? 'Your Gemini API key is accepted, but live Google Search Grounding hit a free-tier quota limit (429). This audit was completed using Direct Gemini Analysis without external live search URLs.'
          : 'Live Google Search Grounding was unavailable on this model tier. This audit was completed using Direct Gemini Analysis.';
        break;
      }
    }
  }

  if (!succeededPayload) {
    if (isQuotaError(lastStatus, lastPayload)) {
      const err = new Error(
        `Google AI Studio returned a 429 quota limit across all Gemini models for this API key (${lastPayload?.error?.message || 'RESOURCE_EXHAUSTED'}). Brand-new keys can take a few minutes to activate or may require billing enabled for Search Grounding. Open API Key Vault to verify or clear your key to use the server key if available.`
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
  if (groundingNotice && !parsed.groundingNotice) {
    parsed.groundingNotice = groundingNotice;
  }

  return normalizeAuditResult(
    parsed,
    input,
    'byok',
    groundingSources,
    searchQueries
  );
}

async function runServerAudit(input: AuditInput): Promise<GeoAuditResult> {
  const response = await fetch('/api/audit', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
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

export async function runDeepGeoAudit(input: AuditInput): Promise<GeoAuditResult> {
  const byokKey = getStoredApiKey();
  if (byokKey) {
    return runClientSideByokAudit(input, byokKey);
  }
  return runServerAudit(input);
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
