import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';
import type { DioramaPatch } from './src/types/diorama.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '64kb' }));

const PORT = Number(process.env.PORT) || 3000;

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

const DIORAMA_SCHEMA = {
  type: 'object',
  properties: {
    summary: {
      type: 'string',
      description: 'Short 1-sentence human description of the changes applied to the diorama.',
    },
    replaceExisting: {
      type: 'boolean',
      description:
        'True only if the user explicitly asks to reset, clear, replace, or start fresh with a whole new island scene. False when adding to or adjusting weather of the existing island.',
    },
    atmosphere: {
      type: 'object',
      properties: {
        timeOfDay: { type: 'string', enum: ['dawn', 'day', 'sunset', 'night'] },
        weather: {
          type: 'string',
          enum: ['clear', 'breezy', 'misty', 'rain', 'storm', 'snow'],
        },
        biome: {
          type: 'string',
          enum: ['lush', 'tropical', 'autumn', 'nordic', 'volcanic'],
        },
        windSpeed: { type: 'number', description: '0.0 calm to 1.0 gale' },
        waveHeight: { type: 'number', description: '0.0 glassy to 1.0 rough swell' },
        cloudCover: { type: 'number', description: '0.0 clear sky to 1.0 overcast' },
        fogDensity: { type: 'number', description: '0.0 crisp air to 1.0 thick mist' },
        rainIntensity: { type: 'number', description: '0.0 dry to 1.0 heavy downpour' },
        snowIntensity: { type: 'number', description: '0.0 none to 1.0 heavy snowfall' },
        lightningEnabled: { type: 'boolean' },
        beaconActive: {
          type: 'boolean',
          description: 'True during night, sunset, dawn, storm, fog, or whenever a lighthouse beacon should glow.',
        },
      },
    },
    addProps: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          kind: {
            type: 'string',
            enum: ['pine', 'palm', 'oak', 'lighthouse', 'sailboat', 'trawler', 'cottage', 'pier', 'rock'],
          },
          count: { type: 'integer', description: 'Number of items to spawn (1 to 16).' },
          zone: {
            type: 'string',
            enum: ['summit', 'hillside', 'coast', 'beach', 'cove', 'sea'],
          },
          styleVariant: {
            type: 'string',
            enum: ['default', 'red-white', 'stone', 'blossom', 'autumn'],
          },
        },
        required: ['kind', 'count'],
      },
    },
    removeProps: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          kind: {
            type: 'string',
            enum: ['all', 'pine', 'palm', 'oak', 'lighthouse', 'sailboat', 'trawler', 'cottage', 'pier', 'rock'],
          },
          count: { type: 'integer' },
        },
        required: ['kind'],
      },
    },
  },
  required: ['summary'],
};

const SYSTEM_INSTRUCTION = `You are the scene director for Islecraft, an interactive 3D miniature coastal island diorama.
Translate the user's natural-language weather or landscape idea into a structured JSON patch.

Rules:
1. Only set atmosphere fields that match or are implied by the user's prompt. If they only say "add 4 pine trees", omit atmosphere changes so the current weather remains intact.
2. Map trees intelligently:
   - tropical / beach / warm / island -> "palm"
   - alpine / misty / snowy / nordic / forest -> "pine"
   - autumn / oak / cherry blossom / meadow -> "oak" (use styleVariant "blossom" for cherry blossoms or spring, "autumn" for fall foliage)
3. Place lighthouses on "summit" or "coast" (default "red-white", or "stone" if specified). Activate beaconActive=true if dusk/night/storm/foggy or if they mention glowing/shining lighthouse.
4. Boats ("sailboat" or "trawler") belong in "sea" or "cove". Piers belong in "cove" or "beach". Cottages belong on "hillside" or "cove".
5. Keep counts realistic for a miniature diorama (trees: 2-12, boats: 1-4, lighthouses: 1-2, cottages: 1-3, piers: 1-2, rocks: 2-6).
6. If the user asks to remove/clear specific items or everything, populate removeProps.
7. Set replaceExisting=true ONLY if they describe a brand-new full scene or say "reset/clear and build...".
8. Keep summary concise, warm, and descriptive in plain English (under 14 words).`;

app.post('/api/interpret', async (req: Request, res: Response) => {
  const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
  if (!prompt) {
    res.status(400).json({ error: 'Please enter a weather or landscape idea.' });
    return;
  }
  if (prompt.length > 400) {
    res.status(400).json({ error: 'Prompt is too long. Please keep it under 400 characters.' });
    return;
  }

  if (!ai) {
    res.status(503).json({
      error:
        'Gemini API key is not configured. Add GEMINI_API_KEY in Settings > Secrets, or use the quick scene controls below.',
    });
    return;
  }

  const currentContext = req.body?.context ? JSON.stringify(req.body.context) : '{}';

  try {
    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      input: `Current diorama state: ${currentContext}\nUser idea: "${prompt}"`,
      system_instruction: SYSTEM_INSTRUCTION,
      store: false,
      generation_config: {
        thinking_level: 'low',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: DIORAMA_SCHEMA,
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      res.status(502).json({ error: 'The model returned an empty response. Please try rephrasing.' });
      return;
    }

    const patch = JSON.parse(rawText) as DioramaPatch;
    res.json({ patch });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Failed to interpret diorama prompt.';
    const status = message.includes('403') || message.includes('PERMISSION_DENIED') ? 403 : 500;
    res.status(status).json({ error: message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Islecraft server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
