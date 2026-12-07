<?php
/**
 * API: Upload Frame Image
 * POST /api/upload-frame.php
 *
 * Input (multipart/form-data):
 *   - frame: file (PNG/WEBP with transparent photo holes)
 *   - name:  string (optional, frame key name, defaults to filename without ext)
 *
 * Saves to filesystem + inserts into frames DB table.
 */

header('Content-Type: application/json');
require_once __DIR__ . '/../../lib/config.php';
require_once __DIR__ . '/../../lib/auth.php';
AdminAuth::requireAuth();
require_once __DIR__ . '/../../lib/db.php';
require_once __DIR__ . '/../../lib/image.php';

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed']);
    exit;
}

try {
    if (empty($_FILES['frame'])) {
        http_response_code(400);
        echo json_encode(['error' => 'No frame file uploaded']);
        exit;
    }

    $file = $_FILES['frame'];
    if ($file['error'] !== UPLOAD_ERR_OK) {
        http_response_code(400);
        echo json_encode(['error' => 'Upload error: ' . $file['error']]);
        exit;
    }

    // Frames need transparent photo holes so the two live photos can show
    // through. JPG cannot preserve alpha and is therefore rejected.
    $allowed = ['image/png', 'image/webp'];
    $finfo = finfo_open(FILEINFO_MIME_TYPE);
    $mime = finfo_file($finfo, $file['tmp_name']);
    finfo_close($finfo);

    if (!in_array($mime, $allowed)) {
        http_response_code(400);
        echo json_encode(['error' => 'Frame harus PNG atau WEBP dengan dua area transparan untuk foto']);
        exit;
    }

    // Semua frame disimpan sebagai WebP (alfa tetap, jauh lebih ringan dari PNG)
    $ext = 'webp';

    $uploadedFrame = ImageProcessor::fromFile($file['tmp_name']);
    if (!$uploadedFrame) {
        http_response_code(400);
        echo json_encode(['error' => 'File frame tidak dapat dibaca']);
        exit;
    }
    $slots = ImageProcessor::detectTransparentSlots($uploadedFrame);
    $fw = imagesx($uploadedFrame); $fh = imagesy($uploadedFrame);
    imagedestroy($uploadedFrame);
    if (count($slots) < 2) {
        http_response_code(400);
        echo json_encode(['error' => 'Frame harus memiliki minimal dua area transparan untuk slot foto atas dan bawah']);
        exit;
    }

    // Generate frame key
    $name = $_POST['name'] ?? '';
    if ($name === '') {
        $name = pathinfo($file['name'], PATHINFO_FILENAME);
    }
    $name = preg_replace('/[^a-zA-Z0-9_\-]/', '_', $name);
    $name = strtolower(trim($name, '_'));
    if ($name === '') $name = 'frame_' . time();

    // Always use base name — no timestamp suffix to avoid clutter
    $filename = $name . '.' . $ext;
    $framesDir = FRAMES_DIR;

    if (!is_dir($framesDir)) {
        mkdir($framesDir, 0755, true);
    }

    // Ensure old/ backup folder exists
    $oldDir = $framesDir . '/old';
    if (!is_dir($oldDir)) {
        mkdir($oldDir, 0755, true);
    }

    // Delete timestamped junk files (they are garbage, not backups)
    foreach (['png', 'jpg', 'webp'] as $e) {
        $junk = glob($framesDir . '/' . $name . '_*.' . $e);
        foreach ($junk as $j) { @unlink($j); }
    }

    foreach (['png', 'jpg'] as $e) { // sisa format lama dengan nama sama: ke old/ agar tidak bentrok dengan webp
        $lg = $framesDir . '/' . $name . '.' . $e;
        if (is_file($lg)) @rename($lg, $oldDir . '/' . $name . '_' . time() . '.' . $e);
    }

    $dest = $framesDir . '/' . $filename;
    if (file_exists($dest)) {
        // Move current frame to old/ before overwriting
        $backupName = $filename;
        if (file_exists($oldDir . '/' . $backupName)) {
            $backupName = pathinfo($filename, PATHINFO_FILENAME) . '_' . time() . '.' . $ext;
        }
        @rename($dest, $oldDir . '/' . $backupName);
    }

    $src = ImageProcessor::fromFile($file['tmp_name']);
    if (!$src) throw new Exception('File frame tidak dapat dibaca');
    imagepalettetotruecolor($src); imagealphablending($src, false); imagesavealpha($src, true);
    $okW = imagewebp($src, $dest, 88); imagedestroy($src);
    if (!$okW || !is_file($dest) || filesize($dest) < 100) { @unlink($dest); throw new Exception('Gagal menyimpan frame WebP'); }

    chmod($dest, 0644);

    $url = '/assets/frames/' . $filename;
    $frameKey = pathinfo($filename, PATHINFO_FILENAME);
    require_once __DIR__ . '/../../lib/framemeta.php';
    $nPost = (int) ($_POST['n'] ?? 0); // Studio mengirim jumlah jendela asli (detektor hanya melaporkan 2)
    frame_meta_set($frameKey, ($nPost >= 2 && $nPost <= 6) ? $nPost : count($slots), $fw, $fh);
    if (!empty($_POST['design'])) frame_design_set($frameKey, (string)$_POST['design']); // dari Studio: bisa dibuka lagi untuk edit penuh
    if (isset($_POST['ms'])) frame_meta_edit($frameKey, ['s' => $_POST['ms'], 'b' => $_POST['mb'] ?? '', 'e' => $_POST['me'] ?? '']); // gaya/merek/acara terkini saat frame diedit

    // Insert or update into frames DB table
    try {
        $db = Database::getInstance();
        $stmt = $db->prepare(
            'INSERT INTO frames (frame_key, frame_path, label) VALUES (?, ?, ?)
             ON DUPLICATE KEY UPDATE frame_path = VALUES(frame_path), label = VALUES(label)'
        );
        $label = ucfirst($name);
        $stmt->bind_param('sss', $frameKey, $url, $label);
        $stmt->execute();
        $stmt->close();
    } catch (Throwable $e) {
        // Non-fatal: frames table might not exist yet (migration not run)
    }

    echo json_encode([
        'success' => true,
        'frame_key' => $frameKey,
        'filename' => $filename,
        'url' => $url,
    ]);

} catch (Exception $e) {
    http_response_code(500);
    echo json_encode(['error' => $e->getMessage()]);
}
