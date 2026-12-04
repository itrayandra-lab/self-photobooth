<?php
/**
 * API: Send WhatsApp Message
 * POST /api/send-whatsapp.php
 *
 * Input (JSON):
 *   - whatsappNumber: string
 *   - name: string
 *   - imageUrl: string
 */

header('Content-Type: application/json');
require_once __DIR__ . '/../../lib/config.php';
require_once __DIR__ . '/../../lib/waha.php';

// WAHA media requests can be slow; give the script enough time to finish
set_time_limit(90);

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed']);
    exit;
}

try {
    $input = json_decode(file_get_contents('php://input'), true);

    $whatsappNumber = $input['whatsappNumber'] ?? '';
    $name = $input['name'] ?? '';
    $imageUrl = $input['imageUrl'] ?? '';
    $photoId = $input['id'] ?? null; // optional: 'db:123' or 'local:abc'

    if (empty($whatsappNumber)) {
        http_response_code(400);
        echo json_encode(['error' => 'Nomor WhatsApp wajib diisi']);
        exit;
    }

    if (empty($imageUrl)) {
        http_response_code(400);
        echo json_encode(['error' => 'Image URL is required']);
        exit;
    }

    // Persist name/WhatsApp to the photo record so admin can display them.
    // imageUrl is unique per photo (e.g. /uploads/photo_strip_1785913071_xxx.png)
    // and the relative path is what gets stored in the DB.
    if (!empty($imageUrl) && (!empty($name) || !empty($whatsappNumber))) {
        try {
            require_once __DIR__ . '/../../lib/db.php';
            $db = Database::getInstance();

            // Strip BASE_URL prefix if present so we match the stored relative path
            $lookupUrl = $imageUrl;
            if (defined('BASE_URL') && strpos($lookupUrl, BASE_URL) === 0) {
                $lookupUrl = substr($lookupUrl, strlen(BASE_URL));
            }

            // Prefer exact ID lookup (more reliable), fall back to image_url
            $updated = false;
            if ($photoId && strpos($photoId, 'db:') === 0) {
                $numericId = intval(substr($photoId, 3));
                if ($numericId > 0) {
                    $stmt = $db->prepare("UPDATE photos SET name = ?, whatsapp_number = ? WHERE id = ?");
                    $stmt->bind_param('ssi', $name, $whatsappNumber, $numericId);
                    $stmt->execute();
                    $updated = $stmt->affected_rows > 0 || $stmt->errno === 0;
                    $stmt->close();
                }
            }

            if (!$updated) {
                $stmt = $db->prepare("UPDATE photos SET name = ?, whatsapp_number = ? WHERE image_url = ?");
                $stmt->bind_param('sss', $name, $whatsappNumber, $lookupUrl);
                $stmt->execute();
                $stmt->close();
            }
        } catch (Throwable $e) {
            // Non-fatal: don't fail the WA send just because metadata save failed
            error_log('[send-whatsapp] Failed to update photo record: ' . $e->getMessage());
        }
    }

    // First, check if WAHA session is healthy
    $sessionCheck = WahaClient::checkSession();
    if (!$sessionCheck['success'] || ($sessionCheck['status'] ?? '') !== 'WORKING') {
        http_response_code(503);
        echo json_encode([
            'error' => 'Layanan WhatsApp sedang tidak tersedia (session: ' . ($sessionCheck['status'] ?? 'unknown') . ')',
            'details' => 'Silakan scan QR code di WAHA dashboard untuk mengaktifkan session.',
            'session' => $sessionCheck,
        ]);
        exit;
    }

    // Send photo strip + friendly message to user
    $result = WahaClient::sendPhotoWithMessage($whatsappNumber, $name, $imageUrl);

    if (!$result['success']) {
        http_response_code(502);
        $mode = $result['fallback'] ?? 'media';
        $errMsg = $result['mediaError']['message'] ?? ($result['error'] ?? 'Unknown error');
        echo json_encode([
            'error' => 'Gagal kirim ke WhatsApp: ' . $errMsg,
            'fallback' => $mode,
        ]);
        exit;
    }

    // Send notification to admin
    WahaClient::sendNotification($name, $whatsappNumber, $imageUrl);

    echo json_encode([
        'success' => true,
        'mode' => $result['fallback'] ?? 'media',
    ]);

} catch (Exception $e) {
    http_response_code(500);
    echo json_encode(['error' => 'Server error: ' . $e->getMessage()]);
}
