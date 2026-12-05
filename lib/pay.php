<?php
/** Cetak berbayar: harga, voucher, pesanan (tabel pay_orders), dan Midtrans Snap. Semua angka dihitung ulang di server. */
require_once __DIR__ . '/db.php';
require_once __DIR__ . '/print.php';

const PAY_MAX_QTY = 10;

function pay_db(): mysqli {
    $db = Database::getInstance();
    $db->query("CREATE TABLE IF NOT EXISTS pay_orders (
        order_id VARCHAR(40) PRIMARY KEY, photo_code VARCHAR(50) NOT NULL, qty INT NOT NULL, unit_price INT NOT NULL,
        discount INT NOT NULL DEFAULT 0, voucher VARCHAR(40) DEFAULT '', total INT NOT NULL, status VARCHAR(12) NOT NULL DEFAULT 'pending',
        snap_token VARCHAR(100) DEFAULT '', job VARCHAR(20) DEFAULT '', created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        paid_at DATETIME NULL, printed_at DATETIME NULL, KEY (voucher, status))");
    return $db;
}

/** Pengaturan harga (publik, aman): enabled, price, strike, qty maks. */
function pay_config(?array $s = null): array {
    $s = $s ?? print_settings();
    return ['enabled' => !empty($s['pay_enabled']), 'price' => max(0, (int)($s['price_per_sheet'] ?? 0)), 'strike' => max(0, (int)($s['price_strike'] ?? 0)),
        'maxQty' => min(PAY_MAX_QTY, max(1, (int)($s['pay_max_qty'] ?? PAY_MAX_QTY))), 'tiers' => pay_tiers($s), 'expiry' => min(60, max(5, (int)($s['pay_expiry_min'] ?? 15)))];
}

/** Harga bertingkat: [{min, price}] (beli min lembar atau lebih = harga per lembar lebih murah), urut min naik. */
function pay_tiers(array $s): array {
    $t = []; foreach ((array)($s['price_tiers'] ?? []) as $r) { $m = (int)($r['min'] ?? 0); $p = (int)($r['price'] ?? -1); if ($m >= 2 && $m <= PAY_MAX_QTY && $p >= 0) $t[$m] = ['min' => $m, 'price' => $p]; }
    ksort($t); return array_values($t);
}

/** Voucher disimpan di baris plus '_vouchers' (bukan di settings, karena settings bisa dibaca publik). Format teks per baris: KODE|persen|20|kuota|2026-12-31 */
function voucher_text(): string {
    $r = pay_db()->query("SELECT content FROM plus WHERE title = '_vouchers' LIMIT 1"); $row = $r ? $r->fetch_assoc() : null;
    return (string)($row['content'] ?? '');
}
function voucher_save(string $text): bool {
    $db = pay_db(); $t = mb_substr($text, 0, 4000);
    $st = $db->prepare("SELECT id FROM plus WHERE title = '_vouchers' LIMIT 1"); $st->execute(); $row = $st->get_result()->fetch_assoc(); $st->close();
    if ($row) { $st = $db->prepare('UPDATE plus SET content = ?, updated_at = NOW() WHERE id = ?'); $st->bind_param('si', $t, $row['id']); }
    else { $st = $db->prepare("INSERT INTO plus (title, content, is_active, sort_order) VALUES ('_vouchers', ?, 1, 0)"); $st->bind_param('s', $t); }
    $ok = $st->execute(); $st->close(); return $ok;
}
function voucher_find(string $code): ?array {
    $code = strtoupper(trim($code)); if ($code === '') return null;
    foreach (preg_split('/\R/', voucher_text()) as $line) {
        $p = array_map('trim', explode('|', $line)); if (count($p) < 3 || strtoupper($p[0]) !== $code) continue;
        $type = strtolower($p[1]) === 'nominal' ? 'nominal' : 'persen'; $val = max(0, (int)$p[2]);
        return ['code' => $code, 'type' => $type, 'value' => $type === 'persen' ? min(100, $val) : $val, 'quota' => (int)($p[3] ?? 0), 'until' => $p[4] ?? ''];
    }
    return null;
}

/** Hitung pesanan. Mengembalikan [ok, data|pesan]. data: unit, qty, subtotal, discount, total, voucher */
function pay_quote(int $qty, string $voucherCode = ''): array {
    $c = pay_config(); if (!$c['enabled']) return [false, 'cetak berbayar tidak aktif'];
    if ($qty < 1 || $qty > $c['maxQty']) return [false, 'jumlah lembar 1-' . $c['maxQty']];
    $unit = $c['price']; foreach ($c['tiers'] as $t) if ($qty >= $t['min'] && $t['price'] < $unit) $unit = $t['price'];
    $sub = $unit * $qty; $disc = 0; $vc = '';
    if (trim($voucherCode) !== '') {
        $v = voucher_find($voucherCode); if (!$v) return [false, 'kode voucher tidak dikenal'];
        if ($v['until'] !== '' && strtotime($v['until'] . ' 23:59:59') < time()) return [false, 'voucher sudah kedaluwarsa'];
        if ($v['quota'] > 0) {
            $st = pay_db()->prepare("SELECT COUNT(*) n FROM pay_orders WHERE voucher = ? AND (status IN ('paid','printing','printed') OR (status = 'pending' AND created_at > NOW() - INTERVAL 30 MINUTE))");
            $st->bind_param('s', $v['code']); $st->execute(); $n = (int)$st->get_result()->fetch_assoc()['n']; $st->close();
            if ($n >= $v['quota']) return [false, 'kuota voucher habis'];
        }
        $disc = $v['type'] === 'persen' ? intdiv($sub * $v['value'], 100) : min($sub, $v['value']); $vc = $v['code'];
    }
    return [true, ['unit' => $unit, 'strike' => $c['strike'], 'qty' => $qty, 'subtotal' => $sub, 'discount' => $disc, 'total' => $sub - $disc, 'voucher' => $vc]];
}

function mt_call(string $method, string $url, ?array $body = null, array $hdr = []): array {
    $c = curl_init($url);
    curl_setopt_array($c, [CURLOPT_RETURNTRANSFER => 1, CURLOPT_TIMEOUT => 25, CURLOPT_CUSTOMREQUEST => $method, CURLOPT_USERPWD => MIDTRANS_SERVER_KEY . ':',
        CURLOPT_HTTPHEADER => array_merge(['Accept: application/json', 'Content-Type: application/json'], $hdr)]);
    if ($body !== null) curl_setopt($c, CURLOPT_POSTFIELDS, json_encode($body));
    $r = curl_exec($c); $code = (int)curl_getinfo($c, CURLINFO_HTTP_CODE); curl_close($c);
    return [$code, json_decode((string)$r, true) ?: []];
}
function mt_snap_url(): string { return MIDTRANS_IS_PRODUCTION ? 'https://app.midtrans.com/snap/snap.js' : 'https://app.sandbox.midtrans.com/snap/snap.js'; }

/** Buat pesanan + token Snap. Total 0 (voucher 100%) langsung dianggap lunas. Mengembalikan [ok, data|pesan]. */
function pay_create(string $photoCode, int $qty, string $voucher): array {
    [$ok, $q] = pay_quote($qty, $voucher); if (!$ok) return [false, $q];
    if (MIDTRANS_SERVER_KEY === '' && $q['total'] > 0) return [false, 'kunci Midtrans belum diisi'];
    $db = pay_db(); $oid = 'PB-' . date('ymd') . '-' . strtoupper(bin2hex(random_bytes(4)));
    $status = $q['total'] === 0 ? 'paid' : 'pending'; $tok = '';
    if ($q['total'] > 0) {
        $hdr = []; $base = publicBaseUrl(); // pemberitahuan otomatis hanya bila alamat publik (bukan localhost)
        if (preg_match('#^https://#', $base)) $hdr[] = 'X-Override-Notification: ' . $base . '/api/pay.php?a=notify';
        [$hc, $r] = mt_call('POST', (MIDTRANS_IS_PRODUCTION ? 'https://app.midtrans.com' : 'https://app.sandbox.midtrans.com') . '/snap/v1/transactions', [
            'transaction_details' => ['order_id' => $oid, 'gross_amount' => $q['total']],
            'item_details' => [['id' => 'cetak', 'price' => $q['total'], 'quantity' => 1, 'name' => mb_substr('Cetak foto x' . $qty, 0, 50)]],
            'expiry' => ['unit' => 'minutes', 'duration' => pay_config()['expiry']],
        ], $hdr);
        $tok = (string)($r['token'] ?? ''); if ($hc >= 300 || $tok === '') return [false, 'gagal membuat pembayaran: ' . ($r['error_messages'][0] ?? "HTTP $hc")];
    }
    $st = $db->prepare('INSERT INTO pay_orders (order_id, photo_code, qty, unit_price, discount, voucher, total, status, snap_token, paid_at) VALUES (?,?,?,?,?,?,?,?,?, ' . ($status === 'paid' ? 'NOW()' : 'NULL') . ')');
    $st->bind_param('ssiiisiss', $oid, $photoCode, $qty, $q['unit'], $q['discount'], $q['voucher'], $q['total'], $status, $tok);
    if (!$st->execute()) return [false, 'gagal menyimpan pesanan']; $st->close();
    return [true, $q + ['order' => $oid, 'token' => $tok, 'clientKey' => MIDTRANS_CLIENT_KEY, 'snapUrl' => mt_snap_url()]];
}

/** Sinkronkan satu pesanan dengan Midtrans; bila lunas dan belum dicetak, cetak sekali saja. Mengembalikan status + job. */
function pay_finalize(string $oid): array {
    $db = pay_db(); $st = $db->prepare('SELECT * FROM pay_orders WHERE order_id = ?'); $st->bind_param('s', $oid); $st->execute();
    $o = $st->get_result()->fetch_assoc(); $st->close(); if (!$o) return ['status' => 'none'];
    if ($o['status'] === 'printed' && $o['job'] !== '') { // printer ternyata gagal (mis. offline): kembalikan ke antrean supaya penyapu/admin mencetak ulang
        $jf = __DIR__ . '/../data/print-jobs/' . preg_replace('/[^a-z0-9]/', '', $o['job']) . '.txt';
        if (is_file($jf) && preg_match('/^ERR: /m', (string)file_get_contents($jf))) { $db->query("UPDATE pay_orders SET status = 'paid' WHERE order_id = '" . $db->real_escape_string($oid) . "' AND status = 'printed'"); $o['status'] = 'paid'; }
    }
    if ($o['status'] === 'pending') {
        [$hc, $r] = mt_call('GET', (MIDTRANS_IS_PRODUCTION ? 'https://api.midtrans.com' : 'https://api.sandbox.midtrans.com') . '/v2/' . rawurlencode($oid) . '/status');
        $ts = (string)($r['transaction_status'] ?? ''); $paid = $ts === 'settlement' || ($ts === 'capture' && ($r['fraud_status'] ?? 'accept') === 'accept');
        if ($paid && (int)round((float)($r['gross_amount'] ?? 0)) === (int)$o['total']) { // jumlah dari Midtrans harus sama dengan total di server
            $u = $db->prepare("UPDATE pay_orders SET status = 'paid', paid_at = NOW() WHERE order_id = ? AND status = 'pending'"); $u->bind_param('s', $oid); $u->execute(); $u->close(); $o['status'] = 'paid';
        } elseif (in_array($ts, ['deny', 'cancel', 'expire', 'failure'], true)) {
            $u = $db->prepare("UPDATE pay_orders SET status = 'failed' WHERE order_id = ? AND status = 'pending'"); $u->bind_param('s', $oid); $u->execute(); $u->close(); return ['status' => 'failed'];
        } else return ['status' => 'pending'];
    }
    if ($o['status'] === 'paid') { // klaim cetak secara atomik: hanya satu pemanggil yang lolos (kios, notifikasi, atau polling ulang)
        $u = $db->prepare("UPDATE pay_orders SET status = 'printing' WHERE order_id = ? AND status = 'paid'"); $u->bind_param('s', $oid); $u->execute(); $got = $u->affected_rows === 1; $u->close();
        if ($got) {
            $p = $db->prepare('SELECT image_url FROM photos WHERE download_code = ? LIMIT 1'); $p->bind_param('s', $o['photo_code']); $p->execute(); $ph = $p->get_result()->fetch_assoc(); $p->close();
            $f = $ph ? realpath(UPLOAD_DIR . '/' . basename((string)$ph['image_url'])) : false;
            $jd = __DIR__ . '/../data/print-jobs'; if (!is_dir($jd)) @mkdir($jd, 0775, true);
            $job = bin2hex(random_bytes(6)); $s = print_settings(); $s['copies'] = (int)$o['qty'];
            [$ok, $msg] = $f ? print_photo($f, $s, "$jd/$job.txt") : [false, 'foto tidak ada'];
            $u = $db->prepare('UPDATE pay_orders SET status = ?, job = ?, printed_at = ' . ($ok ? 'NOW()' : 'NULL') . ' WHERE order_id = ?'); $ns = $ok ? 'printed' : 'paid';
            $u->bind_param('sss', $ns, $job, $oid); $u->execute(); $u->close();
            return $ok ? ['status' => 'printed', 'job' => $job] : ['status' => 'paid', 'error' => $msg]; // gagal: tetap 'paid', polling berikut mencoba lagi
        }
        $o['status'] = 'printing';
    }
    $j = $db->prepare('SELECT status, job FROM pay_orders WHERE order_id = ?'); $j->bind_param('s', $oid); $j->execute(); $r = $j->get_result()->fetch_assoc(); $j->close();
    return ['status' => $r['status'], 'job' => $r['job']];
}

/** Batalkan pesanan yang belum dibayar (tamu menutup jendela bayar): batalkan di Midtrans, bebaskan kuota voucher. */
function pay_cancel(string $oid): bool {
    $db = pay_db(); $st = $db->prepare("SELECT status FROM pay_orders WHERE order_id = ?"); $st->bind_param('s', $oid); $st->execute(); $o = $st->get_result()->fetch_assoc(); $st->close();
    if (!$o || $o['status'] !== 'pending') return false;
    mt_call('POST', (MIDTRANS_IS_PRODUCTION ? 'https://api.midtrans.com' : 'https://api.sandbox.midtrans.com') . '/v2/' . rawurlencode($oid) . '/cancel');
    $u = $db->prepare("UPDATE pay_orders SET status = 'failed' WHERE order_id = ? AND status = 'pending'"); $u->bind_param('s', $oid); $u->execute(); $u->close(); return true;
}

/** Penyapu antrean: cetak semua pesanan LUNAS yang belum tercetak (printer sempat mati/habis kertas). Dibatasi tiap 20 detik dan 5 pesanan sekali jalan; berhenti di kegagalan pertama.
 *  $force = true (tombol admin) melewati batas waktu. Tidak ada batas umur: antrean menunggu sampai printer menyala. */
function pay_sweep(bool $force = false): array {
    $db = pay_db(); $lock = __DIR__ . '/../data/print-sweep.txt'; $res = ['done' => 0, 'failed' => 0];
    if (!$force && is_file($lock) && time() - filemtime($lock) < 20) return $res;
    @file_put_contents($lock, (string)time());
    // 'printed' dengan job ERR (printer offline) dikembalikan ke antrean oleh pay_finalize
    $r = $db->query("SELECT order_id, status FROM pay_orders WHERE (status = 'pending' AND created_at < NOW() - INTERVAL 2 MINUTE AND created_at > NOW() - INTERVAL 1 DAY) OR status = 'paid' OR (status = 'printing' AND paid_at < NOW() - INTERVAL 3 MINUTE) OR (status = 'printed' AND printed_at > NOW() - INTERVAL 1 DAY AND job <> '') ORDER BY created_at LIMIT 5");
    if (!$r) return $res;
    while ($row = $r->fetch_assoc()) {
        $id = $row['order_id'];
        if ($row['status'] === 'printing') $db->query("UPDATE pay_orders SET status = 'paid' WHERE order_id = '" . $db->real_escape_string($id) . "' AND status = 'printing'");
        $f = pay_finalize($id);
        if (($f['status'] ?? '') === 'printed' && $row['status'] !== 'printed') $res['done']++;
        elseif (!empty($f['error'])) { $res['failed']++; break; } // printer masih bermasalah: jangan menghujani
    }
    return $res;
}

/** Cetak ulang manual (admin): pesanan lunas apa pun dicetak lagi. */
function pay_reprint(string $oid): array {
    $db = pay_db(); $u = $db->prepare("UPDATE pay_orders SET status = 'paid' WHERE order_id = ? AND status IN ('printed','paid')"); $u->bind_param('s', $oid); $u->execute(); $ok = $u->affected_rows >= 0; $u->close();
    $st = $db->prepare('SELECT status FROM pay_orders WHERE order_id = ?'); $st->bind_param('s', $oid); $st->execute(); $o = $st->get_result()->fetch_assoc(); $st->close();
    if (!$o || $o['status'] !== 'paid') return ['status' => $o['status'] ?? 'none', 'error' => 'pesanan belum lunas'];
    return pay_finalize($oid);
}

/** Daftar pesanan terbaru + ringkasan pendapatan (admin). Jumlah pemakaian voucher: used[KODE]. */
function pay_orders(int $lim = 40): array {
    pay_sweep(); $db = pay_db(); $rows = []; $lim = min(500, max(1, $lim));
    $r = $db->query('SELECT order_id, photo_code, qty, total, discount, voucher, status, job, created_at FROM pay_orders ORDER BY created_at DESC LIMIT ' . $lim);
    $q = 0;
    while ($r && ($row = $r->fetch_assoc())) {
        if ($row['status'] === 'printed' && $row['job'] !== '') { // job gagal (printer mati) = masih antre
            $jf = __DIR__ . '/../data/print-jobs/' . preg_replace('/[^a-z0-9]/', '', $row['job']) . '.txt';
            if (is_file($jf) && preg_match('/^ERR: /m', (string)file_get_contents($jf))) $row['status'] = 'paid';
        }
        if (in_array($row['status'], ['paid', 'printing'], true)) $q++;
        unset($row['job']); $rows[] = $row;
    }
    $sum = $db->query("SELECT COALESCE(SUM(CASE WHEN DATE(paid_at)=CURDATE() THEN total END),0) today, COALESCE(SUM(total),0) allt, COUNT(*) n, COALESCE(SUM(qty),0) sheets FROM pay_orders WHERE status IN ('paid','printing','printed')")->fetch_assoc();
    $used = []; $u = $db->query("SELECT voucher, COUNT(*) n FROM pay_orders WHERE voucher <> '' AND status IN ('paid','printing','printed') GROUP BY voucher");
    while ($u && ($row = $u->fetch_assoc())) $used[$row['voucher']] = (int)$row['n'];
    $sum['queue'] = $q;
    $daily = []; $d = $db->query("SELECT DATE(paid_at) d, COUNT(*) n, SUM(qty) sheets, SUM(total) total, SUM(discount) disc FROM pay_orders WHERE status IN ('paid','printing','printed') AND paid_at >= CURDATE() - INTERVAL 6 DAY GROUP BY DATE(paid_at) ORDER BY d DESC");
    while ($d && ($row = $d->fetch_assoc())) $daily[] = $row;
    $cnt = []; $c = $db->query('SELECT status, COUNT(*) n FROM pay_orders GROUP BY status'); while ($c && ($row = $c->fetch_assoc())) $cnt[$row['status']] = (int)$row['n'];
    return ['orders' => $rows, 'sum' => $sum, 'used' => $used, 'daily' => $daily, 'counts' => $cnt];
}
