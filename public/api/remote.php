<?php
/**
 * Remote HP: kios membuat sesi (token 6 huruf), HP memindai QR di layar awal dan jadi remote.
 * Foto jadi dikirim otomatis ke HP yang sudah terhubung. Penyimpanan: berkas JSON kecil di data/remote (hapus otomatis > 3 jam).
 *   POST ?a=reg {fp}       kios: daftarkan sidik jari browser -> {code} (tabel kiosks); kode itu isi QR
 *   POST ?a=new {k}        kios: buat sesi (k = kode kios) -> {t}
 *   GET  ?a=join&k=..      HP: ambil sesi aktif kios itu (satu HP per sesi; HP kedua ditolak) -> {t}
 *   POST ?a=state&t=..     kios: kirim layar/foto saat ini
 *   GET  ?a=poll&t=..&after=N   kios: ambil perintah baru -> {cmds:[{n,c}],paired}
 *   GET  ?a=get&t=..       HP: ambil status (menandai terhubung)
 *   POST ?a=cmd&t=..       HP: kirim perintah (prev|next|ok|back|print|count:N)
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
if ($a === 'ver') { // versi berkas kios: kios memuat ulang sendiri di layar awal bila ada perubahan
    $m = 0; foreach (array_merge(glob(__DIR__ . '/../assets/js/*.js') ?: [], glob(__DIR__ . '/../assets/css/*.css') ?: [], [__DIR__ . '/../index.php']) as $f) $m = max($m, (int)@filemtime($f));
    out(['ok' => true, 'v' => $m]);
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
if ($a === 'reg') { // sidik jari browser -> kode unik 8 hex, disimpan di MySQL (tabel kiosks)
    $fp = preg_replace('/[^a-f0-9]/', '', strtolower((string)($in['fp'] ?? ''))); if (strlen($fp) < 16) out(['ok' => false, 'error' => 'fp tidak valid'], 400);
    $code = substr($fp, 0, 8); $ua = mb_substr((string)($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 255);
    try {
        require_once __DIR__ . '/../../lib/db.php'; $db = Database::getInstance();
        $db->query("CREATE TABLE IF NOT EXISTS kiosks (code VARCHAR(8) PRIMARY KEY, fingerprint VARCHAR(64) NOT NULL, label VARCHAR(80) DEFAULT '', user_agent VARCHAR(255), first_seen DATETIME DEFAULT CURRENT_TIMESTAMP, last_seen DATETIME DEFAULT CURRENT_TIMESTAMP)");
        $st = $db->prepare('INSERT INTO kiosks (code, fingerprint, user_agent) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE last_seen = NOW(), user_agent = VALUES(user_agent)');
        $st->bind_param('sss', $code, $fp, $ua); $st->execute(); $st->close();
        kiosk_theme_col($db);
        $st = $db->prepare('SELECT welcome_theme FROM kiosks WHERE code = ?'); $st->bind_param('s', $code); $st->execute();
        $theme = (string)(($st->get_result()->fetch_row())[0] ?? ''); $st->close();
    } catch (Throwable $e) { error_log('kiosks: ' . $e->getMessage()); } // database mati tidak menghalangi remote
    out(['ok' => true, 'code' => $code, 'theme' => $theme ?? '']);
}
function kiosk_theme_col($db) { // kolom tema welcome per kios (dibuat sekali; galat "sudah ada" diabaikan)
    try { $db->query("ALTER TABLE kiosks ADD COLUMN welcome_theme VARCHAR(20) DEFAULT ''"); } catch (Throwable $e) {}
}
if ($a === 'kiosks') { // admin: daftar kios + tema; POST {code, theme, label} mengubah
    require_once __DIR__ . '/../../lib/auth.php'; AdminAuth::requireAuth();
    require_once __DIR__ . '/../../lib/db.php'; $db = Database::getInstance(); kiosk_theme_col($db);
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        $c = preg_replace('/[^a-f0-9]/', '', strtolower((string)($in['code'] ?? '')));
        $th = preg_replace('/[^a-z0-9_-]/', '', strtolower((string)($in['theme'] ?? ''))); $lb = mb_substr(trim((string)($in['label'] ?? '')), 0, 80);
        if (strlen($c) !== 8) out(['ok' => false, 'error' => 'kode kios tidak valid'], 400);
        $st = $db->prepare('UPDATE kiosks SET welcome_theme = ?, label = ? WHERE code = ?'); $st->bind_param('sss', $th, $lb, $c); $st->execute(); $st->close();
        out(['ok' => true]);
    }
    $rows = []; $r = $db->query('SELECT code, label, welcome_theme AS theme, user_agent, last_seen FROM kiosks ORDER BY last_seen DESC LIMIT 100');
    while ($x = $r->fetch_assoc()) $rows[] = $x;
    out(['ok' => true, 'kiosks' => $rows]);
}
if ($a === 'join') {
    $k = preg_replace('/[^a-f0-9]/', '', strtolower((string)($_GET['k'] ?? ''))); $kp = strlen($k) === 8 ? "$dir/k-$k.txt" : null;
    $t = $kp && is_file($kp) ? trim((string)file_get_contents($kp)) : ''; if (!path($t) || !is_file(path($t))) out(['ok' => false, 'error' => 'Kios belum siap, coba lagi sebentar.'], 404);
    $ok = mutate($t, function (&$d) { if (!empty($d['claimed'])) return false; $d['claimed'] = true; return true; });
    $ok ? out(['ok' => true, 't' => $t]) : out(['ok' => false, 'error' => 'Kios sedang dipakai tamu lain. Tunggu sebentar lalu scan lagi.'], 409);
}
if ($a === 'new') {
    foreach (glob("$dir/*.json") ?: [] as $f) if (filemtime($f) < time() - 10800) @unlink($f);
    $al = 'abcdefghjkmnpqrstuvwxyz23456789'; do { $t = ''; for ($i = 0; $i < 6; $i++) $t .= $al[random_int(0, strlen($al) - 1)]; } while (is_file("$dir/$t.json"));
    file_put_contents("$dir/$t.json", json_encode(['paired' => false, 'seq' => 0, 'cmds' => [], 'state' => new stdClass()]));
    if (preg_match('/^[a-f0-9]{8}$/', (string)($in['k'] ?? ''))) file_put_contents("$dir/k-{$in['k']}.txt", $t); // penunjuk: sesi aktif kios ini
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
    if (!preg_match('/^(prev|next|ok|back|print|count:[2-6])$/', $c)) out(['ok' => false, 'error' => 'perintah tidak dikenal'], 400);
    mutate($t, function (&$d) use ($c) { $d['seq']++; $d['cmds'][] = ['n' => $d['seq'], 'c' => $c]; $d['cmds'] = array_slice($d['cmds'], -20); });
    out(['ok' => true]);
}
out(['ok' => false, 'error' => 'aksi tidak dikenal'], 400);
