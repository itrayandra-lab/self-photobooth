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
function print_photo(string $file, ?array $s = null): array {
    if (PHP_OS_FAMILY !== 'Windows') return [false, 'cetak hanya di Windows'];
    if (!is_file($file)) return [false, 'berkas tidak ada'];
    $s = $s ?? print_settings();
    [$c, $r] = ['single' => [1, 1], 'tile2' => [2, 1], 'tile3' => [3, 1], 'tile4' => [2, 2], 'tile6' => [3, 2]][$s['print_layout'] ?? 'auto'] ?? [0, 0]; // auto = [0,0]
    $args = ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', __DIR__ . '/../tools/print.ps1', '-File', $file,
        '-Copies', (string) max(1, (int) ($s['copies'] ?? 1)), '-Cols', (string) $c, '-Rows', (string) $r];
    if (!empty($s['printer'])) { $args[] = '-Printer'; $args[] = $s['printer']; }
    if (!empty($s['paper'])) { $args[] = '-Paper'; $args[] = $s['paper']; }
    $cmd = 'powershell ' . implode(' ', array_map('escapeshellarg', $args));
    // di latar belakang: tamu tidak menunggu printer; log ke data/print.log
    $log = __DIR__ . '/../data/print.log';
    if (!is_dir(dirname($log))) @mkdir(dirname($log), 0755, true);
    pclose(popen('start /B cmd /C "' . str_replace('"', '""', $cmd) . ' >> ' . escapeshellarg($log) . ' 2>&1"', 'r'));
    return [true, 'dikirim ke printer'];
}
