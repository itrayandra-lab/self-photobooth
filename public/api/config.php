<?php
/**
 * API: Get public settings (for homepage / SPA)
 * GET /api/config.php
 *
 * Returns: available frames, active frame, logo URLs
 */

// Suppress all errors — ensures clean JSON
error_reporting(0);
ini_set('display_errors', '0');
ob_start();

header('Content-Type: application/json');
require_once __DIR__ . '/../../lib/config.php';
require_once __DIR__ . '/../../lib/store.php';

try {
    // Get settings from DB
    $settings = [];
    $availableFrames = [];

    try {
        $db = Database::getInstance();
        $stmt = $db->prepare("SELECT content FROM plus WHERE title = '_system_settings'");
        $stmt->execute();
        $result = $stmt->get_result();
        $row = $result->fetch_assoc();
        $stmt->close();
        if ($row && $row['content']) {
            $settings = json_decode($row['content'], true) ?: [];
        }

        // Scan available frames from filesystem
        $framesDir = defined('FRAMES_DIR') ? FRAMES_DIR : dirname(__DIR__, 2) . '/public/assets/frames';
        if (is_dir($framesDir)) {
            $files = glob($framesDir . '/*');
            foreach ($files as $file) {
                if (!is_file($file)) continue;
                $basename = basename($file);
                if ($basename[0] === '.') continue;
                $ext = strtolower(pathinfo($basename, PATHINFO_EXTENSION));
                if (!in_array($ext, ['png', 'jpg', 'jpeg', 'webp'])) continue;
                $key = pathinfo($basename, PATHINFO_FILENAME);
                // Strip dimension suffixes like _1920x1080 → replace with _
                $key = preg_replace('/_\d+x\d+$/i', '_', $key);
                // Strip timestamp suffixes like _1787302859 → replace with _
                $key = preg_replace('/_\d{4,}$/', '_', $key);
                // Clean up trailing underscores
                $key = rtrim($key, '_');
                if (!isset($availableFrames[$key])) {
                    $url = '/assets/frames/' . $basename;
                    $availableFrames[$key] = $url . '?v=' . filemtime($file);
                }
            }
        }
    } catch (Exception $e) {
        // DB not available, use defaults
    }

    // Admin boleh membatasi frame yang tayang di kios (enabled_frames); kosong = semua. Frame bawaan selalu ikut.
    $en = $settings['enabled_frames'] ?? [];
    if (is_array($en) && $en && !empty($availableFrames)) {
        $act = $settings['active_frame'] ?? '';
        $availableFrames = array_filter($availableFrames, fn($k) => in_array($k, $en, true) || $k === $act, ARRAY_FILTER_USE_KEY) ?: $availableFrames;
    }

    ob_end_clean();
    echo json_encode([
        'success' => true,
        'data' => [
            'active_frame' => $settings['active_frame'] ?? 'frame_2',
            'available_frames' => $availableFrames ?: ['frame_2' => '/assets/frames/frame_2.png'],
            'logo1_url' => $settings['logo1_url'] ?? '/assets/img/logo1.png',
            'logo2_url' => $settings['logo2_url'] ?? '/assets/img/logo2.png',
            'logo3_url' => $settings['logo3_url'] ?? '',
            'logo4_url' => $settings['logo4_url'] ?? '',
            'logo1_enabled' => $settings['logo1_enabled'] ?? true,
            'logo2_enabled' => $settings['logo2_enabled'] ?? true,
            'logo3_enabled' => $settings['logo3_enabled'] ?? false,
            'logo4_enabled' => $settings['logo4_enabled'] ?? false,
            'site_name' => $settings['site_name'] ?? 'Dermond Photo Booth',
            'base_url' => function_exists('publicBaseUrl') ? publicBaseUrl() : BASE_URL,
            // Theme
            'primary_color' => $settings['primary_color'] ?? '#1e3a5f',
            'primary_light' => $settings['primary_light'] ?? '#60a5fa',
            'primary_dark' => $settings['primary_dark'] ?? '#0f2140',
            'accent_color' => $settings['accent_color'] ?? '#2563eb',
            'accent_light' => $settings['accent_light'] ?? '#93c5fd',
            'accent_dark' => $settings['accent_dark'] ?? '#1d4ed8',
            // Pre-generated CSS vars (generated from primary_color)
            'css_vars' => generateCssVars($settings),
        ],
    ]);
} catch (Exception $e) {
    ob_end_clean();
    http_response_code(500);
    echo json_encode(['error' => $e->getMessage()]);
}


/**
 * Generate CSS custom properties from settings
 */
function generateCssVars(array $settings): string {
    $primary = $settings['primary_color'] ?? '#1e3a5f';
    $primaryLight = $settings['primary_light'] ?? lighten($primary, 30);
    $primaryDark = darken($primary, 20);
    $accent = $settings['accent_color'] ?? lighten($primary, 15);
    $accentLight = $settings['accent_light'] ?? lighten($primary, 50);
    $accentDark = $settings['accent_dark'] ?? darken($primary, 10);

    return "--ap-bg-soft: #eef4fb;"
        . "--ap-bg-card: #ffffff;"
        . "--ap-bg-muted: #e0eaf6;"
        . "--ap-pink: {$accent};"
        . "--ap-pink-light: {$accentLight};"
        . "--ap-pink-dark: {$accentDark};"
        . "--ap-purple: {$primary};"
        . "--ap-purple-light: {$primaryLight};"
        . "--ap-purple-dark: {$primaryDark};"
        . "--ap-text-primary: {$primaryDark};"
        . "--ap-text-secondary: {$primary};"
        . "--ap-text-muted: #6b8ba8;"
        . "--ap-border: #c8ddf0;"
        . "--ap-shadow-sm: 0 2px 10px rgba(30,58,95,0.08);"
        . "--ap-shadow-md: 0 10px 30px rgba(30,58,95,0.14);"
        . "--ap-shadow-lg: 0 18px 46px rgba(30,58,95,0.18);"
        . "--ap-gradient-btn: linear-gradient(135deg, {$accent} 0%, {$primary} 100%);"
        . "--ap-gradient-hero: linear-gradient(135deg, #eef4fb 0%, #dbe7f5 52%, #d0e0f0 100%);";
}

function lighten(string $hex, int $percent): string {
    $hex = ltrim($hex, '#');
    $len = strlen($hex);
    $r = hexdec(substr($hex, 0, $len === 3 ? 1 : 2));
    $g = hexdec(substr($hex, $len === 3 ? 1 : 2, $len === 3 ? 1 : 2));
    $b = hexdec(substr($hex, $len === 3 ? 2 : 4, $len === 3 ? 1 : 2));
    $r = min(255, $r + (255 - $r) * $percent / 100);
    $g = min(255, $g + (255 - $g) * $percent / 100);
    $b = min(255, $b + (255 - $b) * $percent / 100);
    return '#' . dechex((int)$r) . dechex((int)$g) . dechex((int)$b);
}

function darken(string $hex, int $percent): string {
    $hex = ltrim($hex, '#');
    $len = strlen($hex);
    $r = hexdec(substr($hex, 0, $len === 3 ? 1 : 2));
    $g = hexdec(substr($hex, $len === 3 ? 1 : 2, $len === 3 ? 1 : 2));
    $b = hexdec(substr($hex, $len === 3 ? 2 : 4, $len === 3 ? 1 : 2));
    $r = max(0, $r * (100 - $percent) / 100);
    $g = max(0, $g * (100 - $percent) / 100);
    $b = max(0, $b * (100 - $percent) / 100);
    return '#' . dechex((int)$r) . dechex((int)$g) . dechex((int)$b);
}
