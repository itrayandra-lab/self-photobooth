<?php
/** Admin: GET ?list = daftar printer + ukuran kertas; POST {file|id} = cetak ulang satu foto. */
header('Content-Type: application/json');
require_once __DIR__ . '/../../lib/config.php';
require_once __DIR__ . '/../../lib/auth.php';
AdminAuth::requireAuth();
require_once __DIR__ . '/../../lib/print.php';
if ($_SERVER['REQUEST_METHOD'] === 'GET') {
    $o = shell_exec('powershell -NoProfile -ExecutionPolicy Bypass -File ' . escapeshellarg(__DIR__ . '/../../tools/print.ps1') . ' -List') ?: '';
    $p = [];
    foreach (array_filter(array_map('trim', explode("\n", $o))) as $l) { [$n, $papers] = array_pad(explode(' :: ', $l, 2), 2, ''); $p[] = ['name' => $n, 'papers' => $papers === '' ? [] : explode(' | ', $papers)]; }
    echo json_encode(['printers' => $p]); exit;
}
$in = json_decode(file_get_contents('php://input'), true) ?: [];
$name = basename((string) ($in['file'] ?? ''));
$f = realpath(UPLOAD_DIR . '/' . $name);  // hanya berkas di folder uploads
if ($name === '' || !$f || strpos($f, realpath(UPLOAD_DIR)) !== 0) { http_response_code(400); echo json_encode(['error' => 'berkas tidak valid']); exit; }
[$ok, $msg] = print_photo($f);
http_response_code($ok ? 200 : 500); echo json_encode(['ok' => $ok, 'msg' => $msg]);
