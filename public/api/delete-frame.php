<?php
/**
 * API: Delete Frame Image
 * POST /api/delete-frame.php
 *
 * Deletes: file + frames DB table + plus.content available_frames
 *
 * Input (JSON):
 *   - frame_key: string (e.g. "frame_2")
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
    $raw = file_get_contents('php://input');
    $input = json_decode($raw, true) ?? [];
    $frameKey = trim($input['frame_key'] ?? '');

    if ($frameKey === '') {
        http_response_code(400);
        echo json_encode(['error' => 'frame_key is required']);
        exit;
    }

    // Security: prevent path traversal — only allow safe chars
    $safeKey = preg_replace('/[^a-zA-Z0-9_\-]/', '', $frameKey);
    if ($safeKey === '' || $safeKey !== $frameKey) {
        http_response_code(400);
        echo json_encode(['error' => 'Invalid frame key']);
        exit;
    }

    // Never leave the public flow without a valid active frame.
    $db = Database::getInstance();
    $settingsKey = '_system_settings';
    $settingsStmt = $db->prepare('SELECT content FROM plus WHERE title = ? LIMIT 1');
    $settingsStmt->bind_param('s', $settingsKey);
    $settingsStmt->execute();
    $settingsRow = $settingsStmt->get_result()->fetch_assoc();
    $settingsStmt->close();
    $settings = $settingsRow && !empty($settingsRow['content'])
        ? (json_decode($settingsRow['content'], true) ?: [])
        : [];
    if (($settings['active_frame'] ?? 'frame_2') === $safeKey) {
        http_response_code(400);
        echo json_encode(['error' => 'Frame aktif tidak boleh dihapus. Aktifkan frame lain terlebih dahulu.']);
        exit;
    }
    $countResult = $db->query('SELECT COUNT(*) AS total FROM frames');
    $countRow = $countResult ? $countResult->fetch_assoc() : null;
    $frameCount = (int)($countRow['total'] ?? 0);
    if ($frameCount <= 1) {
        http_response_code(400);
        echo json_encode(['error' => 'Minimal harus ada satu frame tersimpan.']);
        exit;
    }

    $framesDir = FRAMES_DIR;
    $oldDir = $framesDir . '/old';
    if (!is_dir($oldDir)) {
        mkdir($oldDir, 0755, true);
    }

    $deleted = [];
    $errors = [];

    // 1. Delete physical file, move to old/
    foreach (['png', 'jpg', 'webp'] as $ext) {
        $file = $framesDir . '/' . $safeKey . '.' . $ext;
        if (file_exists($file)) {
            $backupName = $safeKey . '.' . $ext;
            $backupPath = $oldDir . '/' . $backupName;
            if (file_exists($backupPath)) {
                $backupName = $safeKey . '_' . time() . '.' . $ext;
                $backupPath = $oldDir . '/' . $backupName;
            }
            if (@rename($file, $backupPath)) {
                $deleted[] = $backupName;
            } else {
                $errors[] = $safeKey . '.' . $ext;
            }
        }
    }

    if (empty($deleted) && !empty($errors)) {
        http_response_code(500);
        echo json_encode(['error' => 'Failed to delete file: ' . implode(', ', $errors)]);
        exit;
    }

    // 2. Delete from frames DB table
    $stmt = $db->prepare('DELETE FROM frames WHERE frame_key = ?');
    $stmt->bind_param('s', $safeKey);
    $stmt->execute();
    $stmt->close();

    // 3. Remove from plus.content available_frames snapshot
    $settingsKey = '_system_settings';
    $stmt = $db->prepare('SELECT content FROM plus WHERE title = ?');
    $stmt->bind_param('s', $settingsKey);
    $stmt->execute();
    $r = $stmt->get_result();
    $row = $r->fetch_assoc();
    $stmt->close();

    if ($row && !empty($row['content'])) {
        $content = json_decode($row['content'], true);
        if (is_array($content) && isset($content['available_frames']) && is_array($content['available_frames'])) {
            unset($content['available_frames'][$safeKey]);
            $newContent = json_encode($content, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            $stmt = $db->prepare(
                'INSERT INTO plus (title, content, is_active, sort_order) VALUES (?, ?, 1, 0)'
                .                 ' ON DUPLICATE KEY UPDATE content = VALUES(content), updated_at = NOW()'
            );
            $stmt->bind_param('ss', $settingsKey, $newContent);
            $stmt->execute();
            $stmt->close();
        }
    }

    echo json_encode([
        'success' => true,
        'deleted' => $deleted,
    ]);

} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode(['error' => $e->getMessage()]);
}
