<?php
/**
 * Favicon helper: returns the <link> tag for the admin-configured favicon
 * (settings key `favicon_url`), falling back to the shipped default.
 * A ?v=<filemtime> suffix busts the browser's aggressive favicon cache.
 */

require_once __DIR__ . '/config.php';
require_once __DIR__ . '/db.php';

const FAVICON_DEFAULT = '/assets/img/logo4.png';

function faviconUrl(): string {
    $url = FAVICON_DEFAULT;
    try {
        $db = Database::getInstance();
        $stmt = $db->prepare("SELECT content FROM plus WHERE title = '_system_settings' LIMIT 1");
        $stmt->execute();
        $row = $stmt->get_result()->fetch_assoc();
        $stmt->close();
        if ($row && !empty($row['content'])) {
            $cfg = json_decode($row['content'], true);
            $candidate = is_array($cfg) ? ($cfg['favicon_url'] ?? '') : '';
            if (is_string($candidate) && strpos($candidate, '/assets/img/') === 0 && strpos($candidate, '..') === false) {
                $url = $candidate;
            }
        }
    } catch (Throwable $e) {
        // fall back to default
    }

    $path = PUBLIC_DIR . $url;
    if (!is_file($path)) {
        $url = FAVICON_DEFAULT;
        $path = PUBLIC_DIR . $url;
    }
    return is_file($path) ? $url . '?v=' . filemtime($path) : $url;
}

function faviconTag(): string {
    $url = faviconUrl();
    $ext = strtolower(pathinfo(parse_url($url, PHP_URL_PATH), PATHINFO_EXTENSION));
    $types = ['png' => 'image/png', 'webp' => 'image/webp', 'ico' => 'image/x-icon', 'jpg' => 'image/jpeg'];
    $type = $types[$ext] ?? 'image/png';
    $href = htmlspecialchars($url, ENT_QUOTES);
    return '<link rel="icon" type="' . $type . '" href="' . $href . '">';
}
