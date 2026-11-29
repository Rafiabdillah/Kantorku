/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Domain D8: Operasional & Rantai Pasok - Case File
 */

import { CaseFile } from '../../../types';
import {
  D8_INVENTORY_CONSTANTS,
  calculateEOQ,
  calculateDailyDemand,
  calculateSafetyStock,
  calculateROP,
  formatRupiahD8,
} from './constants';

export const D8_CASES: CaseFile[] = [
  {
    id: 'case-d8-01',
    code: 'D8-C1',
    title: 'Audit Manajemen Persediaan Gudang, Kebijakan EOQ & Evaluasi SLA Pemasok',
    industry: 'Ritel Minimarket & Jaringan Distribusi Bahan Pokok',
    tier: 3,
    scale: 'menengah',
    businessFunction: 'Manajemen Operasional & Rantai Pasok',
    module: 'excel',
    channel: 'email',
    deadlineHours: 8,
    estimatedMinutes: 25,
    clientName: 'PT Distribusi Logistik Nusantara',
    character: 'sari',
    tags: ['operasional', 'rantai-pasok', 'eoq', 'rop', 'safety-stock', 'vendor-sla', 'k3'],
    modules: ['excel', 'word'],
    requires: ['advanced-quiz-engine'],
    summary:
      'Gudang distribusi sering mengalami krisis kekosongan stok barang akibat kebijakan pemesanan reaktif tanpa perhitungan EOQ dan tidak adanya batas cadangan pengaman (safety stock). Lakukan audit parameter inventaris dan susun matriks SLA vendor.',
    stakeholders: [
      {
        nama: 'Bu Sari',
        peran: 'Operations Director',
        kepentingan: 'Menjamin ketersediaan barang di rak 99% tanpa membengkakkan biaya simpan gudang dan modal kerja.',
        gayaBicara: 'Tegas, menginginkan keandalan sistem rantai pasok dan kedisiplinan SOP pergudangan.',
      },
      {
        nama: 'Pak Reza',
        peran: 'Finance Manager',
        kepentingan: 'Melihat rasio efisiensi biaya pemesanan tahunan dan biaya modal yang tertahan dalam persediaan fisik.',
        gayaBicara: 'Kuantitatif, fokus pada perputaran kas dan minimalisasi biaya pemborosan gudang.',
      },
    ],
    timeline: [
      { hour: 1, event: 'Penarikan data kartu stok, histori permintaan tahunan 10.000 unit, dan catatan keterlambatan vendor.' },
      { hour: 3, event: 'Penghitungan kuantitas pesanan ekonomis (EOQ), permintaan harian, safety stock, dan ambang ROP.' },
      { hour: 6, event: 'Penyusunan matriks evaluasi SLA vendor dan standardisasi SOP tata letak rak penyimpanan FIFO.' },
    ],
    attachments: [
      {
        type: 'lembar-excel',
        name: 'kartu_stok_dan_parameter_pengadaan_gudang.xlsx',
        description: 'Tabel mutasi barang masuk/keluar, biaya simpan, biaya pesan, dan catatan lead time pengiriman.',
      },
    ],
    dataPack: {
      generatorRef: 'operations-inventory-audit-data-gen',
      variantsCount: 3,
      anomalies: [
        `Gudang hanya memesan 200 unit secara reaktif sehingga biaya pesan tahunan membengkak Rp2.500.000 (seharusnya EOQ ${calculateEOQ(D8_INVENTORY_CONSTANTS.annualDemandUnits, D8_INVENTORY_CONSTANTS.orderCostPerOrder, D8_INVENTORY_CONSTANTS.holdingCostPerUnitPerYear).toLocaleString('id-ID')} unit)`,
        `Pemesanan baru dilakukan saat stok 0 unit tanpa memperhitungkan safety stock ${calculateSafetyStock(D8_INVENTORY_CONSTANTS.maxLeadTimeDays, D8_INVENTORY_CONSTANTS.normalLeadTimeDays, calculateDailyDemand(D8_INVENTORY_CONSTANTS.annualDemandUnits, D8_INVENTORY_CONSTANTS.workingDaysPerYear))} unit dan ROP ${calculateROP(calculateDailyDemand(D8_INVENTORY_CONSTANTS.annualDemandUnits, D8_INVENTORY_CONSTANTS.workingDaysPerYear), D8_INVENTORY_CONSTANTS.normalLeadTimeDays, calculateSafetyStock(D8_INVENTORY_CONSTANTS.maxLeadTimeDays, D8_INVENTORY_CONSTANTS.normalLeadTimeDays, calculateDailyDemand(D8_INVENTORY_CONSTANTS.annualDemandUnits, D8_INVENTORY_CONSTANTS.workingDaysPerYear)))} unit`,
        'Pemasok kemasan utama terlambat 3 hari kerja berulang kali tanpa dikenai sanksi klausula penalti SLA',
      ],
    },
    deliverables: [
      {
        name: 'Model Kebijakan Persediaan EOQ, ROP & Buffer Safety Stock',
        module: 'excel',
        specification: 'Kalkulasi resmi EOQ, permintaan harian, stok pengaman, dan ambang batas pesan ulang otomatis (ROP).',
        requiredElements: ['Permintaan tahunan', 'EOQ', 'Safety Stock', 'Reorder Point (ROP)', 'Total Biaya Persediaan'],
      },
      {
        name: 'Matriks Evaluasi Kinerja Vendor & SOP Inbound Pergudangan K3',
        module: 'word',
        specification: 'Standardisasi matriks pembobotan vendor, klausula penalti keterlambatan SLA, dan tata letak FIFO.',
        requiredElements: ['Matriks pembobotan vendor', 'SLA lead time', 'Prosedur Inbound', 'Sistem FIFO/FEFO', 'Standar K3'],
      },
    ],
    handover: {
      summary: 'Model kebijakan EOQ dan dokumen SOP pengadaan pergudangan telah disahkan dan diintegrasikan ke sistem ERP.',
      assumptions: ['Vendor utama telah menyetujui parameter minimum pesanan dan jadwal lead time pengiriman baru.'],
      precautions: ['Pastikan notifikasi otomatis ROP pada saldo 320 unit terkoneksi langsung ke email bagian pembelian.'],
      nextSteps: ['Lakukan stock opname fisik perdana untuk memverifikasi kesesuaian saldo awal sistem kartu stok.'],
    },
    pitfalls: ['Membiarkan stok kosong total sebelum memesan ulang dan mengabaikan batas pengaman variabilitas pengiriman vendor.'],
    referenceSolutions: ['Model Kebijakan Persediaan EOQ-ROP', 'Matriks Evaluasi Vendor & SOP Pergudangan'],
    emails: [
      {
        from: 'sari@majusejahtera.co.id',
        subject: 'Audit Kebijakan Persediaan Gudang & Evaluasi Keterlambatan Pasokan',
        timestamp: '08:15 WIB',
        body: `Budi, kita sering kehilangan penjualan karena stok di rak minimarket kosong saat barang sedang dalam perjalanan. Kebutuhan tahunan kita adalah ${D8_INVENTORY_CONSTANTS.annualDemandUnits.toLocaleString('id-ID')} unit (${D8_INVENTORY_CONSTANTS.workingDaysPerYear} hari kerja). Biaya pesan ${formatRupiahD8(D8_INVENTORY_CONSTANTS.orderCostPerOrder)} dan biaya simpan ${formatRupiahD8(D8_INVENTORY_CONSTANTS.holdingCostPerUnitPerYear)}/unit/tahun. Hitung ukuran pesanan EOQ, stok pengaman untuk lead time normal ${D8_INVENTORY_CONSTANTS.normalLeadTimeDays} hari hingga maksimal ${D8_INVENTORY_CONSTANTS.maxLeadTimeDays} hari, dan tentukan angka ROP resmi.`,
      },
    ],
    chats: [
      {
        sender: 'Bu Sari',
        time: '08:30',
        message: 'Budi, pastikan klausula penalti SLA vendor juga dirumuskan tegas. Keterlambatan tanpa kompensasi merugikan reputasi operasional kita.',
      },
    ],
    voiceNotes: [],
    clarifyingQuestions: [
      {
        id: 'cq-d8-1',
        question: 'Apa fungsi utama dari Safety Stock dalam sistem pengendalian persediaan modern?',
        options: [
          {
            id: 'opt-a',
            text: 'Melindungi kelangsungan operasional dari risiko kehabisan barang (stockout) saat terjadi keterlambatan pengiriman vendor atau lonjakan permintaan tak terduga.',
            isOptimal: true,
            bossResponse: 'Tepat sekali! Safety stock adalah bantalan pengaman operasional menghadapi ketidakpastian dunia nyata.',
          },
          {
            id: 'opt-b',
            text: 'Untuk ditimbun sebanyak-banyaknya agar gudang terlihat penuh dan megah.',
            isOptimal: false,
            bossResponse: 'Salah fatal! Penimbunan barang berlebihan memboroskan kas modal kerja dan memicu kerusakan produk.',
          },
        ],
      },
    ],
    initialData: {
      excel: {
        A1: { raw: 'Model Kebijakan Persediaan Gudang', isHeader: true },
        A2: { raw: 'Parameter', isHeader: true }, B2: { raw: 'Nilai', isHeader: true },
        A3: { raw: 'Kebutuhan tahunan (unit)' }, B3: { raw: String(D8_INVENTORY_CONSTANTS.annualDemandUnits), format: 'number' },
        A4: { raw: 'Biaya pesan per order' }, B4: { raw: String(D8_INVENTORY_CONSTANTS.orderCostPerOrder), format: 'rupiah' },
        A5: { raw: 'Biaya simpan per unit per tahun' }, B5: { raw: String(D8_INVENTORY_CONSTANTS.holdingCostPerUnitPerYear), format: 'rupiah' },
        A6: { raw: 'Hari kerja per tahun' }, B6: { raw: String(D8_INVENTORY_CONSTANTS.workingDaysPerYear), format: 'number' },
        A7: { raw: 'Lead time normal (hari)' }, B7: { raw: String(D8_INVENTORY_CONSTANTS.normalLeadTimeDays), format: 'number' },
        A8: { raw: 'Lead time maksimum (hari)' }, B8: { raw: String(D8_INVENTORY_CONSTANTS.maxLeadTimeDays), format: 'number' },
        A9: { raw: 'Stok fisik saat audit (unit)' }, B9: { raw: '200', format: 'number' },
        A11: { raw: 'Permintaan harian' }, B11: { raw: '', format: 'number' },
        A12: { raw: 'EOQ (unit)' }, B12: { raw: '', format: 'number' },
        A13: { raw: 'Safety stock (unit)' }, B13: { raw: '', format: 'number' },
        A14: { raw: 'Reorder point (unit)' }, B14: { raw: '', format: 'number' },
        A15: { raw: 'Frekuensi pesanan per tahun' }, B15: { raw: '', format: 'number' },
        A16: { raw: 'Biaya pesan tahunan' }, B16: { raw: '', format: 'rupiah' },
        A17: { raw: 'Biaya simpan tahunan' }, B17: { raw: '', format: 'rupiah' },
        A18: { raw: 'Total biaya persediaan tahunan' }, B18: { raw: '', format: 'rupiah' },
        A19: { raw: 'Keputusan pemesanan' }, B19: { raw: '' },
      },
      word: '<h1>Matriks Vendor dan SOP Inbound Gudang</h1><p>Draf awal mencatat keluhan keterlambatan pengiriman. Lengkapi pembobotan, prosedur, dan standar keselamatan.</p>',
    },
    wordRequirements: {
      scale: 'menengah', minWords: 100, requireH1: true, requireH2: true,
      requireTable: true, minTableRows: 4, requireList: true, requireBold: true,
      requiredKeywords: ['Matriks pembobotan vendor', 'SLA lead time', 'Prosedur Inbound', 'FIFO', 'FEFO', 'K3'],
    },
    excelChecks: [
      { cell: 'B11', expected: 40, requiredPrecedents: ['B3', 'B6'], mutation: { cell: 'B3', delta: 2500, expected: 50 }, format: 'number', message: 'Permintaan harian adalah kebutuhan tahunan dibagi hari kerja.' },
      { cell: 'B12', expected: 1000, formulaIncludes: ['ROUND'], requiredPrecedents: ['B3', 'B4', 'B5'], mutation: { cell: 'B4', delta: 50000, expected: 1414.21 }, format: 'number', message: 'Hitung EOQ dengan akar dari (2 × kebutuhan × biaya pesan) ÷ biaya simpan.' },
      { cell: 'B13', expected: 120, requiredPrecedents: ['B8', 'B7', 'B11'], mutation: { cell: 'B8', delta: 1, expected: 160 }, format: 'number', message: 'Safety stock mengikuti selisih lead time maksimum dan normal.' },
      { cell: 'B14', expected: 320, requiredPrecedents: ['B11', 'B7', 'B13'], mutation: { cell: 'B8', delta: 1, expected: 360 }, format: 'number', message: 'ROP harus mencakup permintaan selama lead time normal ditambah safety stock.' },
      { cell: 'B15', expected: 10, requiredPrecedents: ['B3', 'B12'], format: 'number', message: 'Frekuensi pesanan dihitung dari kebutuhan tahunan dibagi EOQ.' },
      { cell: 'B16', expected: 500000, requiredPrecedents: ['B3', 'B12', 'B4'], format: 'rupiah', message: 'Biaya pesan tahunan harus memakai jumlah order dan biaya per order.' },
      { cell: 'B17', expected: 500000, requiredPrecedents: ['B12', 'B5'], format: 'rupiah', message: 'Biaya simpan tahunan memakai persediaan rata-rata setengah EOQ.' },
      { cell: 'B18', expected: 1000000, formulaIncludes: ['SUM'], requiredPrecedents: ['B16', 'B17'], format: 'rupiah', message: 'Total biaya persediaan adalah jumlah biaya pesan dan biaya simpan.' },
      { cell: 'B19', expected: 'Pesan ulang', formulaIncludes: ['IF'], requiredPrecedents: ['B9', 'B14'], mutation: { cell: 'B9', delta: 200, expected: 'Stok aman' }, message: 'Bandingkan stok fisik dengan ROP untuk menentukan tindakan.' },
    ],
    checkSolution: {
      excel: {
        B11: '=B3/B6',
        B12: '=ROUND(((2*B3*B4)/B5)^0.5;2)',
        B13: '=(B8-B7)*B11',
        B14: '=B11*B7+B13',
        B15: '=B3/B12',
        B16: '=(B3/B12)*B4',
        B17: '=(B12/2)*B5',
        B18: '=SUM(B16:B17)',
        B19: '=IF(B9>B14;"Stok aman";"Pesan ulang")',
      },
      word: '<h2>Matriks pembobotan vendor</h2><p>Matriks pembobotan vendor menilai kualitas barang, ketepatan SLA lead time, respons keluhan, dan kepatuhan keselamatan. Bobot mencakup kualitas 30%, ketepatan pengiriman 35%, layanan 20%, serta K3 15%. Vendor yang melampaui ambang dapat dimasukkan daftar utama, sedangkan kinerja rendah memperoleh rencana perbaikan.</p><table><tbody><tr><th>Vendor</th><th>Ketepatan</th><th>Kualitas</th><th>K3</th><th>Keputusan</th></tr><tr><td>Kemas Prima</td><td>92%</td><td>95%</td><td>Baik</td><td>Utama</td></tr><tr><td>Logistik Aman</td><td>88%</td><td>90%</td><td>Baik</td><td>Utama</td></tr><tr><td>Mitra Paku</td><td>74%</td><td>82%</td><td>Cukup</td><td>Perbaikan</td></tr><tr><td>Gudang Jaya</td><td>65%</td><td>78%</td><td>Perlu review</td><td>Cadangan</td></tr></tbody></table><h2>Prosedur Inbound dan K3</h2><ol><li>Petugas pemeriksaan mencocokkan surat jalan, jumlah, kemasan, dan kondisi barang sebelum bongkar.</li><li>Barang rusak dipisahkan, difoto, lalu dicatat pada berita acara sebelum vendor diberi tahu.</li><li>Hasil pemeriksaan dimasukkan ke sistem dan lokasi rak disiapkan menggunakan prinsip <strong>FIFO</strong> atau <strong>FEFO</strong>.</li><li>Pengendalian K3 mewajibkan APD, rambu lalu lintas internal, serta pemeriksaan alat angkut setiap shift.</li></ol><p>Keterlambatan tanpa pemberitahuan memicu penalti SLA sesuai kontrak. Supervisor meninjau ulang kinerja vendor setiap bulan dan menyimpan bukti evaluasi bersama dokumen penerimaan.</p>',
    },
    reputationReward: 15,
    xpReward: 250,
    coinsReward: 100,
    mentorDebrief: {
      keyTakeaway:
        'Keunggulan rantai pasok bertumpu pada disiplin kalkulasi kuantitatif (EOQ dan ROP) serta kepatuhan ketat pada standar prosedur operasi.',
      pitfallAvoided:
        'Menghindarkan toko dari kerugian kehabisan stok serta mencegah pemborosan kas akibat penumpukan barang yang tidak bergerak.',
      industryContext:
        'Dalam industri ritel dan distribusi bernilai tinggi, efisiensi persediaan 1% saja mampu melipatgandakan marjin laba bersih perusahaan secara signifikan.',
    },
  },
];
