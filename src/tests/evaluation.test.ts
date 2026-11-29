import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RUBRIC_DIMENSIONS,
  UNMEASURED_RUBRIC,
  clampScore,
  correctnessFromObjectives,
  evaluateCaseHandover,
  evaluateExcelChecks,
  hasAccountabilityStatement,
  hasMeasuredScore,
  isHandoverWritten,
  ratioScore,
  rubricFromExcelSignals,
} from '../engine/evaluation';
import { isBlankWork } from '../engine/submissionGuard';

const DEFAULT_NOTE = 'Tugas telah selesai dirapikan sesuai instruksi.';

test('rubric: unmeasured dimensions stay null instead of a flattering number', () => {
  assert.deepEqual(
    RUBRIC_DIMENSIONS.map((d) => UNMEASURED_RUBRIC[d]),
    [null, null, null, null, null]
  );
  assert.equal(hasMeasuredScore(UNMEASURED_RUBRIC), false);
  assert.equal(hasMeasuredScore({ ...UNMEASURED_RUBRIC, correctness: 40 }), true);
});

test('clampScore keeps scores inside 0-100 and survives NaN', () => {
  assert.equal(clampScore(Number.NaN), 0);
  assert.equal(clampScore(-20), 0);
  assert.equal(clampScore(160), 100);
  assert.equal(clampScore(66.6), 67);
});

test('correctnessFromObjectives: Excel/Code missions are scored by objectives only', () => {
  assert.equal(correctnessFromObjectives({}), 0);
  assert.equal(
    correctnessFromObjectives({
      a: { status: 'passed' },
      b: { status: 'passed' },
      c: { status: 'failed' },
      d: { status: 'untested' },
    }),
    50
  );
  assert.equal(correctnessFromObjectives({ a: { status: 'passed' } }), 100);
});

test('ratioScore: missing evidence stays null and partial evidence is rounded', () => {
  assert.equal(ratioScore(undefined), null);
  assert.equal(ratioScore([]), null);
  assert.equal(ratioScore([true, false, false]), 33);
  assert.equal(ratioScore([true, true]), 100);
});

test('rubricFromExcelSignals: only measured dimensions receive scores', () => {
  assert.deepEqual(
    rubricFromExcelSignals({ values: [true], formulas: [true], dynamic: [true], formats: [true] }),
    { correctness: 100, efficiency: 100, neatness: 100, maintainability: 100, communication: null }
  );
  assert.deepEqual(
    rubricFromExcelSignals({ values: [true, false], formulas: [false] }),
    { correctness: 50, efficiency: null, neatness: null, maintainability: 0, communication: null }
  );
});

test('isHandoverWritten: the prefilled example note is not real work', () => {
  assert.equal(isHandoverWritten(DEFAULT_NOTE, DEFAULT_NOTE), false);
  assert.equal(isHandoverWritten('   ', DEFAULT_NOTE), false);
  assert.equal(isHandoverWritten('Rekap selesai.', DEFAULT_NOTE), false);
  assert.equal(isHandoverWritten('Retur dikeluarkan, rekap siap dikirim ke klien.', DEFAULT_NOTE), true);
});

test('hasAccountabilityStatement: correction, risk, and follow-up must all be explicit', () => {
  assert.equal(hasAccountabilityStatement('Salah saya. Solusi.'), false);
  assert.equal(hasAccountabilityStatement('Saya mengoreksi input dan akan memeriksa ulang.'), false);
  assert.equal(hasAccountabilityStatement('Ada risiko keterlambatan, saya akan menghubungi klien.'), false);
  assert.equal(hasAccountabilityStatement('Saya mengoreksi input karena ada risiko salah total, lalu memeriksa ulang hasilnya.'), true);
});

test('evaluateCaseHandover: an untouched case is blocked with concrete notes', () => {
  const res = evaluateCaseHandover({
    workChanged: false,
    clarificationAnswered: false,
    clarificationOptimal: false,
    clarificationRequired: true,
    handoverWritten: false,
  });
  assert.equal(res.blockers.length, 3);
  assert.match(res.blockers.join(' '), /pemeriksaan deliverable/);
  assert.match(res.blockers.join(' '), /klarifikasi/);
  assert.match(res.blockers.join(' '), /serah terima/);
  assert.equal(res.rubric.efficiency, null);
  assert.equal(res.rubric.neatness, null);
  assert.equal(res.rubric.maintainability, null);
  assert.equal(res.rubric.correctness, null);
  assert.equal(res.rubric.communication, 0);
});

test('evaluateCaseHandover: answered plus written note passes and is scored honestly', () => {
  const res = evaluateCaseHandover({
    workChanged: true,
    clarificationAnswered: true,
    clarificationOptimal: true,
    handoverWritten: true,
    deliverable: { checked: true, passed: true, messages: [] },
  });
  assert.deepEqual(res.blockers, []);
  assert.equal(res.rubric.correctness, 100);
  assert.equal(res.rubric.communication, 100);
  assert.ok(res.notes.some((note) => /paling aman secara bisnis/.test(note)));
});

test('evaluateCaseHandover: a non-optimal clarification lowers communication only', () => {
  const res = evaluateCaseHandover({
    workChanged: true,
    clarificationAnswered: true,
    clarificationOptimal: false,
    handoverWritten: true,
    deliverable: { checked: true, passed: true, messages: [] },
  });
  assert.equal(res.rubric.communication, 70);
  assert.ok(res.notes.some((note) => /bukan yang paling tepat/.test(note)));
});

test('evaluateCaseHandover: measured deliverable communication is not overwritten', () => {
  const res = evaluateCaseHandover({
    workChanged: true,
    clarificationAnswered: false,
    clarificationOptimal: false,
    clarificationRequired: false,
    handoverWritten: true,
    handoverDeveloped: false,
    deliverable: {
      checked: true,
      passed: true,
      messages: [],
      rubric: { correctness: 100, efficiency: 90, neatness: 80, maintainability: 70, communication: 40 },
    },
  });
  assert.equal(res.rubric.communication, 50);
  assert.equal(res.rubric.efficiency, 90);
});

test('isBlankWork: generic helper detects an untouched case workbook', () => {
  const initial = { excel: { A2: { raw: 'Budi' }, B2: { raw: '90' } } };
  const snap = { sheet: initial.excel, code: '', word: '', html: '', css: '' };
  assert.equal(isBlankWork('excel', initial, snap), true);
  assert.equal(isBlankWork('excel', initial, { ...snap, sheet: { ...initial.excel, C2: { raw: '10' } } }), false);
});

test('evaluateExcelChecks: a correct hardcoded value cannot earn formula credit', () => {
  const result = evaluateExcelChecks(
    { B2: { raw: '2' }, B3: { raw: '3' }, B5: { raw: '5' } },
    [{ cell: 'B5', objective: 0, expected: 5, formulaIncludes: ['SUM'], message: 'Gunakan SUM.' }],
  );
  assert.equal(result.passed, false);
  assert.equal(result.results[0].valueOk, true);
  assert.equal(result.results[0].formulaOk, false);
  assert.equal(result.rubric.correctness, 100);
  assert.equal(result.rubric.maintainability, 0);
});

test('evaluateExcelChecks: function names inside string literals do not satisfy formula requirements', () => {
  const result = evaluateExcelChecks(
    { B5: { raw: '="VLOOKUP("' } },
    [{ cell: 'B5', objective: 0, expected: 'VLOOKUP(', formulaIncludes: ['VLOOKUP'], message: 'Gunakan VLOOKUP.' }],
  );
  assert.equal(result.results[0].valueOk, true);
  assert.equal(result.results[0].formulaOk, false);
  assert.equal(result.passed, false);
});

test('evaluateExcelChecks: real nested functions pass and longer names do not match', () => {
  const sheet = {
    A1: { raw: '2' },
    A2: { raw: '3' },
    B1: { raw: '=if(A1>0; sum(A1:A2); 0)' },
    B2: { raw: '=SUMIF(A1:A2; ">0"; A1:A2)' },
  };
  const nested = evaluateExcelChecks(sheet, [{
    cell: 'B1', objective: 0, expected: 5, formulaIncludes: ['IF', 'SUM'], requiredPrecedents: ['A1', 'A2'], message: 'Gunakan IF dan SUM.',
  }]);
  assert.equal(nested.passed, true);
  assert.equal(nested.results[0].formulaOk, true);

  const longerName = evaluateExcelChecks(sheet, [{
    cell: 'B2', objective: 0, expected: 5, formulaIncludes: ['SUM'], message: 'Gunakan SUM.',
  }]);
  assert.equal(longerName.results[0].valueOk, true);
  assert.equal(longerName.results[0].formulaOk, false);
});

test('evaluateExcelChecks: quoted function text cannot hide a real required function', () => {
  const result = evaluateExcelChecks(
    { A1: { raw: '2' }, A2: { raw: '3' }, B1: { raw: '=IF(A1>0; "SUM("; SUM(A1:A2))' } },
    [{ cell: 'B1', objective: 0, expected: 'SUM(', formulaIncludes: ['SUM'], message: 'Gunakan SUM.' }],
  );
  assert.equal(result.results[0].formulaOk, true);
  assert.equal(result.passed, true);
});

test('evaluateExcelChecks: efficiency follows numeric inputs through formula precedents', () => {
  const result = evaluateExcelChecks(
    {
      B2: { raw: '450000' },
      B3: { raw: '750000' },
      B4: { raw: '300000' },
      B5: { raw: '=SUM(B2:B4)' },
      C2: { raw: '=B2/$B$5', format: 'percent' as const },
    },
    [{ cell: 'C2', objective: 0, expected: 0.3, requiredPrecedents: ['B2', 'B5'], format: 'percent', message: 'Hitung porsi omzet.' }],
  );
  assert.equal(result.passed, true);
  assert.equal(result.results[0].efficiencyOk, true);
  assert.equal(result.rubric.efficiency, 100);
  assert.match(result.evidence.efficiency?.[0] ?? '', /lulus uji respons/);
});

test('evaluateExcelChecks: a required precedent that never affects the result fails efficiency', () => {
  const result = evaluateExcelChecks(
    { A1: { raw: '2' }, B1: { raw: '=5+A1*0' } },
    [{ cell: 'B1', objective: 0, expected: 5, requiredPrecedents: ['A1'], message: 'Hubungkan hasil ke input.' }],
  );
  assert.equal(result.results[0].valueOk, true);
  assert.equal(result.results[0].formulaOk, true);
  assert.equal(result.results[0].efficiencyOk, false);
  assert.equal(result.rubric.efficiency, 0);
  assert.equal(result.passed, false);
});

test('evaluateExcelChecks: efficiency without a numeric input stays unmeasured', () => {
  const result = evaluateExcelChecks(
    { B1: { raw: '=IF("x"="x";"SUM(";0)' } },
    [{ cell: 'B1', objective: 0, expected: 'SUM(', formulaIncludes: ['IF'], message: 'Gunakan IF.' }],
  );
  assert.equal(result.passed, true);
  assert.equal(result.results[0].efficiencyOk, null);
  assert.equal(result.rubric.efficiency, null);
  assert.deepEqual(result.evidence.efficiency, []);
});

test('evaluateExcelChecks: mutation must produce the expected business result', () => {
  const sheet = {
    B2: { raw: '45000' },
    B3: { raw: '12000' },
    B4: { raw: '35000' },
    B5: { raw: '=SUM(B2:B3)+35000', format: 'rupiah' as const },
  };
  const result = evaluateExcelChecks(sheet, [{
    cell: 'B5',
    objective: 0,
    expected: 92000,
    formulaIncludes: ['SUM'],
    mutation: { cell: 'B2', delta: 5000, expected: 102000 },
    format: 'rupiah',
    message: 'Total harus mengikuti semua input.',
  }]);
  assert.equal(result.results[0].valueOk, true);
  assert.equal(result.results[0].formulaOk, true);
  assert.equal(result.results[0].mutationOk, false);
  assert.equal(result.rubric.efficiency, 0);
  assert.equal(result.rubric.neatness, 100);
  assert.equal(result.passed, false);
});
