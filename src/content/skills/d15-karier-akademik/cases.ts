/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Domain D15: Karier & Metodologi Akademik - Case File v2
 */

import { CaseFile } from '../../../types';

export const D15_CASES: CaseFile[] = [
  {
    id: 'case-d15-01',
    code: 'D15-C1',
    title: 'Penyusunan Makalah Studi Kasus Bisnis & Portofolio Magang',
    industry: 'Akademik & Konsultasi Karier',
    tier: 3,
    scale: 'akademik',
    businessFunction: 'Riset Bisnis & Persiapan Portofolio Karier',
    module: 'word',
    channel: 'email',
    deadlineHours: 8,
    estimatedMinutes: 30,
    clientName: 'Lembaga Pelatihan Karier & Praktikum Mahasiswa',
    character: 'maya',
    tags: ['karier', 'skripsi', 'apa-7', 'portofolio', 'metodologi'],
    modules: ['word', 'excel'],
    requires: ['advanced-quiz-engine'],
    summary:
      'Mahasiswa magang diminta menyusun laporan mini riset studi kelayakan usaha toko kelontong berbasis data transaksi nyata, menerapkan sitasi APA 7, dan merangkum pencapaian portofolio siap kerja.',
    stakeholders: [
      {
        nama: 'Maya',
        peran: 'HR & People Specialist',
        kepentingan: 'Melihat kelengkapan portofolio dan kesiapan kompetensi kandidat memasuki dunia kerja profesional.',
        gayaBicara: 'Empatik, suportif, memperhatikan etika komunikasi dan kerapian dokumen.',
      },
      {
        nama: 'Pak Reza',
        peran: 'Finance & Academic Lead',
        kepentingan: 'Memastikan kalkulasi angka laporan akurat, metodologi ilmiah konsisten, dan bebas plagiarisme.',
        gayaBicara: 'Perfeksionis, sangat teliti hingga dua angka di belakang koma.',
      },
    ],
    timeline: [
      { hour: 1, event: 'Penyerahan data mentah transaksi toko 7 hari dan draf awal tinjauan pustaka.' },
      { hour: 4, event: 'Review pertama: Dosen pembimbing meminta revisi format sitasi APA 7 dan penghitungan margin rata-rata.' },
      { hour: 7, event: 'Pemeriksaan akhir uji kemiripan (similarity check) dan finalisasi berkas portofolio.' },
    ],
    attachments: [
      {
        type: 'teks-pdf',
        name: 'pedoman_tata_tulis_makalah_studi_kasus.pdf',
        description: 'Petunjuk format penulisan ilmiah, pedoman sitasi APA edisi 7, dan rubrik penilaian.',
      },
    ],
    dataPack: {
      generatorRef: 'academic-casestudy-data-gen',
      variantsCount: 3,
      anomalies: [
        'Format sitasi dalam teks menggunakan tanda kurung siku bukan tanda kurung bulat',
        'Daftar pustaka belum menggunakan indentasi gantung (hanging indent)',
        'Ringkasan eksekutif belum menyertakan angka persentase hasil riset',
      ],
    },
    deliverables: [
      {
        name: 'Makalah Studi Kasus & Portofolio Karya',
        module: 'word',
        specification: 'Dokumen naskah akademik memuat bab pendahuluan, metode studi, pembahasan berbasis tabel, sitasi APA 7, dan lampiran resume ATS.',
        requiredElements: ['Rumusan Masalah', 'Metodologi', 'Tabel Hasil', 'Sitasi APA 7', 'Daftar Pustaka'],
      },
    ],
    decisionPoints: [
      {
        title: 'Penanganan Kalimat Sumber dari Jurnal Referensi',
        scenario: 'Terdapat temuan kunci pada artikel jurnal yang sangat mendukung pembahasan skripsi Anda.',
        options: [
          {
            label: 'Salin tempel kalimat asli tanpa tanda petik dan tanpa menyebut nama penulis agar tampak seperti analisis sendiri',
            impact: 'Pelanggaran etika berat: Terdeteksi plagiarisme dan dokumen ditolak pembimbing.',
            isOptimal: false,
          },
          {
            label: 'Lakukan parafrase dengan menyusun ulang struktur kalimat dan cantumkan sitasi sumber (Penulis, Tahun)',
            impact: 'Praktik ilmiah terbaik: Menjaga integritas akademik dan menurunkan skor kesamaan naskah.',
            isOptimal: true,
          },
        ],
      },
    ],
    scopeChanges: [
      {
        hour: 4,
        description: 'Dosen meminta penambahan 1 subbab khusus analisis dampak etika riset perlindungan privasi data narasumber.',
        impact: 'Menambahkan pasal kerahasiaan identitas responden sesuai prinsip informed consent.',
      },
    ],
    handover: {
      summary: 'Naskah laporan studi kasus dan portofolio magang telah tuntas disesuaikan dengan pedoman APA 7.',
      assumptions: ['Seluruh data transaksi yang digunakan merupakan data simulasi fiktif yang telah disamarkan.'],
      precautions: ['Pastikan seluruh rujukan dalam daftar pustaka benar-benar dikutip di dalam badan naskah.'],
      nextSteps: ['Simpan berkas ringkasan eksekutif ke dalam portofolio profil digital Anda.'],
    },
    pitfalls: ['Menuliskan tautan URL mentah panjang tanpa menyertakan nama pengarang dan tahun terbit pada daftar pustaka.'],
    linkedLessons: ['D15-LES-01', 'D15-LES-02', 'D15-LES-03'],
    templatesUnlocked: ['Template Laporan Studi Kasus Bisnis APA 7', 'Template CV ATS Profesional'],
    modifiers: ['Standar Akademik', 'Uji Orisinalitas'],
    referenceSolutions: [
      'Menyusun rumusan masalah terfokus, mengolah tabel transaksi dengan formula teruji, menerapkan parafrase ilmiah dengan sitasi (Pratama, 2024), dan menyusun daftar pustaka berurutan abjad.',
      'Menulis laporan dengan struktur standar: pendahuluan, metode pengumpulan data, analisis tabel keuangan, sintesis literatur APA 7, dan lampiran resume ramah ATS.',
    ],
    emails: [
      {
        from: 'maya@majusejahtera.co.id',
        subject: 'Persiapan Laporan Magang & Portofolio Portofolio Kerja',
        timestamp: '09:00 WIB',
        body: 'Budi, untuk memenuhi syarat penyelesaian periode magang, silakan selesaikan studi kasus laporan UMKM dan lampirkan CV terbaru Anda. Pastikan format rujukan ilmiah sesuai panduan ya.',
      },
    ],
    chats: [
      {
        sender: 'Pak Reza',
        time: '09:30',
        message: 'Budi, pastikan angka persentase di naskah Word Anda sama persis dengan total tabel Excel. Jangan sampai ada perbedaan selisih serupiah pun.',
      },
    ],
    voiceNotes: [],
    clarifyingQuestions: [
      {
        id: 'cq-1',
        question: 'Apakah format CV boleh menggunakan template kreatif penuh warna?',
        options: [
          {
            id: 'opt-a',
            text: 'Gunakan format ATS sederhana satu kolom agar dapat terbaca sistem penyeleksi kerja perusahaan mitra.',
            isOptimal: true,
            bossResponse: 'Tepat sekali! Keterbacaan mesin dan manusia adalah kunci lolos seleksi berkas.',
          },
          {
            id: 'opt-b',
            text: 'Gunakan desain grafis kompleks dengan banyak ikon dan kolom bertingkat.',
            isOptimal: false,
            bossResponse: 'Kurang tepat, desain rumit sering gagal diproses oleh sistem penyaring otomatis ATS.',
          },
        ],
      },
    ],
    initialData: {
      word: `<h1>Studi Kelayakan Toko Kelontong Berbasis Data Transaksi</h1><h2>Rumusan Masalah</h2><p>Laporan studi kasus ini menilai kelayakan operasional toko kelontong berdasarkan data transaksi simulasi selama tujuh hari. Fokus kajian adalah ketepatan margin, kebutuhan modal kerja, dan kesiapan pemilik usaha dalam menyusun keputusan harga yang berkelanjutan.</p><p>Data mentah telah disamarkan sebelum digunakan sehingga nama pelanggan serta nomor transaksi tidak dapat ditelusuri. Analisis akan memisahkan pendapatan, harga pokok penjualan, dan biaya operasional agar pemilik memperoleh gambaran laba yang tidak menyesatkan.</p>`,
    },
    wordRequirements: {
      scale: 'akademik',
      minWords: 260,
      requiredKeywords: ['studi kelayakan', 'rumusan masalah', 'metodologi', 'studi kasus', 'APA 7', 'privasi data', 'portofolio magang'],
      requireH1: true,
      requireH2: true,
      requireTable: true,
      minTableRows: 9,
      requireList: true,
      requireBold: true,
      academicPreset: true,
      requireFootnote: true,
    },
    checkSolution: {
      word: `<h2>Metodologi</h2><p>Metodologi menggunakan studi kasus deskriptif kuantitatif. Seluruh transaksi diperiksa kelengkapan kolomnya, kemudian dikelompokkan per hari untuk menghitung pendapatan, harga pokok penjualan, dan margin kotor. Rumus margin adalah selisih pendapatan dengan HPP dibagi pendapatan. Data yang tidak memiliki tanggal atau nominal valid dikeluarkan dari perhitungan dan dicatat dalam catatan kualitas data.</p><p>Untuk menjaga privasi data, identitas pembeli dihapus sebelum tabel disusun. Informasi keuangan hanya disajikan pada tingkat harian, bukan per individu. Pemilik toko memberikan persetujuan tertulis untuk penggunaan data simulasi dalam portofolio magang, tanpa menyertakan dokumen identitas atau rekening bank.</p><h2>Hasil dan Pembahasan Studi Kasus</h2><p>Tabel 1 menunjukkan 360 transaksi dengan pendapatan Rp72.000.000 dan HPP Rp45.100.000. Margin kotor gabungan mencapai 37,4%, sehingga usaha memiliki ruang untuk menutup sewa, listrik, dan gaji setelah biaya penjualan diperhitungkan. Hasil ini mendukung kelayakan awal, tetapi belum cukup untuk menyimpulkan laba bersih karena biaya tetap bulanan belum dimasukkan.</p><table><caption>Tabel 1. Ringkasan transaksi tujuh hari</caption><thead><tr><th>Hari</th><th>Transaksi</th><th>Pendapatan</th><th>HPP</th><th>Margin Kotor</th></tr></thead><tbody><tr><td>Senin</td><td>42</td><td>Rp8.400.000</td><td>Rp5.300.000</td><td>36,9%</td></tr><tr><td>Selasa</td><td>48</td><td>Rp9.600.000</td><td>Rp6.000.000</td><td>37,5%</td></tr><tr><td>Rabu</td><td>45</td><td>Rp9.000.000</td><td>Rp5.700.000</td><td>36,7%</td></tr><tr><td>Kamis</td><td>52</td><td>Rp10.400.000</td><td>Rp6.500.000</td><td>37,5%</td></tr><tr><td>Jumat</td><td>58</td><td>Rp11.600.000</td><td>Rp7.200.000</td><td>37,9%</td></tr><tr><td>Sabtu</td><td>64</td><td>Rp12.800.000</td><td>Rp8.000.000</td><td>37,5%</td></tr><tr><td>Minggu</td><td>51</td><td>Rp10.200.000</td><td>Rp6.400.000</td><td>37,3%</td></tr><tr><td><strong>Total</strong></td><td><strong>360</strong></td><td><strong>Rp72.000.000</strong></td><td><strong>Rp45.100.000</strong></td><td><strong>37,4%</strong></td></tr></tbody></table><p>Pratama (2024) menjelaskan bahwa kelayakan usaha perlu dinilai dari arus kas dan konsistensi margin, bukan hanya omzet. Temuan tersebut relevan karena pendapatan harian yang tinggi belum menjamin keuntungan apabila pembelian tidak dikendalikan. Pemilik disarankan mencatat persediaan awal dan akhir serta memisahkan belanja pribadi dari biaya usaha.</p><h2>Kesimpulan dan Rekomendasi</h2><p>Studi kelayakan ini menyimpulkan bahwa toko layak dilanjutkan ke tahap uji operasional selama satu bulan dengan pengawasan arus kas harian. Keputusan perlu ditinjau ulang apabila margin kotor turun di bawah 30% atau terjadi kekurangan stok lebih dari dua kali dalam sepekan.</p><ul><li>Verifikasi ulang seluruh angka dengan lembar Excel dan simpan rumus sebagai jejak audit.</li><li>Susun anggaran biaya tetap sebelum menentukan target laba bersih bulanan.</li><li>Publikasikan ringkasan proyek pada portofolio magang dalam format resume ATS satu kolom.</li><li>Minta persetujuan pemilik sebelum membagikan hasil kepada pihak di luar program praktikum.</li></ul><h2>Daftar Pustaka</h2><p>Pratama, A. (2024). <em>Analisis kelayakan usaha mikro berdasarkan arus kas dan margin operasional</em>. Jurnal Studi Bisnis Terapan, 8(2), 101–115.</p><p><small><sup>1</sup> Sitasi dalam teks mengikuti gaya APA 7. Data pada Tabel 1 berasal dari rekapan simulasi yang telah disamarkan.</small></p>`,
    },
    reputationReward: 15,
    xpReward: 250,
    coinsReward: 100,
    mentorDebrief: {
      keyTakeaway: 'Penyusunan naskah terstruktur dan kepatuhan sitasi yang rapi mencerminkan profesionalisme kerja.',
      pitfallAvoided: 'Menghindari plagiarisme dan desain resume rumit yang tidak terbaca mesin penyaring.',
      industryContext: 'Dunia kerja modern mengutamakan rekam jejak portofolio terukur dan integritas akademik tinggi.',
    },
  },
];
