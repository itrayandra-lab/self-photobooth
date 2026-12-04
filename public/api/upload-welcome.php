<?php
/**
 * API: Upload Welcome Screen Asset
 * POST /api/upload-welcome.php
 *
 * Input (multipart/form-data):
 *   - asset: file
 *   - slot:  string ("video" | "frame" | "button")
 *
 * slot "video"  → background-frame-welcome.mp4 (looping background video)
 * slot "frame"  → background-frame-welcome.png (decorative gold-arch overlay)
 * slot "button" → tombol-start.png (touch-to-start button graphic)
 *
 * Saves file to disk (replacing the shipped default / previous upload,
 * backed up into assets/welcome/old/) and persists the URL into the
 * `_system_settings` row via settings.php's SettingsManager-managed keys
 * (welcome_video_url / welcome_frame_url / welcome_button_url).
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

const WELCOME_SLOTS = [
    'video'  => ['settingKey' => 'welcome_video_url',  'basename' => 'background-frame-welcome', 'kind' => 'video'],
    'frame'  => ['settingKey' => 'welcome_frame_url',  'basename' => 'background-frame-welcome', 'kind' => 'image'],
    'button' => ['settingKey' => 'welcome_button_url', 'basename' => 'tombol-start',              'kind' => 'image'],
];

try {
    if (empty($_FILES['asset'])) {
        http_response_code(400);
        echo json_encode(['error' => 'No asset file uploaded']);
        exit;
    }

    $slot = $_POST['slot'] ?? '';
    if (!isset(WELCOME_SLOTS[$slot])) {
        http_response_code(400);
        echo json_encode(['error' => 'Invalid slot. Must be video, frame, or button']);
        exit;
    }
    $cfg = WELCOME_SLOTS[$slot];

    $file = $_FILES['asset'];
    if ($file['error'] !== UPLOAD_ERR_OK) {
        http_response_code(400);
        echo json_encode(['error' => 'Upload error: ' . $file['error']]);
        exit;
    }

    $finfo = finfo_open(FILEINFO_MIME_TYPE);
    $mime = finfo_file($finfo, $file['tmp_name']);
    finfo_close($finfo);

    if ($cfg['kind'] === 'video') {
        // Video slot: mp4 only, capped at 50MB
        $maxBytes = 50 * 1024 * 1024;
        if ($mime !== 'video/mp4') {
            http_response_code(400);
            echo json_encode(['error' => 'Hanya file MP4 yang diizinkan untuk video welcome']);
            exit;
        }
        if ($file['size'] > $maxBytes) {
            http_response_code(400);
            echo json_encode(['error' => 'Ukuran video maksimal 50MB']);
            exit;
        }
        $ext = 'mp4';
    } else {
        // Image slots (frame overlay / start button): PNG or WEBP, capped at 10MB
        $maxBytes = 10 * 1024 * 1024;
        $allowed = ['image/png' => 'png', 'image/webp' => 'webp'];
        if (!isset($allowed[$mime])) {
            http_response_code(400);
            echo json_encode(['error' => 'Hanya PNG atau WEBP yang diizinkan']);
            exit;
        }
        if ($file['size'] > $maxBytes) {
            http_response_code(400);
            echo json_encode(['error' => 'Ukuran gambar maksimal 10MB']);
            exit;
        }
        $ext = $allowed[$mime];
    }

    $welcomeDir = dirname(__DIR__) . '/assets/welcome';
    if (!is_dir($welcomeDir)) {
        mkdir($welcomeDir, 0755, true);
    }

    // Back up the previous file (shipped default or earlier upload) to old/,
    // same convention as upload-frame.php / upload-logo.php.
    $oldDir = $welcomeDir . '/old';
    if (!is_dir($oldDir)) {
        mkdir($oldDir, 0755, true);
    }
    $existing = glob($welcomeDir . '/' . $cfg['basename'] . '.*');
    foreach ($existing as $old) {
        if (!is_file($old)) continue;
        $bn = basename($old);
        $newBn = file_exists($oldDir . '/' . $bn)
            ? pathinfo($bn, PATHINFO_FILENAME) . '_' . time() . '.' . pathinfo($bn, PATHINFO_EXTENSION)
            : $bn;
        @rename($old, $oldDir . '/' . $newBn);
    }

    $filename = $cfg['basename'] . '.' . $ext;
    $dest = $welcomeDir . '/' . $filename;
    if (!move_uploaded_file($file['tmp_name'], $dest)) {
        throw new Exception('Failed to move uploaded file');
    }
    chmod($dest, 0644);

    $url = '/assets/welcome/' . $filename . '?v=' . time();
    $savedUrl = '/assets/welcome/' . $filename;

    // Persist to settings (_system_settings JSON row), preserving other keys.
    $dbError = null;
    try {
        $db = Database::getInstance();
        $key = '_system_settings';
        $existingContent = [];
        $existingId = null;
        $stmt = $db->prepare('SELECT id, content FROM plus WHERE title = ? LIMIT 1');
        $stmt->bind_param('s', $key);
        $stmt->execute();
        $r = $stmt->get_result();
        $row = $r->fetch_assoc();
        $stmt->close();
        if ($row) {
            $existingId = (int)$row['id'];
            if (!empty($row['content'])) {
                $decoded = json_decode($row['content'], true);
                if (is_array($decoded)) $existingContent = $decoded;
            }
        }
        $existingContent[$cfg['settingKey']] = $savedUrl;
        $json = json_encode($existingContent, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);

        if ($existingId !== null) {
            $stmt = $db->prepare('UPDATE plus SET content = ?, updated_at = NOW() WHERE id = ?');
            $stmt->bind_param('si', $json, $existingId);
            $stmt->execute();
            $stmt->close();
        } else {
            $stmt = $db->prepare('INSERT INTO plus (title, content, is_active, sort_order) VALUES (?, ?, 1, 0)');
            $stmt->bind_param('ss', $key, $json);
            $stmt->execute();
            $stmt->close();
        }
    } catch (Throwable $e) {
        $dbError = $e->getMessage();
        error_log('[upload-welcome] DB save failed for ' . $slot . ': ' . $dbError);
    }

    $response = [
        'success' => true,
        'slot' => $slot,
        'setting_key' => $cfg['settingKey'],
        'filename' => $filename,
        'url' => $url,
        'saved_url' => $savedUrl,
    ];
    if ($dbError !== null) {
        $response['warning'] = 'File uploaded but settings save failed: ' . $dbError;
    }

    echo json_encode($response);

} catch (Exception $e) {
    http_response_code(500);
    echo json_encode(['error' => $e->getMessage()]);
}
