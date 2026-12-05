<?php
/**
 * Photo Booth PHP - Configuration
 * Load env vars and define constants
 */

// Load .env file manually (no composer needed)
$envFile = __DIR__ . '/../config/.env';
if (file_exists($envFile)) {
    $lines = file($envFile, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES);
    foreach ($lines as $line) {
        if (strpos(trim($line), '#') === 0) continue;
        if (strpos($line, '=') === false) continue;
        list($key, $value) = explode('=', $line, 2);
        $key = trim($key);
        $value = trim($value);
        // Strip surrounding quotes if present (handles "value" or 'value')
        if ((strlen($value) >= 2) && (($value[0] === '"' && substr($value, -1) === '"') || ($value[0] === "'" && substr($value, -1) === "'"))) {
            $value = substr($value, 1, -1);
        }
        if (!array_key_exists($key, $_ENV)) {
            $_ENV[$key] = $value;
            putenv("$key=$value");
        }
    }
}

/**
 * Read an env var with multiple aliases (Laravel DB_HOST ↔ DATABASE_HOST, etc.)
 * Checks $_ENV first, then getenv(), so it works regardless of PHP variables_order config.
 */
function env(string $name, $default = null) {
    if (array_key_exists($name, $_ENV)) return $_ENV[$name];
    $val = getenv($name);
    if ($val !== false) return $val;
    return $default;
}

// Alias map: prefer Laravel-style names if set, fall back to PHP-style
function envAlias(array $names, $default = null) {
    foreach ($names as $n) {
        $v = env($n, null);
        if ($v !== null && $v !== '') return $v;
    }
    return $default;
}

// Database — accept both Laravel-style (DB_*) and PHP-style (DATABASE_*)
define('DB_HOST', envAlias(['DB_HOST', 'DATABASE_HOST'], 'localhost'));
define('DB_PORT', envAlias(['DB_PORT', 'DATABASE_PORT'], '3306'));
define('DB_NAME', envAlias(['DB_DATABASE', 'DB_NAME', 'DATABASE_NAME'], 'photobooth'));
define('DB_USER', envAlias(['DB_USERNAME', 'DB_USER', 'DATABASE_USER'], 'root'));
define('DB_PASS', envAlias(['DB_PASSWORD', 'DATABASE_PASSWORD'], ''));

// Base URL
define('BASE_URL', rtrim(env('BASE_URL', 'http://localhost:8000'), '/'));

/**
 * Public URL used in QR codes and WhatsApp links. When BASE_URL is left at
 * its local default, follow the current request host so kiosk/LAN URLs remain
 * usable from another device.
 */
function publicBaseUrl(): string {
    if (BASE_URL !== '' && BASE_URL !== 'http://localhost:8000') {
        return rtrim(BASE_URL, '/');
    }
    if (PHP_SAPI === 'cli' || empty($_SERVER['HTTP_HOST'])) {
        return rtrim(BASE_URL, '/');
    }
    $forwardedProto = trim(explode(',', $_SERVER['HTTP_X_FORWARDED_PROTO'] ?? '')[0]);
    $scheme = $forwardedProto ?: (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off' ? 'https' : 'http');
    $forwardedHost = trim(explode(',', $_SERVER['HTTP_X_FORWARDED_HOST'] ?? '')[0]);
    $host = $forwardedHost ?: $_SERVER['HTTP_HOST'];
    return $scheme . '://' . $host;
}

// WAHA
define('WAHA_API_URL', env('WAHA_API_URL', 'https://wa.raycorpgroup.com/api'));
define('WAHA_API_KEY', env('WAHA_API_KEY', ''));
define('WAHA_SESSION', env('WAHA_SESSION', 'default'));
define('SENDER_NUMBER', env('SENDER_NUMBER', ''));

// Midtrans (Snap). Sandbox bila MIDTRANS_IS_PRODUCTION bukan 'true'. Kunci hanya dari config/.env.
define('MIDTRANS_SERVER_KEY', env('MIDTRANS_SERVER_KEY', ''));
define('MIDTRANS_CLIENT_KEY', env('MIDTRANS_CLIENT_KEY', ''));
define('MIDTRANS_IS_PRODUCTION', strtolower(env('MIDTRANS_IS_PRODUCTION', 'false')) === 'true');

// Paths (public/ is web root, others are outside for security)
define('ROOT_DIR', dirname(__DIR__));
define('PUBLIC_DIR', ROOT_DIR . '/public');
define('UPLOAD_DIR', PUBLIC_DIR . '/uploads');
define('DATA_DIR', ROOT_DIR . '/data');
define('ASSETS_DIR', PUBLIC_DIR . '/assets');
define('FRAMES_DIR', ASSETS_DIR . '/frames');

// Max upload size
define('MAX_UPLOAD_SIZE', intval($_ENV['MAX_UPLOAD_SIZE'] ?? 10485760));

// Photo strip dimensions
define('STRIP_WIDTH', 1080);
define('STRIP_HEIGHT', 1920);

// Frame slot coordinates (native frame size: 2295x4080)
// These are scaled in image.php to match the output canvas (1080x1920)
// Measured by scanning transparent holes in the frame PNG:
//   Slot 1 hole: x=181, y=490, w=1931, h=1511
//   Slot 2 hole: x=181, y=2081, w=1932, h=1511
// Slots are expanded ~8px on each side to fully cover the anti-aliased frame edges
define('FRAME_SLOTS', [
    'frame_2' => [
        ['x' => 173, 'y' => 482,  'w' => 1947, 'h' => 1527, 'radius' => 0],
        ['x' => 173, 'y' => 2073, 'w' => 1947, 'h' => 1527, 'radius' => 0],
    ],
]);

// Available frames
define('AVAILABLE_FRAMES', [
    'frame_2' => 'Dermond',
]);

// Allowed origins for CORS (if needed)
// Only send security headers when in HTTP context (not CLI)
if (php_sapi_name() !== 'cli' && !headers_sent()) {
    header('X-Content-Type-Options: nosniff');
}
