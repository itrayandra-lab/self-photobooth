<?php
/**
 * Admin Panel - Standalone Page
 * This file is separate from the main photo booth app.
 * No main.js or camera.js included to avoid conflicts.
 */
require_once __DIR__ . '/../../lib/config.php';
require_once __DIR__ . '/../../lib/favicon.php';
require_once __DIR__ . '/../../lib/auth.php';

// Only reachable at the secret ADMIN_PATH URL (anything else → 404), No password.
AdminAuth::gate();
header('Cache-Control: no-cache, no-store, must-revalidate, max-age=0, private');
header('X-Robots-Tag: noindex, nofollow');
AdminAuth::grantAccess(); // no password: knowing the secret URL is enough

// Bypass server-side caches (Varnish/LiteSpeed) for the dynamic admin page.
// Without these headers, Hostinger's caching layer may serve the previous HTML
// after JS/CSS updates, making the user see stale UI even after git pull.
header('Cache-Control: no-cache, no-store, must-revalidate, max-age=0, private');
header('Pragma: no-cache');
header('Expires: 0');
header('Surrogate-Control: no-store');
?>
<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Admin Panel</title>

  <!-- Favicon -->
  <?php echo faviconTag(); ?>

  <!-- Fonts -->
  <link rel="preconnect" href="https://fonts.bunny.net">
  <link href="https://fonts.googleapis.com/css2?family=Geist:wght@300;400;500;600;700;800&display=swap" rel="stylesheet">

  <!-- Tailwind CDN -->
  <script src="https://cdn.tailwindcss.com"></script>

  <!-- Custom CSS -->
  <link rel="stylesheet" href="/assets/css/styles.css">

  <style>
    body { min-height: 100vh; }
    .admin-header {
      background: var(--ap-bg-card);
      border-bottom: 1px solid var(--ap-border);
      box-shadow: var(--ap-shadow-sm);
    }
    .tab-btn {
      padding: 8px 20px;
      border-radius: 8px;
      font-size: 13px;
      font-weight: 600;
      color: var(--ap-text-muted);
      border: 1px solid transparent;
      background: transparent;
      cursor: pointer;
      transition: all 0.15s;
    }
    .tab-btn:hover { color: var(--ap-purple); background: var(--ap-bg-muted); }
    .tab-btn.active {
      color: var(--ap-purple);
      background: var(--ap-bg-muted);
      border-color: var(--ap-border);
    }
    .upload-zone {
      border: 2px dashed var(--ap-border);
      border-radius: 12px;
      padding: 32px;
      text-align: center;
      cursor: pointer;
      transition: all 0.2s;
      background: var(--ap-bg-soft);
    }
    .upload-zone:hover, .upload-zone.dragover {
      border-color: var(--ap-purple);
      background: var(--ap-bg-muted);
    }
    .frame-card {
      border: 2px solid var(--ap-border);
      border-radius: 12px;
      overflow: hidden;
      background: var(--ap-bg-card);
      transition: all 0.2s;
    }
    .frame-card:hover { box-shadow: var(--ap-shadow-md); }
    .frame-card.active-frame {
      border-color: var(--ap-purple);
      box-shadow: 0 0 0 3px rgba(30, 58, 95, 0.15);
    }
    .frame-card .badge {
      position: absolute;
      top: 8px;
      right: 8px;
      background: var(--ap-purple);
      color: white;
      font-size: 10px;
      font-weight: 700;
      padding: 3px 8px;
      border-radius: 20px;
    }
    .toast {
      position: fixed;
      bottom: 24px;
      right: 24px;
      padding: 12px 20px;
      border-radius: 10px;
      font-size: 13px;
      font-weight: 500;
      z-index: 9999;
      animation: slideIn 0.3s ease;
    }
    .toast.success { background: #16a34a; color: white; }
    .toast.error { background: #dc2626; color: white; }
    @keyframes slideIn {
      from { transform: translateY(20px); opacity: 0; }
      to { transform: translateY(0); opacity: 1; }
    }
  </style>
</head>
<body style="background:var(--ap-bg-soft)">
  <!-- ── Header ── -->
  <header class="admin-header w-full py-4 px-6">
    <div class="max-w-6xl mx-auto flex items-center justify-between gap-3">
      <div>
          <h1 class="text-xl font-bold" style="color:var(--ap-purple)">🗂️ Admin Panel</h1>
          <p class="text-xs" style="color:var(--ap-text-muted)">Pengaturan Photo Booth</p>
      </div>
      <div class="flex items-center gap-2">
        <button id="btn-reload"
          class="text-xs font-semibold px-3 py-1.5 rounded-full"
          style="background:var(--ap-bg-muted);color:var(--ap-purple);border:1px solid var(--ap-border)">
          🔄 Segarkan
        </button>
        <a href="/"
          class="text-xs font-semibold px-3 py-1.5 rounded-full"
          style="background:var(--ap-bg-muted);color:var(--ap-purple);border:1px solid var(--ap-border);text-decoration:none">
          📸 Photo Booth
        </a>
          <span id="entry-count"
            class="text-xs font-semibold px-3 py-1 rounded-full"
            style="background:var(--ap-bg-muted);color:var(--ap-purple)">
            0 foto
          </span>
      </div>
    </div>
  </header>

  <!-- ── Tabs ── -->
  <div class="max-w-6xl mx-auto px-4 pt-6 pb-2">
    <div class="flex items-center gap-1" style="background:var(--ap-bg-card);border:1px solid var(--ap-border);border-radius:12px;padding:4px;width:fit-content">
      <button class="tab-btn active" data-tab="photos">📷 Daftar Foto</button>
      <button class="tab-btn" data-tab="frames">🖼️ Frame</button>
      <button class="tab-btn" data-tab="appearance">🎨 Brand &amp; Warna</button>
      <button class="tab-btn" data-tab="welcome">🏁 Welcome Screen</button>
    </div>
  </div>

  <!-- ── Main ── -->
  <main id="admin-main" class="max-w-6xl mx-auto px-4 py-4 space-y-4">
    <!-- Content rendered by JS -->
  </main>

  <!-- ── Toast container ── -->
  <div id="toast-container"></div>

  <!-- Admin JS only - NO main.js or camera.js! -->
  <!-- Bumped ?v=20261021: fix ".": "+" string-concat typo in handleDeleteFrame's
       error toast, add Welcome Screen tab (upload welcome video/frame/button) -->
  <script src="/assets/js/admin.js?v=20261024"></script>
  <script>
    // Tab switching
    document.querySelectorAll('.tab-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        if (window.adminApp) {
          window.adminApp.switchTab(btn.dataset.tab);
        }
      });
    });

    // Toast helper
    window.showToast = function(msg, type) {
      if (type === undefined) type = 'success';
      const container = document.getElementById('toast-container');
      const toast = document.createElement('div');
      toast.className = 'toast ' + type;
      toast.textContent = msg;
      container.appendChild(toast);
      setTimeout(function() {
        toast.style.opacity = '0';
        toast.style.transition = 'opacity 0.3s';
        setTimeout(function() { toast.remove(); }, 300);
      }, 3000);
    };

    // Reload button
    document.getElementById('btn-reload').addEventListener('click', function() {
      if (window.adminApp) {
        window.adminApp.refreshAll();
      }
    });

    // Update entry count
    window.addEventListener('load', function() {
      setInterval(function() {
        var countEl = document.getElementById('entry-count');
        if (countEl && window.adminApp && window.adminApp.tabData && window.adminApp.tabData.photos) {
          countEl.textContent = window.adminApp.tabData.photos.length + ' foto';
        }
      }, 1000);
    });
  </script>
</body>
</html>
