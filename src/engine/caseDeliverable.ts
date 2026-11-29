import { CaseFile, ModuleType, SheetGrid } from '../types';
import {
  averageMeasuredRubrics,
  evaluateExcelChecks,
  mergeRubricEvidence,
  ratioScore,
  UNMEASURED_RUBRIC,
  type MeasuredRubric,
  type RubricEvidence,
} from './evaluation';
import { validateWebContent } from './webValidator';
import { validateWordDocument } from './wordValidator';
import { runCodeWithTests, extractFunctionName } from './codeSandbox';

export interface CaseWork {
  sheet: SheetGrid;
  html: string;
  css: string;
  word: string;
  code?: string;
}

export interface CaseDeliverableResult {
  /** false bila kasus tidak punya syarat terukur, jadi hasil kerja tidak dinilai mesin. */
  checked: boolean;
  passed: boolean;
  messages: string[];
  rubric: MeasuredRubric;
  evidence: RubricEvidence;
}

interface DeliverableEvaluation {
  passed: boolean;
  messages: string[];
  rubric: MeasuredRubric;
  evidence: RubricEvidence;
  unmeasurable?: boolean;
}

export function hasMeasurableDeliverable(caseItem: CaseFile): boolean {
  return Boolean(
    caseItem.excelChecks?.length || caseItem.webRequirements || caseItem.wordRequirements || caseItem.testCases?.length,
  );
}

function requiredDeliverableModules(caseItem: CaseFile): ModuleType[] {
  if (caseItem.deliverables?.length) {
    return Array.from(new Set(caseItem.deliverables.map((deliverable) => deliverable.module)));
  }
  const modules: ModuleType[] = [];
  if (caseItem.excelChecks?.length) modules.push('excel');
  if (caseItem.webRequirements) modules.push('web');
  if (caseItem.wordRequirements) modules.push('word');
  if (caseItem.testCases?.length) modules.push('coding');
  return modules;
}

function deliverableName(caseItem: CaseFile, module: ModuleType): string {
  return caseItem.deliverables?.find((deliverable) => deliverable.module === module)?.name
    ?? ({ excel: 'Lembar kerja', web: 'Halaman web', word: 'Dokumen', coding: 'Kode' }[module]);
}

function scoreEvidence(
  score: MeasuredRubric,
  feedback: string[],
  dimensionEvidence: Record<keyof MeasuredRubric, string>,
): RubricEvidence {
  const detail = feedback.length ? feedback.join(' ') : 'Seluruh syarat yang diperiksa terpenuhi.';
  return {
    correctness: [`Pemeriksaan syarat: ${detail}`],
    efficiency: [dimensionEvidence.efficiency],
    neatness: [dimensionEvidence.neatness],
    maintainability: [dimensionEvidence.maintainability],
    communication: [dimensionEvidence.communication],
    ...(Object.fromEntries(Object.entries(score).filter(([, value]) => value === null).map(([key]) => [key, []])) as RubricEvidence),
  };
}

function missingDeliverable(module: ModuleType): DeliverableEvaluation {
  return {
    passed: false,
    messages: [`Deliverable ${module.toUpperCase()} belum memiliki aturan pemeriksaan yang dapat dipakai.`],
    rubric: { ...UNMEASURED_RUBRIC },
    evidence: {},
    unmeasurable: true,
  };
}

function evaluateCaseDeliverableInternal(
  caseItem: CaseFile,
  work: CaseWork,
  codeEvaluation?: DeliverableEvaluation,
): CaseDeliverableResult {
  const modules = requiredDeliverableModules(caseItem);
  if (modules.length === 0) {
    return { checked: false, passed: true, messages: [], rubric: { ...UNMEASURED_RUBRIC }, evidence: {} };
  }

  const evaluations: DeliverableEvaluation[] = [];
  for (const module of modules) {
    let evaluation: DeliverableEvaluation | undefined;
    if (module === 'excel' && caseItem.excelChecks?.length) {
      const result = evaluateExcelChecks(work.sheet, caseItem.excelChecks);
      evaluation = {
        passed: result.passed,
        messages: result.messages,
        rubric: result.rubric,
        evidence: result.evidence,
      };
    } else if (module === 'web' && caseItem.webRequirements) {
      const result = validateWebContent(work.html, work.css, caseItem.webRequirements);
      const rubric: MeasuredRubric = {
        correctness: result.score.correctness,
        efficiency: result.score.efficiency,
        neatness: result.score.neatness,
        maintainability: result.score.maintainability,
        communication: result.score.communication,
      };
      evaluation = {
        passed: result.passed,
        messages: result.passed ? [] : result.feedback,
        rubric,
        evidence: scoreEvidence(rubric, result.feedback, {
          correctness: 'Tag, kelas, dan syarat responsivitas diperiksa pada HTML serta CSS.',
          efficiency: 'Skor efisiensi memakai keberadaan deklarasi CSS, struktur CSS, dan kecukupan breakpoint responsif.',
          neatness: 'Skor kerapian memakai kualitas heading, semantik, kebersihan atribut kelas, serta kualitas alt gambar.',
          maintainability: 'Skor pemeliharaan memakai semantik, heading, struktur CSS, dan keterkaitan kelas HTML dengan CSS.',
          communication: 'Skor komunikasi memakai kualitas konten, heading, semantik, dan makna alt gambar.',
        }),
      };
    } else if (module === 'word' && caseItem.wordRequirements) {
      const result = validateWordDocument(work.word, caseItem.wordRequirements);
      const rubric: MeasuredRubric = {
        correctness: result.score.correctness,
        efficiency: result.score.efficiency,
        neatness: result.score.neatness,
        maintainability: result.score.maintainability,
        communication: result.score.communication,
      };
      evaluation = {
        passed: result.passed,
        messages: result.passed ? [] : result.feedback,
        rubric,
        evidence: scoreEvidence(rubric, result.feedback, {
          correctness: 'Kata kunci, jumlah kata, dan struktur wajib dokumen diperiksa.',
          efficiency: 'Skor efisiensi memakai kecukupan jumlah kata, keragaman istilah, dan rendahnya repetisi.',
          neatness: 'Skor kerapian memakai hierarki heading, konsistensi kolom tabel, daftar, penebalan, dan catatan kaki.',
          maintainability: 'Skor pemeliharaan memakai kecukupan struktur kalimat, paragraf, dan hierarki heading.',
          communication: 'Skor komunikasi memakai keterbacaan kalimat, perkembangan paragraf, heading, cakupan kata kunci, dan catatan kaki.',
        }),
      };
    } else if (module === 'coding' && codeEvaluation) {
      evaluation = codeEvaluation;
    }
    evaluations.push(evaluation ?? missingDeliverable(module));
  }

  const nameByModule = Object.fromEntries(modules.map((module) => [module, deliverableName(caseItem, module)])) as Record<ModuleType, string>;
  const messages = evaluations.flatMap((evaluation, index) => (
    evaluation.passed ? [] : evaluation.messages.map((message) => `${nameByModule[modules[index]]}: ${message}`)
  ));
  const evidence = mergeRubricEvidence(...evaluations.map((evaluation, index) => (
    Object.fromEntries(
      Object.entries(evaluation.evidence).map(([dimension, items]) => [
        dimension,
        items.map((item) => `${nameByModule[modules[index]]}: ${item}`),
      ]),
    ) as RubricEvidence
  )));

  return {
    checked: true,
    passed: evaluations.every((evaluation) => evaluation.passed),
    messages: messages.length ? messages : ['Semua deliverable memenuhi pemeriksaan.'],
    rubric: evaluations.some((evaluation) => evaluation.unmeasurable)
      ? { ...UNMEASURED_RUBRIC }
      : averageMeasuredRubrics(evaluations.map((evaluation) => evaluation.rubric)),
    evidence,
  };
}

export function evaluateCaseDeliverable(caseItem: CaseFile, work: CaseWork): CaseDeliverableResult {
  return evaluateCaseDeliverableInternal(caseItem, work);
}

/** Seperti evaluateCaseDeliverable, tetapi juga menjalankan kode untuk kasus JavaScript. */
export async function evaluateCaseDeliverableAsync(
  caseItem: CaseFile,
  work: CaseWork,
): Promise<CaseDeliverableResult> {
  if (!caseItem.testCases?.length) return evaluateCaseDeliverable(caseItem, work);
  const code = work.code ?? '';
  const result = await runCodeWithTests(code, caseItem.testCases, extractFunctionName(code));
  const failed = result.testResults.filter((test) => !test.passed && !test.hidden);
  const hiddenFailed = result.testResults.some((test) => !test.passed && test.hidden);
  const messages = result.success
    ? []
    : [
        ...(result.friendlyError && failed.length === 0 ? [result.friendlyError] : []),
        ...failed.map((test) => `Uji gagal: ${test.description}`),
        ...(hiddenFailed ? ['Ada uji tersembunyi yang gagal, coba kasus batas seperti daftar kosong atau nilai nol.'] : []),
      ];
  const codeEvaluation: DeliverableEvaluation = {
    passed: result.success,
    messages: messages.length ? messages : ['Kode belum memenuhi uji kasus.'],
    rubric: {
      ...UNMEASURED_RUBRIC,
      correctness: ratioScore(result.testResults.map((test) => test.passed)) ?? 0,
    },
    evidence: {
      correctness: result.testResults.map((test) => (
        `${test.hidden ? 'Uji tersembunyi' : test.description}: ${test.passed ? 'lulus' : 'belum lulus'}.`
      )),
    },
  };
  return evaluateCaseDeliverableInternal(caseItem, work, codeEvaluation);
}
