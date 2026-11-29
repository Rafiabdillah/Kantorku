import { test, expect, type Page } from '@playwright/test';
import { CHARACTERS } from '../../src/data/characters';
import { LEVELS } from '../../src/content/levels';
import { CASE_FILES } from '../../src/content/caseFiles';
import { ALL_LESSONS } from '../../src/content/lessons';
import { D12_LEVELS } from '../../src/content/skills/d12-komunikasi/levels';
import { TIERS } from '../../src/types';
import { splitCharacterSpeechText } from '../../src/services/characterSpeech';

interface SpeechEventRecord {
  kind: 'speak' | 'cancel';
  text?: string;
  rate?: number;
  pitch?: number;
  volume?: number;
  voiceURI?: string;
  lang?: string;
}

async function installSpeechMock(page: Page, options: { forceDeviceSpeech?: boolean } = {}): Promise<void> {
  await page.addInitScript((forceDeviceSpeech) => {
    const events: SpeechEventRecord[] = [];
    const mediaAttempts: Array<{ src: string; forced: boolean }> = [];
    const voices = [{
      voiceURI: 'id-id-test',
      name: 'Bahasa Indonesia Uji',
      lang: 'id-ID',
      default: true,
      localService: true,
    }];

    class TestUtterance {
      text: string;
      lang = 'id-ID';
      voice: typeof voices[number] | null = null;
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

    const synthesis = {
      getVoices: () => voices,
      speak: (utterance: TestUtterance) => {
        events.push({
          kind: 'speak',
          text: utterance.text,
          rate: utterance.rate,
          pitch: utterance.pitch,
          volume: utterance.volume,
          voiceURI: utterance.voice?.voiceURI,
          lang: utterance.lang,
        });
        utterance.onstart?.();
      },
      cancel: () => {
        events.push({ kind: 'cancel' });
      },
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    };

    (window as unknown as {
      __speechEvents: SpeechEventRecord[];
      __mediaAttempts: Array<{ src: string; forced: boolean }>;
    }).__speechEvents = events;
    (window as unknown as { __mediaAttempts: Array<{ src: string; forced: boolean }> }).__mediaAttempts = mediaAttempts;
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: synthesis });
    Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: TestUtterance });

    const originalPlay = HTMLMediaElement.prototype.play;
    HTMLMediaElement.prototype.play = function () {
      mediaAttempts.push({ src: this.currentSrc || this.src, forced: forceDeviceSpeech });
      if (forceDeviceSpeech) {
        return Promise.reject(new DOMException('Device speech forced by test', 'NotAllowedError'));
      }
      return originalPlay.call(this);
    };
  }, options.forceDeviceSpeech !== false);
}

async function openView(page: Page, view: string): Promise<void> {
  await page.goto(view.startsWith('case=') ? `/?autostart=1&${view}` : `/?autostart=1&view=${view}`);
  await page.waitForLoadState('domcontentloaded');
}

async function speechEvents(page: Page): Promise<SpeechEventRecord[]> {
  return page.evaluate(() => (
    (window as unknown as { __speechEvents: SpeechEventRecord[] }).__speechEvents
  ));
}

async function spokenEvents(page: Page): Promise<SpeechEventRecord[]> {
  return (await speechEvents(page)).filter((event) => event.kind === 'speak');
}

function expectCharacterSpeech(event: SpeechEventRecord | undefined, characterId: keyof typeof CHARACTERS, text: string): void {
  const preset = CHARACTERS[characterId].voicePreset!;
  expect(event).toMatchObject({
    kind: 'speak',
    text: splitCharacterSpeechText(text)[0],
    rate: preset.rate,
    pitch: preset.pitch,
    volume: preset.volume * 0.8,
    voiceURI: 'id-id-test',
    lang: 'id-ID',
  });
}

async function seedSimulationReadiness(page: Page): Promise<void> {
  await openView(page, 'skills-map');
  await expect(page.getByRole('heading', { name: 'Peta Keterampilan Profesional' })).toBeVisible();
  await page.evaluate((tierTwoXp) => {
    const envelope = JSON.parse(localStorage.getItem('kantorku_game_storage_v1') || '{}');
    const profileId = envelope.state.activeProfileId;
    const profile = {
      ...envelope.state.profile,
      hasCompletedOnboarding: true,
      currentTier: 2,
      xp: tierTwoXp,
      skillMastery: { ...(envelope.state.profile.skillMastery ?? {}), 'D12-SKILL-01': 100 },
      reviewBySkillId: {
        ...(envelope.state.profile.reviewBySkillId ?? {}),
        'D12-SKILL-01': {
          skillId: 'D12-SKILL-01',
          sourceId: 'D12-LEVEL-01',
          score: 100,
          readiness: 100,
          attempts: 1,
          lapses: 0,
          intervalDays: 1,
          lastAttemptAt: '2026-11-01T08:00:00.000Z',
          dueAt: '2099-01-01T00:00:00.000Z',
          variantIndex: 1,
        },
      },
    };
    envelope.state.profile = profile;
    envelope.state.progressByProfileId[profileId] = {
      ...envelope.state.progressByProfileId[profileId],
      profile,
    };
    localStorage.setItem('kantorku_game_storage_v1', JSON.stringify(envelope));
  }, TIERS[2].minXp);
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Peta Keterampilan Profesional' })).toBeVisible();
}

test.describe('KantorKu character narration in Chromium', () => {
  test('office task uses Bu Sari text and preset without autoplay, then stops when the inbox closes', async ({ page }) => {
    await installSpeechMock(page);
    await openView(page, 'office');

    await page.getByRole('button', { name: 'Inbox Kantor' }).click();
    const taskText = 'Halo Budi Pratama, jangan lupa selesaikan rekap inventaris ATK pagi ini ya. Ketelitian adalah kunci di kantor ini!';
    await expect(page.getByText(taskText, { exact: true })).toBeVisible();
    expect(await spokenEvents(page)).toHaveLength(0);

    await page.getByRole('button', { name: 'Putar narasi tugas Bu Sari' }).click();
    await expect.poll(async () => (await spokenEvents(page)).length).toBe(1);
    expectCharacterSpeech((await spokenEvents(page))[0], 'sari', taskText);
    await expect(page.locator('.character-avatar[data-speaking="true"]')).toBeVisible();

    await page.getByRole('button', { name: 'Hentikan narasi tugas Bu Sari' }).click();
    await expect(page.locator('.character-avatar[data-speaking="true"]')).toHaveCount(0);

    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Kotak Masuk Email Kantor' })).toHaveCount(0);
    expect((await speechEvents(page)).at(-1)?.kind).toBe('cancel');
  });

  test('bundled neural audio plays Bu Sari office task without invoking device speech', async ({ page }) => {
    await installSpeechMock(page, { forceDeviceSpeech: false });
    await openView(page, 'office');
    await page.getByRole('button', { name: 'Inbox Kantor' }).click();

    const responsePromise = page.waitForResponse((response) => /\/audio\/characters\/sari-[^/]+\.mp3(?:\?|$)/.test(response.url()));
    await page.getByRole('button', { name: 'Putar narasi tugas Bu Sari' }).click();
    const response = await responsePromise;
    expect([200, 206]).toContain(response.status());
    expect(response.headers()['content-type']).toContain('audio/mpeg');
    expect(await spokenEvents(page)).toHaveLength(0);
    await expect(page.locator('.character-avatar[data-speaking="true"]')).toBeVisible();

    await page.getByRole('button', { name: 'Hentikan narasi tugas Bu Sari' }).click();
    await expect(page.locator('.character-avatar[data-speaking="true"]')).toHaveCount(0);
  });

  test('bundled neural audio plays Dimas without invoking device speech', async ({ page }) => {
    await installSpeechMock(page, { forceDeviceSpeech: false });
    await openView(page, 'mission&level=excel-t1-01');

    const responsePromise = page.waitForResponse((response) => /\/audio\/characters\/dimas-[^/]+\.mp3(?:\?|$)/.test(response.url()));
    await page.getByRole('button', { name: 'Putar suara Dimas' }).click();
    const response = await responsePromise;
    expect([200, 206]).toContain(response.status());
    expect(response.headers()['content-type']).toContain('audio/mpeg');
    expect(await spokenEvents(page)).toHaveLength(0);
    await expect(page.locator('.character-avatar[data-speaking="true"]')).toBeVisible();

    await page.getByRole('button', { name: 'Hentikan suara Dimas' }).click();
    await expect(page.locator('.character-avatar[data-speaking="true"]')).toHaveCount(0);
  });

  test('mission briefing narrates the visible Dimas dialogue with its canonical preset', async ({ page }) => {
    await installSpeechMock(page);
    await openView(page, 'mission&level=excel-t1-01');

    const level = LEVELS.find((item) => item.id === 'excel-t1-01')!;
    const dialogue = level.dialogue[0].text;
    await expect(page.getByText(`"${dialogue}"`, { exact: true })).toBeVisible();
    expect(await spokenEvents(page)).toHaveLength(0);

    await page.getByRole('button', { name: 'Putar suara Dimas' }).click();
    await expect.poll(async () => (await spokenEvents(page)).length).toBe(1);
    expectCharacterSpeech((await spokenEvents(page))[0], 'dimas', dialogue);
    await expect(page.locator('.character-avatar[data-speaking="true"]')).toBeVisible();

    await page.getByRole('button', { name: 'Hentikan suara Dimas' }).click();
    await expect(page.locator('.character-avatar[data-speaking="true"]')).toHaveCount(0);
    expect((await speechEvents(page)).at(-1)?.kind).toBe('cancel');
  });

  test('case briefing narrates the exact task text with the assigned character preset', async ({ page }) => {
    await installSpeechMock(page);
    await openView(page, 'case=case-t1-01-warung');

    const caseFile = CASE_FILES.find((item) => item.id === 'case-t1-01-warung')!;
    const narration = caseFile.emails?.[0]?.body || caseFile.summary;
    await expect(page.getByRole('region', { name: 'Narasi Dimas' })).toContainText(narration);
    expect(await spokenEvents(page)).toHaveLength(0);

    await page.getByRole('button', { name: 'Putar narasi Dimas' }).click();
    await expect.poll(async () => (await spokenEvents(page)).length).toBe(1);
    expectCharacterSpeech((await spokenEvents(page))[0], 'dimas', narration);
    await expect(page.locator('.character-avatar[data-speaking="true"]')).toBeVisible();
    expect(await page.locator('.character-avatar-mouth').evaluate((element) => getComputedStyle(element).animationName)).toBe('character-talk');

    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(await page.locator('.character-avatar-mouth').evaluate((element) => getComputedStyle(element).animationName)).toBe('none');
  });

  test('D12 email briefing defaults to Ibu Ratna and narrates the scenario brief', async ({ page }) => {
    await installSpeechMock(page);
    await openView(page, 'skills-map');
    await page.locator('[data-domain-id="D12"]').click();
    await page.getByRole('button', { name: 'Mulai Latihan' }).first().click();

    const level = D12_LEVELS[0];
    await expect(page.getByRole('button', { name: 'Putar narasi briefing Ibu Ratna' })).toBeVisible();
    expect(await spokenEvents(page)).toHaveLength(0);

    await page.getByRole('button', { name: 'Putar narasi briefing Ibu Ratna' }).click();
    await expect.poll(async () => (await spokenEvents(page)).length).toBe(1);
    expectCharacterSpeech((await spokenEvents(page))[0], 'klien', level.scenarioBrief);
    await expect(page.locator('.character-avatar[data-speaking="true"]')).toBeVisible();
  });

  test('D12 simulation narrates Ibu Ratna and stops the previous node when the dialogue changes', async ({ page }) => {
    await installSpeechMock(page);
    await seedSimulationReadiness(page);
    await page.locator('[data-domain-id="D12"]').click();

    const level = D12_LEVELS[1];
    await page.getByRole('button', { name: 'Mulai Latihan' }).nth(1).click();
    const startNode = level.simulationScenario!.nodes[level.simulationScenario!.startNodeId];
    await expect(page.getByText(startNode.text, { exact: true })).toBeVisible();
    expect(await spokenEvents(page)).toHaveLength(0);

    await page.getByRole('button', { name: 'Putar narasi dialog Ibu Ratna' }).click();
    await expect.poll(async () => (await spokenEvents(page)).length).toBe(1);
    expectCharacterSpeech((await spokenEvents(page))[0], 'klien', startNode.text);
    await expect(page.locator('.character-avatar[data-speaking="true"]')).toBeVisible();

    const nextChoice = (startNode.choices ?? []).find((choice) => choice.nextNodeId !== startNode.id)!;
    await page.getByRole('button', { name: nextChoice.text, exact: true }).click();
    await expect.poll(async () => (await speechEvents(page)).at(-1)?.kind).toBe('cancel');
  });

  test('lesson character intro and generic TTS share one speech queue', async ({ page }) => {
    await installSpeechMock(page);
    await openView(page, 'learning');

    const lesson = ALL_LESSONS.find((item) => item.id === 'les-excel-data-entry')!;
    await page.evaluate((lessonId) => {
      const envelope = JSON.parse(localStorage.getItem('kantorku_game_storage_v1') || '{}');
      envelope.state.activeLearningLessonId = lessonId;
      envelope.state.currentView = 'learning';
      localStorage.setItem('kantorku_game_storage_v1', JSON.stringify(envelope));
    }, lesson.id);
    await page.reload();

    const intro = lesson.characterIntro!;
    await expect(page.getByText(`"${intro.dialogue}"`, { exact: true })).toBeVisible();
    expect(await spokenEvents(page)).toHaveLength(0);

    await page.getByRole('button', { name: `Putar narasi catatan pembuka ${CHARACTERS[intro.characterId].name}` }).click();
    await expect.poll(async () => (await spokenEvents(page)).length).toBe(1);
    expectCharacterSpeech((await spokenEvents(page))[0], intro.characterId, intro.dialogue);
    await expect(page.locator('.character-avatar[data-speaking="true"]')).toBeVisible();

    await page.getByRole('button', { name: 'Bacakan pelajaran dengan TTS Indonesia' }).click();
    await expect.poll(async () => (await spokenEvents(page)).length).toBe(2);
    expect((await spokenEvents(page))[1].volume).toBeCloseTo(0.8);
    expect((await speechEvents(page)).at(-1)?.kind).toBe('speak');

    await page.getByRole('button', { name: 'Lanjut Langkah Berikutnya' }).click();
    await expect.poll(async () => (await speechEvents(page)).at(-1)?.kind).toBe('cancel');
    await page.getByRole('button', { name: 'Sebelumnya' }).click();

    await page.getByRole('button', { name: `Putar narasi catatan pembuka ${CHARACTERS[intro.characterId].name}` }).click();
    await expect.poll(async () => (await spokenEvents(page)).length).toBe(3);
    expectCharacterSpeech((await spokenEvents(page)).at(-1), intro.characterId, intro.dialogue);
    expect((await speechEvents(page)).at(-2)?.kind).toBe('cancel');
  });

  test('disabled narration keeps task text visible and cannot start speech', async ({ page }) => {
    await installSpeechMock(page);
    await page.addInitScript(() => {
      localStorage.setItem('kantorku_settings_v2', JSON.stringify({ audio_character_speech_enabled: false }));
    });
    await openView(page, 'case=case-t1-01-warung');

    const caseFile = CASE_FILES.find((item) => item.id === 'case-t1-01-warung')!;
    const narration = caseFile.emails?.[0]?.body || caseFile.summary;
    await expect(page.getByRole('region', { name: 'Narasi Dimas' })).toContainText(narration);
    await expect(page.getByRole('button', { name: 'Putar narasi Dimas' })).toBeDisabled();
    await expect(page.getByText('Narasi suara karakter dinonaktifkan di pengaturan.', { exact: true })).toBeVisible();
    expect(await spokenEvents(page)).toHaveLength(0);
  });

  test('zero master volume disables character and lesson narration without autoplay', async ({ page }) => {
    await installSpeechMock(page);
    await page.addInitScript(() => {
      localStorage.setItem('kantorku_settings_v2', JSON.stringify({ audio_master_volume: 0 }));
    });
    await openView(page, 'case=case-t1-01-warung');

    await expect(page.getByRole('button', { name: 'Putar narasi Dimas' })).toBeDisabled();
    await expect(page.getByText('Narasi suara karakter sedang dibisukan.', { exact: true })).toBeVisible();
    expect(await spokenEvents(page)).toHaveLength(0);
    expect(await page.evaluate(() => (window as unknown as { __mediaAttempts: unknown[] }).__mediaAttempts)).toHaveLength(0);

    await openView(page, 'learning');
    await page.evaluate(() => {
      const envelope = JSON.parse(localStorage.getItem('kantorku_game_storage_v1') || '{}');
      envelope.state.activeLearningLessonId = 'les-excel-data-entry';
      envelope.state.currentView = 'learning';
      localStorage.setItem('kantorku_game_storage_v1', JSON.stringify(envelope));
    });
    await page.reload();
    await expect(page.getByRole('button', { name: 'Bacakan pelajaran dengan TTS Indonesia' })).toBeDisabled();
    expect(await spokenEvents(page)).toHaveLength(0);
  });

  test('settings explain bundled neural voices and preview Bu Sari only on request', async ({ page }) => {
    await installSpeechMock(page);
    await openView(page, 'settings');
    await page.getByRole('button', { name: 'Suara & Getar' }).click();

    await expect(page.getByText(/klip neural Indonesia per karakter dari Microsoft Edge Read Aloud/)).toBeVisible();
    expect(await spokenEvents(page)).toHaveLength(0);

    await page.getByRole('button', { name: 'Coba suara narasi' }).click();
    await expect.poll(async () => (await spokenEvents(page)).length).toBe(1);
    expectCharacterSpeech(
      (await spokenEvents(page))[0],
      'sari',
      'Selamat pagi! Saya Bu Sari. Mari kita kerjakan tugas hari ini dengan teliti, jelas, dan tepat waktu.'
    );

    await page.getByRole('button', { name: 'Hentikan pratinjau suara' }).click();
    expect((await speechEvents(page)).at(-1)?.kind).toBe('cancel');
  });

  test('unsupported audio and speech keep task text visible and explain unavailable narration', async ({ page }) => {
    await page.addInitScript(() => {
      Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: undefined });
      Object.defineProperty(window, 'SpeechSynthesisUtterance', { configurable: true, value: undefined });
      Object.defineProperty(window, 'Audio', { configurable: true, value: undefined });
    });
    await openView(page, 'case=case-t1-01-warung');

    const caseFile = CASE_FILES.find((item) => item.id === 'case-t1-01-warung')!;
    const narration = caseFile.emails?.[0]?.body || caseFile.summary;
    await expect(page.getByRole('region', { name: 'Narasi Dimas' })).toContainText(narration);
    await expect(page.getByRole('button', { name: 'Putar narasi Dimas' })).toBeDisabled();
    await expect(page.getByText(/Peramban ini tidak mendukung pemutaran audio maupun Web Speech API/)).toBeVisible();
  });
});
