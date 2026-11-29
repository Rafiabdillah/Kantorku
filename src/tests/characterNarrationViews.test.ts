import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { CharacterId } from '../types';
import { CHARACTERS } from '../data/characters';
import { ALL_LESSONS } from '../content/lessons';
import { EmailEditor } from '../components/engines/EmailEditor';
import {
  SimulationEngine,
  type SimulationScenario,
} from '../components/engines/SimulationEngine';
import { LessonReaderView } from '../features/learning/components/LessonReaderView';
import { CharacterAvatar } from '../components/character/CharacterAvatar';
import { CharacterSpeechControls } from '../components/character/CharacterSpeechControls';

test('CharacterAvatar preserves identities, unique SVG paint IDs, and speaking animation hooks', () => {
  const ids: Array<CharacterId | 'player'> = ['sari', 'dimas', 'maya', 'intan', 'reza', 'hendra', 'nadia', 'klien', 'player'];
  const html = renderToStaticMarkup(React.createElement(
    React.Fragment,
    null,
    ...ids.map((id) => React.createElement(CharacterAvatar, { key: id, id, speaking: id === 'sari' }))
  ));
  const paintIds = [...html.matchAll(/id="(avatar-(?:bg|skin|shirt|hair)-[^"]+)"/g)].map((match) => match[1]);

  assert.equal(new Set(paintIds).size, paintIds.length);
  assert.equal((html.match(/class="character-avatar /g) ?? []).length, ids.length);
  assert.equal((html.match(/data-speaking="true"/g) ?? []).length, 1);
  assert.match(html, /character-avatar-mouth/);
  assert.match(html, /character-avatar-sound-bar/);
  assert.match(html, /aria-hidden="true"/);
});

test('CharacterSpeechControls pairs the narrator avatar with its visible narration', () => {
  const character = CHARACTERS.dimas;
  const html = renderToStaticMarkup(React.createElement(CharacterSpeechControls, {
    character,
    text: 'Instruksi tugas yang tetap terlihat.',
  }));

  assert.match(html, /character-avatar/);
  assert.match(html, /Narasi Dimas/);
  assert.doesNotMatch(html, /data-speaking/);
});

function createScenario(speaker: CharacterId | 'user'): SimulationScenario {
  return {
    id: 'narasi-render-test',
    title: 'Skenario Uji Narasi',
    scenarioContext: 'Konteks tugas untuk pengujian kontrol suara.',
    targetCharacter: { id: 'sari', name: 'Bu Sari', role: 'Direktur Operasional' },
    startNodeId: 'node-start',
    nodes: {
      'node-start': {
        id: 'node-start',
        speaker,
        speakerName: speaker === 'user' ? 'Anda' : 'Narasumber Uji',
        role: speaker === 'user' ? 'Praktisi' : 'Pemberi Tugas',
        text: 'Teks dialog yang harus tetap terlihat.',
        mode: 'choice',
      },
    },
    debrief: {
      keyTakeaway: 'Tetap komunikasikan tindak lanjut.',
      realWorldLesson: 'Gunakan narasi hanya untuk dialog non-pengguna.',
    },
  };
}

test('EmailEditor renders visible scenario narration with Ibu Ratna by default', () => {
  const brief = 'Ibu Ratna meminta konfirmasi ulang jadwal presentasi proyek.';
  const html = renderToStaticMarkup(React.createElement(EmailEditor, {
    scenarioTitle: 'Email Konfirmasi Jadwal',
    scenarioBrief: brief,
  }));

  assert.ok(html.includes(brief));
  assert.match(html, /Putar narasi briefing Ibu Ratna/);
  assert.match(html, /Hentikan narasi briefing Ibu Ratna/);
});

test('EmailEditor uses an explicitly supplied canonical character', () => {
  const html = renderToStaticMarkup(React.createElement(EmailEditor, {
    scenarioBrief: 'Briefing tanpa judul tetap menampilkan kontrol narasi.',
    characterId: 'sari',
  }));

  assert.match(html, /Putar narasi briefing Bu Sari/);
  assert.match(html, /Hentikan narasi briefing Bu Sari/);
  assert.doesNotMatch(html, /Putar narasi briefing Ibu Ratna/);
});

test('SimulationEngine narrates non-user nodes with the canonical speaker identity', () => {
  const html = renderToStaticMarkup(React.createElement(SimulationEngine, {
    scenario: createScenario('sari'),
  }));

  assert.ok(html.includes('Teks dialog yang harus tetap terlihat.'));
  assert.match(html, /Putar narasi dialog Bu Sari/);
  assert.match(html, /Hentikan narasi dialog Bu Sari/);
  assert.doesNotMatch(html, /Putar narasi dialog Narasumber Uji/);
});

test('SimulationEngine never renders narration controls for user nodes', () => {
  const html = renderToStaticMarkup(React.createElement(SimulationEngine, {
    scenario: createScenario('user'),
  }));

  assert.ok(html.includes('Teks dialog yang harus tetap terlihat.'));
  assert.doesNotMatch(html, /Putar narasi dialog/);
  assert.doesNotMatch(html, /Hentikan narasi dialog/);
});

test('LessonReaderView keeps character dialogue visible and retains generic lesson TTS', () => {
  const lesson = ALL_LESSONS.find((item) => item.characterIntro);
  assert.ok(lesson?.characterIntro);
  const intro = lesson.characterIntro;
  const character = CHARACTERS[intro.characterId];
  const html = renderToStaticMarkup(React.createElement(LessonReaderView, {
    lesson,
    onBack: () => undefined,
  }));

  assert.ok(html.includes(intro.dialogue));
  assert.match(html, new RegExp(`Putar narasi catatan pembuka ${character.name}`));
  assert.match(html, new RegExp(`Hentikan narasi catatan pembuka ${character.name}`));
  assert.match(html, /Bacakan pelajaran dengan TTS Indonesia/);
});
