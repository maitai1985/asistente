import { VoiceSettings } from '../types/chat';

export type TTSPlaybackState = 'idle' | 'speaking' | 'paused';

export type VoiceCommandAction =
  | 'new_chat'
  | 'clear_chat'
  | 'theme_dark'
  | 'theme_light'
  | 'theme_auto'
  | 'open_export'
  | 'open_settings'
  | 'stop_tts'
  | 'read_last'
  | 'toggle_auto_tts';

export interface VoiceCommandMatch {
  action: VoiceCommandAction;
  label: string;
}

function cleanTextForSpeech(raw: string): string {
  return raw
    .replace(/```[\s\S]*?```/g, ' bloque de código omitido. ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/!\[.*?\]\(.*?\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_~>]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export class RealtimeTTS {
  private buffer = '';
  private queue: string[] = [];
  private speakingCurrent = false;
  private state: TTSPlaybackState = 'idle';
  private activeMessageId: string | null = null;
  private settings: VoiceSettings;
  private onStateChange?: (state: TTSPlaybackState, messageId: string | null) => void;

  constructor(
    settings: VoiceSettings,
    onStateChange?: (state: TTSPlaybackState, messageId: string | null) => void
  ) {
    this.settings = settings;
    this.onStateChange = onStateChange;
  }

  public updateSettings(settings: VoiceSettings): void {
    this.settings = settings;
  }

  public getState(): { state: TTSPlaybackState; messageId: string | null } {
    return { state: this.state, messageId: this.activeMessageId };
  }

  private setState(state: TTSPlaybackState): void {
    this.state = state;
    if (state === 'idle') {
      this.activeMessageId = null;
    }
    this.onStateChange?.(state, this.activeMessageId);
  }

  public isSupported(): boolean {
    return typeof window !== 'undefined' && 'speechSynthesis' in window;
  }

  public startStream(messageId: string): void {
    this.stop();
    this.activeMessageId = messageId;
    this.buffer = '';
  }

  public enqueueDelta(delta: string, messageId: string): void {
    if (!this.isSupported()) return;
    if (this.activeMessageId !== messageId) {
      this.startStream(messageId);
    }
    this.buffer += delta;

    // Extract complete sentences/clauses while streaming
    const boundaryRegex = /^([\s\S]*?[.!?\n]+)(?:\s+|$)/;
    let match = boundaryRegex.exec(this.buffer);
    while (match) {
      const sentence = cleanTextForSpeech(match[1]);
      this.buffer = this.buffer.slice(match[0].length);
      if (sentence.length >= 2) {
        this.queue.push(sentence);
      }
      match = boundaryRegex.exec(this.buffer);
    }

    this.pumpQueue();
  }

  public flushStream(): void {
    if (!this.isSupported()) return;
    const remaining = cleanTextForSpeech(this.buffer);
    this.buffer = '';
    if (remaining.length > 0) {
      this.queue.push(remaining);
    }
    this.pumpQueue();
  }

  public speakText(text: string, messageId: string): void {
    if (!this.isSupported()) return;
    this.stop();
    this.activeMessageId = messageId;
    const cleaned = cleanTextForSpeech(text);
    if (!cleaned) return;

    // Split long texts into manageable sentences so SpeechSynthesis never stalls
    const chunks = cleaned.match(/[^.!?]+[.!?]*/g) || [cleaned];
    for (const chunk of chunks) {
      const trimmed = chunk.trim();
      if (trimmed) this.queue.push(trimmed);
    }
    this.pumpQueue();
  }

  private pumpQueue(): void {
    if (!this.isSupported()) return;
    if (this.speakingCurrent || this.queue.length === 0) {
      if (!this.speakingCurrent && this.queue.length === 0 && this.state !== 'idle') {
        this.setState('idle');
      }
      return;
    }

    const nextText = this.queue.shift();
    if (!nextText) return;

    const utterance = new SpeechSynthesisUtterance(nextText);
    utterance.rate = this.settings.speechRate;
    utterance.pitch = this.settings.speechPitch;
    utterance.lang = this.settings.recognitionLang || 'es-ES';

    const voices = window.speechSynthesis.getVoices();
    if (this.settings.voiceURI) {
      const found = voices.find((v) => v.voiceURI === this.settings.voiceURI);
      if (found) utterance.voice = found;
    } else {
      const langPrefix = (this.settings.recognitionLang || 'es').slice(0, 2).toLowerCase();
      const preferred = voices.find((v) => v.lang.toLowerCase().startsWith(langPrefix));
      if (preferred) utterance.voice = preferred;
    }

    this.speakingCurrent = true;
    this.setState('speaking');

    utterance.onend = () => {
      this.speakingCurrent = false;
      if (this.queue.length > 0) {
        this.pumpQueue();
      } else {
        this.setState('idle');
      }
    };

    utterance.onerror = () => {
      this.speakingCurrent = false;
      if (this.queue.length > 0) {
        this.pumpQueue();
      } else {
        this.setState('idle');
      }
    };

    window.speechSynthesis.speak(utterance);
  }

  public pause(): void {
    if (!this.isSupported()) return;
    window.speechSynthesis.pause();
    this.setState('paused');
  }

  public resume(): void {
    if (!this.isSupported()) return;
    window.speechSynthesis.resume();
    this.setState('speaking');
  }

  public stop(): void {
    this.buffer = '';
    this.queue = [];
    this.speakingCurrent = false;
    if (this.isSupported()) {
      window.speechSynthesis.cancel();
    }
    this.setState('idle');
  }
}

export function matchVoiceCommand(transcript: string): VoiceCommandMatch | null {
  const normalized = transcript
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[.,!?]/g, '')
    .trim();

  if (!normalized) return null;

  if (
    normalized === 'nuevo chat' ||
    normalized === 'nueva conversacion' ||
    normalized === 'crear nuevo chat' ||
    normalized === 'new chat'
  ) {
    return { action: 'new_chat', label: 'Nuevo chat creado' };
  }
  if (
    normalized === 'limpiar chat' ||
    normalized === 'vaciar chat' ||
    normalized === 'borrar mensajes' ||
    normalized === 'clear chat'
  ) {
    return { action: 'clear_chat', label: 'Conversación vaciada' };
  }
  if (normalized === 'modo oscuro' || normalized === 'activar modo oscuro' || normalized === 'dark mode') {
    return { action: 'theme_dark', label: 'Modo oscuro activado' };
  }
  if (normalized === 'modo claro' || normalized === 'activar modo claro' || normalized === 'light mode') {
    return { action: 'theme_light', label: 'Modo claro activado' };
  }
  if (normalized === 'modo automatico' || normalized === 'tema automatico' || normalized === 'auto mode') {
    return { action: 'theme_auto', label: 'Modo oscuro automático activado' };
  }
  if (normalized === 'exportar chat' || normalized === 'descargar chat' || normalized === 'export chat') {
    return { action: 'open_export', label: 'Panel de exportación abierto' };
  }
  if (
    normalized === 'abrir configuracion' ||
    normalized === 'abrir ajustes' ||
    normalized === 'configuracion' ||
    normalized === 'open settings'
  ) {
    return { action: 'open_settings', label: 'Ajustes abiertos' };
  }
  if (
    normalized === 'detener lectura' ||
    normalized === 'parar lectura' ||
    normalized === 'silencio' ||
    normalized === 'stop reading'
  ) {
    return { action: 'stop_tts', label: 'Lectura en voz alta detenida' };
  }
  if (
    normalized === 'leer ultimo mensaje' ||
    normalized === 'leer respuesta' ||
    normalized === 'repetir respuesta' ||
    normalized === 'read last message'
  ) {
    return { action: 'read_last', label: 'Leyendo última respuesta' };
  }
  if (
    normalized === 'activar lectura automatica' ||
    normalized === 'lectura en tiempo real' ||
    normalized === 'alternar lectura'
  ) {
    return { action: 'toggle_auto_tts', label: 'Lectura automática alternada' };
  }

  return null;
}
