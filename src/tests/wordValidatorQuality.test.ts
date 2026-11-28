import test from 'node:test';
import assert from 'node:assert/strict';

import { parseDocumentStructure, validateWordDocument } from '../engine/wordValidator';

const structuredDocument = `
  <h1>Laporan Kinerja Operasional</h1>
  <h2>Ringkasan Eksekutif</h2>
  <p>Penjualan kuartal ini mengalami pertumbuhan yang stabil berkat distribusi yang tepat waktu. Tim memantau <strong>target penjualan</strong> setiap minggu dan mencatat kendala pelanggan. Hasil pengamatan menjadi dasar rekomendasi perbaikan layanan.</p>
  <h2>Analisis Penjualan</h2>
  <p>Analisis penjualan membandingkan capaian tiga wilayah dengan menggunakan data transaksi terverifikasi. Kenaikan tertinggi berasal dari pelanggan lama, sementara pemasukan produk baru masih perlu ditingkatkan.</p>
  <table>
    <thead><tr><th>Wilayah</th><th>Target</th><th>Realisasi</th></tr></thead>
    <tbody>
      <tr><td>Utara</td><td>80 juta</td><td>92 juta</td></tr>
      <tr><td>Selatan</td><td>70 juta</td><td>76 juta</td></tr>
    </tbody>
  </table>
  <h2>Rekomendasi</h2>
  <ul>
    <li>Perkuat promosi produk baru pada kanal yang paling menguntungkan.</li>
    <li>Evaluasi jadwal distribusi bersama setiap kepala wilayah.</li>
    <li>Laporkan perkembangan penjualan secara berkala kepada manajemen.</li>
  </ul>
  <p>Data laporan diperiksa berdasarkan catatan operasional dan sumber internal perusahaan.<sup>[1]</sup></p>
`;

test('empty or structure-only content returns zero in every rubric dimension', () => {
  const result = validateWordDocument(
    '<h1></h1><p> </p><table><tr><td></td></tr></table><!-- <p>Komentar</p> --><script>teks tersembunyi</script>',
    { minWords: 10, requireH1: true, requireTable: true }
  );

  assert.equal(result.passed, false);
  assert.deepEqual(
    [result.score.correctness, result.score.neatness, result.score.efficiency, result.score.maintainability, result.score.communication, result.score.total],
    [0, 0, 0, 0, 0, 0]
  );
  assert.match(result.feedback[0], /Dokumen masih kosong/);
});

test('visible text ignores tags, comments, scripts, styles, and decodes entities', () => {
  const doc = parseDocumentStructure(`
    <!-- <h1>Judul palsu</h1><p>kata palsu</p> -->
    <style>.contoh { color: red; }</style>
    <script>kata skrip tersembunyi</script>
    <h1>Laporan &amp; Keuangan</h1>
    <p>Penjualan naik 15%&nbsp;dan laba tumbuh.</p>
  `);

  assert.equal(doc.plainText, 'Laporan & Keuangan Penjualan naik 15% dan laba tumbuh.');
  assert.equal(doc.wordCount, 8);
  assert.deepEqual(doc.headings, [{ level: 1, text: 'Laporan & Keuangan' }]);
  assert.equal(doc.paragraphCount, 1);
});

test('placeholder text cannot satisfy a document requirement', () => {
  const result = validateWordDocument(
    '<h1>Laporan</h1><p>Lorem ipsum dolor sit amet. Bagian ini akan diisi tim.</p>',
    { minWords: 5, requireH1: true }
  );

  assert.equal(result.passed, false);
  assert.ok(result.feedback.some((message) => /placeholder/i.test(message)));
});

test('tables require real data rows and formatting tags require visible content', () => {
  const emptyStructure = parseDocumentStructure(
    '<table><tr><th>Kolom</th></tr><tr><td></td></tr></table><ul></ul><strong></strong><sup></sup>'
  );
  assert.equal(emptyStructure.hasTable, false);
  assert.equal(emptyStructure.tableRows, 1);
  assert.equal(emptyStructure.hasList, false);
  assert.equal(emptyStructure.hasBold, false);
  assert.equal(emptyStructure.hasFootnote, false);

  const realStructure = parseDocumentStructure(
    '<table><tr><th>Kolom</th></tr><tr><td>Nilai</td></tr></table><ol><li>Poin nyata</li></ol><b>Penting</b><sup>[2]</sup>'
  );
  assert.equal(realStructure.hasTable, true);
  assert.equal(realStructure.tableRows, 2);
  assert.equal(realStructure.hasList, true);
  assert.equal(realStructure.hasBold, true);
  assert.equal(realStructure.hasFootnote, true);
});

test('repeated keyword gibberish fails even with every required formatting signal', () => {
  const repeated = Array(70).fill('laporan').join(' ');
  const result = validateWordDocument(`
    <h1>Laporan</h1><h2>Laporan</h2>
    <p>${repeated}.</p>
    <table><tr><th>Laporan</th><th>Laporan</th></tr>
      <tr><td>Laporan</td><td>Laporan</td></tr>
      <tr><td>Laporan</td><td>Laporan</td></tr></table>
    <ul><li>Laporan</li><li>Laporan</li><li>Laporan</li></ul>
    <p><strong>Laporan</strong> <sup>[1]</sup></p>
  `, {
    minWords: 100,
    requiredKeywords: ['laporan'],
    requireH1: true,
    requireH2: true,
    requireTable: true,
    minTableRows: 3,
    requireList: true,
    requireBold: true,
    requireFootnote: true,
  });

  assert.equal(result.passed, false);
  assert.ok(result.feedback.some((message) => /repetitif|kurang beragam/i.test(message)));
  assert.ok(result.score.efficiency < 50);
});

test('high lexical diversity does not excuse keyword stuffing', () => {
  const variedTerms = Array.from({ length: 90 }, (_, index) => `indikator${index + 1}`).join(' ');
  const result = validateWordDocument(`
    <h1>Evaluasi Anggaran</h1>
    <p>Anggaran dipantau menggunakan catatan keuangan yang telah diperiksa dan diverifikasi.</p>
    <p>${variedTerms} ${Array(30).fill('anggaran').join(' ')}.</p>
  `, {
    minWords: 100,
    requiredKeywords: ['anggaran'],
    requireH1: true,
  });

  assert.equal(result.passed, false);
  assert.ok(result.feedback.some((message) => /Kata kunci terlalu sering diulang/i.test(message)));
});

test('missing required structure is reported and blocks a passing verdict', () => {
  const result = validateWordDocument(`
    <h1>Laporan Operasional</h1>
    <p>Laporan ini menjelaskan hasil pengamatan terhadap proses penjualan dan distribusi selama periode berjalan. Informasi dikumpulkan dari catatan harian, wawancara petugas, serta perbandingan target dengan realisasi. Hasil pemeriksaan digunakan untuk menyusun perbaikan yang dapat dipertanggungjawabkan.</p>
    <p>Setiap temuan ditinjau kembali oleh kepala divisi sebelum rekomendasi disampaikan kepada manajemen. Dokumen juga memuat rencana tindak lanjut dan jadwal evaluasi agar perbaikan berjalan konsisten.</p>
    <table><tr><th>Kolom</th></tr></table><ul></ul><strong></strong><sup></sup>
  `, {
    minWords: 50,
    requiredKeywords: ['Penjualan', 'Rekomendasi'],
    requireH1: true,
    requireH2: true,
    requireTable: true,
    minTableRows: 3,
    requireList: true,
    requireBold: true,
    requireFootnote: true,
  });

  assert.equal(result.passed, false);
  assert.ok(result.feedback.some((message) => /Sub-Judul \(Heading 2\)/i.test(message)));
  assert.ok(result.feedback.some((message) => /tabel ringkasan data/i.test(message)));
  assert.ok(result.feedback.some((message) => /bullet list/i.test(message)));
  assert.ok(result.feedback.some((message) => /Bold/i.test(message)));
  assert.ok(result.feedback.some((message) => /catatan kaki/i.test(message)));
});

test('academic preset enforces its complete base structure without redundant flags', () => {
  const academicDocument = `
    <h1>BAB I PENDAHULUAN</h1>
    <h2>1.1 Latar Belakang</h2>
    <p>Transformasi digital mengubah cara perkantoran menyimpan dokumen dan mengoordinasikan pekerjaan. Organisasi perlu menilai kesiapan sumber daya, keterampilan pegawai, serta keamanan informasi sebelum menerapkan sistem baru. Evaluasi awal membantu pengambil keputusan memahami hambatan nyata di lapangan.</p>
    <h2>1.2 Rumusan Masalah</h2>
    <p>Penelitian ini menanyakan bagaimana prosedur digital memengaruhi ketepatan waktu penyampaian laporan internal. Data diperiksa melalui wawancara dan observasi agar temuan dapat dipertanggungjawabkan [1]. Tim mencatat keputusan, penanggung jawab, jadwal, serta indikator keberhasilan untuk pemantauan berkala.</p>
  `;
  const result = validateWordDocument(academicDocument, {
    academicPreset: true,
    minWords: 50,
    requiredKeywords: ['BAB I', 'Latar Belakang', 'Rumusan Masalah'],
  });
  assert.equal(result.passed, true);
  assert.equal(result.score.correctness, 100);

  const incomplete = [
    [academicDocument.replace('[1]', ''), /catatan kaki/i],
    [academicDocument.replace('<h1>BAB I PENDAHULUAN</h1>', ''), /Heading 1|hierarki dokumen/i],
    [academicDocument.replace('<h2>1.2 Rumusan Masalah</h2>', ''), /minimal dua sub-bab/i],
    [academicDocument.replaceAll('<p>', '<div>').replaceAll('</p>', '</div>'), /minimal dua paragraf/i],
    [academicDocument.replace('<h2>1.1 Latar Belakang</h2>', '<h3>1.1 Latar Belakang</h3>'), /melompati tingkat heading/i],
  ] as const;
  for (const [html, expectedFeedback] of incomplete) {
    const invalid = validateWordDocument(html, { academicPreset: true, minWords: 50 });
    assert.equal(invalid.passed, false);
    assert.ok(invalid.feedback.some((message) => expectedFeedback.test(message)), invalid.feedback.join(' '));
  }

  const missingExplicitFeatures = validateWordDocument(academicDocument, {
    academicPreset: true,
    minWords: 50,
    requireTable: true,
    requireList: true,
    requireBold: true,
  });
  assert.equal(missingExplicitFeatures.passed, false);
  assert.ok(missingExplicitFeatures.feedback.some((message) => /tabel ringkasan data/i.test(message)));
  assert.ok(missingExplicitFeatures.feedback.some((message) => /bullet list/i.test(message)));
  assert.ok(missingExplicitFeatures.feedback.some((message) => /Bold/i.test(message)));
});

test('a meaningful structured document earns a passing signal-based score', () => {
  const result = validateWordDocument(structuredDocument, {
    minWords: 80,
    requiredKeywords: ['Laporan', 'Penjualan', 'Rekomendasi'],
    requireH1: true,
    requireH2: true,
    requireTable: true,
    minTableRows: 3,
    requireList: true,
    requireBold: true,
    requireFootnote: true,
  });

  assert.equal(result.passed, true);
  assert.ok(result.score.total >= 80);
  assert.ok(result.score.neatness >= 85);
  assert.ok(result.score.communication >= 85);
  assert.ok(result.score.correctness >= 80);
});
