import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { CHARACTERS } from '../data/characters';
import {
  CharacterSpeechService,
  clampCharacterVoicePreset,
  getCharacterSpeechClipPath,
  getCharacterSpeechVoiceQuality,
  normalizeCharacterSpeechText,
  selectPreferredVoice,
  splitCharacterSpeechText,
  type CharacterSpeechAudioElement,
  type CharacterSpeechOptions,
  type CharacterSpeechSynthesis,
  type CharacterSpeechUtterance,
  type CharacterSpeechVoice,
} from '../services/characterSpeech';
import { SETTINGS_REGISTRY } from '../features/settings/registry';
import { collectCharacterSpeechEntries, validateCharacterSpeechAudio } from '../../scripts/generateCharacterSpeechManifest';
import {
  SettingsRepository,
  SettingsExportSchema,
} from '../features/settings/settingsRepository';

class MockAudio implements CharacterSpeechAudioElement {
  src = '';
  volume = 1;
  onended: (() => void) | null = null;
  onerror: (() => void) | null = null;
  playCalls = 0;
  pauseCalls = 0;
  rejectPlay = false;
  throwPlay = false;

  play(): Promise<void> {
    this.playCalls += 1;
    if (this.throwPlay) throw new Error('audio blocked synchronously');
    return this.rejectPlay ? Promise.reject(new Error('audio blocked')) : Promise.resolve();
  }

  pause(): void {
    this.pauseCalls += 1;
  }
}

class MockUtterance implements CharacterSpeechUtterance {
  text: string;
  lang = '';
  voice: CharacterSpeechVoice | null = null;
  rate = 1;
  pitch = 1;
  volume = 1;
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onerror: ((event: { error?: string }) => void) | null = null;

  constructor(text: string) {
    this.text = text;
  }
}

class MockSynthesis extends EventTarget implements CharacterSpeechSynthesis {
  voices: CharacterSpeechVoice[];
  utterances: MockUtterance[] = [];
  cancelCalls = 0;
  failSpeak = false;

  constructor(voices: CharacterSpeechVoice[] = []) {
    super();
    this.voices = voices;
  }

  getVoices(): readonly CharacterSpeechVoice[] {
    return this.voices;
  }

  speak(utterance: CharacterSpeechUtterance): void {
    if (this.failSpeak) throw new Error('speech blocked');
    this.utterances.push(utterance as MockUtterance);
  }

  cancel(): void {
    this.cancelCalls += 1;
  }

  publishVoices(voices: CharacterSpeechVoice[]): void {
    this.voices = voices;
    this.dispatchEvent(new Event('voiceschanged'));
  }
}

function voice(voiceURI: string, name: string, lang: string, isDefault = false): CharacterSpeechVoice {
  return { voiceURI, name, lang, default: isDefault, localService: true };
}

function createService(
  synthesis: CharacterSpeechSynthesis | null,
  voices: CharacterSpeechVoice[] = [],
  options: Partial<CharacterSpeechOptions> = {}
) {
  const mock = synthesis instanceof MockSynthesis ? synthesis : null;
  const service = new CharacterSpeechService({
    synthesis,
    createUtterance: (text) => new MockUtterance(text),
    ...options,
  });
  return { service, mock };
}

const INDONESIAN = voice('id-local', 'Bahasa Indonesia', 'id-ID');
const ENGLISH_DEFAULT = voice('en-default', 'English Default', 'en-US', true);
const NEURAL_PREVIEW = 'Selamat pagi! Saya Bu Sari. Mari kita kerjakan tugas hari ini dengan teliti, jelas, dan tepat waktu.';

test('CharacterSpeech: construction and voice refresh never autoplay', () => {
  const synthesis = new MockSynthesis([INDONESIAN]);
  const { service } = createService(synthesis);
  assert.equal(synthesis.utterances.length, 0);
  assert.equal(service.getSnapshot().supported, true);
  assert.equal(service.getSnapshot().speaking, false);
  synthesis.publishVoices([INDONESIAN, ENGLISH_DEFAULT]);
  service.refreshVoices();
  assert.equal(synthesis.utterances.length, 0);
});

test('CharacterSpeech: bundled neural clips play before device speech and respect ownership', () => {
  const synthesis = new MockSynthesis([INDONESIAN]);
  const audio = new MockAudio();
  const { service } = createService(synthesis, synthesis.voices, {
    createAudio: () => audio,
    resolveClipUrl: (path) => `https://audio.test/${path}`,
  });
  const clipPath = getCharacterSpeechClipPath('sari', NEURAL_PREVIEW);
  assert.ok(clipPath);

  assert.equal(service.play(NEURAL_PREVIEW, { volume: 0.6 }, 'sari', 'owner-a'), 'playing');
  assert.equal(audio.playCalls, 1);
  assert.equal(audio.src, `https://audio.test/${clipPath}`);
  assert.equal(audio.volume, 0.6);
  assert.equal(synthesis.utterances.length, 0);
  assert.equal(service.getSnapshot().provider, 'neural-clip');
  assert.equal(service.getSnapshot().speaking, true);

  const staleEnd = audio.onended;
  service.stop('owner-b');
  assert.equal(audio.pauseCalls, 0);
  service.stop('owner-a');
  assert.equal(audio.pauseCalls, 1);
  assert.equal(audio.onended, null);
  staleEnd?.();
  assert.equal(service.getSnapshot().speaking, false);
  assert.equal(synthesis.cancelCalls, 0);
});

test('CharacterSpeech: neural clip completion and late callbacks preserve queue state', () => {
  const synthesis = new MockSynthesis([INDONESIAN]);
  const audio = new MockAudio();
  const { service } = createService(synthesis, synthesis.voices, { createAudio: () => audio });

  service.play(NEURAL_PREVIEW, {}, 'sari', 'owner-a');
  const ended = audio.onended;
  ended?.();
  assert.equal(service.getSnapshot().speaking, false);
  assert.equal(audio.onended, null);

  service.replay('owner-a');
  const staleEnd = audio.onended as (() => void) | null;
  service.play(NEURAL_PREVIEW, {}, 'sari', 'owner-a');
  staleEnd?.();
  assert.equal(service.getSnapshot().speaking, true);
  assert.equal(audio.playCalls, 3);
});

test('CharacterSpeech: failed neural playback falls back to the device voice', async () => {
  const synthesis = new MockSynthesis([INDONESIAN]);
  const audio = new MockAudio();
  audio.rejectPlay = true;
  const { service } = createService(synthesis, synthesis.voices, { createAudio: () => audio });

  assert.equal(service.play(NEURAL_PREVIEW, { rate: 0.96 }, 'sari', 'owner-a'), 'playing');
  await Promise.resolve();
  assert.equal(synthesis.utterances.length, 1);
  assert.equal(synthesis.utterances[0].text, splitCharacterSpeechText(NEURAL_PREVIEW)[0]);
  assert.equal(synthesis.utterances[0].rate, 0.96);
  assert.equal(service.getSnapshot().provider, 'web-speech');
  assert.equal(service.getSnapshot().speaking, true);
  assert.equal(service.getSnapshot().error, null);
});

test('CharacterSpeech: text without a bundled clip uses device speech without fetching audio', () => {
  const synthesis = new MockSynthesis([INDONESIAN]);
  let audioFactories = 0;
  const { service } = createService(synthesis, synthesis.voices, {
    createAudio: () => {
      audioFactories += 1;
      return new MockAudio();
    },
  });

  assert.equal(getCharacterSpeechClipPath('sari', 'Narasi dinamis Budi'), null);
  assert.equal(audioFactories, 0);
  assert.equal(service.play('Narasi dinamis Budi', {}, 'sari'), 'playing');
  assert.equal(audioFactories, 0);
  assert.equal(synthesis.utterances.length, 1);
  assert.equal(service.getSnapshot().provider, 'web-speech');
});

test('CharacterSpeech: neural-only browsers are supported and report missing fallback safely', () => {
  const audio = new MockAudio();
  const { service } = createService(null, [], { createAudio: () => audio });
  assert.equal(service.getSnapshot().supported, true);
  assert.equal(service.getSnapshot().neuralAudioAvailable, true);
  assert.equal(service.play(NEURAL_PREVIEW, {}, 'sari'), 'playing');
  audio.onerror?.();
  assert.equal(service.getSnapshot().speaking, false);
  assert.match(service.getSnapshot().error ?? '', /suara cadangan perangkat juga tidak tersedia/);
});

test('CharacterSpeech: synchronous neural failures report the missing fallback result', () => {
  const audio = new MockAudio();
  audio.throwPlay = true;
  const { service } = createService(null, [], { createAudio: () => audio });

  assert.equal(service.play(NEURAL_PREVIEW, {}, 'sari'), 'error');
  assert.equal(service.getSnapshot().speaking, false);
  assert.equal(service.getSnapshot().provider, null);
  assert.match(service.getSnapshot().error ?? '', /suara cadangan perangkat juga tidak tersedia/);
});

test('CharacterSpeech: master volume scales neural and device playback', () => {
  const synthesis = new MockSynthesis([INDONESIAN]);
  const audio = new MockAudio();
  const { service } = createService(synthesis, synthesis.voices, {
    createAudio: () => audio,
    masterVolume: 0.5,
  });

  service.play(NEURAL_PREVIEW, { volume: 0.8 }, 'sari');
  assert.equal(audio.volume, 0.4);
  service.setMasterVolume(0.25);
  assert.equal(audio.volume, 0.2);
  audio.onended?.();

  service.play('Narasi perangkat', { volume: 0.8 }, 'sari');
  assert.equal(synthesis.utterances.at(-1)?.volume, 0.2);
  service.setMasterVolume(0.5);
  assert.equal(synthesis.utterances.at(-1)?.volume, 0.4);
});

test('CharacterSpeech: zero master volume stops playback and never auto-resumes', () => {
  const synthesis = new MockSynthesis([INDONESIAN]);
  const { service } = createService(synthesis, synthesis.voices);
  service.play('Narasi awal');
  const cancelsBeforeMute = synthesis.cancelCalls;

  service.setMasterVolume(0);
  assert.equal(synthesis.cancelCalls, cancelsBeforeMute + 1);
  assert.equal(service.getSnapshot().speaking, false);
  assert.equal(service.play('Tidak boleh berbunyi'), 'muted');
  assert.equal(synthesis.utterances.length, 1);

  service.setMasterVolume(0.8);
  assert.equal(synthesis.utterances.length, 1);
  assert.equal(service.replay(), 'playing');
  assert.equal(synthesis.utterances.length, 2);
  assert.equal(synthesis.utterances.at(-1)?.volume, 0.8);
});

test('CharacterSpeech: bundled neural manifest is complete and every clip has valid MPEG frames', () => {
  const manifest = JSON.parse(readFileSync(new URL('../../public/audio/characters/manifest.json', import.meta.url), 'utf8'));
  const expectedKeys = new Set(collectCharacterSpeechEntries().map((entry) => (
    `${entry.characterId}\u0000${normalizeCharacterSpeechText(entry.text)}`
  )));
  assert.equal(manifest.version, 2);
  assert.equal(manifest.clips.length, expectedKeys.size);
  assert.deepEqual(
    new Set(manifest.clips.map((clip: { key: string }) => clip.key)),
    expectedKeys
  );
  assert.equal(new Set(manifest.clips.map((clip: { file: string }) => clip.file)).size, manifest.clips.length);
  for (const clip of manifest.clips) {
    assert.ok(getCharacterSpeechClipPath(clip.characterId, clip.text), clip.key);
    const audio = readFileSync(new URL(`../../public/${clip.file}`, import.meta.url));
    assert.ok(validateCharacterSpeechAudio(audio, clip.text) > 0, clip.file);
  }
});

test('CharacterSpeech: MPEG validation rejects truncated audio despite a valid file header', () => {
  const clipPath = getCharacterSpeechClipPath('sari', NEURAL_PREVIEW)!;
  const audio = readFileSync(new URL(`../../public/${clipPath}`, import.meta.url));
  assert.ok(validateCharacterSpeechAudio(audio, NEURAL_PREVIEW) > 0);
  assert.throws(() => validateCharacterSpeechAudio(audio.subarray(0, audio.length - 200), NEURAL_PREVIEW), /Truncated MPEG frame|Audio duration/);
});

test('CharacterSpeech: unsupported browsers expose an explanation and reject play', () => {
  const { service } = createService(null);
  const snapshot = service.getSnapshot();
  assert.equal(snapshot.supported, false);
  assert.match(snapshot.explanation ?? '', /tidak mendukung pemutaran audio maupun Web Speech API/i);
  assert.match(snapshot.explanation ?? '', /Teks tugas tetap/);
  assert.equal(service.play('Tugas tetap terlihat'), 'unsupported');
  assert.equal(service.getSnapshot().speaking, false);
});

test('CharacterSpeech: voice priority is saved URI, id-ID/id, Indonesian name, then default', () => {
  const saved = voice('saved', 'Saved Voice', 'en-GB');
  const genericIndonesian = voice('id-generic', 'Indonesian Generic', 'id');
  const namedOnly = voice('named', 'Microsoft Bahasa Indonesia', 'en-US');
  const fallback = voice('fallback', 'Fallback', 'fr-FR');
  const voices = [ENGLISH_DEFAULT, namedOnly, genericIndonesian, INDONESIAN, saved];

  assert.equal(selectPreferredVoice(voices, 'saved'), saved);
  assert.equal(selectPreferredVoice(voices, 'missing'), INDONESIAN);
  assert.equal(selectPreferredVoice([genericIndonesian, INDONESIAN]), INDONESIAN);
  assert.equal(selectPreferredVoice([genericIndonesian, ENGLISH_DEFAULT]), genericIndonesian);
  assert.equal(selectPreferredVoice([namedOnly, ENGLISH_DEFAULT]), namedOnly);
  assert.equal(selectPreferredVoice([fallback, ENGLISH_DEFAULT]), ENGLISH_DEFAULT);
  assert.equal(selectPreferredVoice([fallback, saved]), fallback);
  assert.equal(selectPreferredVoice([]), null);

  const synthesis = new MockSynthesis(voices);
  const { service } = createService(synthesis, voices, { preferredVoiceUri: 'saved' });
  assert.equal(service.play('Prioritas suara'), 'playing');
  assert.equal(synthesis.utterances[0].voice, saved);
});

test('CharacterSpeech: natural and online Indonesian voices outrank synthetic local voices', () => {
  const neural = { ...voice('id-neural', 'Google Bahasa Indonesia Neural', 'id'), localService: false };
  const online = { ...voice('id-online', 'Bahasa Indonesia Online', 'id-ID'), localService: false };
  const local = voice('id-local', 'Microsoft Andika Indonesian', 'id-ID');

  assert.equal(selectPreferredVoice([local, online, neural]), neural);
  assert.equal(selectPreferredVoice([local, online]), online);
  assert.equal(getCharacterSpeechVoiceQuality(neural).quality, 'neural');
  assert.equal(getCharacterSpeechVoiceQuality(online).quality, 'online');
  assert.equal(getCharacterSpeechVoiceQuality(local).quality, 'local');
  assert.match(getCharacterSpeechVoiceQuality(local).label, /Lokal perangkat/);
});

test('CharacterSpeech: speech normalization improves shorthand without changing visible source text', () => {
  assert.equal(
    normalizeCharacterSpeechText('  Halo & <b>tim</b> — selesaikan 25% Rp1.500 dgn. rapi.  '),
    'Halo dan tim — selesaikan 25 persen rupiah 1.500 dengan rapi.'
  );

  const synthesis = new MockSynthesis([INDONESIAN]);
  const { service } = createService(synthesis, synthesis.voices);
  const source = 'Halo & tim, selesaikan 25% Rp1.500 dgn. rapi.';
  assert.equal(service.play(source, {}, 'sari'), 'playing');
  assert.equal(synthesis.utterances[0].text, 'Halo dan tim, selesaikan 25 persen rupiah 1.500 dengan rapi.');
  assert.equal(service.getSnapshot().text, source);
});

test('CharacterSpeech: long narration is split into bounded speech chunks', () => {
  const source = `${'Instruksi pertama '.repeat(12)}. ${'Instruksi kedua '.repeat(12)}.`;
  const chunks = splitCharacterSpeechText(source, 80);
  assert.ok(chunks.length > 2);
  assert.ok(chunks.every((chunk) => chunk.length <= 80));
  assert.equal(chunks.join(' '), normalizeCharacterSpeechText(source));
  assert.deepEqual(splitCharacterSpeechText('   '), []);
});

test('CharacterSpeech: chunk queue advances sequentially and preserves one speaking state', () => {
  const synthesis = new MockSynthesis([INDONESIAN]);
  const { service } = createService(synthesis, synthesis.voices);
  const source = `${'A'.repeat(100)}. ${'B'.repeat(100)}. ${'C'.repeat(100)}.`;

  assert.equal(service.play(source, { rate: 0.96 }, 'sari', 'owner-a'), 'playing');
  assert.equal(synthesis.utterances.length, 1);
  assert.equal(service.getSnapshot().text, source);
  assert.equal(service.getSnapshot().speaking, true);

  synthesis.utterances[0].onend?.();
  assert.equal(synthesis.utterances.length, 2);
  assert.equal(synthesis.utterances[0].onend, null);
  assert.equal(synthesis.utterances[1].rate, 0.96);
  assert.equal(service.getSnapshot().speaking, true);

  synthesis.utterances[1].onend?.();
  assert.equal(synthesis.utterances.length, 3);
  assert.equal(service.getSnapshot().speaking, true);

  synthesis.utterances[2].onend?.();
  assert.equal(synthesis.utterances.length, 3);
  assert.equal(service.getSnapshot().speaking, false);
});

test('CharacterSpeech: stopping invalidates queued chunks and their late callbacks', () => {
  const synthesis = new MockSynthesis([INDONESIAN]);
  const { service } = createService(synthesis, synthesis.voices);
  const source = `${'A'.repeat(100)}. ${'B'.repeat(100)}. ${'C'.repeat(100)}.`;

  service.play(source, {}, 'sari', 'owner-a');
  synthesis.utterances[0].onend?.();
  const second = synthesis.utterances[1];
  const staleEnd = second.onend;
  service.stop('owner-a');
  staleEnd?.();
  assert.equal(synthesis.utterances.length, 2);
  assert.equal(service.getSnapshot().speaking, false);
});

test('CharacterSpeech: current errors stop the remaining chunk queue', () => {
  const synthesis = new MockSynthesis([INDONESIAN]);
  const { service } = createService(synthesis, synthesis.voices);
  const source = `${'A'.repeat(100)}. ${'B'.repeat(100)}. ${'C'.repeat(100)}.`;

  service.play(source);
  synthesis.utterances[0].onerror?.({ error: 'synthesis-failed' });
  assert.equal(synthesis.utterances.length, 1);
  assert.equal(service.getSnapshot().speaking, false);
  assert.match(service.getSnapshot().error ?? '', /Gagal memutar/);
});

test('CharacterSpeech: empty voice lists still use the browser default engine and update on voiceschanged', () => {
  const synthesis = new MockSynthesis([]);
  const { service } = createService(synthesis);
  const updates: string[][] = [];
  const unsubscribe = service.subscribe((snapshot) => updates.push(snapshot.voices.map((item) => item.voiceURI)));

  assert.equal(service.getSnapshot().selectedVoice, null);
  assert.match(service.getSnapshot().explanation ?? '', /Daftar suara perangkat belum tersedia/);
  assert.equal(service.play('Narasi tanpa daftar suara'), 'playing');
  const utterance = synthesis.utterances[0];
  assert.equal(utterance.voice, null);
  assert.equal(utterance.lang, 'id-ID');

  synthesis.publishVoices([ENGLISH_DEFAULT, INDONESIAN]);
  assert.equal(service.getSnapshot().selectedVoice, INDONESIAN);
  assert.equal(service.getSnapshot().hasIndonesianVoice, true);
  assert.equal(service.getSnapshot().explanation, null);
  assert.ok(updates.some((uris) => uris.includes('id-local')));

  unsubscribe();
  const updateCount = updates.length;
  synthesis.publishVoices([ENGLISH_DEFAULT]);
  assert.equal(updates.length, updateCount);
});

test('CharacterSpeech: voiceschanged property fallback preserves the previous handler', () => {
  let previousCalls = 0;
  const synthesis: CharacterSpeechSynthesis & { voices: CharacterSpeechVoice[] } = {
    voices: [],
    getVoices() { return this.voices; },
    speak() {},
    cancel() {},
    onvoiceschanged: () => { previousCalls += 1; },
  };
  const { service } = createService(synthesis);
  synthesis.voices = [INDONESIAN];
  synthesis.onvoiceschanged?.(new Event('voiceschanged'));
  assert.equal(previousCalls, 1);
  assert.equal(service.getSnapshot().selectedVoice, INDONESIAN);
  service.destroy();
  assert.equal(typeof synthesis.onvoiceschanged, 'function');
  synthesis.onvoiceschanged?.(new Event('voiceschanged'));
  assert.equal(previousCalls, 2);
});

test('CharacterSpeech: a missing saved URI falls back and is reported', () => {
  const synthesis = new MockSynthesis([ENGLISH_DEFAULT, INDONESIAN]);
  const { service } = createService(synthesis, synthesis.voices, { preferredVoiceUri: 'removed-voice' });

  assert.equal(service.getSnapshot().preferredVoiceMissing, true);
  assert.equal(service.getSnapshot().selectedVoice, INDONESIAN);
  assert.match(service.getSnapshot().explanation ?? '', /Suara pilihan yang tersimpan tidak tersedia/);
  assert.equal(service.play('Lanjutkan narasi'), 'playing');
  assert.equal(synthesis.utterances[0].voice, INDONESIAN);

  service.setPreferredVoiceUri('id-local');
  assert.equal(service.getSnapshot().preferredVoiceMissing, false);
  assert.equal(service.getSnapshot().explanation, null);
});

test('CharacterSpeech: non-Indonesian voice lists explain the fallback', () => {
  const synthesis = new MockSynthesis([ENGLISH_DEFAULT]);
  const { service } = createService(synthesis, synthesis.voices);
  assert.equal(service.getSnapshot().hasIndonesianVoice, false);
  assert.match(service.getSnapshot().explanation ?? '', /Suara Bahasa Indonesia tidak ditemukan/);
  assert.equal(service.play('Teks Indonesia'), 'playing');
  assert.equal(synthesis.utterances[0].voice, ENGLISH_DEFAULT);
});

test('CharacterSpeech: replay repeats the last request and cancels active playback first', () => {
  const synthesis = new MockSynthesis([INDONESIAN]);
  const { service } = createService(synthesis, synthesis.voices);
  const preset = { rate: 1.2, pitch: 0.8, volume: 0.7 };

  assert.equal(service.replay(), 'empty-text');
  assert.equal(service.play('Ulangi instruksi', preset, 'sari'), 'playing');
  const first = synthesis.utterances[0];
  first.onend?.();
  assert.equal(service.getSnapshot().speaking, false);

  assert.equal(service.replay(), 'playing');
  assert.equal(synthesis.utterances.length, 2);
  assert.equal(synthesis.utterances[1].text, 'Ulangi instruksi');
  assert.equal(synthesis.utterances[1].rate, 1.2);
  assert.equal(service.getSnapshot().characterId, 'sari');

  const cancelsBeforeReplay = synthesis.cancelCalls;
  assert.equal(service.replay(), 'playing');
  assert.equal(synthesis.cancelCalls, cancelsBeforeReplay + 1);
  assert.equal(synthesis.utterances.length, 3);
});

test('CharacterSpeech: stop and cancel invalidate callbacks and clear speaking state', () => {
  const synthesis = new MockSynthesis([INDONESIAN]);
  const { service } = createService(synthesis, synthesis.voices);
  service.play('Hentikan saya');
  const utterance = synthesis.utterances[0];
  const staleEnd = utterance.onend;
  const staleError = utterance.onerror;
  const cancelsBeforeStop = synthesis.cancelCalls;

  service.stop();
  assert.equal(synthesis.cancelCalls, cancelsBeforeStop + 1);
  assert.equal(service.getSnapshot().speaking, false);
  staleEnd?.();
  staleError?.({ error: 'synthesis-failed' });
  assert.equal(service.getSnapshot().speaking, false);
  assert.equal(service.getSnapshot().error, null);

  const cancelsBeforeCancel = synthesis.cancelCalls;
  service.cancel();
  assert.equal(synthesis.cancelCalls, cancelsBeforeCancel);
});

test('CharacterSpeech: mute cancels current speech, blocks play, and never auto-resumes', () => {
  const synthesis = new MockSynthesis([INDONESIAN]);
  const { service } = createService(synthesis, synthesis.voices);
  service.play('Narasi awal');
  const cancelsBeforeMute = synthesis.cancelCalls;

  service.setMuted(true);
  assert.equal(synthesis.cancelCalls, cancelsBeforeMute + 1);
  assert.equal(service.getSnapshot().muted, true);
  assert.equal(service.getSnapshot().speaking, false);
  assert.equal(service.play('Tidak boleh berbunyi'), 'muted');
  assert.equal(synthesis.utterances.length, 1);

  service.setMuted(false);
  assert.equal(synthesis.utterances.length, 1);
  assert.equal(service.replay(), 'playing');
  assert.equal(synthesis.utterances.length, 2);
});

test('CharacterSpeech: disabled narration blocks playback and re-enabling does not autoplay', () => {
  const synthesis = new MockSynthesis([INDONESIAN]);
  const { service } = createService(synthesis, synthesis.voices, { enabled: false });
  assert.equal(service.play('Nonaktif'), 'disabled');
  assert.equal(synthesis.utterances.length, 0);
  service.setEnabled(true);
  assert.equal(synthesis.utterances.length, 0);
  assert.equal(service.replay(), 'playing');
});

test('CharacterSpeech: every character uses its own clamped rate, pitch, and volume', () => {
  const synthesis = new MockSynthesis([INDONESIAN]);
  const { service } = createService(synthesis, synthesis.voices);

  for (const character of Object.values(CHARACTERS)) {
    assert.ok(character.voicePreset, `${character.id} must define a voice preset`);
    assert.equal(service.play(character.greeting, character.voicePreset, character.id), 'playing');
    const utterance = synthesis.utterances.at(-1)!;
    assert.equal(utterance.rate, character.voicePreset.rate);
    assert.equal(utterance.pitch, character.voicePreset.pitch);
    assert.equal(utterance.volume, character.voicePreset.volume);
    assert.equal(utterance.voice, INDONESIAN);
    assert.equal(service.getSnapshot().characterId, character.id);
    assert.ok(character.voicePreset.rate >= 0.92 && character.voicePreset.rate <= 1.02);
    assert.ok(character.voicePreset.pitch >= 0.92 && character.voicePreset.pitch <= 1.06);
    assert.ok(character.voicePreset.volume >= 0.94 && character.voicePreset.volume <= 0.96);
  }

  assert.deepEqual(clampCharacterVoicePreset({ rate: 99, pitch: -4, volume: 8 }), {
    rate: 10,
    pitch: 0,
    volume: 1,
  });
  assert.deepEqual(clampCharacterVoicePreset({ rate: Number.NaN, pitch: Number.POSITIVE_INFINITY }), {
    rate: 1,
    pitch: 1,
    volume: 1,
  });
  assert.deepEqual(clampCharacterVoicePreset({ volume: 0 }), { rate: 1, pitch: 1, volume: 0 });
});

test('CharacterSpeech: stale start/end/error callbacks cannot overwrite newer playback', () => {
  const synthesis = new MockSynthesis([INDONESIAN]);
  const { service } = createService(synthesis, synthesis.voices);
  service.play('Narasi pertama');
  const first = synthesis.utterances[0];
  const firstStart = first.onstart;
  const firstEnd = first.onend;
  const firstError = first.onerror;

  service.play('Narasi kedua');
  const second = synthesis.utterances[1];
  firstStart?.();
  firstEnd?.();
  firstError?.({ error: 'old-failure' });
  assert.equal(service.getSnapshot().speaking, true);
  assert.equal(service.getSnapshot().text, 'Narasi kedua');
  assert.equal(service.getSnapshot().error, null);

  service.stop();
  second.onend?.();
  second.onerror?.({ error: 'late-failure' });
  assert.equal(service.getSnapshot().speaking, false);
  assert.equal(service.getSnapshot().error, null);
});

test('CharacterSpeech: current errors stop speaking while interrupted/canceled errors stay quiet', () => {
  const synthesis = new MockSynthesis([INDONESIAN]);
  const { service } = createService(synthesis, synthesis.voices);
  service.play('Narasi gagal');
  synthesis.utterances[0].onerror?.({ error: 'synthesis-failed' });
  assert.equal(service.getSnapshot().speaking, false);
  assert.match(service.getSnapshot().error ?? '', /Gagal memutar/);

  service.play('Narasi dibatalkan');
  synthesis.utterances[1].onerror?.({ error: 'interrupted' });
  assert.equal(service.getSnapshot().speaking, false);
  assert.equal(service.getSnapshot().error, null);
});

test('CharacterSpeech: speak exceptions and empty text fail safely', () => {
  const synthesis = new MockSynthesis([INDONESIAN]);
  synthesis.failSpeak = true;
  const { service } = createService(synthesis, synthesis.voices);
  assert.equal(service.play('Gagal di perangkat'), 'error');
  assert.equal(service.getSnapshot().speaking, false);
  assert.match(service.getSnapshot().error ?? '', /Gagal memutar/);

  synthesis.failSpeak = false;
  assert.equal(service.replay(), 'playing');
  const count = synthesis.utterances.length;
  assert.equal(service.play('   '), 'empty-text');
  assert.equal(synthesis.utterances.length, count);
  assert.equal(service.getSnapshot().text, 'Gagal di perangkat');
});

test('CharacterSpeech: cleanup and replay are scoped to the consumer that started playback', () => {
  const synthesis = new MockSynthesis([INDONESIAN]);
  const { service } = createService(synthesis, synthesis.voices);

  service.play('Narasi pemilik pertama', {}, 'sari', 'owner-a');
  service.play('Narasi pemilik kedua', {}, 'rez', 'owner-b');
  const cancelsBeforeCleanup = synthesis.cancelCalls;

  service.stop('owner-a');
  assert.equal(synthesis.cancelCalls, cancelsBeforeCleanup);
  assert.equal(service.getSnapshot().speaking, true);
  assert.equal(service.getSnapshot().ownerId, 'owner-b');
  assert.equal(service.replay('owner-a'), 'empty-text');
  assert.equal(synthesis.utterances.length, 2);

  assert.equal(service.replay('owner-b'), 'playing');
  assert.equal(synthesis.utterances.length, 3);
  assert.equal(synthesis.utterances[2].text, 'Narasi pemilik kedua');
  service.stop('owner-b');
  assert.equal(service.getSnapshot().speaking, false);
});

test('CharacterSpeech: settings keys are device-scoped, validated, exported, and reset', async (t) => {
  const enabledDef = SETTINGS_REGISTRY.find((def) => def.key === 'audio_character_speech_enabled');
  const voiceDef = SETTINGS_REGISTRY.find((def) => def.key === 'audio_character_voice_uri');
  assert.ok(enabledDef);
  assert.ok(voiceDef);
  assert.equal(enabledDef.type, 'boolean');
  assert.equal(enabledDef.default, true);
  assert.equal(enabledDef.scope, 'device');
  assert.equal(voiceDef.type, 'text');
  assert.equal(voiceDef.default, '');
  assert.equal(voiceDef.scope, 'device');

  installSettingsBrowser(t);
  const repo = new SettingsRepository();
  repo.set('audio_character_speech_enabled', false);
  repo.set('audio_character_voice_uri', 'id-local');
  repo.set('audio_character_speech_enabled', 'false');
  repo.set('audio_character_voice_uri', 42);
  assert.equal(repo.get('audio_character_speech_enabled'), false);
  assert.equal(repo.get('audio_character_voice_uri'), 'id-local');

  const exported = JSON.parse(repo.exportSettingsJson());
  assert.equal(exported.deviceSettings.audio_character_speech_enabled, false);
  assert.equal(exported.deviceSettings.audio_character_voice_uri, 'id-local');
  assert.equal(SettingsExportSchema.safeParse(exported).success, true);

  const restored = new SettingsRepository();
  assert.equal(restored.importSettingsJson(JSON.stringify(exported)).success, true);
  assert.equal(restored.get('audio_character_speech_enabled'), false);
  assert.equal(restored.get('audio_character_voice_uri'), 'id-local');

  const created = await repo.createProfile('Profil Kedua', 'magang_karir', 'player');
  assert.equal(created.success, true);
  assert.equal(repo.get('audio_character_speech_enabled'), false);
  assert.equal(repo.get('audio_character_voice_uri'), 'id-local');

  repo.resetSection('audio');
  assert.equal(repo.get('audio_character_speech_enabled'), true);
  assert.equal(repo.get('audio_character_voice_uri'), '');
  repo.set('audio_character_speech_enabled', false);
  repo.set('audio_character_voice_uri', 'id-lama');
  repo.resetSettingsOnly();
  assert.equal(repo.get('audio_character_speech_enabled'), true);
  assert.equal(repo.get('audio_character_voice_uri'), '');
});

function installSettingsBrowser(t: TestContext): void {
  const values = new Map<string, string>();
  const storage: Storage = {
    get length() { return values.size; },
    clear: () => values.clear(),
    key: (index) => [...values.keys()][index] ?? null,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: (key) => values.delete(key),
  };
  const browser = new EventTarget();
  const previousWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  const previousStorage = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  Object.defineProperty(globalThis, 'window', { configurable: true, writable: true, value: browser });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: storage });
  t.after(() => {
    if (previousWindow) Object.defineProperty(globalThis, 'window', previousWindow);
    else Reflect.deleteProperty(globalThis, 'window');
    if (previousStorage) Object.defineProperty(globalThis, 'localStorage', previousStorage);
    else Reflect.deleteProperty(globalThis, 'localStorage');
  });
}
