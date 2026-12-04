<?php
// Impor frame dari vixv-booth-studio (format "Kios 9x16") ke photobooth: salin PNG + daftar ke tabel frames.
// Pakai: php tools/import-studio-frames.php [folder-studio] [filter-nama]
// Kunci frame = gaya__merek__acara (huruf kecil), dipakai admin untuk filter galeri.
require_once __DIR__ . '/../lib/config.php';
require_once __DIR__ . '/../lib/db.php';
require_once __DIR__ . '/../lib/framemeta.php';
$src = ($argv[1] ?? "") ?: realpath(__DIR__ . '/../../../01-output/lumabooth-custom/studio');
$flt = strtolower($argv[2] ?? '');
$styles = ['Koran Besar NYT', 'Futuristik Neon', 'Retro 70-an', 'Art Deco Emas', 'Bingkai dari Gambar', 'Koran Klasik', 'Koran Modern', 'Sampul Majalah', 'Film Strip', 'Polaroid Scrapbook', 'Editorial Minimal'];
$brands = ['Lunaray', 'Labcos', 'Dermond', 'Beautylatory', 'Cantik.AI'];
$slug = fn($s) => trim(preg_replace('/[^a-z0-9]+/', '-', strtolower($s)), '-');
$db = Database::getInstance(); $n = 0;
if (!is_dir(FRAMES_DIR)) mkdir(FRAMES_DIR, 0755, true);
$fmts = ['Kios 9x16' => '', 'Kios A4-A5' => 'a4a5', 'Kios Strip' => 'strip', 'Kios 4x6' => '4x6']; // akhiran kunci per rasio
foreach (glob($src . '/Vixv * - Kios *', GLOB_ONLYDIR) as $d) {
    $base = basename($d);
    if ($flt !== '' && !str_contains(strtolower($base), $flt)) continue;
    $png = "$d/$base Frame.png";
    $m = null;
    if (!is_file($png) || !preg_match('/^Vixv (.+?) - (.+) - (Kios .+)$/', $base, $m) || !isset($fmts[$m[3]])) continue;
    [$style, $rest] = [$m[1], $m[2]]; $fx = $fmts[$m[3]]; $brand = 'Umum'; $event = $rest;
    foreach ($brands as $b) if (str_starts_with($rest, $b . ' ')) { $brand = $b; $event = substr($rest, strlen($b) + 1); break; }
    if (!array_filter($styles, fn($x) => $style === $x || str_starts_with($style, $x . ' '))) continue;
    $key = $slug($style) . '__' . $slug($brand) . '__' . $slug($event) . ($fx ? "__$fx" : '');
    if (!is_file(FRAMES_DIR . "/$key.png") || filesize($png) !== filesize(FRAMES_DIR . "/$key.png")) copy($png, FRAMES_DIR . "/$key.png");
    if (preg_match('/<Template[^>]*Width="(\d+)" Height="(\d+)"/', file_get_contents("$d/template.xml"), $t)) frame_meta_set($key, substr_count(file_get_contents("$d/template.xml"), '<Photo '), (int) $t[1], (int) $t[2]);
    $url = "/assets/frames/$key.png"; $label = "$style · $brand · $event" . ($fx ? " · $fx" : '');
    $st = $db->prepare('INSERT INTO frames (frame_key, frame_path, label) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE frame_path = VALUES(frame_path), label = VALUES(label)');
    $st->bind_param('sss', $key, $url, $label); $st->execute(); $st->close(); $n++;
}
echo "diimpor: $n frame\n";
