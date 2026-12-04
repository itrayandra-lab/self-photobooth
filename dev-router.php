<?php
// Router lokal untuk `php -S` (pengganti .htaccess). Dipakai: php -S 127.0.0.1:8800 -t public dev-router.php
$u = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
$f = __DIR__ . '/public' . $u;
if ($u !== '/' && is_file($f)) return false;
if (preg_match('#^/api/([a-z0-9-]+)$#', $u, $m) && is_file(__DIR__ . "/public/api/$m[1].php")) { require __DIR__ . "/public/api/$m[1].php"; return true; }
require __DIR__ . '/public/index.php';
