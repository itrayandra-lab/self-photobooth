<?php
// Daftar ilustrasi untuk Studio Desain (nama berkas tanpa .png)
header('Content-Type: application/json');
echo json_encode(array_map(fn($f) => basename($f, '.png'), glob(__DIR__ . '/../assets/illus/*.png')));
