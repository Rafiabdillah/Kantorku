/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Domain D10: SDM & Kepemimpinan - Case File
 */

import { CaseFile } from '../../../types';
import {
  D10_PAYROLL_CONSTANTS,
  calculateHourlyWage,
  calculateWeekdayOvertimePay,
  calculateTHR,
  formatRupiahD10,
} from './constants';

export const D10_CASES: CaseFile[] = [
  {
    id: 'case-d10-01',
    code: 'D10-C1',
    title: 'Audit Penggajian Lembur, Rekonsiliasi THR Prorata & Standarisasi PKWT',
    industry: 'Logistik & Distribusi Pergudangan',
    tier: 3,
    scale: 'menengah',
    businessFunction: 'SDM, Payroll & Kepatuhan Hubungan Industrial',
    module: 'excel',
    channel: 'email',
    deadlineHours: 8,
    estimatedMinutes: 25,
    clientName: 'PT Logistik Sejahtera Mandiri',
    character: 'nadia',
    tags: ['sdm', 'payroll', 'lembur', 'thr', 'pkwt', 'pp-35-2021', 'bpjs'],
    modules: ['excel', 'word'],
    requires: ['advanced-quiz-engine'],
    summary:
      'Perusahaan menghadapi keluhan pekerja logistik akibat perhitungan lembur yang dipukul rata Rp20.000/jam serta penolakan hak THR bagi staf baru bermasa kerja 8 bulan. Lakukan audit payroll normatif dan susun draf standar kontrak PKWT.',
    stakeholders: [
      {
        nama: 'Bu Mega',
        peran: 'Human Resources Manager',
        kepentingan: 'Menjamin seluruh hak normatif staf dihitung akurat sesuai PP No. 35/2021 dan Permenaker No. 6/2016 untuk mencegah gejolak ketenagakerjaan.',
        gayaBicara: 'Empatik, suportif terhadap hak staf, dan berpegang teguh pada aturan hukum ketenagakerjaan.',
      },
      {
        nama: 'Pak Reza',
        peran: 'Finance Manager',
        kepentingan: 'Melihat dasar hukum resmi pengeluaran lembur dan memastikan perhitungan iuran BPJS tepat sasaran.',
        gayaBicara: 'Ketat pada anggaran kas, membutuhkan rujukan pasal regulasi yang jelas.',
      },
    ],
    timeline: [
      { hour: 1, event: 'Penemuan selisih pembayaran lembur 3 jam hari kerja pada 15 staf logistik.' },
      { hour: 3, event: 'Perhitungan ulang hak upah per jam berbasis rumus 1/173 dan kalkulasi THR prorata masa kerja 8 bulan.' },
      { hour: 6, event: 'Penyusunan format slip gaji normatif dan draf pembaruan klausula kontrak PKWT tanpa probation.' },
    ],
    attachments: [
      {
        type: 'lembar-excel',
        name: 'rekap_lembur_dan_gaji_staf_logistik.xlsx',
        description: 'Tabel absensi jam lembur, slip gaji staf, dan rekapitulasi masa kerja karyawan.',
      },
    ],
    dataPack: {
      generatorRef: 'hr-payroll-audit-data-gen',
      variantsCount: 3,
      anomalies: [
        `Uang lembur 3 jam staf bergaji ${formatRupiahD10(D10_PAYROLL_CONSTANTS.monthlySalary)} dihitung flat Rp60.000 (seharusnya ${formatRupiahD10(calculateWeekdayOvertimePay(calculateHourlyWage(D10_PAYROLL_CONSTANTS.monthlySalary), D10_PAYROLL_CONSTANTS.overtimeHoursWorked))})`,
        `Staf masa kerja ${D10_PAYROLL_CONSTANTS.tenureMonthsWorkerB} bulan ditolak menerima THR (seharusnya menerima THR prorata ${formatRupiahD10(calculateTHR(D10_PAYROLL_CONSTANTS.monthlySalary, D10_PAYROLL_CONSTANTS.tenureMonthsWorkerB))})`,
        'Draf kontrak PKWT mencantumkan klausula masa percobaan (probation) 3 bulan yang batal demi hukum',
      ],
    },
    deliverables: [
      {
        name: 'Rekonsiliasi Slip Lembur Normatif PP 35/2021 & THR Keagamaan',
        module: 'excel',
        specification: 'Kalkulasi resmi upah per jam (1/173), multiplier lembur (1.5x dan 2.0x), dan THR proporsional.',
        requiredElements: ['Upah per jam', 'Lembur 3 jam', 'THR prorata', 'Potongan BPJS', 'Gaji bersih'],
      },
      {
        name: 'Draf SOP Kontrak Kerja PKWT & Pedoman Sanksi Kedisiplinan Berjenjang',
        module: 'word',
        specification: 'Penyusunan klausula PKWT tanpa masa percobaan, hak uang kompensasi, dan prosedur sanksi SP 1-3.',
        requiredElements: ['Klausula PKWT', 'Uang kompensasi', 'Model SBI', 'Masa berlaku SP', 'Hak cuti'],
      },
    ],
    handover: {
      summary: 'Slip gaji terverifikasi dan pedoman kontrak PKWT normatif berhasil disahkan bersama manajemen.',
      assumptions: ['Semua penugasan lembur telah diverifikasi melalui lembar persetujuan perintah lembur resmi.'],
      precautions: ['Pastikan seluruh slip gaji mencantumkan rincian upah pokok, tunjangan tetap, dan potongan iuran secara transparan.'],
      nextSteps: ['Sosialisasikan formula lembur dan THR normatif kepada seluruh supervisor operasional gudang.'],
    },
    pitfalls: ['Menggunakan tarif lembur flat semena-mena dan mengabaikan hak THR bagi pekerja kontrak dengan masa kerja di bawah 1 tahun.'],
    referenceSolutions: ['Rekonsiliasi Slip Lembur Normatif', 'Draf SOP Kontrak PKWT & Pedoman Sanksi'],
    emails: [
      {
        from: 'nadia@majusejahtera.co.id',
        subject: 'URGENT: Koreksi Perhitungan Lembur Logistik & Hak THR Staf',
        timestamp: '08:30 WIB',
        body: `Budi, mohon segera periksa rekap penggajian staf gudang kita. Upah sebulan staf adalah ${formatRupiahD10(D10_PAYROLL_CONSTANTS.monthlySalary)}. Mereka lembur ${D10_PAYROLL_CONSTANTS.overtimeHoursWorked} jam pada hari kerja normal, namun finance lama menghitung flat Rp20.000/jam. Tolong hitung dengan rumus 1/173 PP 35/2021, serta hitung THR prorata untuk staf bermasa kerja ${D10_PAYROLL_CONSTANTS.tenureMonthsWorkerB} bulan.`,
      },
    ],
    chats: [
      {
        sender: 'Bu Mega',
        time: '08:45',
        message: 'Budi, pastikan klausula kontrak PKWT kita juga diperiksa ya. Jangan ada lagi syarat masa percobaan yang melanggar aturan.',
      },
    ],
    voiceNotes: [],
    clarifyingQuestions: [
      {
        id: 'cq-d10-1',
        question: 'Bagaimana perlakuan hukum yang benar apabila dalam kontrak kerja PKWT tertulis klausula masa percobaan (probation) 3 bulan?',
        options: [
          {
            id: 'opt-a',
            text: 'Masa percobaan tersebut batal demi hukum, masa kerja tetap dihitung sejak hari pertama, dan upah wajib dibayar penuh 100%.',
            isOptimal: true,
            bossResponse: 'Tepat sekali! Pasal 58 UU Ketenagakerjaan jo. Pasal 13 PP 35/2021 secara tegas melarang masa percobaan pada PKWT.',
          },
          {
            id: 'opt-b',
            text: 'Masa percobaan tetap sah jika pekerja sudah menandatangani kontrak.',
            isOptimal: false,
            bossResponse: 'Salah! Klausula yang bertentangan dengan peraturan perundang-undangan batal demi hukum meskipun disetujui kedua belah pihak.',
          },
        ],
      },
    ],
    initialData: {
      excel: {
        A1: { raw: 'Audit Penggajian Normatif Staf Gudang', isHeader: true },
        A2: { raw: 'Parameter Penggajian', isHeader: true }, B2: { raw: 'Nilai', isHeader: true },
        A3: { raw: 'Upah bulanan' }, B3: { raw: String(D10_PAYROLL_CONSTANTS.monthlySalary), format: 'rupiah' },
        A4: { raw: 'Pembagi upah per jam' }, B4: { raw: String(D10_PAYROLL_CONSTANTS.overtimeDivisor), format: 'number' },
        A5: { raw: 'Jam lembur hari kerja' }, B5: { raw: String(D10_PAYROLL_CONSTANTS.overtimeHoursWorked), format: 'number' },
        A6: { raw: 'Pengali jam pertama' }, B6: { raw: String(D10_PAYROLL_CONSTANTS.hour1Multiplier), format: 'number' },
        A7: { raw: 'Pengali jam berikutnya' }, B7: { raw: String(D10_PAYROLL_CONSTANTS.hourNextMultiplier), format: 'number' },
        A8: { raw: 'Masa kerja pekerja B (bulan)' }, B8: { raw: String(D10_PAYROLL_CONSTANTS.tenureMonthsWorkerB), format: 'number' },
        A9: { raw: 'Iuran BPJS karyawan (%)' }, B9: { raw: String(D10_PAYROLL_CONSTANTS.bpjsKesehatanEmployeePercent), format: 'number' },
        A10: { raw: 'Upah lembur lama yang dibayar' }, B10: { raw: '60000', format: 'rupiah' },
        A12: { raw: 'Upah per jam' }, B12: { raw: '', format: 'rupiah' },
        A13: { raw: 'Pembayaran jam lembur pertama' }, B13: { raw: '', format: 'rupiah' },
        A14: { raw: 'Pembayaran jam lembur berikutnya' }, B14: { raw: '', format: 'rupiah' },
        A15: { raw: 'Total uang lembur normatif' }, B15: { raw: '', format: 'rupiah' },
        A16: { raw: 'THR prorata pekerja B' }, B16: { raw: '', format: 'rupiah' },
        A17: { raw: 'Potongan BPJS karyawan' }, B17: { raw: '', format: 'rupiah' },
        A18: { raw: 'Gaji bersih bulan reguler' }, B18: { raw: '', format: 'rupiah' },
        A19: { raw: 'Selisih lembur yang harus dibayar' }, B19: { raw: '', format: 'rupiah' },
      },
      word: '<h1>Draf SOP Kontrak Kerja PKWT</h1><p>Draf lama masih memuat ketentuan yang perlu dikoreksi. Lengkapi klausul, kompensasi, dan prosedur sanksi.</p>',
    },
    wordRequirements: {
      scale: 'menengah', minWords: 120, requireH1: true, requireH2: true,
      requireTable: true, minTableRows: 3, requireList: true, requireBold: true,
      requiredKeywords: ['PKWT', 'masa percobaan', 'uang kompensasi', 'Model SBI', 'Masa berlaku SP', 'hak cuti'],
    },
    excelChecks: [
      { cell: 'B12', expected: 30000, formulaIncludes: ['ROUND'], requiredPrecedents: ['B3', 'B4'], mutation: { cell: 'B3', delta: 173000, expected: 31000 }, format: 'rupiah', message: 'Upah per jam menggunakan upah bulanan dibagi 173.' },
      { cell: 'B13', expected: 45000, formulaIncludes: ['ROUND'], requiredPrecedents: ['B12', 'B6'], format: 'rupiah', message: 'Jam lembur pertama dikali 1,5.' },
      { cell: 'B14', expected: 120000, formulaIncludes: ['ROUND'], requiredPrecedents: ['B12', 'B7', 'B5'], mutation: { cell: 'B5', delta: 1, expected: 180000 }, format: 'rupiah', message: 'Jam lembur kedua dan seterusnya dikali 2,0.' },
      { cell: 'B15', expected: 165000, requiredPrecedents: ['B13', 'B14'], mutation: { cell: 'B5', delta: 1, expected: 225000 }, format: 'rupiah', message: 'Jumlahkan pembayaran jam pertama dan jam berikutnya.' },
      { cell: 'B16', expected: 3460000, formulaIncludes: ['IF', 'ROUND'], requiredPrecedents: ['B3', 'B8'], mutation: { cell: 'B8', delta: 4, expected: 5190000 }, format: 'rupiah', message: 'THR pekerja di bawah 12 bulan dihitung proporsional.' },
      { cell: 'B17', expected: 51900, formulaIncludes: ['ROUND'], requiredPrecedents: ['B3', 'B9'], mutation: { cell: 'B9', delta: 1, expected: 103800 }, format: 'rupiah', message: 'Potongan BPJS karyawan dihitung dari upah bulanan.' },
      { cell: 'B18', expected: 5303100, requiredPrecedents: ['B3', 'B15', 'B17'], mutation: { cell: 'B5', delta: 1, expected: 5363100 }, format: 'rupiah', message: 'Gaji bersih bulan reguler adalah upah pokok plus lembur dikurangi BPJS.' },
      { cell: 'B19', expected: 105000, requiredPrecedents: ['B15', 'B10'], mutation: { cell: 'B5', delta: 1, expected: 165000 }, format: 'rupiah', message: 'Hitung kekurangan pembayaran terhadap lembur lama.' },
    ],
    checkSolution: {
      excel: {
        B12: '=ROUND(B3/B4;0)',
        B13: '=ROUND(B12*B6;0)',
        B14: '=ROUND(B12*B7*(B5-1);0)',
        B15: '=B13+B14',
        B16: '=IF(B8>=12;B3;ROUND(B3*B8/12;0))',
        B17: '=ROUND(B3*B9/100;0)',
        B18: '=B3+B15-B17',
        B19: '=B15-B10',
      },
      word: '<h2>Klausula PKWT</h2><p>Setiap perjanjian PKWT mencantumkan jabatan, lokasi kerja, jangka waktu, upah, serta alasan hubungan kerja bersifat tertentu. <strong>Masa percobaan dilarang</strong>; pekerja memperoleh status dan upah penuh sejak hari pertama. Pemutusan hubungan kerja sebelum berakhirnya perjanjian mengikuti ketentuan uang kompensasi dan mekanisme yang disepakati secara tertulis.</p><h2>Hak dan Kewajiban Pekerja</h2><ul><li>Pekerja menerima upah tepat waktu, rincian slip gaji, serta akses program jaminan sosial yang berlaku.</li><li>Hak cuti, istirahat, dan keselamatan kerja diatur dalam peraturan perusahaan serta perjanjian kerja.</li><li>Perusahaan menyediakan pembinaan, sarana kerja yang aman, dan saluran pengaduan tanpa balas dendam.</li></ul><h2>Sanksi Berjenjang</h2><p>Model SBI digunakan untuk mencatat bukti, tanggapan pekerja, dan keputusan pengawas secara konsisten. Sanksi diberikan secara bertahap setelah pemeriksaan yang adil, bukan langsung pada pelanggaran pertama.</p><table><tbody><tr><th>Tahap</th><th>Pemicu</th><th>Tindakan</th><th>Masa berlaku SP</th></tr><tr><td>SP 1</td><td>Pelanggaran ringan pertama</td><td>Peringatan tertulis dan pembinaan</td><td>Sesuai peraturan perusahaan</td></tr><tr><td>SP 2</td><td>Pengulangan setelah SP 1</td><td>Peringatan kedua dan evaluasi supervisor</td><td>Sesuai peraturan perusahaan</td></tr><tr><td>SP 3</td><td>Pengulangan setelah SP 2</td><td>Peringatan ketiga dan proses hubungan industrial</td><td>Sesuai peraturan perusahaan</td></tr></tbody></table><p>Surat peringatan menyebutkan peristiwa, aturan, kesempatan tanggapan, serta masa berlaku SP. Arsip disimpan terbatas dan hanya dapat diakses pihak yang berwenang. Sebelum PHK, perusahaan wajib memeriksa koreksi, mitigasi, dan proses pertimbangan yang sesuai peraturan ketenagakerjaan.</p>',
    },
    reputationReward: 15,
    xpReward: 250,
    coinsReward: 100,
    mentorDebrief: {
      keyTakeaway:
        'Keadilan hubungan kerja dibangun di atas transparansi penggajian normatif dan penghormatan terhadap hak-hak dasar tenaga kerja.',
      pitfallAvoided:
        'Menghindarkan perusahaan dari sanksi denda ketenagakerjaan, perselisihan hubungan industrial, dan penurunan drastis semangat kerja karyawan.',
      industryContext:
        'Kepatuhan ketenagakerjaan bukan sekadar urusan hukum, melainkan fondasi utama reputasi employer branding dalam menarik dan mempertahankan talenta terbaik.',
    },
  },
];
