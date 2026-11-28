import { CaseFile } from '../../../types';
import { D4_SQL_CONSTANTS } from './constants';

const sales = D4_SQL_CONSTANTS.sales;
const countWhere = (predicate: (sale: (typeof sales)[number]) => boolean): number => sales.filter(predicate).length;
const sumWhere = (predicate: (sale: (typeof sales)[number]) => boolean): number => (
  sales.filter(predicate).reduce((total, sale) => total + sale.amount, 0)
);
const regionCount = (region: string): number => countWhere((sale) => sale.region === region);
const regionSum = (region: string): number => sumWhere((sale) => sale.region === region);
const monthCount = (month: string): number => countWhere((sale) => sale.saleDate.startsWith(`2026-${month}`));
const monthSum = (month: string): number => sumWhere((sale) => sale.saleDate.startsWith(`2026-${month}`));
const productCount = (product: string): number => countWhere((sale) => sale.product === product);
const productSum = (product: string): number => sumWhere((sale) => sale.product === product);
const totalSales = sales.reduce((total, sale) => total + sale.amount, 0);

const sourceGrid = Object.fromEntries(sales.flatMap((sale, index) => {
  const row = index + 5;
  return [
    [`A${row}`, { raw: String(sale.saleId), format: 'number' as const }],
    [`B${row}`, { raw: sale.saleDate, format: 'date' as const }],
    [`C${row}`, { raw: sale.product }],
    [`D${row}`, { raw: String(sale.amount), format: 'rupiah' as const }],
    [`E${row}`, { raw: sale.region }],
    [`F${row}`, { raw: '', format: 'number' as const }],
  ];
}));

export const D4_CASES: CaseFile[] = [{
  id: 'case-d4-01',
  code: 'D4-C1',
  title: 'Audit Kueri Penjualan Multiwilayah',
  industry: 'Ritel dan Analitik Data',
  tier: 3,
  scale: 'menengah',
  businessFunction: 'Analisis data',
  module: 'excel',
  modules: ['excel'],
  channel: 'email',
  deadlineHours: 4,
  estimatedMinutes: 35,
  tags: ['sql', 'sqlite', 'agregasi', 'join'],
  stakeholders: [{ nama: 'Mira', peran: 'Analis Data', kepentingan: 'Meminta laporan yang dapat direproduksi', gayaBicara: 'tegas dan berbasis bukti' }],
  clientName: 'PT Data Niaga',
  character: 'sari',
  requires: ['sql-local'],
  summary: `Gunakan data konstanta ${sales.length} transaksi, jalankan kueri SQLite lokal, lalu cocokkan agregasi wilayah, bulan, produk, dan jumlah baris pada lembar audit.`,
  attachments: [{ type: 'csv', name: 'sales.csv', description: 'Data penjualan yang sudah dimuat ke tabel SQLite lokal.' }],
  deliverables: [{
    name: 'Lembar Audit Hasil Kueri Penjualan',
    module: 'excel',
    specification: 'Lembar audit memuat query SQLite beserta agregasi formula wilayah, bulan, produk, dan pemeriksaan duplikasi kunci.',
    requiredElements: ['WHERE dan ORDER BY', 'SUM dan GROUP BY', 'INNER JOIN atau LEFT JOIN', 'Pemeriksaan duplikasi'],
  }],
  timeline: [
    { hour: 1, event: 'Memuat data dan memeriksa skema sales serta products.' },
    { hour: 3, event: 'Menjalankan kueri agregasi dan JOIN.' },
    { hour: 4, event: 'Mencocokkan hasil SQL dengan formula lembar audit dan verifikasi baris.' },
  ],
  emails: [{ from: 'Mira <mira@data-niaga.id>', subject: 'Permintaan audit kueri penjualan', timestamp: 'Pagi', body: 'Jalankan kueri pada SQLite lokal. Jangan menebak hasil: kunci jawaban harus berasal dari hasil eksekusi. Cantumkan query final dan isi lembar audit formula.' }],
  chats: [{ sender: 'Mira', role: 'Analis Data', time: '09:00', message: 'Pastikan JOIN tidak menambah atau menghapus baris secara tidak sengaja. Total semua kelompok harus tetap 36 baris.' }],
  clarifyingQuestions: [{ id: 'd4-q1', question: 'Langkah mana yang paling penting sebelum JOIN?', options: [
    { id: 'a', text: 'Memastikan kunci dan kardinalitas', isOptimal: true, bossResponse: 'Benar. Kunci dan kardinalitas menentukan integritas gabungan.' },
    { id: 'b', text: 'Langsung memakai SELECT *', isOptimal: false, bossResponse: 'Belum cukup; kolom dan relasi perlu ditentukan.' },
  ] }],
  initialData: {
    code: 'SELECT product, amount FROM sales;',
    excel: {
      A1: { raw: 'Audit Hasil Kueri Penjualan Q1', isHeader: true },
      A2: { raw: 'Sumber data: 36 transaksi sales. Lengkapi formula audit setelah query SQL dijalankan.' },
      A4: { raw: 'sale_id', isHeader: true }, B4: { raw: 'sale_date', isHeader: true },
      C4: { raw: 'product', isHeader: true }, D4: { raw: 'amount', isHeader: true },
      E4: { raw: 'region', isHeader: true }, F4: { raw: 'Duplikat ID', isHeader: true },
      ...sourceGrid,
      G4: { raw: 'Wilayah', isHeader: true }, H4: { raw: 'Jumlah Baris', isHeader: true }, I4: { raw: 'Total Penjualan', isHeader: true },
      G5: { raw: 'Bandung' }, H5: { raw: '', format: 'number' }, I5: { raw: '', format: 'rupiah' },
      G6: { raw: 'Jakarta' }, H6: { raw: '', format: 'number' }, I6: { raw: '', format: 'rupiah' },
      G7: { raw: 'Surabaya' }, H7: { raw: '', format: 'number' }, I7: { raw: '', format: 'rupiah' },
      G8: { raw: 'Total' }, H8: { raw: '', format: 'number' }, I8: { raw: '', format: 'rupiah' },
      G11: { raw: 'Bulan', isHeader: true }, H11: { raw: 'Jumlah Baris', isHeader: true }, I11: { raw: 'Total Penjualan', isHeader: true },
      G12: { raw: '2026-01' }, H12: { raw: '', format: 'number' }, I12: { raw: '', format: 'rupiah' },
      G13: { raw: '2026-02' }, H13: { raw: '', format: 'number' }, I13: { raw: '', format: 'rupiah' },
      G14: { raw: '2026-03' }, H14: { raw: '', format: 'number' }, I14: { raw: '', format: 'rupiah' },
      G15: { raw: 'Total' }, H15: { raw: '', format: 'number' }, I15: { raw: '', format: 'rupiah' },
      G18: { raw: 'Baris dengan sale_id duplikat' }, H18: { raw: '', format: 'number' },
      G22: { raw: 'Produk', isHeader: true }, H22: { raw: 'Kategori', isHeader: true },
      I22: { raw: 'Jumlah Baris', isHeader: true }, J22: { raw: 'Total Penjualan', isHeader: true },
      G23: { raw: 'Laptop' }, H23: { raw: '', format: 'text' }, I23: { raw: '', format: 'number' }, J23: { raw: '', format: 'rupiah' },
      G24: { raw: 'Keyboard' }, H24: { raw: '', format: 'text' }, I24: { raw: '', format: 'number' }, J24: { raw: '', format: 'rupiah' },
      G25: { raw: 'Mouse' }, H25: { raw: '', format: 'text' }, I25: { raw: '', format: 'number' }, J25: { raw: '', format: 'rupiah' },
      G26: { raw: 'Total' }, I26: { raw: '', format: 'number' }, J26: { raw: '', format: 'rupiah' },
      K4: { raw: 'product', isHeader: true }, L4: { raw: 'category', isHeader: true },
      K5: { raw: 'Laptop' }, L5: { raw: 'Elektronik' },
      K6: { raw: 'Keyboard' }, L6: { raw: 'Aksesori' },
      K7: { raw: 'Mouse' }, L7: { raw: 'Aksesori' },
    },
  },
  excelChecks: [
    { cell: 'H5', expected: regionCount('Bandung'), formulaIncludes: ['COUNTIF'], requiredPrecedents: ['E5', 'G5'], message: 'Hitung baris penjualan Bandung dari data sumber.' },
    { cell: 'I5', expected: regionSum('Bandung'), formulaIncludes: ['SUMIF'], requiredPrecedents: ['D5', 'E5', 'G5'], message: 'Jumlahkan penjualan Bandung dengan kriteria wilayah.' },
    { cell: 'H6', expected: regionCount('Jakarta'), formulaIncludes: ['COUNTIF'], requiredPrecedents: ['E5', 'G6'], message: 'Hitung baris penjualan Jakarta dari data sumber.' },
    { cell: 'I6', expected: regionSum('Jakarta'), formulaIncludes: ['SUMIF'], requiredPrecedents: ['D5', 'E5', 'G6'], message: 'Jumlahkan penjualan Jakarta dengan kriteria wilayah.' },
    { cell: 'H7', expected: regionCount('Surabaya'), formulaIncludes: ['COUNTIF'], requiredPrecedents: ['E5', 'G7'], message: 'Hitung baris penjualan Surabaya dari data sumber.' },
    { cell: 'I7', expected: regionSum('Surabaya'), formulaIncludes: ['SUMIF'], requiredPrecedents: ['D5', 'E5', 'G7'], message: 'Jumlahkan penjualan Surabaya dengan kriteria wilayah.' },
    { cell: 'H8', expected: sales.length, formulaIncludes: ['SUM'], requiredPrecedents: ['H5', 'H6', 'H7'], message: 'Total baris seluruh wilayah harus tetap 36.' },
    { cell: 'I8', expected: totalSales, formulaIncludes: ['SUM'], requiredPrecedents: ['I5', 'I6', 'I7'], mutation: { cell: 'D5', delta: 1000000, expected: totalSales + 1000000 }, format: 'rupiah', message: 'Total wilayah harus sama dengan total data sumber.' },
    { cell: 'H12', expected: monthCount('01'), formulaIncludes: ['COUNTIF'], requiredPrecedents: ['B5', 'G12'], message: 'Hitung transaksi Januari berdasarkan prefiks tanggal.' },
    { cell: 'I12', expected: monthSum('01'), formulaIncludes: ['SUMIF'], requiredPrecedents: ['D5', 'B5', 'G12'], format: 'rupiah', message: 'Jumlahkan penjualan Januari.' },
    { cell: 'H13', expected: monthCount('02'), formulaIncludes: ['COUNTIF'], requiredPrecedents: ['B5', 'G13'], message: 'Hitung transaksi Februari berdasarkan prefiks tanggal.' },
    { cell: 'I13', expected: monthSum('02'), formulaIncludes: ['SUMIF'], requiredPrecedents: ['D5', 'B5', 'G13'], format: 'rupiah', message: 'Jumlahkan penjualan Februari.' },
    { cell: 'H14', expected: monthCount('03'), formulaIncludes: ['COUNTIF'], requiredPrecedents: ['B5', 'G14'], message: 'Hitung transaksi Maret berdasarkan prefiks tanggal.' },
    { cell: 'I14', expected: monthSum('03'), formulaIncludes: ['SUMIF'], requiredPrecedents: ['D5', 'B5', 'G14'], format: 'rupiah', message: 'Jumlahkan penjualan Maret.' },
    { cell: 'H15', expected: sales.length, formulaIncludes: ['SUM'], requiredPrecedents: ['H12', 'H13', 'H14'], message: 'Total baris bulanan harus tetap 36.' },
    { cell: 'I15', expected: totalSales, formulaIncludes: ['SUM'], requiredPrecedents: ['I12', 'I13', 'I14'], mutation: { cell: 'D5', delta: 1000000, expected: totalSales + 1000000 }, format: 'rupiah', message: 'Total bulanan harus sama dengan total wilayah.' },
    { cell: 'H18', expected: 0, formulaIncludes: ['COUNTIF'], requiredPrecedents: ['F5'], message: 'Tidak boleh ada sale_id duplikat sebelum JOIN.' },
    { cell: 'H23', expected: 'Elektronik', formulaIncludes: ['VLOOKUP'], requiredPrecedents: ['G23', 'K5', 'L5'], message: 'Ambil kategori Laptop dari tabel produk.' },
    { cell: 'H24', expected: 'Aksesori', formulaIncludes: ['VLOOKUP'], requiredPrecedents: ['G24', 'K6', 'L6'], message: 'Ambil kategori Keyboard dari tabel produk.' },
    { cell: 'H25', expected: 'Aksesori', formulaIncludes: ['VLOOKUP'], requiredPrecedents: ['G25', 'K7', 'L7'], message: 'Ambil kategori Mouse dari tabel produk.' },
    { cell: 'I23', expected: productCount('Laptop'), formulaIncludes: ['COUNTIF'], requiredPrecedents: ['C5', 'G23'], message: 'Hitung transaksi Laptop.' },
    { cell: 'I24', expected: productCount('Keyboard'), formulaIncludes: ['COUNTIF'], requiredPrecedents: ['C5', 'G24'], message: 'Hitung transaksi Keyboard.' },
    { cell: 'I25', expected: productCount('Mouse'), formulaIncludes: ['COUNTIF'], requiredPrecedents: ['C5', 'G25'], message: 'Hitung transaksi Mouse.' },
    { cell: 'J23', expected: productSum('Laptop'), formulaIncludes: ['SUMIF'], requiredPrecedents: ['D5', 'C5', 'G23'], format: 'rupiah', message: 'Jumlahkan penjualan Laptop.' },
    { cell: 'J24', expected: productSum('Keyboard'), formulaIncludes: ['SUMIF'], requiredPrecedents: ['D5', 'C5', 'G24'], format: 'rupiah', message: 'Jumlahkan penjualan Keyboard.' },
    { cell: 'J25', expected: productSum('Mouse'), formulaIncludes: ['SUMIF'], requiredPrecedents: ['D5', 'C5', 'G25'], format: 'rupiah', message: 'Jumlahkan penjualan Mouse.' },
    { cell: 'I26', expected: sales.length, formulaIncludes: ['SUM'], requiredPrecedents: ['I23', 'I24', 'I25'], message: 'Total baris produk tidak boleh berubah setelah JOIN.' },
    { cell: 'J26', expected: totalSales, formulaIncludes: ['SUM'], requiredPrecedents: ['J23', 'J24', 'J25'], mutation: { cell: 'D5', delta: 1000000, expected: totalSales + 1000000 }, format: 'rupiah', message: 'Total produk harus sama dengan total data sumber.' },
  ],
  checkSolution: {
    code: `-- Agregasi multiwilayah dengan JOIN kardinalitas satu-ke-banyak.
WITH product_catalog(product, category) AS (
  VALUES ('Laptop', 'Elektronik'), ('Keyboard', 'Aksesori'), ('Mouse', 'Aksesori')
)
SELECT p.product, p.category, COUNT(*) AS transaction_rows, SUM(s.amount) AS total_sales
FROM sales AS s
INNER JOIN product_catalog AS p ON p.product = s.product
WHERE s.amount >= 0
GROUP BY p.product, p.category
ORDER BY total_sales DESC;

-- Verifikasi terpisah: kunci penjualan harus unik sebelum JOIN.
SELECT sale_id, COUNT(*) AS duplicate_rows
FROM sales
GROUP BY sale_id
HAVING COUNT(*) > 1;`,
    excel: {
      ...Object.fromEntries(sales.map((sale, index) => [`F${index + 5}`, `=COUNTIF($A$5:$A$40;A${index + 5})-1`])),
      H5: '=COUNTIF($E$5:$E$40;G5)', I5: '=SUMIF($E$5:$E$40;G5;$D$5:$D$40)',
      H6: '=COUNTIF($E$5:$E$40;G6)', I6: '=SUMIF($E$5:$E$40;G6;$D$5:$D$40)',
      H7: '=COUNTIF($E$5:$E$40;G7)', I7: '=SUMIF($E$5:$E$40;G7;$D$5:$D$40)',
      H8: '=SUM(H5:H7)', I8: '=SUM(I5:I7)',
      H12: '=COUNTIF($B$5:$B$40;G12&"-*")', I12: '=SUMIF($B$5:$B$40;G12&"-*";$D$5:$D$40)',
      H13: '=COUNTIF($B$5:$B$40;G13&"-*")', I13: '=SUMIF($B$5:$B$40;G13&"-*";$D$5:$D$40)',
      H14: '=COUNTIF($B$5:$B$40;G14&"-*")', I14: '=SUMIF($B$5:$B$40;G14&"-*";$D$5:$D$40)',
      H15: '=SUM(H12:H14)', I15: '=SUM(I12:I14)',
      H18: '=COUNTIF($F$5:$F$40;">0")',
      H23: '=VLOOKUP(G23;$K$5:$L$7;2;FALSE)', I23: '=COUNTIF($C$5:$C$40;G23)', J23: '=SUMIF($C$5:$C$40;G23;$D$5:$D$40)',
      H24: '=VLOOKUP(G24;$K$5:$L$7;2;FALSE)', I24: '=COUNTIF($C$5:$C$40;G24)', J24: '=SUMIF($C$5:$C$40;G24;$D$5:$D$40)',
      H25: '=VLOOKUP(G25;$K$5:$L$7;2;FALSE)', I25: '=COUNTIF($C$5:$C$40;G25)', J25: '=SUMIF($C$5:$C$40;G25;$D$5:$D$40)',
      I26: '=SUM(I23:I25)', J26: '=SUM(J23:J25)',
    },
  },
  referenceSolutions: [
    'Jalankan agregasi SUM dan GROUP BY pada SQLite, lalu cocokkan total wilayah, bulan, dan produk pada lembar audit.',
    'Gunakan JOIN setelah memastikan kunci produk unik dan verifikasi COUNT(*) tetap 36 tanpa duplikasi sale_id.',
  ],
  reputationReward: 12,
  xpReward: 100,
  coinsReward: 30,
  mentorDebrief: { keyTakeaway: 'Kueri SQL harus diuji pada mesin lokal.', pitfallAvoided: 'Menebak hasil agregasi atau JOIN.', industryContext: 'Analisis operasional bergantung pada hasil kueri yang dapat direproduksi.' },
}];
