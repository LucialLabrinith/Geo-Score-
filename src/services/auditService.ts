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

export function getStoredApiKey(): string {
  try {
    return localStorage.getItem(API_KEY_STORAGE_KEY)?.trim() || '';
  } catch {
    return '';
  }
}

export function saveStoredApiKey(key: string): void {
  try {
    const trimmed = key.trim();
    if (trimmed) {
      localStorage.setItem(API_KEY_STORAGE_KEY, trimmed);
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
    message?: string;
    status?: string;
  };
}

async function callGroundedGenerateContent(
  model: string,
  apiKey: string,
  systemInstruction: string,
  userPrompt: string
): Promise<{ status: number; payload: GeminiRestResponse | null }> {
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
        tools: [{ googleSearch: {} }],
        generationConfig: {
          temperature: 0.25,
        },
      }),
    }
  );

  const payload = (await response.json().catch(() => null)) as GeminiRestResponse | null;
  return { status: response.status, payload };
}

async function runClientSideByokAudit(
  input: AuditInput,
  apiKey: string
): Promise<GeoAuditResult> {
  const { systemInstruction, userPrompt } = buildGroundedGeoAuditPrompt(input);

  // Primary: gemini-2.5-flash with live Google Search grounding
  let { status, payload } = await callGroundedGenerateContent(
    'gemini-2.5-flash',
    apiKey,
    systemInstruction,
    userPrompt
  );

  // Seamless fallback if user's newer API key returns 404 for gemini-2.5-flash
  if (status === 404) {
    const fallback = await callGroundedGenerateContent(
      'gemini-3.5-flash-lite',
      apiKey,
      systemInstruction,
      userPrompt
    );
    status = fallback.status;
    payload = fallback.payload;
  }

  if (status < 200 || status >= 300) {
    const message =
      payload?.error?.message ||
      `Gemini API returned status ${status}. Verify your API key in the API Key Vault.`;
    throw new Error(message);
  }

  const candidate = payload?.candidates?.[0];
  const rawText = (candidate?.content?.parts ?? [])
    .map((part) => part.text || '')
    .join('\n')
    .trim();

  if (!rawText) {
    throw new Error('Gemini returned an empty response. Please try again.');
  }

  const chunks = candidate?.groundingMetadata?.groundingChunks ?? [];
  const groundingSources: GroundingSource[] = chunks
    .map((chunk) => ({
      url: chunk.web?.uri || '',
      title: chunk.web?.title || '',
    }))
    .filter((item) => Boolean(item.url));

  const searchQueries = candidate?.groundingMetadata?.webSearchQueries ?? [];

  const parsed = extractJsonFromGroundedText(rawText);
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
