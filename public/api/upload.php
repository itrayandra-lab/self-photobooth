<?php
/**
 * API: Upload Photo Strip
 * POST /api/upload.php
 *
 * Input (FormData or JSON):
 *   - photos[]: array of base64 image data (2 photos)
     *   - frameUsed: string (e.g. "frame_2")
 *   - name: string
 *   - whatsappNumber: string
 *   - imageData: string (base64, optional - legacy format with pre-composed strip)
 *   - baseImage: string (base64, optional - base strip without frame)
 */

// Buffer all output to prevent any stray warnings/notices from corrupting JSON
ob_start();

// Catch fatal errors (not catchable by try/catch) and return clean JSON
register_shutdown_function(function () {
    $err = error_get_last();
    if ($err && in_array($err['type'], [E_ERROR, E_PARSE, E_CORE_ERROR, E_COMPILE_ERROR])) {
        ob_end_clean();
        http_response_code(500);
        header('Content-Type: application/json');
        echo json_encode(['error' => 'Server error: ' . $err['message']]);
    }
});

header('Content-Type: application/json');
require_once __DIR__ . '/../../lib/config.php';
require_once __DIR__ . '/../../lib/image.php';
require_once __DIR__ . '/../../lib/store.php';

/**
 * Send a clean JSON response, discarding any buffered warnings/notices
 */
function jsonResponse(array $data, int $code = 200): void {
    ob_end_clean(); // discard any warnings/notices that leaked
    http_response_code($code);
    header('Content-Type: application/json');
    echo json_encode($data);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    jsonResponse(['error' => 'Method not allowed'], 405);
}

try {
    // Support both FormData (multipart/form-data or application/x-www-form-urlencoded) and JSON body
    $contentType = $_SERVER['CONTENT_TYPE'] ?? '';
    if (strpos($contentType, 'application/json') !== false) {
        $input = json_decode(file_get_contents('php://input'), true) ?? [];
    } else {
        $input = $_POST;
    }

    // Support both JSON and FormData
    $photos = $input['photos'] ?? [];
    // FormData sends photos[] as $_POST['photos'] which PHP parses as array automatically
    if (empty($photos) && isset($_POST['photos'])) {
        $photos = $_POST['photos'];
    }
    $frameUsed = $input['frameUsed'] ?? 'frame_2';
    $name = $input['name'] ?? '';
    $whatsappNumber = $input['whatsappNumber'] ?? '';
    $imageData = $input['imageData'] ?? null;
    $baseImage = $input['baseImage'] ?? null;

    // Validate
    if (empty($photos) && empty($imageData)) {
        jsonResponse(['error' => 'No photos provided'], 400);
    }

    // WhatsApp number is optional — WAHA session configured in server
    // if (empty($whatsappNumber)) {
    //     jsonResponse(['error' => 'WhatsApp number is required'], 400);
    // }

    // Generate strips using GD
    $imageUrl = null;
    $baseImageUrl = null;

    if (!empty($photos) && is_array($photos)) {
        // New format: array of raw photo data
        $baseImageUrl = ImageProcessor::saveBaseStrip($photos);
        $imageUrl = ImageProcessor::saveFinalStrip($photos, $frameUsed);
    } elseif ($imageData) {
        // Legacy format: pre-composed base64 image (canvas export)
        $raw = $imageData;
        if (strpos($raw, 'data:') !== false) {
            $parts = explode(',', $raw);
            $raw = $parts[1] ?? '';
        }
        $decoded = base64_decode($raw);
        if ($decoded === false) {
            throw new Exception('Invalid base64 data');
        }

        if (!is_dir(UPLOAD_DIR)) {
            mkdir(UPLOAD_DIR, 0755, true);
        }

        // Detect actual image format from magic bytes so the extension/mimetype match
        $format = 'png';
        if (substr($decoded, 0, 2) === "\xFF\xD8") {
            $format = 'jpg';
        } elseif (substr($decoded, 0, 4) === 'RIFF') {
            $format = 'webp';
        } elseif (substr($decoded, 0, 4) === "\x89PNG") {
            $format = 'png';
        }

        $filename = 'photo_strip_' . time() . '_' . uniqid() . '.' . $format;
        $filepath = UPLOAD_DIR . '/' . $filename;
        file_put_contents($filepath, $decoded);
        $imageUrl = '/uploads/' . $filename;

        if ($baseImage) {
            $rawBase = $baseImage;
            if (strpos($rawBase, 'data:') !== false) {
                $partsBase = explode(',', $rawBase);
                $rawBase = $partsBase[1] ?? '';
            }
            $decodedBase = base64_decode($rawBase);
            if ($decodedBase !== false) {
                $formatBase = 'png';
                if (substr($decodedBase, 0, 2) === "\xFF\xD8") {
                    $formatBase = 'jpg';
                } elseif (substr($decodedBase, 0, 4) === 'RIFF') {
                    $formatBase = 'webp';
                }
                $filenameBase = 'base_photo_strip_' . time() . '_' . uniqid() . '.' . $formatBase;
                $filepathBase = UPLOAD_DIR . '/' . $filenameBase;
                file_put_contents($filepathBase, $decodedBase);
                $baseImageUrl = '/uploads/' . $filenameBase;
            }
        }
    }

    if (!$imageUrl) {
        throw new Exception('Failed to save image');
    }

    // Save to storage
    $photo = PhotoStore::create([
        'imageUrl' => $imageUrl,
        'baseImageUrl' => $baseImageUrl,
        'name' => $name,
        'whatsappNumber' => $whatsappNumber,
        'frameUsed' => $frameUsed,
    ]);

    // Cetak otomatis bila diaktifkan admin (Pengaturan > Cetak); gagal cetak tidak membatalkan simpan.
    try {
        require_once __DIR__ . '/../../lib/print.php';
        $ps = print_settings();
        if (!empty($ps['auto_print']) && empty($ps['pay_enabled'])) print_photo(UPLOAD_DIR . '/' . basename($imageUrl), $ps);
    } catch (Throwable $e) { error_log('auto print: ' . $e->getMessage()); }

    jsonResponse([
        'success' => true,
        'id' => $photo['id'],
        'imageUrl' => $imageUrl,
        'baseImageUrl' => $baseImageUrl,
        'downloadCode' => $photo['downloadCode'] ?? null,
    ]);

} catch (Exception $e) {
    jsonResponse(['error' => $e->getMessage()], 500);
}
