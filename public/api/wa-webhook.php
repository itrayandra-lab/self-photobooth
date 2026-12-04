<?php
/**
 * Webhook WhatsApp (WAHA, event "message"): tamu menekan tombol di HP remote -> WhatsApp terbuka dengan teks "FOTO <kode>"
 * ke nomor booth -> pesan masuk ke sini -> nomor pengirim disimpan ke database foto (database marketing) -> foto dibalas otomatis.
 * Daftarkan di WAHA: webhook URL ke /api/wa-webhook.php, event "message".
 */
header('Content-Type: application/json');
require_once __DIR__ . '/../../lib/config.php';
require_once __DIR__ . '/../../lib/db.php';
require_once __DIR__ . '/../../lib/waha.php';

$in = json_decode(file_get_contents('php://input'), true) ?: [];
$p = $in['payload'] ?? [];
if (($in['event'] ?? '') !== 'message' || !empty($p['fromMe'])) { echo '{"ok":true,"skip":1}'; exit; }
if (!preg_match('/\b(pb_[A-Za-z0-9]{4,40})/i', (string)($p['body'] ?? ''), $m)) { echo '{"ok":true,"skip":2}'; exit; }

// nomor pengirim: "62812...@c.us"; akun @lid memakai nomor asli di data mentah bila ada
$from = (string)($p['from'] ?? '');
if (!str_ends_with($from, '@c.us')) $from = (string)($p['_data']['key']['senderPn'] ?? $p['_data']['key']['remoteJidAlt'] ?? $from);
if (str_ends_with($from, '@lid')) { // WAHA menyediakan pemetaan LID -> nomor telepon
    $c = curl_init(rtrim(WAHA_API_URL, '/') . '/' . rawurlencode(WAHA_SESSION) . '/lids/' . rawurlencode($from));
    curl_setopt_array($c, [CURLOPT_HTTPHEADER => ['X-Api-Key: ' . WAHA_API_KEY], CURLOPT_RETURNTRANSFER => 1, CURLOPT_TIMEOUT => 15]);
    $pn = (string)(json_decode((string)curl_exec($c), true)['pn'] ?? ''); curl_close($c);
    if ($pn) $from = $pn;
}
if (str_ends_with($from, '@lid')) { echo '{"ok":false,"error":"nomor asli tidak ditemukan"}'; exit; }
$num = preg_replace('/\D/', '', explode('@', $from)[0]);
if (strlen($num) < 9 || strlen($num) > 15) { echo '{"ok":false,"error":"nomor tidak terbaca"}'; exit; }

$db = Database::getInstance();
$st = $db->prepare('SELECT id, image_url, name FROM photos WHERE download_code = ? LIMIT 1');
$st->bind_param('s', $m[1]); $st->execute();
$ph = $st->get_result()->fetch_assoc(); $st->close();
if (!$ph) { echo '{"ok":false,"error":"foto tidak ada"}'; exit; }

$up = $db->prepare('UPDATE photos SET whatsapp_number = ? WHERE id = ?');
$up->bind_param('si', $num, $ph['id']); $up->execute(); $up->close();
$r = WahaClient::sendPhotoWithMessage($num, (string)$ph['name'], $ph['image_url']);
echo json_encode(['ok' => !empty($r['success'])]);
