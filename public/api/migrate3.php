<?php
/**
 * Migration 3: Add logos table + site_handle to settings
 */

$libPath = dirname(__DIR__, 2) . DIRECTORY_SEPARATOR . 'lib' . DIRECTORY_SEPARATOR;
require_once $libPath . 'config.php';
require_once dirname(__DIR__, 2) . '/lib/auth.php';
AdminAuth::requireAuth();
require_once $libPath . 'db.php';

echo "=== Migration 3: Logos Table ===\n\n";

try {
    $db = Database::getInstance();

    // Create logos table
    echo "[1] Creating logos table...\n";
    $db->query("
        CREATE TABLE IF NOT EXISTS `logos` (
            `id` INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
            `slot` VARCHAR(20) NOT NULL,
            `url` VARCHAR(500) NOT NULL DEFAULT '',
            `enabled` TINYINT(1) NOT NULL DEFAULT 1,
            `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            UNIQUE KEY `uk_slot` (`slot`)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
    ");
    echo "  ✅ logos table ready\n";

    // Check if logos already have data (from previous uploads)
    echo "\n[2] Checking existing logos in DB...\n";
    $result = $db->query("SELECT COUNT(*) as cnt FROM logos");
    $row = $result->fetch_assoc();
    $logoCount = (int)$row['cnt'];
    echo "  Logos in DB: $logoCount\n";

    // If logos table is empty, seed from current settings
    if ($logoCount === 0) {
        echo "\n[3] Seeding logos from settings...\n";
        $stmt = $db->prepare("SELECT content FROM plus WHERE title = '_system_settings'");
        $stmt->execute();
        $result = $stmt->get_result();
        $settingsRow = $result->fetch_assoc();
        $stmt->close();

        if ($settingsRow && !empty($settingsRow['content'])) {
            $decoded = json_decode($settingsRow['content'], true);
            if (is_array($decoded)) {
                $slots = ['logo1', 'logo2', 'logo3', 'logo4'];
                $inserted = 0;
                $stmt = $db->prepare(
                    "INSERT INTO logos (slot, logo_url, is_enabled) VALUES (?, ?, ?)
                     ON DUPLICATE KEY UPDATE logo_url = VALUES(logo_url), is_enabled = VALUES(is_enabled)"
                );
                foreach ($slots as $slot) {
                    $url = $decoded[$slot . '_url'] ?? '';
                    $enabled = $decoded[$slot . '_enabled'] ?? false;
                    $stmt->bind_param('ssi', $slot, $url, $enabled);
                    $stmt->execute();
                    if ($stmt->affected_rows > 0) $inserted++;
                }
                $stmt->close();
                echo "  ✅ Seeded $inserted logos\n";
            }
        }
    }

    echo "\n=== Migration 3 Complete ===\n";
    echo "Logos are now stored in a dedicated table.\n";

} catch (Exception $e) {
    echo "ERROR: " . $e->getMessage() . "\n";
    exit(1);
}
