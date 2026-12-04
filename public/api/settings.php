<?php
/**
 * API: Get / Save Settings
 * GET  /api/settings.php  → get all settings
 * POST /api/settings.php  → save settings
 *
 * Frames: managed via frames DB table
 * Logos: managed via logos DB table (persists immediately on upload)
 */

// Clear bytecode cache so edits take effect
if (function_exists('opcache_invalidate')) {
    @opcache_invalidate(__DIR__ . '/../../lib/db.php', true);
    @opcache_invalidate(__DIR__ . '/../../lib/config.php', true);
    @opcache_invalidate(__FILE__, true);
}

error_reporting(0);
ini_set('display_errors', '0');

$errLog = @fopen(dirname(__DIR__) . '/settings_err.log', 'a');
function _err($msg) {
    global $errLog;
    if ($errLog) @fwrite($errLog, date('Y-m-d H:i:s') . ' ' . $msg . "\n");
}
function flushOk($data) {
    global $errLog;
    if ($errLog) @fclose($errLog);
    http_response_code(200);
    header('Content-Type: application/json');
    ob_end_clean();
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}
function flushErr($msg, $code = 500) {
    global $errLog;
    if ($errLog) @fwrite($errLog, "ERROR $code: $msg\n");
    if ($errLog) @fclose($errLog);
    http_response_code($code);
    header('Content-Type: application/json');
    ob_end_clean();
    echo json_encode(['error' => $msg]);
    exit;
}

require_once __DIR__ . '/../../lib/config.php';
require_once __DIR__ . '/../../lib/db.php';

class SettingsManager {
    private const SETTINGS_KEY = '_system_settings';

    private static function versionedFrameUrl(string $url): string {
        $path = parse_url($url, PHP_URL_PATH) ?: $url;
        $file = (defined('PUBLIC_DIR') ? PUBLIC_DIR : dirname(__DIR__)) . '/' . ltrim($path, '/');
        if (is_file($file)) {
            $separator = strpos($url, '?') === false ? '?' : '&';
            return $url . $separator . 'v=' . filemtime($file);
        }
        return $url;
    }

    private static function getAvailableFrames(): array {
        $frames = [];
        try {
            $db = Database::getInstance();
            $result = $db->query('SELECT frame_key, frame_path FROM frames ORDER BY is_active DESC, created_at ASC');
            if ($result && $result->num_rows > 0) {
                while ($row = $result->fetch_assoc()) {
                    $path = parse_url($row['frame_path'], PHP_URL_PATH) ?: $row['frame_path'];
                    $file = (defined('PUBLIC_DIR') ? PUBLIC_DIR : dirname(__DIR__)) . '/' . ltrim($path, '/');
                    if (is_file($file)) {
                        $frames[$row['frame_key']] = self::versionedFrameUrl($row['frame_path']);
                    }
                }
            }
        } catch (Throwable $e) { _err('getAvailableFrames: ' . $e->getMessage()); }

        // Fallback: scan directory
        $dir = defined('FRAMES_DIR') ? FRAMES_DIR : dirname(__DIR__, 2) . '/public/assets/frames';
        if (is_dir($dir)) {
            foreach (glob($dir . '/*') as $f) {
                if (!is_file($f) || $f[0] === '.') continue;
                $ext = strtolower(pathinfo($f, PATHINFO_EXTENSION));
                if (!in_array($ext, ['png','jpg','jpeg','webp'])) continue;
                $n = pathinfo($f, PATHINFO_FILENAME);
                $n = preg_replace('/_\d+x\d+$/i', '', $n);
                $n = preg_replace('/_\d{4,}$/', '', $n);
                $n = rtrim($n, '_');
                if (!isset($frames[$n])) $frames[$n] = self::versionedFrameUrl('/assets/frames/' . basename($f));
            }
        }
        return $frames;
    }

    private static function syncActiveFrame(string $key): void {
        try {
            $db = Database::getInstance();
            // Determine URL based on what file exists on disk
            $framesDir = defined('FRAMES_DIR') ? FRAMES_DIR : dirname(__DIR__, 2) . '/public/assets/frames';
            $url = '/assets/frames/' . $key . '.png';
            if (!is_file($framesDir . '/' . $key . '.png')) {
                $url = '/assets/frames/' . $key . '.jpg';
                if (!is_file($framesDir . '/' . $key . '.jpg')) {
                    $url = '/assets/frames/' . $key . '.webp';
                }
            }
            // INSERT or UPDATE in one query
            $db->query('UPDATE frames SET is_active = 0');
            $stmt = $db->prepare(
                'INSERT INTO frames (frame_key, frame_path, is_active) VALUES (?, ?, 1)'
                . ' ON DUPLICATE KEY UPDATE is_active = 1, frame_path = VALUES(frame_path)'
            );
            $stmt->bind_param('ss', $key, $url);
            $stmt->execute();
            $stmt->close();
        } catch (Throwable $e) { _err('syncFrame: ' . $e->getMessage()); }
    }

    private static function getLogos(): array {
        $logos = [];
        try {
            $db = Database::getInstance();
            $r = $db->query('SELECT slot, url, enabled FROM logos ORDER BY slot ASC');
            if ($r && $r->num_rows > 0) {
                while ($row = $r->fetch_assoc()) {
                    $s = $row['slot'];
                    $logos[$s . '_url'] = $row['url'] ?? '';
                    $logos[$s . '_enabled'] = ((int)($row['enabled'] ?? 0)) === 1;
                }
            }
        } catch (Throwable $e) { _err('getLogos: ' . $e->getMessage()); }
        return $logos;
    }

    private static function syncLogo(string $slot, string $url, bool $enabled): void {
        try {
            $db = Database::getInstance();
            $stmt = $db->prepare(
                'INSERT INTO logos (slot, url, enabled) VALUES (?, ?, ?)'
                . ' ON DUPLICATE KEY UPDATE url = VALUES(url), enabled = VALUES(enabled)'
            );
            $int = $enabled ? 1 : 0;
            $stmt->bind_param('ssi', $slot, $url, $int);
            $stmt->execute();
            $stmt->close();
        } catch (Throwable $e) { _err('syncLogo: ' . $e->getMessage()); }
    }

    public static function getAll(): array {
        $s = [
            'active_frame' => 'frame_2',
            'logo1_url' => '/assets/img/logo1.png',
            'logo2_url' => '/assets/img/logo2.png',
            'logo3_url' => '',
            'logo4_url' => '',
            'logo1_enabled' => true,
            'logo2_enabled' => true,
            'logo3_enabled' => false,
            'logo4_enabled' => false,
            'site_name' => 'Photo Booth',
            'base_url' => function_exists('publicBaseUrl') ? publicBaseUrl() : BASE_URL,
            'site_handles' => ['instagram' => '', 'tiktok' => ''],
            'primary_color' => '#1e3a5f',
            'primary_light' => '#60a5fa',
            'primary_dark' => '#0f2140',
            'accent_color' => '#2563eb',
            'accent_light' => '#93c5fd',
            'accent_dark' => '#1d4ed8',
            // Welcome screen assets — fall back to the shipped defaults in
            // public/assets/welcome/ when the admin hasn't replaced them.
            'welcome_video_url' => '/assets/welcome/background-frame-welcome.mp4',
            'welcome_frame_url' => '/assets/welcome/background-frame-welcome.png',
            'welcome_button_url' => '/assets/welcome/tombol-start.png',
        ];

        try {
            $db = Database::getInstance();
            $stmt = $db->prepare('SELECT content FROM plus WHERE title = ?');
            $key = self::SETTINGS_KEY; // Must be a variable, not a constant reference
            $stmt->bind_param('s', $key);
            $stmt->execute();
            $r = $stmt->get_result();
            $row = $r->fetch_assoc();
            $stmt->close();
            if ($row && !empty($row['content'])) {
                $decoded = json_decode($row['content'], true);
                if (is_array($decoded) && count($decoded) > 0) $s = array_merge($s, $decoded);
            }
        } catch (Throwable $e) { _err('getAll: ' . $e->getMessage()); }

        $s['available_frames'] = self::getAvailableFrames();
        require_once __DIR__ . '/../../lib/framemeta.php';
        $s['frame_meta'] = frame_meta_all();
        $logos = self::getLogos();
        if (count($logos) > 0) $s = array_merge($s, $logos);

        return $s;
    }

    public static function save(array $data): bool {
        try {
            $db = Database::getInstance();
            $key = self::SETTINGS_KEY;

            // Read existing row (only the first — schema has UNIQUE KEY on title)
            $existing = [];
            $existingId = null;
            $stmt = $db->prepare('SELECT id, content FROM plus WHERE title = ? LIMIT 1');
            $stmt->bind_param('s', $key);
            $stmt->execute();
            $r = $stmt->get_result();
            $row = $r->fetch_assoc();
            $stmt->close();
            if ($row) {
                $existingId = (int)$row['id'];
                if (!empty($row['content'])) {
                    $decoded = json_decode($row['content'], true);
                    if (is_array($decoded)) $existing = $decoded;
                }
            }

            // Merge new data with existing — new keys win
            $merged = array_merge($existing, $data);
            // Always regenerate available_frames from frames DB table (source of truth)
            $merged['available_frames'] = self::getAvailableFrames();

            $json = json_encode($merged, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
            if ($json === false) {
                _err('save: json_encode failed: ' . json_last_error_msg() . ' data_keys=' . implode(',', array_keys($data)));
                return false;
            }

            // Use plain UPDATE/INSERT instead of INSERT ... ON DUPLICATE KEY UPDATE.
            // That compound statement reset is_active=1, sort_order=0 on every save
            // and obscured any UPDATE failure (e.g. from a stale row id). Splitting
            // them gives clearer errors and prevents accidental state resets.
            if ($existingId !== null) {
                $stmt = $db->prepare('UPDATE plus SET content = ?, updated_at = NOW() WHERE id = ?');
                $stmt->bind_param('si', $json, $existingId);
                $ok = $stmt->execute();
                $affected = $stmt->affected_rows;
                $stmt->close();
                _err('save: UPDATE id=' . $existingId . ' affected=' . $affected . ' json_len=' . strlen($json) . ' site_name=' . ($data['site_name'] ?? '(unchanged)'));
                if (!$ok) {
                    _err('save: UPDATE failed: ' . $db->error);
                    return false;
                }
            } else {
                $stmt = $db->prepare('INSERT INTO plus (title, content, is_active, sort_order) VALUES (?, ?, 1, 0)');
                $stmt->bind_param('ss', $key, $json);
                $ok = $stmt->execute();
                $newId = $stmt->insert_id;
                $stmt->close();
                _err('save: INSERT id=' . $newId . ' json_len=' . strlen($json) . ' site_name=' . ($data['site_name'] ?? '(unchanged)'));
                if (!$ok) {
                    _err('save: INSERT failed: ' . $db->error);
                    return false;
                }
            }

            // Sync child tables — wrap in try/catch so DB write failure here doesn't
            // mask the main plus.content write success (previously a syncLogo error
            // could throw and make the whole save() return false even though the
            // site_name write had succeeded).
            try {
                if (isset($data['active_frame'])) self::syncActiveFrame($data['active_frame']);
                foreach (['logo1','logo2','logo3','logo4'] as $slot) {
                    $urlKey = $slot . '_url';
                    $enKey = $slot . '_enabled';
                    if (isset($data[$urlKey]) || isset($data[$enKey])) {
                        self::syncLogo($slot, $data[$urlKey] ?? '', isset($data[$enKey]) ? (bool)$data[$enKey] : true);
                    }
                }
            } catch (Throwable $e) {
                _err('save: sync child table failed (non-fatal): ' . $e->getMessage());
                // Don't return false — main save succeeded
            }

            return true;
        } catch (Throwable $e) {
            _err('save: ' . $e->getMessage());
            return false;
        }
    }
}

$method = $_SERVER['REQUEST_METHOD'] ?? '';
if ($method === 'GET') {
    flushOk(['success' => true, 'data' => SettingsManager::getAll()]);
}
if ($method !== 'POST') flushErr('Method not allowed', 405);

require_once __DIR__ . '/../../lib/auth.php';
AdminAuth::requireAuth(); // reading settings is public (kiosk); changing them is admin-only

$raw = @file_get_contents('php://input');
$input = strlen($raw) > 0 ? (json_decode($raw, true) ?: $_POST) : $_POST;
if (empty($input)) flushErr('No data provided');

if (SettingsManager::save($input)) {
    flushOk(['success' => true, 'message' => 'Settings saved', 'data' => SettingsManager::getAll()]);
}
flushErr('Failed to save settings');
