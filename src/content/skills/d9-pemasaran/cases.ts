/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Domain D9: Pemasaran & Penjualan - Case File
 */

import { CaseFile } from '../../../types';
import {
  D9_MARKETING_CONSTANTS,
  calculateCAC,
  calculateROAS,
  calculateROI,
  formatRupiah,
} from './constants';

export const D9_CASES: CaseFile[] = [
  {
    id: 'case-d9-01',
    code: 'D9-C1',
    title: 'Audit Kampanye Pemasaran Digital, Optimasi CAC & Bauran Produk 4P',
    industry: 'F&B & Ritel Minuman Sehat Herbal',
    tier: 3,
    scale: 'menengah',
    businessFunction: 'Pemasaran & Penjualan Digital',
    module: 'excel',
    channel: 'email',
    deadlineHours: 8,
    estimatedMinutes: 25,
    clientName: 'PT Aroma Herbal Nusantara',
    character: 'hendra',
    tags: ['pemasaran', 'cac', 'roas', 'roi', '4p', 'aida', 'etika-iklan'],
    modules: ['excel', 'word'],
    requires: ['advanced-quiz-engine'],
    summary:
      'Evaluasi menyeluruh terhadap efisiensi anggaran kampanye pemasaran kuartalan, perhitungan rasio CAC, ROAS, dan ROI, serta pembersihan materi iklan dari klaim berlebihan sesuai UU Perlindungan Konsumen.',
    stakeholders: [
      {
        nama: 'Pak Hendra',
        peran: 'Sales & Marketing Director',
        kepentingan: 'Membuktikan efisiensi anggaran belanja iklan digital dan meningkatkan rasio konversi penjualan.',
        gayaBicara: 'Enerjik, fokus pada metrik pertumbuhan, namun butuh pengingat kepatuhan hukum periklanan.',
      },
      {
        nama: 'Bu Sari',
        peran: 'Direktur Operasional',
        kepentingan: 'Menjaga agar biaya akuisisi pelanggan (CAC) tetap sehat dan sejalan dengan marjin keuntungan usaha.',
        gayaBicara: 'Kritis, teliti memeriksa alokasi biaya nyata dan keberlanjutan unit ekonomi.',
      },
    ],
    timeline: [
      { hour: 1, event: 'Penarikan data belanja iklan digital dan total biaya operasional pemasaran bulanan.' },
      { hour: 3, event: 'Penghitungan metrik CAC, ROAS, ROI, dan rasio konversi funnel penjualan.' },
      { hour: 6, event: 'Penyusunan naskah penawaran AIDA beretika dan rencana realokasi anggaran ke kanal berkinerja tertinggi.' },
    ],
    attachments: [
      {
        type: 'lembar-excel',
        name: 'rekap_anggaran_dan_atribusi_penjualan_q3.xlsx',
        description: 'Tabel belanja iklan berbayar, rekap biaya tim, dan data transaksi pelanggan baru.',
      },
    ],
    dataPack: {
      generatorRef: 'marketing-audit-data-gen',
      variantsCount: 3,
      anomalies: [
        `CAC tim media salah hitung: tercatat Rp50.000 padahal riil ${formatRupiah(calculateCAC(D9_MARKETING_CONSTANTS.totalMarketingCost, D9_MARKETING_CONSTANTS.totalNewCustomersAcquired))}`,
        'Materi iklan lama memuat klaim medis berlebihan tanpa sertifikasi klinis resmi',
        'Alokasi anggaran influencer tidak menghasilkan konversi penjualan yang memadai (ROAS hanya 1.2x)',
      ],
    },
    deliverables: [
      {
        name: 'Dasbor Analitik Metrik Pemasaran (CAC, ROAS & ROI)',
        module: 'excel',
        specification: 'Kalkulasi resmi CAC per pelanggan baru, ROAS per kanal iklan, dan ROI kampanye menyeluruh.',
        requiredElements: ['Total biaya pemasaran', 'CAC riil', 'ROAS per kanal', 'ROI kampanye', 'Rasio LTV/CAC'],
      },
      {
        name: 'Rencana Aksi Bauran Pemasaran (4P) & Naskah AIDA Beretika',
        module: 'word',
        specification: 'Penyelarasan target Buyer Persona, naskah promosi AIDA tanpa klaim palsu, dan jadwal kalender konten.',
        requiredElements: ['Buyer Persona', 'Unique Value Proposition', 'Naskah AIDA', 'Kepatuhan UU Perlindungan Konsumen'],
      },
    ],
    handover: {
      summary: 'Dasbor efisiensi pemasaran dan pedoman promosi AIDA berhasil disusun dengan metrik terverifikasi.',
      assumptions: ['Data transaksi kasir dan platform iklan terintegrasi melalui pelacakan UTM yang akurat.'],
      precautions: ['Pastikan seluruh materi promosi tidak menggunakan klaim kesehatan tanpa izin BPOM.'],
      nextSteps: ['Alokasikan 70% anggaran belanja iklan ke kanal Meta Ads dengan ROAS 5.0x dan evaluasi mingguan.'],
    },
    pitfalls: ['Menilai keberhasilan kampanye hanya dari vanity metrics (impresi/likes) tanpa menghitung konversi kas riil.'],
    referenceSolutions: ['Dasbor Analitik Metrik Pemasaran', 'Rencana Aksi Bauran 4P & Naskah AIDA'],
    emails: [
      {
        from: 'hendra@majusejahtera.co.id',
        subject: 'Audit Kampanye Pemasaran Q3 & Penyiapan Laporan Direksi',
        timestamp: '09:00 WIB',
        body: `Budi, tolong bantu hitung ulang angka efisiensi kampanye kita. Total biaya pemasaran kita ${formatRupiah(D9_MARKETING_CONSTANTS.totalMarketingCost)} menghasilkan ${D9_MARKETING_CONSTANTS.totalNewCustomersAcquired} pembeli baru. Belanja iklan digital ${formatRupiah(D9_MARKETING_CONSTANTS.adSpend)} mendatangkan omzet ${formatRupiah(D9_MARKETING_CONSTANTS.adRevenue)}. Hitung CAC, ROAS, dan ROI yang benar agar direksi puas.`,
      },
    ],
    chats: [
      {
        sender: 'Pak Hendra',
        time: '09:15',
        message: 'Budi, perhatikan etika naskah promosi ya. Jangan sampai ada klaim superlatif yang melanggar aturan perlindungan konsumen.',
      },
    ],
    voiceNotes: [],
    clarifyingQuestions: [
      {
        id: 'cq-d9-1',
        question: 'Bagaimana langkah evaluasi terbaik bila suatu saluran iklan memiliki ROAS tinggi tetapi volume impresinya rendah?',
        options: [
          {
            id: 'opt-a',
            text: 'Tingkatkan anggaran saluran tersebut secara bertahap sambil terus memantau apakah ROAS dan CAC tetap stabil (skalabilitas terkontrol).',
            isOptimal: true,
            bossResponse: 'Tepat sekali! Penskalaan bertahap menjaga efisiensi biaya akuisisi tanpa memicu saturasi audiens.',
          },
          {
            id: 'opt-b',
            text: 'Langsung gandakan anggaran 10 kali lipat dalam satu hari.',
            isOptimal: false,
            bossResponse: 'Keliru! Lonjakan anggaran drastis membuat algoritma iklan bingung dan merusak efisiensi biaya secara cepat.',
          },
        ],
      },
    ],
    initialData: {
      excel: {
        A1: { raw: 'Dasbor Efisiensi Kampanye Pemasaran Q3', isHeader: true },
        A2: { raw: 'Data Kampanye', isHeader: true }, B2: { raw: 'Nilai', isHeader: true },
        A3: { raw: 'Belanja iklan digital' }, B3: { raw: String(D9_MARKETING_CONSTANTS.adSpend), format: 'rupiah' },
        A4: { raw: 'Omzet atribusi iklan' }, B4: { raw: String(D9_MARKETING_CONSTANTS.adRevenue), format: 'rupiah' },
        A5: { raw: 'Total biaya pemasaran' }, B5: { raw: String(D9_MARKETING_CONSTANTS.totalMarketingCost), format: 'rupiah' },
        A6: { raw: 'Pelanggan baru' }, B6: { raw: String(D9_MARKETING_CONSTANTS.totalNewCustomersAcquired), format: 'number' },
        A7: { raw: 'Nilai belanja rata-rata' }, B7: { raw: String(D9_MARKETING_CONSTANTS.averageOrderValue), format: 'rupiah' },
        A8: { raw: 'Frekuensi belanja per tahun' }, B8: { raw: String(D9_MARKETING_CONSTANTS.annualPurchaseFrequency), format: 'number' },
        A9: { raw: 'Masa loyalitas (tahun)' }, B9: { raw: String(D9_MARKETING_CONSTANTS.expectedTenureYears), format: 'number' },
        A10: { raw: 'Pendapatan kotor kampanye' }, B10: { raw: String(D9_MARKETING_CONSTANTS.totalCampaignRevenue), format: 'rupiah' },
        A11: { raw: 'Pengunjung situs' }, B11: { raw: String(D9_MARKETING_CONSTANTS.websiteVisitors), format: 'number' },
        A12: { raw: 'Prospek yang dihasilkan' }, B12: { raw: String(D9_MARKETING_CONSTANTS.leadsGenerated), format: 'number' },
        A13: { raw: 'Pelanggan yang membayar' }, B13: { raw: String(D9_MARKETING_CONSTANTS.payingCustomers), format: 'number' },
        A15: { raw: 'ROAS iklan' }, B15: { raw: '', format: 'number' },
        A16: { raw: 'CAC per pelanggan' }, B16: { raw: '', format: 'rupiah' },
        A17: { raw: 'Customer lifetime value' }, B17: { raw: '', format: 'rupiah' },
        A18: { raw: 'Rasio LTV/CAC' }, B18: { raw: '', format: 'number' },
        A19: { raw: 'ROI kampanye' }, B19: { raw: '', format: 'percent' },
        A20: { raw: 'Konversi pengunjung menjadi prospek' }, B20: { raw: '', format: 'percent' },
        A21: { raw: 'Konversi prospek menjadi pelanggan' }, B21: { raw: '', format: 'percent' },
        A22: { raw: 'Konversi keseluruhan' }, B22: { raw: '', format: 'percent' },
        A23: { raw: 'Rekomendasi anggaran' }, B23: { raw: '' },
      },
      word: '<h1>Rencana Aksi Pemasaran 4P</h1><p>Draf awal merangkum keluhan kampanye. Lengkapi persona, naskah promosi, kalender, dan kepatuhan iklan.</p>',
    },
    wordRequirements: {
      scale: 'menengah', minWords: 110, requireH1: true, requireH2: true,
      requireTable: true, minTableRows: 4, requireList: true, requireBold: true,
      requiredKeywords: ['Buyer Persona', '4P', 'AIDA', 'UU Perlindungan Konsumen', 'BPOM'],
    },
    excelChecks: [
      { cell: 'B15', expected: 5, requiredPrecedents: ['B4', 'B3'], mutation: { cell: 'B4', delta: 5000000, expected: 6 }, format: 'number', message: 'ROAS adalah omzet atribusi dibagi belanja iklan.' },
      { cell: 'B16', expected: 200000, formulaIncludes: ['ROUND'], requiredPrecedents: ['B5', 'B6'], mutation: { cell: 'B5', delta: 3000000, expected: 240000 }, format: 'rupiah', message: 'CAC harus memakai seluruh biaya pemasaran dan pelanggan baru.' },
      { cell: 'B17', expected: 2400000, requiredPrecedents: ['B7', 'B8', 'B9'], mutation: { cell: 'B9', delta: 1, expected: 3600000 }, format: 'rupiah', message: 'LTV dihitung dari nilai belanja, frekuensi, dan masa loyalitas.' },
      { cell: 'B18', expected: 12, requiredPrecedents: ['B17', 'B16'], mutation: { cell: 'B5', delta: 3000000, expected: 10 }, format: 'number', message: 'Bandingkan LTV dengan CAC nyata.' },
      { cell: 'B19', expected: 1, requiredPrecedents: ['B10', 'B5'], mutation: { cell: 'B5', delta: 3000000, expected: 0.6666666666666666 }, format: 'percent', message: 'ROI adalah laba dibagi biaya pemasaran.' },
      { cell: 'B20', expected: 0.05, requiredPrecedents: ['B12', 'B11'], format: 'percent', message: 'Hitung konversi prospek dari total pengunjung.' },
      { cell: 'B21', expected: 0.2, requiredPrecedents: ['B13', 'B12'], format: 'percent', message: 'Hitung konversi pelanggan dari prospek.' },
      { cell: 'B22', expected: 0.01, requiredPrecedents: ['B13', 'B11'], format: 'percent', message: 'Hitung konversi keseluruhan sampai pelanggan berbayar.' },
      { cell: 'B23', expected: 'Skalakan bertahap', formulaIncludes: ['IF', 'AND'], requiredPrecedents: ['B15', 'B18'], mutation: { cell: 'B4', delta: -11000000, expected: 'Optimalkan biaya' }, message: 'Rekomendasi harus mengikuti ambang ROAS dan rasio LTV/CAC.' },
    ],
    checkSolution: {
      excel: {
        B15: '=B4/B3',
        B16: '=ROUND(B5/B6;0)',
        B17: '=B7*B8*B9',
        B18: '=B17/B16',
        B19: '=(B10-B5)/B5',
        B20: '=B12/B11',
        B21: '=B13/B12',
        B22: '=B13/B11',
        B23: '=IF(AND(B15>=3;B18>=3);"Skalakan bertahap";"Optimalkan biaya")',
      },
      word: '<h2>Buyer Persona dan Bauran 4P</h2><p>Buyer Persona utama adalah pekerja urban berusia 24 hingga 35 tahun yang mencari minuman praktis tanpa komposisi yang menyesatkan. Bauran 4P menawarkan produk herbal dengan harga transparan, penjualan di gerai serta kanal digital, serta promosi edukatif. Unique Value Proposition berbunyi: rasa konsisten, komposisi jelas, dan harga yang mudah dibandingkan.</p><h2>Naskah AIDA</h2><p><strong>Attention:</strong> butuh jeda sehat di sela kerja? <strong>Interest:</strong> kenali komposisi dan cara penyajian setiap varian. <strong>Desire:</strong> pilih rasa favorit dengan informasi gula yang tertulis jelas. <strong>Action:</strong> pesan melalui toko terdekat atau kanal resmi, lalu beri ulasan setelah mencoba.</p><h2>Kalender Konten</h2><table><tbody><tr><th>Minggu</th><th>Kanal</th><th>Tema</th><th>Tujuan</th></tr><tr><td>1</td><td>Instagram</td><td>Edukasi komposisi</td><td>Membangun kepercayaan</td></tr><tr><td>2</td><td>Email</td><td>Perbandingan varian</td><td>Meningkatkan konversi</td></tr><tr><td>3</td><td>Website</td><td>FAQ penyajian</td><td>Mengurangi keraguan</td></tr><tr><td>4</td><td>Meta Ads</td><td>Uji kreatif</td><td>Mengukur skala anggaran</td></tr></tbody></table><h2>Kepatuhan Iklan</h2><ul><li>Klaim kesehatan hanya digunakan apabila didukung bukti dan izin yang relevan.</li><li>Materi yang menyebut efek obat atau penyembuhan tidak dipublikasikan tanpa persetujuan BPOM.</li><li>Harga, persyaratan promo, dan batas waktu ditampilkan tanpa menyembunyikan biaya.</li></ul><p>Tim meninjau setiap kreatif sebelum tayang agar sesuai UU Perlindungan Konsumen. Hasil evaluasi memakai konversi, CAC, dan ROAS, bukan hanya jumlah suka atau impresi.</p>',
    },
    reputationReward: 15,
    xpReward: 250,
    coinsReward: 100,
    mentorDebrief: {
      keyTakeaway:
        'Pemasaran yang berkelanjutan memadukan kecerdasan data (CAC, ROAS, ROI) dengan kekuatan empati pesan yang mematuhi hukum perlindungan konsumen.',
      pitfallAvoided:
        'Mencegah pemborosan anggaran pada metrik semu serta menghindari tuntutan hukum akibat klaim iklan palsu.',
      industryContext:
        'Di era persaingan digital ketat, bisnis yang menang adalah yang menguasai efisiensi biaya akuisisi dan mampu menjaga loyalitas pelanggan seumur hidup.',
    },
  },
];
