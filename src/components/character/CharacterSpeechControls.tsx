import React, { useCallback, useEffect, useId, useSyncExternalStore } from 'react';
import type { Character } from '../../types';
import {
  characterSpeech,
  type CharacterSpeechSnapshot,
  type CharacterVoicePreset,
} from '../../services/characterSpeech';
import { useSettings } from '../../features/settings/useSettings';
import { CharacterAvatar } from './CharacterAvatar';

export const CHARACTER_SPEECH_ENABLED_KEY = 'audio_character_speech_enabled';
export const CHARACTER_SPEECH_VOICE_URI_KEY = 'audio_character_voice_uri';
export const CHARACTER_SPEECH_MASTER_VOLUME_KEY = 'audio_master_volume';

const MUTED_SPEECH_OWNERS = new Set<string>();

export interface UseCharacterSpeechOptions {
  enabled?: boolean;
  preferredVoiceUri?: string;
  muted?: boolean;
  onPreferredVoiceUriChange?: (voiceUri: string) => void;
}

export interface UseCharacterSpeechResult {
  ownerId: string;
  isSpeaking: boolean;
  snapshot: CharacterSpeechSnapshot;
  enabled: boolean;
  preferredVoiceUri: string;
  masterVolume: number;
  play: (text: string, preset?: CharacterVoicePreset, characterId?: string | null) => ReturnType<typeof characterSpeech.play>;
  replay: () => ReturnType<typeof characterSpeech.replay>;
  stop: () => void;
  setPreferredVoiceUri: (voiceUri: string) => void;
}

/** Subscribes to speech state and synchronizes device-scoped settings without autoplay. */
export function useCharacterSpeech(options: UseCharacterSpeechOptions = {}): UseCharacterSpeechResult {
  const { settings, set } = useSettings();
  const ownerId = useId();
  const snapshot = useSyncExternalStore(
    characterSpeech.subscribe,
    characterSpeech.getSnapshot,
    characterSpeech.getSnapshot
  );

  const settingEnabled = settings[CHARACTER_SPEECH_ENABLED_KEY] !== false;
  const settingVoiceUri = typeof settings[CHARACTER_SPEECH_VOICE_URI_KEY] === 'string'
    ? settings[CHARACTER_SPEECH_VOICE_URI_KEY] as string
    : '';
  const configuredMasterVolume = settings[CHARACTER_SPEECH_MASTER_VOLUME_KEY];
  const masterVolume = typeof configuredMasterVolume === 'number' && Number.isFinite(configuredMasterVolume)
    ? Math.min(1, Math.max(0, configuredMasterVolume / 100))
    : 0.8;
  const enabled = options.enabled ?? settingEnabled;
  const preferredVoiceUri = options.preferredVoiceUri ?? settingVoiceUri;

  useEffect(() => {
    characterSpeech.setEnabled(enabled);
    characterSpeech.setPreferredVoiceUri(preferredVoiceUri);
    characterSpeech.setMasterVolume(masterVolume);
  }, [enabled, preferredVoiceUri, masterVolume]);

  useEffect(() => {
    if (options.muted) MUTED_SPEECH_OWNERS.add(ownerId);
    else MUTED_SPEECH_OWNERS.delete(ownerId);
    characterSpeech.setMuted(MUTED_SPEECH_OWNERS.size > 0 || masterVolume === 0);
    return () => {
      MUTED_SPEECH_OWNERS.delete(ownerId);
      characterSpeech.setMuted(MUTED_SPEECH_OWNERS.size > 0 || masterVolume === 0);
    };
  }, [options.muted, ownerId, masterVolume]);

  useEffect(() => {
    characterSpeech.refreshVoices();
    return () => characterSpeech.stop(ownerId);
  }, [ownerId]);

  const setPreferredVoiceUri = useCallback((voiceUri: string) => {
    characterSpeech.setPreferredVoiceUri(voiceUri);
    if (options.onPreferredVoiceUriChange) {
      options.onPreferredVoiceUriChange(voiceUri);
    } else {
      set(CHARACTER_SPEECH_VOICE_URI_KEY, voiceUri);
    }
  }, [options.onPreferredVoiceUriChange, set]);

  const play = useCallback((text: string, preset?: CharacterVoicePreset, characterId?: string | null) => (
    characterSpeech.play(text, preset, characterId, ownerId)
  ), [ownerId]);
  const replay = useCallback(() => characterSpeech.replay(ownerId), [ownerId]);
  const stop = useCallback(() => characterSpeech.stop(ownerId), [ownerId]);

  return {
    ownerId,
    isSpeaking: snapshot.speaking && snapshot.ownerId === ownerId,
    snapshot,
    enabled,
    preferredVoiceUri,
    masterVolume,
    play,
    replay,
    stop,
    setPreferredVoiceUri,
  };
}

export interface CharacterSpeechControlsProps {
  character: Pick<Character, 'id' | 'name' | 'voicePreset'>;
  /** Narration remains visible in the DOM even when speech is unavailable or disabled. */
  text: string;
  enabled?: boolean;
  preferredVoiceUri?: string;
  muted?: boolean;
  className?: string;
}

/** Accessible, explicit-play controls for one visible piece of character narration. */
export const CharacterSpeechControls: React.FC<CharacterSpeechControlsProps> = ({
  character,
  text,
  enabled: enabledOverride,
  preferredVoiceUri: preferredVoiceOverride,
  muted,
  className = '',
}) => {
  const { ownerId, snapshot, enabled, isSpeaking, play, replay, stop } = useCharacterSpeech({
    enabled: enabledOverride,
    preferredVoiceUri: preferredVoiceOverride,
    muted,
  });

  useEffect(() => {
    stop();
  }, [text, character.id, stop]);

  const id = useId();
  const groupId = `${id}-group`;
  const textId = `${id}-text`;
  const statusId = `${id}-status`;
  const explanationId = `${id}-explanation`;
  const hasText = Boolean(text.trim());
  const canPlay = snapshot.supported && enabled && !snapshot.muted && hasText;
  const canReplay = canPlay && snapshot.ownerId === ownerId && snapshot.text === text.trim() && snapshot.characterId === character.id;

  let statusText: string;
  if (!snapshot.supported) {
    statusText = snapshot.explanation ?? 'Narasi suara tidak didukung peramban ini.';
  } else if (!enabled) {
    statusText = 'Narasi suara karakter dinonaktifkan di pengaturan.';
  } else if (snapshot.muted) {
    statusText = 'Narasi suara karakter sedang dibisukan.';
  } else if (isSpeaking) {
    statusText = `${character.name} sedang berbicara.`;
  } else if (snapshot.speaking) {
    statusText = 'Narasi karakter lain sedang diputar.';
  } else if (snapshot.error) {
    statusText = 'Narasi gagal diputar. Silakan coba lagi.';
  } else if (!hasText) {
    statusText = 'Belum ada teks narasi untuk diputar.';
  } else {
    statusText = 'Narasi siap diputar.';
  }

  const describedBy = `${textId} ${statusId}${snapshot.explanation && snapshot.supported ? ` ${explanationId}` : ''}`;

  return (
    <section
      className={`rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900 ${className}`}
      aria-labelledby={groupId}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <CharacterAvatar id={character.id} size="sm" speaking={isSpeaking} />
          <h3 id={groupId} className="text-sm font-bold text-slate-900 dark:text-white">
            Narasi {character.name}
          </h3>
        </div>
        <div role="group" aria-label={`Kontrol suara ${character.name}`} className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => play(text, character.voicePreset, character.id)}
            disabled={!canPlay || isSpeaking}
            aria-label={`Putar narasi ${character.name}`}
            aria-describedby={describedBy}
            className="min-h-11 rounded-xl bg-emerald-700 px-3 py-2 text-xs font-bold text-white transition hover:bg-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Putar
          </button>
          <button
            type="button"
            onClick={replay}
            disabled={!canReplay}
            aria-label={`Ulangi narasi ${character.name}`}
            aria-describedby={describedBy}
            className="min-h-11 rounded-xl bg-slate-100 px-3 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-slate-800 dark:text-slate-200 dark:hover:bg-slate-700"
          >
            Ulangi
          </button>
          <button
            type="button"
            onClick={stop}
            disabled={!isSpeaking}
            aria-label={`Hentikan narasi ${character.name}`}
            aria-describedby={describedBy}
            className="min-h-11 rounded-xl bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700 transition hover:bg-rose-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-rose-950/40 dark:text-rose-200 dark:hover:bg-rose-950/60"
          >
            Stop
          </button>
        </div>
      </div>

      <p id={statusId} role="status" aria-live="polite" className="mt-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
        {statusText}
      </p>
      {snapshot.explanation && snapshot.supported && (
        <p id={explanationId} role="status" aria-live="polite" className="mt-1 text-xs text-amber-700 dark:text-amber-300">
          {snapshot.explanation}
        </p>
      )}
      <p id={textId} className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-800 dark:text-slate-100">
        {text}
      </p>
    </section>
  );
};
