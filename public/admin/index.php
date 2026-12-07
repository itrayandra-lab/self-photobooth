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
    :root { color-scheme: dark; --ap-bg-soft:#06152e; --ap-bg-card:#0c2144; --ap-bg-muted:#12305c; --ap-border:rgba(255,255,255,.11);
      --ap-purple:#f2c77c; --ap-purple-light:#f7dca6; --ap-purple-dark:#c99a45; --ap-text-primary:#f6efdd; --ap-text-secondary:#d3dcec; --ap-text-muted:#8fa6c6;
      --ap-shadow-sm:none; --ap-shadow-md:0 8px 24px rgba(0,0,0,.35); }
    body { min-height: 100vh; font-size: 13px; background: radial-gradient(1200px 500px at 50% -10%, #0d2f5e 0%, var(--ap-bg-soft) 60%) fixed !important; color: var(--ap-text-primary); }
    .text-white { color:#0b1d3a !important; font-weight:700; }
    #admin-main > div > div[style*="border-radius:16px"], #admin-main > div[style*="border-radius:16px"] { border-radius:10px !important; padding:14px !important; }
    #admin-main h3 { font-size:12px; letter-spacing:.06em; text-transform:uppercase; }
    #admin-main p.text-xs { line-height:1.45; }
    #admin-main table th { padding:7px 12px !important; font-size:11px; letter-spacing:.06em; text-transform:uppercase; background:var(--ap-bg-muted) !important; }
    #admin-main table td { padding:6px 12px !important; }
    #admin-main table tr:hover td { background:rgba(242,199,124,.06) !important; }
    #admin-main tbody tr { background:transparent !important; }
    #admin-main table img { width:27px !important; height:48px !important; object-fit:cover; border-radius:4px !important; }
    #admin-main input:not([type=checkbox]):not([type=file]), #admin-main select { border-radius:8px !important; padding:6px 10px !important; }
    #admin-main button.rounded-xl, #admin-main button.rounded-full { border-radius:8px !important; }
    .adm-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(320px,1fr)); gap:10px; align-items:start; }
    .adm-grid > .adm-wide { grid-column:1 / -1; order:9; }
    .upload-zone { padding:14px !important; border-radius:8px !important; }
    .admin-header { background:rgba(6,21,46,.85); backdrop-filter:blur(10px); position:sticky; top:0; z-index:20; }
    .tab-btn { padding:6px 12px; border-radius:6px; font-size:12px; }
    .kpi { display:grid; grid-template-columns:repeat(auto-fit,minmax(140px,1fr)); gap:8px; }
    .kpi > div { background:var(--ap-bg-card); border:1px solid var(--ap-border); border-radius:10px; padding:8px 12px; }
    .kpi b { display:block; font-size:20px; line-height:1.1; color:var(--ap-purple); }
    .kpi span { font-size:10px; letter-spacing:.08em; text-transform:uppercase; color:var(--ap-text-muted); }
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
      border: 1px solid var(--ap-border);
      border-radius: 8px;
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
    /* ── Gaya Ray Content OS: sidebar kiri, kartu gelap, aksen emas ── */
    @media (min-width: 900px) {
      body { padding-left: 232px; }
      .admin-header { position: fixed; left: 0; top: 0; bottom: 0; width: 232px !important; padding: 18px 12px !important; border-right: 1px solid var(--ap-border); border-bottom: 0; background: linear-gradient(180deg,#0a1d3b,#06152e); overflow-y: auto; }
      .admin-header > div { flex-direction: column; align-items: stretch !important; flex-wrap: nowrap !important; height: 100%; max-width: none; margin: 0; gap: 18px; }
      .admin-header nav { flex-direction: column; align-items: stretch; flex: 0 0 auto; gap: 4px; }
      .admin-header .tab-btn { text-align: left; padding: 11px 14px; font-size: 13px; border-radius: 10px; display: flex; gap: 10px; align-items: center; }
      .admin-header .tab-btn::before { content: attr(data-ic); font-size: 15px; }
      .admin-header .tab-btn.active { background: rgba(242,199,124,.14); border-color: rgba(242,199,124,.35); }
      .admin-header > div > div:last-child { flex-direction: column; align-items: stretch; margin-top: auto; }
      .admin-header > div > div:last-child > * { text-align: center; }
      #admin-main { max-width: 1500px; margin: 0 auto; }
    }
    .kpi > div { border-radius: 14px; padding: 12px 16px; background: linear-gradient(160deg,#0f2a52,#0a1d3b); }
    .kpi b { font-size: 28px; font-family: Georgia, 'Times New Roman', serif; }
    #admin-main > div > div[style*="border-radius"] { background: linear-gradient(165deg,#0e2447,#0a1c3a) !important; border-radius: 14px !important; }

    /* ── Halaman admin: kartu, tab, galeri, modal ── */
    .ap-card { background: linear-gradient(165deg,#0e2447,#0a1c3a); border:1px solid var(--ap-border); border-radius:14px; padding:20px; }
    .ap-card h3 { font-weight:700; color:var(--ap-purple); margin-bottom:4px; font-size:15px; }
    .ap-sub { font-size:12px; color:var(--ap-text-muted); }
    .ap-card .ap-sub { line-height:1.5; }
    .ap-two { display:grid; grid-template-columns:repeat(auto-fit,minmax(340px,1fr)); gap:14px; align-items:start; }
    .ap-banner { display:block; background:linear-gradient(135deg,#12305c,#1b4a86); border:1px solid var(--ap-border); color:var(--ap-purple); border-radius:10px; padding:10px 14px; font-size:12px; text-decoration:none; font-weight:700; }
    .ap-in { background:var(--ap-bg-muted); color:var(--ap-text-primary); border:1px solid var(--ap-border); border-radius:10px; padding:7px 11px; font-size:12px; }
    .ap-fld { display:flex; flex-direction:column; gap:3px; font-size:12px; color:var(--ap-text-secondary); }
    .ap-bar { display:flex; gap:8px; flex-wrap:wrap; align-items:center; margin:10px 0; }
    .ap-btn { background:var(--ap-purple); color:#0b1d3a; border:1px solid transparent; border-radius:10px; padding:7px 14px; font-size:12px; font-weight:700; cursor:pointer; }
    .ap-btn.ghost { background:var(--ap-bg-muted); color:var(--ap-text-primary); border-color:var(--ap-border); }
    .ap-btn.danger { background:#7f1d1d; color:#fecaca; }
    .ap-btn:disabled { opacity:.4; cursor:default; }
    .ap-tabs { display:flex; gap:6px; flex-wrap:wrap; margin:12px 0 4px; }
    .ap-tab { background:var(--ap-bg-muted); color:var(--ap-text-secondary); border:1px solid var(--ap-border); border-radius:999px; padding:7px 14px; font-size:12px; font-weight:600; cursor:pointer; }
    .ap-tab i { font-style:normal; opacity:.7; margin-left:4px; }
    .ap-tab.on { background:rgba(242,199,124,.16); border-color:rgba(242,199,124,.5); color:var(--ap-purple); }
    .ap-seg { display:inline-flex; border:1px solid var(--ap-border); border-radius:10px; overflow:hidden; }
    .ap-seg button { background:var(--ap-bg-muted); color:var(--ap-text-secondary); padding:6px 11px; font-size:14px; }
    .ap-seg button.on { background:rgba(242,199,124,.2); color:var(--ap-purple); }
    .ap-pager { display:flex; gap:6px; flex-wrap:wrap; align-items:center; justify-content:center; margin-top:14px; }
    .ap-table { width:100%; border-collapse:collapse; font-size:12px; color:var(--ap-text-secondary); }
    .ap-table th { text-align:left; padding:8px; background:#0a1d3b; color:var(--ap-text-muted); font-size:11px; text-transform:uppercase; }
    .ap-table td { padding:8px; border-top:1px solid var(--ap-border); vertical-align:middle; }
    .ap-table tr.is-off { opacity:.5; }
    .fgrid { display:grid; grid-template-columns:repeat(auto-fill,minmax(170px,1fr)); gap:12px; }
    .fcard { position:relative; background:#0a1c3a; border:1px solid var(--ap-border); border-radius:12px; overflow:hidden; display:flex; flex-direction:column; }
    .fcard.is-act { border-color:var(--ap-purple); box-shadow:0 0 0 1px var(--ap-purple); }
    .fcard.is-off img { opacity:.45; }
    .fcard img { width:100%; aspect-ratio:3/4; object-fit:contain; background:#050f22; }
    .fcard .fsel { position:absolute; top:8px; left:8px; z-index:3; background:#000c; border-radius:6px; padding:6px 7px; cursor:pointer; line-height:0; }
    .fcard .fsel input { width:18px; height:18px; cursor:pointer; }
    .fbadge { position:absolute; top:8px; right:8px; background:var(--ap-purple); color:#0b1d3a; font-size:10px; font-weight:800; padding:2px 8px; border-radius:999px; }
    .fbody { padding:10px; display:flex; flex-direction:column; gap:3px; flex:1; }
    .fbody b { font-size:12px; color:var(--ap-text-primary); line-height:1.3; }
    .chips { display:flex; gap:5px; margin-top:3px; }
    .chips i { font-style:normal; font-size:10px; background:var(--ap-bg-muted); border:1px solid var(--ap-border); border-radius:999px; padding:1px 8px; color:var(--ap-text-secondary); }
    .frow { display:flex; align-items:center; justify-content:space-between; gap:6px; margin-top:auto; padding-top:8px; }
    #fe-modal { display:none; position:fixed; inset:0; z-index:200; background:#000b; align-items:center; justify-content:center; padding:16px; }
    .fe-card { position:relative; background:linear-gradient(165deg,#0e2447,#0a1c3a); border:1px solid var(--ap-purple); border-radius:16px; padding:22px; width:min(640px,100%); max-height:92vh; overflow:auto; }
    .fe-card h3 { color:var(--ap-purple); font-weight:800; }
    .ghead { display:flex; gap:8px; align-items:center; flex-wrap:wrap; margin:18px 0 8px; padding:8px 12px; background:#0a1d3b; border-left:3px solid var(--ap-purple); border-radius:8px; }
    .ghead b { color:var(--ap-purple); font-size:13px; margin-right:auto; }
    .hm-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(170px,1fr)); gap:12px; }
    .hm-c { background:linear-gradient(160deg,#0f2a52,#0a1d3b); border:1px solid var(--ap-border); border-radius:14px; padding:14px 16px; display:flex; flex-direction:column; }
    .hm-c b { font-family:Georgia,serif; font-size:26px; color:var(--ap-purple); }
    .hm-c span { font-size:12px; color:var(--ap-text-secondary); } .hm-c small { font-size:11px; color:var(--ap-text-muted); }
    .hm-k { display:flex; gap:10px; padding:8px 0; border-top:1px solid var(--ap-border); font-size:12px; color:var(--ap-text-secondary); align-items:flex-start; }
    .hm-k.ok span { color:#4ade80; } .hm-k.bad span { color:#f59e0b; } .hm-k.info span { color:#60a5fa; }
    .ph { display:flex; gap:14px; align-items:center; margin:2px 0 14px; }
    .ph > span { font-size:26px; width:48px; height:48px; display:flex; align-items:center; justify-content:center; background:rgba(242,199,124,.12); border:1px solid rgba(242,199,124,.35); border-radius:14px; }
    .ph h2 { font-family:Georgia,serif; font-size:22px; color:var(--ap-text-primary); line-height:1.1; }
    .ph p { font-size:12px; color:var(--ap-text-muted); margin-top:2px; }
    .sw { position:relative; display:inline-block; width:50px; height:28px; flex:none; }
    .sw input { opacity:0; width:0; height:0; }
    .sw i { position:absolute; inset:0; background:#2a3a57; border-radius:999px; cursor:pointer; transition:.2s; }
    .sw i::before { content:''; position:absolute; width:22px; height:22px; left:3px; top:3px; background:#fff; border-radius:50%; transition:.2s; }
    .sw input:checked + i { background:var(--ap-purple); } .sw input:checked + i::before { transform:translateX(22px); background:#0b1d3a; }
    .hero { display:flex; gap:16px; align-items:center; justify-content:space-between; flex-wrap:wrap; }
    .hero.on { border-color:rgba(74,222,128,.5); }
    .bdg { display:inline-block; font-size:10px; font-weight:800; letter-spacing:.04em; padding:2px 9px; border-radius:999px; background:#22314f; color:#9db4d8; }
    .bdg.ok { background:rgba(74,222,128,.16); color:#4ade80; } .bdg.warn { background:rgba(245,158,11,.18); color:#f59e0b; } .bdg.bad { background:rgba(248,113,113,.18); color:#f87171; } .bdg.gold { background:rgba(242,199,124,.18); color:#f2c77c; }
    .kv { display:flex; gap:10px; justify-content:space-between; align-items:center; padding:8px 0; border-top:1px solid var(--ap-border); font-size:12px; color:var(--ap-text-secondary); }
    .kv:first-of-type { border-top:0; }
    .pbar { height:8px; background:#16294a; border-radius:99px; overflow:hidden; min-width:90px; } .pbar i { display:block; height:100%; background:linear-gradient(90deg,#c99a45,#f2c77c); }
    .pgrid { display:grid; grid-template-columns:repeat(auto-fill,minmax(190px,1fr)); gap:12px; }
    .pcard { background:#0a1c3a; border:1px solid var(--ap-border); border-radius:12px; overflow:hidden; display:flex; flex-direction:column; }
    .pcard img { width:100%; aspect-ratio:3/4; object-fit:cover; background:#050f22; }
    .pcard .fbody { gap:2px; }
    .paper { display:grid; gap:3px; width:120px; padding:6px; background:#f4efe3; border-radius:4px; box-shadow:0 2px 10px #0008; }
    .paper i { background:#7f8fb0; border-radius:2px; }
    .dlgprev { background:linear-gradient(155deg,#12365e,#071a36); border:1px solid rgba(255,255,255,.18); border-radius:16px; padding:14px; text-align:center; color:#fff; }
    .fe-x { position:absolute; top:12px; right:14px; color:var(--ap-text-muted); font-size:18px; }
  </style>
</head>
<body style="background:var(--ap-bg-soft)">
  <!-- ── Header + tab (satu baris, ringkas) ── -->
  <header class="admin-header w-full py-2 px-4">
    <div class="max-w-7xl mx-auto flex items-center gap-4 flex-wrap">
      <div class="flex items-baseline gap-2">
        <h1 class="text-base font-extrabold tracking-wide" style="color:var(--ap-purple)">PHOTOBOOTH</h1>
        <span class="text-xs" style="color:var(--ap-text-muted)">Admin</span>
      </div>
      <nav class="flex items-center gap-1 flex-1">
        <button class="tab-btn active" data-tab="home" data-ic="🏠">Beranda</button>
        <button class="tab-btn" data-tab="photos" data-ic="🖼️">Foto</button>
        <button class="tab-btn" data-tab="frames" data-ic="🎞️">Frame</button>
        <button class="tab-btn" data-tab="print" data-ic="🖨️">Cetak &amp; Bayar</button>
        <button class="tab-btn" data-tab="settings" data-ic="⚙️">Pengaturan</button>
      </nav>
      <div class="flex items-center gap-2">
        <span id="entry-count" class="text-xs font-semibold px-2 py-1 rounded-md" style="background:var(--ap-bg-muted);color:var(--ap-purple)">0 foto</span>
        <button id="btn-reload" class="text-xs font-semibold px-3 py-1.5 rounded-md" style="background:var(--ap-bg-muted);color:var(--ap-purple);border:1px solid var(--ap-border)">Segarkan</button>
        <a href="/" class="text-xs font-semibold px-3 py-1.5 rounded-md" style="background:var(--ap-purple);color:#0b1d3a;text-decoration:none">Buka kios</a>
      </div>
    </div>
  </header>

  <div id="admin-kpi" class="max-w-7xl mx-auto px-4 pt-3"></div>

  <!-- ── Main ── -->
  <main id="admin-main" class="max-w-7xl mx-auto px-4 py-3 space-y-3">
    <!-- Content rendered by JS -->
  </main>

  <!-- ── Toast container ── -->
  <div id="toast-container"></div>

  <!-- Admin JS only - NO main.js or camera.js! -->
  <!-- Bumped ?v=20261021: fix ".": "+" string-concat typo in handleDeleteFrame's
       error toast, add Welcome Screen tab (upload welcome video/frame/button) -->
  <script src="/assets/js/admin.js?v=<?= @filemtime(__DIR__ . "/../assets/js/admin.js") ?>"></script>
  <script src="/assets/js/admin-pages.js?v=<?= @filemtime(__DIR__ . "/../assets/js/admin-pages.js") ?>"></script>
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
