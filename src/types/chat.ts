export type ProviderId = 'gemini' | 'ollama' | 'hermes' | 'external';

export type ThemeMode = 'auto' | 'light' | 'dark';
export type AccentColor = 'indigo' | 'emerald' | 'amber' | 'plum' | 'slate';
export type ChatLayoutStyle = 'bubbles' | 'editorial';
export type FontScale = 'compact' | 'normal' | 'comfortable';
export type AvatarStyle = 'sculpture' | 'orbital' | 'prism' | 'monogram' | 'wave';
export type BackdropScene = 'mountains' | 'horizon' | 'coast' | 'desert' | 'kyoto' | 'none';

export interface Message {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt: number;
  provider?: ProviderId;
  model?: string;
  error?: boolean;
}

export interface Conversation {
  id: string;
  title: string;
  pinned?: boolean;
  createdAt: number;
  updatedAt: number;
  provider: ProviderId;
  model: string;
  systemPrompt: string;
  messages: Message[];
}

export interface OllamaConfig {
  baseUrl: string;
  model: string;
  useProxy: boolean;
}

export interface HermesConfig {
  protocol: 'openai' | 'ollama';
  baseUrl: string;
  model: string;
  apiKey: string;
  useProxy: boolean;
}

export interface ExternalApiConfig {
  baseUrl: string;
  model: string;
  apiKey: string;
  customHeaderName: string;
  customHeaderValue: string;
  useProxy: boolean;
}

export interface GeminiConfig {
  model: 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite';
}

export interface VoiceSettings {
  autoReadResponses: boolean;
  recognitionLang: string;
  autoSendOnVoice: boolean;
  enableVoiceCommands: boolean;
  speechRate: number;
  speechPitch: number;
  voiceURI: string;
}

export interface AppSettings {
  assistantName: string;
  avatarStyle: AvatarStyle;
  backdropScene: BackdropScene;
  themeMode: ThemeMode;
  autoNightSchedule: boolean;
  accentColor: AccentColor;
  layoutStyle: ChatLayoutStyle;
  fontScale: FontScale;
  systemPrompt: string;
  temperature: number;
  maxTokens: number;
  contextWindow: number;
  activeProvider: ProviderId;
  providers: {
    gemini: GeminiConfig;
    ollama: OllamaConfig;
    hermes: HermesConfig;
    external: ExternalApiConfig;
  };
  voice: VoiceSettings;
}

export interface ConnectionTestResult {
  ok: boolean;
  latencyMs: number;
  models: string[];
  message: string;
}
