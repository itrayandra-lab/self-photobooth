// Isi teks, palet, dan ukuran. Semua teks dapat diubah di halaman Studio sebelum dibuat.
// shortcut: font merek memakai font terpasang yang paling mirip (bukan font asli situs), ganti di BRANDS bila berkas font asli tersedia.
const FORMATS = {
  kios: { name: 'Kios 9x16', label: 'Kios Sosmed: 9:16 (post langsung ke media sosial)', w: 2160, h: 3840, grid: null, kios: true },
  kiosa5: { name: 'Kios A4-A5', label: 'Kios Cetak: rasio kertas A4/A5 (1:1,414)', w: 1748, h: 2480, grid: null, kios: true },
  a4: { name: 'A4', label: 'A4 (21 × 29,7 cm)', w: 2480, h: 3508, grid: null },
  a5: { name: 'A5', label: 'A5 (14,8 × 21 cm)', w: 1748, h: 2480, grid: null },
  a5x3: { name: 'A5 3 strip', label: 'A5 dipotong 3 strip (7 × 14,8 cm)', w: 2480, h: 1748, grid: [3, 1] },
  a4x6: { name: 'A4 6 strip', label: 'A4 dipotong 6 strip (7 × 14,8 cm)', w: 2480, h: 3508, grid: [3, 2] },
  p4x6: { name: '4x6', label: '4 × 6 inci (10 × 15 cm)', w: 1200, h: 1800, grid: null },
  p2x6: { name: '2x6 strip', label: '2 × 6 inci, 2 strip di kertas 4 × 6', w: 1200, h: 1800, grid: [2, 1] },
};

const PALETTES = {
  koran: { paper: '#eee5d0', ink: '#1b1a17', accent: '#1b1a17', age: 1 },
  koranMerah: { paper: '#f2ece0', ink: '#1d1b18', accent: '#b3202a', age: .6 },
  hitamPutih: { paper: '#f7f5f0', ink: '#111111', accent: '#111111', age: .2 },
  kraft: { paper: '#d9c3a0', ink: '#3b2a1a', accent: '#a4452c', age: .8 },
  film: { paper: '#141210', ink: '#f2a33a', accent: '#f2a33a', age: 0 },
  majalah: { paper: '#ffffff', ink: '#111111', accent: '#e6007e', age: 0 },
  editorial: { paper: '#faf7f2', ink: '#161616', accent: '#8a6d3b', age: .1 },
  lunaray: { paper: '#f7f1ec', ink: '#1c2b45', accent: '#c97768', age: .3 },
  labcos: { paper: '#f4fafb', ink: '#232323', accent: '#038a96', age: .15 },
  dermond: { paper: '#eef2f7', ink: '#0f172a', accent: '#3b82f6', age: .1 },
  beautylatory: { paper: '#f6efe9', ink: '#1a1a1a', accent: '#b76e79', age: .3 },
  cantik: { paper: '#fbf3f6', ink: '#2d1a24', accent: '#b84d7a', age: .15 },
  lebaran: { paper: '#f3ead2', ink: '#14392b', accent: '#b08a1f', age: .6 },
  natal: { paper: '#f3eee6', ink: '#1c3a2a', accent: '#a3202b', age: .5 },
};

// merek: nama koran, motto, palet. Isi dari situs resmi (diambil 2026-12-04).
const BRANDS = {
  none: { label: 'Tanpa merek (umum)' },
  lunaray: { label: 'Lunaray', pal: 'lunaray', mast: 'THE LUNARAY DAILY', motto: '"Science in Beauty, Beauty in Reality"', footer: 'Lunaray · Maklon kosmetik · Margaasih, Kabupaten Bandung · CPKB Kelas A', place: 'Bandung', mastFace: 'gar', fact: 'Lunaray adalah pabrik maklon kosmetik di Margaasih, Kabupaten Bandung, dengan layanan White Label, OEM/ODM, formulasi custom, BPOM, halal, dan produksi CPKB Kelas A untuk brand se-Indonesia.' },
  labcos: { label: 'Labcos', pal: 'labcos', mast: 'LABCOS LAB REPORT', motto: '"Formulasi aman, standar laboratorium global"', footer: 'Labcos · Mitra pengembangan dan pengujian produk kosmetik serta perawatan pribadi', place: 'Indonesia', mastFace: 'src', fact: 'Labcos hadir sebagai mitra terpercaya dalam pengembangan dan pengujian produk kosmetik serta perawatan pribadi, dengan formulasi aman berstandar laboratorium global.' },
  dermond: { label: 'Dermond', pal: 'dermond', mast: "DERMOND MEN'S JOURNAL", motto: '"Premium intimate care for men"', footer: "Dermond · Men's Intimate Care", place: 'Indonesia', mastFace: 'myr', fact: "Dermond adalah merek premium perawatan area intim pria yang dirancang untuk kebersihan, kesegaran, dan rasa percaya diri sehari-hari." },
  beautylatory: { label: 'Beautylatory', pal: 'beautylatory', mast: 'THE BEAUTYLATORY GAZETTE', motto: '"Kelola produk kecantikan, lebih rapi dan lebih cepat"', footer: 'Beautylatory · Beauty Product Management System', place: 'Indonesia', mastFace: 'traj', fact: 'Beautylatory adalah sistem manajemen produk kecantikan yang merapikan data produk dan optimasi SEO dalam satu tempat.' },
  cantik: { label: 'Cantik.AI', pal: 'cantik', mast: 'CANTIK.AI TIMES', motto: '"Bukan tools. Ini tim AI yang bekerja untuk bisnis kosmetikmu"', footer: 'Cantik.AI · Platform AI Industri Kecantikan Indonesia', place: 'Indonesia', mastFace: 'src', fact: 'Cantik.AI adalah platform AI untuk industri kecantikan Indonesia: tim AI yang tak pernah tidur membantu membangun dan mengembangkan bisnis kosmetik.' },
};

// acara: judul, teks artikel, keterangan foto. {nama} {umur} {merek} {fakta} diganti otomatis.
const EVENTS = {
  'ulang-tahun': { label: 'Ulang Tahun', illus: 'birthday', pal: 'koranMerah', mast: 'THE BIRTHDAY TIMES', head: '{nama} GENAP {umur} TAHUN!', sub: 'Kue manis, balon warna-warni, dan tawa yang tak berhenti sepanjang hari',
    caps: ['Detik-detik tiup lilin yang ditunggu semua orang', 'Sahabat dan keluarga berkumpul lengkap', 'Satu foto lagi untuk disimpan seumur hidup'], motto: '"Satu tahun lebih bijak, seribu tawa lebih bahagia"', footer: 'Edisi khusus ulang tahun · Simpan baik-baik sebagai kenangan',
    art: ['Suasana hangat menyelimuti pesta ulang tahun {nama} yang ke-{umur}. Sejak tamu pertama tiba, ruangan sudah dipenuhi balon, tawa, dan ucapan selamat dari mereka yang paling dekat.', 'Puncak acara terjadi saat kue ulang tahun dibawa masuk. Lilin dinyalakan, lagu dinyanyikan bersama, dan sebuah permintaan diucapkan diam-diam sebelum api dipadamkan dengan satu tiupan.', 'Saksi mata menyebut pesta ini sebagai salah satu yang paling hangat tahun ini. Foto-foto yang diambil hari ini diyakini akan dibuka lagi bertahun-tahun kemudian, sambil tersenyum.', 'Panitia menyampaikan terima kasih kepada seluruh tamu yang telah hadir dan meramaikan. Tahun depan, kabarnya, pesta akan lebih besar lagi.'] },
  'kunjungan-pabrik': { label: 'Kunjungan Pabrik', illus: 'factory', pal: 'hitamPutih', mast: 'THE FACTORY GAZETTE', head: 'PABRIK BUKA PINTU UNTUK TAMU', sub: 'Menyaksikan langsung proses produksi dari balik kaca laboratorium',
    caps: ['Rombongan tamu mengenakan perlengkapan steril', 'Penjelasan proses produksi langsung dari ahlinya', 'Foto bersama di depan fasilitas produksi'], motto: '"Kualitas dimulai dari proses yang bisa dilihat"', footer: '{merek} · Kunjungan pabrik · Terima kasih telah berkunjung',
    art: ['Rombongan tamu disambut hangat saat tiba di area pabrik. Sebelum masuk, setiap peserta mengenakan perlengkapan higienis sebagai bagian dari standar produksi yang dijaga ketat.', 'Dalam kunjungan ini, tamu diajak berkeliling melihat alur kerja dari ruang formulasi, area pengisian, hingga pengemasan. Tim produksi menjelaskan setiap tahap dengan sabar dan terbuka.', '{fakta}', 'Kunjungan ditutup dengan sesi tanya jawab dan foto bersama. Banyak tamu mengaku pulang dengan pemahaman baru tentang apa yang terjadi di balik satu botol produk.'] },
  'idul-fitri': { label: 'Idul Fitri', illus: 'lebaran', pal: 'lebaran', mast: 'WARTA LEBARAN', head: 'MINAL AIDIN WAL FAIZIN', sub: 'Kembali ke fitri, saling memaafkan, dan berkumpul bersama keluarga',
    caps: ['Berkumpul dengan pakaian terbaik di hari kemenangan', 'Saling bermaafan, hati kembali bersih', 'Foto keluarga tahunan yang selalu dinanti'], motto: '"Taqabbalallahu minna wa minkum"', footer: 'Selamat Hari Raya Idul Fitri · Mohon maaf lahir dan batin',
    art: ['Takbir berkumandang dan hari kemenangan pun tiba. Keluarga besar berkumpul, rumah dipenuhi aroma opor dan ketupat, dan anak-anak sibuk menghitung amplop yang diterima.', 'Di setiap pintu terdengar ucapan yang sama: mohon maaf lahir dan batin. Salam, peluk, dan senyum menjadi bahasa yang dipahami semua orang pada hari ini.', 'Sejumlah warga mengaku tradisi foto bersama menjadi bagian paling ditunggu. Satu bingkai, satu keluarga, satu tahun lagi yang berhasil dilewati bersama.', 'Selamat Hari Raya Idul Fitri. Semoga amal ibadah diterima dan kita semua dipertemukan kembali di tahun yang lebih baik.'] },
  wedding: { label: 'Pernikahan', illus: 'wedding', pal: 'hitamPutih', mast: 'THE WEDDING POST', head: '{nama} RESMI MENIKAH', sub: 'Dua keluarga bersatu dalam hari bahagia yang dipenuhi doa dan tawa',
    caps: ['Pasangan pengantin menyambut para tamu', 'Keluarga besar berfoto di pelaminan', 'Sahabat ikut merayakan hari bahagia'], motto: '"Dan mereka hidup bahagia, selamanya"', footer: 'Edisi khusus pernikahan · Terima kasih atas doa dan kehadiran Anda',
    art: ['Akad berlangsung khidmat dan penuh haru. Kedua mempelai mengucap janji di hadapan keluarga dan sahabat, disambut doa dan tepuk tangan seluruh tamu yang hadir.', 'Resepsi berlangsung meriah. Hidangan lezat, musik yang merdu, dan sapaan hangat dari kerabat jauh membuat suasana terasa seperti reuni besar yang bahagia.', 'Menurut panitia, momen foto bersama menjadi favorit para tamu. Setiap bingkai merekam senyum yang tulus dan harapan baik untuk masa depan kedua mempelai.', 'Kedua keluarga mengucapkan terima kasih kepada seluruh tamu yang telah memberi doa dan restu pada hari istimewa ini.'] },
  wisuda: { label: 'Wisuda', illus: 'graduation', pal: 'koran', mast: 'THE GRADUATE DAILY', head: 'RESMI LULUS: {nama} SANG WISUDAWAN', sub: 'Toga dilempar, topi melayang, dan masa depan menanti di depan mata',
    caps: ['Pelemparan topi toga di akhir upacara', 'Bersama keluarga yang setia mendampingi', 'Sahabat seperjuangan berfoto bersama'], motto: '"Akhir dari satu perjalanan, awal dari seribu lainnya"', footer: 'Edisi khusus wisuda · Selamat dan sukses selalu',
    art: ['Upacara wisuda berlangsung khidmat. Nama demi nama dipanggil, dan satu per satu lulusan melangkah ke panggung dengan senyum yang menyimpan banyak cerita perjuangan.', 'Di antara kursi penonton, orang tua menahan haru. Bertahun-tahun doa dan dukungan akhirnya berbuah pada satu momen yang tidak akan terlupakan.', 'Usai upacara, halaman kampus berubah menjadi lautan toga. Foto bersama, bunga, dan pelukan hangat menjadi penutup hari yang sempurna.', 'Selamat kepada seluruh wisudawan. Dunia kerja dan segala kesempatan baru kini menunggu.'] },
  'akhir-tahun': { label: 'Natal & Tahun Baru', illus: 'holiday', pal: 'natal', mast: 'THE HOLIDAY HERALD', head: 'SELAMAT NATAL DAN TAHUN BARU', sub: 'Hangatnya kebersamaan menutup tahun dan menyambut harapan baru',
    caps: ['Berkumpul di sekitar pohon yang berhias', 'Tukar kado dan tukar cerita', 'Menyambut tahun baru dengan senyum'], motto: '"Damai di bumi, sukacita di hati"', footer: 'Edisi liburan akhir tahun · Selamat Natal dan Tahun Baru',
    art: ['Lampu-lampu kecil menyala dan lagu-lagu hangat mengisi udara. Keluarga dan sahabat berkumpul menutup tahun dengan syukur atas segala yang telah dilalui bersama.', 'Kado-kado berpindah tangan dan cerita-cerita lama kembali diulang dengan tawa yang sama. Tidak ada yang lebih berharga daripada kebersamaan di malam seperti ini.', 'Menjelang pergantian tahun, banyak yang menuliskan harapan baru. Semoga tahun depan membawa lebih banyak kesehatan, rezeki, dan kebahagiaan untuk semua.', 'Selamat Natal dan Tahun Baru dari kami semua.'] },
  'peluncuran-produk': { label: 'Peluncuran Produk', illus: 'launch', pal: 'koranMerah', mast: 'THE LAUNCH TIMES', head: '{merek} LUNCURKAN PRODUK BARU', sub: 'Hari yang ditunggu tiba: produk terbaru resmi diperkenalkan kepada publik',
    caps: ['Momen pembukaan tirai produk baru', 'Tim di balik layar berdiri bangga', 'Tamu undangan mencoba langsung'], motto: '"Hal baru yang layak dinanti"', footer: '{merek} · Edisi peluncuran · Terima kasih atas dukungan Anda',
    art: ['Tirai dibuka, lampu menyorot, dan produk terbaru resmi diperkenalkan di hadapan tamu undangan. Tepuk tangan membahana saat nama produk diumumkan.', 'Di balik peluncuran ini ada berbulan-bulan riset, uji coba, dan kerja keras tim yang tak kenal lelah. Hari ini, semua itu akhirnya sampai ke tangan pelanggan.', '{fakta}', 'Para tamu diajak mencoba produk secara langsung dan mengabadikan momen di sudut foto yang telah disiapkan panitia.'] },
  gathering: { label: 'Gathering Kantor', illus: 'team', pal: 'hitamPutih', mast: 'THE TEAM CHRONICLE', head: 'TIM {merek} KUMPUL BERSAMA', sub: 'Dari rapat ke tawa: sehari penuh kebersamaan yang memperkuat tim',
    caps: ['Seluruh tim berkumpul untuk pertama kalinya', 'Permainan seru mencairkan suasana', 'Foto tim yang akan dipajang di dinding kantor'], motto: '"Sendiri kita cepat, bersama kita jauh"', footer: '{merek} · Gathering tim · Terima kasih semua yang hadir',
    art: ['Seluruh anggota tim hadir dalam acara kebersamaan tahun ini. Suasana cair sejak awal, dengan sapaan hangat dari rekan lintas divisi yang jarang bertemu.', 'Rangkaian permainan dan sesi berbagi cerita menjadi bagian paling meriah. Tawa terdengar dari ujung ruangan, dan persaingan kecil antar kelompok membuat suasana semakin hidup.', '{fakta}', 'Acara ditutup dengan sesi foto bersama. Hasilnya, menurut panitia, akan dipajang agar semua orang ingat betapa kompaknya tim ini.'] },
};

const ILLUS_LABEL = { factory: 'Pabrik', birthday: 'Ulang tahun', lebaran: 'Idul Fitri', wedding: 'Pernikahan', graduation: 'Wisuda', holiday: 'Akhir tahun', launch: 'Peluncuran', team: 'Tim' };

// paragraf pengisi (dipakai bila artikel acara tidak cukup memenuhi kolom)
const FILLER = ['Menurut pengamatan wartawan kami di lokasi, suasana berlangsung tertib dan penuh keakraban sejak awal hingga akhir. Banyak peserta mengaku tidak menyangka acara ini akan semeriah itu.', 'Seorang peserta yang ditemui seusai acara mengatakan bahwa kebersamaan seperti ini jarang sekali terjadi. "Rasanya waktu berjalan cepat sekali," ujarnya sambil tersenyum lebar.', 'Panitia memastikan seluruh rangkaian acara berjalan sesuai rencana. Dokumentasi berupa foto dan video dikumpulkan untuk dibagikan kepada para peserta dalam beberapa hari ke depan.', 'Bagi yang belum sempat berfoto, sudut foto masih dibuka sampai acara berakhir. Redaksi menyarankan agar tidak melewatkan kesempatan terakhir ini sebelum antrean memanjang.', 'Cuaca hari ini dilaporkan cerah dan mendukung, dengan suasana hati para tamu berada pada tingkat yang sangat ceria. Redaksi memperkirakan senyum akan bertahan sampai larut malam.'];
