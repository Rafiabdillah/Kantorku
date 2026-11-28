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

export type GradedExcelCheck = Omit<ExcelCheck, 'objective'>;

export interface ExcelCheckResult<Check extends GradedExcelCheck = GradedExcelCheck> {
  check: Check;
  actual: unknown;
  valueOk: boolean;
  formulaOk: boolean;
  mutationOk: boolean;
  formatOk: boolean | null;
  ok: boolean;
}

export function evaluateExcelChecks<Check extends GradedExcelCheck>(sheet: SheetGrid, checks: Check[]): {
  results: ExcelCheckResult<Check>[];
  passed: boolean;
  messages: string[];
  rubric: MeasuredRubric;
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
      (check.formulaIncludes ?? []).every((token) => formulaTokenMatches(raw, token, precedents, functions)) &&
      (check.requiredPrecedents ?? []).every((cell) => precedents.has(canonicalCell(cell) ?? ''))
    );
    const mutation = check.mutation
      ? ExcelFormulaEngine.testDynamicMutation(sheet, check.cell, [check.mutation], check.mutation.expected)
      : null;
    const mutationOk = !mutation || (mutation.isDynamic && mutation.matchesExpected === true);
    const formatOk = check.format ? sheet[check.cell]?.format === check.format : null;
    return {
      check,
      actual,
      valueOk,
      formulaOk,
      mutationOk,
      formatOk,
      ok: valueOk && formulaOk && mutationOk && formatOk !== false,
    };
  });

  const formulaSignals = results.filter((result) => Boolean(result.check.formulaIncludes?.length || result.check.requiredPrecedents?.length || result.check.mutation));
  const mutationSignals = results.filter((result) => result.check.mutation);
  const formatSignals = results.filter((result) => result.check.format);
  const messages = results.filter((result) => !result.ok).map((result) => {
    if (!result.mutationOk) return `${result.check.message} Rumus juga harus menghasilkan nilai yang benar setelah data diubah.`;
    return result.check.message;
  });

  return {
    results,
    passed: results.length > 0 && results.every((result) => result.ok),
    messages,
    rubric: rubricFromExcelSignals({
      values: results.map((result) => result.valueOk),
      formulas: formulaSignals.map((result) => result.formulaOk),
      dynamic: mutationSignals.map((result) => result.mutationOk),
      formats: formatSignals.map((result) => result.formatOk === true),
    }),
  };
}

export interface CaseSignals {
  workChanged: boolean;
  clarificationAnswered: boolean;
  clarificationOptimal: boolean;
  handoverWritten: boolean;
  /** Hasil penilaian berkas kerja. Dihilangkan bila kasus tidak dinilai per berkas. */
  deliverable?: { checked: boolean; passed: boolean; messages: string[] };
}

export interface CaseEvaluation {
  blockers: string[];
  notes: string[];
  rubric: MeasuredRubric;
}

export const HANDOVER_MIN_CHARS = 15;

export function isHandoverWritten(note: string, defaultNote: string): boolean {
  const trimmed = note.trim();
  return trimmed.length >= HANDOVER_MIN_CHARS && trimmed !== defaultNote.trim();
}

export function evaluateCaseHandover(signals: CaseSignals): CaseEvaluation {
  const blockers: string[] = [];
  const notes: string[] = [];
  const deliverable = signals.deliverable;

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
  if (!signals.clarificationAnswered) {
    blockers.push('Kamu belum menjawab pertanyaan klarifikasi dari klien. Tanyakan atau pilih jawabannya dulu.');
  }
  if (!signals.handoverWritten) {
    blockers.push('Pesan serah terima masih kosong atau masih memakai contoh bawaan. Tulis ringkasan hasilmu sendiri.');
  }

  if (signals.clarificationAnswered) {
    notes.push(
      signals.clarificationOptimal
        ? 'Klarifikasi klien dijawab dengan opsi yang paling aman secara bisnis.'
        : 'Klarifikasi sudah dijawab, tapi opsinya bukan yang paling tepat. Pertanggungjawabkan di pesan serah terima.'
    );
  }
  if (deliverable?.checked) {
    notes.push('Hasil kerjamu sudah memenuhi semua syarat yang diminta klien.');
  } else {
    notes.push(
      signals.workChanged
        ? 'Berkas kerja kasus sudah diubah dari kondisi awal.'
        : 'Berkas kerja masih persis seperti kondisi awal, jadi penilaian hanya menimbang klarifikasi dan pesan serah terima.'
    );
  }
  if (signals.handoverWritten) {
    notes.push('Ringkasan serah terima cukup rinci untuk dibaca penggantimu.');
  }

  return {
    blockers,
    notes,
    rubric: {
      ...UNMEASURED_RUBRIC,
      correctness: deliverable?.checked ? (deliverable.passed ? 100 : 0) : null,
      communication: clampScore((signals.handoverWritten ? 70 : 0) + (signals.clarificationOptimal ? 30 : 0)),
    },
  };
}
