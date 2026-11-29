import type { ExcelCheck, SheetGrid } from '../types';
import { ExcelFormulaEngine, extractFormulaFunctions, parseCellAddress, colRowToAddress } from './formula';

export type RubricDimension =
  | 'correctness'
  | 'efficiency'
  | 'neatness'
  | 'maintainability'
  | 'communication';

/** null = dimensi ini tidak diukur engine. UI menampilkan strip, bukan angka cantik. */
export type MeasuredRubric = Record<RubricDimension, number | null>;
export type RubricEvidence = Partial<Record<RubricDimension, string[]>>;

export const RUBRIC_LABELS: Record<RubricDimension, string> = {
  correctness: 'Benar',
  efficiency: 'Efisien',
  neatness: 'Rapi',
  maintainability: 'Dirawat',
  communication: 'Komunikasi',
};

export const RUBRIC_DIMENSIONS = Object.keys(RUBRIC_LABELS) as RubricDimension[];

export const RUBRIC_HINTS: Record<RubricDimension, string> = {
  correctness: 'Porsi tujuan pekerjaan yang lolos pemeriksaan.',
  efficiency: 'Rumus tetap hidup saat input berubah (lolos uji mutasi).',
  neatness: 'Kerapian dan standardisasi keluaran sesuai standar kantor.',
  maintainability: 'Sel ringkasan memakai rumus/referensi, bukan angka keras.',
  communication: 'Kejelasan klarifikasi dan pesan serah terima.',
};

export const UNMEASURED_RUBRIC: MeasuredRubric = {
  correctness: null,
  efficiency: null,
  neatness: null,
  maintainability: null,
  communication: null,
};

export function clampScore(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, Math.round(value)));
}

export function hasMeasuredScore(rubric: MeasuredRubric): boolean {
  return RUBRIC_DIMENSIONS.some((dimension) => rubric[dimension] !== null);
}

type ObjectiveState = { status: 'untested' | 'passed' | 'failed' };

/** Misi Excel/Code tidak punya validator per-dimensi, jadi hanya tujuan yang bisa dihitung. */
export function correctnessFromObjectives(states: Record<string, ObjectiveState>): number {
  const all = Object.values(states);
  if (all.length === 0) return 0;
  return clampScore((all.filter((state) => state.status === 'passed').length / all.length) * 100);
}

/** null bila tidak ada sinyal sama sekali, supaya UI tidak mengarang angka. */
export function ratioScore(signals?: boolean[]): number | null {
  if (!signals || signals.length === 0) return null;
  return clampScore((signals.filter(Boolean).length / signals.length) * 100);
}

export interface ExcelRubricSignals {
  values: boolean[];
  formulas?: boolean[];
  dynamic?: boolean[];
  formats?: boolean[];
}

export function rubricFromExcelSignals(signals: ExcelRubricSignals): MeasuredRubric {
  return {
    ...UNMEASURED_RUBRIC,
    correctness: ratioScore(signals.values) ?? 0,
    maintainability: ratioScore(signals.formulas),
    efficiency: ratioScore(signals.dynamic),
    neatness: ratioScore(signals.formats),
  };
}

export function mergeRubricEvidence(...sources: (RubricEvidence | undefined)[]): RubricEvidence {
  const merged: RubricEvidence = {};
  for (const source of sources) {
    if (!source) continue;
    for (const dimension of RUBRIC_DIMENSIONS) {
      const items = source[dimension];
      if (!items?.length) continue;
      merged[dimension] = Array.from(new Set([...(merged[dimension] ?? []), ...items]));
    }
  }
  return merged;
}

export function averageMeasuredRubrics(rubrics: MeasuredRubric[]): MeasuredRubric {
  const averaged = { ...UNMEASURED_RUBRIC };
  for (const dimension of RUBRIC_DIMENSIONS) {
    const values = rubrics
      .map((rubric) => rubric[dimension])
      .filter((value): value is number => typeof value === 'number' && Number.isFinite(value));
    if (values.length > 0) {
      averaged[dimension] = clampScore(values.reduce((sum, value) => sum + value, 0) / values.length);
    }
  }
  return averaged;
}

function canonicalCell(address: string): string | null {
  const parsed = parseCellAddress(address);
  return parsed ? colRowToAddress(parsed.col, parsed.row) : null;
}

function formulaTokenMatches(
  raw: string,
  token: string,
  precedents: Set<string>,
  functions: Set<string>,
): boolean {
  const normalized = token.trim().toUpperCase();
  if (normalized === '=') return raw.startsWith('=');
  const cell = canonicalCell(normalized);
  if (cell) return precedents.has(cell);
  return functions.has(normalized);
}

function numericInputCandidates(sheet: SheetGrid, roots: Iterable<string>): string[] {
  const engine = new ExcelFormulaEngine(sheet);
  const visited = new Set<string>();
  const candidates: string[] = [];

  const visit = (address: string) => {
    const canonical = canonicalCell(address);
    if (!canonical || visited.has(canonical)) return;
    visited.add(canonical);

    const raw = String(sheet[canonical]?.raw ?? '').trim();
    if (raw !== '' && !raw.startsWith('=') && Number.isFinite(Number(raw))) {
      candidates.push(canonical);
      return;
    }
    if (!raw.startsWith('=')) return;

    const evaluated = engine.evaluateFormula(raw.slice(1));
    if (evaluated.error) return;
    for (const precedent of evaluated.precedents) visit(precedent);
  };

  for (const root of roots) visit(root);
  return candidates;
}

function inferredResponsiveness(
  sheet: SheetGrid,
  targetCell: string,
  precedents: Set<string>,
  raw: string,
  functions: Set<string>,
): boolean | null {
  let validProbe = false;
  for (const address of numericInputCandidates(sheet, precedents)) {
    const value = Number(sheet[address]?.raw);
    const delta = value === 0 ? 1 : Math.max(1, Math.abs(value) * 0.01);
    const mutation = ExcelFormulaEngine.testDynamicMutation(
      sheet,
      targetCell,
      [{ cell: address, delta }],
    );
    if (!mutation.inputValid) continue;
    validProbe = true;
    if (mutation.isDynamic) return true;
  }
  const withoutLiterals = raw.replace(/"(?:""|[^"])*"/g, '');
  const discreteExpression = functions.size > 0 || /[<>=]/.test(withoutLiterals.slice(1));
  return validProbe && !discreteExpression ? false : null;
}

export type GradedExcelCheck = Omit<ExcelCheck, 'objective'>;

export interface ExcelCheckResult<Check extends GradedExcelCheck = GradedExcelCheck> {
  check: Check;
  actual: unknown;
  valueOk: boolean;
  formulaOk: boolean;
  mutationOk: boolean;
  formatOk: boolean | null;
  efficiencyOk: boolean | null;
  ok: boolean;
}

export function evaluateExcelChecks<Check extends GradedExcelCheck>(sheet: SheetGrid, checks: Check[]): {
  results: ExcelCheckResult<Check>[];
  passed: boolean;
  messages: string[];
  rubric: MeasuredRubric;
  evidence: RubricEvidence;
} {
  const engine = new ExcelFormulaEngine(sheet);
  const results = checks.map((check) => {
    const raw = String(sheet[check.cell]?.raw ?? '').trim();
    const actual = engine.getCellValue(check.cell);
    const valueOk = ExcelFormulaEngine.valuesMatch(actual, check.expected);
    const requiresFormula = Boolean(check.formulaIncludes?.length || check.requiredPrecedents?.length || check.mutation);
    const evaluated = raw.startsWith('=') ? engine.evaluateFormula(raw.slice(1)) : null;
    const precedents = new Set(evaluated?.precedents ?? []);
    const functions = extractFormulaFunctions(raw);
    const formulaOk = !requiresFormula || (
      raw.startsWith('=') &&
      evaluated !== null &&
      !evaluated.error &&
      (check.formulaIncludes ?? []).every((token) => formulaTokenMatches(raw, token, precedents, functions)) &&
      (check.requiredPrecedents ?? []).every((cell) => precedents.has(canonicalCell(cell) ?? ''))
    );
    const mutation = check.mutation
      ? ExcelFormulaEngine.testDynamicMutation(sheet, check.cell, [check.mutation], check.mutation.expected)
      : null;
    const mutationOk = !mutation || (
      mutation.inputValid && mutation.isDynamic && mutation.matchesExpected === true
    );
    const inferredEfficiency = !mutation && requiresFormula && formulaOk
      ? inferredResponsiveness(sheet, check.cell, precedents, raw, functions)
      : null;
    const efficiencyOk = mutation
      ? mutationOk
      : requiresFormula
        ? inferredEfficiency
        : null;
    const formatOk = check.format ? sheet[check.cell]?.format === check.format : null;
    return {
      check,
      actual,
      valueOk,
      formulaOk,
      mutationOk,
      formatOk,
      efficiencyOk,
      ok: valueOk && formulaOk && mutationOk && efficiencyOk !== false && formatOk !== false,
    };
  });

  const formulaSignals = results.filter((result) => Boolean(result.check.formulaIncludes?.length || result.check.requiredPrecedents?.length || result.check.mutation));
  const efficiencySignals = results.filter((result) => result.efficiencyOk !== null);
  const formatSignals = results.filter((result) => result.check.format);
  const messages = results.filter((result) => !result.ok).map((result) => {
    if (!result.mutationOk) return `${result.check.message} Rumus juga harus menghasilkan nilai yang benar setelah data diubah.`;
    if (result.efficiencyOk === false) return `${result.check.message} Sel ini belum terbukti merespons perubahan input; gunakan rumus yang benar-benar terhubung ke data.`;
    return result.check.message;
  });

  const evidence: RubricEvidence = {
    correctness: results.map((result) => `${result.check.cell}: nilai ${result.valueOk ? 'sesuai' : 'belum sesuai'} dengan target ${result.check.expected}.`),
    maintainability: formulaSignals.map((result) => `${result.check.cell}: ${result.formulaOk ? 'rumus dan referensi memenuhi syarat' : 'rumus/referensi belum memenuhi syarat'}.`),
    efficiency: efficiencySignals.map((result) => `${result.check.cell}: ${result.efficiencyOk ? 'lulus uji respons terhadap perubahan input' : 'tidak lolos uji respons terhadap perubahan input'}.`),
    neatness: formatSignals.map((result) => `${result.check.cell}: format ${result.check.format} ${result.formatOk ? 'sesuai' : 'belum sesuai'}.`),
  };

  return {
    results,
    passed: results.length > 0 && results.every((result) => result.ok),
    messages,
    rubric: rubricFromExcelSignals({
      values: results.map((result) => result.valueOk),
      formulas: formulaSignals.map((result) => result.formulaOk),
      dynamic: efficiencySignals.map((result) => result.efficiencyOk === true),
      formats: formatSignals.map((result) => result.formatOk === true),
    }),
    evidence,
  };
}

export interface CaseSignals {
  workChanged: boolean;
  clarificationAnswered: boolean;
  clarificationOptimal: boolean;
  clarificationRequired?: boolean;
  handoverWritten: boolean;
  handoverDeveloped?: boolean;
  accountabilityWritten?: boolean;
  /** Hasil penilaian berkas kerja. Dihilangkan bila kasus tidak dinilai per berkas. */
  deliverable?: {
    checked: boolean;
    passed: boolean;
    messages: string[];
    rubric?: MeasuredRubric;
    evidence?: RubricEvidence;
  };
}

export interface CaseEvaluation {
  blockers: string[];
  notes: string[];
  rubric: MeasuredRubric;
  evidence: RubricEvidence;
}

export const HANDOVER_MIN_CHARS = 15;
export const HANDOVER_DEVELOPED_MIN_WORDS = 8;
const ACCOUNTABILITY_CORRECTION_PATTERN = /\b(?:salah|kesalahan|koreksi|mengoreksi|perbaiki|memperbaiki|revisi|maaf)\b/iu;
const ACCOUNTABILITY_RISK_PATTERN = /\b(?:risiko|dampak|akibat|kerugian|bahaya)\b/iu;
const ACCOUNTABILITY_ACTION_PATTERN = /\b(?:tindak\s+lanjut|mitigasi|solusi|perbaiki|memperbaiki|mengoreksi|koreksi|revisi|menghubungi|konfirmasi|verifikasi|uji\s+ulang|memeriksa\s+ulang)\b/iu;

export function isHandoverWritten(note: string, defaultNote: string): boolean {
  const trimmed = note.trim();
  return trimmed.length >= HANDOVER_MIN_CHARS && trimmed !== defaultNote.trim();
}

export function isHandoverDeveloped(note: string): boolean {
  const trimmed = note.trim();
  const words = trimmed.match(/[\p{L}\p{N}]+/gu) ?? [];
  const clauses = trimmed.split(/[.!?\n;]+/u).map((part) => part.trim()).filter(Boolean);
  return words.length >= HANDOVER_DEVELOPED_MIN_WORDS && clauses.length >= 2;
}

export function hasAccountabilityStatement(note: string): boolean {
  return ACCOUNTABILITY_CORRECTION_PATTERN.test(note)
    && ACCOUNTABILITY_RISK_PATTERN.test(note)
    && ACCOUNTABILITY_ACTION_PATTERN.test(note);
}

export function evaluateCaseHandover(signals: CaseSignals): CaseEvaluation {
  const blockers: string[] = [];
  const notes: string[] = [];
  const deliverable = signals.deliverable;
  const clarificationRequired = signals.clarificationRequired ?? signals.clarificationAnswered;
  const handoverDeveloped = signals.handoverDeveloped ?? signals.handoverWritten;
  const accountabilityWritten = signals.accountabilityWritten ?? false;

  if (deliverable?.checked && !deliverable.passed) {
    blockers.push(
      `Hasil kerjamu belum memenuhi permintaan klien. ${deliverable.messages.join(' ')}`.trim()
    );
  }
  if (deliverable?.checked && !signals.workChanged) {
    blockers.push('Berkas kerja masih persis seperti kondisi awal. Kerjakan permintaan klien dulu.');
  }
  if (!deliverable?.checked) {
    blockers.push('Hasil kerja kasus ini belum punya pemeriksaan deliverable, jadi serah terima belum bisa disahkan.');
  }
  if (clarificationRequired && !signals.clarificationAnswered) {
    blockers.push('Kamu belum menjawab pertanyaan klarifikasi dari klien. Tanyakan atau pilih jawabannya dulu.');
  }
  if (clarificationRequired && signals.clarificationAnswered && !signals.clarificationOptimal && !accountabilityWritten) {
    blockers.push('Jawaban klarifikasi belum optimal. Jelaskan koreksi, risiko, dan tindak lanjutnya di pesan serah terima.');
  }
  if (!signals.handoverWritten) {
    blockers.push('Pesan serah terima masih kosong atau masih memakai contoh bawaan. Tulis ringkasan hasilmu sendiri.');
  }

  if (clarificationRequired && signals.clarificationAnswered) {
    notes.push(
      signals.clarificationOptimal
        ? 'Klarifikasi klien dijawab dengan opsi yang paling aman secara bisnis.'
        : accountabilityWritten
          ? 'Klarifikasi belum optimal, tetapi risiko dan koreksinya dipertanggungjawabkan dalam serah terima.'
          : 'Klarifikasi sudah dijawab, tapi opsinya bukan yang paling tepat. Pertanggungjawabkan di pesan serah terima.',
    );
  }
  if (deliverable?.checked) {
    notes.push(deliverable.passed
      ? 'Hasil kerjamu sudah memenuhi semua syarat yang diminta klien.'
      : 'Hasil kerja masih perlu diperbaiki sesuai catatan pemeriksaan deliverable.');
  } else {
    notes.push(
      signals.workChanged
        ? 'Berkas kerja kasus sudah diubah dari kondisi awal.'
        : 'Berkas kerja masih persis seperti kondisi awal, jadi penilaian hanya menimbang klarifikasi dan pesan serah terima.',
    );
  }
  if (signals.handoverWritten) {
    notes.push(handoverDeveloped
      ? 'Serah terima memuat ringkasan hasil dan tindak lanjut yang dapat dipakai pengganti.'
      : 'Serah terima sudah ditulis, tetapi ringkasan hasil dan tindak lanjutnya masih terlalu singkat.');
  }

  const handoverScore = signals.handoverWritten ? (handoverDeveloped ? 100 : 60) : 0;
  const clarificationScore = clarificationRequired
    ? signals.clarificationOptimal
      ? 100
      : signals.clarificationAnswered
        ? accountabilityWritten ? 80 : 40
        : 0
    : null;
  const communicationSignals = [
    ...(deliverable?.rubric?.communication === null || deliverable?.rubric?.communication === undefined
      ? []
      : [deliverable.rubric.communication]),
    handoverScore,
    ...(clarificationScore === null ? [] : [clarificationScore]),
  ];
  const communication = clampScore(
    communicationSignals.reduce((sum, score) => sum + score, 0) / communicationSignals.length,
  );
  const rubric: MeasuredRubric = {
    ...(deliverable?.rubric ?? UNMEASURED_RUBRIC),
    correctness: deliverable?.checked
      ? deliverable.rubric?.correctness ?? (deliverable.passed ? 100 : 0)
      : null,
    communication,
  };
  const evidence = mergeRubricEvidence(deliverable?.evidence, {
    correctness: deliverable?.checked && !deliverable.rubric
      ? [`Deliverable ${deliverable.passed ? 'lulus' : 'belum lulus'} pemeriksaan kasus.`]
      : [],
    communication: [
      signals.handoverWritten
        ? handoverDeveloped
          ? 'Serah terima memuat ringkasan hasil dan tindak lanjut.'
          : 'Serah terima ada, tetapi belum cukup dikembangkan.'
        : 'Serah terima belum ditulis sendiri.',
      ...(clarificationRequired
        ? [signals.clarificationOptimal
            ? 'Klarifikasi dijawab dengan pilihan paling aman.'
            : signals.clarificationAnswered
              ? accountabilityWritten
                ? 'Klarifikasi kurang optimal, tetapi koreksi dan risikonya dijelaskan.'
                : 'Klarifikasi kurang optimal tanpa penjelasan koreksi.'
              : 'Klarifikasi wajib belum dijawab.']
        : []),
    ],
  });

  return { blockers, notes, rubric, evidence };
}
