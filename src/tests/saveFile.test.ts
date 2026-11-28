import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseSaveFileJson,
  buildSaveFileJson,
  suggestSaveFileName,
  SAVE_FILE_KIND,
  GAME_STORAGE_VERSION,
  sanitizePersistedProfile,
  sanitizePersistedProgress,
  SaveFileProgress,
} from '../services/saveFile';
import { getTierForXp, initialProfile } from '../store/useGameStore';

const validProfile = {
  ...initialProfile,
  name: 'Toni Uji',
  coins: 777,
  xp: 4321,
  currentTier: 4,
  hasCompletedOnboarding: true,
};

function emptyProgress(): SaveFileProgress {
  return {
    activeLevelId: null,
    activeSheet: {},
    activeCode: '',
    activeWord: '',
    activeHtml: '',
    activeCss: '',
    missionFailCount: 0,
    unlockedHintLevel: 0,
    caseWorkByCaseId: {},
    errorNotebook: [],
  };
}

function practicalEvidence(overrides: Record<string, unknown> = {}) {
  return {
    id: 'practical-1',
    tier: 1,
    track: 'excel',
    practicalCaseId: 'case-t1-01-warung',
    practicalPassed: true,
    passed: false,
    attemptedAt: '2026-11-01T08:00:00.000Z',
    ...overrides,
  };
}

test('Save file: new-format payload parses with summary', () => {
  const json = buildSaveFileJson(validProfile as unknown as Record<string, unknown>);
  const res = parseSaveFileJson(json);
  assert.equal(res.ok, true);
  assert.equal(res.summary?.name, 'Toni Uji');
  assert.equal(res.summary?.coins, 777);
  assert.equal(res.summary?.tier, 4);
  assert.equal(res.summary?.xp, 4321);
  assert.equal(typeof res.summary?.exportedAt, 'string');
  assert.equal((res.profile as any).name, 'Toni Uji');
});

test('Save file: exported payload round-trips through import', () => {
  const json = buildSaveFileJson(validProfile as unknown as Record<string, unknown>);
  const res = parseSaveFileJson(json);
  assert.equal(res.ok, true);
  assert.deepEqual((res.profile as any).unlockedAchievements, validProfile.unlockedAchievements);
  assert.deepEqual((res.profile as any).inventory, validProfile.inventory);
});

test('Save file: legacy raw profile shape is accepted', () => {
  const res = parseSaveFileJson(JSON.stringify({ name: 'Budi', coins: 50, xp: 10, currentTier: 1 }));
  assert.equal(res.ok, true);
  assert.equal(res.summary?.name, 'Budi');
});

test('Save file: invalid JSON is rejected with friendly message', () => {
  const res = parseSaveFileJson('bukan json');
  assert.equal(res.ok, false);
  assert.match(res.message, /bukan JSON/);
});

test('Save file: missing name is rejected', () => {
  const res = parseSaveFileJson(JSON.stringify({ coins: 100, xp: 0, currentTier: 1 }));
  assert.equal(res.ok, false);
  assert.match(res.message, /nama/);
});

test('Save file: non-numeric coins is rejected', () => {
  const res = parseSaveFileJson(JSON.stringify({ name: 'X', coins: 'banyak', xp: 0, currentTier: 1 }));
  assert.equal(res.ok, false);
  assert.match(res.message, /koin/);
});

test('Save file: negative xp is rejected', () => {
  const res = parseSaveFileJson(JSON.stringify({ name: 'X', coins: 1, xp: -5, currentTier: 1 }));
  assert.equal(res.ok, false);
  assert.match(res.message, /XP/);
});

test('Save file: tier below 1 is rejected', () => {
  const res = parseSaveFileJson(JSON.stringify({ name: 'X', coins: 1, xp: 0, currentTier: 0 }));
  assert.equal(res.ok, false);
  assert.match(res.message, /Tier/);
});

test('Save file: tier above the highest known job is rejected', () => {
  const res = parseSaveFileJson(JSON.stringify({ name: 'X', coins: 1, xp: 0, currentTier: 99 }));
  assert.equal(res.ok, false);
  assert.match(res.message, /Tier/);
});

test('Save file: restored profile is flagged as onboarding-complete so boot cannot wipe it', () => {
  const res = parseSaveFileJson(JSON.stringify({ name: 'Budi', coins: 50, xp: 10, currentTier: 1 }));
  assert.equal(res.ok, true);
  assert.equal((res.profile as any).hasCompletedOnboarding, true);
});

test('Save file: non-array inventory is rejected', () => {
  const res = parseSaveFileJson(
    JSON.stringify({ name: 'X', coins: 1, xp: 0, currentTier: 1, inventory: 'desk-kayu' })
  );
  assert.equal(res.ok, false);
  assert.match(res.message, /inventory/);
});

test('Save file: wrapper with unknown kind is rejected', () => {
  const payload = JSON.stringify({ app: 'kantorku', kind: 'bukan-save', profile: validProfile });
  const res = parseSaveFileJson(payload);
  assert.equal(res.ok, false);
  assert.match(res.message, /Jenis/);
});

test('Save file: nested profile records reject invalid values and unsafe IDs', () => {
  const invalidOverrides: Array<[string, Record<string, unknown>]> = [
    ['moduleMastery', { moduleMastery: { excel: 101 } }],
    ['reputation', { reputation: { sari: -1 } }],
    ['unknown reputation ID', { reputation: { unknown: 50 } }],
    ['equipped', { equipped: { desk: '' } }],
    ['inventory', { inventory: [42] }],
    ['achievement ID', { unlockedAchievements: [''] }],
    ['level ID', { completedLevelIds: ['bad id'] }],
    ['stars', { levelStars: { 'level-1': 4 } }],
    ['domain ID', { domainMastery: JSON.parse('{"__proto__":20}') }],
    ['xpClaims', { xpClaims: { 'daily:2026-11-03': false } }],
    ['settings', { settings: { audio_sfx_enabled: 'yes' } }],
    ['soundEnabled', { soundEnabled: 'true' }],
    ['hasCompletedOnboarding', { hasCompletedOnboarding: 1 }],
  ];

  for (const [label, override] of invalidOverrides) {
    const res = parseSaveFileJson(JSON.stringify({ ...validProfile, ...override }));
    assert.equal(res.ok, false, label);
    assert.equal(res.profile, undefined, label);
  }
});

test('Save file: counters are finite, bounded integers and known data is sanitized', () => {
  for (const override of [{ coins: 1_000_000_001 }, { xp: 1.5 }, { streakDays: -1 }]) {
    assert.equal(parseSaveFileJson(JSON.stringify({ ...validProfile, ...override })).ok, false);
  }

  const res = parseSaveFileJson(JSON.stringify({
    ...validProfile,
    name: '  Toni Uji  ',
    hasCompletedOnboarding: false,
    unexpected: { should: 'be removed' },
  }));
  assert.equal(res.ok, true);
  assert.equal(res.profile?.name, 'Toni Uji');
  assert.equal(res.profile?.hasCompletedOnboarding, true);
  assert.equal(Object.hasOwn(res.profile!, 'unexpected'), false);
});

test('Save file: valid v2 wrappers migrate through the current schema', () => {
  const json = buildSaveFileJson(validProfile as unknown as Record<string, unknown>, 2, emptyProgress());
  const res = parseSaveFileJson(json);
  assert.equal(res.ok, true);
  assert.equal(res.profile?.name, 'Toni Uji');
  assert.equal(res.profile?.currentTier, getTierForXp(validProfile.xp));
  assert.deepEqual(res.progress, emptyProgress());
});

test('Save file: wrapper app and future storage versions are rejected', () => {
  for (const override of [{ app: 'other-app' }, { storageVersion: GAME_STORAGE_VERSION + 1 }]) {
    const payload = JSON.parse(buildSaveFileJson(validProfile as unknown as Record<string, unknown>));
    const res = parseSaveFileJson(JSON.stringify({ ...payload, ...override }));
    assert.equal(res.ok, false);
    assert.match(res.message, /Aplikasi|Versi/);
  }
});

test('Save file: full progress round-trips without changing profile-only exports', () => {
  const progress: SaveFileProgress = {
    activeLevelId: 'level-excel-1',
    activeSheet: {
      A1: { raw: '=SUM(B1:B2)', computed: 30, format: 'number' },
      B1: { raw: '10', computed: 10, highlight: true },
      B2: { raw: '20', computed: 20 },
    },
    activeCode: 'return 42;',
    activeWord: '<p>Laporan</p>',
    activeHtml: '<h1>Judul</h1>',
    activeCss: 'h1 { color: blue; }',
    missionFailCount: 2,
    unlockedHintLevel: 3,
    caseWorkByCaseId: {
      'case-1': {
        sheet: { A1: { raw: '5' } },
        code: 'return 5;',
        word: '<p>Ringkasan</p>',
        html: '<h1>Judul</h1>',
        css: 'h1 { color: blue; }',
        clarificationAnswers: { question: 'Jawaban klien' },
        handoverNote: 'Hasil pekerjaan sudah diperiksa dan siap diserahkan.',
        startedAt: 1_700_000_000_000,
        deadlineAt: 1_700_003_600_000,
        acceptedScopeChanges: ['Tambahkan rekap harian.'],
      },
    },
    errorNotebook: [{
      id: 'err-1',
      levelId: 'level-excel-1',
      levelTitle: 'Rumus dasar',
      module: 'excel',
      tier: 1,
      userAttempt: '=A1+A2',
      mistakeDescription: 'Referensi sel salah',
      explanation: 'Periksa rumus',
      timestamp: '08:00',
      resolved: false,
    }],
    pendingExam: { tier: 2, track: 'web', caseId: 'case-t2-02-lesprivat' },
  };

  const json = buildSaveFileJson(validProfile as unknown as Record<string, unknown>, GAME_STORAGE_VERSION, progress);
  const res = parseSaveFileJson(json);
  assert.equal(res.ok, true);
  assert.deepEqual(res.progress, progress);
  assert.deepEqual(res.profile?.inventory, validProfile.inventory);

  const profileOnlyJson = buildSaveFileJson(validProfile as unknown as Record<string, unknown>);
  assert.equal(Object.hasOwn(JSON.parse(profileOnlyJson), 'progress'), false);
  assert.equal(parseSaveFileJson(profileOnlyJson).progress, undefined);
});

test('Save file: malformed full progress is rejected', () => {
  const validProgress: SaveFileProgress = {
    activeLevelId: null,
    activeSheet: {},
    activeCode: '',
    activeWord: '',
    activeHtml: '',
    activeCss: '',
    missionFailCount: 0,
    unlockedHintLevel: 0,
    caseWorkByCaseId: {},
    errorNotebook: [],
  };
  const invalidProgress = [
    { ...validProgress, activeSheet: [] },
    { ...validProgress, activeSheet: { A1: { raw: 10 } } },
    { ...validProgress, missionFailCount: -1 },
    { ...validProgress, unlockedHintLevel: 4 },
    { ...validProgress, caseWorkByCaseId: [] },
    { ...validProgress, caseWorkByCaseId: { 'case-1': { sheet: {} } } },
    { ...validProgress, errorNotebook: {} },
    { ...validProgress, errorNotebook: [{ id: 'err-1' }] },
    { ...validProgress, pendingExam: { tier: 8, track: 'excel', caseId: 'case-1' } },
  ];

  for (const progress of invalidProgress) {
    const json = buildSaveFileJson(
      validProfile as unknown as Record<string, unknown>,
      GAME_STORAGE_VERSION,
      progress as SaveFileProgress
    );
    const res = parseSaveFileJson(json);
    assert.equal(res.ok, false);
    assert.equal(res.profile, undefined);
  }
});

test('Save file: automatic migration sanitizes valid fields without accepting malformed nested state', () => {
  const profile = sanitizePersistedProfile({
    ...validProfile,
    xp: -10,
    inventory: 'not-an-array',
    unexpected: 'discard',
  });
  assert.equal(profile.name, validProfile.name);
  assert.equal(profile.coins, validProfile.coins);
  assert.equal(Object.hasOwn(profile, 'xp'), false);
  assert.equal(Object.hasOwn(profile, 'currentTier'), false);
  assert.equal(Object.hasOwn(profile, 'inventory'), false);
  assert.equal(Object.hasOwn(profile, 'unexpected'), false);
  assert.deepEqual(sanitizePersistedProfile(JSON.parse('{"__proto__":{"xp":999}}')), {});

  const progress = sanitizePersistedProgress({
    activeCode: 'return 7;',
    activeSheet: { A1: { raw: 10 } },
    caseWorkByCaseId: { 'case-1': { sheet: {} } },
    errorNotebook: [{ id: 'err-1' }],
    pendingExam: { tier: 99, track: 'excel', caseId: 'case-1' },
    unexpected: 'discard',
  });
  assert.equal(progress.activeCode, 'return 7;');
  assert.equal(Object.hasOwn(progress, 'activeSheet'), false);
  assert.equal(Object.hasOwn(progress, 'caseWorkByCaseId'), false);
  assert.equal(Object.hasOwn(progress, 'errorNotebook'), false);
  assert.equal(Object.hasOwn(progress, 'pendingExam'), false);
  assert.equal(Object.hasOwn(progress, 'unexpected'), false);
});

test('Save file: tier cannot exceed the tier earned by XP and stale lower tiers are normalized', () => {
  const forged = parseSaveFileJson(JSON.stringify({ ...validProfile, currentTier: 7, xp: 0 }));
  assert.equal(forged.ok, false);
  assert.match(forged.message, /Tier.*XP/);

  const stale = parseSaveFileJson(JSON.stringify({ ...validProfile, currentTier: 1, xp: 20_000 }));
  assert.equal(stale.ok, true);
  assert.equal(stale.profile?.currentTier, 7);
  assert.equal(stale.summary?.tier, 7);

  const pendingAfterPromotion = parseSaveFileJson(buildSaveFileJson(
    { ...validProfile, currentTier: 1 } as unknown as Record<string, unknown>,
    GAME_STORAGE_VERSION,
    { ...emptyProgress(), pendingExam: { tier: 2, track: 'web', caseId: 'case-t2-02-lesprivat' } },
  ));
  assert.equal(pendingAfterPromotion.ok, true);

  const migrated = sanitizePersistedProfile({ ...validProfile, currentTier: 7, xp: 0 });
  assert.equal(migrated.currentTier, 1, 'Automatic migration must not restore a forged senior tier');
});

test('Save file: sheet addresses accept real multi-letter cells but reject out-of-bounds coordinates', () => {
  const accepted = parseSaveFileJson(JSON.stringify(validProfile));
  assert.equal(accepted.ok, true);
  for (const address of ['AA1', 'XFD1', 'XFD1048576']) {
    const json = buildSaveFileJson(validProfile as unknown as Record<string, unknown>, GAME_STORAGE_VERSION, {
      ...emptyProgress(),
      activeSheet: { [address]: { raw: '1' } },
    });
    assert.equal(parseSaveFileJson(json).ok, true, address);
  }
  for (const address of ['XFE1', 'AAAA1', 'A0', 'A1048577', 'a1', 'A-1']) {
    const json = buildSaveFileJson(validProfile as unknown as Record<string, unknown>, GAME_STORAGE_VERSION, {
      ...emptyProgress(),
      activeSheet: { [address]: { raw: '1' } },
    });
    assert.equal(parseSaveFileJson(json).ok, false, address);
  }
});

test('Save file: exam evidence, theory results, certificates, and pending exams are cross-checked', () => {
  const completedProfile = { ...validProfile, completedCaseIds: ['case-t1-01-warung'] };
  const invalidRecords = [
    practicalEvidence({ practicalCaseId: 'unknown-case' }),
    practicalEvidence({ tier: 2 }),
    practicalEvidence({ track: 'word' }),
    practicalEvidence({ attemptedAt: 'not-a-date' }),
    practicalEvidence({ theoryScore: 80, passed: false }),
    practicalEvidence({ theoryScore: 80, passed: true }),
    practicalEvidence({ theoryScore: 60, passed: true, certificateId: 'CERT-1', passedAt: '2026-11-01T08:00:00.000Z' }),
    practicalEvidence({ theoryScore: 60, passed: false, certificateId: 'CERT-1' }),
    practicalEvidence({ certificateId: 'CERT-1' }),
  ];
  for (const record of invalidRecords) {
    const res = parseSaveFileJson(JSON.stringify({ ...completedProfile, examRecords: [record] }));
    assert.equal(res.ok, false, JSON.stringify(record));
  }
  assert.equal(parseSaveFileJson(JSON.stringify({
    ...validProfile,
    examRecords: [practicalEvidence()],
  })).ok, false, 'Practical evidence requires a completed matching case');
  const seniorEvidence = practicalEvidence({
    tier: 2,
    track: 'web',
    practicalCaseId: 'case-t2-02-lesprivat',
  });
  const seniorImport = parseSaveFileJson(JSON.stringify({
    ...validProfile,
    xp: 0,
    currentTier: 1,
    completedCaseIds: ['case-t2-02-lesprivat'],
    examRecords: [seniorEvidence],
  }));
  assert.equal(seniorImport.ok, false, 'Senior evidence requires the matching player tier');
  assert.match(seniorImport.message, /di atas tier/);
  for (const currentTier of [1, 7]) {
    assert.equal(Object.hasOwn(sanitizePersistedProfile({
      ...validProfile,
      xp: 0,
      currentTier,
      completedCaseIds: ['case-t2-02-lesprivat'],
      examRecords: [seniorEvidence],
    }), 'examRecords'), false, 'Hydration must drop senior evidence from a junior profile');
  }
  assert.equal(parseSaveFileJson(JSON.stringify({
    ...completedProfile,
    examRecords: [practicalEvidence(), practicalEvidence({ id: 'practical-1' })],
  })).ok, false, 'Record IDs must be unique');

  const pending = { tier: 1, track: 'excel', caseId: 'case-t1-01-warung' };
  for (const candidate of [
    { ...pending, caseId: 'case-t2-02-lesprivat' },
    { ...pending, tier: 2 },
    { ...pending, track: 'word' },
  ]) {
    const res = parseSaveFileJson(buildSaveFileJson(
      completedProfile as unknown as Record<string, unknown>,
      GAME_STORAGE_VERSION,
      { ...emptyProgress(), pendingExam: candidate as NonNullable<SaveFileProgress['pendingExam']> },
    ));
    assert.equal(res.ok, false, JSON.stringify(candidate));
  }
  const locked = parseSaveFileJson(buildSaveFileJson(
    { ...validProfile, xp: 0, currentTier: 1 } as unknown as Record<string, unknown>,
    GAME_STORAGE_VERSION,
    { ...emptyProgress(), pendingExam: { tier: 2, track: 'web', caseId: 'case-t2-02-lesprivat' } },
  ));
  assert.equal(locked.ok, false, 'A pending exam cannot exceed the saved tier');
});

test('Save file: imported completions backfill durable reward claims', () => {
  const record = practicalEvidence({
    theoryScore: 100,
    passed: true,
    passedAt: '2026-11-01T08:05:00.000Z',
    certificateId: 'KTK-1-EXCEL-TEST',
  });
  const res = parseSaveFileJson(JSON.stringify({
    ...validProfile,
    completedCaseIds: ['case-t1-01-warung'],
    examRecords: [record],
    xpClaims: {},
  }));
  assert.equal(res.ok, true);
  const claims = res.profile?.xpClaims as Record<string, string> | undefined;
  assert.equal(typeof claims?.['case:case-t1-01-warung'], 'string');
  assert.equal(typeof claims?.['exam:excel:1'], 'string');
});

test('Save file: suggested filename is sanitized and dated', () => {
  const name = suggestSaveFileName('Budi Pratama!', new Date('2026-11-03T00:00:00Z'));
  assert.equal(name, 'kantorku_progres_budi_pratama_2026-11-03.json');
});

test('Save file: kind constant is stable', () => {
  assert.equal(SAVE_FILE_KIND, 'save-game-progress');
});
