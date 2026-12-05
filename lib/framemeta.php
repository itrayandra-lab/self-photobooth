<?php
/** Metadata frame (jumlah jendela foto, lebar, tinggi) di data/frame-meta.json; dibaca kios untuk filter 2/3/4 foto dan rasio. */
function frame_meta_file(): string { $d = __DIR__ . '/../data'; if (!is_dir($d)) @mkdir($d, 0755, true); return $d . '/frame-meta.json'; }
function frame_meta_all(): array { $f = frame_meta_file(); return is_file($f) ? (json_decode(file_get_contents($f), true) ?: []) : []; }
function frame_meta_set(string $key, int $n, int $w, int $h): void {
    $m = frame_meta_all(); $m[$key] = ['n' => $n, 'w' => $w, 'h' => $h] + ($m[$key] ?? []); // + : label/gaya/merek/acara hasil edit admin tetap ada saat gambar diganti
    file_put_contents(frame_meta_file(), json_encode($m), LOCK_EX);
}
function frame_meta_edit(string $key, array $f): void {
    $m = frame_meta_all(); $e = $m[$key] ?? [];
    foreach (['l', 's', 'b', 'e'] as $k) if (array_key_exists($k, $f)) { $v = trim(mb_substr((string)$f[$k], 0, 60)); if ($v === '') unset($e[$k]); else $e[$k] = $v; }
    if (isset($f['n']) && (int)$f['n'] >= 2 && (int)$f['n'] <= 6) $e['n'] = (int)$f['n'];
    $m[$key] = $e; file_put_contents(frame_meta_file(), json_encode($m, JSON_UNESCAPED_UNICODE), LOCK_EX);
}
/** Desain studio (pilihan + teks) per frame di data/frame-designs/<kunci>.json, supaya frame bisa dibuka lagi dan diedit penuh di Studio. */
function frame_design_file(string $key): string { $d = __DIR__ . '/../data/frame-designs'; if (!is_dir($d)) @mkdir($d, 0755, true); return $d . '/' . preg_replace('/[^a-zA-Z0-9_\-]/', '', $key) . '.json'; }
function frame_design_get(string $key): ?array { $f = frame_design_file($key); return is_file($f) ? (json_decode(file_get_contents($f), true) ?: null) : null; }
function frame_design_set(string $key, string $json): void { if (strlen($json) <= 60000 && is_array(json_decode($json, true))) file_put_contents(frame_design_file($key), $json, LOCK_EX); }
