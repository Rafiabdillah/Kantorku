import { z } from 'zod';
import { SETTINGS_REGISTRY, SETTING_PRESETS } from './registry';
import { SettingDef, UserProfileMeta, PresetId, ClassAssignment } from './types';
import { sound } from '../../services/sound';

const SETTINGS_STORAGE_KEYS = [
  'kantorku_settings_v2',
  'kantorku_settings_by_profile_v2',
  'kantorku_profiles_v2',
  'kantorku_active_profile_id_v2',
  'kantorku_assignment_v2',
] as const;

export const SETTINGS_EXPORT_VERSION = '2.1.0';

type SettingsMap = Record<string, unknown>;
type SettingsByProfileId = Record<string, SettingsMap>;

type SettingsStorageKey = (typeof SETTINGS_STORAGE_KEYS)[number];
type SettingsStorageSnapshot = Record<SettingsStorageKey, string | null>;

export const settingsIdSchema = z
  .string()
  .min(1)
  .max(128)
  .regex(/^(?!(?:__proto__|prototype|constructor)$)[A-Za-z0-9][A-Za-z0-9._:-]*$/);

export const UserProfileSchema = z
  .object({
    id: settingsIdSchema,
    name: z.string().trim().min(1).max(100),
    avatar: settingsIdSchema,
    learningGoal: z.string().min(1).max(128),
    pinHash: z.string().max(512).optional(),
    createdAt: z.string().min(1).max(128),
    lastActive: z.string().min(1).max(128),
  })
  .strict();

export const ClassAssignmentSchema = z
  .object({
    code: settingsIdSchema,
    title: z.string().trim().min(1).max(200),
    teacherName: z.string().trim().min(1).max(200),
    deadline: z.string().min(1).max(128),
    lockedHints: z.boolean(),
    allowedLevels: z.array(settingsIdSchema).max(10_000),
    minPassingScore: z.number().finite().min(0).max(100),
  })
  .strict();

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validateSettingValue(def: SettingDef, value: unknown): string | null {
  switch (def.type) {
    case 'boolean':
      return typeof value === 'boolean' ? null : 'harus berupa boolean';
    case 'select': {
      const allowed = def.options?.some((option) => option.value === value) ?? false;
      return allowed ? null : 'harus salah satu pilihan yang tersedia';
    }
    case 'slider':
      if (typeof value !== 'number' || !Number.isFinite(value)) return 'harus berupa angka finite';
      if (typeof def.min === 'number' && value < def.min) return `tidak boleh kurang dari ${def.min}`;
      if (typeof def.max === 'number' && value > def.max) return `tidak boleh lebih dari ${def.max}`;
      return null;
    case 'text':
      return typeof value === 'string' && value.length <= 4096 ? null : 'harus berupa teks yang valid';
    case 'keybind':
      return typeof value === 'string' && value.trim().length > 0 && value.length <= 100
        ? null
        : 'harus berupa pintasan keyboard yang valid';
    case 'action':
      return typeof value === 'boolean' ? null : 'harus berupa boolean';
  }
}

/** Validate every recognized setting in a scope and discard unknown/unsafe keys. */
function sanitizeSettings(raw: unknown, scope?: SettingDef['scope']): SettingsMap {
  if (!isRecord(raw)) throw new Error('Data pengaturan bukan objek yang valid.');
  const sanitized: SettingsMap = {};
  for (const def of SETTINGS_REGISTRY) {
    if (scope && def.scope !== scope) continue;
    if (!Object.prototype.hasOwnProperty.call(raw, def.key)) continue;
    const value = raw[def.key];
    const problem = validateSettingValue(def, value);
    if (problem) throw new Error(`Pengaturan "${def.key}" ${problem}.`);
    sanitized[def.key] = value;
  }
  return sanitized;
}

function sanitizeProfileSettingsMap(
  raw: unknown,
  profiles: UserProfileMeta[],
  activeProfileId: string,
  legacySettings: SettingsMap = {}
): SettingsByProfileId {
  const supplied = new Map<string, SettingsMap>();
  if (raw !== undefined) {
    if (!isRecord(raw)) throw new Error('Pengaturan per profil bukan objek yang valid.');
    const profileIds = new Set(profiles.map((profile) => profile.id));
    for (const [profileId, value] of Object.entries(raw)) {
      if (!settingsIdSchema.safeParse(profileId).success || !profileIds.has(profileId)) {
        throw new Error('Pengaturan per profil memuat ID profil yang tidak dikenal.');
      }
      supplied.set(profileId, sanitizeSettings(value, 'profile'));
    }
  }

  return Object.fromEntries(profiles.map((profile) => {
    const identity = {
      profile_name: profile.name,
      profile_goal: profile.learningGoal,
      profile_avatar: profile.avatar,
      profile_pin_enabled: !!profile.pinHash,
    };
    const legacy = profile.id === activeProfileId ? sanitizeSettings(legacySettings, 'profile') : {};
    return [profile.id, {
      ...Object.fromEntries(SETTINGS_REGISTRY.filter((def) => def.scope === 'profile').map((def) => [def.key, def.default])),
      ...legacy,
      ...supplied.get(profile.id),
      ...identity,
    }];
  }));
}

export const SettingsExportSchema = z
  .object({
    version: z.string().min(1).max(64),
    exportedAt: z.string().min(1).max(128),
    activeProfile: UserProfileSchema,
    profiles: z.array(UserProfileSchema).min(1).max(5),
    // Kept for v2 compatibility; scoped maps are authoritative when present.
    settings: z.record(z.string(), z.unknown()),
    deviceSettings: z.record(z.string(), z.unknown()).optional(),
    settingsByProfileId: z.record(z.string(), z.unknown()).optional(),
    activeAssignment: ClassAssignmentSchema.nullable().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    const ids = new Set<string>();
    for (const profile of data.profiles) {
      if (ids.has(profile.id)) {
        ctx.addIssue({ code: 'custom', path: ['profiles'], message: 'ID profil harus unik.' });
      }
      ids.add(profile.id);
    }
    if (!ids.has(data.activeProfile.id)) {
      ctx.addIssue({
        code: 'custom',
        path: ['activeProfile'],
        message: 'Profil aktif harus terdapat dalam daftar profiles.',
      });
    }
    try {
      const legacySettings = sanitizeSettings(data.settings);
      if (data.deviceSettings !== undefined) sanitizeSettings(data.deviceSettings, 'device');
      if (data.settingsByProfileId !== undefined) {
        sanitizeProfileSettingsMap(data.settingsByProfileId, data.profiles, data.activeProfile.id, legacySettings);
      }
    } catch (error) {
      ctx.addIssue({
        code: 'custom',
        path: ['settings'],
        message: error instanceof Error ? error.message : 'Data pengaturan tidak valid.',
      });
    }
  });

export interface UndoEntry {
  key: string;
  previousValue: any;
  newValue: any;
  timestamp: number;
}

type SettingsListener = (settings: Record<string, any>) => void;
type UndoListener = (entry: UndoEntry | null) => void;

export class SettingsRepository {
  private settings: SettingsMap = {};
  private deviceSettings: SettingsMap = {};
  private settingsByProfileId: SettingsByProfileId = {};
  private profiles: UserProfileMeta[] = [];
  private activeProfileId: string = 'default-1';
  private activeAssignment: ClassAssignment | null = null;
  private undoEntry: UndoEntry | null = null;
  private undoTimer: any = null;
  private listeners: Set<SettingsListener> = new Set();
  private undoListeners: Set<UndoListener> = new Set();
  private broadcastChannel: BroadcastChannel | null = null;

  constructor() {
    this.initDefaults();
    this.loadFromStorage();
    this.initBroadcastChannel();
    this.initGameProfileListener();
    this.initBackgroundAudioListener();
    this.applyToDOM();
  }

  private initDefaults() {
    const now = new Date().toISOString();
    this.profiles = [
      {
        id: 'default-1',
        name: 'Karyawan Baru',
        avatar: 'player',
        learningGoal: 'magang_karir',
        createdAt: now,
        lastActive: now,
      },
    ];
    this.activeProfileId = 'default-1';
    this.activeAssignment = null;
    this.deviceSettings = this.getScopedDefaults('device');
    this.settingsByProfileId = sanitizeProfileSettingsMap(undefined, this.profiles, this.activeProfileId);
    this.settings = this.composeSettings(this.deviceSettings, this.settingsByProfileId, this.profiles[0]);
  }

  private getDefaultSettings(): SettingsMap {
    return Object.fromEntries(SETTINGS_REGISTRY.map((def) => [def.key, def.default]));
  }

  private getScopedDefaults(scope: SettingDef['scope']): SettingsMap {
    return Object.fromEntries(
      SETTINGS_REGISTRY.filter((def) => def.scope === scope).map((def) => [def.key, def.default])
    );
  }

  private getProfileSettings(profile: UserProfileMeta): SettingsMap {
    return {
      profile_name: profile.name,
      profile_goal: profile.learningGoal,
      profile_avatar: profile.avatar,
      profile_pin_enabled: !!profile.pinHash,
    };
  }

  private composeSettings(
    deviceSettings: SettingsMap,
    settingsByProfileId: SettingsByProfileId,
    profile: UserProfileMeta
  ): SettingsMap {
    return {
      ...this.getDefaultSettings(),
      ...deviceSettings,
      ...settingsByProfileId[profile.id],
      ...this.getProfileSettings(profile),
    };
  }

  /** Stage all five keys so corrupt data cannot partially mutate the repo. */
  private loadFromStorage() {
    if (typeof window === 'undefined') return;

    try {
      const storedSettings = localStorage.getItem('kantorku_settings_v2');
      const storedProfileSettings = localStorage.getItem('kantorku_settings_by_profile_v2');
      const storedProfiles = localStorage.getItem('kantorku_profiles_v2');
      const storedActiveId = localStorage.getItem('kantorku_active_profile_id_v2');
      const storedAssignment = localStorage.getItem('kantorku_assignment_v2');

      // v2 stored one flat map. Only device values remain global; profile values
      // are inherited by the active profile, never by the other local profiles.
      const legacySettings = storedSettings !== null ? sanitizeSettings(JSON.parse(storedSettings)) : {};
      let nextDeviceSettings = {
        ...this.getScopedDefaults('device'),
        ...sanitizeSettings(legacySettings, 'device'),
      };

      let nextProfiles = this.profiles.map((profile) => ({ ...profile }));
      if (storedProfiles !== null) {
        const checkedProfiles = z.array(UserProfileSchema).min(1).max(5).safeParse(JSON.parse(storedProfiles));
        if (!checkedProfiles.success) throw new Error('Daftar profil tersimpan tidak valid.');
        nextProfiles = checkedProfiles.data;
        if (new Set(nextProfiles.map((profile) => profile.id)).size !== nextProfiles.length) {
          throw new Error('ID profil tersimpan tidak unik.');
        }
      }

      let nextActiveProfileId = nextProfiles[0].id;
      if (storedActiveId !== null) {
        if (!nextProfiles.some((profile) => profile.id === storedActiveId)) {
          throw new Error('Profil aktif tersimpan tidak terdapat dalam daftar profil.');
        }
        nextActiveProfileId = storedActiveId;
      }

      let nextAssignment: ClassAssignment | null = null;
      if (storedAssignment !== null) {
        const checkedAssignment = ClassAssignmentSchema.nullable().safeParse(JSON.parse(storedAssignment));
        if (!checkedAssignment.success) throw new Error('Tugas kelas tersimpan tidak valid.');
        nextAssignment = checkedAssignment.data;
      }

      const nextSettingsByProfileId = sanitizeProfileSettingsMap(
        storedProfileSettings !== null ? JSON.parse(storedProfileSettings) : undefined,
        nextProfiles,
        nextActiveProfileId,
        legacySettings
      );
      nextSettingsByProfileId[nextActiveProfileId] = {
        ...nextSettingsByProfileId[nextActiveProfileId],
        classroom_mode_enabled: !!nextAssignment,
      };
      const activeProfile = nextProfiles.find((profile) => profile.id === nextActiveProfileId) ?? nextProfiles[0];
      const nextSettings = this.composeSettings(
        nextDeviceSettings,
        nextSettingsByProfileId,
        activeProfile
      );

      this.deviceSettings = nextDeviceSettings;
      this.settingsByProfileId = nextSettingsByProfileId;
      this.settings = nextSettings;
      this.profiles = nextProfiles;
      this.activeProfileId = nextActiveProfileId;
      this.activeAssignment = nextAssignment;
    } catch (e) {
      console.warn('Failed to load settings from localStorage, using defaults.', e);
    }
  }

  private captureStorage(): SettingsStorageSnapshot {
    return Object.fromEntries(
      SETTINGS_STORAGE_KEYS.map((key) => [key, localStorage.getItem(key)])
    ) as SettingsStorageSnapshot;
  }

  private restoreStorage(snapshot: SettingsStorageSnapshot): boolean {
    try {
      for (const key of SETTINGS_STORAGE_KEYS) {
        const previousValue = snapshot[key];
        if (previousValue === null) localStorage.removeItem(key);
        else localStorage.setItem(key, previousValue);
      }
      return true;
    } catch (rollbackError) {
      console.error('Failed to roll back settings storage', rollbackError);
      return false;
    }
  }

  /** Persist scoped state and restore the exact prior values if any write fails. */
  private persistState(
    deviceSettings: SettingsMap,
    settingsByProfileId: SettingsByProfileId,
    profiles: UserProfileMeta[],
    activeProfileId: string,
    activeAssignment: ClassAssignment | null
  ): boolean {
    if (typeof window === 'undefined') return true;

    let snapshot: SettingsStorageSnapshot | undefined;
    try {
      snapshot = this.captureStorage();
      localStorage.setItem('kantorku_settings_v2', JSON.stringify(deviceSettings));
      localStorage.setItem('kantorku_settings_by_profile_v2', JSON.stringify(settingsByProfileId));
      localStorage.setItem('kantorku_profiles_v2', JSON.stringify(profiles));
      localStorage.setItem('kantorku_active_profile_id_v2', activeProfileId);
      if (activeAssignment) {
        localStorage.setItem('kantorku_assignment_v2', JSON.stringify(activeAssignment));
      } else {
        localStorage.removeItem('kantorku_assignment_v2');
      }
      return true;
    } catch (e) {
      console.error('Failed to save settings to localStorage', e);
      if (snapshot) this.restoreStorage(snapshot);
      return false;
    }
  }

  public saveToStorage(): boolean {
    return this.persistState(
      this.deviceSettings,
      this.settingsByProfileId,
      this.profiles,
      this.activeProfileId,
      this.activeAssignment
    );
  }

  private initBroadcastChannel() {
    if (typeof window !== 'undefined' && 'BroadcastChannel' in window) {
      try {
        this.broadcastChannel = new BroadcastChannel('kantorku_settings_channel');
        this.broadcastChannel.onmessage = (event) => {
          if (event.data?.type !== 'SETTINGS_UPDATED') return;
          const { payload, profileId, scope } = event.data;
          if (!isRecord(payload) || (scope !== 'device' && scope !== 'profile')) return;
          if (scope === 'profile' && profileId !== this.activeProfileId) return;
          try {
            const changes = sanitizeSettings(payload, scope);
            if (scope === 'device') {
              this.deviceSettings = { ...this.deviceSettings, ...changes };
            } else {
              this.settingsByProfileId = {
                ...this.settingsByProfileId,
                [this.activeProfileId]: {
                  ...this.settingsByProfileId[this.activeProfileId],
                  ...changes,
                },
              };
            }
            this.settings = this.composeSettings(
              this.deviceSettings,
              this.settingsByProfileId,
              this.getActiveProfile()
            );
            this.applyToDOM();
            this.notifyListeners();
          } catch (err) {
            console.warn('Ignoring invalid broadcast settings', err);
          }
        };
      } catch (err) {
        console.warn('BroadcastChannel not available:', err);
      }
    }
  }

  private initGameProfileListener() {
    if (typeof window === 'undefined') return;
    window.addEventListener('kantorku:game-profile-updated', (event) => {
      const detail = (event as CustomEvent<{ name?: string; avatar?: string }>).detail;
      if (!detail?.name && !detail?.avatar) return;
      this.updateActiveProfile({
        ...(detail.name ? { name: detail.name } : {}),
        ...(detail.avatar ? { avatar: detail.avatar } : {}),
      });
    });
  }

  private initBackgroundAudioListener() {
    if (typeof document === 'undefined') return;
    document.addEventListener('visibilitychange', () => {
      const muteOnBg = this.get('audio_mute_on_background', true);
      if (muteOnBg) {
        if (document.hidden) {
          sound.setMuted(true);
        } else {
          // Restore user's explicit preference
          const sfx = this.get('audio_sfx_enabled', true);
          sound.setMuted(!sfx);
        }
      }
    });
  }

  // --- HASH & CRYPTO ---
  public async hashPin(pin: string): Promise<string> {
    if (typeof window === 'undefined' || !window.crypto || !window.crypto.subtle) {
      return btoa(`salt_${pin}`);
    }
    const encoder = new TextEncoder();
    const data = encoder.encode(`kantorku_salt_${pin}`);
    const hashBuffer = await window.crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
  }

  public async verifyPin(enteredPin: string, storedHash?: string): Promise<boolean> {
    if (!storedHash) return true;
    const computed = await this.hashPin(enteredPin);
    return computed === storedHash;
  }

  // --- GETTERS & SETTERS ---
  public getAll(): Record<string, any> {
    return { ...this.settings };
  }

  public get<T = any>(key: string, defaultValue?: T): T {
    if (this.settings[key] !== undefined) {
      return this.settings[key] as T;
    }
    const def = SETTINGS_REGISTRY.find((s) => s.key === key);
    return (def ? def.default : defaultValue) as T;
  }

  public isModifiedFromDefault(key: string): boolean {
    const def = SETTINGS_REGISTRY.find((s) => s.key === key);
    if (!def) return false;
    return JSON.stringify(this.settings[key]) !== JSON.stringify(def.default);
  }

  private replaceSettings(nextSettings: SettingsMap): boolean {
    const activeProfile = this.getActiveProfile();
    const nextDeviceSettings = sanitizeSettings(nextSettings, 'device');
    const nextSettingsByProfileId = {
      ...this.settingsByProfileId,
      [this.activeProfileId]: {
        ...this.settingsByProfileId[this.activeProfileId],
        ...sanitizeSettings(nextSettings, 'profile'),
        ...this.getProfileSettings(activeProfile),
      },
    };
    if (!this.persistState(
      nextDeviceSettings,
      nextSettingsByProfileId,
      this.profiles,
      this.activeProfileId,
      this.activeAssignment
    )) {
      return false;
    }
    this.deviceSettings = nextDeviceSettings;
    this.settingsByProfileId = nextSettingsByProfileId;
    this.settings = this.composeSettings(
      this.deviceSettings,
      this.settingsByProfileId,
      activeProfile
    );
    return true;
  }

  public set(key: string, value: any, recordUndo: boolean = true) {
    const def = SETTINGS_REGISTRY.find((setting) => setting.key === key);
    if (!def || validateSettingValue(def, value)) return;

    // Registry identity fields are backed by profile metadata, not a detached map.
    if (key === 'profile_name' || key === 'profile_goal') {
      const prev = this.settings[key];
      if (prev === value) return;
      this.updateActiveProfile(key === 'profile_name' ? { name: value } : { learningGoal: value });
      if (this.settings[key] === value && recordUndo) {
        this.setUndoEntry({ key, previousValue: prev, newValue: value, timestamp: Date.now() });
      }
      return;
    }
    if (key === 'profile_pin_enabled') return;

    const prev = this.settings[key];
    if (prev === value) return;
    if (!this.replaceSettings({ ...this.settings, [key]: value })) return;

    this.applyToDOM();
    this.notifyListeners();

    if (this.broadcastChannel) {
      this.broadcastChannel.postMessage({
        type: 'SETTINGS_UPDATED',
        profileId: this.activeProfileId,
        scope: def.scope,
        payload: { [key]: value },
      });
    }

    if (recordUndo) {
      this.setUndoEntry({
        key,
        previousValue: prev,
        newValue: value,
        timestamp: Date.now(),
      });
    }
  }

  public resetKey(key: string) {
    const def = SETTINGS_REGISTRY.find((s) => s.key === key);
    if (def) {
      this.set(key, def.default, true);
    }
  }

  public resetSection(sectionId: string) {
    const sectionSettings = SETTINGS_REGISTRY.filter((s) => s.section === sectionId);
    const nextSettings = { ...this.settings };
    for (const def of sectionSettings) {
      nextSettings[def.key] = def.default;
    }
    if (!this.replaceSettings(nextSettings)) return;
    this.applyToDOM();
    this.notifyListeners();
  }

  public applyPreset(presetId: PresetId) {
    const preset = SETTING_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;

    const nextSettings = { ...this.settings, ...preset.values };
    if (!this.replaceSettings(nextSettings)) return;
    this.applyToDOM();
    this.notifyListeners();
  }

  // --- UNDO BUFFER ---
  private setUndoEntry(entry: UndoEntry) {
    if (this.undoTimer) {
      clearTimeout(this.undoTimer);
    }
    this.undoEntry = entry;
    this.notifyUndoListeners();

    // 5 seconds window
    this.undoTimer = setTimeout(() => {
      this.undoEntry = null;
      this.notifyUndoListeners();
    }, 5000);
  }

  private clearUndo() {
    if (this.undoTimer) clearTimeout(this.undoTimer);
    this.undoTimer = null;
    this.undoEntry = null;
    this.notifyUndoListeners();
  }

  public undoLastChange(): boolean {
    if (!this.undoEntry) return false;
    const { key, previousValue } = this.undoEntry;
    this.set(key, previousValue, false);
    this.undoEntry = null;
    if (this.undoTimer) {
      clearTimeout(this.undoTimer);
    }
    this.notifyUndoListeners();
    return true;
  }

  public getUndoEntry(): UndoEntry | null {
    return this.undoEntry;
  }

  // --- MULTI-PROFILE (Max 5) ---
  private dispatchProfileChanged(detail: {
    profileId: string;
    reason: 'switch' | 'create' | 'delete' | 'update';
    deletedProfileId?: string;
    name?: string;
    avatar?: string;
  }) {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new CustomEvent('kantorku:profile-changed', { detail }));
  }

  public getProfiles(): UserProfileMeta[] {
    return [...this.profiles];
  }

  public getActiveProfile(): UserProfileMeta {
    return (
      this.profiles.find((p) => p.id === this.activeProfileId) ||
      this.profiles[0] || {
        id: 'default-1',
        name: 'Karyawan Baru',
        avatar: 'player',
        learningGoal: 'magang_karir',
        createdAt: new Date().toISOString(),
        lastActive: new Date().toISOString(),
      }
    );
  }

  public async switchProfile(
    profileId: string,
    enteredPin?: string
  ): Promise<{ success: boolean; error?: string }> {
    const target = this.profiles.find((p) => p.id === profileId);
    if (!target) {
      return { success: false, error: 'Profil tidak ditemukan.' };
    }

    if (target.pinHash) {
      if (!enteredPin) {
        return { success: false, error: 'Profil ini dilindungi PIN.' };
      }
      const valid = await this.verifyPin(enteredPin, target.pinHash);
      if (!valid) {
        return { success: false, error: 'PIN tidak sesuai. Akses ditolak.' };
      }
    }

    const nextProfiles = this.profiles.map((profile) =>
      profile.id === profileId ? { ...profile, lastActive: new Date().toISOString() } : { ...profile }
    );
    const nextTarget = nextProfiles.find((profile) => profile.id === profileId)!;
    const nextSettings = this.composeSettings(
      this.deviceSettings,
      this.settingsByProfileId,
      nextTarget
    );
    if (!this.persistState(
      this.deviceSettings,
      this.settingsByProfileId,
      nextProfiles,
      profileId,
      this.activeAssignment
    )) {
      return { success: false, error: 'Profil gagal disimpan. Perubahan dibatalkan.' };
    }

    this.activeProfileId = profileId;
    this.profiles = nextProfiles;
    this.settings = nextSettings;
    this.clearUndo();
    this.applyToDOM();
    this.notifyListeners();
    this.dispatchProfileChanged({ profileId, reason: 'switch', name: nextTarget.name, avatar: nextTarget.avatar });
    return { success: true };
  }

  public async createProfile(
    name: string,
    goal: string,
    avatar: string,
    pin?: string
  ): Promise<{ success: boolean; profile?: UserProfileMeta; error?: string }> {
    if (this.profiles.length >= 5) {
      return { success: false, error: 'Batas maksimal 5 profil lokal telah tercapai.' };
    }

    let pinHash: string | undefined = undefined;
    if (pin && pin.trim().length >= 4) {
      pinHash = await this.hashPin(pin.trim());
    }

    const now = new Date().toISOString();
    let profileId = `profile-${Date.now()}`;
    let idSuffix = 0;
    while (this.profiles.some((profile) => profile.id === profileId)) {
      idSuffix += 1;
      profileId = `profile-${Date.now()}-${idSuffix}`;
    }
    const newProfile: UserProfileMeta = {
      id: profileId,
      name: name.trim() || 'Rekan Kantor Baru',
      avatar: avatar || 'player',
      learningGoal: goal || 'magang_karir',
      pinHash,
      createdAt: now,
      lastActive: now,
    };

    const nextProfiles = [...this.profiles, newProfile];
    const nextSettingsByProfileId = sanitizeProfileSettingsMap(
      { ...this.settingsByProfileId, [newProfile.id]: this.getScopedDefaults('profile') },
      nextProfiles,
      newProfile.id
    );
    const nextSettings = this.composeSettings(
      this.deviceSettings,
      nextSettingsByProfileId,
      newProfile
    );
    if (!this.persistState(
      this.deviceSettings,
      nextSettingsByProfileId,
      nextProfiles,
      newProfile.id,
      this.activeAssignment
    )) {
      return { success: false, error: 'Profil gagal disimpan. Perubahan dibatalkan.' };
    }

    this.profiles = nextProfiles;
    this.activeProfileId = newProfile.id;
    this.settingsByProfileId = nextSettingsByProfileId;
    this.settings = nextSettings;
    this.clearUndo();
    this.applyToDOM();
    this.notifyListeners();
    this.dispatchProfileChanged({
      profileId: newProfile.id,
      reason: 'create',
      name: newProfile.name,
      avatar: newProfile.avatar,
    });
    return { success: true, profile: newProfile };
  }

  public updateActiveProfile(data: Partial<UserProfileMeta>) {
    const active = this.getActiveProfile();
    const checkedProfile = UserProfileSchema.safeParse({
      ...active,
      ...data,
      id: active.id,
      createdAt: active.createdAt,
      lastActive: new Date().toISOString(),
    });
    if (!checkedProfile.success) return;

    const updatedProfile = checkedProfile.data;
    const nextProfiles = this.profiles.map((profile) =>
      profile.id === active.id ? updatedProfile : { ...profile }
    );
    const nextSettingsByProfileId = {
      ...this.settingsByProfileId,
      [active.id]: {
        ...this.settingsByProfileId[active.id],
        ...this.getProfileSettings(updatedProfile),
      },
    };
    const nextSettings = this.composeSettings(
      this.deviceSettings,
      nextSettingsByProfileId,
      updatedProfile
    );
    if (!this.persistState(
      this.deviceSettings,
      nextSettingsByProfileId,
      nextProfiles,
      this.activeProfileId,
      this.activeAssignment
    )) return;
    this.profiles = nextProfiles;
    this.settingsByProfileId = nextSettingsByProfileId;
    this.settings = nextSettings;
    this.notifyListeners();
    if (updatedProfile.name !== active.name || updatedProfile.avatar !== active.avatar) {
      this.dispatchProfileChanged({
        profileId: active.id,
        reason: 'update',
        name: updatedProfile.name,
        avatar: updatedProfile.avatar,
      });
    }
  }

  public deleteProfile(profileId: string): boolean {
    if (this.profiles.length <= 1 || !this.profiles.some((profile) => profile.id === profileId)) {
      return false;
    }
    const nextProfiles = this.profiles.filter((profile) => profile.id !== profileId);
    const nextActiveProfileId = this.activeProfileId === profileId
      ? nextProfiles[0].id
      : this.activeProfileId;
    const nextActiveProfile = nextProfiles.find((profile) => profile.id === nextActiveProfileId)!;
    const nextSettingsByProfileId = { ...this.settingsByProfileId };
    delete nextSettingsByProfileId[profileId];
    const nextSettings = this.composeSettings(
      this.deviceSettings,
      nextSettingsByProfileId,
      nextActiveProfile
    );
    if (!this.persistState(
      this.deviceSettings,
      nextSettingsByProfileId,
      nextProfiles,
      nextActiveProfileId,
      this.activeAssignment
    )) {
      return false;
    }

    this.profiles = nextProfiles;
    this.activeProfileId = nextActiveProfileId;
    this.settingsByProfileId = nextSettingsByProfileId;
    this.settings = nextSettings;
    this.clearUndo();
    this.applyToDOM();
    this.notifyListeners();
    this.dispatchProfileChanged({
      profileId: nextActiveProfileId,
      reason: 'delete',
      deletedProfileId: profileId,
      name: nextActiveProfile.name,
      avatar: nextActiveProfile.avatar,
    });
    return true;
  }

  // --- CLASSROOM MODE ---
  public getAssignment(): ClassAssignment | null {
    return this.activeAssignment;
  }

  public setAssignment(assignment: ClassAssignment | null) {
    const checkedAssignment = ClassAssignmentSchema.nullable().safeParse(assignment);
    if (!checkedAssignment.success) return;

    const nextAssignment = checkedAssignment.data;
    const nextSettingsByProfileId = {
      ...this.settingsByProfileId,
      [this.activeProfileId]: {
        ...this.settingsByProfileId[this.activeProfileId],
        classroom_mode_enabled: !!nextAssignment,
      },
    };
    const nextSettings = this.composeSettings(
      this.deviceSettings,
      nextSettingsByProfileId,
      this.getActiveProfile()
    );
    if (!this.persistState(
      this.deviceSettings,
      nextSettingsByProfileId,
      this.profiles,
      this.activeProfileId,
      nextAssignment
    )) return;
    this.activeAssignment = nextAssignment;
    this.settingsByProfileId = nextSettingsByProfileId;
    this.settings = nextSettings;
    this.applyToDOM();
    this.notifyListeners();
  }

  // --- TIERED RESET ---
  public resetSettingsOnly() {
    const nextDeviceSettings = this.getScopedDefaults('device');
    const nextSettingsByProfileId = sanitizeProfileSettingsMap(
      Object.fromEntries(this.profiles.map((profile) => [profile.id, this.getScopedDefaults('profile')])),
      this.profiles,
      this.activeProfileId
    );
    const nextSettings = this.composeSettings(
      nextDeviceSettings,
      nextSettingsByProfileId,
      this.getActiveProfile()
    );
    if (!this.persistState(
      nextDeviceSettings,
      nextSettingsByProfileId,
      this.profiles,
      this.activeProfileId,
      null
    )) return;
    this.deviceSettings = nextDeviceSettings;
    this.settingsByProfileId = nextSettingsByProfileId;
    this.settings = nextSettings;
    this.activeAssignment = null;
    this.clearUndo();
    this.applyToDOM();
    this.notifyListeners();
  }

  public resetModuleProgress() {
    if (typeof window === 'undefined') return;
    window.dispatchEvent(new CustomEvent('kantorku:reset-progress'));
  }

  public fullWipe(confirmWord: string): boolean {
    if (confirmWord !== 'HAPUS' || typeof window === 'undefined') return false;

    let snapshot: SettingsStorageSnapshot | undefined;
    let learningSnapshot: Array<[string, string]> | undefined;
    try {
      snapshot = this.captureStorage();
      learningSnapshot = Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index))
        .filter((key): key is string =>
          key?.startsWith('kantorku_learning_progress_') === true
          || key?.startsWith('kantorku_game_storage_v1:corrupt:') === true
          || key?.startsWith('kantorku_game_storage_v1:unsupported:') === true
        )
        .map((key) => [key, localStorage.getItem(key) ?? '']);
      for (const key of SETTINGS_STORAGE_KEYS) localStorage.removeItem(key);
      for (const [key] of learningSnapshot) localStorage.removeItem(key);
    } catch (e) {
      console.error('Failed to remove KantorKu data', e);
      if (snapshot) this.restoreStorage(snapshot);
      if (learningSnapshot) {
        for (const [key, value] of learningSnapshot) {
          try { localStorage.setItem(key, value); } catch {}
        }
      }
      return false;
    }

    this.initDefaults();
    this.clearUndo();
    this.applyToDOM();
    this.notifyListeners();
    window.dispatchEvent(new CustomEvent('kantorku:full-wipe'));
    return true;
  }

  // --- EXPORT & IMPORT ---
  public exportSettingsJson(): string {
    const payload = {
      version: SETTINGS_EXPORT_VERSION,
      exportedAt: new Date().toISOString(),
      activeProfile: this.getActiveProfile(),
      profiles: this.profiles,
      settings: this.settings,
      deviceSettings: this.deviceSettings,
      settingsByProfileId: this.settingsByProfileId,
      activeAssignment: this.activeAssignment,
    };
    return JSON.stringify(payload, null, 2);
  }

  public importSettingsJson(jsonStr: string): { success: boolean; message: string } {
    try {
      const parsed = JSON.parse(jsonStr);
      const validated = SettingsExportSchema.safeParse(parsed);
      if (!validated.success) {
        return {
          success: false,
          message: 'Format data JSON tidak valid: ' + validated.error.issues.map((i) => i.message).join(', '),
        };
      }

      const data = validated.data;
      const activeProfile = data.profiles.find((profile) => profile.id === data.activeProfile.id)!;
      const nextAssignment = data.activeAssignment ?? null;
      const legacySettings = sanitizeSettings(data.settings);
      const nextDeviceSettings = {
        ...this.getScopedDefaults('device'),
        ...sanitizeSettings(legacySettings, 'device'),
        ...(data.deviceSettings !== undefined ? sanitizeSettings(data.deviceSettings, 'device') : {}),
      };
      const nextSettingsByProfileId = sanitizeProfileSettingsMap(
        data.settingsByProfileId,
        data.profiles,
        activeProfile.id,
        legacySettings
      );
      nextSettingsByProfileId[activeProfile.id] = {
        ...nextSettingsByProfileId[activeProfile.id],
        classroom_mode_enabled: !!nextAssignment,
      };
      const nextSettings = this.composeSettings(
        nextDeviceSettings,
        nextSettingsByProfileId,
        activeProfile
      );
      const nextProfiles = data.profiles.map((profile) => ({ ...profile }));

      // Persist staged values first. A failed write restores all five keys and leaves memory untouched.
      if (!this.persistState(
        nextDeviceSettings,
        nextSettingsByProfileId,
        nextProfiles,
        activeProfile.id,
        nextAssignment
      )) {
        return { success: false, message: 'Data gagal disimpan. Perubahan pemulihan dibatalkan.' };
      }

      this.deviceSettings = nextDeviceSettings;
      this.settingsByProfileId = nextSettingsByProfileId;
      this.settings = nextSettings;
      this.profiles = nextProfiles;
      this.activeProfileId = activeProfile.id;
      this.activeAssignment = nextAssignment;
      this.clearUndo();
      this.applyToDOM();
      this.notifyListeners();
      this.dispatchProfileChanged({
        profileId: activeProfile.id,
        reason: 'switch',
        name: activeProfile.name,
        avatar: activeProfile.avatar,
      });
      return { success: true, message: 'Data pengaturan dan profil berhasil dipulihkan!' };
    } catch (err: any) {
      return { success: false, message: 'Gagal membaca berkas JSON: ' + (err.message || 'Format tidak valid') };
    }
  }

  // --- DOM & STYLE APPLIER ---
  public applyToDOM() {
    if (typeof document === 'undefined') return;

    const root = document.documentElement;

    // Theme (Light / Dark / System)
    const theme = this.get<string>('appearance_theme', 'light');
    if (theme === 'dark') {
      root.classList.add('dark');
      root.setAttribute('data-theme', 'dark');
    } else if (theme === 'light') {
      root.classList.remove('dark');
      root.setAttribute('data-theme', 'light');
    } else {
      const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
      if (prefersDark) {
        root.classList.add('dark');
        root.setAttribute('data-theme', 'dark');
      } else {
        root.classList.remove('dark');
        root.setAttribute('data-theme', 'light');
      }
    }

    // Palette
    const palette = this.get('appearance_palette', 'emerald');
    root.setAttribute('data-palette', palette);

    // Density
    const density = this.get('appearance_density', 'comfortable');
    root.setAttribute('data-density', density);

    // Font size scaling
    const fontSize = this.get('appearance_font_size', 'medium');
    root.setAttribute('data-font-size', fontSize);

    // High contrast
    const highContrast = this.get('a11y_high_contrast', false);
    root.setAttribute('data-contrast', highContrast ? 'high' : 'normal');

    // Colorblind filter
    const colorblind = this.get('a11y_colorblind_filter', 'none');
    root.setAttribute('data-colorblind', colorblind);

    // Focus ring
    const focusRing = this.get('a11y_focus_ring', true);
    root.setAttribute('data-focus-ring', String(focusRing));

    // Cell font size variable
    const cellFontSize = this.get('excel_cell_font_size', 13);
    root.style.setProperty('--cell-font-size', `${cellFontSize}pt`);

    // Tab size variable
    const tabSize = this.get('code_tab_size', 2);
    root.style.setProperty('--code-tab-size', String(tabSize));

    // Sound service synchronization
    const sfx = this.get('audio_sfx_enabled', true);
    sound.setMuted(!sfx);
  }

  // --- REACT SUBSCRIPTION ---
  public subscribe(listener: SettingsListener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  public subscribeUndo(listener: UndoListener): () => void {
    this.undoListeners.add(listener);
    return () => this.undoListeners.delete(listener);
  }

  private notifyListeners() {
    for (const l of this.listeners) {
      try {
        l(this.settings);
      } catch (e) {
        console.error(e);
      }
    }
  }

  private notifyUndoListeners() {
    for (const l of this.undoListeners) {
      try {
        l(this.undoEntry);
      } catch (e) {
        console.error(e);
      }
    }
  }
}

export const settingsRepo = new SettingsRepository();
