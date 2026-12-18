import type {
  AuditInput,
  GeoAuditResult,
  GroundingSource,
} from '../types/geo.ts';

export function buildGroundedGeoAuditPrompt(input: AuditInput): {
  systemInstruction: string;
  userPrompt: string;
} {
  let hostname = input.websiteUrl.trim();
  try {
    const parsed = new URL(
      hostname.startsWith('http') ? hostname : `https://${hostname}`
    );
    hostname = parsed.hostname.replace(/^www\./, '');
  } catch {
    hostname = hostname.replace(/^https?:\/\//, '').split('/')[0];
  }

  const systemInstruction = `You are a Principal Generative Engine Optimization (GEO) & AI Search Visibility Architect with live Google Search access.

CRITICAL INSTRUCTIONS:
1. You MUST actively use the Google Search tool before scoring or writing your audit. Execute live web searches for:
   a) "${input.brandName} ${input.targetRegion}" and "${input.brandName} ${input.industry}" to discover what live web pages, reviews, directories, press, or brand mentions actually exist right now.
   b) "Best ${input.industry} in ${input.targetRegion}" to observe which real competitors currently dominate search and AI citations.
   c) "site:${hostname}" or "${input.websiteUrl}" to check whether the exact website URL is indexed and what live metadata or public facts appear.
2. Ground EVERY score, blindspot, rewrite, competitor comparison, and prompt simulation in what your live web searches actually found (or failed to find).
3. Score realistically (typically 25–78 for unoptimized brands; lower if the website or brand has sparse or zero live web citations).
4. Return ONLY a strictly valid JSON object wrapped inside \`\`\`json and \`\`\` markdown code fences. Do not add commentary before or after the code block.
5. Do not put unescaped double quotes or raw line breaks inside JSON string values.`;

  const userPrompt = `Run a live Google Search-grounded AI Search Visibility & Citation Audit for:

- Brand / Business Name: ${input.brandName}
- Website URL: ${input.websiteUrl}
- Industry / Niche: ${input.industry}
- Target City / Region: ${input.targetRegion}
- Primary Product / Service: ${input.primaryOffer}
- Competitor 1: ${input.competitorOne || 'Not specified'}
- Competitor 2: ${input.competitorTwo || 'Not specified'}
- Strategic Goal: ${input.goal}

First perform the 3 live Google Searches described in your instructions, then output a single \`\`\`json ... \`\`\` block matching this exact JSON structure:

\`\`\`json
{
  "overallScore": 54,
  "grade": "C+",
  "executiveSummary": "2-3 sentence diagnosis grounded in what live search actually revealed about the brand and its citation gaps.",
  "groundingSummary": "1-2 sentences summarizing the live web footprint, indexed pages, directories, and competitor dominance observed via Google Search.",
  "subScores": {
    "entityClarity": {
      "score": 52,
      "label": "Entity Clarity",
      "verdict": "Concise 1-line verdict grounded in live web findings."
    },
    "schemaReadiness": {
      "score": 41,
      "label": "Schema Readiness",
      "verdict": "Concise 1-line verdict."
    },
    "quotableAuthority": {
      "score": 58,
      "label": "Quotable Authority",
      "verdict": "Concise 1-line verdict."
    },
    "competitorEdge": {
      "score": 48,
      "label": "Competitor Edge",
      "verdict": "Concise 1-line verdict comparing against live search rivals."
    }
  },
  "blindspots": [
    {
      "id": "bs-1",
      "title": "Specific blindspot title",
      "severity": "Critical",
      "affectedEngines": ["ChatGPT", "Gemini", "Perplexity"],
      "whySkipped": "Concrete explanation citing live search observations.",
      "exactFixSteps": ["Step 1...", "Step 2...", "Step 3..."],
      "expectedLift": "+14 pts Entity Clarity"
    }
  ],
  "rewrites": {
    "heroHeadline": {
      "beforeVague": "Typical vague headline",
      "afterOptimized": "Entity-explicit, LLM-quotable headline",
      "whyItWorks": "Why LLMs extract this cleanly."
    },
    "authorityBio": {
      "beforeVague": "Vague generic bio",
      "afterOptimized": "Fact-dense 2-3 sentence authority bio citing brand, region, offer, and proof points.",
      "whyItWorks": "Why AI engines cite this verbatim."
    },
    "faqs": [
      {
        "question": "High-intent buyer question 1",
        "answer": "Self-contained 2-3 sentence answer with explicit entity facts.",
        "intentType": "Pricing & Scope"
      }
    ]
  },
  "jsonLdSchema": "{\\"@context\\":\\"https://schema.org\\",\\"@graph\\":[...]}",
  "promptSimulations": [
    {
      "prompt": "Realistic buyer prompt",
      "buyerIntent": "High Commercial Intent",
      "targetPlatform": "ChatGPT / Perplexity",
      "citationLikelihood": "Low",
      "predictedBehavior": "What AI currently answers based on live search results.",
      "winningMove": "Exact content or citation move to win this prompt."
    }
  ],
  "checklist": [
    {
      "id": "task-1",
      "week": "Week 1 · Entity & Index Foundation",
      "dayWindow": "Days 1–3",
      "task": "Concrete action item",
      "impactArea": "Entity Clarity"
    }
  ]
}
\`\`\`

Requirements for array counts:
- blindspots: 4 to 5 items (severity must be "Critical", "High", or "Medium")
- rewrites.faqs: exactly 5 items
- promptSimulations: exactly 5 items (citationLikelihood must be "Low", "Moderate", or "High")
- checklist: 8 to 10 items spanning Weeks 1–4
- jsonLdSchema: valid stringified JSON-LD containing @context https://schema.org and @graph with Organization or LocalBusiness plus FAQPage`;

  return { systemInstruction, userPrompt };
}

export function extractJsonFromGroundedText(rawText: string): GeoAuditResult {
  const trimmed = rawText.trim();

  // 1. Prefer explicit ```json ... ``` fence
  const jsonFenceMatch = trimmed.match(/```json\s*([\s\S]*?)```/i);
  if (jsonFenceMatch?.[1]) {
    return JSON.parse(jsonFenceMatch[1].trim()) as GeoAuditResult;
  }

  // 2. Fallback to any ``` ... ``` fence
  const anyFenceMatch = trimmed.match(/```\s*([\s\S]*?)```/);
  if (anyFenceMatch?.[1]) {
    return JSON.parse(anyFenceMatch[1].trim()) as GeoAuditResult;
  }

  // 3. Fallback to outermost JSON object slice
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1)) as GeoAuditResult;
  }

  throw new Error(
    'Unable to parse structured audit JSON from the grounded Gemini response.'
  );
}

export function deduplicateGroundingSources(
  sources: GroundingSource[]
): GroundingSource[] {
  const seen = new Set<string>();
  const cleaned: GroundingSource[] = [];

  for (const src of sources) {
    const url = src.url?.trim();
    if (!url || !/^https?:\/\//i.test(url)) continue;
    const normalized = url.replace(/\/+$/, '');
    if (seen.has(normalized)) continue;
    seen.add(normalized);

    let domain = src.domain;
    if (!domain) {
      try {
        domain = new URL(url).hostname.replace(/^www\./, '');
      } catch {
        domain = undefined;
      }
    }

    cleaned.push({
      title: src.title?.trim() || domain || url,
      url,
      domain,
    });
  }

  return cleaned;
}

export function normalizeAuditResult(
  raw: GeoAuditResult,
  input: AuditInput,
  source: 'byok' | 'server',
  groundingSources: GroundingSource[] = [],
  searchQueries: string[] = []
): GeoAuditResult {
  const clamp = (n: number) =>
    Math.max(0, Math.min(100, Math.round(Number(n) || 0)));

  let formattedJsonLd = '';
  try {
    const parsed =
      typeof raw.jsonLdSchema === 'string'
        ? JSON.parse(raw.jsonLdSchema.replace(/```json|```/g, '').trim())
        : raw.jsonLdSchema;
    formattedJsonLd = JSON.stringify(parsed, null, 2);
  } catch {
    const entityType =
      input.goal === 'Local Dominance'
        ? 'LocalBusiness'
        : input.goal === 'E-Commerce Product Citations'
          ? 'Store'
          : 'Organization';
    const cleanUrl = input.websiteUrl.startsWith('http')
      ? input.websiteUrl
      : `https://${input.websiteUrl}`;

    const fallbackGraph = {
      '@context': 'https://schema.org',
      '@graph': [
        {
          '@type': entityType,
          '@id': `${cleanUrl}/#organization`,
          name: input.brandName,
          url: cleanUrl,
          description: `${input.brandName} specializes in ${input.primaryOffer} for ${input.industry} clients in ${input.targetRegion}.`,
          areaServed: input.targetRegion,
          knowsAbout: [input.industry, input.primaryOffer],
        },
        {
          '@type': 'FAQPage',
          mainEntity: (raw.rewrites?.faqs || []).map((faq) => ({
            '@type': 'Question',
            name: faq.question,
            acceptedAnswer: {
              '@type': 'Answer',
              text: faq.answer,
            },
          })),
        },
      ],
    };
    formattedJsonLd = JSON.stringify(fallbackGraph, null, 2);
  }

  const dedupedSources = deduplicateGroundingSources(
    groundingSources.length > 0 ? groundingSources : raw.groundingSources || []
  );

  const uniqueQueries = Array.from(
    new Set(
      (searchQueries.length > 0 ? searchQueries : raw.searchQueries || [])
        .map((q) => q.trim())
        .filter(Boolean)
    )
  );

  return {
    ...raw,
    overallScore: clamp(raw.overallScore),
    groundingNotice: raw.groundingNotice,
    freeTierMode: Boolean(raw.freeTierMode),
    modelUsed: raw.modelUsed,
    groundingSources: dedupedSources,
    searchQueries: uniqueQueries,
    subScores: {
      entityClarity: {
        ...raw.subScores?.entityClarity,
        label: 'Entity Clarity',
        score: clamp(raw.subScores?.entityClarity?.score),
        verdict: raw.subScores?.entityClarity?.verdict || '',
      },
      schemaReadiness: {
        ...raw.subScores?.schemaReadiness,
        label: 'Schema Readiness',
        score: clamp(raw.subScores?.schemaReadiness?.score),
        verdict: raw.subScores?.schemaReadiness?.verdict || '',
      },
      quotableAuthority: {
        ...raw.subScores?.quotableAuthority,
        label: 'Quotable Authority',
        score: clamp(raw.subScores?.quotableAuthority?.score),
        verdict: raw.subScores?.quotableAuthority?.verdict || '',
      },
      competitorEdge: {
        ...raw.subScores?.competitorEdge,
        label: 'Competitor Edge',
        score: clamp(raw.subScores?.competitorEdge?.score),
        verdict: raw.subScores?.competitorEdge?.verdict || '',
      },
    },
    jsonLdSchema: formattedJsonLd,
    generatedAt: new Date().toISOString(),
    source,
  };
}
