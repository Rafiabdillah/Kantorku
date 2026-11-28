import React, { useEffect, useRef, useState } from 'react';
import { useGameStore } from '../../store/useGameStore';
import { ExamRecord, TIERS, TierLevel } from '../../types';
import { CASE_FILES } from '../../content/caseFiles';
import { EXAM_TRACKS, ExamAnswer, ExamQuestion, ExamTrack, getExamQuestions, scoreExamAnswers } from '../../content/examQuestions';
import { sound } from '../../services/sound';
import confetti from 'canvas-confetti';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  BookOpenCheck,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  Code2,
  FileText,
  Globe2,
  LockKeyhole,
  Printer,
  RotateCcw,
  ShieldCheck,
  Sheet,
  XCircle,
} from 'lucide-react';

const SESSION_KEY = 'kantorku:exam-session:v1';
const TIER_LEVELS = [1, 2, 3, 4, 5, 6, 7] as TierLevel[];

const TRACKS: { id: ExamTrack; label: string; icon: typeof Sheet }[] = [
  { id: 'excel', label: 'Excel Bisnis & Analisis Data', icon: Sheet },
  { id: 'web', label: 'Web Frontend (HTML & CSS)', icon: Globe2 },
  { id: 'coding', label: 'JavaScript Pemrograman Kantor', icon: Code2 },
  { id: 'word', label: 'Word Bisnis & Standar Akademik', icon: FileText },
];

export interface ExamAttempt {
  tier: TierLevel;
  track: ExamTrack;
  caseId: string;
  answers: ExamAnswer[];
  finished: boolean;
  score?: number;
  certificateId?: string;
  recordId?: string;
  attemptedAt?: string;
}

interface ExamSession {
  profileId: string;
  tier: TierLevel;
  track: ExamTrack;
  attempt: ExamAttempt | null;
}

type ExamSessionInput = Omit<ExamSession, 'profileId'>;

export function calculateExamPercentage(correct: number, total: number): number {
  if (!Number.isFinite(correct) || !Number.isFinite(total) || total <= 0) return 0;
  return Math.round((Math.max(0, Math.min(correct, total)) / total) * 100);
}

/** Only a store record tied to the exact tier, track, and case is evidence. */
export function findPracticalEvidence(
  records: ExamRecord[],
  tier: TierLevel,
  track: ExamTrack,
  caseId: string,
): ExamRecord | undefined {
  const matches = records
    .filter((record) =>
      record.tier === tier
      && record.track === track
      && record.practicalCaseId === caseId
      && record.practicalPassed === true,
    )
    .sort((a, b) => Date.parse(b.attemptedAt) - Date.parse(a.attemptedAt));
  return matches.find((record) => record.theoryScore === undefined) ?? matches[0];
}

/**
 * Synchronous attempt transition. The ref in the view calls this before a
 * second click can render, and finished attempts can never be recorded again.
 */
export function scoreExamAttempt(attempt: ExamAttempt, questions: ExamQuestion[]): number | null {
  if (attempt.finished || questions.length === 0 || attempt.answers.length !== questions.length) return null;
  const valid = attempt.answers.every((answer, index) => {
    const question = questions[index];
    return question?.id === answer.questionId
      && question.options.some((option) => option.id === answer.optionId);
  });
  if (!valid) return null;
  return scoreExamAnswers(attempt.tier, attempt.track, attempt.answers) ?? 0;
}

export function reconcileExamAttempt(
  attempt: ExamAttempt,
  records: ExamRecord[],
  questions: ExamQuestion[],
): ExamAttempt | null {
  if (attempt.finished) {
    const record = records.find((item) => item.id === attempt.recordId);
    if (!record
      || record.tier !== attempt.tier
      || record.track !== attempt.track
      || record.practicalCaseId !== attempt.caseId
      || typeof record.theoryScore !== 'number'
      || record.passed !== (record.theoryScore >= 80)
      || (record.passed && !record.certificateId)
      || scoreExamAttempt({ ...attempt, finished: false }, questions) !== record.theoryScore) {
      return null;
    }
    return {
      ...attempt,
      score: record.theoryScore,
      certificateId: record.certificateId,
      attemptedAt: record.attemptedAt,
    };
  }
  return findPracticalEvidence(records, attempt.tier, attempt.track, attempt.caseId)
    ? attempt
    : null;
}

export function submitExamAnswer(
  attempt: ExamAttempt,
  questions: ExamQuestion[],
  optionId: string,
  recordTheory: (answers: ExamAnswer[]) => ExamRecord,
): ExamAttempt {
  if (attempt.finished) return attempt;
  const question = questions[attempt.answers.length];
  if (!question || attempt.answers.some((answer) => answer.questionId === question.id)) return attempt;
  const option = question.options.find((item) => item.id === optionId);
  if (!option) return attempt;

  const answers = [...attempt.answers, { questionId: question.id, optionId }];
  if (answers.length < questions.length) return { ...attempt, answers };

  const score = scoreExamAttempt({ ...attempt, answers }, questions);
  if (score === null) return attempt;
  const record = recordTheory(answers);
  if (record.theoryScore !== score) throw new Error('Stored exam score does not match the verified answers');
  return {
    ...attempt,
    answers,
    finished: true,
    score,
    certificateId: record.certificateId,
    recordId: record.id,
    attemptedAt: record.attemptedAt,
  };
}

function isTier(value: unknown): value is TierLevel {
  return typeof value === 'number' && TIER_LEVELS.includes(value as TierLevel);
}

function isTrack(value: unknown): value is ExamTrack {
  return typeof value === 'string' && EXAM_TRACKS.includes(value as ExamTrack);
}

function isValidAttempt(value: unknown): value is ExamAttempt {
  if (!value || typeof value !== 'object') return false;
  const attempt = value as ExamAttempt;
  if (!isTier(attempt.tier) || !isTrack(attempt.track) || typeof attempt.caseId !== 'string' || !Array.isArray(attempt.answers)) {
    return false;
  }
  const practicalCase = CASE_FILES.find((item) => item.tier === attempt.tier && item.module === attempt.track);
  const questions = getExamQuestions(attempt.tier, attempt.track);
  if (!practicalCase || practicalCase.id !== attempt.caseId) return false;
  if (attempt.answers.length > questions.length) return false;
  if (attempt.finished && attempt.answers.length !== questions.length) return false;
  return attempt.answers.every((answer, index) => {
    const question = questions[index];
    return question?.id === answer.questionId && question.options.some((option) => option.id === answer.optionId);
  });
}

function loadSession(pendingExam: { tier: TierLevel; track: ExamTrack } | null, profileId: string): ExamSession {
  const fallback: ExamSession = { profileId, tier: pendingExam?.tier ?? 1, track: pendingExam?.track ?? 'excel', attempt: null };
  try {
    const raw = sessionStorage.getItem(`${SESSION_KEY}:${profileId}`);
    if (!raw) return fallback;
    const saved = JSON.parse(raw) as Partial<ExamSession>;
    if (saved.profileId !== profileId || !isTier(saved.tier) || !isTrack(saved.track)) return fallback;
    const candidate = saved.attempt == null ? null : isValidAttempt(saved.attempt) ? saved.attempt : null;
    const savedAttempt = candidate && candidate.tier === saved.tier && candidate.track === saved.track ? candidate : null;
    if (pendingExam) {
      return { ...fallback, tier: pendingExam.tier, track: pendingExam.track };
    }
    return { profileId, tier: saved.tier, track: saved.track, attempt: savedAttempt };
  } catch {
    return fallback;
  }
}

function saveSession(session: ExamSession) {
  try {
    sessionStorage.setItem(`${SESSION_KEY}:${session.profileId}`, JSON.stringify(session));
  } catch {
    // The store still holds all durable evidence and completed exam records.
  }
}

function formatDate(value?: string): string {
  if (!value) return 'tanggal tidak tercatat';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? 'tanggal tidak tercatat' : date.toLocaleDateString('id-ID');
}

function byNewest(a: ExamRecord, b: ExamRecord): number {
  return Date.parse(b.attemptedAt) - Date.parse(a.attemptedAt);
}

const focusClass = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2';
const primaryButtonClass = `inline-flex items-center justify-center gap-2 min-h-11 px-4 py-2.5 bg-emerald-700 hover:bg-emerald-800 text-white font-bold text-xs rounded-xl shadow-sm transition cursor-pointer disabled:bg-slate-300 disabled:text-slate-600 disabled:shadow-none disabled:cursor-not-allowed ${focusClass}`;
const secondaryButtonClass = `inline-flex items-center justify-center gap-2 min-h-11 px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 font-semibold text-xs rounded-xl transition cursor-pointer disabled:text-slate-400 disabled:cursor-not-allowed ${focusClass}`;

export const ExamCertificationView: React.FC = () => {
  const {
    profile,
    activeProfileId,
    pendingExam,
    setView,
    startPracticalExam,
  } = useGameStore();
  const [session, setSession] = useState<ExamSession>(() => loadSession(pendingExam, activeProfileId));
  const sessionRef = useRef(session);
  const [error, setError] = useState('');

  const records = profile.examRecords ?? [];
  const selectedTier = session.tier;
  const selectedTrack = session.track;
  const selectedTrackInfo = TRACKS.find((track) => track.id === selectedTrack) ?? TRACKS[0];
  const storedAttempt = session.attempt;
  const questions = getExamQuestions(selectedTier, selectedTrack);
  const attempt = storedAttempt ? reconcileExamAttempt(storedAttempt, records, questions) : null;
  const matchingRecords = records.filter((record) => record.tier === selectedTier && record.track === selectedTrack);
  const theoryRecords = matchingRecords.filter((record) => typeof record.theoryScore === 'number').sort(byNewest);
  const practicalRecords = matchingRecords.filter((record) => record.theoryScore === undefined && record.practicalPassed === true).sort(byNewest);
  const certificateRecords = matchingRecords.filter((record) => record.passed && record.certificateId).sort(byNewest);
  const practicalCase = CASE_FILES.find((item) => item.tier === selectedTier && item.module === selectedTrack);
  const practicalEvidence = practicalCase
    ? findPracticalEvidence(records, selectedTier, selectedTrack, practicalCase.id)
    : undefined;
  const pendingCase = pendingExam ? CASE_FILES.find((item) => item.id === pendingExam.caseId) : undefined;
  const latestTheoryScore = theoryRecords[0]?.theoryScore;
  const bestTheoryScore = theoryRecords.length > 0 ? Math.max(...theoryRecords.map((record) => record.theoryScore ?? 0)) : undefined;
  const isAttemptActive = Boolean(attempt && !attempt.finished);
  const currentQuestion = attempt && !attempt.finished ? questions[attempt.answers.length] : undefined;

  const commitSession = (next: ExamSessionInput) => {
    const session = { ...next, profileId: activeProfileId };
    sessionRef.current = session;
    setSession(session);
    saveSession(session);
  };

  useEffect(() => {
    if (storedAttempt && !attempt) {
      commitSession({ ...sessionRef.current, attempt: null });
    }
  }, [storedAttempt, attempt]);

  const selectTrack = (track: ExamTrack) => {
    if (pendingExam || isAttemptActive) return;
    sound.playClick();
    setError('');
    commitSession({ tier: selectedTier, track, attempt: null });
  };

  const handleStartPractical = (tier: TierLevel) => {
    setError('');
    if (pendingExam) {
      if (!startPracticalExam(pendingExam.tier, pendingExam.track)) {
        setError('Kasus praktik tidak dapat dibuka. Periksa data kasus lalu coba lagi.');
      }
      return;
    }
    if (profile.currentTier < tier) return;
    const caseItem = CASE_FILES.find((item) => item.tier === tier && item.module === selectedTrack);
    if (caseItem && findPracticalEvidence(records, tier, selectedTrack, caseItem.id)) return;
    commitSession({ tier, track: selectedTrack, attempt: null });
    if (!startPracticalExam(tier, selectedTrack)) {
      setError('Kasus praktik untuk kombinasi ini belum tersedia.');
    }
  };

  const handleStartTheory = (tier: TierLevel) => {
    if (profile.currentTier < tier || isAttemptActive || pendingExam) return;
    const caseItem = CASE_FILES.find((item) => item.tier === tier && item.module === selectedTrack);
    const evidence = caseItem ? findPracticalEvidence(records, tier, selectedTrack, caseItem.id) : undefined;
    const tierQuestions = getExamQuestions(tier, selectedTrack);
    if (!evidence || tierQuestions.length < 5) return;

    sound.playClick();
    setError('');
    commitSession({
      tier,
      track: selectedTrack,
      attempt: {
        tier,
        track: selectedTrack,
        caseId: evidence.practicalCaseId,
        answers: [],
        finished: false,
      },
    });
  };

  const handleAnswer = (optionId: string) => {
    const currentAttempt = sessionRef.current.attempt;
    if (!currentAttempt || currentAttempt.finished) return;
    const caseItem = CASE_FILES.find((item) => item.id === currentAttempt.caseId);
    const currentRecords = useGameStore.getState().profile.examRecords ?? [];
    const evidence = caseItem
      ? findPracticalEvidence(currentRecords, currentAttempt.tier, currentAttempt.track, caseItem.id)
      : undefined;
    if (!evidence) {
      setError('Bukti praktik untuk ujian ini tidak lagi tersedia. Ujian tidak dicatat.');
      return;
    }

    sound.playClick();
    try {
      const nextAttempt = submitExamAnswer(
        currentAttempt,
        getExamQuestions(currentAttempt.tier, currentAttempt.track),
        optionId,
        (answers) => {
          const record = useGameStore.getState().recordTheoryExam(currentAttempt.tier, currentAttempt.track, currentAttempt.caseId, answers);
          if (!record) throw new Error('Practical evidence is no longer valid');
          return record;
        },
      );
      commitSession({ ...sessionRef.current, attempt: nextAttempt });
      if (nextAttempt.finished) {
        if ((nextAttempt.score ?? 0) >= 80) {
          sound.playSuccess();
          confetti({ particleCount: 90, spread: 70 });
        } else {
          sound.playError();
        }
      }
    } catch {
      setError('Nilai ujian gagal disimpan. Coba jawab sekali lagi.');
    }
  };

  const cancelAttempt = () => {
    sound.playClick();
    commitSession({ ...sessionRef.current, attempt: null });
    setError('');
  };

  const returnToList = () => {
    sound.playClick();
    commitSession({ ...sessionRef.current, attempt: null });
    setError('');
  };

  return (
    <div className="flex flex-col gap-4 md:gap-6 w-full max-w-4xl mx-auto pb-12">
      <style>{`@media print { body * { visibility: hidden !important; } #printable-certificate, #printable-certificate * { visibility: visible !important; } #printable-certificate { position: fixed; inset: 0; width: 100%; max-height: 100vh; overflow: visible; border-radius: 0; box-shadow: none; } }`}</style>

      <header className="flex items-center justify-between gap-3 bg-white rounded-3xl p-4 md:p-6 border border-slate-200/80 shadow-xs">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => {
              sound.playClick();
              setView('office');
            }}
            aria-label="Kembali ke kantor"
            className={`inline-flex items-center justify-center min-w-11 min-h-11 p-2 shrink-0 hover:bg-slate-100 rounded-xl text-slate-500 cursor-pointer transition ${focusClass}`}
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div className="min-w-0">
            <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 uppercase">Ujian Sertifikasi Resmi</span>
            <h1 className="text-lg md:text-xl font-extrabold text-slate-900 mt-1">Sertifikasi Kompetensi PT Maju Sejahtera</h1>
          </div>
        </div>
      </header>

      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-2xl border border-rose-200 bg-rose-50 p-3 text-xs font-semibold text-rose-800">
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {pendingExam && (
        <section aria-live="polite" className="rounded-2xl border border-amber-200 bg-amber-50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <Clock3 className="w-5 h-5 text-amber-700 mt-0.5 shrink-0" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-extrabold text-amber-950">Ujian praktik sedang berjalan</h2>
              <p className="text-xs text-amber-900 mt-1 break-words">
                Tier {pendingExam.tier} · {TRACKS.find((track) => track.id === pendingExam.track)?.label} · {pendingCase?.title ?? pendingExam.caseId}
              </p>
              <p className="text-[11px] text-amber-800 mt-1">Progres tersimpan di ruang kasus. Selesaikan dan setujui serah terima untuk membuka ujian teori.</p>
            </div>
          </div>
          <button type="button" onClick={() => handleStartPractical(pendingExam.tier)} className={`${primaryButtonClass} shrink-0 bg-amber-700 hover:bg-amber-800`}>
            Lanjutkan Kasus
          </button>
        </section>
      )}

      {!attempt && (
        <div className="space-y-4">
          <section className="bg-white rounded-2xl p-4 border border-slate-200/80 shadow-xs">
            <h2 className="text-xs font-bold text-slate-700 mb-2">Pilih Jalur Spesialisasi Sertifikasi:</h2>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              {TRACKS.map((track) => {
                const Icon = track.icon;
                return (
                  <button
                    key={track.id}
                    type="button"
                    onClick={() => selectTrack(track.id)}
                    disabled={Boolean(pendingExam) || isAttemptActive}
                    aria-pressed={selectedTrack === track.id}
                    className={`min-h-11 p-3 rounded-xl border text-left transition flex items-center gap-2.5 cursor-pointer disabled:cursor-not-allowed ${focusClass} ${
                      selectedTrack === track.id
                        ? 'bg-emerald-50 border-emerald-500 text-emerald-950 font-bold shadow-xs'
                        : 'bg-slate-50 border-slate-200/80 text-slate-700 hover:bg-slate-100 font-medium'
                    }`}
                  >
                    <Icon className="w-5 h-5 shrink-0" aria-hidden="true" />
                    <span className="text-[11px] leading-tight">{track.label}</span>
                  </button>
                );
              })}
            </div>
          </section>

          <section aria-labelledby="exam-path-status" className="bg-white rounded-2xl p-4 md:p-5 border border-slate-200/80 shadow-xs">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
              <div className="flex items-start gap-3 min-w-0">
                {practicalEvidence ? <CheckCircle2 className="w-6 h-6 text-emerald-700 shrink-0" aria-hidden="true" /> : <ClipboardCheck className="w-6 h-6 text-slate-500 shrink-0" aria-hidden="true" />}
                <div>
                  <h2 id="exam-path-status" className="text-sm font-extrabold text-slate-900">Status Jalur Tier {selectedTier}</h2>
                  <p className="text-xs text-slate-600 mt-1">{selectedTrackInfo.label}</p>
                  <p className="text-xs font-semibold text-slate-800 mt-2">
                    Praktik: {practicalEvidence ? `lulus (${practicalEvidence.practicalCaseId})` : pendingExam ? 'sedang berjalan' : 'belum memiliki bukti kelulusan'}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-1">Bukti praktik tercatat: {practicalRecords.length} · Percobaan teori: {theoryRecords.length}</p>
                </div>
              </div>
              <dl className="grid grid-cols-2 gap-2 text-center shrink-0">
                <div className="rounded-xl bg-slate-50 px-3 py-2">
                  <dt className="text-[10px] font-semibold text-slate-500">Nilai Terakhir</dt>
                  <dd className="text-sm font-extrabold text-slate-900">{latestTheoryScore === undefined ? '—' : `${latestTheoryScore}%`}</dd>
                </div>
                <div className="rounded-xl bg-slate-50 px-3 py-2">
                  <dt className="text-[10px] font-semibold text-slate-500">Nilai Terbaik</dt>
                  <dd className="text-sm font-extrabold text-slate-900">{bestTheoryScore === undefined ? '—' : `${bestTheoryScore}%`}</dd>
                </div>
              </dl>
            </div>
          </section>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {TIER_LEVELS.map((tier) => {
              const tierInfo = TIERS[tier];
              const eligible = profile.currentTier >= tier;
              const caseItem = CASE_FILES.find((item) => item.tier === tier && item.module === selectedTrack);
              const evidence = caseItem ? findPracticalEvidence(records, tier, selectedTrack, caseItem.id) : undefined;
              const tierTheoryRecords = records.filter((record) => record.tier === tier && record.track === selectedTrack && typeof record.theoryScore === 'number');
              const tierCertificate = records.find((record) => record.tier === tier && record.track === selectedTrack && record.passed && record.certificateId);
              const questionCount = getExamQuestions(tier, selectedTrack).length;

              return (
                <article key={tier} className={`p-5 rounded-3xl border flex flex-col justify-between min-h-[210px] ${eligible ? 'bg-white border-slate-200 shadow-sm' : 'bg-slate-50 border-slate-200/60'}`}>
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold px-2 py-1 rounded-full bg-slate-100 text-slate-700">Tier {tier}</span>
                      {tierCertificate ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700"><ShieldCheck className="w-4 h-4" aria-hidden="true" />Tersertifikasi</span>
                      ) : eligible ? (
                        <span className="text-[11px] font-semibold text-slate-500">Tier terbuka</span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500"><LockKeyhole className="w-3.5 h-3.5" aria-hidden="true" />Terkunci</span>
                      )}
                    </div>
                    <h3 className="font-extrabold text-base text-slate-900 mt-2">{tierInfo.title}</h3>
                    <p className="text-xs text-slate-500 mt-1">{tierInfo.description}</p>
                    <div className="mt-3 space-y-1.5 text-[11px]">
                      <p className={`flex items-start gap-1.5 font-semibold ${evidence ? 'text-emerald-700' : 'text-slate-600'}`}>
                        {evidence ? <CheckCircle2 className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden="true" /> : <Clock3 className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden="true" />}
                        {evidence ? `Praktik lulus: ${caseItem?.title ?? evidence.practicalCaseId}` : 'Praktik: belum lulus'}
                      </p>
                      <p className="text-slate-500">{questionCount} soal teori tanpa bantuan · Nilai minimum 80% · {tierTheoryRecords.length} percobaan teori</p>
                    </div>
                  </div>

                  <div className="pt-4 mt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    {!eligible ? (
                      <span className="text-xs text-slate-500 font-medium">Belum memenuhi syarat tier</span>
                    ) : evidence ? (
                      <button type="button" onClick={() => handleStartTheory(tier)} disabled={isAttemptActive || Boolean(pendingExam)} className={primaryButtonClass}>
                        <BookOpenCheck className="w-4 h-4" aria-hidden="true" />
                        {tierCertificate ? 'Ulangi Ujian Teori' : 'Mulai Ujian Teori'}
                      </button>
                    ) : (
                      <button type="button" onClick={() => handleStartPractical(tier)} disabled={Boolean(pendingExam) || !caseItem} className={primaryButtonClass}>
                        <ClipboardCheck className="w-4 h-4" aria-hidden="true" />
                        {pendingExam ? 'Selesaikan Praktik Berjalan' : caseItem ? 'Mulai Ujian Praktik' : 'Kasus Praktik Belum Tersedia'}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          {certificateRecords.length > 0 && (
            <section aria-labelledby="certificate-records" className="bg-white rounded-2xl p-4 md:p-5 border border-slate-200/80 shadow-xs">
              <h2 id="certificate-records" className="text-sm font-extrabold text-slate-900 flex items-center gap-2"><Award className="w-4 h-4 text-amber-700" aria-hidden="true" />Riwayat Sertifikat Jalur Ini</h2>
              <ul className="mt-3 divide-y divide-slate-100">
                {certificateRecords.map((record) => (
                  <li key={`${record.id}-${record.certificateId}`} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-mono font-bold text-slate-900 break-all">{record.certificateId}</p>
                      <p className="text-[11px] text-slate-500 mt-1">Tier {record.tier} · {formatDate(record.passedAt ?? record.attemptedAt)} · Praktik {record.practicalCaseId}</p>
                    </div>
                    <span className="font-bold text-emerald-700 shrink-0">Nilai {record.theoryScore ?? '—'}%</span>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}

      {attempt && !attempt.finished && currentQuestion && (
        <section aria-labelledby="current-question" className="bg-white rounded-3xl p-5 md:p-8 border border-slate-200 shadow-md space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <p className="text-xs font-bold text-slate-500">Soal {attempt.answers.length + 1} dari {questions.length} · Tier {attempt.tier} · {TRACKS.find((track) => track.id === attempt.track)?.label}</p>
            <span className="text-xs font-semibold bg-rose-50 text-rose-700 px-2 py-1 rounded-md w-fit">Mode ujian tanpa bantuan</span>
          </div>
          <div role="progressbar" aria-label="Kemajuan ujian teori" aria-valuemin={0} aria-valuemax={questions.length} aria-valuenow={attempt.answers.length} className="h-2 rounded-full bg-slate-100 overflow-hidden">
            <div className="h-full bg-emerald-600 transition-all" style={{ width: `${(attempt.answers.length / questions.length) * 100}%` }} />
          </div>
          <h2 id="current-question" className="text-base font-bold text-slate-900 leading-relaxed">{currentQuestion.question}</h2>
          <div className="space-y-2">
            {currentQuestion.options.map((option) => (
              <button
                key={option.id}
                type="button"
                onClick={() => handleAnswer(option.id)}
                className={`w-full min-h-11 text-left p-3.5 rounded-2xl border border-slate-200 hover:border-emerald-500 hover:bg-emerald-50/50 text-slate-800 text-xs font-medium transition cursor-pointer ${focusClass}`}
              >
                {option.text}
              </button>
            ))}
          </div>
          <button type="button" onClick={cancelAttempt} className={secondaryButtonClass}>
            <XCircle className="w-4 h-4" aria-hidden="true" />Batalkan Ujian
          </button>
        </section>
      )}

      {attempt?.finished && (
        <div className="space-y-6">
          {(attempt.score ?? 0) >= 80 ? (
            <div className="flex flex-col items-center gap-4">
              <div id="printable-certificate" className="w-full bg-[#FCFBF7] rounded-3xl p-6 md:p-12 border-8 border-double border-amber-600/60 shadow-2xl relative text-center text-slate-900 overflow-hidden">
                <div className="text-xs tracking-widest uppercase font-bold text-amber-800">PT MAJU SEJAHTERA INDONESIA</div>
                <h2 className="font-serif text-2xl md:text-3xl font-extrabold text-slate-900 mt-2 tracking-wide">SERTIFIKAT KELULUSAN KOMPETENSI</h2>
                <p className="text-[11px] font-mono text-slate-600 mt-2 break-all">Nomor Registrasi: {attempt.certificateId ?? 'Belum tersedia'}</p>
                <div className="my-6">
                  <p className="text-xs text-slate-600">Diberikan secara resmi dan sah kepada:</p>
                  <div className="text-2xl md:text-3xl font-serif font-bold text-slate-950 mt-1 border-b-2 border-slate-300 pb-2 inline-block px-4 md:px-8 break-words">{profile.name}</div>
                </div>
                <p className="text-xs text-slate-700 max-w-lg mx-auto leading-relaxed">
                  Telah dinyatakan <strong>LULUS</strong> dalam ujian standardisasi pengetahuan dan keterampilan praktik kerja kantor pada bidang <strong>{TRACKS.find((track) => track.id === attempt.track)?.label}</strong>, tingkat <strong>{TIERS[attempt.tier].title} (Tier {attempt.tier})</strong>, dengan nilai <strong>{attempt.score}%</strong> pada {formatDate(attempt.attemptedAt)}.
                </p>
                <p className="text-[11px] text-slate-500 mt-3 break-all">Bukti praktik: {attempt.caseId}</p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end mt-10 pt-4 border-t border-slate-200">
                  <div className="text-center">
                    <div className="font-serif italic text-sm text-slate-800">Maya Indah, S.Psi.</div>
                    <div className="text-[11px] text-slate-500 uppercase font-semibold mt-0.5">Head of People & HR</div>
                  </div>
                  <div className="flex flex-col items-center">
                    <div className="w-16 h-16 rounded-full border-4 border-amber-600 bg-amber-100 flex items-center justify-center text-amber-800 shadow-inner"><Award className="w-8 h-8" /></div>
                    <span className="text-[11px] font-bold text-amber-800 mt-1 uppercase tracking-wider">Verified Official</span>
                  </div>
                  <div className="text-center">
                    <div className="font-serif italic text-sm text-slate-800">Sari Rahmawati, M.M.</div>
                    <div className="text-[11px] text-slate-500 uppercase font-semibold mt-0.5">Operational Director</div>
                  </div>
                </div>
              </div>
              {!attempt.certificateId && <p role="alert" className="text-xs font-semibold text-rose-700">Kelulusan tercatat, tetapi nomor sertifikat tidak dikembalikan oleh sistem.</p>}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-center gap-3 w-full sm:w-auto">
                <button type="button" onClick={() => { sound.playClick(); window.print(); }} disabled={!attempt.certificateId} className={primaryButtonClass}>
                  <Printer className="w-4 h-4" aria-hidden="true" />Cetak / Simpan PDF
                </button>
                <button type="button" onClick={returnToList} className={secondaryButtonClass}>Kembali ke Daftar Ujian</button>
              </div>
            </div>
          ) : (
            <section className="bg-white rounded-3xl p-6 md:p-8 border border-slate-200 text-center space-y-4">
              <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto"><XCircle className="w-6 h-6" aria-hidden="true" /></div>
              <h2 className="text-xl font-extrabold text-slate-900">Belum Memenuhi Batas Kelulusan</h2>
              <p className="text-xs text-slate-600 max-w-sm mx-auto">Nilai Anda {attempt.score}% dari {questions.length} soal. Syarat minimal 80%. Percobaan ini telah tercatat dan dapat diulang.</p>
              <div className="flex flex-col sm:flex-row justify-center gap-3">
                <button type="button" onClick={() => handleStartTheory(attempt.tier)} className={primaryButtonClass}><RotateCcw className="w-4 h-4" aria-hidden="true" />Coba Ujian Teori Lagi</button>
                <button type="button" onClick={returnToList} className={secondaryButtonClass}>Kembali ke Daftar Ujian</button>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
};
