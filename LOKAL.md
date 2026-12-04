# Photobooth PHP: catatan jalan lokal (Windows)

- Nyalakan: `01-automation-works\00-start\PHOTOBOOTH-PHP.cmd` -> kios http://127.0.0.1:8800 , admin http://127.0.0.1:8800/admin-lokal
- Database lokal: MySQL Herd, database `photobooth_local` (root tanpa sandi, hanya 127.0.0.1). Konfigurasi: `config/.env` (tidak masuk git).
- Router lokal: `dev-router.php` (pengganti .htaccess untuk `php -S`).
- Frame dari Studio: `php tools/import-studio-frames.php` (mengimpor semua frame "Kios 9x16", saat ini 250 frame, 10 gaya dari 01-output/lumabooth-custom/studio; kunci = gaya__merek__acara).
- Frame boleh punya 2-6 lubang foto; jumlah foto di kamera mengikuti jumlah lubang. Gambar akhir diekspor 2160x3840 (9:16).
- Admin > Frame: filter gaya/merek/acara, centang yang tayang di kios, simpan; kartu "Cetak Otomatis": printer, kertas, salinan, tata letak (1 foto, A5 dibagi 3, A4 dibagi 6, 4x6 isi 2).
- Cetak: `tools/print.ps1` (Windows, printer mana pun); log `data/print.log`.
- Perubahan di atas belum di-commit ke git dan tidak di-push.

## Rasio kertas, simulasi cetak, Studio Desain (2026-12-04)
- Kios mengikuti rasio frame (9:16, A4/A5 1:1,414, strip 1/3 A5, 4x6): `--frame-ar` di CSS, kanvas kamera/editor memakai rasio asli frame.
- Impor frame rasio kertas: `php tools/import-studio-frames.php` (format Kios A4-A5, Kios Strip, Kios 4x6; kunci berakhiran `__a4a5`, `__strip`, `__4x6`). Admin > Frame punya filter "rasio".
- Cetak `print.ps1`: layout otomatis (default) memilih jumlah salinan dan orientasi kertas yang paling penuh (strip di A5 = 3x1 landscape, frame A5 di A5 = 1 salinan). Batasi salinan: `-Max 2`; paksa: `-Cols 2 -Rows 1`.
- SIMULASI tanpa printer: `print.ps1 -File x.png -Paper A5 -Preview hasil.png` menggambar lembar persis seperti yang dikirim ke printer (ukuran kertas, orientasi, tata letak, garis potong). Hasil uji: 01-output/_test/sim-*.png.
- Studio Desain: http://127.0.0.1:8800/studio/studio.html (tautan di Admin > Frame). Ubah teks, pilih gaya/acara/merek/rasio, centang "Atur jendela foto sendiri" lalu seret kotak kuning; Simpan = langsung tayang di kios. File studio = hard link ke 00-engine/vixv-booth-studio (jangan salin; satu sumber).

## Alur kios baru (2026-12-04)
- Welcome (tetap 9:16) -> pilih jumlah foto (2/3/4, hanya yang ada framenya) -> pilih frame dengan chip kategori (acara/merek) + label -> kamera.
- Data per frame: `data/frame-meta.json` (jumlah jendela, lebar, tinggi). Diisi `tools/import-studio-frames.php` (dari template.xml) dan `api/upload-frame.php` (Studio mengirim `n`). Kartu frame di carousel memakai rasio aslinya; foto hasil tidak di-crop.
- Studio: pilih "Jumlah foto per frame" 2/3/4 (jendela disusun ulang otomatis di area yang sama, teks keterangan foto dihilangkan; polaroid belum). Batch bisa per jumlah foto.
- Kunci frame 2/4 foto: `gaya__merek__acara-2foto|-4foto[__a4a5|strip|4x6]`.

## Kontrol sensor tangan (opsional, 2026-12-04)
- Untuk TV tanpa layar sentuh. Aktifkan: Admin > Frame > kartu "Kontrol Sensor Tangan" > centang > Simpan, lalu muat ulang kios. Setting `hand_control` (default mati; bila mati kios persis seperti biasa, tidak ada berkas tambahan yang dimuat).
- Kode: `public/assets/js/handnav.js` + `css/handnav.css`; pustaka lokal `public/assets/vendor/human/` (Human v2.7.2 dari repo dotkaio/human-detection klon di `_ref/`, 11 MB: model handtrack + handlandmark-full, jalan offline, ~15 fps, gambar 320 px). Memakai video kamera kios yang sama (welcome / kamera foto); di layar tanpa video membuka satu stream kecil sementara.
- Gestur: telunjuk = kursor; tahan di tombol 1 dtk (cincin penuh) = klik; cubit jempol+telunjuk = klik (cubit lalu seret kiri/kanan = geser frame); sapu telapak terbuka kiri/kanan = geser frame; telapak terbuka 1 dtk di welcome = mulai; kepalan 1 dtk = kembali/tutup. Panel petunjuk kiri-bawah menyesuaikan layar, meringkas sendiri bila sudah dipakai. Tombol diperbesar (>= 96 px di 1080 px) hanya saat aktif.
- Uji tanpa kamera: buka `/?handsim=1` lalu di konsol `__handnavPose('point'|'pinch'|'palm'|'fist', x, y)` (x,y 0..1 posisi telunjuk di layar), dipanggil ~15x/dtk.
- KEJUJURAN: lolos uji simulasi (welcome, jumlah foto, carousel, kamera->kembali, editor) dan model terbukti memuat serta menghasilkan 21 titik pada foto uji, tetapi BELUM diuji dengan tangan sungguhan, kamera asli, atau TV asli. Ambang gestur (jari lurus, cubit, sapu) mungkin perlu disetel; di PC tanpa GPU deteksi bisa lambat.
- Perbaikan ikutan: kolom `plus.content` diubah TEXT -> MEDIUMTEXT (schema juga), karena simpan pengaturan gagal "Data too long" sejak 600+ frame diimpor.

## Dua mode, jendela 16:9 (2026-12-04, revisi)
- Hanya 2 rasio frame: **Cetak** (A4/A5, 1:1,414; kunci berakhiran `__a4a5`) dan **Sosmed** (9:16). Strip dan 4x6 dihapus.
- Semua jendela foto frame kios = 16:9 (sesuai kamera landscape); Studio menyusun otomatis: tumpuk, 1 besar + baris kecil, atau 2x2, dipilih yang area fotonya terluas.
- Kios: welcome -> pilih mode (Cetak / Sosial Media, hanya bila keduanya ada) -> jumlah foto -> frame + kategori.
- Cetak otomatis: frame A4/A5 = 1 salinan penuh; frame 9:16 di A5 = 3 salinan kiri-tengah-kanan (70x124 mm, dipotong) atau pilih 1/2 salinan di Admin. Uji tanpa printer: `tools/print.ps1 -File x.png -Paper A5 -Preview hasil.png`. Bug layout paksa (-Cols/-Rows) sudah diperbaiki.
- Studio saat batch memakai MessageChannel (bukan setTimeout) agar tidak melambat saat tab di latar.
