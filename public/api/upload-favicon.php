<?php
/**
 * API: Upload Favicon
 * POST /api/upload-favicon.php   (multipart: favicon=<file>)
 *
 * Saves to assets/img/favicon.<ext> (previous one is backed up into
 * assets/img/old/) and stores the URL in `_system_settings` as favicon_url.
 */

header('Content-Type: application/json');
require_once __DIR__ . '/../../lib/config.php';
require_once __DIR__ . '/../../lib/auth.php';
AdminAuth::requireAuth();
require_once __DIR__ . '/../../lib/db.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed']);
    exit;
}

try {
    if (empty($_FILES['favicon']) || $_FILES['favicon']['error'] !== UPLOAD_ERR_OK) {
        http_response_code(400);
        echo json_encode(['error' => 'Upload error atau file kosong']);
        exit;
    }
    $file = $_FILES['favicon'];

    if ($file['size'] > 2 * 1024 * 1024) {
        http_response_code(400);
        echo json_encode(['error' => 'Ukuran favicon maksimal 2MB']);
        exit;
    }

    $finfo = finfo_open(FILEINFO_MIME_TYPE);
    $mime = finfo_file($finfo, $file['tmp_name']);
    finfo_close($finfo);
    $allowed = [
        'image/png' => 'png',
        'image/webp' => 'webp',
        'image/jpeg' => 'jpg',
        'image/x-icon' => 'ico',
        'image/vnd.microsoft.icon' => 'ico',
    ];
    if (!isset($allowed[$mime])) {
        http_response_code(400);
        echo json_encode(['error' => 'Hanya PNG, WEBP, JPG, atau ICO yang diizinkan']);
        exit;
    }
    $ext = $allowed[$mime];

    $imgDir = PUBLIC_DIR . '/assets/img';
    $oldDir = $imgDir . '/old';
    if (!is_dir($oldDir)) mkdir($oldDir, 0755, true);

    foreach (glob($imgDir . '/favicon.*') as $old) {
        if (is_file($old)) {
            @rename($old, $oldDir . '/favicon_' . time() . '.' . pathinfo($old, PATHINFO_EXTENSION));
        }
    }

    $filename = 'favicon.' . $ext;
    $dest = $imgDir . '/' . $filename;
    if (!move_uploaded_file($file['tmp_name'], $dest)) {
        throw new Exception('Failed to move uploaded file');
    }
    chmod($dest, 0644);
    $savedUrl = '/assets/img/' . $filename;

    $db = Database::getInstance();
    $key = '_system_settings';
    $content = [];
    $id = null;
    $stmt = $db->prepare('SELECT id, content FROM plus WHERE title = ? LIMIT 1');
    $stmt->bind_param('s', $key);
    $stmt->execute();
    $row = $stmt->get_result()->fetch_assoc();
    $stmt->close();
    if ($row) {
        $id = (int)$row['id'];
        $decoded = json_decode($row['content'] ?? '', true);
        if (is_array($decoded)) $content = $decoded;
    }
    $content['favicon_url'] = $savedUrl;
    $json = json_encode($content, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

    if ($id !== null) {
        $stmt = $db->prepare('UPDATE plus SET content = ?, updated_at = NOW() WHERE id = ?');
        $stmt->bind_param('si', $json, $id);
    } else {
        $stmt = $db->prepare('INSERT INTO plus (title, content, is_active, sort_order) VALUES (?, ?, 1, 0)');
        $stmt->bind_param('ss', $key, $json);
    }
    $stmt->execute();
    $stmt->close();

    echo json_encode([
        'success' => true,
        'saved_url' => $savedUrl,
        'url' => $savedUrl . '?v=' . time(),
    ]);
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode(['error' => $e->getMessage()]);
}
