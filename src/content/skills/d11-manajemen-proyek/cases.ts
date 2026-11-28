/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Domain D11: Manajemen Proyek & Produktivitas - Case File
 */

import { CaseFile } from '../../../types';

export const D11_CASES: CaseFile[] = [
  {
    id: 'case-d11-01',
    code: 'D11-C1',
    title: 'Penyelamatan Jadwal & Manajemen Ruang Lingkup Proyek Toko Cabang',
    industry: 'Ritel & Distribusi Kantor',
    tier: 3,
    scale: 'menengah',
    businessFunction: 'Manajemen Proyek & Operasional',
    module: 'word',
    channel: 'email',
    deadlineHours: 8,
    estimatedMinutes: 25,
    clientName: 'PT Maju Sejahtera Bersama',
    character: 'sari',
    tags: ['manajemen-proyek', 'wbs', 'eisenhower', 'gantt', 'kanban', 'risiko'],
    modules: ['word', 'excel'],
    requires: ['advanced-quiz-engine'],
    summary:
      'Proyek pembukaan toko cabang terancam molor 3 pekan akibat permintaan penambahan fitur mendadak dan keterlambatan izin. Susun dekomposisi WBS, perbarui bagan Gantt jalur kritis, dan terapkan pembatasan WIP Kanban.',
    stakeholders: [
      {
        nama: 'Bu Sari',
        peran: 'Direktur Operasional',
        kepentingan: 'Toko cabang harus beroperasi sebelum masa promo akhir tahun tanpa melanggar regulasi.',
        gayaBicara: 'Tegas, strategis, meminta kepastian solusi berbasis data.',
      },
      {
        nama: 'Dimas',
        peran: 'Koordinator Tim Proyek',
        kepentingan: 'Menghindari beban lembur berlebih pada staf dan menata kartu tugas agar transparan.',
        gayaBicara: 'Kolaboratif, pragmatis, fokus pada eksekusi lapangan.',
      },
    ],
    timeline: [
      { hour: 1, event: 'Penemuan keterlambatan izin renovasi fisik selama 10 hari.' },
      { hour: 3, event: 'Permintaan penambahan sistem keanggotaan VIP dari divisi pemasaran (scope creep).' },
      { hour: 6, event: 'Rapat koordinasi PMO untuk menyepakati rilis bertahap (phased rollout) dan pembaruan WBS.' },
    ],
    attachments: [
      {
        type: 'teks-pdf',
        name: 'wbs_jadwal_peluncuran_cabang.txt',
        description: 'Draf tabel paket kerja WBS dan identifikasi jalur kritis proyek cabang.',
      },
    ],
    dataPack: {
      generatorRef: 'project-rescue-data-gen',
      variantsCount: 3,
      anomalies: [
        'Aktivitas pemasangan rak barang dijadwalkan sebelum semen lantai kering',
        'Penambahan modul VIP tanpa formulir Change Request resmi',
      ],
    },
    deliverables: [
      {
        name: 'Struktur WBS 100% Rule & Jalur Kritis Revisi',
        module: 'word',
        specification: 'Tabel paket kerja hierarkis yang memisahkan Fase 1 (Rilis Pokok) dan Fase 2 (Fitur Tambahan).',
        requiredElements: ['Aturan 100%', 'Jalur kritis', 'Paket kerja', 'Fase 1 rilis'],
      },
      {
        name: 'Risk Register & Rencana Kontinjensi Proyek',
        module: 'word',
        specification: 'Daftar 3 risiko utama lengkap dengan probabilitas, dampak, dan rencana aksi preventif.',
        requiredElements: ['Matriks probabilitas', 'Rencana kontinjensi', 'Mitigasi preventif', 'Penanggung jawab'],
      },
    ],
    handover: {
      summary: 'Proyek peluncuran cabang berhasil diselamatkan dengan rilis bertahap Fase 1 tepat waktu dan jalur kritis terjaga.',
      assumptions: ['Fase 1 mencakup seluruh fungsionalitas pokok operasional kasir.'],
      precautions: ['Waspadai permintaan fitur tambahan di luar formulir Change Request.'],
      nextSteps: ['Jadwalkan kick-off perancangan modul loyalty untuk rilis Fase 2.'],
    },
    pitfalls: ['Menyetujui scope creep secara lisan tanpa analisis dampak jadwal.'],
    referenceSolutions: ['Struktur WBS 100% Rule', 'Rencana Kontinjensi Proyek'],
    emails: [
      {
        from: 'sari@majusejahtera.co.id',
        subject: 'URGENT: Eskalasi Keterlambatan Proyek Cabang & Permintaan Fitur Pemasaran',
        timestamp: '09:00 WIB',
        body: 'Budi, renovasi cabang mengalami kendala izin dan tim marketing mendesak penambahan modul VIP. Tolong buatkan revisi WBS dan risk register sebelum siang ini.',
      },
    ],
    chats: [
      {
        sender: 'Dimas',
        time: '09:15',
        message: 'Budi, jalur kritis instalasi kasir jangan sampai kegeser ya. Kalau butuh data float jadwal aku siap bantu.',
      },
    ],
    voiceNotes: [],
    clarifyingQuestions: [
      {
        id: 'cq-d11-1',
        question: 'Bagaimana penanganan terbaik terhadap permintaan modul loyalitas baru di tengah fase pengujian UAT?',
        options: [
          {
            id: 'opt-a',
            text: 'Tawarkan skema rilis bertahap (phased rollout): fitur pokok rilis tepat waktu di Fase 1, dan modul loyalitas dijadwalkan di Fase 2 via Change Request.',
            isOptimal: true,
            bossResponse: 'Sangat tepat! Rilis bertahap mengamankan peluncuran tanpa mengabaikan aspirasi bisnis.',
          },
          {
            id: 'opt-b',
            text: 'Terima langsung dan suruh tim lembur terus menerus.',
            isOptimal: false,
            bossResponse: 'Berbahaya! Menerima scope creep di akhir fase memicu error sistem dan kegagalan rilis.',
          },
        ],
      },
    ],
    initialData: {
      word: `<h1>Rencana Pemulihan Proyek Pembukaan Toko Cabang</h1><h2>Konteks dan Batasan Ruang Lingkup</h2><p>Pembukaan toko cabang terancam bergeser tiga pekan setelah izin renovasi terlambat dan pemasaran meminta modul keanggotaan VIP. Rencana pemulihan ini memisahkan kebutuhan pokok yang wajib tersedia pada hari peluncuran dari fitur yang dapat dikerjakan pada rilis berikutnya.</p><p>Prioritas utama adalah menjaga kesiapan kasir, penerimaan barang, dan kepatuhan keselamatan kerja. Setiap permintaan tambahan harus melalui Change Request agar dampaknya terhadap anggaran, sumber daya, dan jadwal dapat dievaluasi.</p>`,
    },
    wordRequirements: {
      scale: 'menengah',
      minWords: 260,
      requiredKeywords: ['WBS', 'aturan 100%', 'jalur kritis', 'Change Request', 'risk register', 'mitigasi preventif', 'Fase 1'],
      requireH1: true,
      requireH2: true,
      requireTable: true,
      minTableRows: 12,
      requireList: true,
      requireBold: true,
    },
    checkSolution: {
      word: `<h2>Struktur WBS dan Revisi Jalur Kritis</h2><p>Struktur WBS disusun dengan <strong>aturan 100%</strong>: seluruh pekerjaan yang diperlukan untuk membuka cabang tercakup pada paket anak, tanpa menggabungkan keluaran milik fase berbeda. Fase 1 hanya memuat fungsionalitas pokok, sedangkan personalisasi keanggotaan VIP dipindahkan ke Fase 2 melalui Change Request resmi.</p><table><caption>Tabel 1. WBS rilis cabang</caption><thead><tr><th>Kode</th><th>Paket Kerja</th><th>Fase</th><th>Penanggung Jawab</th><th>Target</th></tr></thead><tbody><tr><td>1.1</td><td>Perizinan dan kesiapan bangunan</td><td>Fase 1</td><td>Koordinator Proyek</td><td>22 Mei</td></tr><tr><td>1.2</td><td>Penyelesaian lantai dan pemeriksaan K3</td><td>Fase 1</td><td>Kontraktor</td><td>27 Mei</td></tr><tr><td>1.3</td><td>Pemasangan rak setelah lantai kering</td><td>Fase 1</td><td>Supervisor Gudang</td><td>29 Mei</td></tr><tr><td>1.4</td><td>Instalasi kasir dan uji integrasi</td><td>Fase 1</td><td>Tim TI</td><td>31 Mei</td></tr><tr><td>1.5</td><td>UAT, pelatihan staf, dan soft opening</td><td>Fase 1</td><td>Manajer Cabang</td><td>3 Juni</td></tr><tr><td>2.1</td><td>Modul keanggotaan VIP dan loyalty</td><td>Fase 2</td><td>Pemasaran Digital</td><td>30 Juni</td></tr></tbody></table><p>Jalur kritis baru berjalan dari penyelesaian izin, pengeringan lantai, pemasangan rak, instalasi kasir, hingga UAT. Pemasangan rak tidak boleh dimulai sebelum hasil uji kelembaban lantai diterima. Aktivitas pemasangan kasir memiliki float terbatas sehingga perubahan durasi kontraktor harus segera diestimasi ulang, bukan menambahkan lembur tanpa analisis kapasitas.</p><h2>Risk Register dan Rencana Kontinjensi</h2><p>Risk register diperbarui setiap dua hari selama masa pemulihan. Probabilitas dinilai tinggi, sedang, atau rendah berdasarkan bukti lapangan, sedangkan dampak menggambarkan pengaruh terhadap tanggal peluncuran, biaya, dan keselamatan.</p><table><caption>Tabel 2. Risiko prioritas proyek</caption><thead><tr><th>Risiko</th><th>Probabilitas</th><th>Dampak</th><th>Mitigasi Preventif</th><th>Pemilik</th></tr></thead><tbody><tr><td>Perizinan melewati tenggat</td><td>Sedang</td><td>Peluncuran tertunda</td><td>Pantau berkas setiap hari dan siapkan konsultan perizinan</td><td>Koordinator Proyek</td></tr><tr><td>Lantai belum kering</td><td>Tinggi</td><td>Rak dan K3 terganggu</td><td>Uji kelembapan sebelum pemasangan dan sediakan ventilasi tambahan</td><td>Kontraktor</td></tr><tr><td>Kasir gagal saat UAT</td><td>Sedang</td><td>Transaksi tidak dapat berjalan</td><td>Uji integrasi awal serta siapkan prosedur manual terkendali</td><td>Tim TI</td></tr><tr><td>Permintaan fitur baru</td><td>Tinggi</td><td>Jadwal dan biaya membengkak</td><td>Kunci lingkup Fase 1 dan wajibkan Change Request</td><td>Sponsor Proyek</td></tr></tbody></table><h2>Kendali Perubahan dan Komunikasi</h2><p>Setiap Change Request harus memuat alasan bisnis, alternatif, estimasi durasi, biaya, dan risiko. Sponsor proyek bersama pemilik proses menyetujui atau menolak perubahan sebelum tim menjalankannya. Modul VIP yang belum disetujui tetap berada di backlog Fase 2 dan tidak mengurangi kapasitas tim kasir.</p><ul><li>Adakan koordinasi singkat setiap pagi untuk meninjau jalur kritis dan hambatan.</li><li>Batasi pekerjaan yang sedang berjalan pada papan Kanban sesuai kapasitas nyata.</li><li>Simpan keputusan perubahan, bukti uji, dan persetujuan klien dalam repositori proyek.</li><li>Lakukan gladi resik dua hari sebelum soft opening dan siapkan jalur eskalasi darurat.</li></ul><p>Dengan pemisahan fase dan mitigasi preventif, tanggal 3 Juni tetap realistis selama perizinan selesai pada 22 Mei. Bila salah satu prasyarat jalur kritis terlambat, sponsor harus memilih mempercepat aktivitas nonkritis, mengurangi lingkup Fase 1 melalui persetujuan, atau menggeser tanggal peluncuran secara transparan.</p>`,
    },
    reputationReward: 15,
    xpReward: 250,
    coinsReward: 100,
    mentorDebrief: {
      keyTakeaway:
        'Penyelamatan proyek menuntut ketegasan batas ruang lingkup: dekomposisi WBS 100%, evaluasi float jalur kritis, dan dokumentasi Change Request resmi.',
      pitfallAvoided:
        'Menghindari scope creep tanpa analisis dampak dan menghindari kelelahan staf akibat perencanaan kapasitas buruk.',
      industryContext:
        'Di industri ritel modern, peluncuran toko tepat waktu sangat krusial untuk menangkap momentum promosi belanja musiman.',
    },
  },
];
