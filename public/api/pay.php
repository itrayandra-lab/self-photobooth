<?php
/**
 * Cetak berbayar (Midtrans Snap). Publik: info, quote, create, status, notify. Admin: vouchers.
 *   GET  ?a=info                      -> {enabled, price, strike, maxQty}
 *   POST ?a=quote  {qty, voucher}     -> hitungan harga (server)
 *   POST ?a=create {code, qty, voucher} -> {order, token, total, clientKey, snapUrl}  (total 0 = langsung lunas)
 *   GET  ?a=status&order=..           -> sinkron ke Midtrans; bila lunas cetak sekali -> {status, job}
 *   POST ?a=notify                    -> webhook Midtrans (signature_key diperiksa)
 *   GET/POST ?a=vouchers              -> admin: teks voucher
 */
header('Content-Type: application/json; charset=utf-8'); header('Cache-Control: no-store');
require_once __DIR__ . '/../../lib/config.php';
require_once __DIR__ . '/../../lib/pay.php';
$a = $_GET['a'] ?? ''; $in = json_decode(file_get_contents('php://input') ?: '[]', true) ?: [];
function out($d, int $c = 200) { http_response_code($c); echo json_encode($d); exit; }

if ($a === 'info') { pay_sweep(); out(['ok' => true] + pay_config()); }
if ($a === 'photo') { // publik: gambar foto dari kode (untuk halaman cetak.html)
    $c = preg_replace('/[^\w-]/', '', (string)($_GET['code'] ?? '')); $st = pay_db()->prepare('SELECT image_url FROM photos WHERE download_code = ? LIMIT 1'); $st->bind_param('s', $c); $st->execute(); $r = $st->get_result()->fetch_assoc();
    $r ? out(['ok' => true, 'img' => str_starts_with((string)$r['image_url'], '/') ? $r['image_url'] : '/uploads/' . basename((string)$r['image_url'])]) : out(['ok' => false, 'error' => 'foto tidak ada'], 404);
}
if ($a === 'quote') { [$ok, $r] = pay_quote((int)($in['qty'] ?? 0), (string)($in['voucher'] ?? '')); $ok ? out(['ok' => true] + $r) : out(['ok' => false, 'error' => $r], 400); }
if ($a === 'create') {
    $code = (string)($in['code'] ?? ''); if (!preg_match('/^[\w-]{4,50}$/', $code)) out(['ok' => false, 'error' => 'kode foto tidak valid'], 400);
    $st = pay_db()->prepare('SELECT 1 FROM photos WHERE download_code = ? LIMIT 1'); $st->bind_param('s', $code); $st->execute();
    if (!$st->get_result()->fetch_row()) out(['ok' => false, 'error' => 'foto tidak ada'], 404);
    [$ok, $r] = pay_create($code, (int)($in['qty'] ?? 0), (string)($in['voucher'] ?? ''));
    if (!$ok) out(['ok' => false, 'error' => $r], 400);
    if ($r['total'] === 0) $r += ['final' => pay_finalize($r['order'])]; // voucher 100%: tanpa Midtrans
    out(['ok' => true] + $r);
}
if ($a === 'status') { $o = preg_replace('/[^A-Za-z0-9-]/', '', (string)($_GET['order'] ?? '')); out(['ok' => true] + pay_finalize($o)); }
if ($a === 'notify') {
    $oid = (string)($in['order_id'] ?? ''); $sig = (string)($in['signature_key'] ?? '');
    $calc = hash('sha512', $oid . ($in['status_code'] ?? '') . ($in['gross_amount'] ?? '') . MIDTRANS_SERVER_KEY);
    if (MIDTRANS_SERVER_KEY === '' || !hash_equals($calc, $sig)) out(['ok' => false, 'error' => 'tanda tangan salah'], 403);
    pay_finalize($oid); out(['ok' => true]); // pemberitahuan berulang aman: cetak diklaim atomik
}
if ($a === 'cancel') { $o = preg_replace('/[^A-Za-z0-9-]/', '', (string)($in['order'] ?? '')); out(['ok' => pay_cancel($o)]); }
if ($a === 'orders' || $a === 'reprint' || $a === 'flush') {
    require_once __DIR__ . '/../../lib/auth.php'; AdminAuth::requireAuth();
    if ($a === 'flush') out(['ok' => true] + pay_sweep(true) + ['queue' => pay_orders()['sum']['queue']]);
    if ($a === 'reprint') { $o = preg_replace('/[^A-Za-z0-9-]/', '', (string)($in['order'] ?? '')); out(['ok' => true] + pay_reprint($o)); }
    out(['ok' => true] + pay_orders((int)($_GET['lim'] ?? 40)));
}
if ($a === 'env') { // admin: kesiapan Midtrans (tanpa membuka kunci)
    require_once __DIR__ . '/../../lib/auth.php'; AdminAuth::requireAuth();
    $b = publicBaseUrl(); out(['ok' => true, 'production' => MIDTRANS_IS_PRODUCTION, 'serverKey' => MIDTRANS_SERVER_KEY !== '', 'clientKey' => MIDTRANS_CLIENT_KEY !== '', 'base' => $b, 'https' => (bool)preg_match('#^https://#', $b), 'notify' => $b . '/api/pay.php?a=notify']);
}
if ($a === 'vouchers') {
    require_once __DIR__ . '/../../lib/auth.php'; AdminAuth::requireAuth();
    if ($_SERVER['REQUEST_METHOD'] === 'POST') out(['ok' => voucher_save((string)($in['text'] ?? ''))]);
    out(['ok' => true, 'text' => voucher_text(), 'used' => pay_orders()['used']]);
}
out(['ok' => false, 'error' => 'aksi tidak dikenal'], 400);
