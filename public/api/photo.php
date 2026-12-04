<?php
/**
 * API: Single Photo Operations
 * GET /api/photo.php?id=xxx
 * PUT /api/photo.php - Update photo (edit frame)
 * DELETE /api/photo.php?id=xxx
 */

header('Content-Type: application/json');
require_once __DIR__ . '/../../lib/config.php';
require_once __DIR__ . '/../../lib/auth.php';
AdminAuth::requireAuth();
require_once __DIR__ . '/../../lib/store.php';
require_once __DIR__ . '/../../lib/image.php';

$method = $_SERVER['REQUEST_METHOD'];
$id = $_GET['id'] ?? null;

if (!$id && $method !== 'PUT') {
    http_response_code(400);
    echo json_encode(['error' => 'Photo ID is required']);
    exit;
}

try {
    switch ($method) {
        case 'GET':
            $photo = PhotoStore::get($id);
            if (!$photo) {
                http_response_code(404);
                echo json_encode(['error' => 'Photo not found']);
                exit;
            }
            // Add full URL
            if (!empty($photo['imageUrl']) && str_starts_with($photo['imageUrl'], '/')) {
                $photo['imageUrl'] = BASE_URL . $photo['imageUrl'];
            }
            if (!empty($photo['baseImageUrl']) && str_starts_with($photo['baseImageUrl'], '/')) {
                $photo['baseImageUrl'] = BASE_URL . $photo['baseImageUrl'];
            }
            echo json_encode($photo);
            break;

        case 'PUT':
            $input = json_decode(file_get_contents('php://input'), true);

            if (!$input) {
                http_response_code(400);
                echo json_encode(['error' => 'Invalid JSON body']);
                exit;
            }

            $id = $input['id'] ?? null;
            if (!$id) {
                http_response_code(400);
                echo json_encode(['error' => 'Photo ID is required']);
                exit;
            }

            $current = PhotoStore::get($id);
            if (!$current) {
                http_response_code(404);
                echo json_encode(['error' => 'Photo not found']);
                exit;
            }

            $updateData = [];

            // If frame is being changed and we have new photo data
            if (!empty($input['photos']) && is_array($input['photos'])) {
                $frameUsed = $input['frameUsed'] ?? $current['frameUsed'];
                $baseImageUrl = ImageProcessor::saveBaseStrip($input['photos']);
                $imageUrl = ImageProcessor::saveFinalStrip($input['photos'], $frameUsed);

                if ($baseImageUrl) {
                    $updateData['baseImageUrl'] = $baseImageUrl;
                    // Delete old base image
                    $oldBase = $current['baseImageUrl'] ?? '';
                    if ($oldBase) {
                        $oldPath = PUBLIC_DIR . '/' . ltrim(parse_url($oldBase, PHP_URL_PATH), '/');
                        if (file_exists($oldPath)) @unlink($oldPath);
                    }
                }

                if ($imageUrl) {
                    $updateData['imageUrl'] = $imageUrl;
                    // Delete old image
                    $oldImg = $current['imageUrl'] ?? '';
                    if ($oldImg) {
                        $oldPath = PUBLIC_DIR . '/' . ltrim(parse_url($oldImg, PHP_URL_PATH), '/');
                        if (file_exists($oldPath)) @unlink($oldPath);
                    }
                }

                $updateData['frameUsed'] = $frameUsed;
            } else {
                // Just update metadata
                if (isset($input['frameUsed'])) $updateData['frameUsed'] = $input['frameUsed'];
                if (isset($input['name'])) $updateData['name'] = $input['name'];
                if (isset($input['whatsappNumber'])) $updateData['whatsappNumber'] = $input['whatsappNumber'];
            }

            if (!empty($updateData)) {
                $updated = PhotoStore::update($id, $updateData);
                if (!$updated) {
                    throw new Exception('Failed to update photo');
                }
            }

            // Reload with full URLs
            $photo = PhotoStore::get($id);
            if (!empty($photo['imageUrl']) && str_starts_with($photo['imageUrl'], '/')) {
                $photo['imageUrl'] = BASE_URL . $photo['imageUrl'];
            }
            if (!empty($photo['baseImageUrl']) && str_starts_with($photo['baseImageUrl'], '/')) {
                $photo['baseImageUrl'] = BASE_URL . $photo['baseImageUrl'];
            }

            echo json_encode(['success' => true, 'photo' => $photo]);
            break;

        case 'DELETE':
            $photo = PhotoStore::get($id);
            if (!$photo) {
                http_response_code(404);
                echo json_encode(['error' => 'Photo not found']);
                exit;
            }

            // Delete image files
            $imgPath = PUBLIC_DIR . '/' . ltrim(parse_url($photo['imageUrl'] ?? '', PHP_URL_PATH), '/');
            if (file_exists($imgPath)) @unlink($imgPath);

            if (!empty($photo['baseImageUrl'])) {
                $basePath = PUBLIC_DIR . '/' . ltrim(parse_url($photo['baseImageUrl'], PHP_URL_PATH), '/');
                if (file_exists($basePath)) @unlink($basePath);
            }

            // Delete from storage
            PhotoStore::delete($id);

            echo json_encode(['success' => true]);
            break;

        default:
            http_response_code(405);
            echo json_encode(['error' => 'Method not allowed']);
    }

} catch (Exception $e) {
    http_response_code(500);
    echo json_encode(['error' => $e->getMessage()]);
}
