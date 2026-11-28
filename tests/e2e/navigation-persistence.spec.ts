import { test, expect, type Page } from '@playwright/test';
import { getExamQuestions } from '../../src/content/examQuestions';

async function fillCell(page: Page, address: string, value: string) {
  await page.locator(`td[data-cell="${address}"]`).click();
  const formulaBar = page.locator('[data-formula-bar]');
  await formulaBar.fill(value);
  await formulaBar.press('Enter');
}

async function openSettingsSection(page: Page, section: 'Profil & Akun' | 'Data & Privasi') {
  await page.getByRole('button', { name: 'Pusat Pengaturan & Profil', exact: true }).click();
  await page.getByRole('button', { name: new RegExp(`^${section}`) }).click();
}

test('URL navigation follows in-app history and browser Back without reloading', async ({ page }) => {
  await page.goto('/?autostart=1&view=office');
  await expect(page.getByRole('heading', { name: /Selamat Datang, Budi Pratama/ })).toBeVisible();

  await page.getByRole('button', { name: 'Peta Karier', exact: true }).click();
  await expect(page).toHaveURL(/view=career-map/);
  await expect(page.getByRole('heading', { name: 'Jalur Pembelajaran Profesional', level: 1 })).toBeVisible();

  await page.getByRole('button', { name: 'Belajar', exact: true }).click();
  await expect(page).toHaveURL(/view=learning/);
  await expect(page.getByRole('heading', { name: /Pusat Belajar/, level: 1 })).toBeVisible();

  await page.goBack();
  await expect(page).toHaveURL(/view=career-map/);
  await expect(page.getByRole('heading', { name: 'Jalur Pembelajaran Profesional', level: 1 })).toBeVisible();

  await page.goBack();
  await expect(page).not.toHaveURL(/view=/);
  await expect(page.getByRole('heading', { name: /Selamat Datang, Budi Pratama/ })).toBeVisible();
});

test('invalid deep links are replaced with a canonical office URL', async ({ page }) => {
  for (const route of ['case=not-a-real-case&view=exam', 'level=not-a-real-level&view=mission', 'view=not-a-real-view']) {
    await page.goto(`/?autostart=1&${route}`);
    await expect(page.getByRole('heading', { name: /Selamat Datang, Budi Pratama/ })).toBeVisible();
    await expect(page).not.toHaveURL(/[?&](case|level|view)=/);
  }
});

test('an unknown persisted mission is rejected without grading or rewards', async ({ page }) => {
  await page.goto('/?autostart=1&view=office');
  await page.evaluate(() => {
    const envelope = JSON.parse(localStorage.getItem('kantorku_game_storage_v1') || '{}');
    envelope.state.activeLevelId = 'unknown-mission';
    envelope.state.progressByProfileId[envelope.state.activeProfileId].activeLevelId = 'unknown-mission';
    localStorage.setItem('kantorku_game_storage_v1', JSON.stringify(envelope));
  });
  await page.goto('/?autostart=1&view=mission');
  await expect(page.getByRole('heading', { name: 'Misi tidak ditemukan' })).toBeVisible();
  await expect(page.getByText('Tidak ada pekerjaan yang dinilai atau hadiah yang diberikan.')).toBeVisible();
  await expect(page.getByRole('button', { name: /Kirim & Periksa Jawaban/ })).toHaveCount(0);
  const xp = await page.evaluate(() => JSON.parse(localStorage.getItem('kantorku_game_storage_v1') || '{}').state.profile.xp);
  expect(xp).toBe(0);
});

test('metadata updates and inactive profile deletion preserve settings navigation', async ({ page }) => {
  await page.goto('/?autostart=1&view=office');
  await openSettingsSection(page, 'Profil & Akun');
  await page.getByRole('button', { name: 'Tambah Profil', exact: true }).click();
  await page.getByPlaceholder('Contoh: Rian Anggara').fill('Profil Sementara');
  await page.getByRole('button', { name: 'Simpan Profil', exact: true }).click();
  await expect(page.getByRole('heading', { name: /Selamat Datang, Profil Sementara/ })).toBeVisible();

  await openSettingsSection(page, 'Profil & Akun');
  await page.getByText('Budi Pratama', { exact: true }).last().click();
  await expect(page.getByRole('heading', { name: /Selamat Datang, Budi Pratama/ })).toBeVisible();
  await openSettingsSection(page, 'Profil & Akun');
  await page.getByRole('textbox', { name: 'Nama Pegawai', exact: true }).fill('Budi Diperbarui');
  await expect(page).toHaveURL(/view=settings/);
  await expect(page.getByRole('heading', { name: 'Preferensi & Lingkungan Kerja' })).toBeVisible();

  page.once('dialog', (dialog) => dialog.accept());
  const inactiveCard = page.getByText('Profil Sementara', { exact: true })
    .locator('xpath=ancestor::div[contains(@class,"rounded-2xl")][1]');
  await inactiveCard.getByRole('button', { name: 'Hapus', exact: true }).click();
  await expect(inactiveCard).toHaveCount(0);
  await expect(page).toHaveURL(/view=settings/);
  await expect(page.getByRole('heading', { name: 'Preferensi & Lingkungan Kerja' })).toBeVisible();
  await expect(page.getByRole('textbox', { name: 'Nama Pegawai', exact: true })).toHaveValue('Budi Diperbarui');
});

test('automatic storage migration drops malformed nested state and preserves valid progress', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('kantorku_game_storage_v1', JSON.stringify({
      version: 3,
      state: {
        activeProfileId: 'default-1',
        profile: {
          name: 'Rudi Pemulihan',
          avatar: 'player',
          xp: 4200,
          coins: 520,
          currentTier: 1,
          hasCompletedOnboarding: true,
          completedLevelIds: 'malformed',
          moduleMastery: { excel: 80, word: 50, coding: 30, web: 40 },
        },
        caseWorkByCaseId: { 'case-1': { sheet: {} } },
        errorNotebook: [{ id: 'err-1' }],
        pendingExam: { tier: 99, track: 'excel', caseId: 'case-1' },
        progressByProfileId: {},
      },
    }));
  });

  await page.goto('/?autostart=1&view=office');
  await expect(page.getByRole('heading', { name: /Selamat Datang, Rudi Pemulihan/ })).toBeVisible();
  await expect(page.getByText('4.200 XP').first()).toBeVisible();

  const restored = await page.evaluate(() => JSON.parse(localStorage.getItem('kantorku_game_storage_v1') || '{}'));
  expect(restored.version).toBe(3);
  expect(restored.state.profile.xp).toBe(4200);
  expect(restored.state.profile.completedLevelIds).toEqual([]);
  expect(restored.state.caseWorkByCaseId).toEqual({});
  expect(restored.state.errorNotebook).toEqual([]);
  expect(restored.state.pendingExam).toBeNull();
});

test('settings profile IDs with punctuation select their own game and learning progress', async ({ page }) => {
  await page.addInitScript(() => {
    const timestamp = '2026-11-01T08:00:00.000Z';
    const settingsProfiles = [
      { id: 'default-1', name: 'Profil Utama', avatar: 'player', learningGoal: 'Belajar Excel', createdAt: timestamp, lastActive: timestamp },
      { id: 'team.a', name: 'Tim Analytics', avatar: 'player', learningGoal: 'Menguasai analisis data', createdAt: timestamp, lastActive: timestamp },
    ];
    localStorage.setItem('kantorku_profiles_v2', JSON.stringify(settingsProfiles));
    localStorage.setItem('kantorku_active_profile_id_v2', 'team.a');
    localStorage.setItem('kantorku_learning_progress_v3:default-1', JSON.stringify({
      notes: [{ id: 'default-note', lessonId: 'excel-basics', stepIndex: 0, noteText: 'Catatan profil utama', createdAt: timestamp, updatedAt: timestamp }],
    }));
    localStorage.setItem('kantorku_learning_progress_v3:team.a', JSON.stringify({
      notes: [{ id: 'team-note', lessonId: 'excel-basics', stepIndex: 0, noteText: 'Catatan tim analytics', createdAt: timestamp, updatedAt: timestamp }],
    }));
    localStorage.setItem('kantorku_game_storage_v1', JSON.stringify({
      version: 3,
      state: {
        activeProfileId: 'default-1',
        profile: { name: 'Profil Utama', avatar: 'player', xp: 10, coins: 20, currentTier: 1, hasCompletedOnboarding: true },
        progressByProfileId: {
          'default-1': { profile: { name: 'Profil Utama', avatar: 'player', xp: 10, coins: 20, currentTier: 1 } },
          'team.a': { profile: { name: 'Tim Analytics', avatar: 'player', xp: 4200, coins: 520, currentTier: 1, hasCompletedOnboarding: true } },
        },
      },
    }));
  });

  await page.goto('/?autostart=1&view=office');
  await expect(page.getByRole('heading', { name: /Selamat Datang, Tim Analytics/ })).toBeVisible();
  await expect(page.getByText('4.200 XP').first()).toBeVisible();

  await page.getByRole('button', { name: 'Belajar', exact: true }).click();
  await page.getByRole('tab', { name: 'Catatan Saya', exact: true }).click();
  await expect(page.getByText('Catatan tim analytics', { exact: true })).toBeVisible();
  await expect(page.getByText('Catatan profil utama', { exact: true })).toHaveCount(0);

  await page.reload();
  await page.getByRole('tab', { name: 'Catatan Saya', exact: true }).click();
  await expect(page.getByText('Catatan tim analytics', { exact: true })).toBeVisible();
  const activeProfileId = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('kantorku_game_storage_v1') || '{}').state.activeProfileId
  );
  expect(activeProfileId).toBe('team.a');
});

test('local profiles keep progress isolated and full wipe resets both stores', async ({ page }) => {
  await page.goto('/?autostart=1&level=excel-t1-01');
  await expect(page.getByText('Target Pekerjaan')).toBeVisible({ timeout: 15000 });
  await fillCell(page, 'B2', '55000');
  await fillCell(page, 'B3', '12000');
  await fillCell(page, 'B4', '35000');
  await page.getByRole('button', { name: /Kirim & Periksa Jawaban/ }).click();
  await expect(page.getByText('Misi Berhasil Diselesaikan!')).toBeVisible({ timeout: 15000 });
  await page.getByRole('button', { name: 'Lanjut ke Kantor' }).click();

  await openSettingsSection(page, 'Profil & Akun');
  await page.getByRole('button', { name: 'Tambah Profil', exact: true }).click();
  await page.getByPlaceholder('Contoh: Rian Anggara').fill('Rekan QA');
  await page.getByRole('button', { name: 'Simpan Profil', exact: true }).click();
  await expect(page.getByRole('heading', { name: /Selamat Datang, Rekan QA/ })).toBeVisible();
  await expect(page.getByRole('main').getByText('0 XP').first()).toBeVisible();
  await expect(page).not.toHaveURL(/view=settings/);

  await openSettingsSection(page, 'Profil & Akun');
  await page.getByText('Budi Pratama', { exact: true }).last().click();
  await expect(page.getByRole('heading', { name: /Selamat Datang, Budi Pratama/ })).toBeVisible();
  await expect(page.getByRole('main').getByText('100 XP').first()).toBeVisible();

  await openSettingsSection(page, 'Data & Privasi');
  await page.evaluate(() => {
    localStorage.setItem('kantorku_learning_progress_v3:default-1', JSON.stringify({ progress: {} }));
    localStorage.setItem('kantorku_learning_progress_v3:other-profile', JSON.stringify({ progress: {} }));
    localStorage.setItem('kantorku_learning_progress_v2', JSON.stringify({ progress: {} }));
  });
  await page.getByRole('button', { name: 'Hapus Total...', exact: true }).click();
  await page.getByLabel(/Ketik kata/).fill('HAPUS');
  await page.getByRole('button', { name: 'Hapus Sekarang', exact: true }).click();
  await expect(page.getByRole('heading', { name: /Selamat Datang, Karyawan Baru/ })).toBeVisible();
  await expect(page.getByRole('main').getByText('0 XP').first()).toBeVisible();
  await expect(page).not.toHaveURL(/view=settings/);

  const wiped = await page.evaluate(() => ({
    game: JSON.parse(localStorage.getItem('kantorku_game_storage_v1') || '{}'),
    profiles: localStorage.getItem('kantorku_profiles_v2'),
    learningKeys: Object.keys(localStorage).filter((key) => key.startsWith('kantorku_learning_progress_')),
  }));
  expect(wiped.game.state.profile.xp).toBe(0);
  expect(Object.keys(wiped.game.state.progressByProfileId)).toHaveLength(1);
  expect(wiped.profiles).toBeNull();
  expect(wiped.learningKeys).toEqual([]);
});

test('certification requires practical evidence and restored results use the durable record', async ({ page }) => {
  await page.goto('/?autostart=1&view=exam');
  await expect(page.getByRole('heading', { name: /Sertifikasi Kompetensi/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mulai Ujian Praktik', exact: true }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Mulai Ujian Teori', exact: true })).toHaveCount(0);

  await page.evaluate(() => {
    const envelope = JSON.parse(localStorage.getItem('kantorku_game_storage_v1') || '{}');
    const profile = {
      ...envelope.state.profile,
      completedCaseIds: Array.from(new Set([
        ...(envelope.state.profile.completedCaseIds ?? []),
        'case-t1-01-warung',
      ])),
      examRecords: [{
        id: 'practical-seed',
        tier: 1,
        track: 'excel',
        practicalCaseId: 'case-t1-01-warung',
        practicalPassed: true,
        passed: false,
        attemptedAt: '2026-11-01T08:00:00.000Z',
      }],
    };
    envelope.state.profile = profile;
    envelope.state.progressByProfileId[envelope.state.activeProfileId] = {
      ...envelope.state.progressByProfileId[envelope.state.activeProfileId],
      profile,
    };
    localStorage.setItem('kantorku_game_storage_v1', JSON.stringify(envelope));
  });
  await page.reload();
  await page.getByRole('button', { name: 'Mulai Ujian Teori', exact: true }).first().click();

  for (const question of getExamQuestions(1, 'excel')) {
    const correct = question.options.find((option) => option.isCorrect)!;
    await page.getByRole('button', { name: correct.text, exact: true }).click();
  }

  await expect(page.getByRole('heading', { name: 'SERTIFIKAT KELULUSAN KOMPETENSI' })).toBeVisible();
  const certificate = page.locator('#printable-certificate');
  await expect(certificate).toContainText('100%');
  const registration = await certificate.locator('p').first().textContent();
  expect(registration).toMatch(/KTK-1-EXCEL-/);

  await page.evaluate(() => {
    const envelope = JSON.parse(localStorage.getItem('kantorku_game_storage_v1') || '{}');
    const key = `kantorku:exam-session:v1:${envelope.state.activeProfileId}`;
    const session = JSON.parse(sessionStorage.getItem(key) || '{}');
    session.attempt.score = 0;
    session.attempt.certificateId = 'KTK-FORGED';
    session.attempt.attemptedAt = '2099-01-01T00:00:00.000Z';
    sessionStorage.setItem(key, JSON.stringify(session));
  });
  await page.reload();
  await expect(certificate).toContainText('100%');
  await expect(certificate).toContainText(registration!);
  await expect(certificate).not.toContainText('KTK-FORGED');
});
