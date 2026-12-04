<?php
/**
 * Photo Booth PHP - Simple Router
 * Maps clean URLs to page files
 */

// Get the request URI
$uri = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$uri = trim($uri, '/');

// Route mapping
$routes = [
    '' => 'index.php',
    'home' => 'index.php',
    'index' => 'index.php',
];

// API routes (handled by .htaccess, but fallback here)
if (str_starts_with($uri, 'api/')) {
    // API routing - already handled by Apache mod_rewrite
    return false;
}

// Serve static files
$staticExtensions = ['css', 'js', 'png', 'jpg', 'jpeg', 'gif', 'webp', 'svg', 'ico', 'woff', 'woff2'];
$pathInfo = pathinfo($uri);
if (!empty($pathInfo['extension']) && in_array(strtolower($pathInfo['extension']), $staticExtensions)) {
    return false; // Let Apache serve it
}

// Route to page
if (isset($routes[$uri])) {
    include $routes[$uri];
    return;
}

// 404
http_response_code(404);
echo '<h1>404 - Page Not Found</h1>';
echo '<p>The page you are looking for does not exist.</p>';
echo '<a href="/">Go to Photo Booth</a>';
