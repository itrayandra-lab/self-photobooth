<?php
/** POST /api/frame-edit.php {frame_key, l?, s?, b?, e?, n?}: ubah label/gaya/merek/acara/jumlah foto sebuah frame (admin). */
header('Content-Type: application/json');
require_once __DIR__ . '/../../lib/config.php';
require_once __DIR__ . '/../../lib/auth.php';
AdminAuth::requireAuth();
require_once __DIR__ . '/../../lib/framemeta.php';
if ($_SERVER['REQUEST_METHOD'] === 'GET') { $k = preg_replace('/[^a-zA-Z0-9_\-]/', '', (string)($_GET['frame_key'] ?? '')); echo json_encode(['design' => $k !== '' ? frame_design_get($k) : null]); exit; }
if ($_SERVER['REQUEST_METHOD'] !== 'POST') { http_response_code(405); echo json_encode(['error' => 'Method not allowed']); exit; }
$in = json_decode(file_get_contents('php://input'), true) ?: [];
$key = (string)($in['frame_key'] ?? '');
if ($key === '' || !preg_match('/^[a-zA-Z0-9_\-]+$/', $key)) { http_response_code(400); echo json_encode(['error' => 'Kunci frame tidak valid']); exit; }
frame_meta_edit($key, $in);
echo json_encode(['success' => true, 'meta' => frame_meta_all()[$key] ?? new stdClass]);
