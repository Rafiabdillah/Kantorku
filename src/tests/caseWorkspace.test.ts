import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createCaseDraftController,
  evaluateCaseSubmission,
  formatCaseDeadline,
  getCaseScopeChanges,
  getReachedScopeChanges,
  getUnacceptedReachedScopeChanges,
  hydrateCaseWork,
} from '../components/cases/CaseFileView';
import type { CaseFile, CaseWorkState } from '../types';
import type { CaseDeliverableResult } from '../engine/caseDeliverable';
import { UNMEASURED_RUBRIC } from '../engine/evaluation';

const HOUR_MS = 60 * 60 * 1000;
const PASSED_DELIVERABLE: CaseDeliverableResult = {
  checked: true,
  passed: true,
  messages: [],
  rubric: { ...UNMEASURED_RUBRIC },
  evidence: {},
};

test('case deadline countdown uses the persisted timestamp and reports real overdue time', () => {
  const deadlineAt = 1_800_000_000_000;
  assert.deepEqual(formatCaseDeadline(deadlineAt, deadlineAt - 3_661_000), {
    label: 'Sisa 01:01:01',
    overdue: false,
  });
  assert.deepEqual(formatCaseDeadline(deadlineAt, deadlineAt), {
    label: 'Terlambat 00:00:00',
    overdue: true,
  });
  assert.deepEqual(formatCaseDeadline(deadlineAt, deadlineAt + 65_000), {
    label: 'Terlambat 00:01:05',
    overdue: true,
  });
  assert.deepEqual(formatCaseDeadline(Number.NaN, Date.now()), {
    label: 'Tenggat tidak tersedia',
    overdue: false,
  });
});

test('scope changes are pending only once their elapsed hour is reached', () => {
  const startedAt = 1_700_000_000_000;
  const scopeChanges = [
    { hour: 1, description: 'Tambahkan rekap harian.', impact: 'Perbarui tabel.' },
    { hour: 3, description: 'Naikkan asumsi biaya.', impact: 'Hitung ulang margin.' },
  ];

  assert.deepEqual(
    getUnacceptedReachedScopeChanges(scopeChanges, startedAt, [], startedAt + 3 * HOUR_MS - 1),
    [scopeChanges[0]],
  );
  assert.deepEqual(
    getUnacceptedReachedScopeChanges(scopeChanges, startedAt, [], startedAt + 3 * HOUR_MS),
    scopeChanges,
  );
});

test('every reached scope change needs its persisted description accepted', () => {
  const startedAt = 1_700_000_000_000;
  const scopeChanges = [
    { hour: 1, description: 'Tambahkan rekap harian.', impact: 'Perbarui tabel.' },
    { hour: 2, description: 'Tambahkan catatan retur.', impact: 'Pisahkan retur.' },
  ];
  const now = startedAt + 2 * HOUR_MS;

  assert.deepEqual(
    getUnacceptedReachedScopeChanges(scopeChanges, startedAt, [scopeChanges[0].description], now),
    [scopeChanges[1]],
  );
  assert.deepEqual(
    getUnacceptedReachedScopeChanges(scopeChanges, startedAt, scopeChanges.map((change) => change.description), now),
    [],
  );
  assert.deepEqual(getUnacceptedReachedScopeChanges(undefined, startedAt, [], now), []);
  assert.deepEqual(getReachedScopeChanges(scopeChanges, startedAt, startedAt + HOUR_MS - 1), []);
  assert.deepEqual(getReachedScopeChanges(scopeChanges, startedAt, startedAt + HOUR_MS), [scopeChanges[0]]);
});

test('legacy minute-based scope changes join the same reached-and-accepted workflow', () => {
  const caseItem = makeCase({
    scopeChanges: [{ hour: 1, description: 'Perubahan jam.', impact: 'Dampak jam.' }],
    scopeChange: {
      triggerAfterMinutes: 2,
      sender: 'Klien',
      message: 'Tambahkan ringkasan dua menit.',
      newObjective: 'Tulis ringkasan.',
    },
  });
  const changes = getCaseScopeChanges(caseItem);
  assert.equal(changes[0].hour, 2 / 60);
  assert.equal(changes[0].description, 'Tambahkan ringkasan dua menit.');
  assert.equal(changes[1].hour, 1);

  const startedAt = 1_700_000_000_000;
  assert.deepEqual(
    getUnacceptedReachedScopeChanges(changes, startedAt, [], startedAt + 2 * 60 * 1000 - 1),
    [],
  );
  assert.deepEqual(
    getUnacceptedReachedScopeChanges(changes, startedAt, [], startedAt + 2 * 60 * 1000),
    [changes[0]],
  );
});

function makeCase(overrides: Partial<CaseFile> = {}): CaseFile {
  return {
    id: 'case-workspace-test',
    title: 'Kasus Uji Ruang Kerja',
    industry: 'Uji',
    tier: 1,
    module: 'coding',
    channel: 'email',
    deadlineHours: 4,
    clientName: 'Klien Uji',
    character: 'sari',
    summary: 'Ringkasan uji.',
    emails: [],
    chats: [],
    initialData: { code: 'return 0;', word: '<p>Dokumen awal.</p>' },
    clarifyingQuestions: [
      {
        id: 'scope',
        question: 'Apa cakupan pekerjaan?',
        options: [
          { id: 'safe', text: 'Cakupan aman.', isOptimal: true, bossResponse: 'Baik.' },
          { id: 'broad', text: 'Cakupan luas.', isOptimal: false, bossResponse: 'Perlu alasan.' },
        ],
      },
      {
        id: 'deadline',
        question: 'Kapan hasil dibutuhkan?',
        options: [
          { id: 'today', text: 'Hari ini.', isOptimal: true, bossResponse: 'Baik.' },
          { id: 'later', text: 'Minggu depan.', isOptimal: false, bossResponse: 'Terlambat.' },
        ],
      },
    ],
    scopeChanges: [
      { hour: 1, description: 'Tambahkan uji batas.', impact: 'Perbarui kode.' },
    ],
    ...overrides,
  } as CaseFile;
}

function makeWork(caseItem: CaseFile, overrides: Partial<CaseWorkState> = {}): CaseWorkState {
  const now = 1_700_000_000_000;
  return hydrateCaseWork(caseItem, {
    sheet: {},
    code: 'return 1;',
    word: '<p>Dokumen awal.</p>',
    html: '',
    css: '',
    clarificationAnswers: { scope: 'safe', deadline: 'today' },
    handoverNote: 'Saya menyelesaikan seluruh permintaan. Uji batas sudah diperiksa dan hasilnya siap diserahkan.',
    startedAt: now,
    deadlineAt: now + 4 * HOUR_MS,
    acceptedScopeChanges: [],
    ...overrides,
  }, now);
}

test('draft hydration preserves every saved editor field and repairs legacy missing data', () => {
  const caseItem = makeCase();
  const now = 1_700_000_000_000;
  const savedSheet = { A1: { raw: 'tersimpan', format: 'text' as const } };
  const hydrated = hydrateCaseWork(caseItem, {
    sheet: savedSheet,
    code: '',
    word: '<p>Dokumen tersimpan.</p>',
    html: '<main>HTML tersimpan</main>',
    css: 'main { color: red; }',
    clarificationAnswers: { scope: 'broad' },
    handoverNote: '',
    startedAt: now - HOUR_MS,
    deadlineAt: now + HOUR_MS,
    acceptedScopeChanges: ['Perubahan lama.'],
    completedAt: now,
  }, now);

  assert.equal(hydrated.sheet, savedSheet, 'A valid saved sheet must not be replaced by initial data');
  assert.equal(hydrated.code, '', 'An intentionally blank saved editor must stay blank');
  assert.equal(hydrated.word, '<p>Dokumen tersimpan.</p>');
  assert.equal(hydrated.html, '<main>HTML tersimpan</main>');
  assert.equal(hydrated.css, 'main { color: red; }');
  assert.deepEqual(hydrated.clarificationAnswers, { scope: 'broad' });
  assert.equal(hydrated.handoverNote, '');
  assert.equal(hydrated.startedAt, now - HOUR_MS);
  assert.equal(hydrated.deadlineAt, now + HOUR_MS);
  assert.deepEqual(hydrated.acceptedScopeChanges, ['Perubahan lama.']);
  assert.equal(hydrated.completedAt, now);

  const legacy = hydrateCaseWork(caseItem, {
    sheet: { A1: { raw: 'draft lama' } },
    code: 'return 2;',
    clarificationAnswers: null,
    acceptedScopeChanges: ['valid', 42],
  } as unknown as Partial<CaseWorkState>, now);
  assert.equal(legacy.word, caseItem.initialData.word);
  assert.equal(legacy.html, '');
  assert.equal(legacy.css, '');
  assert.equal(legacy.handoverNote, '');
  assert.deepEqual(legacy.clarificationAnswers, {});
  assert.deepEqual(legacy.acceptedScopeChanges, ['valid']);
  assert.equal(legacy.startedAt, now);
  assert.equal(legacy.deadlineAt, now + 4 * HOUR_MS);

  const initialCase = makeCase({ initialData: { excel: { A1: { raw: 'Awal' } } } });
  const initialOnly = hydrateCaseWork(initialCase, {}, now);
  initialOnly.sheet.A1.raw = 'Berubah';
  assert.equal(initialCase.initialData.excel?.A1.raw, 'Awal', 'Fallback sheets must be cloned');
});

test('draft controller coalesces edits, flushes on dispose, and never double-writes a flushed patch', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const caseItem = makeCase();
  const initial = makeWork(caseItem);
  const persisted: Partial<CaseWorkState>[] = [];
  const controller = createCaseDraftController(initial, (patch) => persisted.push(patch));

  controller.update({ html: '<main>pertama</main>' });
  controller.update({ html: '<main>terbaru</main>', css: 'main {}' });
  assert.equal(persisted.length, 0);
  assert.equal(controller.getSnapshot().html, '<main>terbaru</main>');
  assert.equal(controller.getSnapshot().css, 'main {}');

  t.mock.timers.tick(299);
  assert.equal(persisted.length, 0);
  t.mock.timers.tick(1);
  assert.deepEqual(persisted, [{ html: '<main>terbaru</main>', css: 'main {}' }]);

  controller.update({ handoverNote: 'Belum dikirim' });
  controller.dispose();
  controller.dispose();
  t.mock.timers.tick(300);
  assert.deepEqual(persisted[1], { handoverNote: 'Belum dikirim' });
  assert.equal(persisted.length, 2, 'Dispose and the cancelled timer must not duplicate persistence');
});

test('immediate clarification persistence flushes older editor edits first without losing either patch', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const caseItem = makeCase();
  const persisted: Partial<CaseWorkState>[] = [];
  const controller = createCaseDraftController(makeWork(caseItem), (patch) => persisted.push(patch));

  controller.update({ code: 'return 3;' });
  controller.update({ clarificationAnswers: { scope: 'broad', deadline: 'today' } }, true);

  assert.deepEqual(persisted, [
    { code: 'return 3;' },
    { clarificationAnswers: { scope: 'broad', deadline: 'today' } },
  ]);
  t.mock.timers.tick(300);
  assert.equal(persisted.length, 2);
});

test('handover evaluation requires a valid answer to every clarification question', async () => {
  const caseItem = makeCase({ scopeChanges: [] });
  const startedAt = 1_700_000_000_000;
  const evaluator = async () => PASSED_DELIVERABLE;

  const unanswered = await evaluateCaseSubmission(caseItem, makeWork(caseItem, {
    clarificationAnswers: { scope: 'safe' },
  }), startedAt, evaluator);
  assert.ok(unanswered.blockers.some((blocker) => blocker.includes('belum menjawab pertanyaan klarifikasi')));

  const unknownOption = await evaluateCaseSubmission(caseItem, makeWork(caseItem, {
    clarificationAnswers: { scope: 'safe', deadline: 'option-from-an-old-save' },
  }), startedAt, evaluator);
  assert.ok(unknownOption.blockers.some((blocker) => blocker.includes('belum menjawab pertanyaan klarifikasi')));

  const allOptimal = await evaluateCaseSubmission(caseItem, makeWork(caseItem), startedAt, evaluator);
  assert.deepEqual(allOptimal.blockers, []);
  assert.equal(allOptimal.rubric.communication, 100);

  const suboptimal = await evaluateCaseSubmission(caseItem, makeWork(caseItem, {
    clarificationAnswers: { scope: 'broad', deadline: 'today' },
    handoverNote: 'Saya memilih cakupan luas dan tenggat hari ini. Koreksi serta mitigasi risiko akan saya jelaskan kepada klien.',
  }), startedAt, evaluator);
  assert.deepEqual(suboptimal.blockers, [], 'A non-optimal answer is accountable in the note, not an automatic rejection');
  assert.equal(suboptimal.rubric.communication, 90);
  assert.ok(suboptimal.notes.some((note) => note.includes('belum optimal')));

  const noQuestions = await evaluateCaseSubmission(makeCase({ clarifyingQuestions: [], scopeChanges: [] }), makeWork(caseItem), startedAt, evaluator);
  assert.deepEqual(noQuestions.blockers, []);
});

test('handover evaluation re-checks scope changes that arrive during async evaluation', async (t) => {
  const caseItem = makeCase();
  const startedAt = 1_700_000_000_000;
  let clock = startedAt + HOUR_MS - 1;
  t.mock.method(Date, 'now', () => clock);
  const evaluator = async () => {
    clock += 1;
    return PASSED_DELIVERABLE;
  };

  const newlyReached = await evaluateCaseSubmission(caseItem, makeWork(caseItem), startedAt, evaluator);
  assert.ok(newlyReached.blockers.some((blocker) => blocker.includes('Tambahkan uji batas.')));

  const alreadyAccepted = await evaluateCaseSubmission(caseItem, makeWork(caseItem, {
    acceptedScopeChanges: ['Tambahkan uji batas.'],
  }), startedAt, evaluator);
  assert.deepEqual(alreadyAccepted.blockers, []);
});

test('handover evaluation keeps deliverable, unchanged-work, and default-note blockers', async () => {
  const caseItem = makeCase();
  const work = makeWork(caseItem, { code: 'return 0;', handoverNote: 'Tugas telah selesai dirapikan sesuai instruksi.' });
  const review = await evaluateCaseSubmission(caseItem, work, work.startedAt, async () => ({
    checked: true,
    passed: false,
    messages: ['Uji batas gagal.'],
    rubric: { ...UNMEASURED_RUBRIC },
    evidence: {},
  }));

  assert.ok(review.blockers.some((blocker) => blocker.includes('Uji batas gagal.')));
  assert.ok(review.blockers.some((blocker) => blocker.includes('persis seperti kondisi awal')));
  assert.ok(review.blockers.some((blocker) => blocker.includes('masih memakai contoh bawaan')));
});
