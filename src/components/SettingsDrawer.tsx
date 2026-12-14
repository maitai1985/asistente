import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Globe,
  Loader2,
  Mic,
  Moon,
  Palette,
  Play,
  RefreshCw,
  Server,
  Sparkles,
  Square,
  Sun,
  SunMoon,
  Volume2,
  X,
  AlertCircle,
} from 'lucide-react';
import {
  AccentColor,
  AppSettings,
  AvatarStyle,
  BackdropScene,
  ChatLayoutStyle,
  ConnectionTestResult,
  FontScale,
  ProviderId,
  ThemeMode,
} from '../types/chat';
import { testProviderConnection } from '../services/aiClient';
import { SYSTEM_PROMPT_PRESETS } from '../services/storage';
import { AssistantAvatar } from './AssistantAvatar';

interface SettingsDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  settings: AppSettings;
  onUpdateSettings: (updater: (prev: AppSettings) => AppSettings) => void;
  onResetDefaults: () => void;
}

type SettingsTab = 'connection' | 'appearance' | 'voice';

export const SettingsDrawer: React.FC<SettingsDrawerProps> = ({
  isOpen,
  onClose,
  settings,
  onUpdateSettings,
  onResetDefaults,
}) => {
  const [tab, setTab] = useState<SettingsTab>('connection');
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ConnectionTestResult | null>(null);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [testingVoice, setTestingVoice] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const load = () => {
      const list = window.speechSynthesis.getVoices();
      if (list.length > 0) setVoices(list);
    };
    load();
    window.speechSynthesis.addEventListener('voiceschanged', load);
    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', load);
    };
  }, []);

  useEffect(() => {
    setTestResult(null);
  }, [settings.activeProvider]);

  useEffect(() => {
    if (!isOpen && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      setTestingVoice(false);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleTest = async () => {
    setTesting(true);
    const result = await testProviderConnection(settings.activeProvider, settings);
    setTestResult(result);
    setTesting(false);
  };

  const handleToggleVoicePreview = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    if (testingVoice) {
      window.speechSynthesis.cancel();
      setTestingVoice(false);
      return;
    }
    window.speechSynthesis.cancel();
    const sample =
      settings.voice.recognitionLang.startsWith('en')
        ? `Hello, I am ${settings.assistantName}. Voice playback is configured and ready.`
        : `Hola, soy ${settings.assistantName}. Así suena la lectura en tiempo real.`;
    const utterance = new SpeechSynthesisUtterance(sample);
    utterance.rate = settings.voice.speechRate;
    utterance.pitch = settings.voice.speechPitch;
    utterance.lang = settings.voice.recognitionLang || 'es-ES';
    if (settings.voice.voiceURI) {
      const found = voices.find((v) => v.voiceURI === settings.voice.voiceURI);
      if (found) utterance.voice = found;
    } else {
      const prefix = (settings.voice.recognitionLang || 'es').slice(0, 2).toLowerCase();
      const preferred = voices.find((v) => v.lang.toLowerCase().startsWith(prefix));
      if (preferred) utterance.voice = preferred;
    }
    utterance.onend = () => setTestingVoice(false);
    utterance.onerror = () => setTestingVoice(false);
    setTestingVoice(true);
    window.speechSynthesis.speak(utterance);
  };

  const providers: { id: ProviderId; title: string; subtitle: string; icon: React.ReactNode }[] = [
    {
      id: 'ollama',
      title: 'Ollama',
      subtitle: 'Modelos locales o en red',
      icon: <Server className="w-4 h-4" />,
    },
    {
      id: 'hermes',
      title: 'Hermes',
      subtitle: 'Nous Hermes / Agente local o remoto',
      icon: <Cpu className="w-4 h-4" />,
    },
    {
      id: 'external',
      title: 'API Externa',
      subtitle: 'Compatible OpenAI / OpenRouter / Groq',
      icon: <Globe className="w-4 h-4" />,
    },
    {
      id: 'gemini',
      title: 'Gemini',
      subtitle: 'Motor integrado en la nube',
      icon: <Sparkles className="w-4 h-4" />,
    },
  ];

  const accentOptions: { id: AccentColor; label: string; swatch: string }[] = [
    { id: 'indigo', label: 'Cobalto', swatch: '#2563eb' },
    { id: 'emerald', label: 'Mint', swatch: '#059669' },
    { id: 'amber', label: 'Ámbar', swatch: '#d97706' },
    { id: 'plum', label: 'Violeta', swatch: '#9333ea' },
    { id: 'slate', label: 'Titanio', swatch: '#0f172a' },
  ];

  const avatarStyles: { id: AvatarStyle; label: string }[] = [
    { id: 'sculpture', label: 'Prisma 3D' },
    { id: 'orbital', label: 'Orbital' },
    { id: 'prism', label: 'Vector' },
    { id: 'wave', label: 'Onda' },
    { id: 'monogram', label: 'Inicial' },
  ];

  const backdropOptions: {
    id: BackdropScene;
    label: string;
    image?: string;
    fallbackClass: string;
  }[] = [
    {
      id: 'mountains',
      label: 'Montañas',
      image: '/src/assets/images/bg_travel_mountains_1797270237315.jpg',
      fallbackClass: 'from-slate-900 via-sky-950 to-slate-950',
    },
    {
      id: 'horizon',
      label: 'Acantilados',
      image: '/src/assets/images/hero_travel_horizon_1797270237675.jpg',
      fallbackClass: 'from-slate-900 via-amber-950 to-slate-950',
    },
    {
      id: 'coast',
      label: 'Costa nórdica',
      image: '/src/assets/images/card_travel_coast_1797270239051.jpg',
      fallbackClass: 'from-slate-900 via-teal-950 to-slate-950',
    },
    {
      id: 'desert',
      label: 'Desierto',
      image: '/src/assets/images/card_travel_desert_1797270238500.jpg',
      fallbackClass: 'from-stone-900 via-orange-950 to-slate-950',
    },
    {
      id: 'kyoto',
      label: 'Kioto',
      image: '/src/assets/images/card_travel_kyoto_1797270238858.jpg',
      fallbackClass: 'from-slate-950 via-amber-900/50 to-slate-950',
    },
    {
      id: 'none',
      label: 'Oscuro puro',
      fallbackClass: 'from-[#04060A] via-[#070A10] to-[#04060A]',
    },
  ];

  const applyExternalPreset = (preset: 'openai' | 'openrouter' | 'groq' | 'lmstudio') => {
    onUpdateSettings((prev) => {
      const next = { ...prev.providers.external };
      if (preset === 'openai') {
        next.baseUrl = 'https://api.openai.com/v1';
        next.model = 'gpt-4o-mini';
        next.useProxy = true;
      } else if (preset === 'openrouter') {
        next.baseUrl = 'https://openrouter.ai/api/v1';
        next.model = 'nousresearch/hermes-3-llama-3.1-405b';
        next.useProxy = true;
      } else if (preset === 'groq') {
        next.baseUrl = 'https://api.groq.com/openai/v1';
        next.model = 'llama-3.3-70b-versatile';
        next.useProxy = true;
      } else {
        next.baseUrl = 'http://localhost:1234/v1';
        next.model = 'local-model';
        next.useProxy = false;
      }
      return {
        ...prev,
        providers: { ...prev.providers, external: next },
      };
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div
        className="fixed inset-0 bg-black/45 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-label="Configuración del asistente"
        className="relative z-10 w-full max-w-xl h-dvh flex flex-col bg-white/95 dark:bg-[#070A10]/96 backdrop-blur-xl sm:border-l border-slate-200 dark:border-white/[0.08] shadow-2xl"
      >
        <header className="px-4 sm:px-6 py-3.5 sm:py-4 flex items-center justify-between gap-3 border-b border-slate-200/80 dark:border-white/[0.07]">
          <div className="min-w-0">
            <h2 className="font-display font-semibold text-lg sm:text-xl tracking-tight text-slate-900 dark:text-slate-100 truncate">
              Configuración y Personalización
            </h2>
            <p className="text-xs text-zinc-500 dark:text-zinc-400 line-clamp-2">
              Conecta motores locales o externos, ajusta la voz y personaliza la interfaz.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer shrink-0"
            aria-label="Cerrar ajustes"
          >
            <X className="w-5 h-5" />
          </button>
        </header>

        <div className="px-4 sm:px-6 pt-3 pb-3 border-b border-zinc-200 dark:border-zinc-800">
          <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-zinc-100 dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800">
            <button
              type="button"
              onClick={() => setTab('connection')}
              className={`flex items-center justify-center gap-1.5 py-2 px-1.5 sm:px-3 rounded-md text-[11px] sm:text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'connection'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              <Server className="w-3.5 h-3.5 shrink-0" />
              <span>Motores y API</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('appearance')}
              className={`flex items-center justify-center gap-1.5 py-2 px-1.5 sm:px-3 rounded-md text-[11px] sm:text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'appearance'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              <Palette className="w-3.5 h-3.5 shrink-0" />
              <span>Interfaz</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('voice')}
              className={`flex items-center justify-center gap-1.5 py-2 px-1.5 sm:px-3 rounded-md text-[11px] sm:text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                tab === 'voice'
                  ? 'bg-white dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100 shadow-sm'
                  : 'text-zinc-600 dark:text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-200'
              }`}
            >
              <Mic className="w-3.5 h-3.5 shrink-0" />
              <span>Voz y Lectura</span>
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-5 sm:space-y-6">
          {tab === 'connection' && (
            <>
              <div className="space-y-2.5">
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Proveedor activo
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {providers.map((p) => {
                    const active = settings.activeProvider === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() =>
                          onUpdateSettings((prev) => ({ ...prev, activeProvider: p.id }))
                        }
                        className={`flex items-start gap-3 p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                          active
                            ? 'text-slate-900 dark:text-slate-100'
                            : 'border-zinc-200 dark:border-zinc-800 hover:bg-zinc-50 dark:hover:bg-zinc-900/60'
                        }`}
                        style={
                          active
                            ? {
                                borderColor: 'var(--accent)',
                                backgroundColor: 'var(--accent-soft)',
                              }
                            : undefined
                        }
                      >
                        <div
                          className="mt-0.5 text-zinc-700 dark:text-zinc-200"
                          style={active ? { color: 'var(--accent)' } : undefined}
                        >
                          {p.icon}
                        </div>
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                            {p.title}
                          </div>
                          <div className="text-[11px] text-zinc-500 dark:text-zinc-400">
                            {p.subtitle}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {settings.activeProvider === 'gemini' && (
                <div className="space-y-4 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                      Modelo Gemini integrado
                    </label>
                    <select
                      value={settings.providers.gemini.model}
                      onChange={(e) =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          providers: {
                            ...prev.providers,
                            gemini: {
                              model: e.target.value as 'gemini-4-hydrogen' | 'gemini-3.1-flash-lite',
                            },
                          },
                        }))
                      }
                      className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                    >
                      <option value="gemini-4-hydrogen">Gemini 4 Hydrogen (Equilibrado y rápido)</option>
                      <option value="gemini-3.1-flash-lite">Gemini 3.1 Flash Lite (Ligero)</option>
                    </select>
                  </div>
                  <p className="text-xs text-zinc-500 dark:text-zinc-400 leading-relaxed">
                    Este motor se ejecuta a través de la ruta segura del servidor y funciona de inmediato sin configurar URLs externas.
                  </p>
                </div>
              )}

              {settings.activeProvider === 'ollama' && (
                <div className="space-y-4 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                      URL del servidor Ollama
                    </label>
                    <input
                      type="url"
                      value={settings.providers.ollama.baseUrl}
                      onChange={(e) =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          providers: {
                            ...prev.providers,
                            ollama: { ...prev.providers.ollama, baseUrl: e.target.value },
                          },
                        }))
                      }
                      placeholder="http://localhost:11434"
                      className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                      Nombre del modelo
                    </label>
                    <input
                      type="text"
                      value={settings.providers.ollama.model}
                      onChange={(e) =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          providers: {
                            ...prev.providers,
                            ollama: { ...prev.providers.ollama, model: e.target.value },
                          },
                        }))
                      }
                      placeholder="llama3.2, qwen2.5, mistral, gemma3..."
                      className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                  <label className="flex items-start gap-2.5 text-xs text-zinc-600 dark:text-zinc-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.providers.ollama.useProxy}
                      onChange={(e) =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          providers: {
                            ...prev.providers,
                            ollama: { ...prev.providers.ollama, useProxy: e.target.checked },
                          },
                        }))
                      }
                      className="mt-0.5 rounded"
                    />
                    <span>
                      Usar proxy del servidor (útil para servidores Ollama remotos con CORS restringido; desactivado para localhost).
                    </span>
                  </label>
                </div>
              )}

              {settings.activeProvider === 'hermes' && (
                <div className="space-y-4 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                      Protocolo de Hermes
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSettings((prev) => ({
                            ...prev,
                            providers: {
                              ...prev.providers,
                              hermes: {
                                ...prev.providers.hermes,
                                protocol: 'openai',
                                baseUrl: 'http://localhost:8000/v1',
                                model: 'NousResearch/Hermes-3-Llama-3.1-8B',
                              },
                            },
                          }))
                        }
                        className={`py-2 px-3 rounded-lg text-xs font-medium border cursor-pointer ${
                          settings.providers.hermes.protocol === 'openai'
                            ? 'text-zinc-900 dark:text-zinc-100'
                            : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                        }`}
                        style={
                          settings.providers.hermes.protocol === 'openai'
                            ? { borderColor: 'var(--accent)', backgroundColor: 'var(--accent-soft)' }
                            : undefined
                        }
                      >
                        Hermes Agent / OpenAI v1
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateSettings((prev) => ({
                            ...prev,
                            providers: {
                              ...prev.providers,
                              hermes: {
                                ...prev.providers.hermes,
                                protocol: 'ollama',
                                baseUrl: 'http://localhost:11434',
                                model: 'hermes3',
                              },
                            },
                          }))
                        }
                        className={`py-2 px-3 rounded-lg text-xs font-medium border cursor-pointer ${
                          settings.providers.hermes.protocol === 'ollama'
                            ? 'text-zinc-900 dark:text-zinc-100'
                            : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                        }`}
                        style={
                          settings.providers.hermes.protocol === 'ollama'
                            ? { borderColor: 'var(--accent)', backgroundColor: 'var(--accent-soft)' }
                            : undefined
                        }
                      >
                        Hermes vía Ollama
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                      URL base de Hermes
                    </label>
                    <input
                      type="url"
                      value={settings.providers.hermes.baseUrl}
                      onChange={(e) =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          providers: {
                            ...prev.providers,
                            hermes: { ...prev.providers.hermes, baseUrl: e.target.value },
                          },
                        }))
                      }
                      placeholder="http://localhost:8000/v1"
                      className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                      Modelo Hermes
                    </label>
                    <input
                      type="text"
                      value={settings.providers.hermes.model}
                      onChange={(e) =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          providers: {
                            ...prev.providers,
                            hermes: { ...prev.providers.hermes, model: e.target.value },
                          },
                        }))
                      }
                      placeholder="hermes3 / NousResearch/Hermes-3-Llama-3.1-8B"
                      className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                      Token Bearer (opcional)
                    </label>
                    <input
                      type="password"
                      value={settings.providers.hermes.apiKey}
                      onChange={(e) =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          providers: {
                            ...prev.providers,
                            hermes: { ...prev.providers.hermes, apiKey: e.target.value },
                          },
                        }))
                      }
                      placeholder="sk-..."
                      className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                  <label className="flex items-start gap-2.5 text-xs text-zinc-600 dark:text-zinc-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.providers.hermes.useProxy}
                      onChange={(e) =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          providers: {
                            ...prev.providers,
                            hermes: { ...prev.providers.hermes, useProxy: e.target.checked },
                          },
                        }))
                      }
                      className="mt-0.5 rounded"
                    />
                    <span>Usar proxy del servidor para endpoints remotos.</span>
                  </label>
                </div>
              )}

              {settings.activeProvider === 'external' && (
                <div className="space-y-4 pt-2 border-t border-zinc-200 dark:border-zinc-800">
                  <div>
                    <span className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                      Plantillas rápidas
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          ['openai', 'OpenAI'],
                          ['openrouter', 'OpenRouter'],
                          ['groq', 'Groq'],
                          ['lmstudio', 'LM Studio'],
                        ] as const
                      ).map(([id, label]) => (
                        <button
                          key={id}
                          type="button"
                          onClick={() => applyExternalPreset(id)}
                          className="px-2.5 py-1 text-xs rounded-md border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-700 dark:text-zinc-300 cursor-pointer"
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                      Endpoint URL (OpenAI-compatible)
                    </label>
                    <input
                      type="url"
                      value={settings.providers.external.baseUrl}
                      onChange={(e) =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          providers: {
                            ...prev.providers,
                            external: { ...prev.providers.external, baseUrl: e.target.value },
                          },
                        }))
                      }
                      placeholder="https://api.openai.com/v1"
                      className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                      ID del modelo
                    </label>
                    <input
                      type="text"
                      value={settings.providers.external.model}
                      onChange={(e) =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          providers: {
                            ...prev.providers,
                            external: { ...prev.providers.external, model: e.target.value },
                          },
                        }))
                      }
                      placeholder="gpt-4o-mini"
                      className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                      API Key / Token (guardado localmente en este navegador)
                    </label>
                    <input
                      type="password"
                      value={settings.providers.external.apiKey}
                      onChange={(e) =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          providers: {
                            ...prev.providers,
                            external: { ...prev.providers.external, apiKey: e.target.value },
                          },
                        }))
                      }
                      placeholder="sk-..."
                      className="w-full px-3 py-2 text-sm font-mono rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div>
                      <label className="block text-[11px] text-zinc-500 dark:text-zinc-400 mb-1">
                        Cabecera extra (opcional)
                      </label>
                      <input
                        type="text"
                        value={settings.providers.external.customHeaderName}
                        onChange={(e) =>
                          onUpdateSettings((prev) => ({
                            ...prev,
                            providers: {
                              ...prev.providers,
                              external: {
                                ...prev.providers.external,
                                customHeaderName: e.target.value,
                              },
                            },
                          }))
                        }
                        placeholder="HTTP-Referer"
                        className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-zinc-500 dark:text-zinc-400 mb-1">
                        Valor de cabecera
                      </label>
                      <input
                        type="text"
                        value={settings.providers.external.customHeaderValue}
                        onChange={(e) =>
                          onUpdateSettings((prev) => ({
                            ...prev,
                            providers: {
                              ...prev.providers,
                              external: {
                                ...prev.providers.external,
                                customHeaderValue: e.target.value,
                              },
                            },
                          }))
                        }
                        placeholder="https://mi-app.local"
                        className="w-full px-2.5 py-1.5 text-xs font-mono rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900"
                      />
                    </div>
                  </div>
                  <label className="flex items-start gap-2.5 text-xs text-zinc-600 dark:text-zinc-400 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.providers.external.useProxy}
                      onChange={(e) =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          providers: {
                            ...prev.providers,
                            external: { ...prev.providers.external, useProxy: e.target.checked },
                          },
                        }))
                      }
                      className="mt-0.5 rounded"
                    />
                    <span>Usar proxy del servidor para evitar bloqueos CORS en APIs remotas.</span>
                  </label>
                </div>
              )}

              {/* Connection test & discovered models */}
              <div className="pt-3 border-t border-zinc-200 dark:border-zinc-800 space-y-3">
                <button
                  type="button"
                  onClick={handleTest}
                  disabled={testing}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-medium border border-zinc-300 dark:border-zinc-700 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer disabled:opacity-60"
                >
                  {testing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  <span>Probar conexión y detectar modelos</span>
                </button>

                {testResult && (
                  <div
                    className={`p-3 rounded-lg border text-xs space-y-2 ${
                      testResult.ok
                        ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-900 dark:text-emerald-200'
                        : 'border-red-300 dark:border-red-800 bg-red-50/70 dark:bg-red-950/30 text-red-900 dark:text-red-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-medium">
                        {testResult.ok ? (
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                        ) : (
                          <AlertCircle className="w-4 h-4 shrink-0" />
                        )}
                        <span>{testResult.message}</span>
                      </span>
                      <span className="font-mono tabular-nums opacity-75">
                        {testResult.latencyMs} ms
                      </span>
                    </div>
                    {testResult.models.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {testResult.models.map((m) => {
                          const currentModel =
                            settings.activeProvider === 'ollama'
                              ? settings.providers.ollama.model
                              : settings.activeProvider === 'hermes'
                              ? settings.providers.hermes.model
                              : settings.activeProvider === 'external'
                              ? settings.providers.external.model
                              : settings.providers.gemini.model;
                          const isSelected = currentModel === m;
                          return (
                            <button
                              key={m}
                              type="button"
                              onClick={() =>
                                onUpdateSettings((prev) => {
                                  if (prev.activeProvider === 'ollama') {
                                    return {
                                      ...prev,
                                      providers: {
                                        ...prev.providers,
                                        ollama: { ...prev.providers.ollama, model: m },
                                      },
                                    };
                                  }
                                  if (prev.activeProvider === 'hermes') {
                                    return {
                                      ...prev,
                                      providers: {
                                        ...prev.providers,
                                        hermes: { ...prev.providers.hermes, model: m },
                                      },
                                    };
                                  }
                                  if (prev.activeProvider === 'external') {
                                    return {
                                      ...prev,
                                      providers: {
                                        ...prev.providers,
                                        external: { ...prev.providers.external, model: m },
                                      },
                                    };
                                  }
                                  return prev;
                                })
                              }
                              className={`px-2 py-1 rounded border text-[11px] font-mono hover:opacity-85 cursor-pointer ${
                                isSelected
                                  ? 'font-semibold'
                                  : 'border-emerald-400/50 dark:border-emerald-700/60 bg-white/80 dark:bg-zinc-900/80'
                              }`}
                              style={
                                isSelected
                                  ? {
                                      borderColor: 'var(--accent)',
                                      backgroundColor: 'var(--accent)',
                                      color: 'var(--accent-fg)',
                                    }
                                  : undefined
                              }
                            >
                              {m}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Generation parameters */}
              <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-4">
                <h3 className="text-xs font-semibold text-zinc-900 dark:text-zinc-100">
                  Instrucciones y parámetros
                </h3>

                <div>
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-1.5">
                    <label className="text-xs font-medium text-zinc-700 dark:text-zinc-300">
                      Prompt del sistema
                    </label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {SYSTEM_PROMPT_PRESETS.map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          onClick={() =>
                            onUpdateSettings((prev) => ({
                              ...prev,
                              systemPrompt: preset.prompt,
                            }))
                          }
                          className="px-2.5 py-1 text-[11px] rounded border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-600 dark:text-zinc-300 cursor-pointer"
                        >
                          {preset.label.split(' ')[0]}
                        </button>
                      ))}
                    </div>
                  </div>
                  <textarea
                    rows={3}
                    value={settings.systemPrompt}
                    onChange={(e) =>
                      onUpdateSettings((prev) => ({ ...prev, systemPrompt: e.target.value }))
                    }
                    className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-3">
                  <div>
                    <div className="flex justify-between text-[11px] text-zinc-500 dark:text-zinc-400 mb-1 tabular-nums">
                      <span>Temperatura</span>
                      <span className="font-mono">{settings.temperature.toFixed(1)}</span>
                    </div>
                    <input
                      type="range"
                      min="0"
                      max="1.5"
                      step="0.1"
                      value={settings.temperature}
                      onChange={(e) =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          temperature: parseFloat(e.target.value),
                        }))
                      }
                      className="w-full accent-[var(--accent)]"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] text-zinc-500 dark:text-zinc-400 mb-1 tabular-nums">
                      <span>Máx. tokens</span>
                      <span className="font-mono">{settings.maxTokens}</span>
                    </div>
                    <input
                      type="range"
                      min="256"
                      max="8192"
                      step="256"
                      value={settings.maxTokens}
                      onChange={(e) =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          maxTokens: parseInt(e.target.value, 10),
                        }))
                      }
                      className="w-full accent-[var(--accent)]"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-[11px] text-zinc-500 dark:text-zinc-400 mb-1 tabular-nums">
                      <span>Contexto (msgs)</span>
                      <span className="font-mono">{settings.contextWindow}</span>
                    </div>
                    <input
                      type="range"
                      min="4"
                      max="40"
                      step="2"
                      value={settings.contextWindow}
                      onChange={(e) =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          contextWindow: parseInt(e.target.value, 10),
                        }))
                      }
                      className="w-full accent-[var(--accent)]"
                    />
                  </div>
                </div>
              </div>
            </>
          )}

          {tab === 'appearance' && (
            <>
              <div className="space-y-4">
                <div className="flex items-center gap-4">
                  <AssistantAvatar
                    style={settings.avatarStyle}
                    name={settings.assistantName}
                    size="lg"
                  />
                  <div className="flex-1">
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1">
                      Nombre del asistente
                    </label>
                    <input
                      type="text"
                      value={settings.assistantName}
                      onChange={(e) =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          assistantName: e.target.value || 'Nexo',
                        }))
                      }
                      className="w-full px-3 py-2 text-sm rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Emblema del asistente
                  </label>
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                    {avatarStyles.map((item) => {
                      const active = settings.avatarStyle === item.id;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() =>
                            onUpdateSettings((prev) => ({ ...prev, avatarStyle: item.id }))
                          }
                          className={`flex flex-col items-center gap-1.5 py-2.5 px-2 rounded-lg border text-xs cursor-pointer ${
                            active
                              ? 'text-zinc-900 dark:text-zinc-100'
                              : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                          }`}
                          style={
                            active
                              ? { borderColor: 'var(--accent)', backgroundColor: 'var(--accent-soft)' }
                              : undefined
                          }
                        >
                          <AssistantAvatar
                            style={item.id}
                            name={settings.assistantName}
                            size="sm"
                          />
                          <span>{item.label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-3">
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Apariencia y modo oscuro automático
                </label>
                <div className="grid grid-cols-3 gap-1.5 sm:gap-2">
                  {(
                    [
                      { id: 'auto', label: 'Automático', icon: <SunMoon className="w-4 h-4 shrink-0" /> },
                      { id: 'light', label: 'Claro', icon: <Sun className="w-4 h-4 shrink-0" /> },
                      { id: 'dark', label: 'Oscuro', icon: <Moon className="w-4 h-4 shrink-0" /> },
                    ] as { id: ThemeMode; label: string; icon: React.ReactNode }[]
                  ).map((mode) => {
                    const active = settings.themeMode === mode.id;
                    return (
                      <button
                        key={mode.id}
                        type="button"
                        onClick={() =>
                          onUpdateSettings((prev) => ({ ...prev, themeMode: mode.id }))
                        }
                        className={`flex items-center justify-center gap-1.5 sm:gap-2 py-2.5 px-1.5 sm:px-3 rounded-lg border text-[11px] sm:text-xs font-medium cursor-pointer ${
                          active
                            ? 'text-zinc-900 dark:text-zinc-100'
                            : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                        }`}
                        style={
                          active
                            ? { borderColor: 'var(--accent)', backgroundColor: 'var(--accent-soft)' }
                            : undefined
                        }
                      >
                        {mode.icon}
                        <span>{mode.label}</span>
                      </button>
                    );
                  })}
                </div>
                {settings.themeMode === 'auto' && (
                  <label className="flex items-start gap-2.5 text-xs text-zinc-600 dark:text-zinc-400 cursor-pointer pt-1">
                    <input
                      type="checkbox"
                      checked={settings.autoNightSchedule}
                      onChange={(e) =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          autoNightSchedule: e.target.checked,
                        }))
                      }
                      className="mt-0.5 rounded"
                    />
                    <span>
                      Activar modo oscuro automáticamente en horario nocturno (20:00 – 07:00) además de seguir la preferencia del sistema.
                    </span>
                  </label>
                )}
              </div>

              <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-3">
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Paisaje de fondo
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {backdropOptions.map((scene) => {
                    const active = (settings.backdropScene || 'mountains') === scene.id;
                    return (
                      <button
                        key={scene.id}
                        type="button"
                        onClick={() =>
                          onUpdateSettings((prev) => ({
                            ...prev,
                            backdropScene: scene.id,
                          }))
                        }
                        className={`group relative overflow-hidden rounded-xl border text-left transition-all cursor-pointer ${
                          active
                            ? 'ring-2 ring-[var(--accent)] border-transparent'
                            : 'border-zinc-200 dark:border-zinc-800 hover:border-zinc-400 dark:hover:border-zinc-600'
                        }`}
                      >
                        <div className={`relative h-14 w-full bg-gradient-to-br ${scene.fallbackClass}`}>
                          {scene.image && (
                            <img
                              src={scene.image}
                              alt={scene.label}
                              referrerPolicy="no-referrer"
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                            />
                          )}
                          <div
                            className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent"
                            aria-hidden="true"
                          />
                          <span className="absolute bottom-1.5 left-2 right-2 text-[11px] font-medium text-white truncate">
                            {scene.label}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-3">
                <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300">
                  Color de acento
                </label>
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {accentOptions.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() =>
                        onUpdateSettings((prev) => ({ ...prev, accentColor: opt.id }))
                      }
                      className={`flex flex-col items-center gap-1.5 py-2.5 px-1 rounded-lg border text-xs cursor-pointer ${
                        settings.accentColor === opt.id
                          ? 'border-zinc-900 dark:border-zinc-100 bg-zinc-100 dark:bg-zinc-800 text-zinc-900 dark:text-zinc-100'
                          : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                      }`}
                    >
                      <span
                        className="w-5 h-5 rounded-full border border-black/10"
                        style={{ backgroundColor: opt.swatch }}
                      />
                      <span className="text-[11px]">{opt.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Estilo de conversación
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(
                      [
                        { id: 'bubbles', label: 'Burbujas' },
                        { id: 'editorial', label: 'Editorial' },
                      ] as { id: ChatLayoutStyle; label: string }[]
                    ).map((st) => {
                      const active = settings.layoutStyle === st.id;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() =>
                            onUpdateSettings((prev) => ({ ...prev, layoutStyle: st.id }))
                          }
                          className={`py-2 px-2.5 rounded-lg border text-xs font-medium cursor-pointer ${
                            active
                              ? 'text-zinc-900 dark:text-zinc-100'
                              : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                          }`}
                          style={
                            active
                              ? { borderColor: 'var(--accent)', backgroundColor: 'var(--accent-soft)' }
                              : undefined
                          }
                        >
                          {st.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                    Tamaño del texto
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(
                      [
                        { id: 'compact', label: 'Chico' },
                        { id: 'normal', label: 'Normal' },
                        { id: 'comfortable', label: 'Amplio' },
                      ] as { id: FontScale; label: string }[]
                    ).map((fs) => {
                      const active = settings.fontScale === fs.id;
                      return (
                        <button
                          key={fs.id}
                          type="button"
                          onClick={() =>
                            onUpdateSettings((prev) => ({ ...prev, fontScale: fs.id }))
                          }
                          className={`py-2 px-2 rounded-lg border text-xs font-medium cursor-pointer ${
                            active
                              ? 'text-zinc-900 dark:text-zinc-100'
                              : 'border-zinc-200 dark:border-zinc-800 text-zinc-600 dark:text-zinc-400'
                          }`}
                          style={
                            active
                              ? { borderColor: 'var(--accent)', backgroundColor: 'var(--accent-soft)' }
                              : undefined
                          }
                        >
                          {fs.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </>
          )}

          {tab === 'voice' && (
            <>
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-4 p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800">
                  <div>
                    <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100 flex items-center gap-2">
                      <Volume2 className="w-4 h-4" />
                      <span>Lectura en tiempo real</span>
                    </div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                      Lee en voz alta cada frase del asistente conforme llega el streaming.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.voice.autoReadResponses}
                    onChange={(e) =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        voice: { ...prev.voice, autoReadResponses: e.target.checked },
                      }))
                    }
                    className="w-4 h-4 accent-[var(--accent)] cursor-pointer"
                  />
                </div>

                <div className="flex items-center justify-between gap-4 p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800">
                  <div>
                    <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      Comandos de voz directos
                    </div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                      Ejecuta acciones habladas como “Nuevo chat”, “Modo oscuro” o “Exportar chat”.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.voice.enableVoiceCommands}
                    onChange={(e) =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        voice: { ...prev.voice, enableVoiceCommands: e.target.checked },
                      }))
                    }
                    className="w-4 h-4 accent-[var(--accent)] cursor-pointer"
                  />
                </div>

                <div className="flex items-center justify-between gap-4 p-3.5 rounded-xl border border-zinc-200 dark:border-zinc-800">
                  <div>
                    <div className="text-sm font-medium text-zinc-900 dark:text-zinc-100">
                      Envío automático al dictar
                    </div>
                    <p className="text-xs text-zinc-500 dark:text-zinc-400 mt-0.5">
                      Envía el mensaje automáticamente al finalizar la frase dictada por micrófono.
                    </p>
                  </div>
                  <input
                    type="checkbox"
                    checked={settings.voice.autoSendOnVoice}
                    onChange={(e) =>
                      onUpdateSettings((prev) => ({
                        ...prev,
                        voice: { ...prev.voice, autoSendOnVoice: e.target.checked },
                      }))
                    }
                    className="w-4 h-4 accent-[var(--accent)] cursor-pointer"
                  />
                </div>
              </div>

              <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                      Idioma de reconocimiento
                    </label>
                    <select
                      value={settings.voice.recognitionLang}
                      onChange={(e) =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          voice: { ...prev.voice, recognitionLang: e.target.value },
                        }))
                      }
                      className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                    >
                      <option value="es-ES">Español (España)</option>
                      <option value="es-MX">Español (México)</option>
                      <option value="es-AR">Español (Argentina)</option>
                      <option value="en-US">Inglés (EE. UU.)</option>
                      <option value="pt-BR">Portugués (Brasil)</option>
                      <option value="fr-FR">Francés</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-zinc-700 dark:text-zinc-300 mb-1.5">
                      Voz de síntesis (TTS)
                    </label>
                    <select
                      value={settings.voice.voiceURI}
                      onChange={(e) =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          voice: { ...prev.voice, voiceURI: e.target.value },
                        }))
                      }
                      className="w-full px-3 py-2 text-xs rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100"
                    >
                      <option value="">Automática según idioma</option>
                      {voices.map((v) => (
                        <option key={v.voiceURI} value={v.voiceURI}>
                          {v.name} ({v.lang})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <div className="flex justify-between text-xs text-zinc-600 dark:text-zinc-400 mb-1 tabular-nums">
                      <span>Velocidad de lectura</span>
                      <span className="font-mono">{settings.voice.speechRate.toFixed(2)}x</span>
                    </div>
                    <input
                      type="range"
                      min="0.75"
                      max="1.75"
                      step="0.05"
                      value={settings.voice.speechRate}
                      onChange={(e) =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          voice: { ...prev.voice, speechRate: parseFloat(e.target.value) },
                        }))
                      }
                      className="w-full accent-[var(--accent)]"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs text-zinc-600 dark:text-zinc-400 mb-1 tabular-nums">
                      <span>Tono</span>
                      <span className="font-mono">{settings.voice.speechPitch.toFixed(2)}</span>
                    </div>
                    <input
                      type="range"
                      min="0.8"
                      max="1.3"
                      step="0.05"
                      value={settings.voice.speechPitch}
                      onChange={(e) =>
                        onUpdateSettings((prev) => ({
                          ...prev,
                          voice: { ...prev.voice, speechPitch: parseFloat(e.target.value) },
                        }))
                      }
                      className="w-full accent-[var(--accent)]"
                    />
                  </div>
                </div>

                <div className="pt-1">
                  <button
                    type="button"
                    onClick={handleToggleVoicePreview}
                    className="min-h-[38px] inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium border border-zinc-200 dark:border-zinc-800 bg-zinc-50 dark:bg-zinc-900 text-zinc-900 dark:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 transition-colors cursor-pointer"
                  >
                    {testingVoice ? (
                      <>
                        <Square className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                        <span>Detener prueba de voz</span>
                      </>
                    ) : (
                      <>
                        <Play className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                        <span>Probar voz seleccionada</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              <div className="pt-4 border-t border-zinc-200 dark:border-zinc-800">
                <h4 className="text-xs font-semibold text-zinc-800 dark:text-zinc-200 mb-2">
                  Comandos de voz disponibles
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 sm:gap-2 text-xs text-zinc-600 dark:text-zinc-400">
                  <div>“Nuevo chat” · Crea conversación</div>
                  <div>“Limpiar chat” · Vacía mensajes</div>
                  <div>“Modo oscuro” · Tema oscuro</div>
                  <div>“Modo claro” · Tema claro</div>
                  <div>“Modo automático” · Tema OS</div>
                  <div>“Exportar chat” · Abre descarga</div>
                  <div>“Leer último mensaje” · Reproduce voz</div>
                  <div>“Detener lectura” · Silencia TTS</div>
                </div>
              </div>
            </>
          )}
        </div>

        <footer className="px-4 sm:px-6 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] border-t border-zinc-200 dark:border-zinc-800 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onResetDefaults}
            className="min-h-[40px] px-1 text-xs text-zinc-500 hover:text-zinc-900 dark:hover:text-zinc-200 cursor-pointer text-left"
          >
            Restaurar valores por defecto
          </button>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] px-5 py-2 rounded-lg text-xs font-medium cursor-pointer shrink-0"
            style={{
              backgroundColor: 'var(--accent)',
              color: 'var(--accent-fg)',
            }}
          >
            Listo
          </button>
        </footer>
      </section>
    </div>
  );
};
