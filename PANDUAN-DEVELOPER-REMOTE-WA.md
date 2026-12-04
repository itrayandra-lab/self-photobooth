# Panduan developer: HP remote + WhatsApp otomatis (photobooth-php)

Untuk developer yang memasang di server. Tidak ada rahasia di berkas ini.

## Gambaran alur
1. Layar awal kios menampilkan QR (di dalam bingkai kamera, kiri bawah). Isinya `<alamat booth>/remote.html?t=<token>`.
2. Tamu memindai, HP jadi remote (mulai, jumlah foto, geser frame, jepret, simpan).
3. Di akhir tamu menekan **Kirim foto ke WhatsApp**: WhatsApp terbuka ke nomor booth dengan teks `FOTO <kode>`; tamu menekan kirim.
4. WAHA menerima pesan, memanggil webhook `/api/wa-webhook.php`; server menyimpan nomor pengirim ke tabel `photos.whatsapp_number` (database marketing) dan membalas dengan foto.
5. Tombol **Selesai** mengembalikan kios ke awal dan membuat QR/sesi baru; sesi HP lama dihapus.

## Yang harus disiapkan di server
1. **PHP + MySQL** seperti biasa; folder `data/remote/` harus bisa ditulis oleh PHP (sesi remote, hapus otomatis > 3 jam).
2. **`config/.env`**:
   - `WAHA_API_URL=https://<waha server>/api`
   - `WAHA_API_KEY=<kunci>`
   - `WAHA_SESSION=default` (nama sesi WAHA yang tersambung ke nomor booth)
3. **Alamat booth harus bisa dijangkau HP tamu** (WiFi yang sama atau domain publik).
   - Jalankan server di semua antarmuka (lokal: `php -S 0.0.0.0:8800 ...`) dan izinkan port di firewall.
   - QR memakai alamat yang dibuka di kios; bila kios dibuka lewat `localhost`, QR otomatis memakai IP LAN (`api/remote.php?a=ip`). Di server nyata buka kios lewat alamat yang sebenarnya (atau isi `base_url` di admin).
4. **Webhook WAHA** (wajib agar nomor tamu tercatat): di sesi WAHA tambahkan webhook
   - URL: `https://<alamat booth>/api/wa-webhook.php`
   - Event: `message`
   - **Alamat itu harus bisa dijangkau dari server WAHA.** WAHA di internet tidak bisa memanggil `localhost` atau IP LAN kantor. Pakai domain publik atau tunnel.
   - WAHA di Docker pada komputer yang sama: pakai `http://host.docker.internal:8800/api/wa-webhook.php`.
5. **Nomor booth**: otomatis diambil dari akun yang tersambung di sesi WAHA. Bisa dipaksa lewat setting `wa_booth_number` (hanya angka, format `62812...`).

## Catatan penting
- Bila ada bot lain (mis. chatbot n8n) yang membalas semua pesan di nomor yang sama, abaikan pesan yang diawali `FOTO ` agar tamu tidak dibalas dua kali.
- Jika nomor booth tidak terbaca (WAHA mati), HP memakai cadangan: tamu mengetik nomornya lalu foto dikirim lewat `api/send-whatsapp.php`.
- Pesan dari akun `@lid` memakai nomor asli dari data mentah WAHA bila ada; bila tidak ada, pesan diabaikan.

## Berkas yang terlibat
- `public/api/remote.php`: sesi remote (new/state/poll/get/cmd/end/ip/wa)
- `public/api/wa-webhook.php`: penerima pesan WAHA
- `public/remote.html`: tampilan HP
- `public/assets/js/remote.js`: sisi kios (QR, menjalankan perintah dari HP)
- `public/api/send-whatsapp.php`, `lib/waha.php`: kirim foto lewat WAHA (sudah ada)

## Uji cepat
1. Buka kios, scan QR dengan HP (satu WiFi). Tombol di HP harus menggerakkan kios.
2. Selesaikan sesi sampai layar akhir, tekan Kirim foto ke WhatsApp, kirim pesan.
3. Cek: foto masuk WhatsApp tamu, dan admin menampilkan nomor di foto itu.
