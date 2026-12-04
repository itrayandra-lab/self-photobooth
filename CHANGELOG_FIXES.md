# CHANGELOG_FIXES.md

Riwayat fix bug untuk project ini. Ditulis agar sesi berikutnya tidak mengulang
kesalahan yang sama. Tambahkan entri baru di paling ATAS (terbaru → terlama).

**Status legend**: ✅ Verified · ⏳ Pending verifikasi · ❌ Regresi

---

## Fix #11 — Filter (grayscale/sepia/brightness) muncul di preview tapi hilang saat save

| Field | Detail |
|-------|--------|
| **Tanggal** | 2026-08-27 |
| **File** | `public/assets/js/editor.js`, `public/index.php` |
| **Gejala** | User pilih filter (mis. "B&W", "Retro") di phase Detail → preview canvas terlihat ter-filter dengan benar. Klik "Simpan & Lanjutkan" → fase Share → foto hasil dari WA / display preview di Share terlihat TANPA filter (kembali ke warna normal). |
| **Akar masalah** | Filter diterapkan via `canvas.style.filter = 'grayscale(100%)'` — ini CSS filter yang cuma mempengaruhi **visual display** canvas di browser. Saat `canvas.toDataURL('image/jpeg')` dipanggil (di `handleSimpan`), method itu membaca PIXEL DATA dari canvas, bukan representasi visualnya. Hasil: pixel canvas tetap warna asli, CSS filter cuma "tampak" di preview tapi tidak ter-bake ke data URL yang di-export. Plus, kalau frame di-draw setelah photos dengan `ctx.filter` masih aktif (default tidak di-reset), frame juga akan ter-filter — tapi karena default-nya `'none'` (sebelum user pilih filter), bug ini tidak selalu muncul. Bug jadi silent: hanya muncul kalau export butuh pixel yang sebenarnya ter-filter. |
| **Fix** | 1. `editor.js`: hapus `applyFilterToCanvas()` (CSS-based) sebagai metode aktif — sekarang jadi no-op untuk backward compat. <br> 2. `editor.js:drawCanvas()`: set `ctx.filter = FILTER_MAP[currentFilter]` sebelum draw photos, reset `ctx.filter = 'none'` sebelum draw frame. ctx.filter adalah sticky property yang bake filter ke pixel canvas. <br> 3. `editor.js:setFilter()`: panggil `drawCanvas()` (bukan cuma `applyFilterToCanvas()`) supaya preview update. <br> 4. `public/index.php:204-206`: bump `?v=20260821` → `?v=20260827` untuk camera.js, editor.js, main.js — browser fetch JS baru, bukan dari cache lama. |
| **Verifikasi** | ⏳ Pending — perlu test di server: <br> 1. Pilih filter B&W atau Retro di detail → klik Simpan → fase Share preview harus tetap filtered <br> 2. Hard refresh (Ctrl+Shift+R) di homepage sebelum test, supaya browser ambil JS baru |
| **Pelajaran** | ⚠️ **CSS filter ≠ Canvas filter untuk export.** `canvas.style.filter` cuma untuk display. Kalau mau filter survive `toDataURL()`, WAJIB pakai `ctx.filter` di drawing operation. <br> **⚠️ `ctx.filter` itu sticky.** Kalau di-set, applies ke SEMUA draw berikutnya sampai di-reset. Selalu reset `ctx.filter = 'none'` sebelum draw sesuatu yang tidak boleh ter-filter (mis. frame, watermark). <br> **⚠️ Cache-buster ?v=YYYYMMDD wajib di-bump tiap release.** Kalau lupa, browser pakai JS lama dan fix tidak terlihat di production walau kode sudah benar di git. |
| **Log Keyword** | `ctx.filter`, `canvas.style.filter`, `toDataURL`, `FILTER_MAP`, `sticky filter`, `?v=20260827` |

---

## Fix #10 — Tombol Simpan baru tidak muncul di server walau git pull sudah jalan

| Field | Detail |
|-------|--------|
| **Tanggal** | 2026-08-27 |
| **File** | `public/admin/index.php` |
| **Gejala** | User pull perubahan dari git (Fix #9 — tombol Simpan Nama & Handle). Lokal: tombol muncul dan berfungsi. Server: tombol tidak muncul walau `git pull` sukses dan file `admin.js` sudah update di filesystem. |
| **Akar masalah** | `public/admin/index.php` tidak punya `Cache-Control: no-store`/`Surrogate-Control`, dan `admin.js` di-load dengan cache-buster versi lama `?v=20260821`. Setelah user pull kode baru, Hostinger Varnish/LiteSpeed masih serve HTML admin yang load `admin.js?v=20260821` (yang sudah di-cache dari sebelum pull). Browser lihat URL itu → fetch dari cache lokal → JS lama yang tidak punya tombol baru → tombol tidak muncul. Plus, HTML admin sendiri juga di-cache oleh reverse proxy. |
| **Fix** | 1. Tambah `Cache-Control: no-cache, no-store, must-revalidate, max-age=0, private` + `Surrogate-Control: no-store` di paling atas `public/admin/index.php`, sebelum HTML. <br> 2. Bump `admin.js?v=20260821` → `?v=20260827` untuk force browser fetch ulang JS. Plus tambahkan komentar kenapa bump ini penting untuk diingat di masa depan. |
| **Verifikasi** | ⏳ Pending — perlu test di server: <br> 1. `git pull` di server <br> 2. **Hard refresh** browser (Ctrl+Shift+R) di halaman admin, atau buka di tab private <br> 3. Tombol "Simpan Nama & Handle" harus muncul |
| **Pelajaran** | ⚠️ **Setiap kali deploy perubahan JS/CSS, BUMP cache-buster query string.** URL `?v=YYYYMMDD` adalah release marker — naikkan setiap commit yang mengubah asset. Alternatif: pakai `?v=` + git commit hash. <br> **⚠️ Halaman admin yang load JS dinamis harus punya no-cache header** — admin selalu up-to-date, tidak boleh di-cache oleh proxy manapun. <br> **⚠️ Hostinger Varnish cache lebih agresif dari yang dibayangkan.** Bahkan setelah `git pull` di server, user lihat UI lama sampai mereka hard refresh. |
| **Log Keyword** | `Surrogate-Control`, `admin.js?v=`, `Varnish`, `Cache-Control: no-store`, `Ctrl+Shift+R` |

---

## Fix #9 — Section "Nama Brand / Event" tidak punya tombol Simpan

| Field | Detail |
|-------|--------|
| **Tanggal** | 2026-08-27 |
| **File** | `public/assets/js/admin.js` |
| **Gejala** | User buka Appearance tab, edit field "Nama Brand" dan social handles (Instagram, TikTok), tapi tidak ada tombol Simpan di section tersebut. Tombol Simpan yang ada hanya di section "Warna Custom" di bawah — user harus scroll ke bawah, ganti warna juga (atau reset ke nilai saat ini), baru bisa simpan. UX buruk. |
| **Akar masalah** | `renderAppearanceTab()` hanya render satu tombol save di akhir section "Warna Custom" (`#btn-save-settings`). Section "Nama Brand / Event" di atas tidak punya tombol action-nya sendiri. `bindEvents` handler hanya match `#btn-save-settings`. |
| **Fix** | 1. Tambah tombol `<button id="btn-save-name-handle">💾 Simpan Nama & Handle</button>` di akhir section "Nama Brand / Event" (sebelum closing `</div>` card). Style konsisten dengan tombol save warna: `background:var(--ap-purple)`. <br> 2. Update `bindEvents()` selector dari `#btn-save-settings` jadi `#btn-save-settings, #btn-save-name-handle` supaya kedua tombol trigger `handleSaveSettings()`. <br> 3. Function `handleSaveSettings()` sudah baca SEMUA form values (site_name, site_handles, primary_color, accent_color, active_frame) — jadi save dari section mana saja = save semua setting sekaligus. Tidak perlu logic berbeda. |
| **Verifikasi** | ⏳ Pending — perlu test: <br> 1. Buka admin/appearance → edit Nama Brand → klik tombol baru "Simpan Nama & Handle" → toast success <br> 2. Refresh homepage → site_name harus ter-update |
| **Pelajaran** | ⚠️ **Setiap section yang bisa di-edit harus punya tombol save sendiri.** UX pattern: save button harus dekat dengan field yang diedit, tidak harus di akhir form. <br> **⚠️ Backend `handleSaveSettings()` adalah "save all settings"** — tidak perlu method berbeda per-section. Yang penting frontend expose tombol di tempat yang intuitif. |
| **Log Keyword** | `btn-save-name-handle`, `renderAppearanceTab`, `Site Name + Handle`, `handleSaveSettings` |

---

## Fix #8 — Site name (dan settings lain) revert ke nilai lama setelah refresh

| Field | Detail |
|-------|--------|
| **Tanggal** | 2026-08-27 |
| **File** | `public/api/settings.php`, `public/index.php` |
| **Gejala** | User ganti "Nama Brand" di admin dari "Labcos Photobooth" ke "photobooth", klik Simpan, refresh. Nilai balik ke "Labcos Photobooth". Sama untuk Social Media handle. Cuma terjadi di server, lokal aman. Logo toggle (yang sudah diperbaiki) tidak mengalami ini. |
| **Akar masalah** | **Bagian 1 (save silent-fail):** `SettingsManager::save()` pakai `INSERT INTO plus (title, content, is_active, sort_order) VALUES (?, ?, 1, 0) ON DUPLICATE KEY UPDATE content = VALUES(content), updated_at = NOW()`. Masalah: (a) `syncActiveFrame`/`syncLogo` di akhir save TIDAK dibungkus try/catch terpisah — kalau salah satu throw (mis. binding error), catch utama tangkap dan return `false`, tapi DB write untuk site_name sebenarnya sudah sukses. User lihat error toast "Gagal menyimpan" padahal sebagian update sudah masuk DB. (b) `is_active=1, sort_order=0` hardcoded — setiap save reset dua kolom itu (side effect). (c) Tidak ada logging, jadi kalau gagal silent kita tidak tahu apa yang terjadi. <br> **Bagian 2 (cache serves stale homepage):** `index.php` punya `Cache-Control: no-cache, no-store, must-revalidate` tapi TIDAK ada `Surrogate-Control`. Hostinger pakai Varnish/LiteSpeed sebagai reverse proxy — beberapa config mengabaikan `Cache-Control` dari origin dan cache berdasarkan TTL sendiri. Hasil: HTML homepage lama (dengan site_name lama) di-serve sampai TTL expire. |
| **Fix** | 1. `public/api/settings.php:179-247`: rewrite `save()` jadi SELECT → cek existing → UPDATE if exists, INSERT if not. Pisah dari syncActiveFrame/syncLogo (bungkus try/catch terpisah). Tambah `_err()` logging di setiap step (simpan di `settings_err.log`). Cek `$db->error` setelah UPDATE/INSERT. Kalau json_encode gagal, log immediately. <br> 2. `public/index.php:7-15`: tambah `Surrogate-Control: no-store` di antara Cache-Control. Plus tambah `private` flag supaya shared proxy tidak cache. |
| **Verifikasi** | ⏳ Pending — perlu test di server: <br> 1. Ganti site_name di admin → refresh homepage → harus muncul site_name baru <br> 2. Ganti social handles → refresh → harus ter-update <br> 3. Cek `settings_err.log` untuk konfirmasi "save: UPDATE id=X affected=1 site_name=photobooth" (no error) |
| **Pelajaran** | ⚠️ **`INSERT ... ON DUPLICATE KEY UPDATE` punya side effects tersembunyi** — kolom yang tidak di-set di `VALUES()` tetap di-reset kalau statement upsert. Kalau ada kolom yang tidak boleh direset, pisah jadi SELECT + UPDATE/INSERT. <br> ⚠️ **Side-effect di main save harus diisolasi.** syncLogo/syncActiveFrame throw TIDAK boleh menggagalkan save utama. Wrap di try/catch terpisah. <br> ⚠️ **`Cache-Control` saja tidak cukup untuk bypass reverse proxy modern.** Tambah `Surrogate-Control: no-store` (standar RFC 5861) untuk Varnish dan `private` untuk shared cache. <br> ⚠️ **Log setiap step database write.** Tanpa log, debug "kenapa revert" butuh baca seluruh codebase — `settings_err.log` sekarang kasih jejak eksak. |
| **Log Keyword** | `INSERT ON DUPLICATE KEY UPDATE`, `Surrogate-Control`, `syncLogo`, `syncActiveFrame`, `SettingsManager::save`, `settings_err.log` |

---

## Fix #7 — schema.sql hardcode CREATE DATABASE → Access Denied di shared hosting

| Field | Detail |
|-------|--------|
| **Tanggal** | 2026-08-27 |
| **File** | `config/schema.sql`, `config/schema-existing-db.sql` (NEW) |
| **Gejala** | User import `schema.sql` ke production via phpMyAdmin → error: `Access denied for user 'u237530081_photoboothUsr'@'%' to database 'photobooth'`. |
| **Akar masalah** | `schema.sql` punya `CREATE DATABASE IF NOT EXISTS photobooth` dan `USE photobooth` di paling atas. Shared hosting (Hostinger, dll) biasanya TIDAK kasih user privilege CREATE DATABASE — database selalu pre-created dengan nama prefix username (`u237530081_photoboothDb`). Plus `USE` switch ke database yang tidak ada / tidak boleh diakses. |
| **Fix** | 1. `config/schema-existing-db.sql` (NEW): versi schema tanpa CREATE DATABASE / USE. Berisi CREATE TABLE IF NOT EXISTS + INSERT IGNORE untuk default rows. Aman di-import via phpMyAdmin setelah user klik nama database di sidebar kiri. <br> 2. `config/schema.sql` juga sudah saya update sebelumnya untuk hapus CREATE DATABASE — tapi file ini masih di-cache oleh VS Code di komputer user, jadi belum sampai di-push ke remote (lock issue). |
| **Verifikasi** | ⏳ Pending — user harus import `schema-existing-db.sql` setelah klik `u237530081_photoboothDb` di sidebar phpMyAdmin. |
| **Pelajaran** | ⚠️ **Schema SQL untuk shared hosting TIDAK BOLEH mengandung CREATE DATABASE / USE.** Itu privilege root user. Selalu assume database sudah ada di panel. <br> ⚠️ **Sediakan dua versi schema.sql:** satu untuk local dev (CREATE DATABASE + USE), satu untuk shared hosting production (no CREATE). Atau satu file dengan conditional (commented out). |
| **Log Keyword** | `CREATE DATABASE`, `USE photobooth`, `Access denied`, `u237530081_photoboothDb` |

---

## Fix #6 — Deployment: foto tidak muncul di server + logo toggle masih reverts

| Field | Detail |
|-------|--------|
| **Tanggal** | 2026-08-27 |
| **File** | `config/schema.sql` (overhaul), `scripts/sync-uploads.sh` (NEW), `scripts/README.md` (NEW), `public/api/logo-toggle.php` |
| **Gejala** | 1. Database production punya record foto, tapi gambar tidak muncul di server. <br> 2. Logo toggle masih reverts setelah refresh di server (padahal curl ke `logo-toggle.php` return success). <br> 3. User bingung gimana import schema lengkap ke production. |
| **Akar masalah** | **Bug 1 (foto tidak muncul):** `public/uploads/*` di-`.gitignore`. Saat `git pull` di server, file gambar TIDAK ikut pindah. Database record ada (mungkin via TablePlus export), tapi file fisik tidak ada → 404. File di `public/assets/frames/old/`, `public/assets/img/old/` juga sama — gitignored. <br> **Bug 2 (toggle masih reverts):** `curl -X POST` ke `logo-toggle.php` berhasil return `success:true`, tapi user lihat revert di browser. Karena endpoint tidak set `Cache-Control: no-store`, Hostinger Varnish (atau browser cache intermediate) mungkin cache respons POST. Browser dapat respons "stale" dan JS revert state. <br> **Bug 3 (schema tidak lengkap):** `config/schema.sql` lama hanya berisi `photos` dan `plus` table. Tabel `frames`, `appearance`, `logos` dibuat otomatis oleh `lib/db.php:initSchema()`, tapi kalau schema dijalankan manual via phpMyAdmin dengan file lama, tabel lain tidak terbentuk. |
| **Fix** | 1. `config/schema.sql` di-overhaul jadi lengkap: 5 tabel (`photos`, `plus`, `frames`, `appearance`, `logos`) + default INSERT (logos, frames, appearance) + system settings row via `JSON_OBJECT`. File ini idempotent (`IF NOT EXISTS`, `INSERT IGNORE`) — aman di-run berulang. <br> 2. `scripts/sync-uploads.sh` (NEW): bash script yang rsync `public/uploads/`, `public/assets/img/`, `public/assets/frames/` dari lokal ke server via SSH, dengan verifikasi koneksi dulu, prompt konfirmasi, dan chmod 755 otomatis. <br> 3. `scripts/README.md`: dokumentasi penggunaan sync script + alternatif scp manual. <br> 4. `logo-toggle.php`: tambah `Cache-Control: no-store, no-cache, must-revalidate` + `Pragma: no-cache` + `Expires: 0` di paling atas supaya Varnish/browser tidak cache respons. |
| **Verifikasi** | ⏳ Pending — perlu test di server: <br> 1. Import schema baru via phpMyAdmin → `SHOW TABLES` harus muncul 5 tabel. <br> 2. Run `bash scripts/sync-uploads.sh` (dari LOCAL) → file `public/uploads/` muncul di server. <br> 3. Toggle logo di admin → refresh → state harus persist. |
| **Pelajaran** | ⚠️ **Git tidak cocok untuk asset biner yang sering berubah.** Upload files harus di-transfer via mekanisme lain (rsync, S3, rsync.net). Jangan remove `public/uploads/` dari `.gitignore` — itu akan bloat git history dengan file foto user. <br> ⚠️ **Endpoint API yang mengubah state HARUS set `Cache-Control: no-store`.** Browser dan reverse proxy (Varnish, CloudFlare) bisa cache respons POST kalau tidak di-disable. <br> ⚠️ **Schema SQL harus lengkap dan idempotent.** Schema yang "auto-init via PHP" bagus untuk first run, tapi untuk import manual ke production, butuh SQL file yang bisa diulang tanpa error. <br> ⚠️ **Deployment script = bagian dari project.** Simpan `sync-uploads.sh` di repo, bukan di lokal saja. Lain kali deploy ke server baru, tinggal run script yang sama. |
| **Log Keyword** | `public/uploads`, `gitignored`, `rsync`, `Cache-Control: no-store`, `JSON_OBJECT`, `INSERT IGNORE`, `Varnish` |

---

## Fix #5 — Logo bug bertubi-tubi: disable hapus URL, upload auto-enable, gambar ilang

| Field | Detail |
|-------|--------|
| **Tanggal** | 2026-08-27 |
| **File** | `public/api/logo-toggle.php` (NEW), `public/assets/js/admin.js`, `public/api/upload-logo.php` |
| **Gejala** | 3 bug saling terkait yang muncul bareng: <br> 1. Non-aktifkan logo 4 + refresh → logo hilang total (bukan cuma tersembunyi). <br> 2. Upload logo baru tanpa toggle aktif → refresh → tiba-tiba auto-aktif di header. <br> 3. Upload + aktifkan → refresh → toggle aktif tapi gambar baru yang di-upload malah ilang. |
| **Akar masalah** | **Bug 1 & 3 (URL di-blank out):** Fix #4 pakai `/api/settings.php` untuk toggle. SettingsManager::save() → `syncLogo('logo4', '', false)` karena payload cuma berisi `logo4_enabled`, bukan `logo4_url`. `syncLogo()` selalu set kolom url+enabled bareng, jadi url jadi kosong (''). Setelah refresh, `tabData.settings.logo4_url = ''` → admin render "Belum ada" dan homepage sembunyikan logo. <br> **Bug 2 (upload auto-enable):** `upload-logo.php` SQL hardcode `enabled=1` di INSERT dan `UPDATE ... enabled=1` di ON DUPLICATE KEY. Jadi setiap upload memaksa logo aktif di header, mengabaikan preferensi admin sebelumnya. |
| **Fix** | 1. **Endpoint baru** `public/api/logo-toggle.php`: hanya `UPDATE logos SET enabled=? WHERE slot=?`. Cek dulu apakah row ada; kalau belum ada, INSERT dengan url kosong. Tidak pernah sentuh kolom url. <br> 2. `admin.js` `toggleLogoInHeader` pakai endpoint baru ini, bukan `/api/settings.php`. <br> 3. `upload-logo.php` ubah SQL: `INSERT ... enabled=0` (default disabled untuk entry baru) + `ON DUPLICATE KEY UPDATE url = VALUES(url)` (tanpa `enabled=1`). Jadi enabled state preserved kalau entry sudah ada; default disabled kalau baru. <br> 4. Tambah error reporting: kalau DB save gagal, response sekarang include field `warning` (sebelumnya silent fail). |
| **Verifikasi** | ⏳ Pending — perlu test lokal: <br> - Upload logo 4 → DB row baru dengan enabled=0 → tidak muncul di header <br> - Toggle on → hanya enabled berubah, url tetap <br> - Toggle off → hanya enabled berubah, url tetap <br> - Upload ke logo 4 yang sudah ada → enabled state preserved, url update |
| **Pelajaran** | ⚠️ **Endpoint yang update sebagian field jangan pakai generic settings API.** Buat endpoint khusus untuk atomic update yang jelas boundary-nya. `SettingsManager::syncLogo` ditulis untuk replace seluruh row, bukan partial update — menggunakannya untuk toggle = bom waktu. <br> ⚠️ **Side-effect di upload adalah anti-pattern.** Upload seharusnya cuma update file/url. Auto-enable saat upload melanggar prinsip least surprise. <br> ⚠️ **Silent fail di catch = silent corruption.** DB save failure tanpa response = admin tidak tahu ada masalah. Selalu surface error ke response, meski file upload sudah sukses. |
| **Log Keyword** | `logo-toggle.php`, `syncLogo`, `enabled=1`, `VALUES(url)`, `enabled=0` |

---

## Fix #4 — Logo: disable toggle revert ke aktif + foto balik ke lama setelah refresh

| Field | Detail |
|-------|--------|
| **Tanggal** | 2026-08-27 |
| **File** | `public/assets/js/admin.js`, `public/index.php` |
| **Gejala** | User upload logo baru dari admin → OK. User toggle off logo tertentu → klik Simpan / langsung refresh. Hasil: logo kembali aktif (enabled=1) DAN menampilkan foto lama, bukan foto baru yang baru di-upload. |
| **Akar masalah** | 1. **Toggle tidak persist immediate.** `admin.js` `toggleLogoInHeader()` hanya update `tabData.settings[key]` lokal, tidak panggil API. `upload-logo.php:99-102` selalu tulis `enabled=1` ke `logos` table. Jadi DB selalu `enabled=1` setelah upload, dan toggle disable cuma ada di memory frontend → hilang saat refresh. <br> 2. **Server-side cache (Varnish).** Hostinger pakai Varnish sebagai reverse proxy. `index.php` tidak set `Cache-Control: no-cache`, jadi Varnish cache HTML homepage sampai TTL expire. Cache-buster `?v=<filemtime>` di logo URL tidak berguna kalau HTML-nya sendiri yang di-cache (URL di HTML masih yang lama). |
| **Fix** | 1. `public/assets/js/admin.js:804-834`: `toggleLogoInHeader` jadi `async`, langsung POST ke `/api/settings.php` dengan payload `{ logo<N>_enabled: bool }`. Settings API → `syncLogo()` update `logos` table. On success: toast "Logo diaktifkan/dinonaktifkan". On failure: revert local state + toast error. <br> 2. `public/index.php:11-13`: tambah `Cache-Control: no-cache, no-store, must-revalidate` + `Pragma: no-cache` + `Expires: 0` di awal file. Memaksa Varnish/browser revalidate setiap request. |
| **Verifikasi** | ⏳ Pending — perlu test di server: <br> - Upload logo baru → refresh homepage → logo baru tampil (Fix #3 cache-buster + Fix #4 no-cache harus kerja bersama) <br> - Toggle off logo di admin → refresh homepage → logo HILANG (sebelumnya balik aktif) <br> - Toggle on lagi → refresh → logo muncul lagi |
| **Pelajaran** | ⚠️ **Jangan pisah UX state dari DB state.** Setiap perubahan user (toggle, switch, dll) yang akan dilihat setelah refresh harus langsung persist. Optimistic UI update OK, tapi DB call wajib. <br> ⚠️ **Cache-buster di asset URL tidak cukup kalau HTML-nya sendiri di-cache.** Cache invalidation harus di kedua lapis: HTML + asset. <br> ⚠️ **Upload-then-set-default-state adalah pola buruk.** `upload-logo.php` selalu `enabled=1` adalah konvensi yang menyesatkan user: mereka kira disable bertahan, padahal DB auto-reset ke 1. Solusi: upload hanya update file, dan toggle/state di-handle terpisah. |
| **Log Keyword** | `toggleLogoInHeader`, `Cache-Control`, `Varnish`, `enabled=1`, `syncLogo`, `no-store` |

---

## Fix #3 — Logo upload: kerja sekali, setelah refresh balik ke logo lama

| Field | Detail |
|-------|--------|
| **Tanggal** | 2026-08-27 |
| **File** | `public/index.php`, `public/assets/js/admin.js` |
| **Gejala** | Upload logo baru dari admin → logo tampil (cache-buster `?t=...`). Refresh admin / homepage → logo balik ke versi lama. Cuma terjadi di server (Hostinger), di local tidak. User bilang "ngga mau keganti". |
| **Akar masalah** | Browser cache. URL `/assets/img/logo1.png` tanpa query string di-cache. File di disk sudah di-replace oleh `upload-logo.php`, tapi browser pakai cached version. Di local tidak kelihatan karena dev server kadang disable cache. Admin pakai `_pending_logo1? t=...` untuk immediate display, tapi setelah refresh `settings` di-reload, `_pending_logo1` hilang, dan `logo1_url` (tanpa timestamp) yang dipakai — browser cache serve old version. |
| **Fix** | 1. `public/index.php`: append `?v=<filemtime>` ke logo URL sebelum render. Setiap upload mengubah mtime file → URL beda → browser fetch ulang. <br> 2. `public/assets/js/admin.js`: tambah `_logoRefreshTs` yang di-bump setiap `refreshAll()`, dipakai sebagai cache-buster `?v=<ts>` di logo preview. |
| **Verifikasi** | ⏳ Pending — perlu test di server: <br> - Upload logo baru dari admin → cek homepage (refresh) → logo baru harus tampil <br> - Refresh admin berkali-kali → logo preview harus konsisten dengan file di disk |
| **Pelajaran** | ⚠️ **Selalu append cache-buster** untuk asset yang di-replace via admin upload. Filename tidak berubah (tetap `logo1.png`), jadi browser cache agresif. <br> ⚠️ `_pending_<slot>` workaround di admin hanya untuk immediate display — BUKAN source of truth untuk refresh. Source of truth harus selalu ada cache-buster dari server (mtime) atau version counter. |
| **Log Keyword** | `logo1.png`, `filemtime`, `cache-buster`, `_pending_logo`, `_logoRefreshTs` |

---

## Fix #2 — Nama & WhatsApp kosong di admin (data tidak pernah di-persist)

| Field | Detail |
|-------|--------|
| **Tanggal** | 2026-08-27 |
| **File** | `public/api/send-whatsapp.php`, `public/assets/js/main.js` |
| **Gejala** | User foto → pilih frame → klik "Simpan & Lanjutkan" → upload foto ke server (DB record dibuat dengan name="" & whatsappNumber=""). User isi nama + WA di fase "Bagikan" → klik "Kirim ke WhatsApp". WA terkirim, tapi record foto di DB TIDAK di-update. Tabel admin selalu tampil "—". |
| **Akar masalah** | `send-whatsapp.php` cuma terima `whatsappNumber`, `name`, `imageUrl` lalu forward ke WAHA. Tidak ada `UPDATE photos SET name=?, whatsapp_number=?` setelah user submit form. Data "hilang" karena frontend tidak pernah roundtrip balik ke DB. |
| **Fix** | 1. `send-whatsapp.php`: sebelum kirim WA, jalankan `UPDATE photos SET name=?, whatsapp_number=?` lookup by `image_url` (unique per photo). Optional: lookup by `id` kalau frontend kirim. <br> 2. `main.js`: simpan `data.id` dari upload response, kirim ke send-whatsapp sebagai `id` parameter (lebih reliable dari imageUrl). |
| **Verifikasi** | ⏳ Pending — perlu test: <br> - Submit foto dengan nama "Test" & WA "081234567890" <br> - Cek tabel admin → kolom Nama & WhatsApp harus terisi <br> - Cek DB: `SELECT name, whatsapp_number FROM photos ORDER BY id DESC LIMIT 1` |
| **Pelajaran** | ⚠️ **Setiap form submission harus roundtrip ke DB**, bukan cuma kirim ke API eksternal. Kalau tidak, data cuma ada di memory frontend dan hilang saat refresh. <br> ⚠️ Flow upload → share → WA memiliki gap: foto masuk DB saat "Simpan", tapi metadata user (nama/WA) baru dimasukkan di "Kirim WA". **Fix ada di titik terakhir**, sebelum WA keluar. |
| **Log Keyword** | `UPDATE photos`, `whatsapp_number`, `name`, `send-whatsapp.php`, `image_url` |

---

## Fix #1 — Database tidak connect: env var nama salah (Laravel-style vs PHP-style)

| Field | Detail |
|-------|--------|
| **Tanggal** | 2026-08-27 |
| **File** | `lib/config.php`, `lib/db.php`, `config/.env`, `config/.env.example`, `.gitignore`, `README.md` |
| **Gejala** | Deploy ke Hostinger → database tidak connect dari PHP app. TablePlus bisa connect pakai `srv517.hstgr.io:3306`, tapi PHP fallback ke `localhost/root/kosong`. Plus: error "mysqli_stmt::bind_param(): Argument #2 cannot be passed by reference" di `settings.php` (Penyebab sekunder — settings gagal load karena DB-nya mati). |
| **Akar masalah** | 1. `.env` server pakai nama variabel Laravel-style (`DB_HOST`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD`), tapi `lib/config.php:25-29` hanya baca PHP-style (`DATABASE_HOST`, `DATABASE_NAME`, dll). Karena tidak ada di `$_ENV`, PHP fallback ke default `localhost/root/` → koneksi ke DB kosong salah → exception. <br> 2. `lib/db.php:22` `CREATE DATABASE IF NOT EXISTS` langsung di-throw kalau user tidak punya privilege (Hostinger shared hosting user biasanya TIDAK punya). <br> 3. `.env` server tidak ada `ADMIN_PASSWORD` → admin login selalu gagal. |
| **Fix** | 1. `lib/config.php`: tambah helper `env()` + `envAlias()` yang menerima kedua nama (Laravel-style diprioritaskan). Tambah juga `getenv()` fallback untuk handle `variables_order` PHP yang strict. Tambah definisi `ADMIN_PASSWORD`. <br> 2. `lib/db.php:14-32`: bungkus `CREATE DATABASE` dalam try/catch, swallow error kalau tidak ada privilege (DB di Hostinger sudah pre-created, jadi tidak perlu CREATE). <br> 3. `config/.env.example`: template baru dengan dokumentasi lengkap. <br> 4. `.gitignore`: tambah `logs/*` dan `public/settings_err.log` (sebelumnya ke-track by accident). |
| **Verifikasi** | ✅ Verified — User konfirmasi "data photo nya masuk" (record muncul di tabel admin). Koneksi DB sudah bekerja. |
| **Pelajaran** | ⚠️ **Jangan pernah hardcode asumsi nama variabel env**. Selalu terima alias. <br> ⚠️ **CREATE DATABASE di shared hosting biasanya gagal**. Lebih baik assume DB sudah ada & catch error. <br> ⚠️ **Selalu sediakan `.env.example`** yang jelas supaya deployment server tinggal copy-paste, bukan nebak nama variabel. |
| **Log Keyword** | `DB_HOST`, `DATABASE_HOST`, `mysqli_stmt::bind_param`, `CREATE DATABASE`, `Hostinger`, `srv*.hstgr.io` |
| **Deploy** | Push ke GitHub → pull di server → buat `config/.env` baru dari `.env.example` (atau rename yang ada) → test. |

---

**Tips untuk fix berikutnya**:
- Selalu cek `lib/config.php` dulu kalau ada error env/database, sebelum nyari di kode lain
- Untuk Hostinger: dari dalam server `DB_HOST=localhost`, dari luar (TablePlus) `DB_HOST=srv*.hstgr.io`
- File `public/settings_err.log` berisi error log kustom dari `settings.php` — cek pertama kalau admin Simpan Pengaturan gagal
- Untuk asset yang di-replace via admin (logo, frame), **selalu append cache-buster** (`?v=<mtime>` atau `?v=<version>`) supaya browser tidak serve versi lama