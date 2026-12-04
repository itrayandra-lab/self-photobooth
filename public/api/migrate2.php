<?php
/**
 * DB Migration 2: Add download_code + download page for QR scan
 */

require_once __DIR__ . '/../../lib/config.php';
require_once dirname(__DIR__, 2) . '/lib/auth.php';
AdminAuth::requireAuth();
require_once __DIR__ . '/../../lib/db.php';

echo "=== Migration 2: Download Codes + QR ===\n\n";

try {
    $db = Database::getInstance();

    // Add download_code column (check if exists first)
    echo "[1] Adding download_code column to photos...\n";
    $result = $db->query("SHOW COLUMNS FROM photos LIKE 'download_code'");
    if ($result->num_rows === 0) {
        $db->query("ALTER TABLE photos ADD COLUMN download_code VARCHAR(50) DEFAULT NULL AFTER frame_used");
        echo "  ✅ download_code column added\n";
    } else {
        echo "  ✅ download_code column already exists\n";
    }

    // Generate codes for existing photos that don't have one
    echo "\n[2] Generating download codes for existing photos...\n";
    $result = $db->query("SELECT id FROM photos WHERE download_code IS NULL OR download_code = ''");
    $count = 0;
    while ($row = $result->fetch_assoc()) {
        $code = 'pb_' . substr(md5(uniqid('', true)), 0, 8);
        $stmt = $db->prepare('UPDATE photos SET download_code = ? WHERE id = ?');
        $stmt->bind_param('si', $code, $row['id']);
        $stmt->execute();
        $stmt->close();
        $count++;
    }
    echo "  ✅ Generated $count download codes\n";

    echo "\n=== Migration 2 Complete ===\n";
    echo "All existing photos now have download codes.\n";

} catch (Exception $e) {
    echo "ERROR: " . $e->getMessage() . "\n";
    exit(1);
}
?>
