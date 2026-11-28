/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * Domain D14: Literasi Digital, Keamanan & AI - Case File v2
 */

import { CaseFile } from '../../../types';

export const D14_CASES: CaseFile[] = [
  {
    id: 'case-d14-01',
    code: 'D14-C1',
    title: 'Audit Keamanan Digital & Tanggap Insiden Phishing Toko',
    industry: 'Ritel & Distribusi Dagang',
    tier: 3,
    scale: 'kecil',
    businessFunction: 'Keamanan TI & Kepatuhan Privasi Data',
    module: 'web',
    channel: 'email',
    deadlineHours: 6,
    estimatedMinutes: 25,
    clientName: 'Toko Perlengkapan Kantor Maju Sejahtera',
    character: 'sari',
    tags: ['keamanan-digital', 'phishing', 'uu-pdp', 'etika-ai'],
    modules: ['web', 'js'],
    requires: ['advanced-quiz-engine'],
    summary:
      'Toko menerima rentetan email mencurigakan yang mengatasnamakan vendor ekspedisi logistik. Lakukan audit integritas alamat domain, susun prosedur tanggap darurat, dan terapkan aturan penyaringan lampiran berbahaya.',
    stakeholders: [
      {
        nama: 'Bu Sari',
        peran: 'Direktur Operasional',
        kepentingan: 'Mencegah kebocoran data pelanggan dan memastikan operasional harian tidak terganggu.',
        gayaBicara: 'Tegas, terukur, mengutamakan keselamatan aset perusahaan.',
      },
      {
        nama: 'Dimas',
        peran: 'Senior Admin Toko',
        kepentingan: 'Membantu staf baru mengenali tanda-tanda email penipuan agar tidak panik.',
        gayaBicara: 'Santai, suportif, menjelaskan dengan analogi praktis.',
      },
    ],
    timeline: [
      { hour: 1, event: 'Laporan masuk dari staf kasir mengenai email tagihan dengan ekstensi berkas ganda .pdf.exe.' },
      { hour: 3, event: 'Tim IT menemukan upaya percobaan login berulang (brute force) dari alamat IP asing.' },
      { hour: 5, event: 'Penerbitan memo instruksi darurat ganti kata sandi dan aktivasi 2FA seluruh karyawan.' },
    ],
    attachments: [
      {
        type: 'email-berantai',
        name: 'tangkapan_layar_email_mencurigakan.txt',
        description: 'Teks salinan email penipuan berisi tautan phishing dan nomor rekening palsu.',
      },
    ],
    dataPack: {
      generatorRef: 'phishing-incident-data-gen',
      variantsCount: 3,
      anomalies: [
        'Domain pengirim berakhiran .xyz yang menyamar sebagai ekspedisi resmi',
        'Urgensi palsu 30 menit sebelum pemblokiran akun fiktif',
        'Lampiran berkas eksekutabel .exe yang menyamar sebagai dokumen nota PDF',
      ],
    },
    deliverables: [
      {
        name: 'Laporan Audit Insiden Keamanan Digital',
        module: 'web',
        specification: 'Checklist identifikasi 3 red flag email phishing dan 4 langkah penanganan tanggap darurat.',
        requiredElements: ['Isolasi perangkat', 'Pergantian sandi', 'Pencabutan sesi login', 'Pelaporan insiden'],
      },
    ],
    decisionPoints: [
      {
        title: 'Respons Terhadap Notifikasi Akun Darurat',
        scenario: 'Pesan meminta verifikasi sandi dalam 15 menit atau akun diblokir.',
        options: [
          {
            label: 'Segera klik tautan untuk mencegah akun terblokir',
            impact: 'Salah fatal: Menyerahkan kredensial kepada penipu (phishing).',
            isOptimal: false,
          },
          {
            label: 'Abaikan dan hubungi narahubung resmi IT kantor via telepon internal',
            impact: 'Tindakan benar: Memverifikasi keabsahan melalui saluran komunikasi kedua (two-channel verification).',
            isOptimal: true,
          },
        ],
      },
    ],
    scopeChanges: [
      {
        hour: 3,
        description: 'Direksi meminta tambahan SOP mengenai batasan data yang boleh dimasukkan ke dalam alat bantu AI.',
        impact: 'Menambahkan pasal kepatuhan UU PDP dan larangan memasukkan NIK/keuangan ke prompt AI.',
      },
    ],
    handover: {
      summary: 'Insiden phishing berhasil diisolasi tanpa kebocoran data pelanggan maupun kredensial keuangan.',
      assumptions: ['Seluruh staf telah mengaktifkan 2FA berbasis aplikasi otentikasi pada akun email kerja.'],
      precautions: ['Waspadai upaya phishing lanjutan via panggilan suara (vishing) atau pesan singkat (smishing).'],
      nextSteps: ['Jadwalkan pelatihan simulasi phishing berkala setiap kuartal.'],
    },
    pitfalls: ['Mempercayai nama tampilan email tanpa mengecek alamat domain di dalam tanda kurung sudut.'],
    linkedLessons: ['D14-LES-01', 'D14-LES-02', 'D14-LES-03'],
    templatesUnlocked: ['Template SOP Penanganan Insiden Keamanan Siber UMKM'],
    modifiers: ['Tenggat Ketat', 'Data Sensitif'],
    referenceSolutions: [
      'Memutus koneksi internet, mengganti kata sandi utama dari perangkat aman, mencabut sesi login aktif, dan melaporkan insiden ke tim TI.',
      'Memeriksa domain asli, menandai sebagai spam/phishing, mengaktifkan 2FA berbasis aplikasi otentikasi, dan membagikan peringatan keamanan ke tim.',
    ],
    emails: [
      {
        from: 'sari@majusejahtera.co.id',
        subject: 'URGENT: Laporan Email Mencurigakan Mengatasnamakan Ekspedisi',
        timestamp: '08:30 WIB',
        body: 'Budi, pagi ini ada dua staf kasir yang menerima email tagihan palsu. Tolong bantu verifikasi tanda bahayanya dan susun panduan singkat mitigasi untuk seluruh divisi sebelum makan siang.',
      },
    ],
    chats: [
      {
        sender: 'Dimas',
        time: '08:45',
        message: 'Bro Budi, hati-hati ya, jangan asal klik link yang ada tulisan verifikasi kilat. Itu biasanya jebakan phishing.',
      },
    ],
    voiceNotes: [],
    clarifyingQuestions: [
      {
        id: 'cq-1',
        question: 'Apakah ada staf yang terlanjur mengklik tautan atau mengunduh lampiran tersebut?',
        options: [
          {
            id: 'opt-a',
            text: 'Tanyakan langsung dan minta staf segera putuskan koneksi internet bila ada yang mengklik.',
            isOptimal: true,
            bossResponse: 'Sangat tanggap! Isolasi jaringan adalah prioritas utama saat insiden siber.',
          },
          {
            id: 'opt-b',
            text: 'Biarkan saja dulu sampai jam kantor selesai baru diperiksa.',
            isOptimal: false,
            bossResponse: 'Berbahaya! Malware bisa menyebar cepat ke seluruh server kantor.',
          },
        ],
      },
    ],
    initialData: {
      html: `<div class="report"><header class="report-header"><img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'%3E%3Cpath fill='%230b5d55' d='M32 4 56 14v16c0 15-10 25-24 30C18 55 8 45 8 30V14z'/%3E%3Cpath d='m22 32 7 7 15-17' stroke='white' stroke-width='4' fill='none'/%3E%3C/svg%3E" alt="Ikon perisai keamanan digital"><h1>Pusat Tanggap Insiden Phishing</h1><p>Panduan internal Toko Maju Sejahtera untuk memeriksa email mencurigakan, mengamankan akun, dan melaporkan insiden.</p></header><main><p class="audit-summary">Audit awal menemukan email tagihan dengan ekstensi ganda dan upaya login berulang. Gunakan halaman ini sebagai rujukan tindakan sebelum menghubungi tim keamanan.</p>`,
      css: `:root { --ink: #18332f; --paper: #f5faf8; }
body { margin: 0; color: var(--ink); background: var(--paper); font-family: Arial, sans-serif; }
.report { max-width: 1100px; margin: 0 auto; padding: 24px; }
.report-header { border-bottom: 3px solid #0b5d55; }
.report-header img { width: 56px; height: 56px; }
.audit-summary { font-size: 18px; line-height: 1.6; }`,
    },
    webRequirements: {
      requiredTags: ['header', 'nav', 'main', 'section', 'article', 'aside', 'footer'],
      requiredClasses: ['red-flags', 'incident-steps', 'ai-policy', 'contact-card'],
      minMediaQueries: 2,
      responsiveCheck: true,
      requireSemantic: true,
      requireImgAlt: true,
      requireFlexbox: true,
      requireGrid: true,
    },
    checkSolution: {
      html: `<nav class="report-nav" aria-label="Navigasi panduan keamanan"><a href="#red-flags">Red flags</a><a href="#incident-steps">Tanggap darurat</a><a href="#ai-policy">Kebijakan AI</a><a href="#contact-card">Kontak eskalasi</a></nav><div class="dashboard-grid"><section id="red-flags" class="card red-flags"><h2>Tiga Red Flags Email Phishing</h2><p>Periksa header lengkap, bukan hanya nama tampilan pengirim. Tanda berikut cukup untuk menahan pesan dan meminta verifikasi melalui saluran resmi.</p><ul class="flag-list"><li><strong>Domain tidak sesuai:</strong> alamat berakhiran .xyz menyamar sebagai vendor ekspedisi, sedangkan domain resmi tercatat dalam daftar kontrak.</li><li><strong>Lampiran berbahaya:</strong> nama berkas menunjukkan ekstensi ganda .pdf.exe dan bukan dokumen PDF yang dijanjikan.</li><li><strong>Urgensi palsu:</strong> pesan mengancam pemblokiran dalam 15 menit agar penerima terburu-buru mengklik tautan.</li></ul></section><article id="incident-steps" class="card incident-steps"><h2>Empat Langkah Tanggap Darurat</h2><p>Jika seseorang mengklik tautan atau membuka lampiran, jangan menunggu gejala muncul. Lakukan langkah berikut secara berurutan dan catat waktunya.</p><ol class="step-list"><li><strong>Isolasi perangkat:</strong> putuskan Wi-Fi dan kabel jaringan tanpa mematikan komputer agar bukti memori tetap tersedia.</li><li><strong>Amankan akun:</strong> dari perangkat bersih, ganti kata sandi utama dan aktifkan autentikasi dua faktor berbasis aplikasi.</li><li><strong>Pencabutan sesi:</strong> keluar dari seluruh sesi, hapus aturan penerusan yang tidak dikenal, dan minta pemeriksaan kotak masuk.</li><li><strong>Pelaporan insiden:</strong> hubungi nomor TI internal, simpan email sebagai bukti, dan jangan meneruskan lampiran kepada rekan lain.</li></ol></article><section id="ai-policy" class="card ai-policy"><h2>Batasan Data pada Alat Bantu AI</h2><p>Kebijakan perlindungan data pribadi melarang memasukkan NIK, nomor rekening, kata sandi, data pelanggan, atau isi kontrak kerahasiaan ke prompt AI. Gunakan data simulasi yang sudah disamarkan untuk contoh dan latihan.</p><aside class="ai-warning"><h3>Ingat Dua Saluran Verifikasi</h3><p>Permintaan perubahan rekening atau reset akun harus dikonfirmasi melalui telepon internal. Jangan menggunakan nomor yang tercantum pada email yang sedang diragukan.</p></aside></section><section id="contact-card" class="card contact-card"><h2>Kontak Eskalasi Internal</h2><p>Laporkan insiden kepada Helpdesk TI di ekstensi 118 atau pengawas keamanan di ekstensi 119. Untuk kegawatan di luar jam kerja, gunakan ponsel darurat yang tersedia pada daftar kontrak vendor.</p><p class="contact-links"><a href="mailto:security@majusejahtera.co.id">Kirim email ke tim keamanan</a></p></section></div></main></div><footer class="report-footer"><p>Dokumen internal revisi 18 Mei 2026. Jangan bagikan tautan ini di luar organisasi dan laporkan setiap upaya phishing lanjutan, termasuk vishing maupun smishing.</p></footer>`,
      css: `.report-nav { display: flex; flex-wrap: wrap; gap: 12px; margin: 24px 0; }
.report-nav a { color: #075f55; font-weight: 700; text-decoration: none; border-bottom: 2px solid #79c7b8; padding: 6px 2px; }
.dashboard-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 20px; }
.card { background: #ffffff; border: 1px solid #c9ded8; border-radius: 12px; padding: 22px; box-shadow: 0 6px 18px rgba(24, 51, 47, 0.08); }
.card h2 { margin-top: 0; color: #074f47; font-size: 23px; }
.card h3 { margin-bottom: 6px; color: #074f47; }
.card p, .card li { line-height: 1.65; }
.flag-list li, .step-list li { margin-bottom: 12px; }
.ai-warning { margin-top: 18px; padding: 14px; border-left: 5px solid #c77723; background: #fff7e9; }
.contact-links a { display: inline-block; padding: 10px 14px; color: #ffffff; background: #075f55; border-radius: 6px; text-decoration: none; }
.report-footer { margin-top: 28px; padding: 18px; color: #e8f5f1; background: #18332f; border-radius: 10px; line-height: 1.6; }
.report-nav a:focus-visible, .contact-links a:focus-visible { outline: 3px solid #e0a243; outline-offset: 3px; }
@media (max-width: 760px) {
  .report { padding: 16px; }
  .dashboard-grid { grid-template-columns: 1fr; }
  .report-nav { flex-direction: column; }
}
@media (min-width: 1200px) {
  .report { padding: 36px; }
  .dashboard-grid { gap: 28px; }
}`,
    },
    reputationReward: 15,
    xpReward: 250,
    coinsReward: 100,
    mentorDebrief: {
      keyTakeaway: 'Tindakan cepat mengisolasi jaringan dan memverifikasi domain pengirim mencegah kebocoran data perusahaan.',
      pitfallAvoided: 'Menghindari kelalaian mengklik lampiran .exe dan tidak membiarkan insiden tanpa penanganan.',
      industryContext: 'Sektor ritel dan logistik sering menjadi target spear-phishing karena tingginya volume transaksi tagihan harian.',
    },
  },
];
