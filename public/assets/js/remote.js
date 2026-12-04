/**
 * Remote HP di sisi kios: QR di layar awal -> tamu memindai -> HP jadi remote (geser/pilih/jepret/simpan),
 * dan foto jadi otomatis muncul di HP itu. Sesi baru (QR baru) tiap kembali ke layar awal.
 */
(() => {
  'use strict';
  const API = '/api/remote.php', $ = (s) => document.querySelector(s);
  const S = { t: null, seq: 0, paired: false, last: '', lastAt: 0, screen: '', busy: false };
  const screenName = () => $('#btn-welcome-start') ? 'welcome' : $('[data-count]') ? 'count' : $('#template-frame-list') ? 'frames'
    : $('#btn-start') ? 'camera' : $('#btn-simpan') ? 'editor' : $('#btn-send-wa') ? 'share' : $('#btn-kembali') ? 'success' : 'other';
  const PRIMARY = { welcome: '#btn-welcome-start', frames: '#btn-next-template', camera: '#btn-start', editor: '#btn-simpan', share: '#btn-kembali', success: '#btn-kembali' };
  const call = async (a, body) => {
    const q = `${API}?a=${a}` + (S.t ? `&t=${S.t}` : '') + (a === 'poll' ? `&after=${S.seq}` : '');
    const r = await fetch(q, body ? { method: 'POST', body: JSON.stringify(body) } : {}); return r.json();
  };
  let LAN = ''; // alamat yang bisa dijangkau HP: IP WiFi bila kios dibuka lewat localhost
  const lanBase = () => { const b = window.pbApp?.publicBaseUrl || location.origin; return /\/\/(localhost|127\.0\.0\.1)/.test(b) && LAN ? 'http://' + LAN + ':' + location.port : b; };
  const lanUrl = (u) => LAN ? u.replace(/\/\/(localhost|127\.0\.0\.1)(?=[:/])/, '//' + LAN) : u;
  const photoUrl = () => {
    const r = window.pbApp?.result; if (!r) return '';
    const base = lanBase();
    const u = r.downloadCode ? base + '/download.php?code=' + encodeURIComponent(r.downloadCode) : new URL(r.imageUrl, base + '/').href;
    return lanUrl(u);
  };
  function place() { // kartu QR di dalam bingkai kamera, kiri bawah
    const box = $('#rm-box'), cam = $('#welcome-camera'); if (!box) return; if (!cam || S.screen !== 'welcome') { const m = $('#phase-mount')?.firstElementChild?.getBoundingClientRect(); box.style.cssText = m && m.width ? `right:${innerWidth - m.right + m.width * .02}px;bottom:${innerHeight - m.bottom + m.width * .02}px` : ''; return; }
    const r = cam.getBoundingClientRect(); if (!r.width) return;
    box.style.cssText = `left:${r.left + r.width * .015}px;top:auto;right:auto;bottom:${innerHeight - r.bottom + r.width * .015}px;font-size:${Math.max(9, r.width * .03)}px`;
    const im = box.querySelector('img'); if (im) im.style.width = r.width * .16 + 'px';
  }
  function ui() { // kartu QR di layar awal; chip kecil "terhubung" di layar lain
    let box = $('#rm-box');
    if (!box) { document.body.insertAdjacentHTML('beforeend', '<div id="rm-box" aria-live="polite"></div>'); box = $('#rm-box'); }
    const url = (lanBase()) + '/remote.html?t=' + S.t;
    const key = S.screen + S.paired + S.t; if (box.dataset.k === key) return; box.dataset.k = key;
    if (S.paired) box.innerHTML = '<div class="rm-chip">📱 HP terhubung</div>';
    else if (S.screen === 'welcome' && S.t) box.innerHTML = `<div class="rm-card"><b>Self photo</b><span>Scan QR,<br>selfie-mu langsung<br>terkirim</span><img alt="QR" src="https://api.qrserver.com/v1/create-qr-code/?size=220x220&margin=0&data=${encodeURIComponent(url)}"></div>`;
    else box.innerHTML = '';
  }
  fetch(API + '?a=ip').then(r => r.json()).then(r => { LAN = r.ip || ''; }).catch(() => {});
  async function fresh() { try { if (S.t) call('end').catch(() => {}); const r = await call('new', {}); S.t = r.t; S.seq = 0; S.paired = false; S.last = ''; } catch { S.t = null; } }
  function run(c) {
    const app = window.pbApp, sc = screenName();
    if (c === 'next') app?.shiftFrame(1); else if (c === 'prev') app?.shiftFrame(-1);
    else if (c === 'ok') { const e = $(PRIMARY[sc] || 'x-none'); if (e && !e.disabled) e.click(); }
    else if (c === 'back') ($('[data-kiosk-back],#btn-back-to-camera,#btn-close-wa-form,#btn-close-qr') || {}).click?.();
    else if (c.startsWith('count:')) $(`[data-count="${c.slice(6)}"]`)?.click();
    app?.touchIdle?.();
  }
  async function tick() {
    if (S.busy) return; S.busy = true;
    try {
      const sc = screenName();
      if (sc === 'welcome' && S.screen && S.screen !== 'welcome') await fresh(); // kembali ke awal = sesi baru
      S.screen = sc; if (!S.t) await fresh(); if (!S.t) return;
      const counts = [...document.querySelectorAll('[data-count]')].map((e) => +e.dataset.count);
      const label = ($('#tpl-label')?.textContent || '').trim();
      const photo = sc === 'share' || sc === 'success' ? photoUrl() : '';
      const r0 = window.pbApp?.result, img = sc === 'share' || sc === 'success' ? r0?.imageUrl || '' : '', pid = sc === 'share' || sc === 'success' ? String(r0?.id || '') : '';
      const code = sc === 'share' || sc === 'success' ? r0?.downloadCode || '' : '', prev = img ? lanUrl(new URL(img, lanBase() + '/').href) : '';
      const st = JSON.stringify({ screen: sc, counts, label, photo, img, pid, code, prev }), now = Date.now();
      if (st !== S.last || now - S.lastAt > 4000) { S.last = st; S.lastAt = now; const r = await call('state', { screen: sc, counts, label, photo, img, pid, code, prev }); S.paired = !!r.paired; }
      const p = await call('poll'); S.paired = !!p.paired;
      if (sc !== 'share') S.shareAt = 0; else if (S.paired) { S.shareAt = S.shareAt || Date.now(); if (Date.now() - S.shareAt > 8000) { S.shareAt = 0; $('#btn-kembali')?.click(); } }
      for (const c of p.cmds || []) { S.seq = Math.max(S.seq, c.n); run(c.c); }
      ui(); place();
    } catch { /* offline: coba lagi */ } finally { S.busy = false; }
  }
  document.head.insertAdjacentHTML('beforeend', `<style>
    #rm-box{position:fixed;right:1.5vw;bottom:.8vh;opacity:.75;z-index:99990;pointer-events:none}
    .rm-card{display:flex;align-items:center;gap:1.6vw;padding:1.2vw 2vw 1.2vw 1.2vw;border-radius:3vw;background:rgba(10,22,46,.86);border:1px solid rgba(242,199,124,.5);color:#fff;box-shadow:0 .8vw 2.4vw rgba(0,0,0,.4);font:600 clamp(11px,2vw,22px)/1.2 Geist,system-ui,sans-serif}
    .rm-card img{width:15vw;min-width:90px;max-width:150px;border-radius:1.2vw;background:#fff;padding:.7vw}
    .rm-card b{display:block;color:#ffd98a;font-size:1.15em;margin-bottom:.3vw}.rm-card span{display:block;opacity:.85;font-weight:500}
    .rm-card{flex-direction:column;align-items:flex-start;text-align:left;gap:.4em;padding:0;background:none;border:0;box-shadow:none;max-width:30em;text-shadow:0 1px 4px #000,0 0 8px #000}.rm-card img{min-width:0;max-width:none;padding:.3em;border-radius:.5em}.rm-chip{padding:.7vw 1.6vw;border-radius:3vw;background:rgba(10,22,46,.8);border:1px solid rgba(74,222,128,.6);color:#bff5d0;font:600 clamp(10px,1.8vw,20px) Geist,system-ui,sans-serif}
  </style>`);
  const start = () => { tick(); setInterval(tick, 300); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
