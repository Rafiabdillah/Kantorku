/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Domain D3: Presentasi & Visual Storytelling - Case File
 */

import { CaseFile } from '../../../types';

export const D3_CASES: CaseFile[] = [
  {
    id: 'case-d3-01',
    code: 'D3-C1',
    title: 'Redesain Dek Slide Tender Pengadaan & Narasi Eksekutif BLUF',
    industry: 'Konsultansi & Layanan Korporat',
    tier: 3,
    scale: 'menengah',
    businessFunction: 'Komunikasi Bisnis & Presentasi',
    module: 'word',
    channel: 'email',
    deadlineHours: 6,
    estimatedMinutes: 20,
    clientName: 'PT Nusantara Prima Solusi',
    character: 'sari',
    tags: ['presentasi', 'bluf', 'minto', 'scqa', 'wcag', 'data-viz'],
    modules: ['word', 'excel'],
    requires: ['advanced-quiz-engine'],
    summary:
      'Dek presentasi tender bernilai miliaran rupiah perlu dipangkas dari 50 slide pasif menjadi 10 slide tajam berlandaskan piramida Minto, Bottom Line Up Front, dan Action Titles yang meyakinkan direksi.',
    stakeholders: [
      {
        nama: 'Bu Sari',
        peran: 'Direktur Operasional',
        kepentingan: 'Presentasi harus memikat dewan direksi mitra dalam alokasi waktu 12 menit yang sangat ketat.',
        gayaBicara: 'Tajam, terstruktur, menghargai penyampaian pesan yang ringkas dan berdampak.',
      },
      {
        nama: 'Maya',
        peran: 'HR & People Specialist',
        kepentingan: 'Memastikan pesan slide mudah dicerna audiens dan catatan pembicara tertata rapi.',
        gayaBicara: 'Empatik, komunikatif, fokus pada kejelasan pesan dan kontak audiens.',
      },
    ],
    timeline: [
      { hour: 1, event: 'Pemberitahuan bahwa panitia tender hanya mengalokasikan waktu 12 menit untuk pemaparan tim.' },
      { hour: 3, event: 'Penemuan draf slide lama yang terdiri dari 50 halaman penuh teks font kecil yang membosankan.' },
      { hour: 6, event: 'Penyusunan ulang dek presentasi menjadi 10 slide kunci berbasis kerangka SCQA dan Bottom Line Up Front.' },
    ],
    attachments: [
      {
        type: 'teks-pdf',
        name: 'draf_slide_tender_operasional.txt',
        description: 'Teks naskah alur cerita presentasi 10 slide lengkap dengan Action Titles dan catatan pembicara.',
      },
    ],
    dataPack: {
      generatorRef: 'pitch-deck-data-gen',
      variantsCount: 3,
      anomalies: [
        'Judul slide pasif seperti "Latar Belakang Perusahaan" tanpa kejelasan pesan',
        'Bagan lingkaran 3D dengan 10 potongan warna yang tidak terbaca audiens',
      ],
    },
    deliverables: [
      {
        name: 'Naskah Alur Cerita SCQA & 10 Action Titles',
        module: 'word',
        specification: 'Rangkuman alur presentasi lengkap dari Situation, Complication, Question, hingga Answer.',
        requiredElements: ['Situation', 'Complication', 'Question', 'Answer', 'Action Titles'],
      },
      {
        name: 'Panduan Catatan Pembicara & Manajemen Waktu 12 Menit',
        module: 'word',
        specification: 'Catatan poin kunci per slide untuk menjaga ritme bicara dan alokasi waktu tanya jawab.',
        requiredElements: ['Struktur waktu 12 menit', 'Catatan pembicara', 'Antisipasi tanya jawab'],
      },
    ],
    handover: {
      summary: 'Dek presentasi tender berhasil direstrukturisasi menjadi 10 slide tajam berbasis BLUF dan disetujui direksi.',
      assumptions: ['Slide lampiran teknis tetap tersedia jika ada pertanyaan mendalam dari dewan pimpinan.'],
      precautions: ['Hindari mengubah rasio kontras visual menjadi rendah pada proyektor ruangan rapat.'],
      nextSteps: ['Lakukan gladi resik pemaparan 12 menit bersama presenter utama.'],
    },
    pitfalls: ['Membuat slide penuh teks dan membacakannya tanpa kontak mata ke audiens.'],
    referenceSolutions: ['Naskah Alur Cerita SCQA', 'Panduan Catatan Pembicara'],
    emails: [
      {
        from: 'sari@majusejahtera.co.id',
        subject: 'PENTING: Alokasi Waktu Tender Dipangkas Menjadi 12 Menit',
        timestamp: '08:15 WIB',
        body: 'Budi, panitia tender baru saja mengonfirmasi bahwa setiap peserta hanya diberi waktu 12 menit pemaparan. Tolong segera pangkas draf slide 50 halaman kita menjadi dek 10 slide BLUF yang memikat.',
      },
    ],
    chats: [
      {
        sender: 'Maya',
        time: '08:30',
        message: 'Budi, jangan lupa sisakan waktu minimal 4-5 menit untuk tanya jawab ya, itu poin penentu evaluasi mereka.',
      },
    ],
    voiceNotes: [],
    clarifyingQuestions: [
      {
        id: 'cq-d3-1',
        question: 'Bagaimana pendekatan terbaik menyajikan slide di hadapan audiens eksekutif dalam waktu terbatas?',
        options: [
          {
            id: 'opt-a',
            text: 'Terapkan Bottom Line Up Front (BLUF): sampaikan rekomendasi dan hasil terpenting di slide pembuka, gunakan Action Titles, dan simpan detail teknis di lampiran.',
            isOptimal: true,
            bossResponse: 'Tepat sekali! Audiens eksekutif langsung membutuhkan kesimpulan dan nilai bisnis.',
          },
          {
            id: 'opt-b',
            text: 'Tampilkan semua 50 slide dan bacakan cepat-cepat tiap 10 detik.',
            isOptimal: false,
            bossResponse: 'Salah besar! Menayangkan slide terburu-buru membuat audiens pusing dan kehilangan pesan inti.',
          },
        ],
      },
    ],
    initialData: {
      word: `<h1>Naskah Presentasi Tender Operasional Nusantara Prima Solusi</h1><h2>Ringkasan Brief Audiens</h2><p>Dewan penilai tender memberikan waktu dua belas menit untuk pemaparan dan tanya jawab. Naskah ini menyusun ulang bahan lama agar audiens eksekutif memperoleh rekomendasi, dasar keputusan, dan rencana implementasi tanpa membaca slide yang padat.</p><p>Pesan utama harus menekankan keberlanjutan operasional, efisiensi biaya, dan kemampuan tim melaksanakan pekerjaan. Detail teknis yang tidak diperlukan untuk mengambil keputusan dipindahkan ke lampiran.</p>`,
    },
    wordRequirements: {
      scale: 'menengah',
      minWords: 240,
      requiredKeywords: ['Bottom Line Up Front', 'Situation', 'Complication', 'Question', 'Answer', 'Action Titles', 'SCQA', 'tanya jawab'],
      requireH1: true,
      requireH2: true,
      requireTable: true,
      minTableRows: 11,
      requireList: true,
      requireBold: true,
    },
    checkSolution: {
      word: `<h2>Kerangka SCQA dan Bottom Line Up Front</h2><p><strong>Situation:</strong> PT Nusantara Prima Solusi mengelola layanan operasional untuk jaringan ritel dengan jadwal konsumsi energi dan pergudangan yang terus berubah. Klien membutuhkan mitra yang mampu menjaga layanan tetap stabil tanpa menambah beban anggaran secara berlebihan.</p><p><strong>Complication:</strong> Sistem lama melaporkan gangguan secara reaktif dan data pemeliharaan belum terhubung. Akibatnya, biaya perbaikan meningkat serta cabang berisiko kehilangan waktu operasi pada musim sibuk.</p><p><strong>Question:</strong> Bagaimana klien dapat menurunkan gangguan dan memperoleh visibilitas biaya tanpa mengganti seluruh infrastruktur sekaligus?</p><p><strong>Answer:</strong> Terapkan integrasi bertahap, pemantauan berbasis data, dan tim operasi bersama dengan target layanan terukur. <strong>Bottom Line Up Front</strong> mengharuskan rekomendasi ini muncul pada slide pembuka sebelum penjelasan metodologi.</p><h2>Sepuluh Action Titles</h2><p>Action Titles ditulis sebagai kalimat simpulan yang menjelaskan isi visual, bukan label topik. Setiap slide memiliki satu pesan utama dan satu bukti pendukung agar juri dapat mengikuti alur keputusan.</p><table><caption>Dek sepuluh slide untuk sesi 12 menit</caption><thead><tr><th>Slide</th><th>Action Title</th><th>Bukti Utama</th><th>Waktu</th></tr></thead><tbody><tr><td>1</td><td>Integrasi bertahap menurunkan gangguan hingga 30% pada tahun pertama</td><td>Ringkasan rekomendasi dan target</td><td>50 detik</td></tr><tr><td>2</td><td>Jaringan ritel membutuhkan layanan stabil di musim permintaan puncak</td><td>Situasi dan pola pemakaian</td><td>35 detik</td></tr><tr><td>3</td><td>Pelaporan reaktif memperpanjang waktu pemulihan cabang</td><td>Data insiden enam bulan</td><td>40 detik</td></tr><tr><td>4</td><td>Kesenjangan data menghambat pengambilan keputusan biaya</td><td>Aliran data saat ini</td><td>35 detik</td></tr><tr><td>5</td><td>Platform terbuka memungkinkan integrasi tanpa penggantian total</td><td>Arsitektur tiga lapis</td><td>45 detik</td></tr><tr><td>6</td><td>Pemantauan prediktif memprioritaskan aset berisiko tinggi</td><td>Contoh dasbor prioritas</td><td>40 detik</td></tr><tr><td>7</td><td>Model biaya transparan menjaga anggaran tahunan</td><td>Rincian biaya dan asumsi</td><td>40 detik</td></tr><tr><td>8</td><td>Implementasi sembilan minggu membagi risiko menjadi tiga tahap</td><td>Linimasa dan titik persetujuan</td><td>45 detik</td></tr><tr><td>9</td><td>Target SLA mengikat mutu layanan pada hasil yang terukur</td><td>SLA dan mekanisme eskalasi</td><td>40 detik</td></tr><tr><td>10</td><td>Persetujuan pilot mengunci nilai sebelum ekspansi jaringan</td><td>Keputusan dan langkah berikutnya</td><td>50 detik</td></tr></tbody></table><h2>Catatan Pembicara dan Manajemen Waktu</h2><p>Total pemaparan tujuh slide pertama tidak boleh melebihi 4 menit 20 detik. Tiga slide berikutnya difokuskan pada bukti biaya dan implementasi, lalu slide penutup digunakan untuk meminta keputusan. Sisa lima menit dialokasikan untuk tanya jawab dalam sesi dua belas menit.</p><ul><li><strong>Pembuka:</strong> sampaikan rekomendasi, angka target, dan alasan keputusan dalam satu kalimat; jangan membacakan judul.</li><li><strong>Visual:</strong> gunakan diagram aliran dua dimensi, kontras tinggi, dan satu seri data per grafik.</li><li><strong>Transisi:</strong> hubungkan setiap bukti dengan pertanyaan juri, misalnya mengapa biaya lebih rendah dan bagaimana risikonya dikendalikan.</li><li><strong>Antisipasi:</strong> siapkan lampiran untuk metodologi, referensi pelanggan, serta contoh perhitungan SLA.</li><li><strong>Penutup:</strong> ulangi tiga alasan pemilihan dan minta persetujuan pilot serta penunjukan penanggung jawab klien.</li></ul><p>Gladi resik harus dilakukan dengan timer yang sama. Apabila waktu habis pada slide tujuh, presenter melewati detail metodologi dan langsung menuju keputusan. Pesan esensial tetap rekomendasi, bukti finansial, jadwal, dan permintaan persetujuan.</p>`,
    },
    reputationReward: 15,
    xpReward: 250,
    coinsReward: 100,
    mentorDebrief: {
      keyTakeaway:
        'Presentasi bisnis kelas atas menuntut kejelasan pesan: alur SCQA, Bottom Line Up Front, Action Title informatif, dan eliminasi chartjunk.',
      pitfallAvoided:
        'Menghindari slide padat teks yang dibacakan seperti dokumen serta menghindari diagram yang membingungkan.',
      industryContext:
        'Dalam kompetisi tender korporat, dewan juri menilai kemampuan tim mengkomunikasikan solusi kompleks secara ringkas dan meyakinkan.',
    },
  },
];
