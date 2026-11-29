import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import { PlayerProfile, CharacterId, ModuleType, TierLevel, InitialTierLevel, SpeedAttackReward, ErrorLogItem, SheetGrid, CellData, TIERS, CaseWorkState, PendingExam, ExamRecord, SkillReviewState } from '../types';
import { LEVELS } from '../content/levels';
import { CASE_FILES } from '../content/caseFiles';
import { sound } from '../services/sound';
import {
  parseSaveFileJson,
  buildSaveFileJson,
  sanitizePersistedProfile,
  sanitizePersistedProgress,
  GAME_STORAGE_VERSION,
} from '../services/saveFile';
import { ALL_SKILLS } from '../content/skills';
import { CaseEvaluation } from '../engine/evaluation';
import { evaluateCaseSubmission } from '../engine/caseSubmission';
import { scoreExamAnswers, type ExamAnswer } from '../content/examQuestions';
import { settingsIdSchema } from '../features/settings/settingsRepository';

export const APP_VIEWS = [
  'onboarding', 'office', 'learning', 'career-map', 'skills-map', 'mission', 'case-file',
  'zen', 'daily', 'speed', 'detective', 'mentor', 'exam', 'shop', 'achievements',
  'dictionary', 'portfolio', 'errors', 'duel', 'settings', 'about',
] as const;

export type AppView = typeof APP_VIEWS[number];

export function isAppView(value: unknown): value is AppView {
  return typeof value === 'string' && (APP_VIEWS as readonly string[]).includes(value);
}

/** Label tampilan untuk tombol "kembali ke X" saat meninggalkan misi atau kasus. */
export const VIEW_LABELS: Partial<Record<AppView, string>> = {
  office: 'Kantor',
  'career-map': 'Peta Karier',
  'case-file': 'Kasus Nyata',
  learning: 'Akademi Belajar',
  errors: 'Catatan Refleksi',
  'skills-map': 'Semesta Keterampilan',
};

export const REVIEW_INTERVALS_DAYS = [1, 3, 7, 14, 30] as const;
export const MASTERY_THRESHOLD = 70;

export function scheduleSkillReview(
  previous: SkillReviewState | undefined,
  skillId: string,
  sourceId: string,
  score: number,
  now = new Date()
): SkillReviewState {
  const safeScore = Math.max(0, Math.min(100, Math.round(Number.isFinite(score) ? score : 0)));
  const passed = safeScore >= MASTERY_THRESHOLD;
  const previousIntervalIndex = previous?.intervalDays
    ? REVIEW_INTERVALS_DAYS.indexOf(previous.intervalDays as typeof REVIEW_INTERVALS_DAYS[number])
    : -1;
  const isNewReviewDay = !previous || localDateKey(now) !== localDateKey(new Date(previous.lastAttemptAt));
  const intervalIndex = passed
    ? Math.min(REVIEW_INTERVALS_DAYS.length - 1, isNewReviewDay ? previousIntervalIndex + 1 : Math.max(0, previousIntervalIndex))
    : 0;
  const intervalDays = REVIEW_INTERVALS_DAYS[Math.max(0, intervalIndex)];
  const dueAt = new Date(now.getTime() + intervalDays * 86400000).toISOString();
  return {
    skillId,
    sourceId,
    score: safeScore,
    readiness: safeScore,
    attempts: (previous?.attempts ?? 0) + 1,
    lapses: (previous?.lapses ?? 0) + (previous && !passed ? 1 : 0),
    intervalDays,
    lastAttemptAt: now.toISOString(),
    dueAt,
    variantIndex: (previous?.variantIndex ?? 0) + 1,
  };
}

export function currentSkillReadiness(review: SkillReviewState | undefined, now = new Date()): number {
  if (!review) return 0;
  const dueAt = Date.parse(review.dueAt);
  if (!Number.isFinite(dueAt)) return Math.max(0, Math.min(100, Math.round(review.readiness)));
  const overdueDays = Math.max(0, (now.getTime() - dueAt) / 86400000);
  return Math.max(0, Math.round(review.readiness - overdueDays * 5));
}

export function missingSkillPrerequisites(
  profile: Pick<PlayerProfile, 'skillMastery' | 'reviewBySkillId'>,
  skillIds: string[] = [],
  now = new Date()
): string[] {
  return skillIds.filter((skillId) => {
    const best = profile.skillMastery?.[skillId] ?? 0;
    const readiness = currentSkillReadiness(profile.reviewBySkillId?.[skillId], now);
    return best < MASTERY_THRESHOLD || readiness < MASTERY_THRESHOLD;
  });
}

/** Misi terbuka bila tier, prasyarat kompetensi, atau riwayat penyelesaian memenuhi syarat. */
export function isLevelUnlocked(
  profile: Pick<PlayerProfile, 'currentTier' | 'completedLevelIds' | 'skillMastery' | 'reviewBySkillId'>,
  level: { id: string; tier: TierLevel; module: ModuleType; prerequisiteSkills?: string[] },
): boolean {
  if (profile.completedLevelIds.includes(level.id)) return true;
  if (level.tier <= profile.currentTier && missingSkillPrerequisites(profile, level.prerequisiteSkills).length === 0) return true;
  return LEVELS.find((l) => l.module === level.module)?.id === level.id;
}

/** Kasus terbuka bila tier dan kompetensi yang dirujuknya sudah dikuasai. */
export function isCaseUnlocked(
  profile: Pick<PlayerProfile, 'currentTier' | 'completedCaseIds' | 'skillMastery' | 'reviewBySkillId'>,
  caseItem: { tier: TierLevel; requires?: string[] },
): boolean {
  if (profile.completedCaseIds?.includes((caseItem as { id?: string }).id ?? '')) return true;
  const skillRequirements = (caseItem.requires ?? []).filter((id) => ALL_SKILLS.some((skill) => skill.id === id));
  return caseItem.tier <= profile.currentTier && missingSkillPrerequisites(profile, skillRequirements).length === 0;
}

export interface NavigationOptions {
  history?: 'push' | 'replace' | 'none';
  silent?: boolean;
}

function syncViewUrl(
  view: AppView,
  state: Pick<GameState, 'activeLevelId' | 'activeCaseId'>,
  mode: 'push' | 'replace' | 'none'
): void {
  if (mode === 'none' || typeof window === 'undefined') return;
  const url = new URL(window.location.href);
  url.searchParams.delete('view');
  url.searchParams.delete('level');
  url.searchParams.delete('case');
  if (view !== 'office') url.searchParams.set('view', view);
  if (view === 'mission' && state.activeLevelId) url.searchParams.set('level', state.activeLevelId);
  if (view === 'case-file' && state.activeCaseId) url.searchParams.set('case', state.activeCaseId);
  const next = `${url.pathname}${url.search}${url.hash}`;
  const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (next === current) return;
  if (mode === 'replace') window.history.replaceState({ kantorkuView: view }, '', next);
  else window.history.pushState({ kantorkuView: view }, '', next);
}

export interface RewardNotice {
  xp: number;
  coins: number;
  /** true bila ini pertama kali tugas diselesaikan (hadiah penuh). */
  firstClear: boolean;
  /** Tier baru bila hadiah ini menaikkan tier, selain itu null. */
  tierUp: TierLevel | null;
}

export interface CaseWorkContext {
  profileId: string;
  startedAt: number;
}

export interface CaseCompletionResult {
  evaluation: CaseEvaluation;
  rewarded: boolean;
  tierUp: TierLevel | null;
}

export interface MissionResultContext {
  profileId: string;
  levelId: string;
  code: string;
}

export interface ProfileProgress {
  profile: PlayerProfile;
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
  pendingExam: PendingExam | null;
}

export function getMeasuredCaseScore(evaluation: CaseEvaluation | null | undefined): number | null {
  if (!evaluation || !Array.isArray(evaluation.blockers) || evaluation.blockers.length > 0) return null;
  if (!evaluation.rubric || evaluation.rubric.correctness !== 100) return null;
  const measured = Object.values(evaluation.rubric).filter((score): score is number => score !== null);
  if (measured.length === 0 || measured.some((score) => !Number.isFinite(score) || score < 0 || score > 100)) return null;
  return Math.round(measured.reduce((sum, score) => sum + score, 0) / measured.length);
}

function emptyCaseWork(caseId: string): CaseWorkState {
  const caseItem = CASE_FILES.find((item) => item.id === caseId);
  const now = Date.now();
  return {
    sheet: caseItem?.initialData.excel ? JSON.parse(JSON.stringify(caseItem.initialData.excel)) : {},
    code: caseItem?.initialData.code || '',
    word: caseItem?.initialData.word || '',
    html: caseItem?.initialData.html || '',
    css: caseItem?.initialData.css || '',
    clarificationAnswers: {},
    handoverNote: '',
    startedAt: now,
    deadlineAt: now + (caseItem?.deadlineHours ?? 24) * 3600000,
    acceptedScopeChanges: [],
  };
}

export function createProfileProgress(profile: PlayerProfile = initialProfile): ProfileProgress {
  return {
    profile: JSON.parse(JSON.stringify(profile)) as PlayerProfile,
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
    pendingExam: null,
  };
}

interface GameState extends ProfileProgress {
  activeProfileId: string;
  progressByProfileId: Record<string, ProfileProgress>;
  // Navigation
  currentView: AppView;
  setView: (view: AppView, options?: NavigationOptions) => void;
  /** Tempat kembali saat misi atau kasus ditutup: tier Peta Karier, ruang Kantor, atau katalog Kasus Nyata, tergantung dari mana ia dibuka. */
  returnView: AppView;

  // Active Lesson Context (Deep linking from mission or career map)
  activeLearningLessonId: string | null;
  openLessonView: (lessonId?: string, options?: NavigationOptions) => void;

  // Semesta Keterampilan & Jalur Peran
  setTargetRoleId: (roleId: string) => void;
  updateSkillMastery: (skillId: string, score: number) => void;
  updateDomainMastery: (domainId: string, score: number) => void;

  // Profile
  profile: PlayerProfile;
  setProfileName: (name: string) => void;
  setProfileAvatar: (avatar: string) => void;
  addXp: (amount: number) => void;
  /** Beri XP/koin hanya sekali per kunci (mis. `case:abc`, `daily:2026-11-04`). Mengembalikan hadiah yang benar-benar diberikan. */
  awardOnce: (key: string, xp: number, coins?: number) => SpeedAttackReward;
  /** Klaim hadiah Mode Kilat dengan batas harian dan satu kali klaim per tanggal lokal. */
  claimSpeedAttackReward: (score: number) => SpeedAttackReward;
  /** Nyalakan jabatan ke level yang sesuai XP. Profil lama (<= v1.1.5) menambah XP tanpa menaikkan tier. */
  syncTierFromXp: () => void;
  /** Hadiah terakhir (untuk toast/modal) dan notifikasi naik tier. */
  lastReward: RewardNotice | null;
  lockNotice: string | null;
  clearLockNotice: () => void;
  clearReward: () => void;
  addCoins: (amount: number) => void;
  spendCoins: (amount: number) => boolean;
  completeOnboarding: (
    name: string,
    avatar: string,
    startTier: InitialTierLevel,
    focusModule?: ModuleType
  ) => void;
  updateReputation: (char: CharacterId, delta: number) => void;
  checkStreak: () => void;
  recordLessonStreak: (lessonId: string) => void;
  buyStreakFreeze: () => boolean;

  // Active Mission
  activeLevelId: string | null;
  activeSheet: SheetGrid;
  activeCode: string;
  activeWord: string;
  activeHtml: string;
  activeCss: string;
  missionFailCount: number;
  unlockedHintLevel: number; // 0, 1, 2, 3
  startMission: (levelId: string, options?: { force?: boolean } & NavigationOptions) => boolean;
  setCell: (address: string, data: Partial<CellData>) => void;
  setCode: (code: string) => void;
  setWord: (content: string) => void;
  setHtml: (html: string) => void;
  setCss: (css: string) => void;
  unlockHint: () => boolean;
  recordMissionSuccess: (levelId: string, stars: number, xp: number, coins: number, context?: MissionResultContext) => RewardNotice | null;
  recordMissionFail: (mistakeText: string, context?: MissionResultContext) => void;

  // Real Case File
  activeCaseId: string | null;
  caseWorkByCaseId: Record<string, CaseWorkState>;
  startCaseFile: (caseId: string, options?: { force?: boolean } & NavigationOptions) => boolean;
  updateCaseWork: (caseId: string, patch: Partial<CaseWorkState>, context?: CaseWorkContext) => void;
  resetCaseWork: (caseId: string) => void;
  completeCaseWork: (caseId: string) => Promise<CaseCompletionResult | null>;
  closeCaseFile: () => void;

  // Competency evidence and reviews
  recordSkillReview: (skillId: string, sourceId: string, score: number) => void;
  pendingExam: PendingExam | null;
  startPracticalExam: (tier: TierLevel, track: ModuleType) => boolean;
  completePracticalExam: (caseId: string) => Promise<CaseCompletionResult | null>;
  recordTheoryExam: (tier: TierLevel, track: ModuleType, caseId: string, answers: ExamAnswer[]) => ExamRecord | null;

  // Error Notebook
  errorNotebook: ErrorLogItem[];
  addErrorLog: (err: Omit<ErrorLogItem, 'id' | 'timestamp' | 'resolved'>) => void;
  resolveErrorLog: (id: string) => void;

  // Shop & Inventory
  buyCosmetic: (itemId: string, cost: number, category: 'avatar' | 'desk' | 'decor') => boolean;
  equipCosmetic: (category: 'avatar' | 'desk' | 'decor', itemId: string) => void;

  // Data persistence & export
  resetProgress: () => void;
  exportProgressJson: () => string;
  importProgressJson: (json: string) => boolean;
}

function sanitizeProfileProgress(value: unknown): ProfileProgress {
  const source = value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {};
  const profile = migrateLegacyProfile(source.profile);
  const progress = sanitizePersistedProgress(source);
  if (progress.pendingExam && progress.pendingExam.tier > profile.currentTier) delete progress.pendingExam;
  return {
    ...createProfileProgress(profile),
    ...progress,
    profile,
  };
}

function progressSnapshot(state: GameState): ProfileProgress {
  return {
    profile: state.profile,
    activeLevelId: state.activeLevelId,
    activeSheet: state.activeSheet,
    activeCode: state.activeCode,
    activeWord: state.activeWord,
    activeHtml: state.activeHtml,
    activeCss: state.activeCss,
    missionFailCount: state.missionFailCount,
    unlockedHintLevel: state.unlockedHintLevel,
    caseWorkByCaseId: state.caseWorkByCaseId,
    errorNotebook: state.errorNotebook,
    pendingExam: state.pendingExam,
  };
}

/**
 * Total XP required to reach each career tier, derived from TIERS so the
 * XP progress bar and tier advancement can never diverge.
 */
export const TIER_XP_THRESHOLDS: Record<number, number> = Object.fromEntries(
  ([2, 3, 4, 5, 6, 7] as TierLevel[]).map((t) => [t, TIERS[t].minXp])
);

export function getTierForXp(xp: number): TierLevel {
  let tier: TierLevel = 1;
  for (const t of [2, 3, 4, 5, 6, 7] as TierLevel[]) {
    if (xp >= TIER_XP_THRESHOLDS[t]) tier = t;
  }
  return tier;
}

/** Tanggal lokal (YYYY-MM-DD). toISOString() memakai UTC sehingga "hari baru" di WIB mulai pukul 07.00. */
export function localDateKey(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

/** Batas hadiah Mode Kilat. Satu klaim per hari membuat total harian tidak mungkin melampaui nilai ini. */
export const SPEED_ATTACK_DAILY_REWARD_CAP = { xp: 50, coins: 25 } as const;

/** Ubah skor latihan menjadi hadiah belajar yang kecil; skor combo tidak lagi menjadi XP/koin langsung. */
export function calculateSpeedAttackReward(score: number): Omit<SpeedAttackReward, 'granted'> {
  const safeScore = Number.isFinite(score) ? Math.max(0, score) : 0;
  return {
    xp: Math.min(SPEED_ATTACK_DAILY_REWARD_CAP.xp, Math.round(safeScore / 100)),
    coins: Math.min(SPEED_ATTACK_DAILY_REWARD_CAP.coins, Math.round(safeScore / 200)),
  };
}

export const MAX_INITIAL_PLACEMENT_TIER = 2 as const;

/** Pembatas defensif di store: onboarding tidak boleh memberikan Staf/Senior ke atas. */
export function capInitialPlacementTier(tier: TierLevel): InitialTierLevel {
  if (!Number.isInteger(tier) || tier < 1) return 1;
  return tier === 1 ? 1 : MAX_INITIAL_PLACEMENT_TIER;
}

/** Hasil penempatan hanya dapat Magang atau Staf Junior; tier lanjutan harus diperoleh melalui XP. */
export function getPlacementTier(correct: number, total: number): InitialTierLevel {
  if (!Number.isFinite(correct) || !Number.isFinite(total) || total <= 0) return 1;
  const scoreRatio = Math.min(1, Math.max(0, correct / total));
  return scoreRatio >= 0.3 ? MAX_INITIAL_PLACEMENT_TIER : 1;
}

/** Selisih hari kalender antara dua kunci tanggal lokal (tahan terhadap pergantian DST). */
export function dayDiff(fromKey: string, toKey: string): number {
  const [fy, fm, fd] = fromKey.split('-').map(Number);
  const [ty, tm, td] = toKey.split('-').map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86400000);
}

/** Tambah XP dan promosikan tier jika melewati ambang. Tier tidak pernah turun. */
export function grantXp(profile: PlayerProfile, amount: number): PlayerProfile {
  const gain = Math.max(0, Math.round(Number.isFinite(amount) ? amount : 0));
  const xp = profile.xp + gain;
  const currentTier = Math.max(profile.currentTier, getTierForXp(xp)) as TierLevel;
  return { ...profile, xp, currentTier };
}

export const initialProfile: PlayerProfile = {
  name: 'Karyawan Baru',
  avatar: 'player',
  xp: 0,
  coins: 100,
  streakDays: 1,
  streakFreeze: 1,
  lastActiveDate: localDateKey(),
  xpClaims: {},
  currentTier: 1,
  moduleMastery: {
    excel: 10,
    word: 10,
    coding: 5,
    web: 5,
  },
  domainMastery: {
    D1: 10,
    D2: 10,
    D5: 5,
    D12: 0,
  },
  skillMastery: {},
  targetRoleId: 'admin-perkantoran',
  reputation: {
    sari: 50,
    dimas: 60,
    maya: 55,
    intan: 50,
    reza: 45,
    hendra: 40,
    nadia: 50,
    klien: 50,
  },
  completedLevelIds: [],
  levelStars: {},
  unlockedAchievements: ['ach-01'],
  inventory: ['desk-kayu', 'decor-kaktus', 'avatar-magang'],
  equipped: {
    avatar: 'player',
    desk: 'desk-kayu',
    decor: 'decor-kaktus',
  },
  soundEnabled: true,
  theme: 'office-warm',
  hasCompletedOnboarding: false,
};

export const DOMAIN_SKILL_MAP: Record<string, string[]> = Object.fromEntries(
  [...new Set(ALL_SKILLS.map((skill) => skill.domain))].map((domainId) => [
    domainId,
    ALL_SKILLS.filter((skill) => skill.domain === domainId).map((skill) => skill.id),
  ])
);

/**
 * Formula F2.4:
 * masteryDomain = rata-rata skor-terbaik skill di domain tersebut (skill yang belum dicoba = 0).
 */
export function calculateDomainMasteryFromSkills(
  domainId: string,
  skillMastery: Record<string, number> = {}
): number {
  const skills = DOMAIN_SKILL_MAP[domainId];
  if (!skills || skills.length === 0) return 0;
  const total = skills.reduce((sum, sId) => sum + (skillMastery[sId] || 0), 0);
  return Math.round(total / skills.length);
}

/**
 * Migration function to upgrade legacy storage profiles safely
 * Preserves all existing player progress, achievements, and items
 */
export function migrateLegacyProfile(raw: any): PlayerProfile {
  raw = sanitizePersistedProfile(raw);
  if (!raw || typeof raw !== 'object') {
    return { ...initialProfile };
  }
  const legacyMastery = raw.moduleMastery || { excel: 10, word: 10, coding: 5, web: 5 };
  const existingDomainMastery = raw.domainMastery || {};
  const existingSkillMastery = raw.skillMastery || {};

  const migratedDomainMastery: Record<string, number> = {
    D1: existingDomainMastery.D1 ?? (legacyMastery.excel || 0),
    D2: existingDomainMastery.D2 ?? (legacyMastery.word || 0),
    D5: existingDomainMastery.D5 ?? Math.round(((legacyMastery.coding || 0) + (legacyMastery.web || 0)) / 2),
    D12: existingDomainMastery.D12 ?? 0,
    ...existingDomainMastery,
  };

  return {
    ...initialProfile,
    ...raw,
    moduleMastery: {
      ...initialProfile.moduleMastery,
      ...raw.moduleMastery,
    },
    domainMastery: migratedDomainMastery,
    skillMastery: existingSkillMastery,
    xpClaims: { ...(raw.xpClaims && typeof raw.xpClaims === 'object' ? raw.xpClaims : {}) },
    targetRoleId: raw.targetRoleId || 'admin-perkantoran',
    reputation: {
      ...initialProfile.reputation,
      ...raw.reputation,
    },
    equipped: {
      ...initialProfile.equipped,
      ...raw.equipped,
    },
  };
}

function syncProfileMetadata(name: string, avatar: string): void {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('kantorku:game-profile-updated', { detail: { name, avatar } }));
}

function readStoredActiveProfileId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const id = localStorage.getItem('kantorku_active_profile_id_v2');
    return id && settingsIdSchema.safeParse(id).success ? id : null;
  } catch {
    return null;
  }
}

function storedActiveProfileId(): string {
  return readStoredActiveProfileId() ?? 'default-1';
}

function resolveActiveProfileId(candidate: unknown): string {
  const configured = readStoredActiveProfileId();
  if (configured) return configured;
  return typeof candidate === 'string' && settingsIdSchema.safeParse(candidate).success
    ? candidate
    : 'default-1';
}

const gameStorage: StateStorage = {
  getItem: (name) => {
    if (typeof window === 'undefined') return null;
    const raw = localStorage.getItem(name);
    if (raw === null) return null;
    try {
      const parsed: unknown = JSON.parse(raw);
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) throw new Error('Invalid state');
      const envelope = parsed as Record<string, unknown>;
      if (Object.prototype.hasOwnProperty.call(envelope, 'version')) {
        if (!envelope.state || typeof envelope.state !== 'object' || Array.isArray(envelope.state)) {
          throw new Error('Invalid state envelope');
        }
        if (typeof envelope.version === 'number' && envelope.version > GAME_STORAGE_VERSION) {
          try {
            localStorage.setItem(`${name}:unsupported:${envelope.version}:${Date.now()}`, raw);
          } catch {
            console.warn('KantorKu tidak dapat mencadangkan data dari versi aplikasi yang lebih baru.');
          }
          return null;
        }
        if (typeof envelope.version !== 'number') throw new Error('Unsupported state version');
      }
      return raw;
    } catch {
      try {
        localStorage.setItem(`${name}:corrupt:${Date.now()}`, raw);
        localStorage.removeItem(name);
      } catch {
        console.warn('KantorKu menyimpan salinan data rusak, tetapi pemulihan otomatis belum berhasil.');
      }
      return null;
    }
  },
  setItem: (name, value) => {
    if (typeof window !== 'undefined') localStorage.setItem(name, value);
  },
  removeItem: (name) => {
    if (typeof window !== 'undefined') localStorage.removeItem(name);
  },
};

export const useGameStore = create<GameState>()(
  persist(
    (set, get) => ({
      activeProfileId: storedActiveProfileId(),
      progressByProfileId: {},
      currentView: 'office',
      returnView: 'office',
      setView: (view, options) => {
        if (!options?.silent) sound.playClick();
        syncViewUrl(view, get(), options?.history ?? 'push');
        set({ currentView: view });
      },

      setTargetRoleId: (roleId: string) => {
        sound.playClick();
        set((state) => ({
          profile: {
            ...state.profile,
            targetRoleId: roleId,
          },
        }));
      },

      updateSkillMastery: (skillId: string, score: number) => {
        set((state) => {
          const currentSkills = state.profile.skillMastery || {};
          const prev = currentSkills[skillId] || 0;
          const next = Math.max(prev, Math.min(100, Math.round(score)));
          const updatedSkills = {
            ...currentSkills,
            [skillId]: next,
          };

          // Hitung domain dari awalan skillId (mis. D12-SKILL-01 -> D12)
          const domainId = skillId.split('-')[0];
          const newDomainMastery = calculateDomainMasteryFromSkills(domainId, updatedSkills);

          return {
            profile: {
              ...state.profile,
              skillMastery: updatedSkills,
              domainMastery: {
                ...state.profile.domainMastery,
                [domainId]: newDomainMastery,
              },
            },
          };
        });
      },

      updateDomainMastery: (domainId: string, score: number) => {
        set((state) => {
          const current = state.profile.domainMastery || {};
          const prev = current[domainId] || 0;
          const next = Math.max(prev, Math.min(100, Math.round(score)));
          return {
            profile: {
              ...state.profile,
              domainMastery: {
                ...current,
                [domainId]: next,
              },
            },
          };
        });
      },

      activeLearningLessonId: null,
      openLessonView: (lessonId, options) => {
        if (!options?.silent) sound.playClick();
        syncViewUrl('learning', get(), options?.history ?? 'push');
        set({
          currentView: 'learning',
          activeLearningLessonId: lessonId || null,
        });
      },

      profile: initialProfile,

      setProfileName: (name) => {
        set((state) => ({ profile: { ...state.profile, name } }));
        syncProfileMetadata(name, get().profile.avatar);
      },

      setProfileAvatar: (avatar) => {
        set((state) => ({ profile: { ...state.profile, avatar } }));
        syncProfileMetadata(get().profile.name, avatar);
      },

      lastReward: null,
      lockNotice: null,
      clearLockNotice: () => set({ lockNotice: null }),
      clearReward: () => set({ lastReward: null }),

      addXp: (amount) =>
        set((state) => {
          // Tier is a career achievement: XP can promote but never demote
          // (placement-started or imported profiles may hold a tier above their XP).
          const next = grantXp(state.profile, amount);
          const tierUp = next.currentTier > state.profile.currentTier ? next.currentTier : null;
          if (tierUp) sound.playLevelUp();
          return {
            profile: next,
            lastReward: tierUp
              ? { xp: next.xp - state.profile.xp, coins: 0, firstClear: false, tierUp }
              : state.lastReward,
          };
        }),

      awardOnce: (key, xp, coins = 0) => {
        const state = get();
        const claims = state.profile.xpClaims || {};
        if (claims[key]) return { granted: false, xp: 0, coins: 0 };
        const promoted = grantXp(state.profile, xp);
        const tierUp = promoted.currentTier > state.profile.currentTier ? promoted.currentTier : null;
        if (tierUp) sound.playLevelUp();
        set({
          profile: {
            ...promoted,
            coins: promoted.coins + Math.max(0, coins),
            xpClaims: { ...claims, [key]: localDateKey() },
          },
          lastReward: { xp, coins, firstClear: true, tierUp },
        });
        return { granted: true, xp, coins };
      },

      claimSpeedAttackReward: (score) => {
        const reward = calculateSpeedAttackReward(score);
        if (reward.xp === 0 && reward.coins === 0) {
          return { granted: false, xp: 0, coins: 0 };
        }
        // Kunci tanggal disimpan di xpClaims yang sudah dipersistkan dan ikut ekspor/impor.
        return get().awardOnce(`speed:${localDateKey()}`, reward.xp, reward.coins);
      },

      syncTierFromXp: () =>
        set((state) => {
          const tier = Math.max(state.profile.currentTier, getTierForXp(state.profile.xp)) as TierLevel;
          if (tier === state.profile.currentTier) return {};
          return { profile: { ...state.profile, currentTier: tier } };
        }),

      addCoins: (amount) => {
        sound.playCoin();
        set((state) => ({
          profile: {
            ...state.profile,
            coins: state.profile.coins + amount,
          },
        }));
      },

      spendCoins: (amount) => {
        const current = get().profile.coins;
        if (current < amount) return false;
        sound.playCoin();
        set((state) => ({
          profile: {
            ...state.profile,
            coins: state.profile.coins - amount,
          },
        }));
        return true;
      },

      completeOnboarding: (name, avatar, startTier, focusModule) => {
        const initialTier = capInitialPlacementTier(startTier);
        set((state) => ({
          currentView: 'office',
          profile: {
            ...state.profile,
            name,
            avatar,
            currentTier: initialTier,
            hasCompletedOnboarding: true,
            xp: TIERS[initialTier].minXp,
            focusModule,
          },
        }));
        syncProfileMetadata(name, avatar);
      },

      updateReputation: (char, delta) => {
        set((state) => {
          const current = state.profile.reputation[char] ?? 50;
          const updated = Math.min(100, Math.max(0, current + delta));
          return {
            profile: {
              ...state.profile,
              reputation: {
                ...state.profile.reputation,
                [char]: updated,
              },
            },
          };
        });
      },

      checkStreak: () => {
        const today = localDateKey();
        const last = get().profile.lastActiveDate;
        // Profil baru atau tersimpan tanpa tanggal (data lama, impor, atau penyimpanan yang rusak):
        // catat hari ini sebagai titik awal, tanpa menghitung streak atau menjatuhkan seluruh aplikasi.
        if (!last) {
          set((state) => ({ profile: { ...state.profile, lastActiveDate: today } }));
          return;
        }
        const diffDays = dayDiff(last, today);
        if (!Number.isFinite(diffDays)) {
          set((state) => ({ profile: { ...state.profile, lastActiveDate: today } }));
          return;
        }
        // Hari yang sama, atau jam perangkat mundur: jangan ubah apa pun.
        if (diffDays <= 0) return;

        set((state) => {
          let newStreak = state.profile.streakDays;
          let newFreeze = state.profile.streakFreeze;

          if (diffDays === 1) {
            newStreak += 1;
          } else {
            // Setiap hari yang terlewat memakai 1 Streak Freeze. Kalau tidak cukup, streak mulai dari 1.
            const missed = diffDays - 1;
            if (newFreeze >= missed) {
              newFreeze -= missed;
              newStreak += 1;
            } else {
              newStreak = 1;
            }
          }

          return {
            profile: {
              ...state.profile,
              streakDays: newStreak,
              streakFreeze: newFreeze,
              lastActiveDate: today,
            },
          };
        });
      },

      recordLessonStreak: (lessonId) => {
        get().checkStreak();
        get().awardOnce(`lesson:${lessonId}`, 25, 10);
      },

      buyStreakFreeze: () => {
        const success = get().spendCoins(150);
        if (success) {
          set((state) => ({
            profile: {
              ...state.profile,
              streakFreeze: state.profile.streakFreeze + 1,
            },
          }));
        }
        return success;
      },

      // Active Mission
      activeLevelId: null,
      activeSheet: {},
      activeCode: '',
      activeWord: '',
      activeHtml: '',
      activeCss: '',
      missionFailCount: 0,
      unlockedHintLevel: 0,

      startMission: (levelId, options) => {
        const lvl = LEVELS.find((l) => l.id === levelId);
        if (!lvl) return false;
        if (!options?.force && !isLevelUnlocked(get().profile, lvl)) {
          const missing = missingSkillPrerequisites(get().profile, lvl.prerequisiteSkills);
          const needed = TIERS[lvl.tier];
          set({
            lockNotice: missing.length
              ? `Misi "${lvl.title}" terkunci. Kuasai prasyarat: ${missing.join(', ')}.`
              : `Misi "${lvl.title}" terkunci. Butuh jabatan ${needed.title} (${needed.minXp.toLocaleString('id-ID')} XP).`,
          });
          return false;
        }
        if (!options?.silent) sound.playClick();
        const fromView = get().currentView;
        syncViewUrl('mission', { ...get(), activeLevelId: levelId }, options?.history ?? 'push');
        set((state) => {
          const resume = state.activeLevelId === levelId;
          return {
            activeLevelId: levelId,
            activeSheet: resume ? state.activeSheet : lvl.initialData.excel ? JSON.parse(JSON.stringify(lvl.initialData.excel)) : {},
            activeCode: resume ? state.activeCode : lvl.initialData.code || '',
            activeWord: resume ? state.activeWord : lvl.initialData.word || '',
            activeHtml: resume ? state.activeHtml : lvl.initialData.html || '',
            activeCss: resume ? state.activeCss : lvl.initialData.css || '',
            missionFailCount: resume ? state.missionFailCount : 0,
            unlockedHintLevel: resume ? state.unlockedHintLevel : 0,
            currentView: 'mission',
            returnView: fromView,
            lockNotice: null,
          };
        });
        return true;
      },

      setCell: (address, data) => {
        sound.playTyping();
        set((state) => {
          const upper = address.toUpperCase();
          const current = state.activeSheet[upper] || { raw: '' };
          return {
            activeSheet: {
              ...state.activeSheet,
              [upper]: {
                ...current,
                ...data,
              },
            },
          };
        });
      },

      setCode: (code) => {
        set({ activeCode: code });
      },

      setWord: (content) => {
        set({ activeWord: content });
      },

      setHtml: (html) => {
        set({ activeHtml: html });
      },

      setCss: (css) => {
        set({ activeCss: css });
      },

      unlockHint: () => {
        const current = get().unlockedHintLevel;
        if (current >= 3) return false;
        const cost = (current + 1) * 20;
        if (get().spendCoins(cost)) {
          set({ unlockedHintLevel: current + 1 });
          return true;
        }
        return false;
      },

      recordMissionSuccess: (levelId, stars, xp, coins, context) => {
        const state = get();
        const lvl = LEVELS.find((l) => l.id === levelId);
        if (!lvl || (context && (
          context.profileId !== state.activeProfileId
          || context.levelId !== state.activeLevelId
          || context.levelId !== levelId
          || context.code !== state.activeCode
        ))) return null;
        sound.playSuccess();
        get().checkStreak();
        const moduleName = lvl.module;

        // Hadiah penuh hanya saat pertama kali selesai. Mengulang hanya memberi bonus 25% per bintang yang bertambah,
        // sehingga tombol "Kirim" tidak bisa ditekan berulang untuk menambah XP.
        const before = get().profile;
        const firstClear = !before.completedLevelIds.includes(levelId);
        const starGain = Math.max(0, stars - (before.levelStars[levelId] || 0));
        const factor = firstClear ? 1 : 0.25 * starGain;
        const xpGain = Math.round(Math.max(0, xp) * factor);
        const coinGain = Math.round(Math.max(0, coins) * factor);
        const progressed = firstClear || starGain > 0;
        const tierAfter = grantXp(before, xpGain).currentTier;
        const reward: RewardNotice = {
          xp: xpGain,
          coins: coinGain,
          firstClear,
          tierUp: tierAfter > before.currentTier ? tierAfter : null,
        };
        if (reward.tierUp) sound.playLevelUp();

        set((state) => {
          const completed = new Set(state.profile.completedLevelIds);
          completed.add(levelId);

          const curStars = state.profile.levelStars[levelId] || 0;
          const bestStars = Math.max(curStars, stars);

          // Boost mastery (legacy)
          const curMastery = state.profile.moduleMastery[moduleName] || 0;
          const newMastery = progressed ? Math.min(100, curMastery + 12) : curMastery;

          // Jembatan level lama ke Semesta Keterampilan (F3):
          // Map level legacy ke skill D1, D2, atau D5
          const currentSkills = { ...(state.profile.skillMastery || {}) };
          const legacySkillScore = Math.round((stars / 3) * 100);
          let targetDomain = 'D1';

          if (moduleName === 'excel') {
            targetDomain = 'D1';
            currentSkills['D1-SKILL-01'] = Math.max(currentSkills['D1-SKILL-01'] || 0, legacySkillScore);
          } else if (moduleName === 'word') {
            targetDomain = 'D2';
            currentSkills['D2-SKILL-01'] = Math.max(currentSkills['D2-SKILL-01'] || 0, legacySkillScore);
          } else if (moduleName === 'coding') {
            targetDomain = 'D5';
            currentSkills['D5-SKILL-01'] = Math.max(currentSkills['D5-SKILL-01'] || 0, legacySkillScore);
          } else if (moduleName === 'web') {
            targetDomain = 'D5';
            currentSkills['D5-SKILL-02'] = Math.max(currentSkills['D5-SKILL-02'] || 0, legacySkillScore);
          }

          const newDomainMastery = {
            ...(state.profile.domainMastery || {}),
            [targetDomain]: calculateDomainMasteryFromSkills(targetDomain, currentSkills),
          };
          const legacySkillId = moduleName === 'excel' ? 'D1-SKILL-01'
            : moduleName === 'word' ? 'D2-SKILL-01'
              : moduleName === 'web' ? 'D5-SKILL-02' : 'D5-SKILL-01';
          const review = scheduleSkillReview(state.profile.reviewBySkillId?.[legacySkillId], legacySkillId, levelId, legacySkillScore);

          const granted = grantXp(state.profile, xpGain);
          return {
            // Modal hasil misi sudah menampilkan XP; toast hanya untuk naik tier.
            lastReward: reward.tierUp ? reward : state.lastReward,
            profile: {
              ...granted,
              coins: state.profile.coins + coinGain,
              completedLevelIds: Array.from(completed),
              levelStars: {
                ...state.profile.levelStars,
                [levelId]: bestStars,
              },
              moduleMastery: {
                ...state.profile.moduleMastery,
                [moduleName]: newMastery,
              },
              skillMastery: currentSkills,
              domainMastery: newDomainMastery,
              reviewBySkillId: { ...(state.profile.reviewBySkillId ?? {}), [legacySkillId]: review },
            },
          };
        });
        return reward;
      },

      recordMissionFail: (mistakeText, context) => {
        const state = get();
        const levelId = state.activeLevelId;
        if (context && (
          context.profileId !== state.activeProfileId
          || context.levelId !== levelId
          || context.code !== state.activeCode
        )) return;
        const lvl = LEVELS.find((l) => l.id === levelId);
        if (!lvl) return;
        sound.playError();
        set((current) => ({ missionFailCount: current.missionFailCount + 1 }));

        if (lvl) {
          get().addErrorLog({
            levelId: lvl.id,
            levelTitle: lvl.title,
            module: lvl.module,
            tier: lvl.tier,
            userAttempt: mistakeText,
            mistakeDescription: lvl.commonMistakes[0] || 'Kesalahan pengerjaan formula atau sintaks',
            explanation: lvl.solutionExplanation,
          });
        }
      },

      // Real Case File
      activeCaseId: null,
      caseWorkByCaseId: {},
      startCaseFile: (caseId, options) => {
        const caseItem = CASE_FILES.find((c) => c.id === caseId);
        if (!caseItem) return false;
        if (!options?.force && !isCaseUnlocked(get().profile, caseItem)) {
          const needed = TIERS[caseItem.tier];
          set({
            lockNotice: `Kasus "${caseItem.title}" terkunci. Butuh jabatan ${needed.title} (${needed.minXp.toLocaleString('id-ID')} XP).`,
          });
          return false;
        }
        if (!options?.silent) sound.playClick();
        const fromView = get().currentView;
        syncViewUrl('case-file', { ...get(), activeCaseId: caseId }, options?.history ?? 'push');
        set((state) => ({
          activeCaseId: caseId,
          caseWorkByCaseId: state.caseWorkByCaseId[caseId]
            ? state.caseWorkByCaseId
            : { ...state.caseWorkByCaseId, [caseId]: emptyCaseWork(caseId) },
          currentView: 'case-file',
          returnView: fromView,
          lockNotice: null,
        }));
        return true;
      },

      updateCaseWork: (caseId, patch, context) => {
        if (!CASE_FILES.some((item) => item.id === caseId)) return;
        set((state) => {
          if (context && (context.profileId !== state.activeProfileId || context.startedAt !== state.caseWorkByCaseId[caseId]?.startedAt)) {
            return {};
          }
          return {
            caseWorkByCaseId: {
              ...state.caseWorkByCaseId,
              [caseId]: { ...(state.caseWorkByCaseId[caseId] ?? emptyCaseWork(caseId)), ...patch },
            },
          };
        });
      },

      resetCaseWork: (caseId) => {
        set((state) => {
          const fresh = emptyCaseWork(caseId);
          const previous = state.caseWorkByCaseId[caseId];
          if (previous) {
            fresh.startedAt = Math.max(fresh.startedAt, previous.startedAt + 1);
            fresh.deadlineAt = fresh.startedAt + (CASE_FILES.find((item) => item.id === caseId)?.deadlineHours ?? 24) * 3600000;
          }
          return {
            caseWorkByCaseId: { ...state.caseWorkByCaseId, [caseId]: fresh },
          };
        });
      },

      completeCaseWork: async (caseId) => {
        const caseItem = CASE_FILES.find((item) => item.id === caseId);
        const initial = get();
        const work = initial.caseWorkByCaseId[caseId];
        if (!caseItem || !work) return null;
        const profileId = initial.activeProfileId;
        const pending = initial.pendingExam;
        const evaluation = await evaluateCaseSubmission(caseItem, work, work.startedAt);
        const current = get();
        if (current.activeProfileId !== profileId || current.caseWorkByCaseId[caseId] !== work) return null;
        if (
          current.pendingExam?.tier !== pending?.tier
          || current.pendingExam?.track !== pending?.track
          || current.pendingExam?.caseId !== pending?.caseId
        ) return null;

        const score = getMeasuredCaseScore(evaluation);
        if (score === null) return { evaluation, rewarded: false, tierUp: null };

        let result: CaseCompletionResult = { evaluation, rewarded: false, tierUp: null };
        set((state) => {
          const skillId = caseItem.module === 'excel' ? 'D1-SKILL-01'
            : caseItem.module === 'word' ? 'D2-SKILL-01'
              : caseItem.module === 'web' ? 'D5-SKILL-02' : 'D5-SKILL-01';
          const review = scheduleSkillReview(state.profile.reviewBySkillId?.[skillId], skillId, caseId, score);
          const skillMastery = { ...(state.profile.skillMastery ?? {}), [skillId]: Math.max(state.profile.skillMastery?.[skillId] ?? 0, score) };
          const domainId = skillId.split('-')[0];
          const matchingPending = state.pendingExam?.caseId === caseId
            && state.pendingExam.tier === caseItem.tier
            && state.pendingExam.track === caseItem.module
            ? state.pendingExam
            : null;
          const records = state.profile.examRecords ?? [];
          const hasPracticalEvidence = matchingPending && records.some((record) =>
            record.tier === matchingPending.tier && record.track === matchingPending.track &&
            record.practicalCaseId === caseId && record.practicalPassed === true
          );
          const examRecords = matchingPending && !hasPracticalEvidence ? [{
            id: `exam-${crypto.randomUUID()}`,
            tier: matchingPending.tier,
            track: matchingPending.track,
            practicalCaseId: caseId,
            practicalPassed: true,
            passed: false,
            attemptedAt: new Date().toISOString(),
          }, ...records] : records;
          const completedCaseIds = Array.from(new Set([...(state.profile.completedCaseIds ?? []), caseId]));
          const claimKey = `case:${caseId}`;
          const firstCompletion = !state.profile.completedCaseIds?.includes(caseId);
          const canReward = firstCompletion && !state.profile.xpClaims?.[claimKey];
          let nextProfile: PlayerProfile = {
            ...state.profile,
            completedCaseIds,
            reviewBySkillId: { ...(state.profile.reviewBySkillId ?? {}), [skillId]: review },
            skillMastery,
            domainMastery: { ...(state.profile.domainMastery ?? {}), [domainId]: calculateDomainMasteryFromSkills(domainId, skillMastery) },
            examRecords,
            xpClaims: { ...(state.profile.xpClaims ?? {}), [claimKey]: state.profile.xpClaims?.[claimKey] ?? localDateKey() },
          };
          let tierUp: TierLevel | null = null;
          if (canReward) {
            const promoted = grantXp(nextProfile, caseItem.xpReward);
            tierUp = promoted.currentTier > state.profile.currentTier ? promoted.currentTier : null;
            nextProfile = {
              ...promoted,
              coins: promoted.coins + caseItem.coinsReward,
              reputation: {
                ...promoted.reputation,
                [caseItem.character]: (promoted.reputation[caseItem.character] ?? 50) + caseItem.reputationReward,
              },
            };
          }
          result = { evaluation, rewarded: canReward, tierUp };
          return {
            caseWorkByCaseId: { ...state.caseWorkByCaseId, [caseId]: { ...work, completedAt: Date.now() } },
            pendingExam: matchingPending ? null : state.pendingExam,
            profile: nextProfile,
            lastReward: canReward
              ? { xp: caseItem.xpReward, coins: caseItem.coinsReward, firstClear: true, tierUp }
              : state.lastReward,
          };
        });
        if (result.tierUp) sound.playLevelUp();
        return result;
      },

      closeCaseFile: () => {
        sound.playClick();
        const state = get();
        syncViewUrl(state.returnView, { ...state, activeCaseId: null }, 'replace');
        set({ activeCaseId: null, currentView: state.returnView });
      },

      recordSkillReview: (skillId, sourceId, score) => {
        set((state) => {
          const safeScore = Number.isFinite(score) ? Math.max(0, Math.min(100, Math.round(score))) : 0;
          const review = scheduleSkillReview(state.profile.reviewBySkillId?.[skillId], skillId, sourceId, safeScore);
          const currentMastery = state.profile.skillMastery?.[skillId] ?? 0;
          const skillMastery = {
            ...(state.profile.skillMastery ?? {}),
            [skillId]: safeScore >= MASTERY_THRESHOLD ? Math.max(currentMastery, review.score) : currentMastery,
          };
          const domainId = skillId.split('-')[0];
          return {
            profile: {
              ...state.profile,
              reviewBySkillId: { ...(state.profile.reviewBySkillId ?? {}), [skillId]: review },
              skillMastery,
              domainMastery: { ...(state.profile.domainMastery ?? {}), [domainId]: calculateDomainMasteryFromSkills(domainId, skillMastery) },
            },
          };
        });
      },

      pendingExam: null,
      startPracticalExam: (tier, track) => {
        if (get().profile.currentTier < tier) return false;
        const pending = get().pendingExam;
        if (pending && (pending.tier !== tier || pending.track !== track)) return false;
        const caseItem = CASE_FILES.find((item) => item.tier === tier && item.module === track);
        if (!caseItem) return false;
        set({ pendingExam: { tier, track, caseId: caseItem.id } });
        return get().startCaseFile(caseItem.id, { force: true });
      },

      completePracticalExam: async (caseId) => {
        const pending = get().pendingExam;
        if (!pending || pending.caseId !== caseId) return null;
        return get().completeCaseWork(caseId);
      },

      recordTheoryExam: (tier, track, caseId, answers) => {
        const caseItem = CASE_FILES.find((item) => item.id === caseId);
        if (!caseItem || caseItem.tier !== tier || caseItem.module !== track) return null;
        const score = scoreExamAnswers(tier, track, answers);
        if (score === null) return null;
        const evidence = (get().profile.examRecords ?? []).some((record) =>
          record.tier === tier && record.track === track && record.practicalCaseId === caseId &&
          record.practicalPassed === true
        );
        if (!evidence) return null;
        const passed = score >= 80;
        const attemptedAt = new Date().toISOString();
        const record: ExamRecord = {
          id: `exam-${crypto.randomUUID()}`,
          tier,
          track,
          practicalCaseId: caseId,
          practicalPassed: true,
          theoryScore: score,
          passed,
          attemptedAt,
          passedAt: passed ? attemptedAt : undefined,
          certificateId: passed ? `KTK-${tier}-${track.toUpperCase()}-${crypto.randomUUID().slice(0, 8).toUpperCase()}` : undefined,
        };
        let tierUp: TierLevel | null = null;
        set((state) => {
          const claimKey = `exam:${track}:${tier}`;
          const canReward = passed && !state.profile.xpClaims?.[claimKey];
          let nextProfile: PlayerProfile = {
            ...state.profile,
            examRecords: [record, ...(state.profile.examRecords ?? [])],
            xpClaims: canReward
              ? { ...(state.profile.xpClaims ?? {}), [claimKey]: localDateKey() }
              : state.profile.xpClaims,
          };
          if (canReward) {
            const promoted = grantXp(nextProfile, 500 + tier * 100);
            tierUp = promoted.currentTier > state.profile.currentTier ? promoted.currentTier : null;
            nextProfile = { ...promoted, coins: promoted.coins + 200 + tier * 50 };
          }
          return {
            profile: nextProfile,
            lastReward: canReward
              ? { xp: 500 + tier * 100, coins: 200 + tier * 50, firstClear: true, tierUp }
              : state.lastReward,
          };
        });
        if (tierUp) sound.playLevelUp();
        return record;
      },

      // Error Notebook
      errorNotebook: [],
      addErrorLog: (err) => {
        set((state) => {
          const item: ErrorLogItem = {
            ...err,
            id: 'err-' + Date.now(),
            timestamp: new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' }),
            resolved: false,
          };
          const currentList = Array.isArray(state.errorNotebook) ? state.errorNotebook : [];
          return { errorNotebook: [item, ...currentList.slice(0, 30)] };
        });
      },

      resolveErrorLog: (id) => {
        set((state) => {
          const currentList = Array.isArray(state.errorNotebook) ? state.errorNotebook : [];
          return {
            errorNotebook: currentList.map((e) => (e.id === id ? { ...e, resolved: true } : e)),
          };
        });
      },

      // Shop
      buyCosmetic: (itemId, cost, category) => {
        if (get().profile.inventory.includes(itemId)) {
          get().equipCosmetic(category, itemId);
          return true;
        }
        if (!Number.isFinite(cost) || cost < 0 || !get().spendCoins(cost)) return false;
        set((state) => ({
          profile: {
            ...state.profile,
            inventory: [...state.profile.inventory, itemId],
            equipped: {
              ...state.profile.equipped,
              [category]: itemId,
            },
          },
        }));
        return true;
      },

      equipCosmetic: (category, itemId) => {
        sound.playClick();
        set((state) => ({
          profile: {
            ...state.profile,
            equipped: {
              ...state.profile.equipped,
              [category]: itemId,
            },
          },
        }));
      },

      resetProgress: () => {
        set((state) => {
          const fresh = createProfileProgress();
          return {
            ...fresh,
            activeProfileId: state.activeProfileId,
            progressByProfileId: { ...state.progressByProfileId, [state.activeProfileId]: fresh },
            activeCaseId: null,
            currentView: 'office',
            returnView: 'office',
            activeLearningLessonId: null,
            lastReward: null,
            lockNotice: null,
          };
        });
        syncViewUrl('office', get(), 'replace');
      },

      exportProgressJson: () => {
        const state = get();
        const progress = progressSnapshot(state);
        return buildSaveFileJson(state.profile as unknown as Record<string, unknown>, undefined, progress);
      },

      importProgressJson: (json) => {
        const res = parseSaveFileJson(json);
        if (!res.ok || !res.profile || typeof window === 'undefined') return false;
        const previous = get();
        const imported = createProfileProgress(migrateLegacyProfile(res.profile));
        if (res.progress) Object.assign(imported, res.progress);
        const candidate: GameState = {
          ...previous,
          ...imported,
          activeProfileId: previous.activeProfileId,
          progressByProfileId: { ...previous.progressByProfileId, [previous.activeProfileId]: imported },
          currentView: 'office',
          returnView: 'office',
          activeLearningLessonId: null,
          activeCaseId: null,
          lastReward: null,
          lockNotice: null,
        };
        const storageKey = 'kantorku_game_storage_v1';
        const previousRaw = localStorage.getItem(storageKey);
        try {
          const serialized = JSON.stringify({ state: candidate, version: GAME_STORAGE_VERSION });
          localStorage.setItem(storageKey, serialized);
          if (localStorage.getItem(storageKey) !== serialized) throw new Error('Save verification failed');
          set(candidate);
          syncViewUrl('office', get(), 'replace');
          syncProfileMetadata(get().profile.name, get().profile.avatar);
          sound.playSuccess();
          return true;
        } catch {
          try {
            if (previousRaw === null) localStorage.removeItem(storageKey);
            else localStorage.setItem(storageKey, previousRaw);
          } catch {
            console.warn('KantorKu tidak dapat memulihkan penyimpanan setelah impor gagal.');
          }
          set(previous);
          return false;
        }
      },
    }),
    {
      name: 'kantorku_game_storage_v1',
      storage: createJSONStorage(() => gameStorage),
      version: GAME_STORAGE_VERSION,
      migrate: (persistedState: any, version: number) => {
        if (!persistedState || typeof persistedState !== 'object') return persistedState;
        const activeProfileId = resolveActiveProfileId(persistedState.activeProfileId);
        const progressByProfileId = version >= 3 && persistedState.progressByProfileId
          && typeof persistedState.progressByProfileId === 'object'
          && !Array.isArray(persistedState.progressByProfileId)
          ? Object.fromEntries(
            Object.entries(persistedState.progressByProfileId)
              .filter(([id]) => settingsIdSchema.safeParse(id).success)
              .map(([id, progress]) => [id, sanitizeProfileProgress(progress)]),
          )
          : {};
        const current = progressByProfileId[activeProfileId] ?? sanitizeProfileProgress(persistedState);
        progressByProfileId[activeProfileId] = current;
        return {
          ...persistedState,
          ...current,
          activeProfileId,
          progressByProfileId,
        };
      },
      merge: (persistedState, currentState) => {
        const stored = persistedState && typeof persistedState === 'object'
          ? persistedState as Partial<GameState>
          : {};
        const activeProfileId = resolveActiveProfileId(stored.activeProfileId);
        const progressByProfileId = stored.progressByProfileId
          && typeof stored.progressByProfileId === 'object'
          && !Array.isArray(stored.progressByProfileId)
          ? Object.fromEntries(
            Object.entries(stored.progressByProfileId)
              .filter(([id]) => settingsIdSchema.safeParse(id).success)
              .map(([id, saved]) => [id, sanitizeProfileProgress(saved)]),
          )
          : {};
        const progress = progressByProfileId[activeProfileId] ?? sanitizeProfileProgress(stored);
        progressByProfileId[activeProfileId] = progress;
        return {
          ...currentState,
          ...progress,
          activeProfileId,
          progressByProfileId,
          activeCaseId: typeof stored.activeCaseId === 'string' && CASE_FILES.some((item) => item.id === stored.activeCaseId)
            ? stored.activeCaseId
            : null,
          currentView: isAppView(stored.currentView) ? stored.currentView : currentState.currentView,
          returnView: isAppView(stored.returnView) ? stored.returnView : currentState.returnView,
          activeLearningLessonId: typeof stored.activeLearningLessonId === 'string'
            ? stored.activeLearningLessonId
            : null,
        };
      },
      partialize: (state) => ({
        ...state,
        progressByProfileId: { ...state.progressByProfileId, [state.activeProfileId]: progressSnapshot(state) },
      }),
    }
  )
);

if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    const params = new URLSearchParams(window.location.search);
    const targetCase = params.get('case');
    const targetLevel = params.get('level');
    const requestedView = params.get('view');
    const targetView = isAppView(requestedView) ? requestedView : 'office';
    const options: NavigationOptions = { history: 'none', silent: true };
    const fallbackOptions: NavigationOptions = {
      ...options,
      history: params.has('view') || params.has('level') || params.has('case') ? 'replace' : 'none',
    };
    if (targetCase) {
      if (!useGameStore.getState().startCaseFile(targetCase, options)) {
        useGameStore.getState().setView('office', fallbackOptions);
      }
    } else if (targetLevel) {
      if (!useGameStore.getState().startMission(targetLevel, options)) {
        useGameStore.getState().setView('office', fallbackOptions);
      }
    } else if (targetView === 'mission' && !useGameStore.getState().activeLevelId) {
      if (!useGameStore.getState().startMission('excel-t1-01', options)) {
        useGameStore.getState().setView('office', fallbackOptions);
      }
    } else if ((requestedView && !targetView) || targetView === 'onboarding') {
      useGameStore.getState().setView('office', fallbackOptions);
    } else {
      useGameStore.getState().setView(targetView, options);
    }
  });

  window.addEventListener('kantorku:profile-changed', (event) => {
    const detail = (event as CustomEvent<{
      profileId: string;
      reason: string;
      deletedProfileId?: string;
      name?: string;
      avatar?: string;
    }>).detail;
    if (!detail?.profileId) return;
    const previousProfileId = useGameStore.getState().activeProfileId;
    useGameStore.setState((state) => {
      const snapshot = progressSnapshot(state);
      const progressByProfileId = { ...state.progressByProfileId, [state.activeProfileId]: snapshot };
      if (detail.deletedProfileId) delete progressByProfileId[detail.deletedProfileId];
      if (detail.profileId === state.activeProfileId) {
        const profile = {
          ...snapshot.profile,
          name: detail.name || snapshot.profile.name,
          avatar: detail.avatar || snapshot.profile.avatar,
        };
        progressByProfileId[state.activeProfileId] = { ...snapshot, profile };
        return { profile, progressByProfileId };
      }
      const stored = progressByProfileId[detail.profileId] ?? createProfileProgress({
        ...initialProfile,
        name: detail.name || initialProfile.name,
        avatar: detail.avatar || initialProfile.avatar,
      });
      const target = detail.name || detail.avatar
        ? {
            ...stored,
            profile: {
              ...stored.profile,
              name: detail.name || stored.profile.name,
              avatar: detail.avatar || stored.profile.avatar,
            },
          }
        : stored;
      return {
        ...target,
        activeProfileId: detail.profileId,
        progressByProfileId,
        activeCaseId: null,
        currentView: 'office',
        returnView: 'office',
        activeLearningLessonId: null,
        lastReward: null,
        lockNotice: null,
      };
    });
    if (previousProfileId !== useGameStore.getState().activeProfileId) {
      syncViewUrl('office', useGameStore.getState(), 'replace');
    }
  });
  window.addEventListener('kantorku:reset-progress', () => useGameStore.getState().resetProgress());
  window.addEventListener('kantorku:full-wipe', () => {
    const profileId = storedActiveProfileId();
    const fresh = createProfileProgress();
    useGameStore.setState({
      ...fresh,
      activeProfileId: profileId,
      progressByProfileId: { [profileId]: fresh },
      activeCaseId: null,
      currentView: 'office',
      returnView: 'office',
      activeLearningLessonId: null,
      lastReward: null,
      lockNotice: null,
    });
    syncViewUrl('office', useGameStore.getState(), 'replace');
  });
}
