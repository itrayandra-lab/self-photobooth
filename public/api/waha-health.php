<?php
/**
 * API: WAHA Health Check
 * GET /api/waha-health.php
 *
 * Public (kiosk uses it): only success + status. The WAHA URL, session name and
 * raw session data (includes the linked phone number) are returned to a logged-in admin only.
 */

header('Content-Type: application/json');
header('Cache-Control: no-store');
require_once __DIR__ . '/../../lib/config.php';
require_once __DIR__ . '/../../lib/auth.php';
require_once __DIR__ . '/../../lib/waha.php';

try {
    $sessionCheck = WahaClient::checkSession();
    $status = $sessionCheck['status'] ?? 'unknown';
    $out = [
        'success' => $sessionCheck['success'] && $status === 'WORKING',
        'status' => $status,
    ];
    if (AdminAuth::isLoggedIn()) {
        $out['session'] = WAHA_SESSION;
        $out['api_url'] = WAHA_API_URL;
        $out['raw'] = $sessionCheck['raw'] ?? null;
    }
    echo json_encode($out);
} catch (Exception $e) {
    http_response_code(500);
    echo json_encode(['success' => false, 'error' => 'Health check failed']);
}
