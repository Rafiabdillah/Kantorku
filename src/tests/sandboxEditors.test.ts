import test from 'node:test';
import assert from 'node:assert/strict';

import type { SheetGrid } from '../types';
import {
  buildRestoredCell,
  buildSpreadsheetFillChanges,
} from '../components/editor/SpreadsheetEditor';
import {
  buildWordDocument,
  buildWordExportDocument,
  extractWordDocument,
  type WordFormatting,
} from '../components/editor/WordDocumentEditor';
import { matchesLessonCodeFragment, buildLessonPreviewDocument, resolveLessonTargetCell, validateLessonExcelCell, matchesLessonPreviewTarget } from '../features/learning/components/InteractiveMiniEditor';
import { buildWebPreviewDocument } from '../components/editor/WebPreviewEditor';
import { ALL_LESSONS } from '../content/lessons';
import { runCodeWithTests } from '../engine/codeSandbox';

test('spreadsheet autofill fills downward and upward without replacing its source', () => {
  const grid: SheetGrid = {
    B3: { raw: 'jumlah', format: 'text' },
  };

  assert.deepEqual(buildSpreadsheetFillChanges(grid, 'B3', 2, 4), {
    B4: { raw: 'jumlah', format: 'text' },
    B5: { raw: 'jumlah', format: 'text' },
  });
  assert.deepEqual(buildSpreadsheetFillChanges(grid, 'B3', 0, 2), {
    B1: { raw: 'jumlah', format: 'text' },
    B2: { raw: 'jumlah', format: 'text' },
  });
  assert.deepEqual(buildSpreadsheetFillChanges(grid, 'B3', 2, 2), {});
});

test('spreadsheet autofill shifts only relative row references outside quoted text', () => {
  const grid: SheetGrid = {
    B3: {
      raw: '=SUM(A1*2)+$C4+C$4+LOG10(D1)+"E1"+\'F1\'!G1',
      format: 'number',
    },
  };

  const down = buildSpreadsheetFillChanges(grid, 'B3', 2, 3);
  assert.equal(
    down.B4.raw,
    '=SUM(A2*2)+$C5+C$4+LOG10(D2)+"E1"+\'F1\'!G2',
  );
  assert.equal(down.B4.format, 'number');

  const up = buildSpreadsheetFillChanges(grid, 'B3', 0, 2);
  assert.equal(
    up.B2.raw,
    '=SUM(#REF!*2)+$C3+C$4+LOG10(#REF!)+"E1"+\'F1\'!#REF!',
  );
});

test('spreadsheet autofill shifts three-digit row references and marks out-of-range rows', () => {
  const grid: SheetGrid = {
    B100: { raw: '=A100+B$200' },
  };

  const down = buildSpreadsheetFillChanges(grid, 'B100', 99, 100);
  assert.equal(down.B101.raw, '=A101+B$200');
  const up = buildSpreadsheetFillChanges(grid, 'B100', 97, 99);
  assert.equal(up.B98.raw, '=A98+B$200');
});

test('spreadsheet undo clears stale optional formatting on a newly created cell', () => {
  const current: SheetGrid = {
    A1: {
      raw: '42',
      formatted: '42',
      computed: 42,
      format: 'number',
      isHeader: true,
      highlight: true,
    },
  };

  assert.deepEqual(buildRestoredCell({}, 'A1', current), {
    raw: '',
    formatted: undefined,
    computed: undefined,
    format: undefined,
    isHeader: undefined,
    highlight: undefined,
  });
  assert.equal(buildRestoredCell({}, 'A2', current), null);
});

test('Word document formatting and content survive serialization and export', () => {
  const formatting: WordFormatting = {
    fontFamily: 'Arial',
    lineSpacing: '2.0',
    marginPreset: 'academic_4333',
    paperSize: 'letter',
    watermark: 'Internal & <rahasia>',
    textAlign: 'justify',
  };
  const body = '<h1>Laporan</h1><p>Hasil <strong>nyata</strong>.</p>';
  const document = buildWordDocument(body, formatting);
  const extracted = extractWordDocument(document);

  assert.equal(extracted.body, body);
  assert.deepEqual(extracted.formatting, formatting);

  const exported = buildWordExportDocument(document, formatting);
  assert.match(exported, /size:21\.59cm 27\.94cm;margin:4cm 3cm 3cm 3cm/);
  assert.match(exported, /font-family:'Arial';line-height:2\.0;text-align:justify/);
  assert.match(exported, /Internal &amp; &lt;rahasia&gt;/);
  assert.ok(exported.includes(body));
  assert.ok(!exported.includes('kantorku-word-document'));
});

test('lesson coding validation compares normalized executable source, not comments or literals', () => {
  assert.equal(matchesLessonCodeFragment('return harga * 0.11;', 'return harga*0.11'), true);
  assert.equal(matchesLessonCodeFragment('return harga * 0.10;', 'return harga*0.11'), false);
  assert.equal(matchesLessonCodeFragment('// return harga * 0.11;\nfunction hitung() {}', 'return harga*0.11'), false);
  assert.equal(matchesLessonCodeFragment('const note = "return harga * 0.11";', 'return harga*0.11'), false);
  assert.equal(matchesLessonCodeFragment('const pattern = /return harga \\* 0\\.11/;', 'return harga*0.11'), false);
  assert.equal(
    matchesLessonCodeFragment('function sapa(nama) { return `Halo, ${nama}!`; }', 'return `Halo,'),
    true,
  );
  assert.equal(matchesLessonCodeFragment('console.log("45000")', ''), false);
});

test('HTML and CSS previews disable scripts, network egress, and navigation', () => {
  for (const document of [
    buildWebPreviewDocument('<p>Halo</p>', 'p { color: red; }'),
    buildLessonPreviewDocument('<p>Halo</p>', 'Pratinjau', 'web'),
    buildLessonPreviewDocument('<p>Halo</p>', 'Pratinjau', 'word'),
  ]) {
    expectCsp(document);
  }
});

test('lesson Excel validation requires the intended cell, formula, and result', () => {
  const grid = { C2: { raw: '10' }, C3: { raw: '20' }, C4: { raw: '30' } };
  const options = {
    value: '=sum(C2:C4)',
    targetCell: 'C5',
    grid,
    expectedFormula: '=SUM(C2:C4)',
    expectedResult: 60,
  };
  assert.equal(resolveLessonTargetCell('Ketik =SUM(C2:C4) pada sel C5.'), 'C5');
  assert.equal(resolveLessonTargetCell('Ketik pada sel c5.', 'C5'), 'C5');
  assert.equal(validateLessonExcelCell({ ...options, address: 'B5' }), false);
  assert.equal(validateLessonExcelCell({ ...options, address: 'C5', value: '60' }), false);
  assert.equal(validateLessonExcelCell({ ...options, address: 'C5', value: '=SUM(C2:C3)' }), false);
  assert.equal(validateLessonExcelCell({ ...options, address: 'C5' }), true);
  assert.equal(validateLessonExcelCell({ ...options, address: 'C5', targetCell: '' }), false);
});

test('lesson preview validation ignores comments and checks rendered HTML or parsed CSS', () => {
  assert.equal(matchesLessonPreviewTarget('<!-- <h2>Aneka Snack</h2> -->', '', 'Aneka Snack', 'web'), false);
  assert.equal(matchesLessonPreviewTarget('<h2>Aneka Snack</h2>', '', 'Aneka Snack', 'web'), true);
  assert.equal(matchesLessonPreviewTarget('<input type="text">', '', 'type="email"', 'web'), false);
  assert.equal(matchesLessonPreviewTarget('<input type="email">', '', 'type="email"', 'web'), true);
  assert.equal(matchesLessonPreviewTarget('<div></div>', '/* display: flex; */', 'display: flex', 'web'), false);
  assert.equal(matchesLessonPreviewTarget('<div></div>', '.box { display: flex; }', 'display: flex', 'web'), true);
  assert.equal(matchesLessonPreviewTarget('<!-- <footer> -->', '', '<footer>', 'web'), false);
  assert.equal(matchesLessonPreviewTarget('<h2>PENGALAMAN KERJA</h2>', '', '<h2>KETERAMPILAN</h2>', 'word'), false);
  assert.equal(matchesLessonPreviewTarget('<h2>KETERAMPILAN</h2>', '', '<h2>KETERAMPILAN</h2>', 'word'), true);
  assert.equal(matchesLessonPreviewTarget('<h2 class="section">KETERAMPILAN</h2>', '', '<h2>KETERAMPILAN</h2>', 'word'), true);
});

test('required HTML fragment practices cannot pass with their unchanged initial document', () => {
  const practices = ALL_LESSONS.flatMap((lesson) => lesson.steps.flatMap((step) => (
    step.type === 'coba-sendiri' && step.editorType === 'word'
      && typeof step.expectedOutput === 'string' && step.expectedOutput.trim().startsWith('<')
      ? [{ lesson: lesson.id, step }]
      : []
  )));
  assert.ok(practices.length > 0);
  for (const practice of practices) {
    assert.equal(
      matchesLessonPreviewTarget(String(practice.step.initialData.word || ''), '', String(practice.step.expectedOutput), 'word'),
      false,
      `${practice.lesson}: initial document already satisfies the requested change`,
    );
  }
});

const CODING_REFERENCE_SOLUTIONS: Record<string, string> = {
  'les-code-tax-calc': 'function hitungPPN(harga) { return harga * 0.11; }',
  'les-code-template-literals': 'function konfirmasiPesanan(id) { return `Pesanan ${id} berhasil diproses`; }',
  'les-code-conditional-logic': 'function cekSaldo(saldo, biaya) { return saldo >= biaya ? "CUKUP" : "KURANG"; }',
  'les-code-multi-condition': 'function nilaiGrade(skor) { if (skor >= 85) return "BAIK"; else if (skor >= 60) return "CUKUP"; else return "KURANG"; }',
  'les-code-logical-operators': 'function bolehLibur(isWeekend, isHariLibur) { return isWeekend || isHariLibur; }',
  'les-code-loops-iteration': 'function faktorial(n) { let hasil = 1; for (let i = 1; i <= n; i++) hasil *= i; return hasil; }',
  'les-code-array-operations': 'function cekStok(daftar, item) { return daftar.includes(item); }',
};

test('every required coding practice has executable test cases and its reference solution passes', async () => {
  const practices = ALL_LESSONS.flatMap((lesson) => lesson.steps.flatMap((step) => (
    step.type === 'coba-sendiri' && step.editorType === 'coding' && step.expectedOutput !== undefined
      ? [{ lesson: lesson.id, step: step.title, ...step }]
      : []
  )));
  assert.ok(practices.length >= 18);
  for (const practice of practices) {
    assert.ok(practice.expectedFunctionName, `${practice.lesson}: missing function name`);
    assert.ok(practice.codeTestCases && practice.codeTestCases.length > 0, `${practice.lesson}: missing test cases`);
    const referenceCode = CODING_REFERENCE_SOLUTIONS[practice.lesson] ?? String(practice.initialData.code);
    assert.equal(matchesLessonCodeFragment(referenceCode, String(practice.expectedOutput)), true, `${practice.lesson}: reference misses required construct`);
    const result = await runCodeWithTests(
      referenceCode,
      practice.codeTestCases!,
      practice.expectedFunctionName,
    );
    assert.equal(result.success, true, `${practice.lesson}: ${result.friendlyError || result.error || JSON.stringify(result.testResults)}`);
  }
});

test('every required Excel practice resolves a concrete target cell', () => {
  const practices = ALL_LESSONS.flatMap((lesson) => lesson.steps.flatMap((step) => (
    step.type === 'coba-sendiri' && step.editorType === 'excel' && (step.expectedFormula !== undefined || step.expectedOutput !== undefined)
      ? [{ lesson: lesson.id, step }]
      : []
  )));
  assert.ok(practices.length > 0);
  for (const practice of practices) {
    assert.ok(
      resolveLessonTargetCell(practice.step.validationHint, practice.step.targetCell),
      `${practice.lesson}: unresolved target cell`,
    );
  }
});

function expectCsp(document: string): void {
  const csp = document.match(/content="([^"]+)"/)?.[1] || '';
  assert.match(csp, /script-src 'none'/);
  assert.match(csp, /connect-src 'none'/);
  assert.match(csp, /form-action 'none'/);
  assert.doesNotMatch(csp, /navigate-to/);
}
