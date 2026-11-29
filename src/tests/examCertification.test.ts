import test from 'node:test';
import assert from 'node:assert/strict';
import { CASE_FILES } from '../content/caseFiles';
import { EXAM_QUESTIONS, EXAM_TRACKS, ExamAnswer, getExamQuestions, scoreExamAnswers } from '../content/examQuestions';
import {
  calculateExamPercentage,
  findPracticalEvidence,
  reconcileExamAttempt,
  scoreExamAttempt,
  submitExamAnswer,
  ExamAttempt,
} from '../components/exam/ExamCertificationView';
import { useGameStore } from '../store/useGameStore';
import { ExamRecord, TierLevel } from '../types';

const TIERS = [1, 2, 3, 4, 5, 6, 7] as TierLevel[];

function practicalRecord(overrides: Partial<ExamRecord> = {}): ExamRecord {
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

function theoryRecord(score: number, id = 'theory-1'): ExamRecord {
  return practicalRecord({
    id,
    theoryScore: score,
    passed: score >= 80,
    certificateId: score >= 80 ? 'KTK-TEST-STABLE' : undefined,
  });
}

test('Exam content: all 28 tier-track combinations have five valid, distinct questions', () => {
  const ids = new Set<string>();
  const prompts = new Set<string>();
  let questionCount = 0;

  for (const tier of TIERS) {
    for (const track of EXAM_TRACKS) {
      const questions = EXAM_QUESTIONS[tier][track];
      assert.ok(questions.length >= 5, `Tier ${tier} ${track} needs at least five questions`);
      for (const question of questions) {
        assert.ok(!ids.has(question.id), `Duplicate question id: ${question.id}`);
        assert.ok(!prompts.has(question.question), `Duplicate question prompt: ${question.question}`);
        ids.add(question.id);
        prompts.add(question.question);
        assert.equal(question.options.length, 4);
        assert.equal(new Set(question.options.map((option) => option.text)).size, 4);
        assert.equal(question.options.filter((option) => option.isCorrect).length, 1);
      }
      questionCount += questions.length;
    }
  }

  assert.equal(questionCount, 140);
  for (const track of EXAM_TRACKS) {
    const banks = TIERS.map((tier) => JSON.stringify(EXAM_QUESTIONS[tier][track].map((question) => question.question)));
    assert.equal(new Set(banks).size, TIERS.length, `${track} must not reuse a bank across tiers`);
  }
});

test('Exam scoring: percentage uses every question and clamps invalid counts', () => {
  assert.equal(calculateExamPercentage(4, 5), 80);
  assert.equal(calculateExamPercentage(3, 5), 60);
  assert.equal(calculateExamPercentage(2, 3), 67);
  assert.equal(calculateExamPercentage(0, 5), 0);
  assert.equal(calculateExamPercentage(9, 5), 100);
  assert.equal(calculateExamPercentage(-1, 5), 0);
  assert.equal(calculateExamPercentage(1, 0), 0);
  assert.equal(calculateExamPercentage(Number.NaN, 5), 0);
});

test('Exam attempt: completion records once, uses all answers, and keeps the returned certificate id', () => {
  const questions = getExamQuestions(1, 'excel');
  const initial: ExamAttempt = {
    tier: 1,
    track: 'excel',
    caseId: 'case-t1-01-warung',
    answers: [],
    finished: false,
  };
  let attempt = initial;
  let calls = 0;
  const recordTheory = (answers: ExamAnswer[]): ExamRecord => {
    calls += 1;
    return theoryRecord(scoreExamAnswers(initial.tier, initial.track, answers) ?? 0);
  };

  for (let index = 0; index < questions.length; index += 1) {
    const option = index === questions.length - 1
      ? questions[index].options.find((item) => !item.isCorrect)!
      : questions[index].options.find((item) => item.isCorrect)!;
    attempt = submitExamAnswer(attempt, questions, option.id, recordTheory);
  }

  assert.equal(calls, 1);
  assert.equal(attempt.finished, true);
  assert.equal(attempt.answers.length, questions.length);
  assert.equal(attempt.score, 80);
  assert.equal(attempt.certificateId, 'KTK-TEST-STABLE');
  assert.equal(attempt.recordId, 'theory-1');
  assert.equal(submitExamAnswer(attempt, questions, 'a', recordTheory), attempt);
  assert.equal(calls, 1, 'A finished attempt must never be recorded again');
});

test('Exam attempt: failed attempt is recorded once without a certificate', () => {
  const questions = getExamQuestions(2, 'web');
  let attempt: ExamAttempt = {
    tier: 2,
    track: 'web',
    caseId: 'case-t2-02-lesprivat',
    answers: [],
    finished: false,
  };
  let calls = 0;
  for (const question of questions) {
    const wrong = question.options.find((option) => !option.isCorrect)!;
    attempt = submitExamAnswer(attempt, questions, wrong.id, (answers) => {
      calls += 1;
      return theoryRecord(scoreExamAnswers(attempt.tier, attempt.track, answers) ?? 0);
    });
  }
  assert.equal(calls, 1);
  assert.equal(attempt.score, 0);
  assert.equal(attempt.certificateId, undefined);
  assert.equal(submitExamAnswer(attempt, questions, 'a', () => {
    calls += 1;
    return theoryRecord(100);
  }), attempt);
  assert.equal(calls, 1);
});

test('Exam result hydration: durable record is authoritative and stale or forged sessions are rejected', () => {
  const questions = getExamQuestions(1, 'excel');
  const answers = questions.map((question, index) => ({
    questionId: question.id,
    optionId: question.options.find((option) => option.isCorrect === (index < questions.length - 1))!.id,
  }));
  const record = theoryRecord(80, 'durable-result');
  const attempt: ExamAttempt = {
    tier: 1,
    track: 'excel',
    caseId: record.practicalCaseId,
    answers,
    finished: true,
    recordId: record.id,
    score: 100,
    certificateId: 'KTK-FORGED',
    attemptedAt: '2099-01-01T00:00:00.000Z',
  };

  const restored = reconcileExamAttempt(attempt, [record], questions);
  assert.equal(restored?.score, 80);
  assert.equal(restored?.certificateId, record.certificateId);
  assert.equal(restored?.attemptedAt, record.attemptedAt);
  assert.equal(reconcileExamAttempt(attempt, [], questions), null);
  assert.equal(reconcileExamAttempt({ ...attempt, recordId: 'another-record' }, [record], questions), null);
  assert.equal(reconcileExamAttempt({ ...attempt, answers: answers.map((answer, index) => ({
    ...answer,
    optionId: questions[index].options.find((option) => option.isCorrect)!.id,
  })) }, [record], questions), null, 'Answers must reproduce the durable score');
  assert.equal(reconcileExamAttempt(attempt, [{ ...record, passed: false }], questions), null);
  assert.equal(scoreExamAttempt({ ...attempt, finished: false }, questions), 80);

  const active: ExamAttempt = { ...attempt, finished: false, recordId: undefined };
  assert.equal(reconcileExamAttempt(active, [], questions), null, 'An active session cannot cross profiles');
  assert.equal(reconcileExamAttempt(active, [practicalRecord()], questions), active);
});

test('Practical gate: evidence must match tier, track, case, and the store practicalPassed flag', () => {
  const evidence = practicalRecord();
  assert.equal(findPracticalEvidence([evidence], 1, 'excel', evidence.practicalCaseId), evidence);
  assert.equal(findPracticalEvidence([evidence], 2, 'excel', evidence.practicalCaseId), undefined);
  assert.equal(findPracticalEvidence([evidence], 1, 'word', evidence.practicalCaseId), undefined);
  assert.equal(findPracticalEvidence([evidence], 1, 'excel', 'another-case'), undefined);
  assert.equal(findPracticalEvidence([practicalRecord({ practicalPassed: false })], 1, 'excel', evidence.practicalCaseId), undefined);
  assert.equal(findPracticalEvidence([theoryRecord(60)], 1, 'excel', evidence.practicalCaseId)?.id, 'theory-1');
});

function answersForScore(tier: TierLevel, track: ExamAttempt['track'], score: number): ExamAnswer[] {
  return getExamQuestions(tier, track).map((question, index) => ({
    questionId: question.id,
    optionId: question.options.find((option) => option.isCorrect === (index < score / 20))!.id,
  }));
}

function submitWarungSolution(): void {
  const caseId = 'case-t1-01-warung';
  const caseItem = CASE_FILES.find((item) => item.id === caseId)!;
  const existing = useGameStore.getState().caseWorkByCaseId[caseId];
  const sheet = { ...existing.sheet };
  for (const [cell, raw] of Object.entries(caseItem.checkSolution?.excel ?? {})) {
    sheet[cell] = { ...sheet[cell], raw };
  }
  useGameStore.getState().updateCaseWork(caseId, {
    sheet,
    clarificationAnswers: { q1: 'opt-a' },
    handoverNote: 'Subtotal dan total belanja sudah dihitung dengan rumus. Hasilnya diperiksa ulang dan siap diserahkan.',
  });
}

test('Store integration: measured matching practical evidence is required exactly once for theory', async () => {
  const store = useGameStore.getState();
  store.resetProgress();
  store.setView('exam');

  const practicalCase = CASE_FILES.find((item) => item.tier === 1 && item.module === 'excel')!;
  assert.equal(store.startPracticalExam(2, 'excel'), false, 'Locked tiers cannot start a practical exam');
  assert.equal(store.startPracticalExam(1, 'excel'), true);
  assert.deepEqual(useGameStore.getState().pendingExam, { tier: 1, track: 'excel', caseId: practicalCase.id });
  assert.equal(useGameStore.getState().currentView, 'case-file');
  assert.equal(useGameStore.getState().returnView, 'exam');

  const blank = await useGameStore.getState().completeCaseWork(practicalCase.id);
  assert.ok(blank);
  assert.ok(blank.evaluation.blockers.length > 0, 'Blank work cannot complete directly');
  assert.equal(useGameStore.getState().recordTheoryExam(1, 'excel', practicalCase.id, answersForScore(1, 'excel', 100)), null, 'Theory cannot invent practical evidence');
  assert.equal(useGameStore.getState().pendingExam?.caseId, practicalCase.id);

  useGameStore.getState().closeCaseFile();
  assert.equal(useGameStore.getState().currentView, 'exam');
  assert.equal(useGameStore.getState().pendingExam?.caseId, practicalCase.id);

  submitWarungSolution();
  const completion = await useGameStore.getState().completePracticalExam(practicalCase.id);
  assert.equal(completion?.evaluation.blockers.length, 0);
  assert.equal(completion?.rewarded, true);
  assert.equal(useGameStore.getState().pendingExam, null);
  assert.equal(useGameStore.getState().profile.reviewBySkillId?.['D1-SKILL-01']?.score, 100, 'Mastery uses measured rubric, not an invented 85');
  const xpAfterPractical = useGameStore.getState().profile.xp;
  const replay = await useGameStore.getState().completeCaseWork(practicalCase.id);
  assert.equal(replay?.evaluation.blockers.length, 0);
  assert.equal(replay?.rewarded, false);
  assert.equal(useGameStore.getState().profile.xp, xpAfterPractical, 'Repeated case completion cannot farm XP');

  assert.equal(useGameStore.getState().startPracticalExam(1, 'excel'), true);
  const unrelatedCase = CASE_FILES.find((item) => item.tier === 1 && item.module === 'word')!;
  assert.equal(useGameStore.getState().startCaseFile(unrelatedCase.id, { force: true }), true);
  useGameStore.getState().updateCaseWork(unrelatedCase.id, {
    handoverNote: 'Berkas kasus lain sudah diubah dan ringkasannya ditulis.',
  });
  const unrelated = await useGameStore.getState().completeCaseWork(unrelatedCase.id);
  assert.ok(unrelated && unrelated.evaluation.blockers.length > 0);
  assert.deepEqual(useGameStore.getState().pendingExam, {
    tier: 1,
    track: 'excel',
    caseId: practicalCase.id,
  }, 'Completing another case must preserve a pending exam');
  assert.equal(useGameStore.getState().startPracticalExam(1, 'word'), false, 'A different practical exam cannot overwrite a pending one');

  assert.equal(useGameStore.getState().startPracticalExam(1, 'excel'), true);
  const repeatedPractical = await useGameStore.getState().completeCaseWork(practicalCase.id);
  assert.equal(repeatedPractical?.evaluation.blockers.length, 0);
  assert.equal(useGameStore.getState().pendingExam, null);
  const evidence = findPracticalEvidence(useGameStore.getState().profile.examRecords ?? [], 1, 'excel', practicalCase.id);
  assert.equal(evidence?.practicalCaseId, practicalCase.id);
  assert.equal(evidence?.practicalPassed, true);
  assert.equal(useGameStore.getState().profile.examRecords?.filter((record) =>
    record.tier === 1 && record.track === 'excel' && record.practicalCaseId === practicalCase.id && record.practicalPassed
  ).length, 1, 'Repeated practical completion must not duplicate evidence');

  assert.equal(useGameStore.getState().recordTheoryExam(2, 'excel', practicalCase.id, answersForScore(2, 'excel', 100)), null, 'Tier must match the case');
  assert.equal(useGameStore.getState().recordTheoryExam(1, 'word', practicalCase.id, answersForScore(1, 'word', 100)), null, 'Track must match the case');
  const first = useGameStore.getState().recordTheoryExam(1, 'excel', practicalCase.id, answersForScore(1, 'excel', 80));
  assert.ok(first);
  assert.equal(first.theoryScore, 80);
  assert.equal(first.passed, true);
  assert.match(first.certificateId ?? '', /^KTK-1-EXCEL-/);
  const xpAfterFirstPass = useGameStore.getState().profile.xp;
  const second = useGameStore.getState().recordTheoryExam(1, 'excel', practicalCase.id, answersForScore(1, 'excel', 100));
  assert.ok(second);
  assert.equal(second.passed, true);
  assert.equal(useGameStore.getState().profile.xp, xpAfterFirstPass, 'Certification reward is awarded once per track and tier');
  assert.equal(useGameStore.getState().profile.examRecords?.filter((record) => typeof record.theoryScore === 'number').length, 2);
});

test('Case completion: concurrent submissions reward once and stale work changes cancel evaluation', async () => {
  useGameStore.getState().resetProgress();
  const caseId = 'case-t1-01-warung';
  assert.equal(useGameStore.getState().startPracticalExam(1, 'excel'), true);
  submitWarungSolution();
  const beforeXp = useGameStore.getState().profile.xp;
  const results = await Promise.all([
    useGameStore.getState().completePracticalExam(caseId),
    useGameStore.getState().completePracticalExam(caseId),
  ]);
  assert.equal(results.filter((result) => result !== null).length, 1, 'Only one synchronous transaction may commit');
  assert.equal(results.filter((result) => result?.rewarded).length, 1);
  assert.equal(useGameStore.getState().profile.xp, beforeXp + 120);
  assert.equal(useGameStore.getState().profile.examRecords?.filter((record) => record.practicalPassed).length, 1);

  useGameStore.getState().resetCaseWork(caseId);
  submitWarungSolution();
  const completion = useGameStore.getState().completeCaseWork(caseId);
  useGameStore.getState().updateCaseWork(caseId, { handoverNote: 'Catatan berubah saat penilaian berjalan.' });
  assert.equal(await completion, null, 'A newer draft must not be overwritten by an older evaluation');
  assert.equal(useGameStore.getState().caseWorkByCaseId[caseId].handoverNote, 'Catatan berubah saat penilaian berjalan.');
});

test('Case drafts: delayed editor writes cannot cross profiles or case instances', () => {
  useGameStore.getState().resetProgress();
  const caseId = 'case-t1-01-warung';
  assert.equal(useGameStore.getState().startCaseFile(caseId, { force: true }), true);
  const originalProfileId = useGameStore.getState().activeProfileId;
  const work = useGameStore.getState().caseWorkByCaseId[caseId];
  const context = { profileId: originalProfileId, startedAt: work.startedAt };
  try {
    useGameStore.setState({ activeProfileId: 'another-profile' });
    useGameStore.getState().updateCaseWork(caseId, { handoverNote: 'Tidak boleh masuk.' }, context);
    assert.equal(useGameStore.getState().caseWorkByCaseId[caseId], work);
  } finally {
    useGameStore.setState({ activeProfileId: originalProfileId });
  }
  useGameStore.getState().updateCaseWork(caseId, { handoverNote: 'Draf profil yang benar.' }, context);
  assert.equal(useGameStore.getState().caseWorkByCaseId[caseId].handoverNote, 'Draf profil yang benar.');

  useGameStore.getState().resetCaseWork(caseId);
  useGameStore.getState().updateCaseWork(caseId, { handoverNote: 'Draf instance lama.' }, context);
  assert.equal(useGameStore.getState().caseWorkByCaseId[caseId].handoverNote, '');
});
