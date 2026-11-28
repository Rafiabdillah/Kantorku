import { TierLevel } from '../types';

export type ExamTrack = 'excel' | 'web' | 'coding' | 'word';

export interface ExamQuestion {
  id: string;
  question: string;
  options: { id: string; text: string; isCorrect: boolean }[];
}

export interface ExamAnswer {
  questionId: string;
  optionId: string;
}

export const EXAM_TRACKS = ['excel', 'web', 'coding', 'word'] as const;

/** Prompt, correct answer, then three distinct distractors. */
type QuestionSpec = readonly [string, string, string, string, string];
type TrackBank = Record<ExamTrack, readonly QuestionSpec[]>;

/** Each tier has a distinct bank, progressing from basics to governance. */
const QUESTION_BANKS: Record<TierLevel, TrackBank> = {
  1: {
    excel: [
      ['Rumus manakah yang menjumlahkan nilai sel B2 sampai B6?', '=SUM(B2:B6)', '=ADD(B2:B6)', '=TOTAL(B2+B6)', '=SUM(B2+B6)'],
      ['Sel A2 berisi 4 dan B2 berisi 25000. Rumus harga total yang benar adalah …', '=A2*B2', '=A2+B2', '=A2/B2', '=SUM(A2,B2)'],
      ['Format angka untuk menampilkan 0,25 sebagai persentase adalah …', 'Percentage', 'Currency', 'Scientific', 'Text'],
      ['Perintah Excel untuk mengurutkan baris berdasarkan kolom Nama dari A ke Z adalah …', 'Sort A to Z', 'Filter by Color', 'Freeze Panes', 'Merge Cells'],
      ['Saat =C2*D2 disalin ke baris berikutnya, referensi yang benar menjadi …', '=C3*D3', '=$C$2*$D$2', '=C2*D3', '=D2*C2'],
    ],
    web: [
      ['Elemen HTML untuk membungkus konten utama halaman adalah …', '<main>…</main>', '<content>…</content>', '<body-main>…</body-main>', '<wrapper>…</wrapper>'],
      ['Atribut yang memberikan teks alternatif pada gambar informatif adalah …', 'alt', 'title', 'caption', 'srcset'],
      ['Urutan heading yang konsisten untuk judul halaman dan subbab adalah …', 'h1 lalu h2', 'h3 lalu h1', 'h2 lalu h4', 'semua h1'],
      ['Cara menautkan stylesheet style.css ke HTML adalah …', '<link rel="stylesheet" href="style.css">', '<style src="style.css"></style>', '<css href="style.css"></css>', '<script rel="stylesheet">style.css</script>'],
      ['Tautan HTML yang membuka alamat surel tim pendukung adalah …', '<a href="mailto:tim@example.org">Kirim surel</a>', '<a href="email:tim@example.org">Kirim surel</a>', '<a href="tel:tim@example.org">Kirim surel</a>', '<link to="tim@example.org">Kirim surel</link>'],
    ],
    coding: [
      ['Deklarasi untuk nilai yang tidak akan diikat ulang adalah …', 'const jumlah = 2;', 'let jumlah = 2;', 'var jumlah = 2;', 'static jumlah = 2;'],
      ['Perintah menampilkan teks ke console browser adalah …', 'console.log("Siap");', 'print("Siap");', 'document.writeConsole("Siap");', 'alert.log("Siap");'],
      ['Fungsi yang menerima parameter nama dan menampilkan sapaan adalah …', 'function sapa(nama) { return `Halo ${nama}`; }', 'function sapa() { return "Halo"; }', 'const sapa = nama => "Halo";', 'function sapa(nama) { return nama = "Halo"; }'],
      ['Pada const warna = ["merah", "biru"], nilai indeks ke-1 adalah …', '"biru"', '"merah"', '2', 'undefined'],
      ['Operator yang membandingkan nilai sekaligus tipe tanpa konversi adalah …', '===', '==', '=', '+'],
    ],
    word: [
      ['Cara cepat menebalkan teks yang dipilih adalah …', 'Menekan Ctrl+B', 'Menekan Ctrl+S', 'Menekan Alt+F4', 'Menekan Ctrl+P'],
      ['Format berkas Word yang mempertahankan format dokumen adalah …', '.docx', '.txt', '.png', '.csv'],
      ['Fitur untuk membuat daftar dengan bullet adalah …', 'Bullets', 'Columns', 'Watermark', 'Track Changes'],
      ['Perintah membatalkan tindakan terakhir di Word adalah …', 'Undo', 'Redo', 'Replace', 'Select All'],
      ['Pengaturan jarak antarparagraf diatur melalui …', 'Paragraph spacing', 'Line numbering', 'Page orientation', 'Document properties'],
    ],
  },
  2: {
    excel: [
      ['Rumus rata-rata penjualan D2:D20 tanpa header adalah …', '=AVERAGE(D2:D20)', '=SUM(D2:D20)', '=MEDIAN(D2:D2)', '=COUNT(D2:D20)/20'],
      ['Referensi yang tetap menunjuk E1 saat disalin ke bawah adalah …', '$E$1', 'E$1', '$E2', 'E1'],
      ['Format sel untuk menampilkan tanggal 15-09-2026 adalah …', 'Date', 'Percentage', 'Accounting', 'Text'],
      ['Fitur menampilkan hanya baris Status "Lunas" adalah …', 'AutoFilter', 'Freeze Top Row', 'Text to Columns', 'Protect Sheet'],
      ['Rumus =B2+C2 menghasilkan #VALUE! jika …', 'salah satu sel berisi teks yang tidak dapat dihitung', 'kedua sel berisi angka', 'salah satu sel kosong', 'kedua sel berformat angka'],
    ],
    web: [
      ['Properti CSS mengubah kontainer menjadi flexbox adalah …', 'display: flex;', 'position: flex;', 'layout: flex;', 'flex: display;'],
      ['Selector untuk semua elemen class "menu" adalah …', '.menu', '#menu', 'menu', '*menu'],
      ['Meta viewport yang benar untuk desain responsif adalah …', '<meta name="viewport" content="width=device-width, initial-scale=1">', '<meta name="responsive" content="true">', '<meta name="mobile" content="width=600">', '<meta name="screen" content="auto">'],
      ['Properti CSS jarak antara batas dan isi elemen adalah …', 'padding', 'margin', 'gap', 'border-spacing'],
      ['Aturan @media (max-width: 600px) berlaku ketika …', 'lebar viewport 600px atau kurang', 'lebar viewport tepat 600px', 'elemen berlebar 600px', 'layar tingginya 600px'],
    ],
    coding: [
      ['Perbedaan let dan const yang benar adalah …', 'const tidak dapat diikat ulang, sedangkan let dapat', 'let hanya angka, const hanya teks', 'const selalu global, let selalu lokal', 'keduanya selalu identik'],
      ['Loop untuk indeks array dari 0 sampai panjang-1 adalah …', 'for (let i = 0; i < data.length; i++)', 'if (i < data.length)', 'while (false)', 'switch (data.length)'],
      ['Nilai data.length untuk const data = [2, 4, 6] adalah …', '3', '2', '4', '6'],
      ['Ekspresi yang menghasilkan boolean true adalah …', '5 > 3', '5 = 3', '5 + "a"', '"5" - 3'],
      ['Template literal JavaScript diawali dan diakhiri dengan …', 'backtick (`)', "tanda kutip tunggal (')", 'tanda kutip ganda (")', 'kurung siku ([])'],
    ],
    word: [
      ['Fitur menyimpan gaya judul, font, dan warna agar konsisten adalah …', 'Styles', 'Mail Merge', 'Find and Replace', 'Document Inspector'],
      ['Baris pertama tabel surat resmi yang berisi nama kolom sebaiknya memakai …', 'Header Row', 'Merged Cells', 'Text Box', 'Footnote'],
      ['Cara mengganti semua "KantorKu" dengan "PT Maju Sejahtera" adalah …', 'Find and Replace', 'Sort', 'Track Changes', 'Translate'],
      ['Cara memulai halaman baru tanpa Enter berkali-kali adalah …', 'Page Break', 'Column Break', 'Section Break', 'Line Break'],
      ['Kegunaan Mail Merge pada surat bisnis adalah …', 'menggabungkan templat dengan daftar penerima', 'menggabungkan beberapa gambar', 'mengubah dokumen menjadi PDF', 'mengunci seluruh dokumen'],
    ],
  },
  3: {
    excel: [
      ['Fungsi menjumlahkan Penjualan hanya untuk Wilayah "Timur" adalah …', '=SUMIF(A2:A100,"Timur",C2:C100)', '=COUNTIFS(A2:A100,"Timur",C2:C100,">0")', '=COUNTIF(A2:A100,"Timur")', '=VLOOKUP("Timur",A2:C100,3,FALSE)'],
      ['Argumen FALSE pada VLOOKUP menunjukkan …', 'pencocokan tepat', 'pencocokan perkiraan terdekat', 'mengabaikan header', 'mengembalikan teks'],
      ['Rumus IF(C2>=80,"Lulus","Perbaiki") menghasilkan "Lulus" ketika …', 'C2 minimal 80', 'C2 kurang dari 80', 'C2 berisi teks', 'C2 kosong'],
      ['Rumus porsi kategori terhadap total yang benar adalah …', '=C2/$C$100', '=C2/C100', '=$C2/$C100', '=SUM(C2:C100)/C2'],
      ['Fitur mengubah warna sel berdasarkan nilainya adalah …', 'Conditional Formatting', 'Data Validation', 'Freeze Panes', 'Group Outline'],
    ],
    web: [
      ['Elemen semantik untuk navigasi utama adalah …', '<nav>', '<aside>', '<figure>', '<output>'],
      ['Properti flexbox untuk jarak antarfleks item adalah …', 'gap', 'padding', 'indent', 'border'],
      ['Jika .tombol dan #tombol sama-sama mengatur warna, yang biasanya menang adalah …', '#tombol', '.tombol', 'keduanya bergantian', 'selector terakhir tanpa spesifisitas'],
      ['Pasangan label dan input paling aksesibel adalah …', '<label for="email">Email</label><input id="email">', '<input placeholder="Email"><label>Email</label>', '<div>Email</div><input id="email">', '<label>Email</label><input name="label">'],
      ['Unit CSS relatif terhadap lebar viewport adalah …', 'vw', 'px', 'cm', 'deg'],
    ],
    coding: [
      ['Metode array yang menghasilkan array baru setelah setiap elemen diolah adalah …', 'map()', 'filter()', 'find()', 'forEach()'],
      ['Metode array yang mempertahankan elemen sesuai kondisi adalah …', 'filter()', 'map()', 'reduce()', 'join()'],
      ['Hasil [10, 20, 30].find(nilai => nilai > 15) adalah …', '20', '10', '[20, 30]', 'undefined'],
      ['Metode memeriksa apakah array mengandung nilai tertentu adalah …', 'includes()', 'append()', 'containsAll()', 'searchIndex()'],
      ['Akses properti name dari const user = { name: "Nadia" } yang benar adalah …', 'user.name', 'user->name', 'user[name] tanpa variabel name', 'name.user'],
    ],
    word: [
      ['Agar Table of Contents mengikuti struktur, judul bab harus memakai …', 'gaya Heading', 'font besar manual', 'Text Box', 'footer'],
      ['Section Break berguna untuk …', 'mengubah orientasi, margin, atau header pada bagian dokumen', 'menghapus semua format', 'mengunci dokumen', 'mengubah teks menjadi kapital'],
      ['Jenis daftar untuk prosedur kerja berurutan adalah …', 'numbered list', 'bullet tanpa urutan', 'tabel isi', 'drop cap'],
      ['Cara menampilkan nomor halaman otomatis di footer adalah …', 'menyisipkan field Page Number', 'mengetik nomor tiap halaman', 'memakai Watermark', 'mengaktifkan Mail Merge'],
      ['Fitur mengulang baris judul tabel pada halaman berikutnya adalah …', 'Repeat Header Rows', 'Split Cells', 'AutoFit Window', 'Table Style Options'],
    ],
  },
  4: {
    excel: [
      ['Jika tarif bergantung pada dua kondisi, fungsi yang tepat adalah …', 'IF bertingkat atau IFS', 'SUM saja', 'COUNT', 'CONCAT'],
      ['Fungsi menjumlahkan Penjualan untuk Wilayah "Timur" dan Status "Lunas" adalah …', 'SUMIFS', 'VLOOKUP', 'AVERAGEIF', 'LEFT'],
      ['Kombinasi INDEX dan MATCH berguna untuk …', 'mengambil nilai berdasarkan pos baris dan kolom', 'menghapus duplikat', 'menggabungkan lembar', 'mengunci rumus'],
      ['Data Validation pada kolom Status dapat mencegah …', 'entri di luar daftar nilai yang diizinkan', 'perubahan ukuran kolom', 'penghapusan sheet', 'perubahan nama aplikasi'],
      ['PivotTable paling sesuai untuk …', 'meringkas dan mengelompokkan data transaksi', 'mengedit foto', 'membuat VPN', 'menjalankan makro Word'],
    ],
    web: [
      ['Sistem layout CSS dua dimensi untuk baris dan kolom adalah …', 'CSS Grid', 'Flexbox satu arah', 'Float', 'Table layout HTML'],
      ['Strategi breakpoint paling berkelanjutan adalah …', 'menyesuaikan konten dan menguji perangkat nyata', 'satu breakpoint semua proyek', 'menyembunyikan konten penting', 'mengunci lebar 1200px'],
      ['Indikator fokus keyboard sebaiknya …', 'tetap terlihat jelas pada kontrol interaktif', 'dihapus', 'hanya muncul pada mouse', 'transparan'],
      ['Atribut input untuk saran pengisian email tersimpan adalah …', 'autocomplete="email"', 'type="autofill"', 'placeholder="required"', 'value="email"'],
      ['box-sizing: border-box membuat lebar elemen …', 'mencakup padding dan border', 'hanya mencakup konten', 'mengabaikan width', 'selalu sama dengan viewport'],
    ],
    coding: [
      ['Destructuring const { id, name } = user digunakan untuk …', 'mengambil properti id dan name ke variabel', 'menghapus user', 'menggabungkan objek menjadi string', 'membuat properti const'],
      ['Spread operator pada array digunakan untuk …', 'menyalin dan menggabungkan elemen array', 'membuat loop tanpa kondisi', 'mengubah angka menjadi string', 'menghapus duplikat'],
      ['await hanya dapat digunakan di dalam …', 'fungsi async', 'selector CSS', 'tag HTML', 'objek Date'],
      ['Blok try/catch berguna untuk …', 'menangani error saat operasi gagal', 'mempercepat jaringan', 'mengganti deklarasi variabel', 'mengurutkan array'],
      ['Hasil [2, 3, 4].reduce((a, b) => a + b, 0) adalah …', '9', '24', '[2, 3, 4]', '0'],
    ],
    word: [
      ['Fitur meninjau siapa mengubah teks dan kapan adalah …', 'Track Changes', 'Mail Merge', 'Thesaurus', 'Columns'],
      ['Daftar multilevel digunakan ketika …', 'poin memiliki subpoin dan beberapa tingkat', 'dokumen satu paragraf', 'semua tabel dihapus', 'halaman dirotasi'],
      ['Agar header berbeda antar bab tetapi nomor halaman berlanjut, gunakan …', 'section break dan unlink header', 'page break tiap paragraf', 'merge semua sel', 'header manual di text box'],
      ['Langkah membuat satu bagian landscape adalah …', 'memilih bagian lalu mengatur orientasi section', 'seluruh dokumen landscape', 'mengganti semua font', 'menyisipkan gambar besar'],
      ['Cross-reference dalam dokumen panjang berguna untuk …', 'menautkan rujukan ke heading, tabel, atau bookmark', 'mengirim email', 'mengubah kata menjadi kode', 'menyembunyikan revisi'],
    ],
  },
  5: {
    excel: [
      ['Argumen if_not_found pada XLOOKUP digunakan untuk …', 'menentukan hasil ketika data tidak ditemukan', 'mengunci rentang', 'mengurutkan hasil', 'menghapus formula'],
      ['Dynamic array spill terjadi ketika …', 'satu rumus mengisi beberapa sel hasil sekaligus', 'sel berwarna otomatis', 'file disimpan ke cloud', 'pivot dibuat'],
      ['LET pada Excel berguna untuk …', 'memberi nama perhitungan sementara dalam rumus', 'mengunci workbook', 'membuat grafik', 'mengubah tipe data'],
      ['Setelah sumber Power Query berubah, agar hasil terbaru perlu …', 'Refresh All', 'Save As PDF', 'Protect Workbook', 'Hide Gridlines'],
      ['What-If Data Table digunakan untuk …', 'menguji hasil saat satu atau dua input berubah', 'menghapus skenario', 'menggabungkan Word', 'membuat password'],
    ],
    web: [
      ['Container query berguna untuk …', 'menyesuaikan komponen berdasarkan lebar kontainernya', 'mengganti DNS', 'menjalankan database', 'mengompresi gambar'],
      ['Cascade layers memungkinkan …', 'mengatur prioritas kelompok aturan CSS eksplisit', 'HTML tanpa tag', 'menghapus media query', 'mengubah port server'],
      ['Logical properties seperti margin-inline membantu …', 'mendukung arah tulisan dan layout fleksibel', 'mengunci lebar ke piksel', 'mengganti font', 'menonaktifkan flexbox'],
      ['Autocomplete formulir untuk nama lengkap adalah …', 'name', 'email', 'new-password', 'off'],
      ['Arsitektur responsif yang baik memprioritaskan …', 'konten dan kemampuan perangkat, bukan merek perangkat', 'satu breakpoint tetap', 'menyembunyikan fitur penting', 'lebar minimum 1000px'],
    ],
    coding: [
      ['Closure adalah fungsi yang …', 'mengingat variabel dari lingkup pembuatnya', 'hanya berjalan sekali', 'selalu async', 'tidak menerima parameter'],
      ['Promise.all digunakan untuk …', 'menjalankan beberapa promise dan menunggu semuanya', 'menghentikan event loop', 'menggabungkan string', 'membuat objek immutable'],
      ['Modul JavaScript yang baik membagi kode berdasarkan …', 'tanggung jawab dan antarmuka jelas', 'ukuran file semata', 'nama variabel lokal', 'warna editor'],
      ['Pola immutable berarti …', 'tidak mengubah data sumber, melainkan menghasilkan salinan baru', 'semua variabel var', 'data tidak disimpan', 'fungsi tanpa return'],
      ['Penanganan error async informatif harus …', 'mencatat konteks tanpa membocorkan data sensitif', 'menelan error tanpa jejak', 'menampilkan stack trace ke pengguna', 'mengabaikan respons gagal'],
    ],
    word: [
      ['Content Control berguna untuk …', 'mengatur bagian yang dapat diisi dengan format tertentu', 'mengganti halaman menjadi gambar', 'menjalankan Excel', 'menghapus style'],
      ['Compare pada Word digunakan untuk …', 'melihat perbedaan dua versi dokumen', 'menghitung halaman', 'mengganti font', 'membuat pivot'],
      ['Master document dipakai untuk …', 'mengelola beberapa subdokumen dalam dokumen induk', 'mengunci paragraf', 'membuat animasi', 'menghapus header'],
      ['Sebelum membagikan dokumen dengan field kompleks, langkah tepat adalah …', 'memperbarui field lalu memeriksa hasilnya', 'menghapus heading', 'mengubah tabel menjadi teks', 'mengaktifkan Track Changes'],
      ['Tabel aksesibel sebaiknya …', 'memiliki header kolom dan struktur sederhana', 'memakai sel kosong untuk layout', 'menggabungkan semua sel', 'tanpa judul'],
    ],
  },
  6: {
    excel: [
      ['Power Query M paling tepat digunakan untuk …', 'membersihkan dan mentransformasi data sebelum dimuat', 'menggambar logo', 'mengunci layar', 'mengirim surel'],
      ['Keuntungan structured reference pada tabel Excel adalah …', 'rujukan jelas saat baris tabel bertambah', 'rumus selalu teks', 'tabel tidak difilter', 'kolom otomatis terhapus'],
      ['LAMBDA memungkinkan pembuatan …', 'fungsi kustom yang dapat dipakai ulang', 'koneksi database baru', 'makro tanpa izin', 'pivot statis'],
      ['Data Model pada Excel berguna untuk …', 'mengelola relasi beberapa tabel besar', 'mengganti editor teks', 'membuat folder jaringan', 'mengunci rumus'],
      ['Audit skenario What-If yang baik harus …', 'mencatat asumsi, input, hasil, dan keputusan', 'menyembunyikan input', 'hanya menyimpan satu hasil', 'menghapus formula sumber'],
    ],
    web: [
      ['CSS subgrid digunakan untuk …', 'menyelaraskan child grid dengan grid parent', 'membuat tabel dari teks', 'mengganti HTML', 'menonaktifkan media query'],
      ['Desain komponen responsif yang baik mendefinisikan …', 'kontrak layout dan variasi tingkat komponen', 'ukuran merek tertentu', 'satu kelas semua halaman', 'breakpoint acak'],
      ['Critical CSS bertujuan untuk …', 'memprioritaskan gaya rendering awal', 'menghapus JavaScript', 'mengganti CDN', 'membuat halaman statis'],
      ['Progressive enhancement berarti …', 'fungsi inti tetap bekerja lalu fitur ditambahkan', 'hanya browser terbaru', 'JavaScript wajib konten', 'CSS dihapus'],
      ['Elemen source pada picture digunakan untuk …', 'memilih gambar berdasarkan media atau format', 'mengganti teks', 'membuat navigasi', 'menjalankan skrip'],
    ],
    coding: [
      ['Memoization berguna untuk …', 'menyimpan hasil perhitungan agar tidak diulang', 'menambah semua array', 'menghapus cache browser', 'async menjadi sync'],
      ['Generator function ditandai dengan …', 'function*', 'async function', '=> function', 'static function'],
      ['Dokumentasi JSDoc membantu …', 'mengklarifikasi parameter dan nilai kembalian', 'mengompilasi CSS', 'mengganti database', 'menonaktifkan error'],
      ['Promise.allSettled dipilih ketika …', 'hasil sukses maupun gagal perlu diperiksa', 'satu gagal menghentikan semua', 'array diurutkan', 'promise berurutan'],
      ['Uji fungsi pemrosesan data harus mencakup …', 'input kosong dan nilai tidak valid', 'hanya input bahagia', 'hanya tampilan', 'ukuran kode'],
    ],
    word: [
      ['Field code IF dalam Word digunakan untuk …', 'menampilkan teks berdasarkan kondisi field', 'menjalankan JavaScript', 'membuat pivot', 'menghapus halaman'],
      ['Custom XML mapping berkaitan dengan …', 'pengikatan data terstruktur ke content control', 'pengaturan kertas', 'margin', 'nomor halaman'],
      ['Template mudah dirawat mengandalkan …', 'styles dan struktur konsisten', 'format manual tiap paragraf', 'text box semua isi', 'tabel seluruh layout'],
      ['Document Inspector membantu …', 'menemukan metadata tersembunyi sebelum dibagikan', 'menghitung Excel', 'mengganti teks', 'membuat daftar isi'],
      ['Sumber sitasi lintas dokumen paling stabil adalah …', 'bookmark atau caption yang dirujuk silang', 'nomor halaman manual', 'posisi teks di layar', 'warna highlight'],
    ],
  },
  7: {
    excel: [
      ['Relasi pada Data Model Excel harus …', 'memiliki kunci sesuai dan arah relasi disengaja', 'menghubungkan semua teks', 'menghapus tabel sumber', 'mengganti nilai menjadi angka'],
      ['Operator # pada dynamic array merujuk ke …', 'seluruh hasil spill dari rumus', 'sel header', 'rentang tersembunyi', 'komentar formula'],
      ['Tata kelola workbook lintas tim mencakup …', 'kepemilikan, versi, validasi, dan dokumentasi asumsi', 'penghapusan history', 'satu password bersama', 'format berbeda pengguna'],
      ['Analisis sensitivitas skenario eksekutif sebaiknya …', 'menunjukkan dampak perubahan asumsi kunci', 'hanya angka terbaik', 'menyembunyikan sumber', 'mengabaikan risiko'],
      ['Strategi refresh data eksternal andal mencakup …', 'jadwal, validasi hasil, dan prosedur pemulihan', 'refresh tanpa catatan', 'menonaktifkan koneksi', 'mengganti sumber tanpa verifikasi'],
    ],
    web: [
      ['Design tokens berfungsi sebagai …', 'sumber terpusat keputusan desain lintas platform', 'pengganti HTML', 'daftar breakpoint halaman', 'sandbox produksi'],
      ['Uji forced-colors penting untuk …', 'memastikan informasi dan fokus terbaca pada mode warna sistem', 'menghapus border', 'mengganti font', 'menonaktifkan keyboard'],
      ['Tata kelola komponen frontend mencakup …', 'kepemilikan, kontrak API, dokumentasi, dan migrasi', 'menyalin kode tanpa versi', 'menghapus pengujian', 'satu komponen semua fitur'],
      ['Core Web Vitals yang mengukur responsivitas visual adalah …', 'Largest Contentful Paint (LCP)', 'Total Blocking Time (TBT)', 'Time to First Byte (TTFB)', 'Cumulative Layout Shift (CLS)'],
      ['Strategi media berkelanjutan sebaiknya …', 'ukuran dan format sesuai kebutuhan serta lazy loading tepat', 'resolusi penuh semua perangkat', 'menghapus alt', 'mencegah caching'],
    ],
    coding: [
      ['Dependency injection membantu …', 'memisahkan pembuatan dependensi dari logika bisnis', 'menyembunyikan error', 'menggabungkan modul', 'menghapus pengujian'],
      ['Operasi idempoten berarti …', 'pengulangan tidak menimbulkan efek ganda yang tidak diinginkan', 'selalu lambat', 'semua request POST', 'tanpa respons'],
      ['Observability memadai mencakup …', 'log, metrik, dan trace dengan konteks', 'error generik', 'password pengguna', 'payload sensitif'],
      ['Validasi input pada batas sistem harus …', 'menolak data invalid dan membatasi kebocoran informasi', 'mempercayai klien', 'menampilkan query', 'menyimpan sensitif di log'],
      ['Backpressure digunakan untuk …', 'mengatur laju agar konsumen tidak kelebihan beban', 'mempercepat transformasi', 'menghapus antrean', 'mengabaikan kegagalan'],
    ],
    word: [
      ['Tata kelola template perusahaan mencakup …', 'pemilik, versi, panduan, dan persetujuan', 'format bebas', 'penghapusan styles', 'satu salinan tanpa kontrol'],
      ['Audit field sebelum publikasi sebaiknya …', 'memeriksa referensi rusak dan hasil tidak lengkap', 'menghapus caption', 'heading menjadi teks biasa', 'menonaktifkan pembaruan'],
      ['Skema content control baik memastikan …', 'tipe data, label, dan aturan pengisian konsisten', 'isi bebas', 'dokumen berbeda', 'tabel tanpa header'],
      ['Ekspor PDF aksesibel memerlukan …', 'heading, urutan baca, alt, dan tag benar', 'gambar seluruh halaman', 'font sekecil mungkin', 'metadata bahasa dihapus'],
      ['Kolaborasi versi dokumen aman mencakup …', 'versi terkontrol, ruang lingkup perubahan, dan jejak persetujuan', 'revisi tanpa penulis', 'timpaan tanpa catatan', 'komentar dihapus'],
    ],
  },
};

function buildTrackQuestions(tier: TierLevel, track: ExamTrack, specs: readonly QuestionSpec[]): ExamQuestion[] {
  const trackIndex = EXAM_TRACKS.indexOf(track);
  return specs.map(([question, correct, wrongA, wrongB, wrongC], questionIndex) => {
    const optionTexts = [wrongA, wrongB, wrongC];
    optionTexts.splice((tier + questionIndex + trackIndex) % 4, 0, correct);
    return {
      id: `exam-t${tier}-${track}-${questionIndex + 1}`,
      question,
      options: optionTexts.map((text, optionIndex) => ({
        id: String.fromCharCode(97 + optionIndex),
        text,
        isCorrect: text === correct,
      })),
    };
  });
}

function buildQuestions(): Record<TierLevel, Record<ExamTrack, ExamQuestion[]>> {
  const result = {} as Record<TierLevel, Record<ExamTrack, ExamQuestion[]>>;
  for (const tier of [1, 2, 3, 4, 5, 6, 7] as TierLevel[]) {
    result[tier] = {} as Record<ExamTrack, ExamQuestion[]>;
    for (const track of EXAM_TRACKS) {
      result[tier][track] = buildTrackQuestions(tier, track, QUESTION_BANKS[tier][track]);
    }
  }
  return result;
}

/** Tier-aware theory questions: [tier][track]. */
export const EXAM_QUESTIONS = buildQuestions();

export function getExamQuestions(tier: TierLevel, track: ExamTrack): ExamQuestion[] {
  return EXAM_QUESTIONS[tier][track];
}

export function scoreExamAnswers(tier: TierLevel, track: ExamTrack, answers: readonly ExamAnswer[]): number | null {
  const questions = getExamQuestions(tier, track);
  if (questions.length === 0 || answers.length !== questions.length) return null;
  const valid = answers.every((answer, index) => {
    const question = questions[index];
    return question.id === answer.questionId && question.options.some((option) => option.id === answer.optionId);
  });
  if (!valid) return null;
  const correct = answers.reduce((total, answer, index) => {
    const question = questions[index];
    return total + Number(question.options.find((option) => option.id === answer.optionId)?.isCorrect === true);
  }, 0);
  return Math.round((correct / questions.length) * 100);
}
