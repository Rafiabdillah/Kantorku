import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CHARACTERS } from '../src/data/characters';
import { CASE_FILES } from '../src/content/caseFiles';
import { ALL_LESSONS } from '../src/content/lessons';
import { LEVELS } from '../src/content/levels';
import { D10_LEVELS } from '../src/content/skills/d10-sdm/levels';
import { D11_LEVELS } from '../src/content/skills/d11-manajemen-proyek/levels';
import { D12_LEVELS } from '../src/content/skills/d12-komunikasi/levels';
import { D14_LEVELS } from '../src/content/skills/d14-literasi-digital/levels';
import { D15_LEVELS } from '../src/content/skills/d15-karier-akademik/levels';
import { D3_LEVELS } from '../src/content/skills/d3-presentasi/levels';
import { D6_LEVELS } from '../src/content/skills/d6-akuntansi/levels';
import { D7_LEVELS } from '../src/content/skills/d7-keuangan-pribadi/levels';
import { D8_LEVELS } from '../src/content/skills/d8-operasional/levels';
import { D9_LEVELS } from '../src/content/skills/d9-pemasaran/levels';
import type { CharacterId } from '../src/types';
import { normalizeCharacterSpeechText } from '../src/services/characterSpeech';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const audioDirectory = resolve(root, 'public/audio/characters');
const manifestPath = resolve(audioDirectory, 'manifest.json');
const generatedPath = resolve(root, 'src/data/characterSpeechClips.generated.ts');

export const CHARACTER_SPEECH_PROVIDER = 'Microsoft Edge Read Aloud — Indonesian Neural';
export const CHARACTER_SPEECH_VOICES: Record<CharacterId, { voice: string; rate: string; pitch: string }> = {
  sari: { voice: 'id-ID-GadisNeural', rate: '-3%', pitch: '-4Hz' },
  dimas: { voice: 'id-ID-ArdiNeural', rate: '+0%', pitch: '-2Hz' },
  maya: { voice: 'id-ID-GadisNeural', rate: '+0%', pitch: '+4Hz' },
  intan: { voice: 'id-ID-GadisNeural', rate: '-2%', pitch: '+2Hz' },
  reza: { voice: 'id-ID-ArdiNeural', rate: '-6%', pitch: '-12Hz' },
  hendra: { voice: 'id-ID-ArdiNeural', rate: '-8%', pitch: '-16Hz' },
  nadia: { voice: 'id-ID-GadisNeural', rate: '+3%', pitch: '+8Hz' },
  klien: { voice: 'id-ID-GadisNeural', rate: '-4%', pitch: '-2Hz' },
};

interface SpeechEntry {
  characterId: CharacterId;
  text: string;
  source: string;
}

export function collectCharacterSpeechEntries(): SpeechEntry[] {
  const entries: SpeechEntry[] = [];
  const add = (characterId: CharacterId, text: string, source: string) => {
    if (normalizeCharacterSpeechText(text)) entries.push({ characterId, text, source });
  };

  for (const level of LEVELS) {
    add(level.character, level.story, `level:${level.id}:story`);
    for (const node of level.dialogue) {
      if (node.speaker !== 'player') add(node.speaker, node.text, `level:${level.id}:${node.id ?? 'dialogue'}`);
    }
  }

  for (const lesson of ALL_LESSONS) {
    if (lesson.characterIntro) {
      add(lesson.characterIntro.characterId, lesson.characterIntro.dialogue, `lesson:${lesson.id}:intro`);
    }
  }

  add(
    'sari',
    'Selamat pagi! Saya Bu Sari. Mari kita kerjakan tugas hari ini dengan teliti, jelas, dan tepat waktu.',
    'settings:character-voice-preview'
  );

  add(
    'sari',
    'Halo Budi Pratama, jangan lupa selesaikan rekap inventaris ATK pagi ini ya. Ketelitian adalah kunci di kantor ini!',
    'office:inbox-task-default'
  );

  for (const caseFile of CASE_FILES) {
    add(caseFile.character, caseFile.summary, `case:${caseFile.id}:summary`);
    for (const email of caseFile.emails) add(caseFile.character, email.body, `case:${caseFile.id}:email`);
    for (const note of caseFile.voiceNotes ?? []) add(caseFile.character, note.transcript, `case:${caseFile.id}:voice`);
    if (caseFile.scopeChange) add(caseFile.character, caseFile.scopeChange.message, `case:${caseFile.id}:scope`);
  }

  const domainLevels = [
    ...D3_LEVELS,
    ...D6_LEVELS,
    ...D7_LEVELS,
    ...D8_LEVELS,
    ...D9_LEVELS,
    ...D10_LEVELS,
    ...D11_LEVELS,
    ...D12_LEVELS,
    ...D14_LEVELS,
    ...D15_LEVELS,
  ];
  for (const level of domainLevels) {
    if (level.engine === 'email-editor') add('klien', level.scenarioBrief, `domain:${level.id}:brief`);
    if (level.simulationScenario) {
      for (const node of Object.values(level.simulationScenario.nodes)) {
        if (node.speaker !== 'user') add(node.speaker, node.text, `domain:${level.id}:${node.id ?? 'node'}`);
      }
    }
  }

  return entries;
}

const MPEG1_BITRATES: Record<number, readonly number[]> = {
  1: [0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448],
  2: [0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384],
  3: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],
};

const MPEG2_BITRATES: Record<number, readonly number[]> = {
  1: [0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448],
  2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
  3: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],
};

function readMpegFrame(bytes: Uint8Array, offset: number): { length: number; duration: number } {
  if (offset + 4 > bytes.length || bytes[offset] !== 0xff || (bytes[offset + 1] & 0xe0) !== 0xe0) {
    throw new Error(`Invalid MPEG frame header at byte ${offset}.`);
  }
  const versionBits = (bytes[offset + 1] >> 3) & 0x3;
  const layerBits = (bytes[offset + 1] >> 1) & 0x3;
  if (versionBits === 1 || layerBits === 0) throw new Error(`Unsupported MPEG frame at byte ${offset}.`);
  const version = versionBits === 3 ? 1 : versionBits === 2 ? 2 : 2.5;
  const layer = 4 - layerBits;
  const bitrateIndex = (bytes[offset + 2] >> 4) & 0xf;
  const sampleRateIndex = (bytes[offset + 2] >> 2) & 0x3;
  if (bitrateIndex === 0 || bitrateIndex === 15 || sampleRateIndex === 3) {
    throw new Error(`Invalid MPEG bitrate or sample rate at byte ${offset}.`);
  }
  const bitrate = (version === 1 ? MPEG1_BITRATES : MPEG2_BITRATES)[layer][bitrateIndex];
  const sampleRate = [44100, 48000, 32000][sampleRateIndex] / (version === 1 ? 1 : version === 2 ? 2 : 4);
  const padding = (bytes[offset + 2] >> 1) & 1;
  const coefficient = layer === 3 && version !== 1 ? 72 : 144;
  const length = layer === 1
    ? (Math.floor(12 * bitrate * 1000 / sampleRate) + padding) * 4
    : Math.floor(coefficient * bitrate * 1000 / sampleRate) + padding;
  const samples = layer === 1 ? 384 : layer === 2 || version === 1 ? 1152 : 576;
  if (offset + length > bytes.length) throw new Error(`Truncated MPEG frame at byte ${offset}.`);
  return { length, duration: samples / sampleRate };
}

export function validateCharacterSpeechAudio(bytes: Uint8Array, text: string): number {
  if (bytes.length <= 1024) throw new Error('Audio response was empty.');
  let offset = 0;
  if (bytes.length >= 10 && bytes[0] === 0x49 && bytes[1] === 0x44 && bytes[2] === 0x33) {
    const id3Size = ((bytes[6] & 0x7f) << 21)
      | ((bytes[7] & 0x7f) << 14)
      | ((bytes[8] & 0x7f) << 7)
      | (bytes[9] & 0x7f);
    offset = 10 + id3Size + ((bytes[5] & 0x10) ? 10 : 0);
  }
  let end = bytes.length;
  if (end - offset >= 128 && bytes[end - 128] === 0x54 && bytes[end - 127] === 0x41 && bytes[end - 126] === 0x47) {
    end -= 128;
  }
  let duration = 0;
  let frames = 0;
  while (offset < end) {
    const frame = readMpegFrame(bytes, offset);
    duration += frame.duration;
    frames += 1;
    offset += frame.length;
  }
  if (frames === 0) throw new Error('Audio contains no MPEG frames.');
  const requiredDuration = Math.max(0.65, text.trim().length / 20);
  if (duration + 0.1 < requiredDuration) {
    throw new Error(`Audio duration ${duration.toFixed(2)}s is below ${requiredDuration.toFixed(2)}s.`);
  }
  return duration;
}

function buildManifest() {
  const unique = new Map<string, SpeechEntry & { normalizedText: string }>();
  for (const entry of collectCharacterSpeechEntries()) {
    const normalizedText = normalizeCharacterSpeechText(entry.text);
    const key = `${entry.characterId}\u0000${normalizedText}`;
    if (!unique.has(key)) unique.set(key, { ...entry, normalizedText });
  }

  const clips = [...unique.values()]
    .sort((a, b) => a.characterId.localeCompare(b.characterId) || a.normalizedText.localeCompare(b.normalizedText))
    .map((entry) => {
      const voice = CHARACTER_SPEECH_VOICES[entry.characterId];
      const digest = createHash('sha256')
        .update([entry.characterId, entry.normalizedText, voice.voice, voice.rate, voice.pitch].join('\u0000'), 'utf8')
        .digest('hex')
        .slice(0, 16);
      return {
        key: `${entry.characterId}\u0000${entry.normalizedText}`,
        characterId: entry.characterId,
        characterName: CHARACTERS[entry.characterId].name,
        text: entry.normalizedText,
        sources: collectCharacterSpeechEntries()
          .filter((candidate) => candidate.characterId === entry.characterId && normalizeCharacterSpeechText(candidate.text) === entry.normalizedText)
          .map((candidate) => candidate.source),
        file: `audio/characters/${entry.characterId}-${digest}.mp3`,
        ...voice,
      };
    });

  return {
    version: 2,
    provider: CHARACTER_SPEECH_PROVIDER,
    generatedAt: 'deterministic-content-manifest',
    clips,
  };
}

function main() {
  const check = process.argv.includes('--check');
  const manifest = buildManifest();
  mkdirSync(audioDirectory, { recursive: true });

  if (check) {
    const current = JSON.parse(readFileSync(manifestPath, 'utf8'));
    if (JSON.stringify(current) !== JSON.stringify(manifest)) {
      throw new Error('Character speech manifest is stale. Run npm run speech:manifest.');
    }
    for (const clip of manifest.clips) {
      const audio = readFileSync(resolve(root, 'public', clip.file));
      validateCharacterSpeechAudio(audio, clip.text);
    }
    console.log(`Verified ${manifest.clips.length} complete neural narration clips.`);
    return;
  }

  writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`);
  const clipMap = Object.fromEntries(manifest.clips.map((clip) => [clip.key, clip.file]));
  writeFileSync(
    generatedPath,
    `// Generated by scripts/generateCharacterSpeechManifest.ts. Do not edit.\nexport const CHARACTER_SPEECH_CLIPS: Readonly<Record<string, string>> = ${JSON.stringify(clipMap, null, 2)};\n`
  );
  console.log(`Generated ${manifest.clips.length} neural narration clips.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) main();
