import { CaseFile, CaseWorkState, ModuleType } from '../types';
import { evaluateCaseDeliverableAsync, type CaseDeliverableResult } from './caseDeliverable';
import {
  evaluateCaseHandover,
  hasAccountabilityStatement,
  isHandoverDeveloped,
  isHandoverWritten,
  type CaseEvaluation,
} from './evaluation';
import { isBlankWork } from './submissionGuard';

const SCOPE_CHANGE_HOUR_MS = 60 * 60 * 1000;
const DEFAULT_HANDOVER_NOTE = 'Tugas telah selesai dirapikan sesuai instruksi.';

export function getCaseScopeChanges(caseItem: CaseFile): NonNullable<CaseFile['scopeChanges']> {
  const changes = [...(caseItem.scopeChanges ?? [])];
  const legacyChange = caseItem.scopeChange;
  if (legacyChange && Number.isFinite(legacyChange.triggerAfterMinutes) && legacyChange.triggerAfterMinutes >= 0) {
    changes.push({
      hour: legacyChange.triggerAfterMinutes / 60,
      description: legacyChange.message,
      impact: legacyChange.newObjective,
    });
  }
  return changes.sort((left, right) => left.hour - right.hour);
}

export function getReachedScopeChanges(
  scopeChanges: CaseFile['scopeChanges'],
  startedAt: number,
  now: number,
): NonNullable<CaseFile['scopeChanges']> {
  return (scopeChanges ?? []).filter(
    (change) => now - startedAt >= change.hour * SCOPE_CHANGE_HOUR_MS,
  );
}

export function getUnacceptedReachedScopeChanges(
  scopeChanges: CaseFile['scopeChanges'],
  startedAt: number,
  acceptedDescriptions: readonly string[],
  now: number,
): NonNullable<CaseFile['scopeChanges']> {
  return getReachedScopeChanges(scopeChanges, startedAt, now).filter(
    (change) => !acceptedDescriptions.includes(change.description),
  );
}

function clarificationIsAnswered(caseItem: CaseFile, answers: Record<string, string>): boolean {
  return caseItem.clarifyingQuestions.every((question) =>
    question.options.some((option) => option.id === answers[question.id]),
  );
}

function clarificationIsOptimal(caseItem: CaseFile, answers: Record<string, string>): boolean {
  return caseItem.clarifyingQuestions.length > 0 && caseItem.clarifyingQuestions.every((question) =>
    question.options.some((option) => option.id === answers[question.id] && option.isOptimal),
  );
}

function caseWorkChanged(
  caseItem: CaseFile,
  work: Pick<CaseWorkState, 'sheet' | 'code' | 'word' | 'html' | 'css'>,
): boolean {
  const modules = caseItem.deliverables?.length
    ? Array.from(new Set(caseItem.deliverables.map((deliverable) => deliverable.module)))
    : [caseItem.module];
  return modules.some((module: ModuleType) => !isBlankWork(module, caseItem.initialData, work));
}

export async function evaluateCaseSubmission(
  caseItem: CaseFile,
  work: Pick<CaseWorkState, 'sheet' | 'code' | 'word' | 'html' | 'css' | 'clarificationAnswers' | 'handoverNote' | 'acceptedScopeChanges'>,
  startedAt: number,
  evaluateDeliverable: typeof evaluateCaseDeliverableAsync = evaluateCaseDeliverableAsync,
): Promise<CaseEvaluation> {
  const deliverable: CaseDeliverableResult = await evaluateDeliverable(caseItem, {
    sheet: work.sheet,
    html: work.html,
    css: work.css,
    word: work.word,
    code: work.code,
  });

  // A timed scope change can arrive while a JavaScript sandbox evaluation is running.
  const pendingScopeChanges = getUnacceptedReachedScopeChanges(
    getCaseScopeChanges(caseItem),
    startedAt,
    work.acceptedScopeChanges,
    Date.now(),
  );
  const scopeBlockers = pendingScopeChanges.map(
    (change) => `Terima perubahan lingkup "${change.description}" sebelum mengirim serah terima.`,
  );
  const baseReview = evaluateCaseHandover({
    workChanged: caseWorkChanged(caseItem, work),
    deliverable,
    clarificationAnswered: clarificationIsAnswered(caseItem, work.clarificationAnswers),
    clarificationOptimal: clarificationIsOptimal(caseItem, work.clarificationAnswers),
    clarificationRequired: caseItem.clarifyingQuestions.length > 0,
    handoverWritten: isHandoverWritten(work.handoverNote, DEFAULT_HANDOVER_NOTE),
    handoverDeveloped: isHandoverDeveloped(work.handoverNote),
    accountabilityWritten: hasAccountabilityStatement(work.handoverNote),
  });

  return { ...baseReview, blockers: [...scopeBlockers, ...baseReview.blockers] };
}
