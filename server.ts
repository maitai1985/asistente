import 'dotenv/config';
import express, { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Content } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function isSafeExternalUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }
    const host = parsed.hostname.toLowerCase();
    if (
      host === '169.254.169.254' ||
      host === 'metadata.google.internal' ||
      host.endsWith('.internal')
    ) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

interface IncomingMessage {
  role: 'user' | 'assistant' | 'system';
  content: string;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  // Health endpoint
  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  // Server-side Gemini streaming chat endpoint
  app.post('/api/gemini/chat', async (req: Request, res: Response) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'La clave GEMINI_API_KEY no está configurada en el entorno del servidor. Configúrala en Settings > Secrets o selecciona Ollama / Hermes / API externa.',
      });
      return;
    }

    const { messages, systemPrompt, model } = req.body as {
      messages?: IncomingMessage[];
      systemPrompt?: string;
      model?: string;
    };

    if (!Array.isArray(messages) || messages.length === 0) {
      res.status(400).json({ error: 'Se requiere al menos un mensaje.' });
      return;
    }

    const allowedModels = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'];
    const selectedModel =
      model && allowedModels.includes(model) ? model : 'gemini-4-hydrogen';

    const contents: Content[] = messages
      .filter((m) => m.role !== 'system' && m.content.trim().length > 0)
      .map((m) => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }],
      }));

    if (contents.length === 0) {
      res.status(400).json({ error: 'El historial no contiene mensajes válidos.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');

    const abortController = new AbortController();
    req.on('close', () => {
      abortController.abort();
    });

    try {
      const responseStream = await ai.models.generateContentStream({
        model: selectedModel,
        contents,
        config: systemPrompt?.trim()
          ? { systemInstruction: systemPrompt.trim() }
          : undefined,
      });

      for await (const chunk of responseStream) {
        if (abortController.signal.aborted) break;
        const delta = chunk.text;
        if (delta) {
          res.write(`data: ${JSON.stringify({ delta })}\n\n`);
        }
      }

      if (!abortController.signal.aborted) {
        res.write(`data: ${JSON.stringify({ done: true })}\n\n`);
      }
      res.end();
    } catch (error: unknown) {
      const errMsg =
        error instanceof Error
          ? error.message
          : 'Error al comunicarse con Gemini.';
      if (!res.headersSent) {
        res.status(500).json({ error: errMsg });
      } else {
        res.write(`data: ${JSON.stringify({ error: errMsg })}\n\n`);
        res.end();
      }
    }
  });

  // Optional CORS proxy for remote Ollama / Hermes / OpenAI-compatible APIs
  app.post('/api/proxy/chat', async (req: Request, res: Response) => {
    const { targetUrl, headers: customHeaders, body } = req.body as {
      targetUrl?: string;
      headers?: Record<string, string>;
      body?: unknown;
    };

    if (!targetUrl || !isSafeExternalUrl(targetUrl)) {
      res.status(400).json({ error: 'URL de destino no válida o no permitida.' });
      return;
    }

    const abortController = new AbortController();
    req.on('close', () => {
      abortController.abort();
    });

    try {
      const safeHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
      };
      if (customHeaders && typeof customHeaders === 'object') {
        for (const [k, v] of Object.entries(customHeaders)) {
          if (typeof v === 'string' && k.toLowerCase() !== 'host') {
            safeHeaders[k] = v;
          }
        }
      }

      const upstream = await fetch(targetUrl, {
        method: 'POST',
        headers: safeHeaders,
        body: JSON.stringify(body ?? {}),
        signal: abortController.signal,
      });

      const contentType =
        upstream.headers.get('content-type') || 'application/octet-stream';
      res.status(upstream.status);
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'no-cache');

      if (!upstream.body) {
        const text = await upstream.text();
        res.send(text);
        return;
      }

      const reader = upstream.body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        if (abortController.signal.aborted) {
          await reader.cancel();
          break;
        }
        res.write(Buffer.from(value));
      }
      res.end();
    } catch (error: unknown) {
      if (abortController.signal.aborted) {
        res.end();
        return;
      }
      const message =
        error instanceof Error
          ? error.message
          : 'No se pudo conectar con la API remota.';
      if (!res.headersSent) {
        res.status(502).json({ error: message });
      } else {
        res.end();
      }
    }
  });

  // Proxy for model discovery & connection testing
  app.post('/api/proxy/models', async (req: Request, res: Response) => {
    const { targetUrl, headers: customHeaders } = req.body as {
      targetUrl?: string;
      headers?: Record<string, string>;
    };

    if (!targetUrl || !isSafeExternalUrl(targetUrl)) {
      res.status(400).json({ error: 'URL de destino no válida o no permitida.' });
      return;
    }

    try {
      const safeHeaders: Record<string, string> = {};
      if (customHeaders && typeof customHeaders === 'object') {
        for (const [k, v] of Object.entries(customHeaders)) {
          if (typeof v === 'string' && k.toLowerCase() !== 'host') {
            safeHeaders[k] = v;
          }
        }
      }

      const upstream = await fetch(targetUrl, {
        method: 'GET',
        headers: safeHeaders,
      });
      const text = await upstream.text();
      res.status(upstream.status);
      res.setHeader(
        'Content-Type',
        upstream.headers.get('content-type') || 'application/json'
      );
      res.send(text);
    } catch (error: unknown) {
      const message =
        error instanceof Error
          ? error.message
          : 'No se pudo consultar el endpoint remoto.';
      res.status(502).json({ error: message });
    }
  });

  // Vite dev middleware or static production serving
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
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
