import test from 'node:test';
import assert from 'node:assert/strict';
import {
  REVIEW_INTERVALS_DAYS,
  currentSkillReadiness,
  missingSkillPrerequisites,
  scheduleSkillReview,
  useGameStore,
} from '../store/useGameStore';
import { learningRepo } from '../features/learning/learningRepo';
import { isQuizAnswerCorrect, scoreQuiz } from '../features/learning/quizScoring';
import { ALL_LESSONS } from '../content/lessons';
import type { QuizQuestion } from '../features/learning/types';
import type { PlayerProfile, SkillReviewState } from '../types';

const NOW = new Date('2026-11-27T08:00:00.000Z');

function review(overrides: Partial<SkillReviewState> = {}): SkillReviewState {
  return {
    skillId: 'D1-SKILL-01',
    sourceId: ALL_LESSONS[0].id,
    score: 90,
    readiness: 90,
    attempts: 1,
    lapses: 0,
    intervalDays: 1,
    lastAttemptAt: '2026-11-26T08:00:00.000Z',
    dueAt: '2026-11-27T08:00:00.000Z',
    variantIndex: 1,
    ...overrides,
  };
}

test('Mastery: successful retrieval advances through all spaced intervals', () => {
  let current: SkillReviewState | undefined;
  const intervals = REVIEW_INTERVALS_DAYS.map((_, index) => {
    const attemptAt = new Date(NOW.getTime() + index * 86400000);
    current = scheduleSkillReview(current, 'D1-SKILL-01', 'lesson-source', 90, attemptAt);
    return current.intervalDays;
  });
  assert.deepEqual(intervals, [1, 3, 7, 14, 30]);
  assert.equal(current?.attempts, 5);
  assert.equal(current?.variantIndex, 5);
});

test('Mastery: repeated same-day success cannot skip spacing intervals', () => {
  const first = scheduleSkillReview(undefined, 'D1-SKILL-01', 'lesson-source', 90, NOW);
  const repeated = scheduleSkillReview(first, 'D1-SKILL-01', 'lesson-source', 100, NOW);
  assert.equal(repeated.intervalDays, 1);
  const nextDay = scheduleSkillReview(repeated, 'D1-SKILL-01', 'lesson-source', 100, new Date(NOW.getTime() + 86400000));
  assert.equal(nextDay.intervalDays, 3);
});

test('Mastery: a lapse resets the interval and increments lapse count', () => {
  const previous = review({ intervalDays: 14, attempts: 4, lapses: 1 });
  const failed = scheduleSkillReview(previous, 'D1-SKILL-01', 'lesson-source', 45, NOW);
  assert.equal(failed.intervalDays, 1);
  assert.equal(failed.lapses, 2);
  assert.equal(failed.attempts, 5);
  assert.equal(Date.parse(failed.dueAt) - NOW.getTime(), 86400000);
});

test('Mastery: readiness decays only after the due date and never below zero', () => {
  const scheduled = review({ readiness: 90, dueAt: '2026-11-29T08:00:00.000Z' });
  assert.equal(currentSkillReadiness(scheduled, NOW), 90);
  assert.equal(currentSkillReadiness(scheduled, new Date('2026-12-01T08:00:00.000Z')), 80);
  assert.equal(currentSkillReadiness(scheduled, new Date('2027-03-01T08:00:00.000Z')), 0);
});

test('Mastery: prerequisites require both historical score and current readiness', () => {
  const profile = {
    skillMastery: { 'D1-SKILL-01': 95, 'D2-SKILL-01': 60 },
    reviewBySkillId: {
      'D1-SKILL-01': review({ readiness: 90, dueAt: '2026-11-20T08:00:00.000Z' }),
    },
  } as Pick<PlayerProfile, 'skillMastery' | 'reviewBySkillId'>;
  assert.deepEqual(missingSkillPrerequisites(profile, ['D1-SKILL-01', 'D2-SKILL-01'], NOW), [
    'D1-SKILL-01',
    'D2-SKILL-01',
  ]);
});

test('Mastery: failed reviews are scheduled without increasing historical mastery', (t) => {
  const original = useGameStore.getState();
  t.after(() => useGameStore.setState(original, true));
  useGameStore.setState({
    profile: {
      ...original.profile,
      skillMastery: { 'D12-SKILL-01': 90 },
      reviewBySkillId: {},
      domainMastery: {},
    },
  });

  useGameStore.getState().recordSkillReview('D12-SKILL-01', 'D12-LEVEL-01', 45);
  const failed = useGameStore.getState().profile;
  assert.equal(failed.skillMastery?.['D12-SKILL-01'], 90);
  assert.equal(failed.reviewBySkillId?.['D12-SKILL-01']?.score, 45);
  assert.equal(failed.reviewBySkillId?.['D12-SKILL-01']?.intervalDays, 1);

  useGameStore.getState().recordSkillReview('D12-SKILL-01', 'D12-LEVEL-01', 95);
  assert.equal(useGameStore.getState().profile.skillMastery?.['D12-SKILL-01'], 95);
});

test('Retrieval queue: due reviews are ordered and future reviews are excluded', () => {
  const lesson = ALL_LESSONS[0];
  const profile = {
    reviewBySkillId: {
      'D1-SKILL-01': review({ dueAt: '2026-11-26T08:00:00.000Z', sourceId: lesson.id }),
      'D2-SKILL-01': review({ skillId: 'D2-SKILL-01', dueAt: '2026-11-27T08:00:00.000Z' }),
      'D5-SKILL-01': review({ skillId: 'D5-SKILL-01', dueAt: '2026-11-28T08:00:00.000Z' }),
    },
  } as Pick<PlayerProfile, 'reviewBySkillId'>;
  const due = learningRepo.getDueLessonReviews(profile, NOW);
  assert.deepEqual(due.map((item) => item.review.skillId), ['D1-SKILL-01', 'D2-SKILL-01']);
  assert.equal(due[0].lesson?.id, lesson.id);
  assert.equal(due[0].overdueDays, 1);
  assert.equal(due[0].readiness, 85);
});

test('Quiz scoring: unanswered and incorrect answers do not receive credit', () => {
  const questions: QuizQuestion[] = [
    { id: 'q1', type: 'pilihan-ganda', prompt: 'Pilih angka dua', options: ['2', '3'], correctAnswer: '2', explanation: 'Dua adalah 2.' },
    { id: 'q2', type: 'tebak-hasil', prompt: 'Hasil 1 + 1', correctAnswer: 2, explanation: 'Hasilnya dua.' },
  ];
  assert.equal(scoreQuiz(questions, { q1: '2' }), 50);
  assert.equal(isQuizAnswerCorrect(questions[1], ' 2 '), true);
  assert.equal(isQuizAnswerCorrect(questions[1], '3'), false);
});

test('Quiz scoring: ordered answers are compared without case or surrounding-space noise', () => {
  const question: QuizQuestion[] = [{
    id: 'order',
    type: 'urutkan-langkah',
    prompt: 'Urutkan langkah',
    correctAnswer: ['Buka', 'Isi', 'Kirim'],
    explanation: 'Urutan kerja yang benar.',
  }];
  assert.equal(scoreQuiz(question, { order: [' buka ', 'ISI', 'kirim'] }), 100);
  assert.equal(scoreQuiz(question, { order: ['Isi', 'Buka', 'Kirim'] }), 0);
});

test('Learning persistence: completion without a measured quiz does not invent 100', () => {
  const lessonId = ALL_LESSONS[ALL_LESSONS.length - 1].id;
  learningRepo.completeLesson(lessonId);
  assert.equal(learningRepo.getLessonProgress(lessonId).quizScore, undefined);
});
