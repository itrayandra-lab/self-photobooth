<?php
/** Kios: tamu menekan tombol Cetak di layar hasil. POST {code} -> cetak foto itu memakai pengaturan admin (printer, kertas, tata letak). */
header('Content-Type: application/json');
require_once __DIR__ . '/../../lib/config.php';
require_once __DIR__ . '/../../lib/db.php';
require_once __DIR__ . '/../../lib/print.php';

$out = function (int $c, array $a) { http_response_code($c); echo json_encode($a); exit; };
$jd = __DIR__ . '/../../data/print-jobs'; if (!is_dir($jd)) @mkdir($jd, 0775, true);
if (isset($_GET['job'])) { // kios menanyakan hasil cetakan: {done, ok, msg}
    $f = $jd . '/' . preg_replace('/[^a-z0-9]/', '', (string)$_GET['job']) . '.txt'; $t = is_file($f) ? trim((string)file_get_contents($f)) : '';
    $ok = (bool)preg_match('/^ok$/m', $t); $e = preg_match('/^ERR: (.+)$/m', $t, $m) ? $m[1] : '';
    $done = $ok || $e !== '' || (is_file($f) && time() - filemtime($f) > 60 && $t !== '');
    $out(200, ['done' => $done, 'ok' => $ok, 'msg' => $e ?: ($ok ? 'ok' : '')]);
}
$s = print_settings();
if (($s['print_button'] ?? true) === false) $out(403, ['ok' => false, 'msg' => 'tombol cetak dimatikan']);
if (!empty($s['pay_enabled'])) $out(402, ['ok' => false, 'msg' => 'cetak berbayar: lewat pembayaran']); // jalur gratis ditutup bila admin mengaktifkan harga
$code = (string) ((json_decode(file_get_contents('php://input'), true) ?: [])['code'] ?? '');
if (!preg_match('/^[\w-]{4,50}$/', $code)) $out(400, ['ok' => false, 'msg' => 'kode tidak valid']);

$db = Database::getInstance();
$st = $db->prepare('SELECT image_url FROM photos WHERE download_code = ? LIMIT 1');
$st->bind_param('s', $code); $st->execute();
$ph = $st->get_result()->fetch_assoc(); $st->close();
$f = $ph ? realpath(UPLOAD_DIR . '/' . basename((string) $ph['image_url'])) : false;
if (!$f) $out(404, ['ok' => false, 'msg' => 'foto tidak ada']);

// jeda 20 detik per foto: satu ketukan = satu cetakan, bukan puluhan (anak-anak suka mengetuk berulang)
$cd = __DIR__ . '/../../data/print-cd/' . $code;
if (!is_dir(dirname($cd))) @mkdir(dirname($cd), 0755, true);
if (is_file($cd) && time() - filemtime($cd) < 20) $out(429, ['ok' => false, 'msg' => 'sedang dicetak, tunggu sebentar']);
touch($cd);

foreach (glob($jd . '/*.txt') ?: [] as $o) if (filemtime($o) < time() - 3600) @unlink($o);
$job = bin2hex(random_bytes(6)); [$ok, $msg] = print_photo($f, $s, "$jd/$job.txt");
$out($ok ? 200 : 500, ['ok' => $ok, 'msg' => $msg, 'job' => $job]);
