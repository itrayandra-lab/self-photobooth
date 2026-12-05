<?php
/** Cetak otomatis foto jadi lewat tools/print.ps1 (Windows). Pengaturan di settings: auto_print, printer, paper, copies, print_layout. */
require_once __DIR__ . '/db.php';

function print_settings(): array {
    try {
        $db = Database::getInstance();
        $r = $db->query("SELECT content FROM plus WHERE title = '_system_settings'");
        $row = $r ? $r->fetch_assoc() : null;
        return $row && $row['content'] ? (json_decode($row['content'], true) ?: []) : [];
    } catch (Throwable $e) { return []; }
}

/** layout: auto (default, ikut rasio frame) | single | tile2 | tile3 | tile4 | tile6 */
function print_photo(string $file, ?array $s = null, ?string $jobFile = null): array {
    if (PHP_OS_FAMILY !== 'Windows') return [false, 'cetak hanya di Windows'];
    if (!is_file($file)) return [false, 'berkas tidak ada'];
    $s = $s ?? print_settings();
    $lay = $s['print_layout'] ?? 'auto';
    [$c, $r] = ['single' => [1, 1], 'tile2' => [2, 1], 'tile3' => [3, 1], 'tile4' => [2, 2], 'tile6' => [3, 2]][$lay] ?? [0, 0];
    if ($lay === 'auto') { // frame sempit (9:16) diulang di kertas mendatar: 2 salinan di A4 maupun A5; frame A4/A5 = 1 salinan penuh
        $z = @getimagesize($file); $narrow = $z && $z[0] / $z[1] < .62;
        [$c, $r] = $narrow ? [2, 1] : [1, 1];
    }
    $args = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', __DIR__ . '/../tools/print.ps1', '-File', $file,
        '-Copies', (string) max(1, (int) ($s['copies'] ?? 1)), '-Cols', (string) $c, '-Rows', (string) $r];
    $mode = in_array($s['print_mode'] ?? 'color', ['color', 'vintage', 'eco'], true) ? $s['print_mode'] : 'color'; // warna | vintage (hitam putih) | hemat (draft)
    $args[] = '-Mode'; $args[] = $mode;
    if (!empty($s['printer'])) { $args[] = '-Printer'; $args[] = $s['printer']; }
    $args[] = '-Paper'; $args[] = !empty($s['paper']) ? $s['paper'] : 'A4'; // bawaan A4; admin bisa ganti A5
    $cmd = 'powershell ' . implode(' ', array_map('escapeshellarg', $args));
    // di latar belakang: tamu tidak menunggu printer; log ke data/print.log
    $log = $jobFile ?: __DIR__ . '/../data/print.log'; // jobFile: hasil satu cetakan (dibaca kios untuk tahu berhasil/gagal)
    if (!is_dir(dirname($log))) @mkdir(dirname($log), 0755, true);
    pclose(popen('start /B cmd /C "' . str_replace('"', '""', $cmd) . ($jobFile ? ' > ' : ' >> ') . escapeshellarg($log) . ' 2>&1"', 'r'));
    return [true, 'dikirim ke printer'];
}
