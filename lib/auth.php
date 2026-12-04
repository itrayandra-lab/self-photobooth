<?php
/**
 * Photo Booth PHP - Admin access (no password)
 *
 * The admin lives at a secret URL set by ADMIN_PATH in config/.env
 * (e.g. manajemen/k7x2qp9z/edit). Anyone who opens that URL gets an HttpOnly
 * SameSite=Strict cookie (7 days, sliding) that the admin-only JSON APIs require,
 * so guessing /api/settings.php etc. does not work. Any other URL for the admin
 * answers 404. If ADMIN_PATH is empty the admin is disabled.
 */

require_once __DIR__ . '/config.php';

define('ADMIN_SESSION_KEY', 'pb_admin_ok');
define('ADMIN_SESSION_EXPIRY', 'pb_admin_expiry');
define('ADMIN_SESSION_TIMEOUT', 604800); // 7 days, sliding

class AdminAuth {
    /** Secret admin path from ADMIN_PATH (no slashes at the ends), or '' when unset/invalid. */
    public static function adminPath(): string {
        $p = trim((string) env('ADMIN_PATH', ''), "/ \t\r\n");
        if ($p === '' || !preg_match('#^[A-Za-z0-9/_-]+$#', $p) || strpos($p, '..') !== false || strpos($p, '//') !== false) {
            return '';
        }
        return $p;
    }

    /** 404 unless the request URL is exactly the secret admin path. */
    public static function gate(): void {
        $secret = self::adminPath();
        $path = trim((string) parse_url($_SERVER['REQUEST_URI'] ?? '', PHP_URL_PATH), '/');
        if ($secret === '' || $path !== $secret) {
            self::notFound();
        }
    }

    public static function notFound(): void {
        http_response_code(404);
        header('Content-Type: text/html; charset=utf-8');
        echo '<h1>404 - Page Not Found</h1>';
        exit;
    }

    private static function startSession(): void {
        if (session_status() !== PHP_SESSION_NONE) return;
        $https = (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off')
            || strtolower($_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '') === 'https';
        session_name('pb_admin');
        session_set_cookie_params([
            'lifetime' => ADMIN_SESSION_TIMEOUT,
            'path' => '/',
            'secure' => $https,
            'httponly' => true,
            'samesite' => 'Strict',
        ]);
        session_start();
    }

    /** Mark this browser as admin (call only after gate() passed). */
    public static function grantAccess(): void {
        self::startSession();
        if (($_SESSION[ADMIN_SESSION_KEY] ?? false) !== true) session_regenerate_id(true);
        $_SESSION[ADMIN_SESSION_KEY] = true;
        $_SESSION[ADMIN_SESSION_EXPIRY] = time() + ADMIN_SESSION_TIMEOUT;
    }

    public static function isLoggedIn(): bool {
        self::startSession();
        if (($_SESSION[ADMIN_SESSION_KEY] ?? false) !== true) return false;
        if (($_SESSION[ADMIN_SESSION_EXPIRY] ?? 0) < time()) {
            unset($_SESSION[ADMIN_SESSION_KEY], $_SESSION[ADMIN_SESSION_EXPIRY]);
            return false;
        }
        $_SESSION[ADMIN_SESSION_EXPIRY] = time() + ADMIN_SESSION_TIMEOUT; // sliding
        return true;
    }

    /** Guard for admin-only JSON APIs — answers 401 and exits when this browser never opened the secret URL. */
    public static function requireAuth(): void {
        if (!self::isLoggedIn()) {
            http_response_code(401);
            header('Content-Type: application/json');
            echo json_encode(['error' => 'Unauthorized']);
            exit;
        }
    }
}
