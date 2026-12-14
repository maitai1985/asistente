import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpRight,
  Camera,
  Check,
  Compass,
  Copy,
  Cpu,
  Download,
  Edit3,
  Eraser,
  FileText,
  Map as MapIcon,
  Mic,
  MicOff,
  Moon,
  PanelLeft,
  Paperclip,
  Pause,
  Play,
  RefreshCw,
  Settings,
  Square,
  Sun,
  SunMoon,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  AppSettings,
  BackdropScene,
  Conversation,
  Message,
  ProviderId,
} from './types/chat';
import {
  createConversation,
  DEFAULT_SETTINGS,
  getActiveModelName,
  getProviderLabel,
  getStorageStats,
  loadActiveChatId,
  loadConversations,
  loadSettings,
  saveActiveChatId,
  saveConversations,
  saveSettings,
} from './services/storage';
import { streamChatResponse } from './services/aiClient';
import {
  matchVoiceCommand,
  RealtimeTTS,
  TTSPlaybackState,
} from './services/voiceService';
import { Sidebar } from './components/Sidebar';
import { SettingsDrawer } from './components/SettingsDrawer';
import { ExportModal } from './components/ExportModal';
import { MarkdownMessage } from './components/MarkdownMessage';
import { AssistantAvatar } from './components/AssistantAvatar';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}
interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

function makeId(prefix = 'msg'): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID()}`;
  }
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function formatMsgTime(ts: number): string {
  return new Date(ts).toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function deriveTitle(text: string): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return 'Nueva conversación';
  return clean.length > 44 ? `${clean.slice(0, 44)}…` : clean;
}

export default function App() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [conversations, setConversations] = useState<Conversation[]>(() => {
    const loaded = loadConversations();
    return loaded;
  });
  const [activeId, setActiveId] = useState<string | null>(() => {
    const saved = loadActiveChatId();
    const loaded = loadConversations();
    if (saved && loaded.some((c) => c.id === saved)) return saved;
    return loaded[0]?.id ?? null;
  });

  const [sidebarOpen, setSidebarOpen] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 1024 : true
  );
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);

  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<
    { id: string; name: string; content: string; size: number }[]
  >([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [editingMsgId, setEditingMsgId] = useState<string | null>(null);
  const [editingMsgText, setEditingMsgText] = useState('');
  const [showScrollDown, setShowScrollDown] = useState(false);

  // Voice & TTS states
  const [isListening, setIsListening] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [voiceBanner, setVoiceBanner] = useState<string | null>(null);
  const [ttsState, setTtsState] = useState<TTSPlaybackState>('idle');
  const [ttsMessageId, setTtsMessageId] = useState<string | null>(null);

  const [storageSize, setStorageSize] = useState(() => getStorageStats().formatted);
  const [resolvedDark, setResolvedDark] = useState(false);

  const abortControllerRef = useRef<AbortController | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const mainScrollRef = useRef<HTMLElement | null>(null);
  const isNearBottomRef = useRef(true);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const ttsRef = useRef<RealtimeTTS | null>(null);

  // Initialize RealtimeTTS
  if (!ttsRef.current) {
    ttsRef.current = new RealtimeTTS(settings.voice, (state, msgId) => {
      setTtsState(state);
      setTtsMessageId(msgId);
    });
  }

  useEffect(() => {
    ttsRef.current?.updateSettings(settings.voice);
  }, [settings.voice]);

  // Persist settings and sync theme / accent color
  useEffect(() => {
    saveSettings(settings);
    setStorageSize(getStorageStats().formatted);
  }, [settings]);

  useEffect(() => {
    saveConversations(conversations);
    setStorageSize(getStorageStats().formatted);
  }, [conversations]);

  useEffect(() => {
    saveActiveChatId(activeId);
  }, [activeId]);

  // Automatic & manual dark mode resolution
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: dark)');

    const evaluateTheme = () => {
      let dark = false;
      if (settings.themeMode === 'dark') {
        dark = true;
      } else if (settings.themeMode === 'light') {
        dark = false;
      } else {
        const hour = new Date().getHours();
        const isNightHour = settings.autoNightSchedule && (hour >= 20 || hour < 7);
        dark = media.matches || isNightHour;
      }
      setResolvedDark(dark);
      document.documentElement.classList.toggle('dark', dark);
      document.documentElement.setAttribute('data-accent', settings.accentColor);
    };

    evaluateTheme();
    media.addEventListener('change', evaluateTheme);
    const interval = settings.autoNightSchedule
      ? window.setInterval(evaluateTheme, 60000)
      : null;

    return () => {
      media.removeEventListener('change', evaluateTheme);
      if (interval) window.clearInterval(interval);
    };
  }, [settings.themeMode, settings.autoNightSchedule, settings.accentColor]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeId) ?? null,
    [conversations, activeId]
  );

  // Auto-resize composer textarea
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [input]);

  const lastMessageLen =
    activeConversation?.messages[activeConversation.messages.length - 1]?.content.length ?? 0;

  // Smart scroll to bottom only when user is already near bottom
  useEffect(() => {
    if (isNearBottomRef.current) {
      messagesEndRef.current?.scrollIntoView({ behavior: isStreaming ? 'auto' : 'smooth' });
    }
  }, [activeId, activeConversation?.messages.length, lastMessageLen, isStreaming]);

  useEffect(() => {
    isNearBottomRef.current = true;
    setShowScrollDown(false);
  }, [activeId]);

  const handleViewportScroll = useCallback(() => {
    const el = mainScrollRef.current;
    if (!el) return;
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    const near = distance < 96;
    isNearBottomRef.current = near;
    setShowScrollDown(!near && (activeConversation?.messages.length ?? 0) > 0);
  }, [activeConversation?.messages.length]);

  const scrollToBottom = useCallback(() => {
    isNearBottomRef.current = true;
    setShowScrollDown(false);
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, []);

  const showTemporaryBanner = useCallback((msg: string) => {
    setVoiceBanner(msg);
    window.setTimeout(() => {
      setVoiceBanner((prev) => (prev === msg ? null : prev));
    }, 3500);
  }, []);

  const handleNewChat = useCallback(() => {
    if (isStreaming) {
      abortControllerRef.current?.abort();
      setIsStreaming(false);
    }
    ttsRef.current?.stop();
    const fresh = createConversation(settings);
    setConversations((prev) => [fresh, ...prev]);
    setActiveId(fresh.id);
    setInput('');
    setAttachments([]);
    textareaRef.current?.focus();
  }, [isStreaming, settings]);

  // Global keyboard shortcuts: Cmd/Ctrl + K (new chat), Cmd/Ctrl + , (settings), Escape
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        handleNewChat();
      } else if ((e.metaKey || e.ctrlKey) && e.key === ',') {
        e.preventDefault();
        setSettingsOpen((v) => !v);
      } else if (e.key === 'Escape') {
        if (settingsOpen) {
          setSettingsOpen(false);
        } else if (exportOpen) {
          setExportOpen(false);
        } else if (isStreaming) {
          abortControllerRef.current?.abort();
          setIsStreaming(false);
          ttsRef.current?.flushStream();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [exportOpen, handleNewChat, isStreaming, settingsOpen]);

  const handleClearActiveChat = useCallback(() => {
    if (!activeId) return;
    ttsRef.current?.stop();
    setConversations((prev) =>
      prev.map((c) =>
        c.id === activeId
          ? { ...c, title: 'Nueva conversación', messages: [], updatedAt: Date.now() }
          : c
      )
    );
  }, [activeId]);

  const sendPrompt = useCallback(
    async (rawText: string, overrideHistory?: Message[], targetConvId?: string) => {
      const currentAttachments = overrideHistory ? [] : attachments;
      const trimmedText = rawText.trim();
      if ((!trimmedText && currentAttachments.length === 0) || isStreaming) return;

      const attachmentBlock = currentAttachments
        .map((att) => `Archivo adjunto (${att.name}):\n\`\`\`\n${att.content}\n\`\`\``)
        .join('\n\n');
      const promptText = attachmentBlock
        ? `${trimmedText || 'Analiza el contenido adjunto:'}\n\n${attachmentBlock}`
        : trimmedText;

      let convId = targetConvId || activeId;
      let baseConv = conversations.find((c) => c.id === convId);

      if (!baseConv) {
        const fresh = createConversation(settings);
        fresh.title = deriveTitle(trimmedText || currentAttachments[0]?.name || 'Nueva conversación');
        convId = fresh.id;
        baseConv = fresh;
        setConversations((prev) => [fresh, ...prev]);
        setActiveId(fresh.id);
      }

      const now = Date.now();
      const userMsg: Message = {
        id: makeId('usr'),
        role: 'user',
        content: promptText,
        createdAt: now,
      };

      const assistantMsgId = makeId('ast');
      const activeProvider = settings.activeProvider;
      const activeModel = getActiveModelName(settings, activeProvider);

      const assistantPlaceholder: Message = {
        id: assistantMsgId,
        role: 'assistant',
        content: '',
        createdAt: now + 1,
        provider: activeProvider,
        model: activeModel,
      };

      const historyBefore = overrideHistory ?? baseConv.messages;
      const messagesForApi = [...historyBefore, userMsg];

      isNearBottomRef.current = true;
      setConversations((prev) =>
        prev.map((c) => {
          if (c.id !== convId) return c;
          const isFirst = historyBefore.length === 0;
          return {
            ...c,
            title: isFirst
              ? deriveTitle(trimmedText || currentAttachments[0]?.name || 'Nueva conversación')
              : c.title,
            provider: activeProvider,
            model: activeModel,
            updatedAt: Date.now(),
            messages: [...messagesForApi, assistantPlaceholder],
          };
        })
      );

      setInput('');
      if (!overrideHistory) setAttachments([]);
      setIsStreaming(true);

      if (settings.voice.autoReadResponses) {
        ttsRef.current?.startStream(assistantMsgId);
      } else {
        ttsRef.current?.stop();
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;

      try {
        await streamChatResponse({
          provider: activeProvider,
          settings,
          messages: messagesForApi,
          systemPrompt: settings.systemPrompt,
          signal: controller.signal,
          onChunk: (delta) => {
            setConversations((prev) =>
              prev.map((c) => {
                if (c.id !== convId) return c;
                return {
                  ...c,
                  updatedAt: Date.now(),
                  messages: c.messages.map((m) =>
                    m.id === assistantMsgId
                      ? { ...m, content: m.content + delta }
                      : m
                  ),
                };
              })
            );
            if (settings.voice.autoReadResponses) {
              ttsRef.current?.enqueueDelta(delta, assistantMsgId);
            }
          },
        });

        if (settings.voice.autoReadResponses) {
          ttsRef.current?.flushStream();
        }
      } catch (err) {
        if (controller.signal.aborted) {
          ttsRef.current?.flushStream();
        } else {
          const message =
            err instanceof Error
              ? err.message
              : 'Error inesperado al conectar con el modelo.';
          setConversations((prev) =>
            prev.map((c) => {
              if (c.id !== convId) return c;
              return {
                ...c,
                updatedAt: Date.now(),
                messages: c.messages.map((m) =>
                  m.id === assistantMsgId
                    ? {
                        ...m,
                        error: true,
                        content: m.content
                          ? `${m.content}\n\n[Error: ${message}]`
                          : `No se pudo completar la respuesta: ${message}`,
                      }
                    : m
                ),
              };
            })
          );
        }
      } finally {
        setIsStreaming(false);
        abortControllerRef.current = null;
      }
    },
    [activeId, attachments, conversations, isStreaming, settings]
  );

  const handleStopStreaming = () => {
    abortControllerRef.current?.abort();
    setIsStreaming(false);
    ttsRef.current?.flushStream();
  };

  const handleRegenerateLast = () => {
    if (!activeConversation || isStreaming) return;
    const msgs = activeConversation.messages;
    const lastUserIndex = [...msgs].reverse().findIndex((m) => m.role === 'user');
    if (lastUserIndex === -1) return;
    const actualIdx = msgs.length - 1 - lastUserIndex;
    const lastUserMsg = msgs[actualIdx];
    const priorHistory = msgs.slice(0, actualIdx);
    sendPrompt(lastUserMsg.content, priorHistory, activeConversation.id);
  };

  const handleSaveEditedMessage = (msgId: string) => {
    if (!activeConversation || isStreaming) return;
    const idx = activeConversation.messages.findIndex((m) => m.id === msgId);
    if (idx === -1) return;
    const trimmed = editingMsgText.trim();
    if (!trimmed) return;
    const prior = activeConversation.messages.slice(0, idx);
    setEditingMsgId(null);
    sendPrompt(trimmed, prior, activeConversation.id);
  };

  const executeVoiceCommand = useCallback(
    (transcript: string): boolean => {
      if (!settings.voice.enableVoiceCommands) return false;
      const match = matchVoiceCommand(transcript);
      if (!match) return false;

      switch (match.action) {
        case 'new_chat':
          handleNewChat();
          break;
        case 'clear_chat':
          handleClearActiveChat();
          break;
        case 'theme_dark':
          setSettings((prev) => ({ ...prev, themeMode: 'dark' }));
          break;
        case 'theme_light':
          setSettings((prev) => ({ ...prev, themeMode: 'light' }));
          break;
        case 'theme_auto':
          setSettings((prev) => ({ ...prev, themeMode: 'auto' }));
          break;
        case 'open_export':
          setExportOpen(true);
          break;
        case 'open_settings':
          setSettingsOpen(true);
          break;
        case 'stop_tts':
          ttsRef.current?.stop();
          break;
        case 'toggle_auto_tts':
          setSettings((prev) => ({
            ...prev,
            voice: {
              ...prev.voice,
              autoReadResponses: !prev.voice.autoReadResponses,
            },
          }));
          break;
        case 'read_last': {
          const lastAst = [...(activeConversation?.messages || [])]
            .reverse()
            .find((m) => m.role === 'assistant' && m.content.trim());
          if (lastAst) {
            ttsRef.current?.speakText(lastAst.content, lastAst.id);
          }
          break;
        }
      }
      showTemporaryBanner(`Comando de voz: ${match.label}`);
      return true;
    },
    [
      activeConversation?.messages,
      handleClearActiveChat,
      handleNewChat,
      settings.voice.enableVoiceCommands,
      showTemporaryBanner,
    ]
  );

  const toggleVoiceRecognition = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      setInterimTranscript('');
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      showTemporaryBanner(
        'Tu navegador no soporta reconocimiento de voz Web Speech API.'
      );
      return;
    }

    const recognition = new Ctor();
    recognition.lang = settings.voice.recognitionLang || 'es-ES';
    recognition.interimResults = true;
    recognition.continuous = false;

    let finalCaptured = '';

    recognition.onresult = (event) => {
      let interim = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const txt = res[0]?.transcript || '';
        if (res.isFinal) {
          finalCaptured += txt + ' ';
        } else {
          interim += txt;
        }
      }
      setInterimTranscript(interim.trim());
      if (finalCaptured.trim()) {
        const spoken = finalCaptured.trim();
        finalCaptured = '';
        const handledAsCommand = executeVoiceCommand(spoken);
        if (!handledAsCommand) {
          if (settings.voice.autoSendOnVoice) {
            sendPrompt(spoken);
          } else {
            setInput((prev) => (prev ? `${prev} ${spoken}` : spoken));
          }
        }
      }
    };

    recognition.onerror = (ev) => {
      setIsListening(false);
      setInterimTranscript('');
      if (ev.error !== 'no-speech' && ev.error !== 'aborted') {
        showTemporaryBanner(`Error de micrófono: ${ev.error}`);
      }
    };

    recognition.onend = () => {
      setIsListening(false);
      setInterimTranscript('');
    };

    recognitionRef.current = recognition;
    recognition.start();
    setIsListening(true);
  };

  const handleCopyMessage = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1600);
    } catch {
      // Ignore
    }
  };

  const cycleThemeMode = () => {
    setSettings((prev) => {
      const next =
        prev.themeMode === 'auto'
          ? 'light'
          : prev.themeMode === 'light'
          ? 'dark'
          : 'auto';
      return { ...prev, themeMode: next };
    });
  };

  const handleDeleteChat = (id: string) => {
    setConversations((prev) => {
      const remaining = prev.filter((c) => c.id !== id);
      if (activeId === id) {
        setActiveId(remaining[0]?.id ?? null);
      }
      return remaining;
    });
  };

  const handleRenameChat = (id: string, title: string) => {
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, title } : c))
    );
  };

  const handleTogglePin = (id: string) => {
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, pinned: !c.pinned } : c))
    );
  };

  const handleAttachFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;

    const loaded: { id: string; name: string; content: string; size: number }[] = [];
    for (const file of files.slice(0, 4)) {
      if (file.size > 200 * 1024) {
        showTemporaryBanner(`${file.name} supera el límite de 200 KB para contexto local.`);
        continue;
      }
      try {
        const text = await file.text();
        loaded.push({
          id: makeId('att'),
          name: file.name,
          content: text.slice(0, 35000),
          size: file.size,
        });
      } catch {
        showTemporaryBanner(`No se pudo leer ${file.name}.`);
      }
    }
    if (loaded.length > 0) {
      setAttachments((prev) => [...prev, ...loaded].slice(0, 4));
    }
  };

  const handleImportConversations = (imported: Conversation[]) => {
    setConversations((prev) => {
      const map = new Map<string, Conversation>();
      for (const c of prev) map.set(c.id, c);
      for (const c of imported) map.set(c.id, c);
      return Array.from(map.values()).sort((a, b) => b.updatedAt - a.updatedAt);
    });
    if (!activeId && imported[0]) {
      setActiveId(imported[0].id);
    }
  };

  const textSizeClass =
    settings.fontScale === 'compact'
      ? 'text-[13.5px]'
      : settings.fontScale === 'comfortable'
      ? 'text-[16px]'
      : 'text-[15px]';

  const activeProviderLabel = getProviderLabel(settings.activeProvider);
  const activeModelLabel = getActiveModelName(settings);

  const HERO_BANNER_IMG = '/src/assets/images/hero_travel_horizon_1797270237675.jpg';

  const BACKDROP_SCENE_MAP: Record<
    Exclude<BackdropScene, 'none'>,
    { src: string; alt: string }
  > = {
    mountains: {
      src: '/src/assets/images/bg_travel_mountains_1797270237315.jpg',
      alt: 'Paisaje de montañas alpinas y lago crepuscular',
    },
    horizon: {
      src: '/src/assets/images/hero_travel_horizon_1797270237675.jpg',
      alt: 'Acantilados costeros al atardecer',
    },
    coast: {
      src: '/src/assets/images/card_travel_coast_1797270239051.jpg',
      alt: 'Costa nórdica con acantilados de basalto y faro',
    },
    desert: {
      src: '/src/assets/images/card_travel_desert_1797270238500.jpg',
      alt: 'Dunas del desierto bajo el crepúsculo',
    },
    kyoto: {
      src: '/src/assets/images/card_travel_kyoto_1797270238858.jpg',
      alt: 'Valle nocturno con faroles en Kioto',
    },
  };

  const activeBackdrop =
    settings.backdropScene && settings.backdropScene !== 'none'
      ? BACKDROP_SCENE_MAP[settings.backdropScene] ?? BACKDROP_SCENE_MAP.mountains
      : null;

  const starterPrompts = [
    {
      title: 'Itinerario por los Alpes',
      image: '/src/assets/images/card_travel_alps_1797270238031.jpg',
      accentClass: 'text-sky-600 dark:text-sky-400',
      fallbackBg: 'from-sky-500/20 to-indigo-500/20',
      icon: <Compass className="w-4 h-4" />,
      prompt:
        'Diseña una ruta de 5 días por los Dolomitas y Alpes con miradores al amanecer, alojamientos tranquilos y lista de equipaje.',
    },
    {
      title: 'Cultura e idiomas en Kioto',
      image: '/src/assets/images/card_travel_kyoto_1797270238858.jpg',
      accentClass: 'text-amber-600 dark:text-amber-400',
      fallbackBg: 'from-amber-500/20 to-orange-500/20',
      icon: <MapIcon className="w-4 h-4" />,
      prompt:
        'Prepara una guía cultural para viajar a Kioto: etiqueta local, paseos nocturnos recomendados y 10 frases útiles en japonés.',
    },
    {
      title: 'Crónica y fotografía de viaje',
      image: '/src/assets/images/card_travel_desert_1797270238500.jpg',
      accentClass: 'text-rose-600 dark:text-rose-400',
      fallbackBg: 'from-orange-500/20 to-rose-500/20',
      icon: <Camera className="w-4 h-4" />,
      prompt:
        'Dame ajustes clave de cámara para fotografiar paisajes crepusculares y una estructura evocadora para mi diario de viaje.',
    },
    {
      title: 'Ollama o Hermes sin conexión',
      image: '/src/assets/images/card_travel_coast_1797270239051.jpg',
      accentClass: 'text-emerald-600 dark:text-emerald-400',
      fallbackBg: 'from-emerald-500/20 to-cyan-500/20',
      icon: <Cpu className="w-4 h-4" />,
      prompt:
        'Explícame paso a paso cómo configurar OLLAMA_ORIGINS o Hermes para usar este asistente durante vuelos y viajes sin internet.',
    },
  ];

  return (
    <div className="h-dvh w-full overflow-hidden flex bg-[#F4F6FA] dark:bg-[#04060A] text-slate-900 dark:text-slate-100">
      <Sidebar
        isOpen={sidebarOpen}
        onCloseMobile={() => setSidebarOpen(false)}
        conversations={conversations}
        activeId={activeId}
        settings={settings}
        storageSize={storageSize}
        onSelectChat={(id) => {
          setActiveId(id);
          ttsRef.current?.stop();
        }}
        onNewChat={handleNewChat}
        onDeleteChat={handleDeleteChat}
        onRenameChat={handleRenameChat}
        onTogglePin={handleTogglePin}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenExport={() => setExportOpen(true)}
      />

      <div className="relative flex-1 min-w-0 flex flex-col h-full modern-canvas overflow-hidden">
        {activeBackdrop && (
          <div
            className="pointer-events-none select-none absolute inset-0 z-0 overflow-hidden"
            aria-hidden="true"
          >
            <img
              src={activeBackdrop.src}
              alt={activeBackdrop.alt}
              referrerPolicy="no-referrer"
              className="w-full h-full object-cover opacity-55 dark:opacity-50 scale-[1.02]"
            />
            <div className="absolute inset-0 bg-[#F4F6FA]/82 dark:bg-gradient-to-b dark:from-[#04060A]/76 dark:via-[#04060A]/72 dark:to-[#04060A]/90" />
          </div>
        )}

        {/* Subtle top color prism hairline */}
        <div
          className="relative z-10 h-[2px] w-full shrink-0 bg-gradient-to-r from-sky-500 via-teal-400 to-amber-400 opacity-85"
          aria-hidden="true"
        />

        {/* Top Bar */}
        <header className="relative z-10 h-14 px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-4 border-b border-slate-200/80 dark:border-white/[0.08] bg-white/75 dark:bg-[#05070C]/80 backdrop-blur-xl shrink-0">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen((v) => !v)}
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-200/60 dark:hover:bg-white/[0.06] transition-colors cursor-pointer shrink-0"
              aria-label="Alternar barra lateral"
            >
              <PanelLeft className="w-4 h-4" />
            </button>

            <div className="min-w-0 flex flex-col sm:flex-row sm:items-center sm:gap-2.5">
              <h1 className="font-display font-semibold text-sm sm:text-[15px] leading-tight tracking-tight text-slate-900 dark:text-slate-100 truncate">
                {activeConversation ? activeConversation.title : settings.assistantName}
              </h1>
              <span className="text-slate-300 dark:text-slate-700 hidden sm:inline" aria-hidden="true">
                /
              </span>
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="inline-flex items-center gap-1 text-[11px] sm:text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer truncate max-w-[175px] sm:max-w-[260px]"
                title="Cambiar motor o modelo"
              >
                <span className="font-medium shrink-0">{activeProviderLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono truncate">{activeModelLabel}</span>
              </button>
            </div>
          </div>

          <div className="flex items-center gap-1 sm:gap-1.5 shrink-0">
            <select
              aria-label="Motor activo"
              value={settings.activeProvider}
              onChange={(e) =>
                setSettings((prev) => ({
                  ...prev,
                  activeProvider: e.target.value as ProviderId,
                }))
              }
              className="hidden md:block px-2.5 py-1.5 text-xs font-medium rounded-xl border border-slate-200/90 dark:border-white/[0.08] bg-white/80 dark:bg-white/[0.05] text-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <option value="gemini">Gemini</option>
              <option value="ollama">Ollama</option>
              <option value="hermes">Hermes</option>
              <option value="external">API Externa</option>
            </select>

            <button
              type="button"
              onClick={() =>
                setSettings((prev) => {
                  const nextVal = !prev.voice.autoReadResponses;
                  if (!nextVal) ttsRef.current?.stop();
                  return {
                    ...prev,
                    voice: { ...prev.voice, autoReadResponses: nextVal },
                  };
                })
              }
              title={
                settings.voice.autoReadResponses
                  ? 'Lectura en tiempo real activada'
                  : 'Activar lectura en tiempo real'
              }
              className={`min-h-[38px] min-w-[38px] sm:min-h-[34px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                settings.voice.autoReadResponses
                  ? 'border-emerald-500/40 dark:border-emerald-400/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                  : 'border-slate-200/90 dark:border-white/[0.08] bg-white/70 dark:bg-white/[0.04] text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {settings.voice.autoReadResponses ? (
                <Volume2 className="w-3.5 h-3.5" />
              ) : (
                <VolumeX className="w-3.5 h-3.5" />
              )}
              <span className="hidden lg:inline">Lectura en vivo</span>
            </button>

            <button
              type="button"
              onClick={cycleThemeMode}
              title={`Tema: ${
                settings.themeMode === 'auto'
                  ? `Automático (${resolvedDark ? 'Oscuro' : 'Claro'})`
                  : settings.themeMode === 'dark'
                  ? 'Oscuro'
                  : 'Claro'
              }`}
              className="min-h-[38px] min-w-[38px] sm:min-h-[34px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium border border-slate-200/90 dark:border-white/[0.08] bg-white/70 dark:bg-white/[0.04] text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-white/[0.08] transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {settings.themeMode === 'auto' ? (
                <SunMoon className="w-3.5 h-3.5 text-blue-600 dark:text-sky-400" />
              ) : settings.themeMode === 'dark' ? (
                <Moon className="w-3.5 h-3.5 text-indigo-400" />
              ) : (
                <Sun className="w-3.5 h-3.5 text-amber-500" />
              )}
              <span className="hidden sm:inline capitalize">
                {settings.themeMode === 'auto' ? 'Auto' : settings.themeMode === 'dark' ? 'Oscuro' : 'Claro'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setExportOpen(true)}
              className="min-h-[38px] min-w-[38px] sm:min-h-[34px] inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium border border-slate-200/90 dark:border-white/[0.08] bg-white/70 dark:bg-white/[0.04] text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-white/[0.08] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              title="Exportar conversación"
            >
              <Download className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              <span className="hidden lg:inline">Exportar</span>
            </button>

            {activeConversation && activeConversation.messages.length > 0 && !isStreaming && (
              <button
                type="button"
                onClick={handleClearActiveChat}
                className="min-h-[38px] min-w-[38px] sm:min-h-[34px] inline-flex items-center justify-center p-2 rounded-xl border border-slate-200/90 dark:border-white/[0.08] bg-white/70 dark:bg-white/[0.04] text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-white/[0.08] transition-colors cursor-pointer shrink-0"
                aria-label="Vaciar mensajes"
                title="Vaciar mensajes de este chat"
              >
                <Eraser className="w-3.5 h-3.5" />
              </button>
            )}

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              className="min-h-[38px] min-w-[38px] sm:min-h-[34px] inline-flex items-center justify-center p-2 rounded-xl border border-slate-200/90 dark:border-white/[0.08] bg-white/70 dark:bg-white/[0.04] text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-white/[0.08] transition-colors cursor-pointer shrink-0"
              aria-label="Abrir ajustes (Ctrl+,)"
              title="Configuración y conexión (Ctrl+,)"
            >
              <Settings className="w-3.5 h-3.5" />
            </button>
          </div>
        </header>

        {/* Active TTS playback bar */}
        {ttsState !== 'idle' && (
          <div className="relative z-10 px-3 sm:px-6 py-2 border-b border-slate-200/80 dark:border-white/[0.08] bg-white/75 dark:bg-[#070A10]/88 backdrop-blur-md flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300">
              <Volume2 className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
              <span>
                {ttsState === 'speaking'
                  ? 'Reproduciendo lectura en voz alta…'
                  : 'Lectura en pausa'}
              </span>
            </div>
            <div className="flex items-center gap-2">
              {ttsState === 'speaking' ? (
                <button
                  type="button"
                  onClick={() => ttsRef.current?.pause()}
                  className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-white/15 hover:bg-white dark:hover:bg-white/10 cursor-pointer"
                >
                  <Pause className="w-3 h-3" />
                  <span>Pausar</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => ttsRef.current?.resume()}
                  className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-white/15 hover:bg-white dark:hover:bg-white/10 cursor-pointer"
                >
                  <Play className="w-3 h-3" />
                  <span>Reanudar</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => ttsRef.current?.stop()}
                className="min-h-[34px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-white/15 hover:bg-white dark:hover:bg-white/10 cursor-pointer"
              >
                <Square className="w-3 h-3" />
                <span>Detener</span>
              </button>
            </div>
          </div>
        )}

        {/* Messages Viewport */}
        <main
          ref={mainScrollRef}
          onScroll={handleViewportScroll}
          className="relative z-10 flex-1 overflow-y-auto px-3 sm:px-6 py-4 sm:py-6"
        >
          {!activeConversation || activeConversation.messages.length === 0 ? (
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="max-w-4xl mx-auto min-h-full flex flex-col justify-center py-2 sm:py-4 space-y-4 sm:space-y-5"
            >
              {/* Visual Hero Showcase Banner */}
              <div className="relative min-h-[168px] sm:h-56 w-full rounded-2xl sm:rounded-3xl overflow-hidden border border-slate-200/80 dark:border-white/10 bg-gradient-to-br from-slate-900 via-sky-950/60 to-amber-950/40 shadow-sm flex flex-col justify-end">
                <img
                  src={HERO_BANNER_IMG}
                  alt="Horizonte costero al atardecer sobre acantilados"
                  referrerPolicy="no-referrer"
                  className="absolute inset-0 w-full h-full object-cover"
                />
                <div
                  className="absolute inset-0 bg-gradient-to-t from-[#04060A]/92 via-[#04060A]/48 to-[#04060A]/15"
                  aria-hidden="true"
                />
                <div className="relative z-10 p-4 sm:p-8">
                  <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4">
                    <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                      <AssistantAvatar
                        style={settings.avatarStyle}
                        name={settings.assistantName}
                        size="lg"
                      />
                      <div className="min-w-0">
                        <h2 className="font-display font-semibold text-xl sm:text-3xl tracking-tight text-white text-balance">
                          Hola, soy {settings.assistantName}
                        </h2>
                        <p className="text-xs sm:text-sm text-slate-200/90 mt-1 truncate">
                          Motor activo: <span className="font-semibold text-white">{activeProviderLabel}</span> · {activeModelLabel}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setSettingsOpen(true)}
                      className="self-start sm:self-auto min-h-[38px] inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-xl text-xs font-medium bg-white/15 hover:bg-white/25 text-white backdrop-blur-md border border-white/20 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Settings className="w-3.5 h-3.5" />
                      <span>Configurar motor</span>
                    </button>
                  </div>
                </div>
              </div>

              {/* 4 Visual Bento Starter Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                {starterPrompts.map((item) => (
                  <button
                    key={item.title}
                    type="button"
                    onClick={() => sendPrompt(item.prompt)}
                    className="group flex flex-row sm:flex-col overflow-hidden rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white/90 dark:bg-[#0A0E16]/90 backdrop-blur-md hover:-translate-y-0.5 hover:shadow-lg transition-all text-left cursor-pointer"
                  >
                    <div className={`relative w-24 sm:w-full min-h-[88px] sm:h-28 shrink-0 overflow-hidden bg-gradient-to-br ${item.fallbackBg}`}>
                      <img
                        src={item.image}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    </div>
                    <div className="p-3 sm:p-4 min-w-0 flex-1 flex flex-col justify-center">
                      <div className="flex items-center justify-between gap-2 mb-1 sm:mb-1.5">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className={`${item.accentClass} shrink-0`}>{item.icon}</span>
                          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {item.title}
                          </span>
                        </div>
                        <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-800 dark:group-hover:text-white transition-colors shrink-0" />
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                        {item.prompt}
                      </p>
                    </div>
                  </button>
                ))}
              </div>
            </motion.div>
          ) : (
            <div className="max-w-3xl mx-auto space-y-6 pb-4">
              {activeConversation.messages.map((msg, index) => {
                const isUser = msg.role === 'user';
                const isLastAssistant =
                  !isUser && index === activeConversation.messages.length - 1;
                const isCurrentlySpeaking =
                  ttsState !== 'idle' && ttsMessageId === msg.id;

                if (settings.layoutStyle === 'editorial') {
                  return (
                    <motion.article
                      key={msg.id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                      className={`group pb-6 border-b border-slate-200/80 dark:border-white/[0.07] last:border-b-0 ${textSizeClass}`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-2.5">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400 min-w-0">
                          {isUser ? (
                            <span className="font-semibold text-slate-900 dark:text-slate-100">
                              Tú
                            </span>
                          ) : (
                            <>
                              <AssistantAvatar
                                style={settings.avatarStyle}
                                name={settings.assistantName}
                                size="sm"
                              />
                              <span className="font-semibold text-slate-900 dark:text-slate-100">
                                {settings.assistantName}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span>
                                {getProviderLabel(msg.provider || activeConversation.provider)}
                              </span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums font-mono text-[11px]">
                            {formatMsgTime(msg.createdAt)}
                          </span>
                        </div>

                        <div className="flex items-center gap-1 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:focus-within:opacity-100 transition-opacity shrink-0">
                          <button
                            type="button"
                            onClick={() => handleCopyMessage(msg.id, msg.content)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                            title="Copiar mensaje"
                          >
                            {copiedId === msg.id ? (
                              <Check className="w-3.5 h-3.5 text-emerald-500" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                          {!isUser && msg.content && (
                            <button
                              type="button"
                              onClick={() =>
                                isCurrentlySpeaking
                                  ? ttsRef.current?.stop()
                                  : ttsRef.current?.speakText(msg.content, msg.id)
                              }
                              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                              title={isCurrentlySpeaking ? 'Detener lectura' : 'Escuchar respuesta'}
                            >
                              {isCurrentlySpeaking ? (
                                <Square className="w-3.5 h-3.5" />
                              ) : (
                                <Volume2 className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                          {isUser && !isStreaming && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMsgId(msg.id);
                                setEditingMsgText(msg.content);
                              }}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                              title="Editar y reenviar"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {isLastAssistant && !isStreaming && (
                            <button
                              type="button"
                              onClick={handleRegenerateLast}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                              title="Regenerar respuesta"
                            >
                              <RefreshCw className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {editingMsgId === msg.id ? (
                        <div className="space-y-2 mt-2">
                          <textarea
                            rows={3}
                            value={editingMsgText}
                            onChange={(e) => setEditingMsgText(e.target.value)}
                            className="w-full p-3 text-sm rounded-xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#111521]"
                          />
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => handleSaveEditedMessage(msg.id)}
                              className="px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
                              style={{
                                backgroundColor: 'var(--accent)',
                                color: 'var(--accent-fg)',
                              }}
                            >
                              Guardar y reenviar
                            </button>
                            <button
                              type="button"
                              onClick={() => setEditingMsgId(null)}
                              className="px-3 py-1.5 rounded-lg text-xs border border-slate-300 dark:border-white/15 cursor-pointer"
                            >
                              Cancelar
                            </button>
                          </div>
                        </div>
                      ) : isUser ? (
                        <div className="whitespace-pre-wrap leading-relaxed text-slate-800 dark:text-slate-200">
                          {msg.content}
                        </div>
                      ) : msg.content ? (
                        <div className={msg.error ? 'text-red-600 dark:text-red-400' : ''}>
                          <MarkdownMessage content={msg.content} />
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 py-1">
                          <span className="inline-flex items-end gap-0.5 h-3.5" aria-hidden="true">
                            <span
                              className="w-1 h-2.5 rounded-full typing-bar"
                              style={{ backgroundColor: 'var(--accent)', animationDelay: '0ms' }}
                            />
                            <span
                              className="w-1 h-3.5 rounded-full typing-bar"
                              style={{ backgroundColor: 'var(--accent)', animationDelay: '160ms' }}
                            />
                            <span
                              className="w-1 h-2 rounded-full typing-bar"
                              style={{ backgroundColor: 'var(--accent)', animationDelay: '320ms' }}
                            />
                          </span>
                          <span>
                            Conectando con {getProviderLabel(msg.provider || activeConversation.provider)}…
                          </span>
                        </div>
                      )}
                    </motion.article>
                  );
                }

                // Bubbles layout
                return (
                  <motion.article
                    key={msg.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    className={`group flex gap-2.5 sm:gap-3.5 ${isUser ? 'justify-end' : 'justify-start'} ${textSizeClass}`}
                  >
                    {!isUser && (
                      <div className="mt-1 shrink-0 hidden sm:block">
                        <AssistantAvatar
                          style={settings.avatarStyle}
                          name={settings.assistantName}
                          size="sm"
                        />
                      </div>
                    )}

                    <div
                      className={`max-w-[92%] sm:max-w-[78%] min-w-0 space-y-1.5 ${
                        isUser ? 'items-end flex flex-col' : ''
                      }`}
                    >
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400 px-1">
                        <span className="font-medium">{isUser ? 'Tú' : settings.assistantName}</span>
                        {!isUser && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{getProviderLabel(msg.provider || activeConversation.provider)}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span className="tabular-nums font-mono">
                          {formatMsgTime(msg.createdAt)}
                        </span>
                      </div>

                      {editingMsgId === msg.id ? (
                        <div className="w-full max-w-full sm:min-w-[280px] p-3 sm:p-3.5 rounded-2xl border border-slate-300 dark:border-white/15 bg-white dark:bg-[#111521] space-y-2 shadow-sm">
                          <textarea
                            rows={3}
                            value={editingMsgText}
                            onChange={(e) => setEditingMsgText(e.target.value)}
                            className="w-full p-2 text-sm rounded-lg border border-slate-200 dark:border-white/10 bg-transparent focus:outline-none"
                          />
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingMsgId(null)}
                              className="px-3 py-1.5 rounded-lg text-xs border border-slate-300 dark:border-white/15 cursor-pointer"
                            >
                              Cancelar
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSaveEditedMessage(msg.id)}
                              className="px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
                              style={{
                                backgroundColor: 'var(--accent)',
                                color: 'var(--accent-fg)',
                              }}
                            >
                              Reenviar
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div
                          className={`rounded-2xl px-3.5 sm:px-4.5 py-2.5 sm:py-3.5 ${
                            isUser
                              ? 'rounded-br-md shadow-sm'
                              : msg.error
                              ? 'border border-red-300 dark:border-red-900 bg-red-50/85 dark:bg-red-950/35 text-red-900 dark:text-red-200'
                              : 'border border-slate-200/80 dark:border-white/[0.08] bg-white/92 dark:bg-[#070A10]/88 backdrop-blur-md text-slate-900 dark:text-slate-100 shadow-xs rounded-bl-md'
                          }`}
                          style={
                            isUser
                              ? {
                                  backgroundColor: 'var(--accent)',
                                  color: 'var(--accent-fg)',
                                }
                              : undefined
                          }
                        >
                          {isUser ? (
                            <div className="whitespace-pre-wrap leading-relaxed break-words">
                              {msg.content}
                            </div>
                          ) : msg.content ? (
                            <MarkdownMessage content={msg.content} />
                          ) : (
                            <div className="inline-flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 py-0.5">
                              <span className="inline-flex items-end gap-0.5 h-3.5" aria-hidden="true">
                                <span
                                  className="w-1 h-2.5 rounded-full typing-bar"
                                  style={{ backgroundColor: 'var(--accent)', animationDelay: '0ms' }}
                                />
                                <span
                                  className="w-1 h-3.5 rounded-full typing-bar"
                                  style={{ backgroundColor: 'var(--accent)', animationDelay: '160ms' }}
                                />
                                <span
                                  className="w-1 h-2 rounded-full typing-bar"
                                  style={{ backgroundColor: 'var(--accent)', animationDelay: '320ms' }}
                                />
                              </span>
                              <span>
                                Generando respuesta con {getProviderLabel(msg.provider || activeConversation.provider)}…
                              </span>
                            </div>
                          )}
                        </div>
                      )}

                      {editingMsgId !== msg.id && (
                        <div className="flex flex-wrap items-center gap-1 px-1 opacity-100 lg:opacity-0 lg:group-hover:opacity-100 lg:focus-within:opacity-100 transition-opacity">
                          <button
                            type="button"
                            onClick={() => handleCopyMessage(msg.id, msg.content)}
                            className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                          >
                            {copiedId === msg.id ? (
                              <Check className="w-3 h-3 text-emerald-500" />
                            ) : (
                              <Copy className="w-3 h-3" />
                            )}
                            <span>{copiedId === msg.id ? 'Copiado' : 'Copiar'}</span>
                          </button>

                          {!isUser && msg.content && (
                            <button
                              type="button"
                              onClick={() =>
                                isCurrentlySpeaking
                                  ? ttsRef.current?.stop()
                                  : ttsRef.current?.speakText(msg.content, msg.id)
                              }
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                            >
                              {isCurrentlySpeaking ? (
                                <>
                                  <Square className="w-3 h-3" />
                                  <span>Detener</span>
                                </>
                              ) : (
                                <>
                                  <Volume2 className="w-3 h-3" />
                                  <span>Escuchar</span>
                                </>
                              )}
                            </button>
                          )}

                          {isUser && !isStreaming && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMsgId(msg.id);
                                setEditingMsgText(msg.content);
                              }}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                            >
                              <Edit3 className="w-3 h-3" />
                              <span>Editar</span>
                            </button>
                          )}

                          {isLastAssistant && !isStreaming && (
                            <button
                              type="button"
                              onClick={handleRegenerateLast}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[11px] text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 cursor-pointer"
                            >
                              <RefreshCw className="w-3 h-3" />
                              <span>Regenerar</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  </motion.article>
                );
              })}
              <div ref={messagesEndRef} />
            </div>
          )}
        </main>

        {/* Prompt Composer Dock */}
        <footer className="relative z-10 px-3 sm:px-6 pt-2 pb-[max(0.85rem,env(safe-area-inset-bottom))] shrink-0">
          {showScrollDown && (
            <div className="absolute -top-11 left-1/2 -translate-x-1/2 z-20">
              <button
                type="button"
                onClick={scrollToBottom}
                className="min-h-[34px] inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-medium border border-slate-200 dark:border-white/15 bg-white/95 dark:bg-[#090C14]/95 text-slate-700 dark:text-slate-200 shadow-md backdrop-blur-md hover:bg-white dark:hover:bg-[#101624] transition-colors cursor-pointer"
                aria-label="Ir al último mensaje"
              >
                <ArrowDown className="w-3.5 h-3.5" style={{ color: 'var(--accent)' }} />
                <span>Ir al final</span>
              </button>
            </div>
          )}

          <div className="max-w-3xl mx-auto space-y-2">
            {(isListening || voiceBanner) && (
              <div className="px-3.5 sm:px-4 py-2 rounded-2xl border border-slate-200/90 dark:border-white/[0.08] bg-white/85 dark:bg-[#070A10]/90 backdrop-blur-xl text-xs flex items-center justify-between gap-3 shadow-sm">
                <div className="flex items-center gap-2 min-w-0">
                  <Mic className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                  <span className="truncate text-slate-700 dark:text-slate-300">
                    {isListening
                      ? interimTranscript || 'Escuchando voz o comando (“Nuevo chat”, “Modo oscuro”, “Exportar chat”)…'
                      : voiceBanner}
                  </span>
                </div>
                {isListening && (
                  <button
                    type="button"
                    onClick={toggleVoiceRecognition}
                    className="min-h-[32px] px-2 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 shrink-0 cursor-pointer"
                  >
                    Detener
                  </button>
                )}
              </div>
            )}

            <div className="rounded-2xl sm:rounded-3xl border border-slate-200/95 dark:border-white/[0.1] bg-white/92 dark:bg-[#070A10]/88 backdrop-blur-xl shadow-[0_12px_40px_rgba(15,23,42,0.08)] dark:shadow-[0_16px_48px_rgba(0,0,0,0.65)] focus-within:border-[var(--accent)]/50 transition-all">
              {attachments.length > 0 && (
                <div className="px-3.5 sm:px-5 pt-3 flex flex-wrap gap-1.5">
                  {attachments.map((att) => (
                    <span
                      key={att.id}
                      className="inline-flex items-center gap-1.5 pl-2.5 pr-1.5 py-1 rounded-lg border border-slate-200 dark:border-white/10 bg-slate-100/80 dark:bg-white/[0.06] text-xs text-slate-700 dark:text-slate-200 max-w-[200px]"
                    >
                      <FileText className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent)' }} />
                      <span className="truncate font-mono text-[11px]">{att.name}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setAttachments((prev) => prev.filter((item) => item.id !== att.id))
                        }
                        className="p-0.5 rounded hover:bg-slate-200 dark:hover:bg-white/10 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                        aria-label={`Quitar ${att.name}`}
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}

              <textarea
                ref={textareaRef}
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    sendPrompt(input);
                  }
                }}
                placeholder={`Escribe un mensaje para ${settings.assistantName} o usa el micrófono…`}
                aria-label="Mensaje para el asistente"
                className="w-full px-4 sm:px-5 pt-3.5 sm:pt-4 pb-1.5 sm:pb-2 bg-transparent text-base sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500 resize-none focus:outline-none max-h-[180px]"
              />

              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".txt,.md,.json,.csv,.ts,.tsx,.js,.jsx,.py,.html,.css,.sql,.yaml,.yml,.xml,.log"
                onChange={handleAttachFiles}
                className="hidden"
              />

              <div className="px-3 sm:px-4 pb-2.5 sm:pb-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 sm:gap-2 text-[11px] text-slate-400 dark:text-slate-500">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06] transition-colors cursor-pointer"
                    title="Adjuntar archivo de texto o código (.txt, .md, .json, .ts, .py, .csv…)"
                    aria-label="Adjuntar archivo"
                  >
                    <Paperclip className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Adjuntar</span>
                  </button>

                  <button
                    type="button"
                    onClick={toggleVoiceRecognition}
                    className={`min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                      isListening
                        ? 'bg-red-50 dark:bg-red-950/50 text-red-600 dark:text-red-400 border border-red-200 dark:border-red-900'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/[0.06]'
                    }`}
                    title={isListening ? 'Detener micrófono' : 'Dictar por voz o comando'}
                  >
                    {isListening ? (
                      <MicOff className="w-3.5 h-3.5" />
                    ) : (
                      <Mic className="w-3.5 h-3.5" />
                    )}
                    <span>{isListening ? 'Escuchando' : 'Voz'}</span>
                  </button>
                  <span className="hidden md:inline">
                    Enter para enviar · Ctrl+K nuevo chat
                  </span>
                </div>

                {isStreaming ? (
                  <button
                    type="button"
                    onClick={handleStopStreaming}
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-4 py-1.5 rounded-2xl text-xs font-medium bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 transition-opacity cursor-pointer"
                  >
                    <Square className="w-3 h-3 fill-current" />
                    <span>Detener</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!input.trim() && attachments.length === 0}
                    onClick={() => sendPrompt(input)}
                    className="inline-flex items-center justify-center w-10 h-10 sm:w-9 sm:h-9 rounded-2xl shadow-sm transition-all cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed hover:scale-[1.04] active:scale-[0.97]"
                    style={{
                      backgroundColor: 'var(--accent)',
                      color: 'var(--accent-fg)',
                    }}
                    aria-label="Enviar mensaje"
                  >
                    <ArrowUp className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </footer>
      </div>

      <SettingsDrawer
        isOpen={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        settings={settings}
        onUpdateSettings={setSettings}
        onResetDefaults={() => setSettings(DEFAULT_SETTINGS)}
      />

      <ExportModal
        isOpen={exportOpen}
        onClose={() => setExportOpen(false)}
        conversation={activeConversation}
        allConversations={conversations}
        assistantName={settings.assistantName}
        onImportConversations={handleImportConversations}
        onClearAllHistory={() => {
          setConversations([]);
          setActiveId(null);
        }}
      />
    </div>
  );
}
