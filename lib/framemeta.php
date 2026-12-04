<?php
/** Metadata frame (jumlah jendela foto, lebar, tinggi) di data/frame-meta.json; dibaca kios untuk filter 2/3/4 foto dan rasio. */
function frame_meta_file(): string { $d = __DIR__ . '/../data'; if (!is_dir($d)) @mkdir($d, 0755, true); return $d . '/frame-meta.json'; }
function frame_meta_all(): array { $f = frame_meta_file(); return is_file($f) ? (json_decode(file_get_contents($f), true) ?: []) : []; }
function frame_meta_set(string $key, int $n, int $w, int $h): void {
    $m = frame_meta_all(); $m[$key] = ['n' => $n, 'w' => $w, 'h' => $h];
    file_put_contents(frame_meta_file(), json_encode($m), LOCK_EX);
}
