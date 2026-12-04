<?php
/**
 * Photo Booth PHP - Front Controller / Router
 * Single entry point for all non-static requests
 */

// Bypass server-side caches (Varnish/LiteSpeed) for the dynamic homepage.
// Without these headers, Hostinger's caching layer may serve the previous HTML
// after admin upload/disable or after settings change, making changes look
// reverted until TTL expires. The page is small and dynamic enough that
// revalidation is cheap.
header('Cache-Control: no-cache, no-store, must-revalidate, max-age=0, private');
header('Pragma: no-cache');
header('Expires: 0');
// Surrogate-Control tells reverse proxies (Varnish, Cloudflare, Squid) to
// not store the response. Cache-Control alone may be ignored by some proxies.
header('Surrogate-Control: no-store');

// Load config for dynamic theming (server-side)
$siteName = 'Dermond Photo Booth';
$cssVars = '';
try {
    require_once __DIR__ . '/../lib/config.php';
    require_once __DIR__ . '/../lib/store.php';
    require_once __DIR__ . '/../lib/favicon.php';
    try {
        $db = Database::getInstance();
        $stmt = $db->prepare("SELECT content FROM plus WHERE title = '_system_settings'");
        $stmt->execute();
        $result = $stmt->get_result();
        $row = $result->fetch_assoc();
        $stmt->close();
        if ($row && $row['content']) {
            $cfg = json_decode($row['content'], true) ?: [];
            $siteName = $cfg['site_name'] ?? $siteName;
            $primary = $cfg['primary_color'] ?? '#1e3a5f';
            $primaryLight = $cfg['primary_light'] ?? lightenHex($primary, 30);
            $primaryDark = darkenHex($primary, 20);
            $accent = $cfg['accent_color'] ?? lightenHex($primary, 15);
            $accentLight = $cfg['accent_light'] ?? lightenHex($primary, 50);
            $accentDark = $cfg['accent_dark'] ?? darkenHex($primary, 10);
            $cssVars = "--ap-bg-soft:#eef4fb;--ap-bg-card:#ffffff;--ap-bg-muted:#e0eaf6;"
                . "--ap-pink:{$accent};--ap-pink-light:{$accentLight};--ap-pink-dark:{$accentDark};"
                . "--ap-purple:{$primary};--ap-purple-light:{$primaryLight};--ap-purple-dark:{$primaryDark};"
                . "--ap-text-primary:{$primaryDark};--ap-text-secondary:{$primary};--ap-text-muted:#6b8ba8;"
                . "--ap-border:#c8ddf0;"
                . "--ap-shadow-sm:0 2px 10px rgba(30,58,95,0.08);"
                . "--ap-shadow-md:0 10px 30px rgba(30,58,95,0.14);"
                . "--ap-shadow-lg:0 18px 46px rgba(30,58,95,0.18);"
                . "--ap-gradient-btn:linear-gradient(135deg,{$accent} 0%,{$primary} 100%);"
                . "--ap-gradient-hero:linear-gradient(135deg,#eef4fb 0%,#dbe7f5 52%,#d0e0f0 100%);";
        }
    } catch (Exception $e) {}
} catch (Exception $e) {}

function lightenHex(string $hex, int $p): string {
    $hex = ltrim($hex, '#');
    $len = strlen($hex);
    $r = hexdec(substr($hex, 0, $len === 3 ? 1 : 2));
    $g = hexdec(substr($hex, $len === 3 ? 1 : 2, $len === 3 ? 1 : 2));
    $b = hexdec(substr($hex, $len === 3 ? 2 : 4, $len === 3 ? 1 : 2));
    $r = min(255, $r + (255 - $r) * $p / 100);
    $g = min(255, $g + (255 - $g) * $p / 100);
    $b = min(255, $b + (255 - $b) * $p / 100);
    return '#' . dechex((int)$r) . dechex((int)$g) . dechex((int)$b);
}
function darkenHex(string $hex, int $p): string {
    $hex = ltrim($hex, '#');
    $len = strlen($hex);
    $r = hexdec(substr($hex, 0, $len === 3 ? 1 : 2));
    $g = hexdec(substr($hex, $len === 3 ? 1 : 2, $len === 3 ? 1 : 2));
    $b = hexdec(substr($hex, $len === 3 ? 2 : 4, $len === 3 ? 1 : 2));
    $r = max(0, (int)($r * (100 - $p) / 100));
    $g = max(0, (int)($g * (100 - $p) / 100));
    $b = max(0, (int)($b * (100 - $p) / 100));
    return '#' . dechex($r) . dechex($g) . dechex($b);
}

// Route mapping
$uri = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH);
$uri = trim($uri, '/');

// ── Page routes ──
require_once __DIR__ . '/../lib/auth.php';
$adminPath = AdminAuth::adminPath();
if ($adminPath !== '' && $uri === $adminPath) {
    // Secret admin URL (ADMIN_PATH in config/.env) → login form / admin panel
    require __DIR__ . '/admin/index.php';
    exit;
}

switch ($uri) {
    default:
        // API routes handled by nginx → php-fpm directly
        if (str_starts_with($uri, 'api/')) {
            http_response_code(404);
            header('Content-Type: application/json');
            echo json_encode(['error' => 'API route not found']);
            exit;
        }
        // Everything else → SPA home page (render HTML below)
        break;
}
?>
<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title><?php echo htmlspecialchars($siteName); ?> 2026</title>

  <!-- Dynamic theme CSS (server-side) -->
  <?php if ($cssVars): ?>
  <style>:root{<?php echo $cssVars; ?>}</style>
  <?php endif; ?>

  <!-- Favicon -->
  <?php echo faviconTag(); ?>

  <!-- Fonts: Geist (only the weights the kiosk uses) -->
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;600;700;800;900&display=swap" rel="stylesheet">


  <!-- Custom CSS -->
  <link rel="stylesheet" href="/assets/css/styles.css?v=<?= @filemtime(__DIR__ . '/assets/css/styles.css') ?>">
</head>
<body class="kiosk-page welcome-mode">

  <main class="site-main">
    <!-- ── Phase Mount (welcome/template/camera/detail/share/success, rendered by main.js) ── -->
    <div id="phase-mount" class="phase-mount"></div>
  </main>

  <!-- Scripts -->
  <script defer src="/assets/js/camera.js?v=<?= @filemtime(__DIR__ . '/assets/js/camera.js') ?>"></script>
  <script defer src="/assets/js/stickers.js?v=<?= @filemtime(__DIR__ . '/assets/js/stickers.js') ?>"></script>
  <script defer src="/assets/js/editor.js?v=<?= @filemtime(__DIR__ . '/assets/js/editor.js') ?>"></script>
  <script defer src="/assets/js/main.js?v=<?= @filemtime(__DIR__ . '/assets/js/main.js') ?>"></script>
  <script defer src="/assets/js/remote.js?v=<?= @filemtime(__DIR__ . '/assets/js/remote.js') ?>"></script>
  <script defer src="/assets/js/handnav.js?v=<?= @filemtime(__DIR__ . '/assets/js/handnav.js') ?>"></script>
</body>
</html>
