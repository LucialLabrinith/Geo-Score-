import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import {
  buildGroundedGeoAuditPrompt,
  deduplicateGroundingSources,
  extractJsonFromGroundedText,
} from './src/lib/geoSchema.ts';
import type { AuditInput, GroundingSource } from './src/types/geo.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

const FREE_TIER_MODE_BADGE =
  'Generated in Free-Tier Mode (Add Tier 1 billing in AI Studio for Live Web Search)';

function isQuotaOrPermissionError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes('429') ||
    msg.includes('400') ||
    msg.includes('403') ||
    msg.includes('quota') ||
    msg.includes('too_many_requests') ||
    msg.includes('resource_exhausted') ||
    msg.includes('permission') ||
    msg.includes('billing')
  );
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      serverKeyConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  app.post('/api/audit', async (req, res) => {
    const apiKey = process.env.GEMINI_API_KEY?.trim();
    if (!apiKey) {
      res.status(400).json({
        code: 'MISSING_API_KEY',
        error:
          'No Gemini API key detected. Open the API Key Vault in the top bar to save your free Gemini API key.',
      });
      return;
    }

    const body = req.body as
      | (AuditInput & { liveWebSearch?: boolean; proPaidMode?: boolean })
      | undefined;

    if (!body || !body.brandName?.trim() || !body.websiteUrl?.trim()) {
      res.status(400).json({
        code: 'INVALID_INPUT',
        error: 'Brand name and website URL are required to run an audit.',
      });
      return;
    }

    const liveWebSearch = body.liveWebSearch !== false;
    const proPaidMode = body.proPaidMode === true;

    const modelCascade = proPaidMode
      ? ['gemini-2.5-pro', 'gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-4-hydrogen']
      : ['gemini-2.5-flash', 'gemini-2.5-flash-lite', 'gemini-3.5-flash-lite'];

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const { systemInstruction, userPrompt } = buildGroundedGeoAuditPrompt(body);

      let interaction: Awaited<ReturnType<typeof ai.interactions.create>> | null = null;
      let usedGroundSearch = false;
      let freeTierMode = !liveWebSearch;
      let groundingNotice: string | undefined;
      let modelUsed = modelCascade[0];
      let lastErr: unknown;

      // Phase 1: Try WITH google_search if Live Web Search is enabled
      if (liveWebSearch) {
        for (const model of modelCascade) {
          try {
            interaction = await ai.interactions.create({
              model,
              input: userPrompt,
              system_instruction: systemInstruction,
              tools: [{ type: 'google_search' }],
              store: false,
            });
            usedGroundSearch = true;
            modelUsed = model;
            break;
          } catch (err) {
            lastErr = err;
            if (isQuotaOrPermissionError(err)) {
              freeTierMode = true;
              break;
            }
          }
        }
      }

      // Phase 2: Automatic Free-Tier fallback WITHOUT google_search
      if (!interaction) {
        const directInstruction = `${systemInstruction}\n\nNOTE: External web search grounding is disabled or in Free-Tier Mode for this request. Complete every JSON audit field thoroughly using your training knowledge, brand positioning benchmarks, and GEO best practices.`;

        for (const model of modelCascade) {
          try {
            interaction = await ai.interactions.create({
              model,
              input: userPrompt,
              system_instruction: directInstruction,
              ...(model.startsWith('gemini-4-')
                ? { generation_config: { thinking_level: 'low' } }
                : {}),
              store: false,
            });
            modelUsed = model;
            freeTierMode = true;
            groundingNotice = FREE_TIER_MODE_BADGE;
            break;
          } catch (err) {
            lastErr = err;
          }
        }
      }

      if (!interaction) {
        throw lastErr || new Error('Gemini audit request failed.');
      }

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({
          error: 'Gemini returned an empty audit payload. Please try again.',
        });
        return;
      }

      const rawSources: GroundingSource[] = [];
      const searchQueries: string[] = [];

      if (usedGroundSearch) {
        for (const step of interaction.steps ?? []) {
          const s = step as {
            type?: string;
            arguments?: { queries?: string[] };
            result?: Array<{ url?: string; title?: string }>;
            content?: Array<{
              type?: string;
              annotations?: Array<{
                type?: string;
                url?: string;
                title?: string;
              }>;
            }>;
          };

          if (s.type === 'google_search_call' && Array.isArray(s.arguments?.queries)) {
            for (const q of s.arguments.queries) {
              if (typeof q === 'string' && q.trim()) {
                searchQueries.push(q.trim());
              }
            }
          } else if (s.type === 'google_search_result' && Array.isArray(s.result)) {
            for (const item of s.result) {
              if (item?.url) {
                rawSources.push({
                  url: item.url,
                  title: item.title || item.url,
                });
              }
            }
          } else if (s.type === 'model_output') {
            for (const block of s.content ?? []) {
              if (block.type === 'text') {
                for (const ann of block.annotations ?? []) {
                  if (ann.type === 'url_citation' && ann.url) {
                    rawSources.push({
                      url: ann.url,
                      title: ann.title || ann.url,
                    });
                  }
                }
              }
            }
          }
        }
      }

      const parsed = extractJsonFromGroundedText(rawText);
      const groundingSources = deduplicateGroundingSources(rawSources);

      res.json({
        ...parsed,
        freeTierMode,
        modelUsed,
        groundingNotice,
        groundingSources,
        searchQueries: Array.from(new Set(searchQueries)),
      });
    } catch (error) {
      const rawMsg =
        error instanceof Error ? error.message : 'Unexpected Gemini API error.';
      const isQuota = isQuotaOrPermissionError(error);
      res.status(isQuota ? 429 : 500).json({
        code: isQuota ? 'QUOTA_EXCEEDED' : 'AUDIT_ERROR',
        error: isQuota
          ? 'Free-tier quota on the shared demo key is temporarily busy. Open the API Key Vault to use your own Gemini API key or retry in 30 seconds.'
          : rawMsg,
      });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`GEO Score Pro server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
