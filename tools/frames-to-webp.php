<?php
/**
 * Ubah semua frame PNG di public/assets/frames menjadi WebP (alfa tetap, jendela foto tetap transparan).
 * php tools/frames-to-webp.php [kualitas=88] [--dry]
 * Aman: tiap berkas diperiksa (ukuran piksel sama, peta transparansi sama pada titik contoh tiap 12 piksel) sebelum PNG dipindah
 * ke _backup-frames-png/ (tidak dihapus). Bisa diulang; yang sudah WebP dilewati.
 */
require_once __DIR__ . '/../lib/config.php';
require_once __DIR__ . '/../lib/image.php';

$q = (int)($argv[1] ?? 88); $dry = in_array('--dry', $argv, true);
$dir = FRAMES_DIR; $bak = dirname(__DIR__) . '/_backup-frames-png'; @mkdir($bak, 0755, true);
$tot = [0, 0, 0, 0]; // dibaca, diubah, byte lama, byte baru
$bad = [];

foreach (glob($dir . '/*.png') ?: [] as $png) {
    $key = basename($png, '.png'); $webp = "$dir/$key.webp"; $tmp = "$webp.tmp";
    $tot[0]++;
    if (is_file($webp)) { $bad[] = "$key: webp sudah ada, dilewati"; continue; }
    $im = imagecreatefrompng($png);
    if (!$im) { $bad[] = "$key: PNG tak terbaca"; continue; }
    imagepalettetotruecolor($im); imagealphablending($im, false); imagesavealpha($im, true);
    $w = imagesx($im); $h = imagesy($im);
    if ($dry) { imagedestroy($im); continue; }
    $ok = imagewebp($im, $tmp, $q); imagedestroy($im);
    $chk = $ok && is_file($tmp) ? imagecreatefromwebp($tmp) : false;
    if (!$chk || imagesx($chk) !== $w || imagesy($chk) !== $h) { @unlink($tmp); $bad[] = "$key: hasil WebP tidak cocok"; if ($chk) imagedestroy($chk); continue; }
    $diff = 0; $n = 0; $o = imagecreatefrompng($png); // titik contoh: transparan (alfa GD >= 100 dari 127) harus tetap transparan
    for ($y = 0; $y < $h; $y += 12) for ($x = 0; $x < $w; $x += 12) { $n++; if (((imagecolorat($o, $x, $y) >> 24) >= 100) !== ((imagecolorat($chk, $x, $y) >> 24) >= 100)) $diff++; }
    imagedestroy($o); imagedestroy($chk);
    if ($diff > $n * 0.003) { @unlink($tmp); $bad[] = "$key: transparansi berubah ($diff/$n titik)"; continue; }
    $old = filesize($png); $new = filesize($tmp);
    rename($tmp, $webp); rename($png, "$bak/$key.png"); touch($webp);
    $tot[1]++; $tot[2] += $old; $tot[3] += $new;
}
printf("dibaca %d, diubah %d, %.1f MB -> %.1f MB\n", $tot[0], $tot[1], $tot[2] / 1048576, $tot[3] / 1048576);
foreach ($bad as $b) echo "  ! $b\n";
