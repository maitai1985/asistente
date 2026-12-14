import { AppSettings, Conversation, ProviderId } from '../types/chat';

const CONVERSATIONS_KEY = 'nexo_conversations_v1';
const SETTINGS_KEY = 'nexo_settings_v1';
const ACTIVE_CHAT_KEY = 'nexo_active_chat_v1';

export interface SystemPromptPreset {
  id: string;
  label: string;
  prompt: string;
}

export const SYSTEM_PROMPT_PRESETS: SystemPromptPreset[] = [
  {
    id: 'general',
    label: 'Asistente equilibrado',
    prompt:
      'Eres Nexo, un asistente virtual claro, preciso y útil. Respondes en el mismo idioma del usuario, estructuras ideas complejas con claridad y priorizas soluciones prácticas.',
  },
  {
    id: 'developer',
    label: 'Ingeniería y código',
    prompt:
      'Eres un ingeniero de software senior. Das respuestas técnicas directas, código limpio y tipado, explicando compensaciones arquitectónicas sin relleno innecesario.',
  },
  {
    id: 'editorial',
    label: 'Redactor editorial',
    prompt:
      'Eres un editor y redactor experto. Mejoras la claridad, el tono y la precisión gramatical de textos en español e inglés manteniendo la voz del autor.',
  },
  {
    id: 'hermes',
    label: 'Hermes analítico',
    prompt:
      'Razonas paso a paso de forma estructurada, verificas supuestos antes de concluir y presentas respuestas verificables y ordenadas.',
  },
];

export const DEFAULT_SETTINGS: AppSettings = {
  assistantName: 'Nexo',
  avatarStyle: 'sculpture',
  backdropScene: 'mountains',
  themeMode: 'dark',
  autoNightSchedule: false,
  accentColor: 'indigo',
  layoutStyle: 'bubbles',
  fontScale: 'normal',
  systemPrompt: SYSTEM_PROMPT_PRESETS[0].prompt,
  temperature: 0.7,
  maxTokens: 2048,
  contextWindow: 16,
  activeProvider: 'gemini',
  providers: {
    gemini: {
      model: 'gemini-4-hydrogen',
    },
    ollama: {
      baseUrl: 'http://localhost:11434',
      model: 'llama3.2',
      useProxy: false,
    },
    hermes: {
      protocol: 'openai',
      baseUrl: 'http://localhost:8000/v1',
      model: 'NousResearch/Hermes-3-Llama-3.1-8B',
      apiKey: '',
      useProxy: false,
    },
    external: {
      baseUrl: 'https://api.openai.com/v1',
      model: 'gpt-4o-mini',
      apiKey: '',
      customHeaderName: '',
      customHeaderValue: '',
      useProxy: true,
    },
  },
  voice: {
    autoReadResponses: false,
    recognitionLang: 'es-ES',
    autoSendOnVoice: true,
    enableVoiceCommands: true,
    speechRate: 1.05,
    speechPitch: 1.0,
    voiceURI: '',
  },
};

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<AppSettings>;
    return {
      ...DEFAULT_SETTINGS,
      ...parsed,
      providers: {
        gemini: {
          ...DEFAULT_SETTINGS.providers.gemini,
          ...(parsed.providers?.gemini || {}),
        },
        ollama: {
          ...DEFAULT_SETTINGS.providers.ollama,
          ...(parsed.providers?.ollama || {}),
        },
        hermes: {
          ...DEFAULT_SETTINGS.providers.hermes,
          ...(parsed.providers?.hermes || {}),
        },
        external: {
          ...DEFAULT_SETTINGS.providers.external,
          ...(parsed.providers?.external || {}),
        },
      },
      voice: {
        ...DEFAULT_SETTINGS.voice,
        ...(parsed.voice || {}),
      },
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings): boolean {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
    return true;
  } catch {
    return false;
  }
}

export function loadConversations(): Conversation[] {
  try {
    const raw = localStorage.getItem(CONVERSATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is Conversation =>
        Boolean(item && typeof item.id === 'string' && Array.isArray(item.messages))
    );
  } catch {
    return [];
  }
}

export function saveConversations(conversations: Conversation[]): boolean {
  try {
    localStorage.setItem(CONVERSATIONS_KEY, JSON.stringify(conversations));
    return true;
  } catch {
    return false;
  }
}

export function loadActiveChatId(): string | null {
  try {
    return localStorage.getItem(ACTIVE_CHAT_KEY);
  } catch {
    return null;
  }
}

export function saveActiveChatId(id: string | null): void {
  try {
    if (id) {
      localStorage.setItem(ACTIVE_CHAT_KEY, id);
    } else {
      localStorage.removeItem(ACTIVE_CHAT_KEY);
    }
  } catch {
    // Ignore storage error
  }
}

export function getActiveModelName(settings: AppSettings, provider?: ProviderId): string {
  const target = provider || settings.activeProvider;
  switch (target) {
    case 'gemini':
      return settings.providers.gemini.model;
    case 'ollama':
      return settings.providers.ollama.model || 'llama3.2';
    case 'hermes':
      return settings.providers.hermes.model || 'hermes3';
    case 'external':
      return settings.providers.external.model || 'custom-model';
  }
}

export function getProviderLabel(provider: ProviderId): string {
  switch (provider) {
    case 'gemini':
      return 'Gemini';
    case 'ollama':
      return 'Ollama';
    case 'hermes':
      return 'Hermes';
    case 'external':
      return 'API Externa';
  }
}

export function getStorageStats(): { bytes: number; formatted: string } {
  try {
    let total = 0;
    for (const key of [CONVERSATIONS_KEY, SETTINGS_KEY, ACTIVE_CHAT_KEY]) {
      const value = localStorage.getItem(key);
      if (value) total += value.length * 2;
    }
    if (total < 1024) return { bytes: total, formatted: `${total} B` };
    if (total < 1024 * 1024) {
      return { bytes: total, formatted: `${(total / 1024).toFixed(1)} KB` };
    }
    return { bytes: total, formatted: `${(total / (1024 * 1024)).toFixed(2)} MB` };
  } catch {
    return { bytes: 0, formatted: '0 B' };
  }
}

export function createConversation(settings: AppSettings): Conversation {
  const now = Date.now();
  return {
    id: crypto.randomUUID ? crypto.randomUUID() : `chat_${now}_${Math.random().toString(36).slice(2, 8)}`,
    title: 'Nueva conversación',
    createdAt: now,
    updatedAt: now,
    provider: settings.activeProvider,
    model: getActiveModelName(settings),
    systemPrompt: settings.systemPrompt,
    messages: [],
  };
}

export function parseImportedConversations(rawJson: string): Conversation[] {
  const parsed = JSON.parse(rawJson);
  if (Array.isArray(parsed)) {
    return parsed.filter(
      (c) => c && typeof c.id === 'string' && Array.isArray(c.messages)
    );
  }
  if (parsed && typeof parsed === 'object') {
    if (Array.isArray(parsed.conversations)) {
      return parsed.conversations.filter(
        (c: Conversation) => c && typeof c.id === 'string' && Array.isArray(c.messages)
      );
    }
    if (typeof parsed.id === 'string' && Array.isArray(parsed.messages)) {
      return [parsed as Conversation];
    }
  }
  throw new Error('El archivo JSON no tiene un formato de historial válido.');
}
