import { CHARACTER_SPEECH_CLIPS } from '../data/characterSpeechClips.generated';

export interface CharacterVoicePreset {
  rate?: number;
  pitch?: number;
  volume?: number;
}

export type CharacterSpeechVoiceQuality = 'neural' | 'online' | 'local' | 'unknown';

export interface CharacterSpeechVoice {
  voiceURI: string;
  name: string;
  lang: string;
  default?: boolean;
  localService?: boolean;
}

export interface CharacterSpeechVoiceQualityInfo {
  quality: CharacterSpeechVoiceQuality;
  label: string;
  rank: number;
}

export interface CharacterSpeechUtterance {
  text: string;
  lang: string;
  voice: CharacterSpeechVoice | null;
  rate: number;
  pitch: number;
  volume: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
}

export interface CharacterSpeechSynthesis {
  getVoices(): readonly CharacterSpeechVoice[];
  speak(utterance: CharacterSpeechUtterance): void;
  cancel(): void;
  addEventListener?(type: 'voiceschanged', listener: EventListener): void;
  removeEventListener?(type: 'voiceschanged', listener: EventListener): void;
  onvoiceschanged?: ((event: Event) => void) | null;
}

export interface CharacterSpeechAudioElement {
  src: string;
  volume: number;
  onended: (() => void) | null;
  onerror: (() => void) | null;
  play(): Promise<void>;
  pause(): void;
}

export interface CharacterSpeechSnapshot {
  supported: boolean;
  speaking: boolean;
  provider: 'neural-clip' | 'web-speech' | null;
  neuralAudioAvailable: boolean;
  enabled: boolean;
  muted: boolean;
  voices: readonly CharacterSpeechVoice[];
  selectedVoice: CharacterSpeechVoice | null;
  hasIndonesianVoice: boolean;
  preferredVoiceUri: string;
  preferredVoiceMissing: boolean;
  text: string;
  characterId: string | null;
  ownerId: string | null;
  error: string | null;
  explanation: string | null;
}

export type CharacterSpeechPlayResult =
  | 'playing'
  | 'unsupported'
  | 'disabled'
  | 'muted'
  | 'empty-text'
  | 'error';

export interface CharacterSpeechOptions {
  /** Pass null to explicitly model a browser without SpeechSynthesis. */
  synthesis?: CharacterSpeechSynthesis | null;
  createUtterance?: (text: string) => CharacterSpeechUtterance;
  createAudio?: () => CharacterSpeechAudioElement | null;
  resolveClipUrl?: (path: string) => string;
  enabled?: boolean;
  muted?: boolean;
  masterVolume?: number;
  preferredVoiceUri?: string;
}

export const VOICE_PRESET_LIMITS = Object.freeze({
  rate: { min: 0.1, max: 10 },
  pitch: { min: 0, max: 2 },
  volume: { min: 0, max: 1 },
});

export const DEFAULT_CHARACTER_VOICE_PRESET: Readonly<Required<CharacterVoicePreset>> = Object.freeze({
  rate: 1,
  pitch: 1,
  volume: 1,
});

export const DEFAULT_CHARACTER_SPEECH_CHUNK_LENGTH = 180;

function finiteClamp(value: number | undefined, fallback: number, min: number, max: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;
}

/** Clamp and sanitize a preset before assigning it to a browser utterance. */
export function clampCharacterVoicePreset(
  preset: CharacterVoicePreset = {}
): Required<CharacterVoicePreset> {
  return {
    rate: finiteClamp(preset.rate, DEFAULT_CHARACTER_VOICE_PRESET.rate, VOICE_PRESET_LIMITS.rate.min, VOICE_PRESET_LIMITS.rate.max),
    pitch: finiteClamp(preset.pitch, DEFAULT_CHARACTER_VOICE_PRESET.pitch, VOICE_PRESET_LIMITS.pitch.min, VOICE_PRESET_LIMITS.pitch.max),
    volume: finiteClamp(preset.volume, DEFAULT_CHARACTER_VOICE_PRESET.volume, VOICE_PRESET_LIMITS.volume.min, VOICE_PRESET_LIMITS.volume.max),
  };
}

export function getCharacterSpeechVoiceQuality(
  voice: CharacterSpeechVoice
): CharacterSpeechVoiceQualityInfo {
  const name = voice.name.toLowerCase();
  if (/\b(neural|natural|wavenet|studio|premium|enhanced|generative)\b/.test(name)) {
    return { quality: 'neural', label: 'Neural / natural', rank: 4 };
  }
  if (/\b(cloud|online)\b/.test(name) || voice.localService === false) {
    return { quality: 'online', label: 'Online / cloud', rank: 3 };
  }
  if (voice.localService === true) {
    return { quality: 'local', label: 'Lokal perangkat', rank: 1 };
  }
  return { quality: 'unknown', label: 'Kualitas belum diketahui', rank: 2 };
}

/** Converts formatting and common shorthand into speech-friendly Indonesian text. */
export function normalizeCharacterSpeechText(text: string): string {
  if (typeof text !== 'string') return '';
  const abbreviations: Record<string, string> = {
    'dgn.': 'dengan',
    'yg.': 'yang',
    'utk.': 'untuk',
    'dr.': 'dari',
    'pd.': 'pada',
    'tdk.': 'tidak',
    'blm.': 'belum',
    'sbg.': 'sebagai',
    'krn.': 'karena',
    'jgn.': 'jangan',
  };

  return text
    .normalize('NFKC')
    .replace(/\r\n?/g, '\n')
    .replace(/<br\s*\/?>/gi, '. ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/(\*\*|__)(.*?)\1/g, '$2')
    .replace(/(^|\n)\s*(?:[-*•]|\d+[.)])\s+/g, '$1')
    .replace(/…/g, '...')
    .replace(/\s*&\s*/g, ' dan ')
    .replace(/%/g, ' persen ')
    .replace(/\bRp\.?\s*(?=\d)/gi, 'rupiah ')
    .replace(/\b(dgn|yg|utk|dr|pd|tdk|blm|sbg|krn|jgn)\./gi, (match) => abbreviations[match.toLowerCase()])
    .replace(/\s+/g, ' ')
    .replace(/\s+([,.!?;:])/g, '$1')
    .replace(/([,.!?;:])(?=[A-Za-zÀ-ÿ])/g, '$1 ')
    .trim();
}

export const CHARACTER_SPEECH_CLIP_PROVIDER = 'Microsoft Edge Read Aloud — Indonesian Neural';

export function getCharacterSpeechClipPath(characterId: string | null, text: string): string | null {
  if (!characterId) return null;
  return CHARACTER_SPEECH_CLIPS[`${characterId}\u0000${normalizeCharacterSpeechText(text)}`] ?? null;
}

function splitLongSpeechSegment(segment: string, maxLength: number): string[] {
  const chunks: string[] = [];
  for (const clause of segment.split(/(?<=[;:,])\s+/)) {
    if (clause.length <= maxLength) {
      chunks.push(clause);
      continue;
    }

    let current = '';
    for (const word of clause.split(/\s+/)) {
      if (word.length > maxLength) {
        if (current) chunks.push(current.trim());
        current = '';
        for (let offset = 0; offset < word.length; offset += maxLength) {
          chunks.push(word.slice(offset, offset + maxLength));
        }
        continue;
      }
      if (!current) current = word;
      else if (`${current} ${word}`.length <= maxLength) current += ` ${word}`;
      else {
        chunks.push(current);
        current = word;
      }
    }
    if (current) chunks.push(current);
  }
  return chunks.filter(Boolean);
}

/** Splits only spoken text; the visible narration snapshot keeps the original wording. */
export function splitCharacterSpeechText(
  text: string,
  maxLength = DEFAULT_CHARACTER_SPEECH_CHUNK_LENGTH
): string[] {
  const normalized = normalizeCharacterSpeechText(text);
  if (!normalized) return [];
  const limit = Number.isFinite(maxLength)
    ? Math.max(40, Math.min(400, Math.floor(maxLength)))
    : DEFAULT_CHARACTER_SPEECH_CHUNK_LENGTH;

  return normalized
    .split(/(?<=[.!?])\s+/)
    .flatMap((sentence) => (
      sentence.length <= limit ? [sentence] : splitLongSpeechSegment(sentence, limit)
    ))
    .filter(Boolean);
}

export function isIndonesianVoice(voice: CharacterSpeechVoice): boolean {
  const lang = voice.lang.toLowerCase().replace(/_/g, '-');
  return lang === 'id' || lang.startsWith('id-') || voice.name.toLowerCase().includes('indonesia');
}

/**
 * Priority: exact saved URI, Indonesian natural/online voice, id-ID/id, then browser default.
 * A stale saved URI deliberately falls through instead of disabling narration.
 */
export function selectPreferredVoice(
  voices: readonly CharacterSpeechVoice[],
  preferredVoiceUri = ''
): CharacterSpeechVoice | null {
  if (voices.length === 0) return null;

  const saved = preferredVoiceUri
    ? voices.find((voice) => voice.voiceURI === preferredVoiceUri)
    : undefined;
  if (saved) return saved;

  const rankedIndonesian = voices
    .filter(isIndonesianVoice)
    .sort((a, b) => {
      const qualityDifference = getCharacterSpeechVoiceQuality(b).rank - getCharacterSpeechVoiceQuality(a).rank;
      if (qualityDifference !== 0) return qualityDifference;
      const aExact = a.lang.toLowerCase().replace(/_/g, '-') === 'id-id';
      const bExact = b.lang.toLowerCase().replace(/_/g, '-') === 'id-id';
      if (aExact !== bExact) return aExact ? -1 : 1;
      if (Boolean(a.default) !== Boolean(b.default)) return a.default ? -1 : 1;
      return 0;
    });
  if (rankedIndonesian[0]) return rankedIndonesian[0];

  return voices.find((voice) => voice.default) ?? voices[0] ?? null;
}

function isUsableSynthesis(value: unknown): value is CharacterSpeechSynthesis {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<CharacterSpeechSynthesis>;
  return typeof candidate.getVoices === 'function'
    && typeof candidate.speak === 'function'
    && typeof candidate.cancel === 'function';
}

/** Local, injectable Web Speech narration service. Construction never starts playback. */
export class CharacterSpeechService {
  private readonly injectedSynthesis: boolean;
  private readonly injectedSynthesisValue: CharacterSpeechSynthesis | null;
  private readonly injectedUtteranceFactory: ((text: string) => CharacterSpeechUtterance) | null;
  private synthesis: CharacterSpeechSynthesis | null = null;
  private createUtterance: ((text: string) => CharacterSpeechUtterance) | null = null;
  private activeUtterance: CharacterSpeechUtterance | null = null;
  private activeAudio: CharacterSpeechAudioElement | null = null;
  private activePreset: Required<CharacterVoicePreset> | null = null;
  private readonly injectedAudioFactory: (() => CharacterSpeechAudioElement | null) | null;
  private readonly resolveClipUrl: (path: string) => string;
  private masterVolume: number;
  private generation = 0;
  private lastRequest: { text: string; preset: CharacterVoicePreset; characterId: string | null; ownerId: string | null } | null = null;
  private readonly listeners = new Set<(snapshot: CharacterSpeechSnapshot) => void>();
  private voicesChangedListener: EventListener | null = null;
  private voicesChangedFallback: ((event: Event) => void) | null = null;
  private previousVoicesChanged: ((event: Event) => void) | null = null;
  private usingVoicesChangedProperty = false;
  private snapshot: CharacterSpeechSnapshot = {
    supported: false,
    speaking: false,
    provider: null,
    neuralAudioAvailable: false,
    enabled: true,
    muted: false,
    voices: [],
    selectedVoice: null,
    hasIndonesianVoice: false,
    preferredVoiceUri: '',
    preferredVoiceMissing: false,
    text: '',
    characterId: null,
    ownerId: null,
    error: null,
    explanation: null,
  };

  constructor(options: CharacterSpeechOptions = {}) {
    this.injectedSynthesis = options.synthesis !== undefined;
    this.injectedSynthesisValue = options.synthesis ?? null;
    this.injectedUtteranceFactory = options.createUtterance ?? null;
    this.injectedAudioFactory = options.createAudio ?? null;
    this.masterVolume = finiteClamp(options.masterVolume, 1, 0, 1);
    this.resolveClipUrl = options.resolveClipUrl ?? ((path) => (
      typeof document === 'undefined' ? path : new URL(path, document.baseURI).href
    ));
    this.snapshot = {
      ...this.snapshot,
      neuralAudioAvailable: this.resolveAudioFactory() !== null,
      enabled: options.enabled !== false,
      muted: options.muted === true,
      preferredVoiceUri: options.preferredVoiceUri ?? '',
    };
    this.refreshVoices();
  }

  private resolveSynthesis(): CharacterSpeechSynthesis | null {
    if (this.injectedSynthesis) {
      return isUsableSynthesis(this.injectedSynthesisValue)
        ? this.injectedSynthesisValue
        : null;
    }
    const globalValue = (globalThis as typeof globalThis & {
      speechSynthesis?: unknown;
    }).speechSynthesis;
    const windowValue = typeof window !== 'undefined' ? window.speechSynthesis : undefined;
    const candidate = globalValue ?? windowValue;
    return isUsableSynthesis(candidate) ? candidate as unknown as CharacterSpeechSynthesis : null;
  }

  private resolveUtteranceFactory(): ((text: string) => CharacterSpeechUtterance) | null {
    if (this.injectedUtteranceFactory) return this.injectedUtteranceFactory;
    const globalCtor = globalThis.SpeechSynthesisUtterance;
    const windowCtor = typeof window !== 'undefined' ? window.SpeechSynthesisUtterance : undefined;
    const UtteranceCtor = globalCtor ?? windowCtor;
    if (typeof UtteranceCtor !== 'function') return null;
    return (text: string) => new UtteranceCtor(text) as unknown as CharacterSpeechUtterance;
  }

  private resolveAudioFactory(): (() => CharacterSpeechAudioElement | null) | null {
    if (this.injectedAudioFactory) return this.injectedAudioFactory;
    if (typeof Audio === 'undefined') return null;
    return () => new Audio() as unknown as CharacterSpeechAudioElement;
  }

  private attachVoicesChanged(): void {
    const synthesis = this.synthesis;
    if (!synthesis) return;
    if (typeof synthesis.addEventListener === 'function') {
      this.voicesChangedListener = () => this.refreshVoices();
      synthesis.addEventListener('voiceschanged', this.voicesChangedListener);
      return;
    }

    this.previousVoicesChanged = synthesis.onvoiceschanged ?? null;
    this.usingVoicesChangedProperty = true;
    this.voicesChangedFallback = (event: Event) => {
      this.previousVoicesChanged?.call(synthesis, event);
      this.refreshVoices();
    };
    synthesis.onvoiceschanged = this.voicesChangedFallback;
  }

  private detachVoicesChanged(): void {
    const synthesis = this.synthesis;
    if (!synthesis) return;
    if (this.voicesChangedListener && typeof synthesis.removeEventListener === 'function') {
      synthesis.removeEventListener('voiceschanged', this.voicesChangedListener);
    } else if (this.usingVoicesChangedProperty && synthesis.onvoiceschanged === this.voicesChangedFallback) {
      synthesis.onvoiceschanged = this.previousVoicesChanged;
    }
    this.voicesChangedListener = null;
    this.voicesChangedFallback = null;
    this.previousVoicesChanged = null;
    this.usingVoicesChangedProperty = false;
  }

  private explanationFor(next: CharacterSpeechSnapshot): string | null {
    if (!next.supported) {
      return 'Peramban ini tidak mendukung pemutaran audio maupun Web Speech API untuk narasi karakter. Teks tugas tetap dapat dibaca di layar.';
    }
    if (next.error) return next.error;

    const notes: string[] = [];
    if (next.voices.length === 0) {
      notes.push(next.neuralAudioAvailable
        ? 'Narasi yang memiliki klip neural dibundel agar tetap natural. Teks lainnya memakai suara bawaan peramban bila tersedia.'
        : 'Daftar suara perangkat belum tersedia, jadi suara Bahasa Indonesia belum dapat dipilih. Narasi akan memakai suara bawaan peramban bila tersedia.');
    } else if (!next.hasIndonesianVoice) {
      notes.push('Suara Bahasa Indonesia tidak ditemukan. Narasi akan memakai suara bawaan perangkat.');
    }
    if (next.preferredVoiceMissing) {
      notes.push('Suara pilihan yang tersimpan tidak tersedia; narasi memakai suara berikutnya sesuai prioritas.');
    }
    return notes.length > 0 ? notes.join(' ') : null;
  }

  private updateSnapshot(patch: Partial<CharacterSpeechSnapshot>): void {
    const next = { ...this.snapshot, ...patch };
    next.explanation = this.explanationFor(next);
    this.snapshot = next;
    for (const listener of this.listeners) {
      try {
        listener(next);
      } catch (error) {
        console.error('Character speech listener failed:', error);
      }
    }
  }

  /** Re-read voices and rebind voiceschanged if the browser API appears later. */
  public refreshVoices(): readonly CharacterSpeechVoice[] {
    const nextSynthesis = this.resolveSynthesis();
    if (nextSynthesis !== this.synthesis) {
      this.detachVoicesChanged();
      this.synthesis = nextSynthesis;
      if (nextSynthesis) this.attachVoicesChanged();
    }
    this.createUtterance = this.resolveUtteranceFactory();

    let voices: CharacterSpeechVoice[] = [];
    if (this.synthesis) {
      try {
        voices = Array.from(this.synthesis.getVoices());
      } catch {
        voices = [];
      }
    }

    const webSpeechAvailable = !!this.synthesis && !!this.createUtterance;
    const neuralAudioAvailable = this.resolveAudioFactory() !== null;
    const supported = webSpeechAvailable || neuralAudioAvailable;
    const selectedVoice = selectPreferredVoice(voices, this.snapshot.preferredVoiceUri);
    const hasIndonesianVoice = voices.some(isIndonesianVoice);
    const preferredVoiceMissing = Boolean(
      this.snapshot.preferredVoiceUri
      && voices.length > 0
      && !voices.some((voice) => voice.voiceURI === this.snapshot.preferredVoiceUri)
    );

    this.updateSnapshot({
      supported,
      neuralAudioAvailable,
      voices,
      selectedVoice,
      hasIndonesianVoice,
      preferredVoiceMissing,
    });
    return voices;
  }

  public setEnabled(enabled: boolean): void {
    const nextEnabled = Boolean(enabled);
    if (!nextEnabled && this.snapshot.enabled) this.stop();
    this.updateSnapshot({ enabled: nextEnabled });
  }

  public setMuted(muted: boolean): void {
    const nextMuted = Boolean(muted);
    if (nextMuted && !this.snapshot.muted) this.stop();
    this.updateSnapshot({ muted: nextMuted });
  }

  public setMasterVolume(volume: number): void {
    this.masterVolume = finiteClamp(volume, 1, 0, 1);
    if (this.masterVolume === 0) {
      this.stop();
      return;
    }
    const scaledVolume = this.activePreset
      ? this.activePreset.volume * this.masterVolume
      : null;
    if (this.activeAudio && scaledVolume !== null) this.activeAudio.volume = scaledVolume;
    if (this.activeUtterance && scaledVolume !== null) this.activeUtterance.volume = scaledVolume;
  }

  public setPreferredVoiceUri(voiceUri: string): void {
    this.updateSnapshot({ preferredVoiceUri: String(voiceUri ?? '') });
    this.refreshVoices();
  }

  private clearUtteranceHandlers(utterance: CharacterSpeechUtterance): void {
    utterance.onstart = null;
    utterance.onend = null;
    utterance.onerror = null;
  }

  private cancelCurrent(): void {
    this.generation += 1;
    if (this.activeUtterance) {
      this.clearUtteranceHandlers(this.activeUtterance);
      try {
        this.synthesis?.cancel();
      } catch {
        // A broken synthesis implementation must not leave the UI stuck speaking.
      }
    }
    if (this.activeAudio) {
      this.activeAudio.onended = null;
      this.activeAudio.onerror = null;
      try {
        this.activeAudio.pause();
      } catch {
        // Audio cleanup is best-effort; generation guards still reject late callbacks.
      }
    }
    this.activeUtterance = null;
    this.activeAudio = null;
    this.activePreset = null;
  }

  private startClipPlayback(
    path: string,
    parameters: Required<CharacterVoicePreset>,
    chunks: readonly string[],
    voice: CharacterSpeechVoice | null,
    generation: number
  ): CharacterSpeechPlayResult | null {
    const createAudio = this.resolveAudioFactory();
    if (!createAudio) return null;

    let audio: CharacterSpeechAudioElement | null;
    try {
      audio = createAudio();
    } catch {
      audio = null;
    }
    if (!audio) return null;

    audio.src = this.resolveClipUrl(path);
    audio.volume = parameters.volume * this.masterVolume;
    this.activeAudio = audio;

    const isCurrent = () => generation === this.generation && this.activeAudio === audio;
    const fallback = (): CharacterSpeechPlayResult => {
      if (!isCurrent()) return 'error';
      audio!.onended = null;
      audio!.onerror = null;
      this.activeAudio = null;
      const result = this.startPlayback(chunks, parameters, voice, generation);
      if (result === 'error' && generation === this.generation) {
        this.activePreset = null;
        this.updateSnapshot({
          speaking: false,
          provider: null,
          error: 'Klip suara neural gagal dimuat dan suara cadangan perangkat juga tidak tersedia.',
        });
      }
      return result;
    };

    audio.onended = () => {
      if (!isCurrent()) return;
      audio!.onended = null;
      audio!.onerror = null;
      this.activeAudio = null;
      this.activePreset = null;
      this.updateSnapshot({ speaking: false, error: null });
    };
    audio.onerror = fallback;
    this.updateSnapshot({ speaking: true, provider: 'neural-clip', error: null });

    try {
      void audio.play().catch(fallback);
    } catch {
      return fallback();
    }
    return 'playing';
  }

  private startPlayback(
    chunks: readonly string[],
    parameters: Required<CharacterVoicePreset>,
    voice: CharacterSpeechVoice | null,
    generation: number
  ): CharacterSpeechPlayResult {
    const synthesis = this.synthesis;
    const createUtterance = this.createUtterance;
    if (!synthesis || !createUtterance || chunks.length === 0) {
      this.updateSnapshot({ speaking: false, provider: null, error: 'Suara cadangan perangkat tidak tersedia.' });
      return 'error';
    }
    this.updateSnapshot({ provider: 'web-speech', error: null });

    const speakAt = (index: number): boolean => {
      if (generation !== this.generation) return false;
      let utterance: CharacterSpeechUtterance;
      try {
        utterance = createUtterance(chunks[index]);
      } catch {
        this.updateSnapshot({
          speaking: false,
          error: 'Gagal menyiapkan suara narasi karakter di perangkat ini.',
        });
        return false;
      }

      utterance.rate = parameters.rate;
      utterance.pitch = parameters.pitch;
      utterance.volume = parameters.volume * this.masterVolume;
      utterance.voice = voice;
      utterance.lang = voice?.lang || 'id-ID';

      const isCurrent = () => this.generation === generation && this.activeUtterance === utterance;
      utterance.onstart = () => {
        if (isCurrent()) this.updateSnapshot({ speaking: true, error: null });
      };
      utterance.onend = () => {
        if (!isCurrent()) return;
        this.activeUtterance = null;
        this.activePreset = null;
        this.clearUtteranceHandlers(utterance);
        if (index + 1 < chunks.length) {
          speakAt(index + 1);
          return;
        }
        this.updateSnapshot({ speaking: false });
      };
      utterance.onerror = (event) => {
        if (!isCurrent()) return;
        this.activeUtterance = null;
        this.activePreset = null;
        this.clearUtteranceHandlers(utterance);
        const code = event?.error;
        this.updateSnapshot({
          speaking: false,
          error: code === 'canceled' || code === 'interrupted'
            ? null
            : `Gagal memutar narasi suara karakter${code ? ` (${code})` : ''}.`,
        });
      };

      this.activeUtterance = utterance;
      this.updateSnapshot({ speaking: true });
      try {
        synthesis.speak(utterance);
      } catch {
        if (!isCurrent()) return false;
        this.activeUtterance = null;
        this.activePreset = null;
        this.clearUtteranceHandlers(utterance);
        this.updateSnapshot({
          speaking: false,
          error: 'Gagal memutar narasi suara karakter di perangkat ini.',
        });
        return false;
      }
      return true;
    };

    return speakAt(0) ? 'playing' : 'error';
  }

  public play(
    text: string,
    preset: CharacterVoicePreset = {},
    characterId: string | null = null,
    ownerId: string | null = null
  ): CharacterSpeechPlayResult {
    const sourceText = typeof text === 'string' ? text.trim() : '';
    if (!sourceText) return 'empty-text';
    const chunks = splitCharacterSpeechText(sourceText);
    if (chunks.length === 0) return 'empty-text';

    this.lastRequest = { text: sourceText, preset: { ...preset }, characterId, ownerId };
    this.cancelCurrent();
    this.updateSnapshot({
      text: sourceText,
      characterId,
      ownerId,
      speaking: false,
      provider: null,
      error: null,
    });

    if (!this.snapshot.supported) return 'unsupported';
    if (!this.snapshot.enabled) return 'disabled';
    if (this.snapshot.muted || this.masterVolume === 0) return 'muted';

    const generation = ++this.generation;
    const parameters = clampCharacterVoicePreset(preset);
    this.activePreset = parameters;
    const clipPath = getCharacterSpeechClipPath(characterId, sourceText);
    if (clipPath && this.snapshot.neuralAudioAvailable) {
      const clipResult = this.startClipPlayback(clipPath, parameters, chunks, this.snapshot.selectedVoice, generation);
      if (clipResult !== null) return clipResult;
    }
    return this.startPlayback(chunks, parameters, this.snapshot.selectedVoice, generation);
  }

  public replay(ownerId?: string): CharacterSpeechPlayResult {
    if (!this.lastRequest) return 'empty-text';
    if (ownerId !== undefined && this.lastRequest.ownerId !== ownerId) return 'empty-text';
    return this.play(this.lastRequest.text, this.lastRequest.preset, this.lastRequest.characterId, this.lastRequest.ownerId);
  }

  public stop(ownerId?: string): void {
    if (ownerId !== undefined && this.snapshot.ownerId !== ownerId) return;
    this.cancelCurrent();
    this.updateSnapshot({ speaking: false, provider: null });
  }

  /** Explicit alias for consumers that use cancellation terminology. */
  public cancel(ownerId?: string): void {
    this.stop(ownerId);
  }

  public readonly subscribe = (listener: (snapshot: CharacterSpeechSnapshot) => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  public readonly getSnapshot = (): CharacterSpeechSnapshot => this.snapshot;

  public destroy(): void {
    this.stop();
    this.detachVoicesChanged();
    this.synthesis = null;
    this.listeners.clear();
  }
}

/** Shared browser singleton; use CharacterSpeechService directly for isolated tests. */
export const characterSpeech = new CharacterSpeechService();
