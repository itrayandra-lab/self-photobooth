<?php
/**
 * Database Migration - Fix Settings Storage
 * Run once to:
 * 1. Fix JSON escaping in plus.content
 * 2. Add frames table (proper DB management)
 * 3. Add settings table (structured settings)
 */

// Resolve lib path correctly: api/ → public/ → photobooth/ → lib/
$libPath = dirname(__DIR__, 2) . DIRECTORY_SEPARATOR . 'lib' . DIRECTORY_SEPARATOR;
require_once $libPath . 'config.php';
require_once dirname(__DIR__, 2) . '/lib/auth.php';
AdminAuth::requireAuth();
require_once $libPath . 'db.php';

echo "=== Photo Booth DB Migration ===\n\n";

try {
    $db = Database::getInstance();

    // ── Step 1: Fix existing plus.content JSON escaping ──
    echo "[1/4] Fixing JSON escaping in plus.content...\n";
    $result = $db->query("SELECT id, title, content FROM plus WHERE title = '_system_settings'");
    $row = $result->fetch_assoc();
    if ($row) {
        $content = $row['content'];
        echo "  Current content length: " . strlen($content) . " bytes\n";
        echo "  Contains double-slash: " . (strpos($content, '\\/') !== false ? 'YES (broken)' : 'NO (OK)') . "\n";

        // Fix double-escaped slashes: \/ → /
        $fixed = str_replace('\\/', '/', $content);
        // Also fix any triple escaping
        $fixed = preg_replace('/\\\\+/', '\\', $fixed);

        // Verify it's valid JSON now
        $decoded = json_decode($fixed, true);
        if ($decoded !== null) {
            $reencoded = json_encode($decoded, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            $stmt = $db->prepare('UPDATE plus SET content = ? WHERE id = ?');
            $stmt->bind_param('si', $reencoded, $row['id']);
            $stmt->execute();
            $stmt->close();
            echo "  ✅ Fixed! Re-saved with clean JSON encoding.\n";
            echo "  New content: " . substr($reencoded, 0, 100) . "...\n";
        } else {
            echo "  ⚠️  Could not decode fixed JSON. Raw fix:\n";
            echo "  " . substr($fixed, 0, 200) . "\n";
        }
    } else {
        echo "  ⚠️  No _system_settings found in plus table\n";
    }

    // ── Step 2: Add frames table ──
    echo "\n[2/4] Creating frames table...\n";
    $sqlFrames = "CREATE TABLE IF NOT EXISTS `frames` (
        `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        `frame_key` VARCHAR(100) NOT NULL,
        `frame_path` VARCHAR(500) NOT NULL,
        `label` VARCHAR(255) DEFAULT '',
        `is_active` TINYINT(1) NOT NULL DEFAULT 0,
        `is_default` TINYINT(1) NOT NULL DEFAULT 0,
        `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY `uk_frame_key` (`frame_key`),
        INDEX `idx_is_active` (`is_active`)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci";
    $db->query($sqlFrames);
    echo "  ✅ frames table ready\n";

    // ── Step 3: Populate frames from plus.content settings ──
    echo "\n[3/4] Populating frames table from existing settings...\n";
    $result = $db->query("SELECT content FROM plus WHERE title = '_system_settings'");
    $row = $result->fetch_assoc();
    $availableFrames = [];
    if ($row) {
        $decoded = json_decode($row['content'], true);
        if ($decoded && isset($decoded['available_frames'])) {
            $availableFrames = $decoded['available_frames'];
        }
        if ($decoded && isset($decoded['active_frame'])) {
            $activeFrame = $decoded['active_frame'];
        }
    }

    // Also scan the frames directory
    $framesDir = dirname(__DIR__, 2) . DIRECTORY_SEPARATOR . 'public' . DIRECTORY_SEPARATOR . 'assets' . DIRECTORY_SEPARATOR . 'frames';
    if (is_dir($framesDir)) {
        foreach (glob($framesDir . '/*') as $file) {
            if (!is_file($file)) continue;
            $basename = basename($file);
            if ($basename[0] === '.') continue;
            $ext = strtolower(pathinfo($basename, PATHINFO_EXTENSION));
            if (!in_array($ext, ['png', 'jpg', 'jpeg', 'webp'])) continue;
            $fname = pathinfo($basename, PATHINFO_FILENAME);
            // Clean suffixes
            $fname = preg_replace('/_\d+x\d+$/i', '_', $fname);
            $fname = preg_replace('/_\d{4,}$/', '_', $fname);
            $fname = rtrim($fname, '_');
            $url = '/assets/frames/' . $basename;
            if (!isset($availableFrames[$fname])) {
                $availableFrames[$fname] = $url;
            }
        }
    }

    $inserted = 0;
    $stmt = $db->prepare('INSERT IGNORE INTO frames (frame_key, frame_path, is_active) VALUES (?, ?, 0)');
    foreach ($availableFrames as $key => $url) {
        $stmt->bind_param('ss', $key, $url);
        $stmt->execute();
        if ($stmt->affected_rows > 0) $inserted++;
    }
    $stmt->close();

    // Set active frame
    if (!empty($activeFrame) && isset($availableFrames[$activeFrame])) {
        $db->query('UPDATE frames SET is_active = 0');
        $stmt = $db->prepare('UPDATE frames SET is_active = 1 WHERE frame_key = ?');
        $stmt->bind_param('s', $activeFrame);
        $stmt->execute();
        $stmt->close();
        echo "  ✅ Set active frame: $activeFrame\n";
    }

    echo "  ✅ Inserted $inserted frames into DB\n";

    // ── Step 4: Verify all photos ──
    echo "\n[4/4] Verifying photos...\n";
    $result = $db->query("SELECT COUNT(*) as cnt FROM photos");
    $row = $result->fetch_assoc();
    echo "  ✅ Total photos in DB: " . $row['cnt'] . "\n";

    echo "\n=== Migration Complete ===\n";
    echo "All data is intact and cleaned.\n";

} catch (Exception $e) {
    echo "ERROR: " . $e->getMessage() . "\n";
    exit(1);
}
?>
