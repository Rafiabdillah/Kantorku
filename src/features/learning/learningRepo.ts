/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * KantorKu v2.0 - Learning Repository & Progress Service
 */

import { z } from 'zod';
import {
  LearningPathSchema,
  UserLearningState,
  UserNote,
  LessonProgress,
  LearningMode,
  FontSizeSetting,
  LearningPath,
  Lesson,
} from './types';
import { ALL_LESSONS, LEARNING_PATHS, getLessonById, getLessonCompetencySkillId } from '../../content/lessons';
import { LEVELS } from '../../content/levels';
import { PlayerProfile, ErrorLogItem, SkillReviewState } from '../../types';
import { currentSkillReadiness, MASTERY_THRESHOLD, useGameStore } from '../../store/useGameStore';

const LEGACY_STORAGE_KEY = 'kantorku_learning_progress_v2';
const STORAGE_KEY_PREFIX = 'kantorku_learning_progress_v3:';
const LEGACY_TIMESTAMP = '1970-01-01T00:00:00.000Z';

const lessonProgressSchema = z.object({
  lessonId: z.string().min(1).max(128),
  completed: z.boolean().default(false),
  completedSteps: z.array(z.number().int().nonnegative()).max(10_000).default([]),
  currentStepIndex: z.number().int().nonnegative().default(0),
  lastAccessed: z.string().min(1).max(128).default(LEGACY_TIMESTAMP),
  quizScore: z.number().finite().min(0).max(100).optional(),
  favorite: z.boolean().optional(),
});

const noteSchema = z.object({
  id: z.string().min(1).max(128),
  lessonId: z.string().min(1).max(128),
  stepIndex: z.number().int().nonnegative(),
  highlightText: z.string().max(10_000).optional(),
  noteText: z.string().max(100_000),
  createdAt: z.string().min(1).max(128).default(LEGACY_TIMESTAMP),
  updatedAt: z.string().min(1).max(128).default(LEGACY_TIMESTAMP),
});

function createDefaultState(): UserLearningState {
  return {
    progress: {},
    notes: [],
    bookmarkedLessonIds: [],
    preferredMode: 'lengkap',
    fontSize: 'base',
    voiceRate: 1.0,
    showCharacterIntros: true,
    customPaths: [],
  };
}

function parseState(raw: string | null): UserLearningState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    const defaults = createDefaultState();
    const progress: UserLearningState['progress'] = {};
    if (parsed.progress && typeof parsed.progress === 'object' && !Array.isArray(parsed.progress)) {
      for (const [lessonId, value] of Object.entries(parsed.progress)) {
        if (['__proto__', 'prototype', 'constructor'].includes(lessonId)) continue;
        if (!value || typeof value !== 'object' || Array.isArray(value)) continue;
        const entry = value as Record<string, unknown>;
        const checked = lessonProgressSchema.safeParse({ ...entry, lessonId: entry.lessonId ?? lessonId });
        if (checked.success && checked.data.lessonId === lessonId) progress[lessonId] = checked.data;
      }
    }
    const notes = Array.isArray(parsed.notes)
      ? parsed.notes.flatMap((value) => {
        const checked = noteSchema.safeParse(value);
        return checked.success ? [checked.data] : [];
      })
      : defaults.notes;
    const customPaths = Array.isArray(parsed.customPaths)
      ? parsed.customPaths.slice(0, 1000).flatMap((value) => {
        const checked = LearningPathSchema.safeParse(value);
        return checked.success ? [checked.data] : [];
      })
      : defaults.customPaths;
    return {
      progress,
      notes,
      bookmarkedLessonIds: Array.isArray(parsed.bookmarkedLessonIds)
        ? [...new Set(parsed.bookmarkedLessonIds.filter((id): id is string =>
          typeof id === 'string' && id.length > 0 && id.length <= 128
        ))]
        : defaults.bookmarkedLessonIds,
      preferredMode: ['cepat', 'lengkap', 'mandiri'].includes(String(parsed.preferredMode))
        ? parsed.preferredMode as LearningMode
        : defaults.preferredMode,
      fontSize: ['sm', 'base', 'lg', 'xl'].includes(String(parsed.fontSize))
        ? parsed.fontSize as FontSizeSetting
        : defaults.fontSize,
      voiceRate: typeof parsed.voiceRate === 'number' && Number.isFinite(parsed.voiceRate)
        ? Math.max(0.75, Math.min(1.5, parsed.voiceRate))
        : defaults.voiceRate,
      showCharacterIntros: typeof parsed.showCharacterIntros === 'boolean'
        ? parsed.showCharacterIntros
        : defaults.showCharacterIntros,
      customPaths,
    };
  } catch {
    return null;
  }
}

export class LearningRepository {
  private state: UserLearningState = createDefaultState();
  private listeners: Set<() => void> = new Set();

  constructor(private profileId: string = useGameStore.getState().activeProfileId) {
    this.load();
  }

  private get storageKey(): string {
    return `${STORAGE_KEY_PREFIX}${this.profileId}`;
  }

  private load(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      const scopedRaw = localStorage.getItem(this.storageKey);
      const scoped = parseState(scopedRaw);
      if (scoped) {
        this.state = scoped;
        return;
      }
      if (!scopedRaw) {
        const migrated = parseState(localStorage.getItem(LEGACY_STORAGE_KEY));
        if (migrated) {
          localStorage.setItem(this.storageKey, JSON.stringify(migrated));
          localStorage.removeItem(LEGACY_STORAGE_KEY);
          this.state = migrated;
          return;
        }
      }
    } catch {
      // Storage quota or iframe security fallback
    }
    this.state = createDefaultState();
  }

  private save(): void {
    try {
      localStorage.setItem(this.storageKey, JSON.stringify(this.state));
    } catch {
      // Storage quota or iframe security fallback
    }
    this.notify();
  }

  public setProfile(profileId: string): void {
    if (profileId === this.profileId) return;
    this.profileId = profileId;
    this.load();
    this.notify();
  }

  public clearProfile(profileId: string): void {
    try {
      localStorage.removeItem(`${STORAGE_KEY_PREFIX}${profileId}`);
    } catch {
      // Storage may be unavailable in a restricted browser context.
    }
    if (profileId === this.profileId) {
      this.state = createDefaultState();
      this.notify();
    }
  }

  public clearAllProfiles(): void {
    try {
      const keys = Array.from({ length: localStorage.length }, (_, index) => localStorage.key(index));
      for (const key of keys) {
        if (key?.startsWith(STORAGE_KEY_PREFIX)) localStorage.removeItem(key);
      }
      localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch {
      // Storage may be unavailable in a restricted browser context.
    }
    this.state = createDefaultState();
    this.notify();
  }

  public subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    for (const listener of this.listeners) {
      try {
        listener();
      } catch {
        // Safe dispatch
      }
    }
  }

  public getState(): UserLearningState {
    return this.state;
  }

  public getLessonProgress(lessonId: string): LessonProgress {
    return (
      this.state.progress[lessonId] || {
        lessonId,
        completed: false,
        completedSteps: [],
        currentStepIndex: 0,
        lastAccessed: new Date().toISOString(),
      }
    );
  }

  public markStepCompleted(lessonId: string, stepIndex: number): void {
    const prev = this.getLessonProgress(lessonId);
    const stepsSet = new Set(prev.completedSteps);
    stepsSet.add(stepIndex);

    this.state.progress[lessonId] = {
      ...prev,
      completedSteps: Array.from(stepsSet),
      currentStepIndex: stepIndex,
      lastAccessed: new Date().toISOString(),
    };
    this.save();
  }

  public completeLesson(lessonId: string, quizScore?: number): { newlyCompleted: boolean } {
    const lesson = getLessonById(lessonId);
    if (!lesson) return { newlyCompleted: false };
    const prev = this.getLessonProgress(lessonId);
    const wasCompleted = prev.completed;
    const measuredScore =
      quizScore === undefined || !Number.isFinite(quizScore)
        ? undefined
        : Math.max(0, Math.min(100, Math.round(quizScore)));
    const quizRequired = lesson.steps.some((step) => step.type === 'kuis');
    const passed = !quizRequired || (measuredScore !== undefined && measuredScore >= MASTERY_THRESHOLD);
    const newlyCompleted = !wasCompleted && passed;

    this.state.progress[lessonId] = {
      ...prev,
      completed: wasCompleted || passed,
      quizScore: measuredScore ?? prev.quizScore,
      lastAccessed: new Date().toISOString(),
    };
    this.save();
    return { newlyCompleted };
  }

  public getDueLessonReviews(
    profile: Pick<PlayerProfile, 'reviewBySkillId'>,
    now = new Date()
  ): { review: SkillReviewState; lesson?: Lesson; readiness: number; overdueDays: number }[] {
    return Object.values(profile.reviewBySkillId ?? {})
      .filter((review) => Number.isFinite(Date.parse(review.dueAt)) && Date.parse(review.dueAt) <= now.getTime())
      .map((review) => ({
        review,
        lesson:
          getLessonById(review.sourceId) ??
          ALL_LESSONS.find((lesson) => getLessonCompetencySkillId(lesson) === review.skillId),
        readiness: currentSkillReadiness(review, now),
        overdueDays: Math.max(0, Math.ceil((now.getTime() - Date.parse(review.dueAt)) / 86400000)),
      }))
      .sort((a, b) => Date.parse(a.review.dueAt) - Date.parse(b.review.dueAt));
  }

  public saveReadingPosition(lessonId: string, stepIndex: number): void {
    const prev = this.getLessonProgress(lessonId);
    this.state.progress[lessonId] = {
      ...prev,
      currentStepIndex: stepIndex,
      lastAccessed: new Date().toISOString(),
    };
    this.save();
  }

  public setPreferredMode(mode: LearningMode): void {
    this.state.preferredMode = mode;
    this.save();
  }

  public setFontSize(size: FontSizeSetting): void {
    this.state.fontSize = size;
    this.save();
  }

  public setVoiceRate(rate: number): void {
    this.state.voiceRate = rate;
    this.save();
  }

  public setShowCharacterIntros(show: boolean): void {
    this.state.showCharacterIntros = show;
    this.save();
  }

  public toggleBookmark(lessonId: string): boolean {
    const exists = this.state.bookmarkedLessonIds.includes(lessonId);
    if (exists) {
      this.state.bookmarkedLessonIds = this.state.bookmarkedLessonIds.filter((id) => id !== lessonId);
    } else {
      this.state.bookmarkedLessonIds.push(lessonId);
    }
    this.save();
    return !exists;
  }

  public addNote(lessonId: string, stepIndex: number, noteText: string, highlightText?: string): UserNote {
    const note: UserNote = {
      id: `note-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      lessonId,
      stepIndex,
      noteText,
      highlightText,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    this.state.notes.unshift(note);
    this.save();
    return note;
  }

  public deleteNote(noteId: string): void {
    this.state.notes = this.state.notes.filter((n) => n.id !== noteId);
    this.save();
  }

  public addCustomClassroomPath(path: LearningPath): void {
    const newPath: LearningPath = {
      ...path,
      isCustom: true,
    };
    this.state.customPaths.push(newPath);
    this.save();
  }

  public getAllPaths(): LearningPath[] {
    return [...LEARNING_PATHS, ...this.state.customPaths];
  }

  /**
   * Adaptive recommendations based on:
   * 1. Player's lowest moduleMastery
   * 2. Recent errors in ErrorNotebook
   * 3. Next uncompleted lesson in active tracks
   */
  public getAdaptiveRecommendations(
    profile: PlayerProfile,
    errorLogs: ErrorLogItem[] = []
  ): { reason: string; lesson: Lesson }[] {
    const recs: { reason: string; lesson: Lesson }[] = [];
    const completedSet = new Set(
      Object.keys(this.state.progress).filter((id) => this.state.progress[id]?.completed)
    );

    // 1. From unresolved error notebook items
    const unresolvedErrors = errorLogs.filter((e) => !e.resolved);
    if (unresolvedErrors.length > 0) {
      const latestError = unresolvedErrors[0];
      const errorLevel = LEVELS.find((level) => level.id === latestError.levelId);
      const taughtSkills = new Set(errorLevel?.skillsTaught ?? []);
      const match = ALL_LESSONS.find((lesson) => lesson.relatedLevels.includes(latestError.levelId))
        ?? ALL_LESSONS.find((lesson) => taughtSkills.has(lesson.skillId));
      if (match) {
        recs.push({
          reason: `Penyembuh Kesalahan: Berdasarkan kesalahan terbaru di level ${latestError.levelTitle}`,
          lesson: match,
        });
      }
    }

    // 2. From lowest module mastery
    const modules: ('excel' | 'word' | 'coding' | 'web')[] = ['excel', 'word', 'coding', 'web'];
    const sortedModules = [...modules].sort(
      (a, b) => (profile.moduleMastery[a] || 0) - (profile.moduleMastery[b] || 0)
    );
    const weakestModule = sortedModules[0];

    const nextWeakestLesson = ALL_LESSONS.find(
      (l) => l.track === weakestModule && !completedSet.has(l.id)
    );
    if (nextWeakestLesson && !recs.some((r) => r.lesson.id === nextWeakestLesson.id)) {
      recs.push({
        reason: `Penguatan Pilar: Modul ${weakestModule.toUpperCase()} adalah area yang paling potensial kamu tingkatkan!`,
        lesson: nextWeakestLesson,
      });
    }

    // 3. Fallback to uncompleted lessons
    for (const l of ALL_LESSONS) {
      if (!completedSet.has(l.id) && !recs.some((r) => r.lesson.id === l.id)) {
        recs.push({
          reason: 'Langkah Karier Berikutnya: Pelajaran esensial untuk naik tingkat',
          lesson: l,
        });
        if (recs.length >= 3) break;
      }
    }

    if (recs.length === 0 && ALL_LESSONS.length > 0) {
      recs.push({
        reason: 'Penyegaran Kilat: Ulas kembali konsep penting kapan saja',
        lesson: ALL_LESSONS[0],
      });
    }

    return recs;
  }

  public exportNotesToMarkdown(): string {
    if (this.state.notes.length === 0) {
      return '# Catatan Belajar KantorKu\n\nBelum ada catatan yang tersimpan.';
    }

    let md = `# Catatan & Sorotan Belajar KantorKu v2.0\n`;
    md += `*Diekspor pada: ${new Date().toLocaleDateString('id-ID')}*\n\n`;

    for (const note of this.state.notes) {
      const lesson = getLessonById(note.lessonId);
      const title = lesson ? lesson.title : note.lessonId;
      md += `## ${title} (Langkah ${note.stepIndex + 1})\n`;
      if (note.highlightText) {
        md += `> **Teks Disorot:** "${note.highlightText}"\n\n`;
      }
      md += `${note.noteText}\n\n`;
      md += `---\n\n`;
    }

    return md;
  }
}

export const learningRepo = new LearningRepository();

if (typeof window !== 'undefined') {
  const syncLearningProfile = () => learningRepo.setProfile(useGameStore.getState().activeProfileId);
  window.addEventListener('kantorku:profile-changed', (event) => {
    const detail = (event as CustomEvent<{ profileId?: string; deletedProfileId?: string }>).detail;
    if (detail?.deletedProfileId) learningRepo.clearProfile(detail.deletedProfileId);
    if (detail?.profileId) learningRepo.setProfile(detail.profileId);
  });
  window.addEventListener('kantorku:reset-progress', () => {
    learningRepo.clearProfile(useGameStore.getState().activeProfileId);
  });
  window.addEventListener('kantorku:full-wipe', () => {
    learningRepo.clearAllProfiles();
  });
}
