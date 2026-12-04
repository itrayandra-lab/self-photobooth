<?php
/**
 * API: Download File
 * GET /api/download.php?file=photo_strip_xxx.png
 *
 * Serves files from uploads/ directory with security checks
 */

header('X-Content-Type-Options: nosniff');
header('Cache-Control: public, max-age=31536000');

require_once __DIR__ . '/../../lib/config.php';

$filename = $_GET['file'] ?? '';

// Security: prevent directory traversal
if (
    empty($filename)
    || strpos($filename, '..') !== false
    || strpos($filename, '/') !== false
    || strpos($filename, '\\') !== false
    || strpos($filename, "\0") !== false
) {
    http_response_code(400);
    echo 'Invalid filename';
    exit;
}

// Sanitize filename
$filename = basename($filename);

// Validate file extension
$allowedExtensions = ['png', 'jpg', 'jpeg', 'gif', 'webp'];
$ext = strtolower(pathinfo($filename, PATHINFO_EXTENSION));
if (!in_array($ext, $allowedExtensions)) {
    http_response_code(400);
    echo 'Invalid file type';
    exit;
}

$filepath = UPLOAD_DIR . '/' . $filename;

if (!file_exists($filepath) || !is_file($filepath)) {
    http_response_code(404);
    echo 'File not found';
    exit;
}

// Determine content type
$mimeTypes = [
    'png' => 'image/png',
    'jpg' => 'image/jpeg',
    'jpeg' => 'image/jpeg',
    'gif' => 'image/gif',
    'webp' => 'image/webp',
];
$contentType = $mimeTypes[$ext] ?? 'application/octet-stream';

header('Content-Type: ' . $contentType);
header('Content-Length: ' . filesize($filepath));
header('Content-Disposition: attachment; filename="' . $filename . '"');

readfile($filepath);
exit;
