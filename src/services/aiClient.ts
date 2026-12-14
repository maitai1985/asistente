import { AppSettings, ConnectionTestResult, Message, ProviderId } from '../types/chat';

interface StreamOptions {
  provider: ProviderId;
  settings: AppSettings;
  messages: Message[];
  systemPrompt: string;
  signal: AbortSignal;
  onChunk: (delta: string) => void;
}

function normalizeBaseUrl(url: string): string {
  return url.trim().replace(/\/+$/, '');
}

function buildOpenAIChatUrl(baseUrl: string): string {
  const clean = normalizeBaseUrl(baseUrl);
  if (clean.endsWith('/chat/completions')) return clean;
  if (clean.endsWith('/v1')) return `${clean}/chat/completions`;
  return `${clean}/v1/chat/completions`;
}

function buildOpenAIModelsUrl(baseUrl: string): string {
  const clean = normalizeBaseUrl(baseUrl);
  if (clean.endsWith('/chat/completions')) {
    return clean.replace(/\/chat\/completions$/, '/models');
  }
  if (clean.endsWith('/v1')) return `${clean}/models`;
  return `${clean}/v1/models`;
}

async function readSSEStream(
  response: Response,
  onDelta: (delta: string) => void,
  signal: AbortSignal
): Promise<void> {
  if (!response.body) {
    const text = await response.text();
    try {
      const parsed = JSON.parse(text);
      const content =
        parsed?.choices?.[0]?.message?.content ||
        parsed?.message?.content ||
        parsed?.response;
      if (typeof content === 'string') onDelta(content);
    } catch {
      if (text) onDelta(text);
    }
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  while (true) {
    if (signal.aborted) {
      await reader.cancel();
      break;
    }
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;
      if (line.startsWith('data:')) {
        const dataStr = line.slice(5).trim();
        if (dataStr === '[DONE]') return;
        try {
          const parsed = JSON.parse(dataStr);
          if (parsed.error) {
            throw new Error(
              typeof parsed.error === 'string'
                ? parsed.error
                : parsed.error.message || 'Error en el flujo del modelo.'
            );
          }
          if (typeof parsed.delta === 'string') {
            onDelta(parsed.delta);
          } else if (typeof parsed.choices?.[0]?.delta?.content === 'string') {
            onDelta(parsed.choices[0].delta.content);
          } else if (typeof parsed.choices?.[0]?.text === 'string') {
            onDelta(parsed.choices[0].text);
          }
        } catch (err) {
          if (err instanceof Error && err.message !== 'Unexpected end of JSON input') {
            // Only rethrow explicit API errors
            if (dataStr.includes('"error"')) throw err;
          }
        }
      }
    }
  }
}

async function readOllamaNDJSONStream(
  response: Response,
  onDelta: (delta: string) => void,
  signal: AbortSignal
): Promise<void> {
  if (!response.body) {
    const text = await response.text();
    const parsed = JSON.parse(text);
    if (parsed?.message?.content) onDelta(parsed.message.content);
    return;
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  while (true) {
    if (signal.aborted) {
      await reader.cancel();
      break;
    }
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;
      try {
        const parsed = JSON.parse(line);
        if (parsed.error) {
          throw new Error(parsed.error);
        }
        const chunk = parsed?.message?.content ?? parsed?.response;
        if (typeof chunk === 'string' && chunk.length > 0) {
          onDelta(chunk);
        }
      } catch (err) {
        if (err instanceof Error && line.includes('"error"')) {
          throw err;
        }
      }
    }
  }
}

export async function streamChatResponse({
  provider,
  settings,
  messages,
  systemPrompt,
  signal,
  onChunk,
}: StreamOptions): Promise<void> {
  const windowedMessages = messages.slice(-Math.max(2, settings.contextWindow));
  const cleanMessages = windowedMessages.map((m) => ({
    role: m.role,
    content: m.content,
  }));

  if (provider === 'gemini') {
    const response = await fetch('/api/gemini/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messages: cleanMessages,
        systemPrompt,
        model: settings.providers.gemini.model,
      }),
      signal,
    });

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      throw new Error(errData.error || `Error Gemini HTTP ${response.status}`);
    }

    await readSSEStream(response, onChunk, signal);
    return;
  }

  if (provider === 'ollama' || (provider === 'hermes' && settings.providers.hermes.protocol === 'ollama')) {
    const cfg =
      provider === 'ollama'
        ? settings.providers.ollama
        : settings.providers.hermes;
    const targetUrl = `${normalizeBaseUrl(cfg.baseUrl)}/api/chat`;
    const apiMessages = systemPrompt.trim()
      ? [{ role: 'system', content: systemPrompt.trim() }, ...cleanMessages]
      : cleanMessages;

    const payload = {
      model: cfg.model,
      messages: apiMessages,
      stream: true,
      options: {
        temperature: settings.temperature,
        num_predict: settings.maxTokens,
      },
    };

    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (provider === 'hermes' && settings.providers.hermes.apiKey.trim()) {
      headers['Authorization'] = `Bearer ${settings.providers.hermes.apiKey.trim()}`;
    }

    const response = cfg.useProxy
      ? await fetch('/api/proxy/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ targetUrl, headers, body: payload }),
          signal,
        })
      : await fetch(targetUrl, {
          method: 'POST',
          headers,
          body: JSON.stringify(payload),
          signal,
        });

    if (!response.ok) {
      const text = await response.text().catch(() => '');
      throw new Error(text || `Error Ollama HTTP ${response.status}`);
    }

    await readOllamaNDJSONStream(response, onChunk, signal);
    return;
  }

  // Hermes (OpenAI-compatible) or External OpenAI-compatible API
  const isHermes = provider === 'hermes';
  const baseUrl = isHermes
    ? settings.providers.hermes.baseUrl
    : settings.providers.external.baseUrl;
  const model = isHermes
    ? settings.providers.hermes.model
    : settings.providers.external.model;
  const apiKey = isHermes
    ? settings.providers.hermes.apiKey
    : settings.providers.external.apiKey;
  const useProxy = isHermes
    ? settings.providers.hermes.useProxy
    : settings.providers.external.useProxy;

  const targetUrl = buildOpenAIChatUrl(baseUrl);
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (apiKey.trim()) {
    headers['Authorization'] = `Bearer ${apiKey.trim()}`;
  }
  if (!isHermes && settings.providers.external.customHeaderName.trim()) {
    headers[settings.providers.external.customHeaderName.trim()] =
      settings.providers.external.customHeaderValue.trim();
  }

  const apiMessages = systemPrompt.trim()
    ? [{ role: 'system', content: systemPrompt.trim() }, ...cleanMessages]
    : cleanMessages;

  const payload = {
    model,
    messages: apiMessages,
    temperature: settings.temperature,
    max_tokens: settings.maxTokens,
    stream: true,
  };

  const response = useProxy
    ? await fetch('/api/proxy/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetUrl, headers, body: payload }),
        signal,
      })
    : await fetch(targetUrl, {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
        signal,
      });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    let parsedMsg = errText;
    try {
      const json = JSON.parse(errText);
      parsedMsg = json?.error?.message || json?.error || errText;
    } catch {
      // keep raw text
    }
    throw new Error(parsedMsg || `Error HTTP ${response.status}`);
  }

  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const json = await response.json();
    const content =
      json?.choices?.[0]?.message?.content ||
      json?.choices?.[0]?.text ||
      json?.response ||
      '';
    if (content) onChunk(content);
    return;
  }

  await readSSEStream(response, onChunk, signal);
}

export async function testProviderConnection(
  provider: ProviderId,
  settings: AppSettings
): Promise<ConnectionTestResult> {
  const start = performance.now();

  try {
    if (provider === 'gemini') {
      const res = await fetch('/api/health');
      const data = await res.json();
      const latencyMs = Math.round(performance.now() - start);
      if (!res.ok || !data.geminiConfigured) {
        return {
          ok: false,
          latencyMs,
          models: [],
          message: 'GEMINI_API_KEY no configurada en el servidor.',
        };
      }
      return {
        ok: true,
        latencyMs,
        models: ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'],
        message: 'Servidor Gemini operativo y listo.',
      };
    }

    if (
      provider === 'ollama' ||
      (provider === 'hermes' && settings.providers.hermes.protocol === 'ollama')
    ) {
      const cfg =
        provider === 'ollama'
          ? settings.providers.ollama
          : settings.providers.hermes;
      const targetUrl = `${normalizeBaseUrl(cfg.baseUrl)}/api/tags`;
      const headers: Record<string, string> = {};
      if (provider === 'hermes' && settings.providers.hermes.apiKey.trim()) {
        headers['Authorization'] = `Bearer ${settings.providers.hermes.apiKey.trim()}`;
      }

      const res = cfg.useProxy
        ? await fetch('/api/proxy/models', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ targetUrl, headers }),
          })
        : await fetch(targetUrl, { headers });

      const latencyMs = Math.round(performance.now() - start);
      if (!res.ok) {
        return {
          ok: false,
          latencyMs,
          models: [],
          message: `Respuesta HTTP ${res.status}. Verifica que Ollama esté activo y con CORS habilitado (OLLAMA_ORIGINS="*") o activa el proxy.`,
        };
      }
      const data = await res.json();
      const models = Array.isArray(data?.models)
        ? data.models.map((m: { name?: string }) => m.name).filter(Boolean)
        : [];
      return {
        ok: true,
        latencyMs,
        models,
        message:
          models.length > 0
            ? `Conectado (${models.length} modelos detectados).`
            : 'Conectado a Ollama, pero sin modelos descargados.',
      };
    }

    // OpenAI-compatible (Hermes or External)
    const isHermes = provider === 'hermes';
    const baseUrl = isHermes
      ? settings.providers.hermes.baseUrl
      : settings.providers.external.baseUrl;
    const apiKey = isHermes
      ? settings.providers.hermes.apiKey
      : settings.providers.external.apiKey;
    const useProxy = isHermes
      ? settings.providers.hermes.useProxy
      : settings.providers.external.useProxy;

    const targetUrl = buildOpenAIModelsUrl(baseUrl);
    const headers: Record<string, string> = {};
    if (apiKey.trim()) {
      headers['Authorization'] = `Bearer ${apiKey.trim()}`;
    }
    if (!isHermes && settings.providers.external.customHeaderName.trim()) {
      headers[settings.providers.external.customHeaderName.trim()] =
        settings.providers.external.customHeaderValue.trim();
    }

    const res = useProxy
      ? await fetch('/api/proxy/models', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ targetUrl, headers }),
        })
      : await fetch(targetUrl, { headers });

    const latencyMs = Math.round(performance.now() - start);
    if (!res.ok) {
      return {
        ok: false,
        latencyMs,
        models: [],
        message: `Error HTTP ${res.status} al consultar ${targetUrl}.`,
      };
    }

    const data = await res.json();
    const models = Array.isArray(data?.data)
      ? data.data.map((m: { id?: string }) => m.id).filter(Boolean).slice(0, 40)
      : [];

    return {
      ok: true,
      latencyMs,
      models,
      message:
        models.length > 0
          ? `Conectado (${models.length} modelos disponibles).`
          : 'Endpoint compatible accesible.',
    };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - start);
    const msg = err instanceof Error ? err.message : 'Error de red.';
    return {
      ok: false,
      latencyMs,
      models: [],
      message: `${msg} (Si es un servidor local como localhost:11434, asegúrate de permitir CORS; si es remoto, activa "Usar proxy").`,
    };
  }
}
