/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * KantorKu - Save file (progres game) validation & builder.
 * Only imports pure type/constant modules, so the store can import this without cycles.
 */

import { z } from 'zod';
import { CaseWorkState, ErrorLogItem, PendingExam, SheetGrid, TIERS, TierLevel } from '../types';
import { SETTINGS_REGISTRY } from '../features/settings/registry';
import { CASE_FILES } from '../content/caseFiles';

export const SAVE_FILE_KIND = 'save-game-progress';
export const GAME_STORAGE_VERSION = 3;

const MAX_COUNTER = 1_000_000_000;
const MAX_COLLECTION_SIZE = 10_000;
const MAX_TEXT_SIZE = 2_000_000;
const ID_PATTERN = /^(?!(?:__proto__|prototype|constructor)$)[A-Za-z0-9][A-Za-z0-9._:-]*$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MODULE_IDS = ['excel', 'word', 'coding', 'web'] as const;
const CHARACTER_IDS = ['sari', 'dimas', 'maya', 'intan', 'reza', 'hendra', 'nadia', 'klien'] as const;
const CASES_BY_ID = new Map(CASE_FILES.map((item) => [item.id, item]));

export interface SaveFileSummary {
  name: string;
  coins: number;
  tier: number;
  xp: number;
  exportedAt?: string;
}

/** Full transient/progress state which can accompany the mandatory profile. */
export interface SaveFileProgress {
  activeLevelId: string | null;
  activeSheet: SheetGrid;
  activeCode: string;
  activeWord: string;
  activeHtml: string;
  activeCss: string;
  missionFailCount: number;
  unlockedHintLevel: number;
  caseWorkByCaseId: Record<string, CaseWorkState>;
  errorNotebook: ErrorLogItem[];
  pendingExam?: PendingExam | null;
}

export interface SaveFileParseResult {
  ok: boolean;
  message: string;
  profile?: Record<string, unknown>;
  summary?: SaveFileSummary;
  progress?: SaveFileProgress;
}

const idSchema = z
  .string()
  .min(1)
  .max(128)
  .regex(ID_PATTERN, { message: 'ID harus berupa huruf/angka dan tidak boleh kosong.' });

const dateSchema = z
  .string()
  .regex(DATE_PATTERN, { message: 'Tanggal harus berformat YYYY-MM-DD.' });

const boundedIntegerSchema = (label: string, max = MAX_COUNTER) =>
  z
    .number()
    .int(`${label} harus berupa bilangan bulat.`)
    .min(0, `${label} tidak boleh negatif.`)
    .max(max, `${label} melebihi batas yang diizinkan.`);

const scoreSchema = z
  .number()
  .min(0, 'Nilai mastery/reputasi tidak boleh negatif.')
  .max(100, 'Nilai mastery/reputasi harus berada di antara 0 dan 100.');

const stringArraySchema = (label: string) =>
  z.array(idSchema, { error: `Kolom "${label}" harus berisi daftar ID yang valid.` }).max(MAX_COLLECTION_SIZE);

const legacySettingsSchema = z
  .record(
    idSchema,
    z.union([z.boolean(), z.string().max(4096), z.number().finite().min(-1e9).max(1e9), z.null()])
  )
  .superRefine((settings, ctx) => {
    for (const def of SETTINGS_REGISTRY) {
      if (!Object.prototype.hasOwnProperty.call(settings, def.key)) continue;
      const value = settings[def.key];
      const valid = def.type === 'boolean' || def.type === 'action'
        ? typeof value === 'boolean'
        : def.type === 'select'
          ? def.options?.some((option) => option.value === value) ?? false
          : def.type === 'slider'
            ? typeof value === 'number' && Number.isFinite(value)
              && (def.min === undefined || value >= def.min)
              && (def.max === undefined || value <= def.max)
            : def.type === 'keybind'
              ? typeof value === 'string' && value.trim().length > 0 && value.length <= 100
              : typeof value === 'string' && value.length <= 4096;
      if (!valid) {
        ctx.addIssue({ code: 'custom', path: [def.key], message: 'Nilai pengaturan tidak sesuai jenisnya.' });
      }
    }
  });

const masteryRecordSchema = z.record(idSchema, scoreSchema);
const tierSchema = z
  .number()
  .int('Tier karier harus berupa bilangan bulat.')
  .refine((value) => Object.prototype.hasOwnProperty.call(TIERS, value), {
    message: 'Tier karier pada berkas berada di luar jabatan yang dikenal (1-7).',
  });

const cellSchema = z
  .object({
    raw: z.string().max(100_000, 'Isi sel terlalu panjang.'),
    formatted: z.string().max(10_000).optional(),
    computed: z.union([z.string().max(10_000), z.number().finite().min(-1e15).max(1e15), z.boolean(), z.null()]).optional(),
    format: z.enum(['text', 'rupiah', 'percent', 'number', 'date']).optional(),
    isHeader: z.boolean().optional(),
    highlight: z.boolean().optional(),
  })
  .strict();

function isValidSheetAddress(address: string): boolean {
  const match = /^([A-Z]{1,3})([1-9]\d{0,6})$/.exec(address);
  if (!match) return false;
  let column = 0;
  for (const char of match[1]) column = column * 26 + char.charCodeAt(0) - 64;
  return column <= 16_384 && Number(match[2]) <= 1_048_576;
}

const sheetAddressSchema = z.string().refine(isValidSheetAddress, {
  message: 'Alamat sel berada di luar batas Excel (XFD1048576).',
});

const sheetSchema = z
  .record(sheetAddressSchema, cellSchema)
  .refine((sheet) => Object.keys(sheet).length <= MAX_COLLECTION_SIZE, {
    message: 'Jumlah sel pada berkas melebihi batas yang diizinkan.',
  });

const reviewSchema = z
  .object({
    skillId: idSchema,
    sourceId: idSchema,
    score: scoreSchema,
    readiness: scoreSchema,
    attempts: boundedIntegerSchema('Jumlah percobaan review'),
    lapses: boundedIntegerSchema('Jumlah lapses review'),
    intervalDays: boundedIntegerSchema('Interval review'),
    lastAttemptAt: z.string().min(1).max(128),
    dueAt: z.string().min(1).max(128),
    variantIndex: boundedIntegerSchema('Indeks varian review'),
  })
  .strict();

const examRecordSchema = z
  .object({
    id: idSchema,
    tier: tierSchema,
    track: z.enum(MODULE_IDS),
    practicalCaseId: idSchema,
    practicalPassed: z.boolean(),
    theoryScore: scoreSchema.optional(),
    passed: z.boolean(),
    attemptedAt: z.string().min(1).max(128),
    passedAt: z.string().min(1).max(128).optional(),
    certificateId: idSchema.optional(),
  })
  .strict();

const pendingExamSchema = z
  .object({ tier: tierSchema, track: z.enum(MODULE_IDS), caseId: idSchema })
  .strict();

const caseWorkSchema = z
  .object({
    sheet: sheetSchema,
    code: z.string().max(MAX_TEXT_SIZE),
    word: z.string().max(MAX_TEXT_SIZE),
    html: z.string().max(MAX_TEXT_SIZE),
    css: z.string().max(MAX_TEXT_SIZE),
    clarificationAnswers: z.record(idSchema, z.string().max(4096)),
    handoverNote: z.string().max(MAX_TEXT_SIZE),
    startedAt: z.number().finite().nonnegative(),
    deadlineAt: z.number().finite().nonnegative(),
    acceptedScopeChanges: z.array(z.string().max(4096)).max(MAX_COLLECTION_SIZE),
    completedAt: z.number().finite().nonnegative().optional(),
  })
  .strict();

const errorLogSchema = z
  .object({
    id: idSchema,
    levelId: idSchema,
    levelTitle: z.string().min(1).max(500),
    module: z.enum(MODULE_IDS),
    tier: tierSchema,
    userAttempt: z.string().max(MAX_TEXT_SIZE),
    mistakeDescription: z.string().max(MAX_TEXT_SIZE),
    explanation: z.string().max(MAX_TEXT_SIZE),
    timestamp: z.string().min(1).max(128),
    resolved: z.boolean(),
  })
  .strict();

/**
 * Known profile fields are validated and unknown fields are stripped. Optional fields remain
 * optional so legacy raw profiles continue to work and the store can apply its own migrations.
 */
const profileSchema = z.object({
  name: z.string().trim().min(1, 'Berkas tidak memuat nama pemain yang valid.').max(100),
  avatar: idSchema.optional(),
  xp: boundedIntegerSchema('Nilai XP'),
  coins: boundedIntegerSchema('Jumlah koin'),
  streakDays: boundedIntegerSchema('Jumlah hari streak').optional(),
  streakFreeze: boundedIntegerSchema('Jumlah pembeku streak').optional(),
  lastActiveDate: dateSchema.optional(),
  currentTier: tierSchema,
  moduleMastery: z
    .object({
      excel: scoreSchema.optional(),
      word: scoreSchema.optional(),
      coding: scoreSchema.optional(),
      web: scoreSchema.optional(),
    })
    .strict()
    .optional(),
  reputation: z.record(z.enum(CHARACTER_IDS), scoreSchema).optional(),
  domainMastery: masteryRecordSchema.optional(),
  skillMastery: masteryRecordSchema.optional(),
  targetRoleId: idSchema.optional(),
  completedLevelIds: stringArraySchema('completedLevelIds').optional(),
  completedCaseIds: stringArraySchema('completedCaseIds').optional(),
  levelStars: z.record(idSchema, z.number().int().min(1).max(3)).optional(),
  unlockedAchievements: stringArraySchema('unlockedAchievements').optional(),
  inventory: stringArraySchema('inventory').optional(),
  equipped: z
    .object({
      avatar: idSchema.optional(),
      desk: idSchema.optional(),
      decor: idSchema.optional(),
    })
    .strict()
    .optional(),
  soundEnabled: z.boolean().optional(),
  theme: z.enum(['light', 'dark', 'office-warm']).optional(),
  hasCompletedOnboarding: z.boolean().optional(),
  focusModule: z.enum(MODULE_IDS).optional(),
  settings: legacySettingsSchema.optional(),
  xpClaims: z.record(idSchema, dateSchema).optional(),
  reviewBySkillId: z.record(idSchema, reviewSchema).optional(),
  examRecords: z.array(examRecordSchema).max(MAX_COLLECTION_SIZE).optional(),
});

const progressSchema = z
  .object({
    activeLevelId: idSchema.nullable(),
    activeSheet: sheetSchema,
    activeCode: z.string().max(MAX_TEXT_SIZE),
    activeWord: z.string().max(MAX_TEXT_SIZE),
    activeHtml: z.string().max(MAX_TEXT_SIZE),
    activeCss: z.string().max(MAX_TEXT_SIZE),
    missionFailCount: boundedIntegerSchema('Jumlah kegagalan misi'),
    unlockedHintLevel: z.number().int().min(0).max(3, 'Level hint harus berada di antara 0 dan 3.'),
    caseWorkByCaseId: z.record(idSchema, caseWorkSchema),
    errorNotebook: z.array(errorLogSchema).max(MAX_COLLECTION_SIZE),
    pendingExam: pendingExamSchema.nullable().optional(),
  })
  .strict();

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function sanitizeKnownFields(
  value: unknown,
  schema: z.ZodObject,
): Record<string, unknown> {
  if (!isRecord(value) || containsUnsafeKey(value)) return {};
  const candidate = Object.fromEntries(
    Object.keys(schema.shape)
      .filter((key) => Object.prototype.hasOwnProperty.call(value, key))
      .map((key) => [key, value[key]]),
  );
  const checked = schema.safeParse(candidate);
  if (checked.success) return checked.data as Record<string, unknown>;

  const sanitized: Record<string, unknown> = {};
  for (const key of Object.keys(schema.shape)) {
    if (!Object.prototype.hasOwnProperty.call(candidate, key)) continue;
    const field = schema.shape[key].safeParse(candidate[key]);
    if (field.success) sanitized[key] = field.data;
  }
  return sanitized;
}

function tierForXp(xp: number): TierLevel {
  for (let tier = 7; tier >= 1; tier -= 1) {
    if (xp >= TIERS[tier as TierLevel].minXp) return tier as TierLevel;
  }
  return 1;
}

function isTimestamp(value: unknown): value is string {
  return typeof value === 'string' && Number.isFinite(Date.parse(value));
}

function profileConsistencyError(profile: Record<string, unknown>): string | null {
  if (typeof profile.xp === 'number' && typeof profile.currentTier === 'number') {
    if (profile.xp < TIERS[profile.currentTier as TierLevel]?.minXp) {
      return 'Tier karier tidak sesuai dengan XP yang tersimpan.';
    }
  }

  const currentTier = typeof profile.currentTier === 'number'
    ? profile.currentTier
    : typeof profile.xp === 'number' ? tierForXp(profile.xp) : 1;
  const records = Array.isArray(profile.examRecords) ? profile.examRecords as Record<string, unknown>[] : [];
  const completed = new Set(Array.isArray(profile.completedCaseIds) ? profile.completedCaseIds : []);
  const ids = new Set<string>();
  const certificates = new Set<string>();
  for (const record of records) {
    if (typeof record.id === 'string') {
      if (ids.has(record.id)) return 'Terdapat ID catatan ujian yang duplikat.';
      ids.add(record.id);
    }
    const caseItem = typeof record.practicalCaseId === 'string' ? CASES_BY_ID.get(record.practicalCaseId) : undefined;
    if (!caseItem || caseItem.tier !== record.tier || caseItem.module !== record.track) {
      return 'Bukti ujian praktik tidak cocok dengan tier, jalur, atau kasusnya.';
    }
    if (Number(record.tier) > currentTier) {
      return 'Bukti ujian praktik berada di atas tier pemain.';
    }
    if (!isTimestamp(record.attemptedAt)) return 'Tanggal percobaan ujian tidak valid.';
    if (record.practicalPassed === true && !completed.has(caseItem.id)) {
      return 'Bukti ujian praktik tidak memiliki kasus yang telah diselesaikan.';
    }
    if (record.theoryScore === undefined) {
      if (record.passed !== false || record.certificateId !== undefined || record.passedAt !== undefined) {
        return 'Catatan praktik tidak boleh memuat nilai teori atau sertifikat.';
      }
      continue;
    }
    if (record.practicalPassed !== true || !Number.isInteger(record.theoryScore)) {
      return 'Nilai teori tidak valid tanpa bukti praktik yang sah.';
    }
    const passed = Number(record.theoryScore) >= 80;
    if (record.passed !== passed) return 'Status kelulusan teori tidak sesuai dengan nilainya.';
    if (passed) {
      if (typeof record.certificateId !== 'string' || !isTimestamp(record.passedAt)) {
        return 'Hasil lulus tidak memiliki sertifikat atau tanggal kelulusan yang valid.';
      }
      if (certificates.has(record.certificateId)) return 'Terdapat ID sertifikat yang duplikat.';
      certificates.add(record.certificateId);
    } else if (record.certificateId !== undefined || record.passedAt !== undefined) {
      return 'Hasil tidak lulus tidak boleh memiliki sertifikat.';
    }
  }
  return null;
}

function canonicalizeProfile(profile: Record<string, unknown>): Record<string, unknown> {
  const next = { ...profile };
  if (typeof next.xp !== 'number' || !Number.isFinite(next.xp) || next.xp < 0) {
    delete next.currentTier;
  } else {
    if (next.currentTier === undefined) next.currentTier = tierForXp(next.xp);
    if (typeof next.currentTier === 'number') {
      next.currentTier = Math.max(next.currentTier, tierForXp(next.xp));
    }
  }
  const claims = { ...(isRecord(next.xpClaims) ? next.xpClaims as Record<string, string> : {}) };
  const date = new Date();
  const today = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  for (const caseId of Array.isArray(next.completedCaseIds) ? next.completedCaseIds : []) {
    if (typeof caseId === 'string') claims[`case:${caseId}`] ??= today;
  }
  for (const record of Array.isArray(next.examRecords) ? next.examRecords as Record<string, unknown>[] : []) {
    if (record.passed === true && typeof record.track === 'string' && typeof record.tier === 'number') {
      claims[`exam:${record.track}:${record.tier}`] ??= today;
    }
  }
  if (Object.keys(claims).length > 0 || Object.prototype.hasOwnProperty.call(next, 'xpClaims')) next.xpClaims = claims;
  return next;
}

function progressConsistencyError(progress: { pendingExam?: unknown }, currentTier?: number): string | null {
  const pending = progress.pendingExam;
  if (pending === undefined || pending === null) return null;
  if (!isRecord(pending)) return 'Data ujian praktik tertunda tidak valid.';
  const caseItem = typeof pending.caseId === 'string' ? CASES_BY_ID.get(pending.caseId) : undefined;
  if (!caseItem || caseItem.tier !== pending.tier || caseItem.module !== pending.track) {
    return 'Ujian praktik tertunda tidak cocok dengan kasusnya.';
  }
  if (typeof currentTier === 'number' && Number(pending.tier) > currentTier) {
    return 'Ujian praktik tertunda berada di atas tier pemain.';
  }
  return null;
}

export function sanitizePersistedProfile(value: unknown): Record<string, unknown> {
  const sanitized = canonicalizeProfile(sanitizeKnownFields(value, profileSchema.partial()));
  if (typeof sanitized.xp === 'number' && typeof sanitized.currentTier === 'number'
    && sanitized.xp < TIERS[sanitized.currentTier as TierLevel]?.minXp) {
    sanitized.currentTier = tierForXp(sanitized.xp);
  }
  const error = profileConsistencyError(sanitized);
  if (error) delete sanitized.examRecords;
  return sanitized;
}

export function sanitizePersistedProgress(value: unknown): Partial<SaveFileProgress> {
  const sanitized = sanitizeKnownFields(value, progressSchema.partial()) as Record<string, unknown>;
  if (progressConsistencyError(sanitized)) delete sanitized.pendingExam;
  return sanitized as Partial<SaveFileProgress>;
}

function firstIssueMessage(error: z.ZodError): string {
  const issue = error.issues[0];
  if (!issue) return 'Berkas progres tidak valid.';
  const labels: Record<string, string> = {
    name: 'nama',
    coins: 'koin',
    xp: 'XP',
    currentTier: 'Tier karier',
  };
  const path = issue.path.map((part) => labels[String(part)] ?? String(part)).join('.');
  return path ? `Data "${path}" tidak valid: ${issue.message}` : issue.message;
}

/** JSON keys which can alter an object's prototype are never safe to pass to the store. */
function containsUnsafeKey(value: unknown): boolean {
  const pending: unknown[] = [value];
  while (pending.length > 0) {
    const current = pending.pop();
    if (Array.isArray(current)) {
      for (const item of current) pending.push(item);
    } else if (isRecord(current)) {
      for (const [key, nested] of Object.entries(current)) {
        if (key === '__proto__' || key === 'prototype' || key === 'constructor') return true;
        pending.push(nested);
      }
    }
  }
  return false;
}

export function parseSaveFileJson(text: string): SaveFileParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { ok: false, message: 'Berkas bukan JSON yang valid.' };
  }

  if (containsUnsafeKey(parsed)) {
    return { ok: false, message: 'Berkas memuat kunci objek yang tidak aman.' };
  }

  let profileCandidate: unknown = parsed;
  let progressCandidate: unknown;
  let exportedAt: string | undefined;
  const wrapperLike = isRecord(parsed) && ['app', 'kind', 'storageVersion', 'progress'].some((key) =>
    Object.prototype.hasOwnProperty.call(parsed, key)
  );

  if (wrapperLike) {
    const wrapper = parsed as Record<string, unknown>;
    if (wrapper.app !== 'kantorku') {
      return { ok: false, message: 'Aplikasi pada pembungkus berkas tidak dikenali.' };
    }
    if (wrapper.kind !== SAVE_FILE_KIND) {
      return { ok: false, message: 'Jenis berkas progres tidak dikenali.' };
    }
    if (wrapper.storageVersion !== 2 && wrapper.storageVersion !== GAME_STORAGE_VERSION) {
      return { ok: false, message: 'Versi penyimpanan pada berkas tidak didukung.' };
    }
    if (wrapper.exportedAt !== undefined && typeof wrapper.exportedAt !== 'string') {
      return { ok: false, message: 'Tanggal ekspor pada berkas tidak valid.' };
    }
    exportedAt = wrapper.exportedAt as string | undefined;
    profileCandidate = wrapper.profile;
    progressCandidate = wrapper.progress;
  }

  const checkedProfile = profileSchema.safeParse(profileCandidate);
  if (!checkedProfile.success) {
    return { ok: false, message: firstIssueMessage(checkedProfile.error) };
  }

  let progress: SaveFileProgress | undefined;
  if (progressCandidate !== undefined) {
    const checkedProgress = progressSchema.safeParse(progressCandidate);
    if (!checkedProgress.success) {
      return { ok: false, message: firstIssueMessage(checkedProgress.error) };
    }
    progress = checkedProgress.data as SaveFileProgress;
  }

  const p = checkedProfile.data;
  // A save file always represents a game already in progress. Without this flag the autostart
  // boot path re-runs onboarding over the restored profile and wipes name, XP and tier.
  const restoredProfile = {
    ...canonicalizeProfile(p),
    hasCompletedOnboarding: true,
  } as Record<string, unknown>;
  const profileError = profileConsistencyError(restoredProfile);
  if (profileError) return { ok: false, message: profileError };
  const progressError = progress ? progressConsistencyError(progress, restoredProfile.currentTier as number) : null;
  if (progressError) return { ok: false, message: progressError };
  return {
    ok: true,
    message: 'Berkas progres valid.',
    profile: restoredProfile,
    summary: {
      name: restoredProfile.name as string,
      coins: restoredProfile.coins as number,
      tier: restoredProfile.currentTier as number,
      xp: restoredProfile.xp as number,
      exportedAt,
    },
    ...(progress ? { progress } : {}),
  };
}

export function buildSaveFileJson(
  profile: Record<string, unknown>,
  storageVersion: number = GAME_STORAGE_VERSION,
  progress?: SaveFileProgress
): string {
  return JSON.stringify(
    {
      app: 'kantorku',
      kind: SAVE_FILE_KIND,
      storageVersion,
      exportedAt: new Date().toISOString(),
      profile,
      ...(progress !== undefined ? { progress } : {}),
    },
    null,
    2
  );
}

export function suggestSaveFileName(name: string, date: Date = new Date()): string {
  const safe = name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'pemain';
  const d = date.toISOString().split('T')[0];
  return `kantorku_progres_${safe}_${d}.json`;
}
