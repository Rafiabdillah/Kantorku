import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { SETTING_SECTIONS, SETTINGS_REGISTRY, SETTING_PRESETS } from '../features/settings/registry';
import {
  settingsRepo,
  SettingsRepository,
  SettingsExportSchema,
  UserProfileSchema,
} from '../features/settings/settingsRepository';
import type { ClassAssignment } from '../features/settings/types';

const SETTINGS_KEYS = [
  'kantorku_settings_v2',
  'kantorku_settings_by_profile_v2',
  'kantorku_profiles_v2',
  'kantorku_active_profile_id_v2',
  'kantorku_assignment_v2',
] as const;

function installBrowser(t: TestContext, initial: Record<string, string> = {}) {
  const values = new Map<string, string>(Object.entries(initial));
  const control = { failSetKey: null as string | null, failRemoveKey: null as string | null };
  const storage: Storage = {
    get length() {
      return values.size;
    },
    clear: () => values.clear(),
    key: (index) => [...values.keys()][index] ?? null,
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => {
      if (control.failSetKey === key) {
        control.failSetKey = null;
        throw new Error('Simulated quota failure');
      }
      values.set(key, String(value));
    },
    removeItem: (key) => {
      if (control.failRemoveKey === key) {
        control.failRemoveKey = null;
        throw new Error('Simulated remove failure');
      }
      values.delete(key);
    },
  };

  let reloadCount = 0;
  const browser = new EventTarget() as EventTarget & {
    location: { reload: () => void };
    addEventListener: EventTarget['addEventListener'];
  };
  browser.location = { reload: () => { reloadCount += 1; } };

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

  return { values, storage, control, browser, get reloadCount() { return reloadCount; } };
}

function assignment(): ClassAssignment {
  return {
    code: 'CLASS-01',
    title: 'Tugas Excel',
    teacherName: 'Bu Guru',
    deadline: '2026-12-01',
    lockedHints: true,
    allowedLevels: ['level-excel-1'],
    minPassingScore: 75,
  };
}

test('Settings Registry: Exactly 16 standard categories are defined', () => {
  assert.equal(SETTING_SECTIONS.length, 16);
  const expectedSections = [
    'profile',
    'appearance',
    'audio',
    'locale',
    'learning',
    'story',
    'excel',
    'word',
    'code',
    'notification',
    'accessibility',
    'performance',
    'data',
    'classroom',
    'shortcuts',
    'advanced',
  ];

  for (const expected of expectedSections) {
    const found = SETTING_SECTIONS.find((s) => s.id === expected);
    assert.ok(found, `Section ${expected} must exist in SETTING_SECTIONS`);
    assert.ok(found.title.length > 0);
    assert.ok(found.description.length > 0);
  }
});

test('Settings Registry: Every section has at least one registered setting', () => {
  const registeredSections = new Set(SETTINGS_REGISTRY.map((s) => s.section));
  for (const sec of SETTING_SECTIONS) {
    assert.ok(
      registeredSections.has(sec.id),
      `Section "${sec.id}" must have at least one setting defined in SETTINGS_REGISTRY`
    );
  }
});

test('Settings Registry: All settings have valid definitions and unique keys', () => {
  const seenKeys = new Set<string>();

  for (const def of SETTINGS_REGISTRY) {
    assert.ok(!seenKeys.has(def.key), `Duplicate setting key: ${def.key}`);
    seenKeys.add(def.key);

    assert.ok(def.key.length > 0);
    assert.ok(def.label.length > 0);
    assert.ok(def.description.length > 0);
    assert.ok(['device', 'profile'].includes(def.scope));
    assert.ok(['boolean', 'select', 'slider', 'text', 'keybind', 'action'].includes(def.type));
    assert.notEqual(def.default, undefined);

    if (def.type === 'select') {
      assert.ok(Array.isArray(def.options) && def.options.length >= 2, `Select setting ${def.key} must have >= 2 options`);
    }
    if (def.type === 'slider') {
      assert.ok(typeof def.min === 'number' && typeof def.max === 'number' && def.min < def.max);
    }
  }
});

test('Settings Presets: All 4 presets contain valid registry keys', () => {
  assert.equal(SETTING_PRESETS.length, 4);
  const validKeys = new Set(SETTINGS_REGISTRY.map((s) => s.key));

  for (const preset of SETTING_PRESETS) {
    assert.ok(preset.title.length > 0);
    for (const [k, v] of Object.entries(preset.values)) {
      assert.ok(validKeys.has(k), `Preset "${preset.id}" refers to unknown key "${k}"`);
    }
  }
});

test('Settings Repository: Get, Set, and Default value retrieval', () => {
  const defaultTheme = settingsRepo.get('appearance_theme');
  assert.ok(['light', 'dark', 'system'].includes(defaultTheme));

  settingsRepo.set('appearance_theme', 'dark');
  assert.equal(settingsRepo.get('appearance_theme'), 'dark');

  settingsRepo.set('appearance_theme', 'light');
  assert.equal(settingsRepo.get('appearance_theme'), 'light');
});

test('Settings Repository: 1-Click Preset application', () => {
  settingsRepo.applyPreset('hemat_daya');
  assert.equal(settingsRepo.get('appearance_theme'), 'dark');
  assert.equal(settingsRepo.get('appearance_animations'), 'none');
  assert.equal(settingsRepo.get('perf_battery_saver'), true);

  settingsRepo.applyPreset('pemula_santai');
  assert.equal(settingsRepo.get('learning_timer_multiplier'), 2.0);
  assert.equal(settingsRepo.get('excel_autocomplete'), true);
});

test('Settings Repository: Undo last change within window', () => {
  const prevVal = settingsRepo.get('excel_separator');
  const targetVal = prevVal === 'semicolon' ? 'comma' : 'semicolon';

  settingsRepo.set('excel_separator', targetVal, true);
  assert.equal(settingsRepo.get('excel_separator'), targetVal);

  const undoSuccess = settingsRepo.undoLastChange();
  assert.equal(undoSuccess, true);
  assert.equal(settingsRepo.get('excel_separator'), prevVal);
});

test('Settings Repository: Export and Import schema validation', () => {
  const exported = settingsRepo.exportSettingsJson();
  assert.ok(typeof exported === 'string');

  const parsed = JSON.parse(exported);
  const validated = SettingsExportSchema.safeParse(parsed);
  assert.equal(validated.success, true);

  const importResult = settingsRepo.importSettingsJson(exported);
  assert.equal(importResult.success, true);
});

test('Settings Repository: PIN hashing and verification', async () => {
  const pin = '1234';
  const hash = await settingsRepo.hashPin(pin);
  assert.ok(typeof hash === 'string' && hash.length > 0);

  const valid = await settingsRepo.verifyPin('1234', hash);
  assert.equal(valid, true);

  const invalid = await settingsRepo.verifyPin('9999', hash);
  assert.equal(invalid, false);
});

test('Settings Repository: corrupt stored profiles do not partially apply valid settings', (t) => {
  const browser = installBrowser(t, {
    kantorku_settings_v2: JSON.stringify({ appearance_theme: 'dark' }),
    kantorku_profiles_v2: '{broken-json',
    kantorku_active_profile_id_v2: 'default-1',
  });
  t.mock.method(console, 'warn', () => {});

  const repo = new SettingsRepository();
  assert.equal(repo.get('appearance_theme'), 'light');
  assert.deepEqual(repo.getProfiles().map((profile) => profile.id), ['default-1']);
  assert.equal(browser.values.get('kantorku_settings_v2'), JSON.stringify({ appearance_theme: 'dark' }));
});

test('Settings Repository: invalid stored active profile rejects the whole staged load', (t) => {
  installBrowser(t, {
    kantorku_settings_v2: JSON.stringify({ appearance_theme: 'dark' }),
    kantorku_profiles_v2: JSON.stringify([{ ...settingsRepo.getActiveProfile(), id: 'profile-a' }]),
    kantorku_active_profile_id_v2: 'missing-profile',
  });
  t.mock.method(console, 'warn', () => {});

  const repo = new SettingsRepository();
  assert.equal(repo.get('appearance_theme'), 'light');
  assert.equal(repo.getActiveProfile().id, 'default-1');
});

test('Settings Repository: import rolls back all five keys and memory after a write failure', (t) => {
  const browser = installBrowser(t);
  t.mock.method(console, 'error', () => {});
  const repo = new SettingsRepository();
  repo.set('appearance_theme', 'light');
  repo.setAssignment(assignment());
  const beforeStorage = new Map(browser.values);
  const beforeSettings = repo.getAll();
  const beforeProfiles = repo.getProfiles();
  const beforeAssignment = repo.getAssignment();

  const profile = { ...repo.getActiveProfile(), id: 'profile-imported', name: 'Profil Impor' };
  const payload = JSON.stringify({
    ...JSON.parse(repo.exportSettingsJson()),
    activeProfile: profile,
    profiles: [profile],
    settings: { ...repo.getAll(), appearance_theme: 'dark' },
    deviceSettings: { ...JSON.parse(repo.exportSettingsJson()).deviceSettings, appearance_theme: 'dark' },
    activeAssignment: null,
  });
  browser.control.failSetKey = 'kantorku_active_profile_id_v2';

  const result = repo.importSettingsJson(payload);
  assert.equal(result.success, false);
  assert.deepEqual(browser.values, beforeStorage);
  assert.deepEqual(repo.getAll(), beforeSettings);
  assert.deepEqual(repo.getProfiles(), beforeProfiles);
  assert.equal(repo.getActiveProfile().id, beforeProfiles[0].id);
  assert.deepEqual(repo.getAssignment(), beforeAssignment);
});

test('Settings Repository: assignment removal failure also restores the prior assignment key', (t) => {
  const browser = installBrowser(t);
  t.mock.method(console, 'error', () => {});
  const repo = new SettingsRepository();
  repo.setAssignment(assignment());
  const beforeStorage = new Map(browser.values);
  const payload = JSON.stringify({
    ...JSON.parse(repo.exportSettingsJson()),
    settings: { ...repo.getAll(), classroom_mode_enabled: false },
    activeAssignment: null,
  });
  browser.control.failRemoveKey = 'kantorku_assignment_v2';

  assert.equal(repo.importSettingsJson(payload).success, false);
  assert.deepEqual(browser.values, beforeStorage);
  assert.deepEqual(repo.getAssignment(), assignment());
});

test('Settings Repository: null assignment clears an old assignment and classroom mode', (t) => {
  const browser = installBrowser(t);
  const repo = new SettingsRepository();
  repo.setAssignment(assignment());
  assert.equal(repo.get('classroom_mode_enabled'), true);

  const payload = JSON.stringify({
    ...JSON.parse(repo.exportSettingsJson()),
    settings: { ...repo.getAll(), classroom_mode_enabled: true },
    activeAssignment: null,
  });
  assert.equal(repo.importSettingsJson(payload).success, true);
  assert.equal(repo.getAssignment(), null);
  assert.equal(repo.get('classroom_mode_enabled'), false);
  assert.equal(browser.values.has('kantorku_assignment_v2'), false);
});

test('Settings Repository: import rejects an active profile outside profiles without writing', (t) => {
  const browser = installBrowser(t);
  const repo = new SettingsRepository();
  repo.saveToStorage();
  const beforeStorage = new Map(browser.values);
  const payload = JSON.parse(repo.exportSettingsJson());
  payload.activeProfile = { ...payload.activeProfile, id: 'not-in-profiles' };

  const result = repo.importSettingsJson(JSON.stringify(payload));
  assert.equal(result.success, false);
  assert.match(result.message, /Profil aktif/);
  assert.deepEqual(browser.values, beforeStorage);
});

test('Settings Repository: switch, create, and delete emit profile events after persistence', async (t) => {
  const browser = installBrowser(t);
  const repo = new SettingsRepository();
  const events: Array<{ detail: Record<string, unknown>; persistedActiveId: string | null }> = [];
  browser.browser.addEventListener('kantorku:profile-changed', (event) => {
    const detail = (event as CustomEvent).detail as Record<string, unknown>;
    events.push({ detail, persistedActiveId: browser.values.get('kantorku_active_profile_id_v2') ?? null });
  });

  const created = await repo.createProfile('Rekan Baru', 'naik_jabatan', 'player');
  assert.equal(created.success, true);
  assert.ok(created.profile);
  assert.deepEqual(events[0], {
    detail: { profileId: created.profile.id, reason: 'create', name: 'Rekan Baru', avatar: 'player' },
    persistedActiveId: created.profile.id,
  });

  const switched = await repo.switchProfile('default-1');
  assert.equal(switched.success, true);
  assert.deepEqual(events[1], {
    detail: { profileId: 'default-1', reason: 'switch', name: 'Karyawan Baru', avatar: 'player' },
    persistedActiveId: 'default-1',
  });

  assert.equal(repo.deleteProfile(created.profile.id), true);
  assert.deepEqual(events[2], {
    detail: { profileId: 'default-1', reason: 'delete', deletedProfileId: created.profile.id, name: 'Karyawan Baru', avatar: 'player' },
    persistedActiveId: 'default-1',
  });

  repo.updateActiveProfile({ name: 'Nama Diperbarui', avatar: 'player' });
  assert.deepEqual(events[3], {
    detail: { profileId: 'default-1', reason: 'update', name: 'Nama Diperbarui', avatar: 'player' },
    persistedActiveId: 'default-1',
  });
});

test('Settings Repository: failed profile persistence emits no event and keeps prior state', async (t) => {
  const browser = installBrowser(t);
  t.mock.method(console, 'error', () => {});
  const repo = new SettingsRepository();
  repo.saveToStorage();
  let eventCount = 0;
  browser.browser.addEventListener('kantorku:profile-changed', () => { eventCount += 1; });
  browser.control.failSetKey = 'kantorku_profiles_v2';

  const result = await repo.createProfile('Gagal Simpan', 'magang_karir', 'player');
  assert.equal(result.success, false);
  assert.equal(eventCount, 0);
  assert.equal(repo.getProfiles().length, 1);
  assert.equal(repo.getActiveProfile().id, 'default-1');
});

test('Settings Repository: profile values stay isolated while device values follow every profile', async (t) => {
  const browser = installBrowser(t);
  const repo = new SettingsRepository();
  repo.set('appearance_theme', 'dark');
  repo.set('profile_leaderboard_privacy', 'private');
  const created = await repo.createProfile('Rekan Baru', 'naik_jabatan', 'player');
  assert.ok(created.profile);

  assert.equal(repo.get('appearance_theme'), 'dark');
  assert.equal(repo.get('profile_leaderboard_privacy'), 'public');
  repo.set('appearance_theme', 'light');
  repo.set('profile_leaderboard_privacy', 'pseudonym');
  repo.setAssignment(assignment());
  repo.saveToStorage();
  assert.equal(browser.values.has('kantorku_assignment_v2'), true);

  assert.equal((await repo.switchProfile('default-1')).success, true);
  assert.equal(repo.get('appearance_theme'), 'light');
  assert.equal(repo.get('profile_leaderboard_privacy'), 'private');

  const exported = repo.exportSettingsJson();
  const restored = new SettingsRepository();
  assert.equal(restored.importSettingsJson(exported).success, true);
  assert.equal(restored.getActiveProfile().id, 'default-1');
  assert.equal(restored.get('profile_leaderboard_privacy'), 'private');
  assert.equal((await restored.switchProfile(created.profile.id)).success, true);
  assert.equal(restored.get('profile_leaderboard_privacy'), 'pseudonym');
  assert.equal(restored.get('appearance_theme'), 'light');
  assert.deepEqual(restored.getAssignment(), assignment());
});

test('Settings Repository: legacy flat settings migrate only to the active profile', (t) => {
  const first = { ...settingsRepo.getActiveProfile(), id: 'profile-a', name: 'Profil A' };
  const second = { ...settingsRepo.getActiveProfile(), id: 'profile-b', name: 'Profil B' };
  installBrowser(t, {
    kantorku_settings_v2: JSON.stringify({
      appearance_theme: 'dark',
      profile_leaderboard_privacy: 'private',
    }),
    kantorku_profiles_v2: JSON.stringify([first, second]),
    kantorku_active_profile_id_v2: 'profile-b',
  });

  const repo = new SettingsRepository();
  assert.equal(repo.get('appearance_theme'), 'dark');
  assert.equal(repo.get('profile_leaderboard_privacy'), 'private');
  assert.equal(repo.get('profile_name'), 'Profil B');

  return repo.switchProfile('profile-a').then((result) => {
    assert.equal(result.success, true);
    assert.equal(repo.get('appearance_theme'), 'dark');
    assert.equal(repo.get('profile_leaderboard_privacy'), 'public');
    assert.equal(repo.get('profile_name'), 'Profil A');
  });
});

test('Settings Repository: resetSettingsOnly clears assignment but preserves profiles', (t) => {
  installBrowser(t);
  const repo = new SettingsRepository();
  repo.set('appearance_theme', 'dark');
  repo.setAssignment(assignment());

  repo.resetSettingsOnly();
  assert.equal(repo.getAssignment(), null);
  assert.equal(repo.get('classroom_mode_enabled'), false);
  assert.equal(repo.get('appearance_theme'), 'light');
  assert.equal(repo.getProfiles().length, 1);
});

test('Settings Repository: progress reset and full wipe are event-driven and storage-scoped', (t) => {
  const browser = installBrowser(t);
  const repo = new SettingsRepository();
  repo.saveToStorage();
  browser.values.set('kantorku_game_storage_v1', 'game-data');
  browser.values.set('kantorku_sound_muted', 'false');
  browser.values.set('kantorku_learning_progress_v2', 'legacy-learning');
  browser.values.set('kantorku_learning_progress_v3:default-1', 'profile-learning');
  browser.values.set('kantorku_game_storage_v1:corrupt:1', 'corrupt-backup');
  browser.values.set('kantorku_game_storage_v1:unsupported:99:1', 'future-backup');
  browser.values.set('other_app_data', 'keep-me');
  let resetEvents = 0;
  let wipeEvents = 0;
  browser.browser.addEventListener('kantorku:reset-progress', () => { resetEvents += 1; });
  browser.browser.addEventListener('kantorku:full-wipe', () => { wipeEvents += 1; });

  const beforeReset = new Map(browser.values);
  repo.resetModuleProgress();
  assert.equal(resetEvents, 1);
  assert.deepEqual(browser.values, beforeReset);

  assert.equal(repo.fullWipe('SALAH'), false);
  assert.equal(wipeEvents, 0);
  assert.equal(repo.fullWipe('HAPUS'), true);
  assert.equal(wipeEvents, 1);
  for (const key of SETTINGS_KEYS) assert.equal(browser.values.has(key), false, key);
  assert.equal(browser.values.get('kantorku_game_storage_v1'), 'game-data');
  assert.equal(browser.values.get('kantorku_sound_muted'), 'false');
  assert.equal(browser.values.has('kantorku_learning_progress_v2'), false);
  assert.equal(browser.values.has('kantorku_learning_progress_v3:default-1'), false);
  assert.equal(browser.values.has('kantorku_game_storage_v1:corrupt:1'), false);
  assert.equal(browser.values.has('kantorku_game_storage_v1:unsupported:99:1'), false);
  assert.equal(browser.values.get('other_app_data'), 'keep-me');
  assert.equal(browser.reloadCount, 0);
});
