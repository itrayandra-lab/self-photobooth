# Photo Booth PHP - Labcos ICI 2026

Konversi dari Next.js ke PHP Native. Site ini dilayani melalui Herd di `C:\Users\hp 745\Herd\photobooth-ici`.

## Struktur Folder

```
photobooth-ici/          (root = project root)
├── public/              (document root / web root)
│   ├── index.php        → /
│   ├── admin.php        → /admin
│   ├── .htaccess        → Apache rewrite rules
│   ├── api/
│   │   ├── upload.php
│   │   ├── photos.php
│   │   ├── photo.php
│   │   ├── send-whatsapp.php
│   │   └── download.php
│   ├── assets/
│   │   ├── css/
│   │   ├── js/
│   │   ├── img/
│   │   └── frames/
│   └── uploads/          (user uploaded photo strips)
│
├── lib/                 (outside web root - secure)
│   ├── config.php
│   ├── db.php
│   ├── store.php
│   ├── image.php
│   └── waha.php
│
├── config/              (outside web root - secure)
│   ├── .env             ← Konfigurasi environment
│   └── schema.sql       ← MySQL schema
│
└── data/                (outside web root - secure)
    └── photos.json       (JSON fallback storage)
```

## Setup

### 1. Environment Config

Salin template lalu isi nilainya:

```bash
cp config/.env.example config/.env
```

Variabel yang **WAJIB** diisi:

| Nama | Contoh | Catatan |
|------|--------|---------|
| `DB_HOST` | `localhost` (di server) / `127.0.0.1` | Dari dalam webserver pakai `localhost`, BUKAN `srv*.hstgr.io` |
| `DB_DATABASE` | `u237530081_photoboothDb` | Nama DB dari Hostinger panel |
| `DB_USERNAME` | `u237530081_photoboothUsr` | |
| `DB_PASSWORD` | `@R4y4ndr4.` | |
| `BASE_URL` | `https://photobooth.rayandra.com` | Tanpa trailing slash |
| `ADMIN_PATH` | `manajemen/k7x2qp9z/edit` | **WAJIB** — alamat rahasia admin (tanpa password; kosong = admin nonaktif) |

Project menerima **dua gaya** nama variabel:
- **Laravel-style**: `DB_HOST`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`
- **PHP-style**: `DATABASE_HOST`, `DATABASE_NAME`, `DATABASE_USER`, `DATABASE_PASSWORD`

Laravel-style lebih diutamakan kalau keduanya ada. Pilih salah satu, jangan campur.

### 2. Database MySQL

Tidak perlu import schema manual — tabel dibuat otomatis saat aplikasi pertama konek
(`lib/db.php` → `initSchema()`). Cukup pastikan database sudah ada di panel Hostinger
(Hari Minggu selanjutnya schema terbentuk).

Kalau ingin setup manual via phpMyAdmin:

```sql
source config/schema.sql;
```

### 3. Jalankan

#### Lokal (Herd / XAMPP)
Buka di browser: `http://photobooth.test` (Herd) atau `http://localhost/photobooth/public/` (XAMPP)

#### Production (Hostinger / shared hosting)

1. **Pull project** ke server via SSH/Git:
   ```bash
   cd ~
   git clone https://github.com/itrayandra-lab/photobooth-php.git photobooth
   ```

2. **Buat `config/.env`** dengan kredensial Hostinger. PENTING:
 - `DB_HOST=localhost` (BUKAN `srv*.hstgr.io` — itu hanya untuk akses eksternal seperti TablePlus)
 - `BASE_URL=https://yourdomain.com` (HTTPS wajib untuk kamera browser & WAHA)

3. **Set permission** folder uploads:
   ```bash
   chmod -R 755 public/uploads
   ```

4. **Set document root** Hostinger ke folder `public/` (kalau bisa), atau
 biarkan root di project jika `.htaccess` di root mengarahkan ke `public/`.

5. **Akses** `https://yourdomain.com` — database tables dibuat otomatis saat request pertama.

## Fitur

- Kamera browser (getUserMedia, tidak mirror)
- Countdown 3 detik + intermission 3 detik
- 2 foto per sesi
- Frame selector (Classic Frame / Old Frame)
- Photo strip 1080x1920px
- WhatsApp kirim link via WAHA API
- Admin dashboard (list, edit frame, delete)
- Dual storage: MySQL + JSON fallback

## Catatan Penting

- `lib/` dan `config/` di luar `public/` (aman dari akses web)
- Pastikan GD extension enabled di PHP
- Pastikan `public/uploads/` writable
- WAHA API butuh HTTPS di production
