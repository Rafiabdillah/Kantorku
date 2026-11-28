/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Domain D12: Komunikasi Profesional - Case Study
 * Case ID: case-d12-01 "Krisis Komunikasi Pengiriman Terlambat Ekspedisi Kilat Nusantara"
 */

import { CaseFile } from '../../../types';

export const D12_CASES: CaseFile[] = [
  {
    id: 'case-d12-01',
    title: 'Krisis Komunikasi Pengiriman Terlambat Ekspedisi Kilat Nusantara',
    industry: 'Logistik & Distribusi Makanan',
    tier: 3,
    module: 'word',
    channel: 'email',
    deadlineHours: 4,
    clientName: 'PT Mitra Katering Nusantara',
    character: 'maya',
    summary:
      'Terjadi mogok armada lokal di jalur distribusi utama yang menyebabkan pesanan bahan katering untuk 300 porsi acara pernikahan tertahan. Tangani komunikasi krisis ke klien dengan mengirim surat klarifikasi resmi, negosiasi penyesuaian jadwal pengantaran darurat, dan ringkasan notulen eskalasi internal.',
    emails: [
      {
        from: 'ratna@mitrakatering.co.id',
        subject: 'URGENT: Pesanan Bahan Baku Pesta Belum Tiba!',
        timestamp: '08:30 WIB',
        body: 'Yth. Manajemen PT Maju Sejahtera,\n\nKami sangat kecewa. Hingga pagi ini pukul 08.30 WIB armada pengantaran belum tiba di lokasi katering kami di Tebet. Padahal acara makan siang dimulai pukul 11.30 WIB.\n\nJika bahan tidak tiba sebelum pukul 10.00 WIB, katering kami gagal melayani pesta pernikahan ini. Kami menuntut kepastian dan pertanggungjawaban sekarang juga!\n\nRatna Kusumawardhani\nDirektur Operasional PT Mitra Katering Nusantara',
      },
      {
        from: 'hendra@majusejahtera.co.id',
        subject: 'Instruksi Penanganan Krisis Klien Mitra Katering',
        timestamp: '08:45 WIB',
        body: 'Budi, tolong tangani komunikasi ke Bu Ratna detik ini juga. Hubungi tim gudang, gunakan armada pick-up cadangan internal kita dari cabang terdekat untuk langsung mengantar pasokan darurat. Tulis email resmi dengan empati tinggi, jangan menyalahkan pihak kurir, dan tawarkan kompensasi potongan harga 15% atas ketidaknyamanan ini.',
      },
    ],
    chats: [
      {
        sender: 'Dimas (Gudang)',
        time: '08:50',
        message: 'Budi, pick-up cadangan sudah dimuat dengan 50 kg daging dan bahan segar. Berangkat dari gudang Cawang pukul 09.00 WIB, estimasi tiba di Tebet paling lambat 09.35 WIB.',
      },
      {
        sender: 'Sari (Admin)',
        time: '08:52',
        message: 'Pastikan surat jalan darurat dan faktur revisi terlampir di email Bu Ratna ya.',
      },
    ],
    clarifyingQuestions: [
      {
        id: 'cq-1',
        question: 'Bagaimana pendekatan komunikasi pertama yang harus disampaikan ke Bu Ratna?',
        options: [
          {
            id: 'opt-a',
            text: 'Menjelaskan bahwa ekspedisi pihak ketiga sedang mogok sehingga wajar jika ada keterlambatan di luar kendali.',
            isOptimal: false,
            bossResponse: 'Itu terdengar defensif dan menyalahkan pihak lain! Klien tidak peduli alasan kurir.',
          },
          {
            id: 'opt-b',
            text: 'Menyampaikan permohonan maaf tulus, mengonfirmasi bahwa armada darurat internal sudah jalan pukul 09.00 WIB dan tiba pukul 09.35 WIB, serta memberikan kontak langsung sopir.',
            isOptimal: true,
            bossResponse: 'Sangat tepat! Klien membutuhkan kepastian jam tiba dan bukti tindakan nyata.',
          },
        ],
      },
    ],
    initialData: {
      word: `<h1>SURAT TANGGAPAN RESMI DAN KLARIFIKASI PENGANTARAN DARURAT</h1><p><strong>Nomor:</strong> 112/DIR-OPS/MS/X/2026</p><p><strong>Kepada Yth:</strong><br>Ibu Ratna Kusumawardhani<br>Direktur Operasional PT Mitra Katering Nusantara</p><p>Dengan hormat,</p><p>Sehubungan dengan kendala keterlambatan pengantaran bahan baku pesanan nomor #PO-8821 pada pagi hari ini, kami atas nama segenap manajemen PT Maju Sejahtera menyampaikan permohonan maaf yang sebesar-besarnya atas ketidaknyamanan serta kecemasan yang dialami oleh pihak Ibu.</p><p>Sebagai bentuk tanggung jawab penuh dan komitmen pelayanan prima kami, kami telah mengambil langkah darurat operasional sebagai berikut:</p><ul><li>Armada pick-up cadangan internal kami telah diberangkatkan dari fasilitas Cawang pada pukul 09.00 WIB dengan membawa seluruh pesanan bahan baku lengkap dalam kondisi segar dan tersegel.</li><li>Estimasi waktu kedatangan di lokasi dapur Tebet adalah pukul 09.35 WIB (sebelum batas waktu krusial pukul 10.00 WIB).</li><li>Seluruh biaya pengiriman hari ini digratiskan dan kami memberikan potongan kompensasi khusus sebesar 15% pada invoice tagihan berjalan.</li></ul><p>Demikian surat klarifikasi ini kami sampaikan. Kami akan terus mendampingi komunikasi hingga pesanan diterima dengan sempurna oleh tim chef Ibu.</p><p>Hormat kami,<br><strong>Budi Pratama</strong><br>Manajemen Operasional PT Maju Sejahtera</p>`,
    },
    wordRequirements: {
      scale: 'menengah',
      minWords: 220,
      requiredKeywords: ['permohonan maaf', '09.35 WIB', 'kompensasi', 'notulen eskalasi', 'kontak langsung'],
      requireH1: true,
      requireH2: true,
      requireTable: true,
      minTableRows: 6,
      requireList: true,
      requireBold: true,
      requireFootnote: true,
    },
    checkSolution: {
      word: `<h2>Notulen Eskalasi Internal dan Komitmen Tindak Lanjut</h2><p>Notulen eskalasi ini dibuat pada 18 Mei 2026 untuk mencatat koordinasi antara manajemen operasional, gudang Cawang, administrasi, dan tim dapur Mitra Katering. Pertemuan dipimpin oleh Manajemen Operasional dengan tujuan memastikan pengantaran darurat terlaksana sebelum batas pukul 10.00 WIB serta mempercepat pemulihan kepercayaan klien.</p><table><thead><tr><th>Waktu</th><th>Penanggung Jawab</th><th>Keputusan</th><th>Bukti atau Tindak Lanjut</th></tr></thead><tbody><tr><td>08.45 WIB</td><td>Manajemen Operasional</td><td>Mengaktifkan armada pick-up internal</td><td>Persetujuan biaya pengiriman darurat</td></tr><tr><td>09.00 WIB</td><td>Dimas, Koordinator Gudang</td><td>Mengirim 50 kg daging dan bahan segar</td><td>Surat jalan darurat nomor SJ-0218</td></tr><tr><td>09.20 WIB</td><td>Sari, Administrasi</td><td>Menerbitkan faktur revisi</td><td>Potongan kompensasi 15% pada invoice</td></tr><tr><td>09.35 WIB</td><td>Sopir dan Kepala Dapur</td><td>Pemeriksaan jumlah serta kondisi bahan</td><td>Berita acara penerimaan bertanda tangan</td></tr><tr><td>10.00 WIB</td><td>Manajemen Operasional</td><td>Mengonfirmasi kesiapan produksi katering</td><td>Email konfirmasi dan tagihan final</td></tr></tbody></table><p>Negosiasi jadwal tidak memerlukan pergeseran karena armada internal tiba sebelum batas kritis. Apabila kendala lalu lintas memakan waktu lebih dari 25 menit, sopir wajib menghubungi koordinator gudang dan klien setiap sepuluh menit. Klien juga memperoleh hak meminta penggantian bahan apabila pemeriksaan penerimaan menemukan produk yang tidak segar.</p><ul><li><strong>Konfirmasi penerimaan:</strong> simpan berita acara, foto muatan, dan tanda tangan kepala dapur dalam satu folder insiden.</li><li><strong>Pemulihan layanan:</strong> kirim ringkasan kronologi serta invoice revisi paling lambat pukul 13.00 WIB.</li><li><strong>Pencegahan berulang:</strong> evaluasi kontrak ekspedisi dan siapkan armada cadangan untuk jalur Tebet.</li></ul><p>Kontak langsung sopir armada darurat tersedia melalui koordinator gudang di nomor internal 021-550-118. Nomor tersebut disampaikan hanya kepada narahubung yang berwenang dan tidak dipublikasikan pada materi promosi.</p><p><small><sup>1</sup> Sumber notulen: percakapan internal 18 Mei 2026 pukul 08.45–10.00 WIB dan dokumen surat jalan SJ-0218.</small></p>`,
    },
    referenceSolutions: ['SURAT TANGGAPAN RESMI', '09.35 WIB', 'potongan kompensasi', 'notulen eskalasi'],
    reputationReward: 15,
    xpReward: 350,
    coinsReward: 150,
    mentorDebrief: {
      keyTakeaway:
        'Krisis reputasi dapat diubah menjadi loyalitas jangka panjang bila ditangani dengan kecepatan respon, empati mendalam, transparansi fakta, dan kompensasi nyata.',
      pitfallAvoided:
        'Menghindari sikap defensif yang menyalahkan pihak ketiga dan menghindari keterlambatan memberi kabar.',
      industryContext:
        'Dalam industri rantai pasok katering dan makanan, keterlambatan 30 menit dapat merusak reputasi acara ratusan orang, sehingga komunikasi darurat membutuhkan presisi jam dan garansi nyata.',
    },
  },
];
