<?php
/**
 * API: List Photos
 * GET /api/photos.php
 *
 * Returns all photos from storage (DB or JSON fallback)
 */

header('Content-Type: application/json');
header('Cache-Control: no-store, no-cache, must-revalidate');
require_once __DIR__ . '/../../lib/config.php';
require_once __DIR__ . '/../../lib/auth.php';
AdminAuth::requireAuth();
require_once __DIR__ . '/../../lib/store.php';

if ($_SERVER['REQUEST_METHOD'] !== 'GET') {
    http_response_code(405);
    echo json_encode(['error' => 'Method not allowed']);
    exit;
}

try {
    $photos = PhotoStore::getAll();

    // Add full URL for images and download URL
    foreach ($photos as &$photo) {
        if (!empty($photo['imageUrl']) && str_starts_with($photo['imageUrl'], '/')) {
            $photo['imageUrl'] = BASE_URL . $photo['imageUrl'];
        }
        if (!empty($photo['baseImageUrl']) && str_starts_with($photo['baseImageUrl'], '/')) {
            $photo['baseImageUrl'] = BASE_URL . $photo['baseImageUrl'];
        }
        // Add download URL if download code exists
        if (!empty($photo['downloadCode'])) {
            $photo['downloadUrl'] = BASE_URL . '/download.php?code=' . $photo['downloadCode'];
        }
    }

    echo json_encode($photos);

} catch (Exception $e) {
    http_response_code(500);
    echo json_encode(['error' => $e->getMessage()]);
}
