<?php
/**
 * Download Page — Photo Strip via QR Code Scan
 * GET /download.php?code=pb_xxxxxxxx
 *
 * Shows photo strip with QR code for scanning, auto-downloads on load.
 */
require_once __DIR__ . '/../lib/config.php';
require_once __DIR__ . '/../lib/db.php';
require_once __DIR__ . '/../lib/store.php';
require_once __DIR__ . '/../lib/favicon.php';
require_once __DIR__ . '/../lib/print.php';

$code = $_GET['code'] ?? '';
$photo = null;
$error = '';

if (empty($code)) {
    $error = 'Kode tidak ditemukan';
} else {
    try {
        $photo = PhotoStore::getByCode($code);
    } catch (Throwable $e) {}
    if (!$photo) {
        $error = 'Foto tidak ditemukan';
    }
}

$downloadUrl = '';
$imageUrl = '';
if ($photo) {
    $imageUrl = $photo['imageUrl'] ?? '';
    if (str_starts_with($imageUrl, '/')) {
        $imageUrl = BASE_URL . $imageUrl;
    }
    $downloadUrl = $imageUrl;
}
?>
<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Foto Strip</title>
  <?php echo faviconTag(); ?>
  <script src="https://cdn.tailwindcss.com"></script>
  <link href="https://fonts.googleapis.com/css2?family=Geist:wght@400;500;600;700;800&display=swap" rel="stylesheet">
  <style>
    * { font-family: 'Geist', sans-serif; }
    body { background: #f8fafc; }
  </style>
</head>
<body class="min-h-screen flex items-center justify-center p-4">

  <?php if ($error): ?>
    <div class="text-center">
      <p class="text-sm text-gray-500"><?= htmlspecialchars($error) ?></p>
      <a href="/" class="text-xs text-blue-500 mt-2 block">Ambil Foto Baru</a>
    </div>

  <?php elseif ($photo): ?>
    <div class="text-center space-y-4">

      <!-- Photo -->
      <div class="flex justify-center">
        <img
          src="<?= htmlspecialchars($imageUrl) ?>"
          alt="Foto Strip"
          class="rounded-lg"
          style="max-width:200px;aspect-ratio:9/16;object-fit:cover"
          onerror="this.style.display='none'"
        />
      </div>

      <!-- QR Code -->
      <div style="background:#fff;border:1px solid #e5e7eb;border-radius:16px;padding:20px;display:inline-block">
        <p class="text-xs font-semibold mb-3 text-gray-500">Scan untuk simpan ke galeri</p>
        <img
          src="https://api.qrserver.com/v1/create-qr-code/?size=180x180&data=<?= urlencode('https://photobooth.test/download.php?code=' . htmlspecialchars($code)) ?>"
          alt="QR Code"
          width="180"
          height="180"
          style="display:block;border-radius:8px"
        />
        <a href="<?= htmlspecialchars($downloadUrl) ?>" download
          class="block mt-3 text-xs font-semibold text-blue-500">
          Download Foto
        </a>
      </div>

      <?php if (!empty(print_settings()['wa_print_link'])): ?>
      <a href="/cetak.html?code=<?= urlencode($code) ?>" class="block text-sm font-semibold text-blue-600">🖨️ Cetak foto ini di booth</a>
      <?php endif; ?>
      <a href="/" class="text-xs text-gray-400 block">Ambil Foto Baru</a>

    </div>

    <!-- Auto download -->
    <script>
      var a = document.createElement('a');
      a.href = '<?= htmlspecialchars($downloadUrl) ?>';
      a.download = 'foto_strip.jpg';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    </script>
  <?php endif; ?>

</body>
</html>
