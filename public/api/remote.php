<?php
/**
 * Remote HP: kios membuat sesi (token 6 huruf), HP memindai QR di layar awal dan jadi remote.
 * Foto jadi dikirim otomatis ke HP yang sudah terhubung. Penyimpanan: berkas JSON kecil di data/remote (hapus otomatis > 3 jam).
 *   POST ?a=new            kios: buat sesi            -> {t}
 *   POST ?a=state&t=..     kios: kirim layar/foto saat ini
 *   GET  ?a=poll&t=..&after=N   kios: ambil perintah baru -> {cmds:[{n,c}],paired}
 *   GET  ?a=get&t=..       HP: ambil status (menandai terhubung)
 *   POST ?a=cmd&t=..       HP: kirim perintah (prev|next|ok|back|count:N)
 */
header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store');
$dir = __DIR__ . '/../../data/remote'; if (!is_dir($dir)) @mkdir($dir, 0775, true);
$a = $_GET['a'] ?? ''; $t = strtolower($_GET['t'] ?? '');
$in = json_decode(file_get_contents('php://input') ?: '[]', true) ?: [];
function out($d, $code = 200) { http_response_code($code); echo json_encode($d); exit; }
function path($t) { global $dir; return preg_match('/^[a-z2-9]{6}$/', $t) ? "$dir/$t.json" : null; }
function mutate($t, $fn) { // baca-ubah-tulis dengan kunci
    $p = path($t); if (!$p || !is_file($p)) out(['ok' => false, 'error' => 'sesi tidak ada'], 404);
    $h = fopen($p, 'c+'); flock($h, LOCK_EX);
    $d = json_decode(stream_get_contents($h), true) ?: [];
    $r = $fn($d);
    ftruncate($h, 0); rewind($h); fwrite($h, json_encode($d)); fflush($h); flock($h, LOCK_UN); fclose($h);
    return $r;
}
if ($a === 'ip') { // IP LAN komputer ini (tanpa mengirim paket), supaya QR bisa dipindai HP
    $ip = ''; $so = @stream_socket_client('udp://192.0.2.1:9', $e, $m, 1);
    if ($so) { $ip = explode(':', (string)stream_socket_get_name($so, false))[0]; fclose($so); }
    out(['ok' => true, 'ip' => preg_match('/^\d+\.\d+\.\d+\.\d+$/', $ip) ? $ip : '']);
}
if ($a === 'end') { if ($p = path($t)) @unlink($p); out(['ok' => true]); } // sesi selesai: HP lama tidak bisa lagi mengendalikan kios
if ($a === 'wa') { // nomor WhatsApp booth (pengaturan wa_booth_number, atau akun yang tersambung di WAHA)
    require_once __DIR__ . '/../../lib/waha.php'; require_once __DIR__ . '/../../lib/print.php';
    $n = preg_replace('/\D/', '', (string)(print_settings()['wa_booth_number'] ?? ''));
    if (!$n) { $r = @WahaClient::checkSession(); foreach ((array)($r['raw'] ?? []) as $x) if (($x['name'] ?? '') === WAHA_SESSION) $n = preg_replace('/\D/', '', explode('@', (string)($x['me']['id'] ?? ''))[0]); }
    out(['ok' => true, 'n' => $n]);
}
if ($a === 'new') {
    foreach (glob("$dir/*.json") ?: [] as $f) if (filemtime($f) < time() - 10800) @unlink($f);
    $al = 'abcdefghjkmnpqrstuvwxyz23456789'; do { $t = ''; for ($i = 0; $i < 6; $i++) $t .= $al[random_int(0, strlen($al) - 1)]; } while (is_file("$dir/$t.json"));
    file_put_contents("$dir/$t.json", json_encode(['paired' => false, 'seq' => 0, 'cmds' => [], 'state' => new stdClass()]));
    out(['ok' => true, 't' => $t]);
}
if ($a === 'state') {
    $s = ['screen' => in_array($in['screen'] ?? '', ['welcome', 'count', 'frames', 'camera', 'editor', 'share', 'success', 'other'], true) ? $in['screen'] : 'other',
        'counts' => array_values(array_filter(array_map('intval', (array)($in['counts'] ?? [])), fn($n) => $n >= 2 && $n <= 6)),
        'label' => mb_substr((string)($in['label'] ?? ''), 0, 120), 'photo' => (string)($in['photo'] ?? ''),
        'img' => (string)($in['img'] ?? ''), 'pid' => (string)($in['pid'] ?? ''), 'code' => (string)($in['code'] ?? ''), 'prev' => (string)($in['prev'] ?? '')];
    foreach (['img', 'pid', 'code', 'prev'] as $k) if (!preg_match('#^[\w./:%?=&-]{0,500}$#', $s[$k])) $s[$k] = '';
    if ($s['photo'] !== '' && !preg_match('#^(https?://|/)[^\s<>"\']{1,500}$#', $s['photo'])) $s['photo'] = '';
    $paired = mutate($t, function (&$d) use ($s) { $d['state'] = $s; return !empty($d['paired']); });
    out(['ok' => true, 'paired' => $paired]);
}
if ($a === 'poll') {
    $after = (int)($_GET['after'] ?? 0);
    $r = mutate($t, fn(&$d) => ['cmds' => array_values(array_filter($d['cmds'], fn($c) => $c['n'] > $after)), 'paired' => !empty($d['paired'])]);
    out(['ok' => true] + $r);
}
if ($a === 'get') {
    $r = mutate($t, function (&$d) { $d['paired'] = true; return ['state' => $d['state']]; });
    out(['ok' => true] + $r);
}
if ($a === 'cmd') {
    $c = (string)($in['c'] ?? '');
    if (!preg_match('/^(prev|next|ok|back|count:[2-6])$/', $c)) out(['ok' => false, 'error' => 'perintah tidak dikenal'], 400);
    mutate($t, function (&$d) use ($c) { $d['seq']++; $d['cmds'][] = ['n' => $d['seq'], 'c' => $c]; $d['cmds'] = array_slice($d['cmds'], -20); });
    out(['ok' => true]);
}
out(['ok' => false, 'error' => 'aksi tidak dikenal'], 400);
