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

    const input = req.body as AuditInput | undefined;
    if (!input || !input.brandName?.trim() || !input.websiteUrl?.trim()) {
      res.status(400).json({
        code: 'INVALID_INPUT',
        error: 'Brand name and website URL are required to run an audit.',
      });
      return;
    }

    try {
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
      });

      const { systemInstruction, userPrompt } =
        buildGroundedGeoAuditPrompt(input);

      let interaction;
      let groundingNotice: string | undefined;

      try {
        interaction = await ai.interactions.create({
          model: 'gemini-3.5-flash-lite',
          input: userPrompt,
          system_instruction: systemInstruction,
          tools: [{ type: 'google_search' }],
          store: false,
        });
      } catch (searchErr) {
        const errMsg =
          searchErr instanceof Error ? searchErr.message : String(searchErr);
        const isQuota =
          errMsg.includes('429') ||
          errMsg.toLowerCase().includes('quota') ||
          errMsg.toLowerCase().includes('too_many_requests');

        if (!isQuota) {
          throw searchErr;
        }

        // Transparently run real Gemini analysis without live search tool when shared server search quota is exhausted
        groundingNotice =
          'Shared server Search Grounding quota is temporarily exhausted. The audit below was generated live by Gemini without external web search URLs—save your own free Gemini API key in the API Key Vault for real-time Google Search grounding.';
        try {
          interaction = await ai.interactions.create({
            model: 'gemini-3.5-flash-lite',
            input: userPrompt,
            system_instruction: systemInstruction,
            store: false,
          });
        } catch {
          interaction = await ai.interactions.create({
            model: 'gemini-4-hydrogen',
            input: userPrompt,
            system_instruction: systemInstruction,
            generation_config: { thinking_level: 'low' },
            store: false,
          });
        }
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

      const parsed = extractJsonFromGroundedText(rawText);
      const groundingSources = deduplicateGroundingSources(rawSources);

      res.json({
        ...parsed,
        groundingNotice,
        groundingSources,
        searchQueries: Array.from(new Set(searchQueries)),
      });
    } catch (error) {
      const rawMsg =
        error instanceof Error ? error.message : 'Unexpected Gemini API error.';
      const isQuota =
        rawMsg.includes('429') ||
        rawMsg.toLowerCase().includes('quota') ||
        rawMsg.toLowerCase().includes('too_many_requests');
      res.status(isQuota ? 429 : 500).json({
        code: isQuota ? 'QUOTA_EXCEEDED' : 'AUDIT_ERROR',
        error: isQuota
          ? 'Live Search Grounding quota on the shared demo key is temporarily busy. Open the API Key Vault to use your own free Gemini API key or retry in 30 seconds.'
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
