/**
 * Photo Booth PHP - Admin Dashboard Logic
 * Tabs: photos | frames | appearance (brand + colors) | welcome
 */

class AdminDashboard {
  constructor() {
    this.currentTab = 'home';
    this.tabData = {
      photos: [],
      frames: [],
      settings: {},
    };
    this.loading = true;
    this.error = '';
    this.deleting = null;
    this.uploading = null;
    this.savingSettings = false;
  }

  async init() {
    await Promise.all([
      this.loadPhotos(),
      this.loadFrames(),
      this.loadSettings(),
    ]);
    this.loading = false;
    this.render();
    this.bindEvents();
  }

  // ── Data loading ──────────────────────────────────────

  async loadPhotos() {
    try {
      const res = await fetch('/api/photos.php');
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed');
      this.tabData.photos = data;
    } catch (err) {
      this.tabData.photos = [];
    }
  }

  async loadFrames() {
    try {
      const res = await fetch('/api/settings.php');
      const data = await res.json();
      if (res.ok && data.success) {
        this.tabData.settings = data.data || {};
      }
    } catch {}
  }

  async loadSettings() {
    try {
      const res = await fetch('/api/settings.php');
      const data = await res.json();
      if (res.ok && data.success) {
        this.tabData.settings = data.data || {};
      }
    } catch {}
  }

  async saveSettings(settings) {
    this.savingSettings = true;
    this.render();

    try {
      const cleanSettings = { ...settings };

      const res = await fetch('/api/settings.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cleanSettings),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Save failed');

      // Use server response for settings (handles merge/transform server-side)
      if (data.data) {
        this.tabData.settings = { ...this.tabData.settings, ...data.data };
      } else {
        this.tabData.settings = settings;
      }
      window.showToast('Pengaturan tersimpan!', 'success');
    } catch (err) {
      window.showToast('Gagal menyimpan: ' + err.message, 'error');
    } finally {
      this.savingSettings = false;
      this.render();
    }
  }

  // ── Tab switching ──────────────────────────────────────

  switchTab(tab) {
    this.currentTab = tab;
    this.render();
  }


  escHtml(t) { return String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  enabledSet() {
    if (!this.fEnabled) {
      const s = this.tabData.settings, all = Object.keys(s.available_frames || {});
      this.fEnabled = new Set(Array.isArray(s.enabled_frames) && s.enabled_frames.length ? s.enabled_frames : all);
    }
    return this.fEnabled;
  }

  async loadVouchers() {
    const t = document.getElementById('pay-vouchers'); if (!t) return;
    try { const j = await (await fetch('/api/pay.php?a=vouchers')).json(); t.value = j.text || ''; this.pvUsed = j.used || {}; } catch {}
    this.renderVouchers(); this.loadOrders();
  }
  renderVouchers() {
    const t = document.getElementById('pay-vouchers'), box = document.getElementById('pay-vtable'); if (!box) return;
    const rows = t.value.split(/\r?\n/).map((l) => l.split('|').map((x) => x.trim())).filter((r) => r.length >= 3 && r[0]);
    const st = 'background:var(--ap-bg-muted);color:var(--ap-text-primary);border:1px solid var(--ap-border);border-radius:8px;padding:5px 8px';
    const inp = (k, v, w, ty = 'text') => `<input class="pv-f" data-k="${k}" type="${ty}" value="${this.escHtml(v)}" style="width:${w}px;${st}">`;
    box.innerHTML = rows.length ? '<table style="width:100%;border-collapse:collapse"><tr style="text-align:left;color:var(--ap-text-muted)"><th>Kode</th><th>Jenis</th><th>Nilai</th><th>Kuota</th><th>Sampai</th><th>Status</th><th></th></tr>' + rows.map((r) => `<tr class="pv-row" style="border-top:1px solid var(--ap-border)"><td>${inp('c', r[0], 120)}</td><td><select class="pv-f" data-k="t" style="${st}"><option value="persen" ${r[1] === 'persen' ? 'selected' : ''}>persen %</option><option value="nominal" ${r[1] === 'nominal' ? 'selected' : ''}>nominal Rp</option></select></td><td>${inp('v', r[2], 90, 'number')}</td><td>${inp('q', r[3] || '0', 80, 'number')}</td><td>${inp('u', r[4] || '', 140, 'date')}</td><td>${this.pvStatus(r)}</td><td><button class="pv-del" style="color:#dc2626;font-weight:700">Hapus</button></td></tr>`).join('') + '</table>' : '<p style="color:var(--ap-text-muted)">Belum ada voucher. Klik “Tambah voucher”.</p>';
  }
  async saveVouchersFromTable() {
    const lines = [...document.querySelectorAll('#pay-vtable .pv-row')].map((tr) => { const g = (k) => tr.querySelector('[data-k=' + k + ']').value.trim(); return [g('c').toUpperCase().replace(/[|\s]/g, ''), g('t'), Math.max(0, +g('v') || 0), Math.max(0, +g('q') || 0), g('u')].join('|'); }).filter((l) => l.split('|')[0]);
    document.getElementById('pay-vouchers').value = lines.join('\n');
    const ok = (await (await fetch('/api/pay.php?a=vouchers', { method: 'POST', body: JSON.stringify({ text: lines.join('\n') }) })).json()).ok;
    window.showToast(ok ? 'Voucher tersimpan' : 'Voucher gagal disimpan', ok ? 'success' : 'error');
  }
  async loadOrders() {
    const box = document.getElementById('pay-orders'); if (!box) return;
    try {
      const j = await (await fetch('/api/pay.php?a=orders')).json(), rp = (n) => 'Rp ' + Number(n).toLocaleString('id-ID');
      const lab = { pending: '⏳ menunggu bayar', paid: '💰 lunas, antre cetak', printing: '🖨️ mencetak', printed: '✅ tercetak', failed: '✖ batal/kedaluwarsa' };
      const q = +j.sum.queue || 0; box.innerHTML = (q ? `<div class="mb-2 p-2 rounded-xl" style="background:rgba(242,199,124,.14);border:1px solid rgba(242,199,124,.4)"><b>${q} pesanan sudah lunas tapi belum tercetak</b> (printer mati atau bermasalah). Dicetak otomatis begitu printer siap. <button id="po-flush" class="font-semibold px-3 py-1 rounded-xl" style="color:#0b1d3a;background:var(--ap-purple)">🖨️ Cetak semua antrean</button></div>` : '') + `<p class="mb-2">Hari ini <b>${rp(j.sum.today)}</b> · Total <b>${rp(j.sum.allt)}</b> · ${j.sum.n} pesanan lunas · ${j.sum.sheets} lembar</p>` + (j.orders.length ? '<table style="width:100%;border-collapse:collapse"><tr style="text-align:left;color:var(--ap-text-muted)"><th>Waktu</th><th>Pesanan</th><th>Lembar</th><th>Voucher</th><th>Total</th><th>Status</th><th></th></tr>' + j.orders.map((o) => `<tr style="border-top:1px solid var(--ap-border)"><td>${this.escHtml(o.created_at)}</td><td>${this.escHtml(o.order_id)}</td><td>${o.qty}</td><td>${this.escHtml(o.voucher || '-')}</td><td>${rp(o.total)}</td><td>${lab[o.status] || o.status}</td><td>${['paid', 'printed'].includes(o.status) ? `<button class="po-reprint" data-o="${this.escHtml(o.order_id)}" style="color:var(--ap-purple);font-weight:700">Cetak ulang</button>` : ''}</td></tr>`).join('') + '</table>' : '<p>Belum ada pesanan.</p>');
    } catch { box.textContent = 'gagal memuat pesanan'; }
  }
  bindPay() {
    setInterval(() => { if (document.getElementById('pay-orders') && !document.hidden) this.loadOrders(); }, 30000); // sekaligus memicu penyapu antrean
    document.addEventListener('change', (e) => {
      if (e.target.id === 'pay-on') document.getElementById('pay-save')?.click();
      else if (e.target.classList?.contains('pv-f')) this.saveVouchersFromTable().then(() => this.renderVouchers());
    });
    document.addEventListener('click', async (e) => {
      const t = e.target;
      if (t.id === 'pv-add') { const ta = document.getElementById('pay-vouchers'); ta.value = (ta.value ? ta.value + '\n' : '') + 'VOUCHER' + (document.querySelectorAll('#pay-vtable .pv-row').length + 1) + '|persen|10|0|'; await fetch('/api/pay.php?a=vouchers', { method: 'POST', body: JSON.stringify({ text: ta.value }) }); this.renderVouchers(); }
      else if (t.classList?.contains('pv-del')) { t.closest('tr').remove(); await this.saveVouchersFromTable(); this.renderVouchers(); }
      else if (t.id === 'po-refresh') this.loadOrders();
      else if (t.id === 'po-flush') { t.disabled = true; t.textContent = 'Mencetak…'; const j = await (await fetch('/api/pay.php?a=flush')).json(); window.showToast(j.failed ? 'Printer masih bermasalah, ' + j.queue + ' antre' : (j.done ? j.done + ' pesanan dikirim ke printer' : 'Antrean kosong'), j.failed ? 'error' : 'success'); this.loadOrders(); }
      else if (t.classList?.contains('po-reprint')) { t.disabled = true; const j = await (await fetch('/api/pay.php?a=reprint', { method: 'POST', body: JSON.stringify({ order: t.dataset.o }) })).json(); window.showToast(j.status === 'printed' ? 'Dikirim ke printer' : (j.error || 'Gagal: ' + j.status), j.status === 'printed' ? 'success' : 'error'); this.loadOrders(); }
    });
  }
  bindFrameGallery() {
    document.addEventListener('click', async (e) => {
      const id = e.target.id;
      if (id === 'pr-load') {
        const j = await (await fetch('/api/print.php')).json(), sel = document.getElementById('pr-printer'), cur = sel.value;
        sel.innerHTML = '<option value="">(bawaan Windows)</option>' + (j.printers || []).map((p) => `<option value="${this.escHtml(p.name)}" ${p.name === cur ? 'selected' : ''}>${this.escHtml(p.name)}</option>`).join('');
        window.showToast('Kertas yang dikenali printer: ' + ((j.printers.find((p) => p.name === sel.value) || j.printers[0] || { papers: [] }).papers.slice(0, 8).join(', ')), 'success');
      } else if (id === 'pr-save') {
        const g = (i) => document.getElementById(i);
        await this.saveSettings({ ...this.tabData.settings, auto_print: g('pr-auto').checked, print_button: g('pr-btn').checked, printer: g('pr-printer').value, paper: g('pr-paper').value.trim(), copies: Math.max(1, +g('pr-copies').value || 1), print_layout: g('pr-layout').value, print_mode: g('pr-mode').value });
      } else if (id === 'pay-save') {
        const g = (i) => document.getElementById(i);
        const ok = true;
        await this.saveSettings({ ...this.tabData.settings, pay_enabled: g('pay-on').checked, price_per_sheet: Math.max(0, +g('pay-price').value || 0), price_strike: Math.max(0, +g('pay-strike').value || 0), pay_max_qty: Math.min(10, Math.max(1, +g('pay-max').value || 10)), ...this.payExtra() });
        if (!ok) window.showToast('Voucher gagal disimpan', 'error');
      }
      else if (id === 'fq-save') {
        const en = this.enabledSet(), all = Object.keys(this.tabData.settings.available_frames || {});
        await this.saveSettings({ ...this.tabData.settings, max_slides: parseInt(document.getElementById('fq-max').value, 10) || 6, enabled_frames: en.size === all.length ? [] : [...en] });
      }
    });
  }

  // ── Events ─────────────────────────────────────────────

  bindEvents() {
    this.bindFrameGallery();
    this.bindPages();
    document.addEventListener('filesdropped', (e) => this.uploadFrames(e.detail), true);
    this.bindPay();
    this.bindWelcomeKiosks();
    document.addEventListener('click', async (e) => {
      const id = e.target.id || (e.target.closest('[data-id]') ? e.target.closest('[data-id]').dataset.id : null);
      const target = e.target;

      // Reload
      if (target.id === 'btn-reload' || target.closest('#btn-reload')) {
        await this.refreshAll();
        return;
      }

      // Delete photo
      const deleteBtn = target.closest('.btn-delete');
      if (deleteBtn) {
        await this.handleDelete(deleteBtn.dataset.id);
        return;
      }

      // Set active frame
      const setFrameBtn = target.closest('.btn-set-frame');
      if (setFrameBtn) {
        await this.handleSetFrame(setFrameBtn.dataset.frame);
        return;
      }

      // Delete frame
      const deleteFrameBtn = target.closest('.btn-delete-frame');
      if (deleteFrameBtn) {
        await this.handleDeleteFrame(deleteFrameBtn.dataset.frame);
        return;
      }

      // Save settings
      const saveSettingsBtn = target.closest('#btn-save-settings, #btn-save-name-handle');
      if (saveSettingsBtn) {
        await this.handleSaveSettings();
        return;
      }
    });

    // Drag & drop for frame upload
    document.addEventListener('dragover', (e) => {
      const zone = e.target.closest('.upload-zone');
      if (zone) { e.preventDefault(); zone.classList.add('dragover'); }
    });
    document.addEventListener('dragleave', (e) => {
      const zone = e.target.closest('.upload-zone');
      if (zone) zone.classList.remove('dragover');
    });
    document.addEventListener('drop', (e) => {
      const zone = e.target.closest('.upload-zone');
      if (zone) {
        e.preventDefault();
        zone.classList.remove('dragover');
        const files = e.dataTransfer.files;
        if (files.length) zone.dispatchEvent(new CustomEvent('filesdropped', { detail: files }));
      }
    });

    // File input change
    document.addEventListener('change', async (e) => {
      const input = e.target.closest('.file-input');
      if (input && input.files.length) {
        await this.handleFileUpload(input);
        input.value = '';
      }
    });
  }

  // ── Handlers ───────────────────────────────────────────

  async refreshAll() {
    this.loading = true;
    this.render();
    await Promise.all([
      this.loadPhotos(),
      this.loadFrames(),
      this.loadSettings(),
    ]);
    this.loading = false;
    this.render();
    window.showToast('Data diperbarui', 'success');
  }

  async handleDelete(id) {
    if (!confirm('Hapus foto ini?')) return;
    this.deleting = id;
    this.render();

    try {
      const res = await fetch(`/api/photo.php?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Delete failed');

      this.tabData.photos = this.tabData.photos.filter(p => p.id !== id);
      window.showToast('Foto dihapus', 'success');
    } catch (err) {
      window.showToast('Gagal hapus: ' + err.message, 'error');
    } finally {
      this.deleting = null;
      this.render();
    }
  }

  async handleFileUpload(input) {
    const type = input.dataset.type; // 'frame' | 'welcome-video' | 'welcome-frame' | 'welcome-button'
    if (type === 'frame') { await this.uploadFrames(input.files); return; }
    const file = input.files[0];
    if (!file) return;

    if (type === 'favicon') {
      await this.handleFaviconUpload(file);
      return;
    }

    if (type.startsWith('welcome-')) {
      await this.handleWelcomeUpload(type.replace('welcome-', ''), file);
      return;
    }

    const formData = new FormData();
    formData.append('frame', file);

    this.uploading = type;
    this.render();

    try {
      const res = await fetch('/api/upload-frame.php', { method: 'POST', body: formData });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');

      window.showToast('Frame "' + data.frame_key + '" berhasil diupload!', 'success');
      // Reload settings from server to get fresh available_frames
      await this.loadSettings();
      // Auto-set the new frame as active
      const settings = { ...this.tabData.settings, active_frame: data.frame_key };
      await this.saveSettings(settings);
    } catch (err) {
      window.showToast('Upload gagal: ' + err.message, 'error');
    } finally {
      this.uploading = null;
      this.render();
    }
  }

  async handleFaviconUpload(file) {
    const formData = new FormData();
    formData.append('favicon', file);
    this.uploading = 'favicon';
    this.render();
    try {
      const res = await fetch('/api/upload-favicon.php', { method: 'POST', body: formData });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Upload gagal');
      this.tabData.settings.favicon_url = data.saved_url;
      this._faviconTs = Date.now();
      // Update this admin tab's own icon right away
      document.querySelectorAll('link[rel="icon"]').forEach((l) => { l.href = data.url; });
      window.showToast('Favicon diganti! Jika tab belum berubah, refresh halaman.', 'success');
    } catch (err) {
      window.showToast('Upload favicon gagal: ' + err.message, 'error');
    } finally {
      this.uploading = null;
      this.render();
    }
  }

  // ── Welcome screen assets (video / gold-arch frame overlay / start button) ──

  async handleWelcomeUpload(slot, file) {
    const formData = new FormData();
    formData.append('asset', file);
    formData.append('slot', slot);

    this.uploading = 'welcome-' + slot;
    this.render();

    try {
      const res = await fetch('/api/upload-welcome.php', { method: 'POST', body: formData });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed');

      // upload-welcome.php already persisted the setting server-side —
      // just refresh local settings so the preview shows the new asset.
      this.tabData.settings[data.setting_key] = data.url;
      window.showToast('Welcome screen asset berhasil diupload!', 'success');
      this.render();
    } catch (err) {
      window.showToast('Upload gagal: ' + err.message, 'error');
    } finally {
      this.uploading = null;
      this.render();
    }
  }

  renderWelcomeTab() {
    const s = this.tabData.settings;
    const assets = [
      {
        slot: 'video',
        key: 'welcome_video_url',
        label: 'Video Background',
        desc: 'Video loop yang tampil di belakang layar welcome. Format: MP4 • Ukuran maks: 50MB',
        accept: 'video/mp4',
        isVideo: true,
        default: '/assets/welcome/background-frame-welcome.mp4',
      },
      {
        slot: 'frame',
        key: 'welcome_frame_url',
        label: 'Frame Overlay',
        desc: 'Gambar dekoratif (misal lengkungan emas) yang menutupi layar welcome, termasuk area live preview kamera. Format: PNG, WEBP • Ukuran maks: 10MB',
        accept: 'image/png,image/webp',
        isVideo: false,
        default: '/assets/welcome/background-frame-welcome.png',
      },
      {
        slot: 'button',
        key: 'welcome_button_url',
        label: 'Tombol Mulai',
        desc: 'Gambar tombol "Sentuh untuk mulai" di layar welcome. Format: PNG, WEBP • Ukuran maks: 10MB',
        accept: 'image/png,image/webp',
        isVideo: false,
        default: '/assets/welcome/tombol-start.png',
      },
    ];

    return `
      <div class="space-y-6">
        <div style="background:var(--ap-bg-card);border:1px solid var(--ap-border);border-radius:16px;padding:20px;box-shadow:var(--ap-shadow-sm)">
          <h3 class="font-bold mb-1" style="color:var(--ap-purple)">🏁 Welcome Screen</h3>
          <p class="text-xs mb-4" style="color:var(--ap-text-muted)">
            Atur tampilan layar "sentuh untuk mulai" sebelum pengguna memilih frame dan berfoto.
            Ganti video, gambar frame overlay, dan tombol mulai sesuai tema event kamu.
          </p>
        </div>

        <div style="background:var(--ap-bg-card);border:1px solid var(--ap-border);border-radius:16px;padding:20px;box-shadow:var(--ap-shadow-sm)">
          <h3 class="font-bold mb-1" style="color:var(--ap-purple)">🖥️ Tema Welcome Landscape</h3>
          <p class="text-xs mb-4" style="color:var(--ap-text-muted)">Dipakai di layar lebar/tablet landscape (desain HTML, bukan gambar 9:16). Layar potret tetap memakai video/gambar di bawah.</p>
          <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:12px">
            ${this.welcomeThemes().map(([k, n]) => `<label style="display:flex;align-items:center;gap:8px;padding:8px 14px;border:1px solid var(--ap-border);border-radius:12px;cursor:pointer;font-size:13px;font-weight:600">
              <input type="radio" name="wt-theme" value="${k}" ${(s.welcome_theme || 'aurora') === k ? 'checked' : ''} /> ${n}</label>`).join('')}
          </div>
          <button id="wt-save" class="text-xs font-semibold px-4 py-2 rounded-xl text-white" style="background:var(--ap-purple)">Simpan tema acara</button>
        </div>

        <div style="background:var(--ap-bg-card);border:1px solid var(--ap-border);border-radius:16px;padding:20px;box-shadow:var(--ap-shadow-sm)">
          <h3 class="font-bold mb-1" style="color:var(--ap-purple)">📟 Perangkat Kios</h3>
          <p class="text-xs mb-4" style="color:var(--ap-text-muted)">Setiap browser/perangkat punya kode kios sendiri (dari sidik jari browser). Pilih tema khusus per perangkat, atau biarkan "Ikuti acara".</p>
          <div id="wt-kiosks" class="text-xs" style="color:var(--ap-text-muted)">Memuat…</div>
        </div>

        ${assets.map(a => {
          const url = s[a.key] || a.default;
          const isUploading = this.uploading === 'welcome-' + a.slot;
          return `
          <div style="background:var(--ap-bg-card);border:1px solid var(--ap-border);border-radius:16px;padding:20px;box-shadow:var(--ap-shadow-sm)">
            <h3 class="font-bold mb-1" style="color:var(--ap-purple)">${a.label}</h3>
            <p class="text-xs mb-4" style="color:var(--ap-text-muted)">${a.desc}</p>
            <div style="display:flex;gap:16px;align-items:center;flex-wrap:wrap">
              <div style="background:var(--ap-bg-soft);border:1px dashed var(--ap-border);border-radius:12px;padding:8px;min-width:140px;min-height:100px;display:flex;align-items:center;justify-content:center">
                ${a.isVideo
                  ? `<video src="${this.escapeHtml(url)}" style="max-width:160px;max-height:120px;border-radius:8px" muted loop autoplay playsinline></video>`
                  : `<img src="${this.escapeHtml(url)}" alt="${a.label}" style="max-width:160px;max-height:120px;object-fit:contain;border-radius:8px" />`
                }
              </div>
              <div style="display:flex;flex-direction:column;gap:8px">
                <button class="text-xs font-semibold px-4 py-2 rounded-xl text-white transition"
                  style="background:var(--ap-purple)"
                  onclick="document.getElementById('welcome-${a.slot}-file-input').click()">
                  📤 ${isUploading ? 'Mengupload…' : 'Ganti File'}
                </button>
                <input type="file" id="welcome-${a.slot}-file-input" class="file-input hidden"
                  data-type="welcome-${a.slot}" accept="${a.accept}" />
                <span class="text-xs" style="color:var(--ap-text-muted)">
                  ${s[a.key] ? 'File kustom aktif' : 'Memakai file default'}
                </span>
              </div>
            </div>
          </div>`;
        }).join('')}
      </div>
    `;
  }

  welcomeThemes() { return [['aurora', 'Aurora (bawaan)'], ['sunset', 'Sunset'], ['mono', 'Mono terang'], ['neon', 'Neon']]; }

  async loadKiosks() {
    const box = document.getElementById('wt-kiosks'); if (!box) return;
    try {
      const j = await (await fetch('/api/remote.php?a=kiosks')).json();
      if (!j.ok) throw new Error(j.error || 'gagal');
      const th = this.welcomeThemes();
      box.innerHTML = j.kiosks.length ? j.kiosks.map((k) => `<div data-wk="${k.code}" style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;padding:8px 0;border-top:1px solid var(--ap-border)">
        <code style="font-weight:700;color:var(--ap-purple)">${k.code}</code>
        <input class="wk-label" maxlength="80" placeholder="Nama perangkat" value="${this.escapeHtml(k.label || '')}" style="padding:6px 10px;border:1px solid var(--ap-border);border-radius:8px;width:170px" />
        <select class="wk-theme" style="padding:6px 10px;border:1px solid var(--ap-border);border-radius:8px"><option value="">Ikuti acara</option>${th.map(([v, n]) => `<option value="${v}" ${k.theme === v ? 'selected' : ''}>${n}</option>`).join('')}</select>
        <button data-wk-save="${k.code}" class="font-semibold px-3 py-1 rounded-lg text-white" style="background:var(--ap-purple)">Simpan</button>
        <span style="color:var(--ap-text-muted)">terakhir ${this.escapeHtml(k.last_seen || '')} · ${this.escapeHtml((k.user_agent || '').slice(0, 40))}</span></div>`).join('') : 'Belum ada perangkat terdaftar (muncul setelah layar kios dibuka).';
    } catch (err) { box.textContent = 'Daftar kios tidak bisa dimuat: ' + err.message; }
  }

  bindWelcomeKiosks() {
    document.addEventListener('click', async (e) => {
      if (e.target.id === 'wt-save') {
        const v = document.querySelector('input[name="wt-theme"]:checked')?.value || 'aurora';
        await this.saveSettings({ ...this.tabData.settings, welcome_theme: v });
        return;
      }
      const b = e.target.closest('[data-wk-save]'); if (!b) return;
      const row = b.closest('[data-wk]');
      try {
        const r = await fetch('/api/remote.php?a=kiosks', { method: 'POST', body: JSON.stringify({ code: b.dataset.wkSave, theme: row.querySelector('.wk-theme').value, label: row.querySelector('.wk-label').value }) });
        const j = await r.json(); if (!j.ok) throw new Error(j.error || 'gagal');
        window.showToast('Kios ' + b.dataset.wkSave + ' disimpan', 'success');
      } catch (err) { window.showToast('Gagal: ' + err.message, 'error'); }
    });
  }

  async handleSetFrame(frameKey) {
    const settings = { ...this.tabData.settings, active_frame: frameKey };
    await this.saveSettings(settings);
  }

  async handleDeleteFrame(frameKey) {
    if (!confirm('Hapus frame "' + frameKey + '"?')) return;

    try {
      const res = await fetch('/api/delete-frame.php', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ frame_key: frameKey }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Delete failed');

      window.showToast('Frame "' + frameKey + '" dihapus', 'success');

      // Remove deleted frame from local available_frames
      const frames = this.tabData.settings.available_frames || {};
      delete frames[frameKey];
      this.tabData.settings.available_frames = frames;

      // If deleted the active frame, reset to first available frame
      if (this.tabData.settings.active_frame === frameKey) {
        const remaining = Object.keys(frames);
        const fallback = remaining[0] || 'frame_2';
        const settings = { ...this.tabData.settings, active_frame: fallback };
        await this.saveSettings(settings);
      } else {
        this.render();
      }
    } catch (err) {
      window.showToast('Gagal hapus: ' + err.message, 'error');
    }
  }

  async handleSaveSettings() {
    const $ = (i) => document.getElementById(i), s0 = this.tabData.settings, h0 = s0.site_handles || {}; // halaman Pengaturan menampilkan satu bagian sekali: yang tidak tampil memakai nilai tersimpan
    const activeFrame = '';
    const siteName = $('site-name-input') ? $('site-name-input').value.trim() : '';
    const handleIg = $('handle-instagram') ? $('handle-instagram').value.replace('@', '').trim() : (h0.instagram || '');
    const handleTt = $('handle-tiktok') ? $('handle-tiktok').value.replace('@', '').trim() : (h0.tiktok || '');
    const primaryColor = $('primary-color-input')?.value || s0.primary_color || '#1e3a5f';
    const accentColor = $('accent-color-input')?.value || s0.accent_color || '#2563eb';

    // Auto-generate palette from primary + accent
    const s = this.tabData.settings;
    const p = primaryColor;
    const a = accentColor;
    const primaryLight = this.lighten(p, 30);
    const primaryDark = this.darken(p, 20);
    const accentLight = this.lighten(a, 50);
    const accentDark = this.darken(a, 10);

    const settings = {
      ...s,
      active_frame: activeFrame || s.active_frame,
      site_name: siteName || s.site_name || 'Photo Booth',
      site_handles: {
        instagram: handleIg,
        tiktok: handleTt,
      },
      primary_color: p,
      primary_light: primaryLight,
      primary_dark: primaryDark,
      accent_color: a,
      accent_light: accentLight,
      accent_dark: accentDark,
    };
    await this.saveSettings(settings);
  }

  lighten(hex, percent) {
    hex = hex.replace('#', '');
    const len = hex.length;
    let r = parseInt(hex.substring(0, len === 3 ? 1 : 2), 16);
    let g = parseInt(hex.substring(len === 3 ? 1 : 2, len === 3 ? 2 : 4), 16);
    let b = parseInt(hex.substring(len === 3 ? 2 : 4), 16);
    r = Math.min(255, r + (255 - r) * percent / 100);
    g = Math.min(255, g + (255 - g) * percent / 100);
    b = Math.min(255, b + (255 - b) * percent / 100);
    return '#' + Math.round(r).toString(16).padStart(2,'0') + Math.round(g).toString(16).padStart(2,'0') + Math.round(b).toString(16).padStart(2,'0');
  }

  darken(hex, percent) {
    hex = hex.replace('#', '');
    const len = hex.length;
    let r = parseInt(hex.substring(0, len === 3 ? 1 : 2), 16);
    let g = parseInt(hex.substring(len === 3 ? 1 : 2, len === 3 ? 2 : 4), 16);
    let b = parseInt(hex.substring(len === 3 ? 2 : 4), 16);
    r = Math.max(0, Math.round(r * (100 - percent) / 100));
    g = Math.max(0, Math.round(g * (100 - percent) / 100));
    b = Math.max(0, Math.round(b * (100 - percent) / 100));
    return '#' + r.toString(16).padStart(2,'0') + g.toString(16).padStart(2,'0') + b.toString(16).padStart(2,'0');
  }

  // ── Rendering ──────────────────────────────────────────

  render() {
    const main = document.getElementById('admin-main');
    if (!main) return;

    switch (this.currentTab) {
      case 'frames':
        main.innerHTML = this.renderFramesTab();
        break;
      default:
        main.innerHTML = this.renderPhotosTab();
    }
    this.renderKpi();
  }

  renderKpi() {
    const k = document.getElementById('admin-kpi'); if (!k || this.loading) return;
    const s = this.tabData.settings, ph = this.tabData.photos || [], all = Object.keys(s.available_frames || {}), en = this.enabledSet();
    const c = (v, t) => `<div><b>${v}</b><span>${t}</span></div>`;
    k.innerHTML = '<div class="kpi">' + c(ph.length, 'Foto') + c(ph.filter((p) => p.whatsappNumber).length, 'Nomor WhatsApp') + c(en.size + '/' + all.length, 'Frame tayang') +
      c(s.auto_print ? 'Aktif' : 'Mati', 'Cetak otomatis') + c(s.print_button !== false ? 'Ada' : 'Tidak', 'Tombol cetak') + c(s.hand_control ? 'Aktif' : 'Mati', 'Sensor tangan') + '</div>';
  }

  renderPhotosTab() {
    let content = '';

    if (this.loading) {
      return `<p class="text-sm animate-pulse" style="color:var(--ap-text-muted)">Memuat…</p>`;
    }

    if (this.error) {
      content += `
        <div class="px-4 py-3 rounded-xl text-sm"
          style="background:var(--ap-bg-card);color:#dc2626;border:1px solid #fca5a5">
          ${this.escapeHtml(this.error)}
        </div>`;
    }

    if (this.tabData.photos.length === 0) {
      content += `
        <div class="text-center py-12" style="background:var(--ap-bg-card);border:1px solid var(--ap-border);border-radius:16px">
          <p class="text-4xl mb-3">📭</p>
          <p style="color:var(--ap-text-muted)">Belum ada foto.</p>
        </div>`;
    } else {
      content += `
        <div class="overflow-hidden" style="background:var(--ap-bg-card);border:1px solid var(--ap-border);border-radius:16px;box-shadow:var(--ap-shadow-sm)">
          <table class="w-full text-sm">
            <thead>
              <tr style="background:var(--ap-bg-muted)">
                <th class="text-left py-3 px-4 font-semibold" style="color:var(--ap-text-secondary)">Foto</th>
                <th class="text-left py-3 px-4 font-semibold" style="color:var(--ap-text-secondary)">Nama</th>
                <th class="text-left py-3 px-4 font-semibold" style="color:var(--ap-text-secondary)">WhatsApp</th>
                <th class="text-left py-3 px-4 font-semibold" style="color:var(--ap-text-secondary)">Tanggal</th>
                <th class="text-left py-3 px-4 font-semibold" style="color:var(--ap-text-secondary)">Aksi</th>
              </tr>
            </thead>
            <tbody>
              ${this.tabData.photos.map((photo, idx) => `
                <tr style="border-top:1px solid var(--ap-border);
                  background:${idx % 2 === 0 ? 'var(--ap-bg-card)' : 'var(--ap-bg-soft)'}">
                  <td class="py-3 px-4">
                    <img src="${photo.imageUrl}" alt="thumb" class="rounded-lg object-cover"
                      style="width:60px;height:90px;border:1.5px solid var(--ap-border)"
                      onerror="this.src='data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%2260%22 height=%2290%22><rect fill=%22%23e0eaf6%22 width=%2260%22 height=%2290%22/><text x=%2250%%22 y=%2250%%22 dominant-baseline=%22middle%22 text-anchor=%22middle%22 fill=%22%236b8ba8%22 font-size=%2210%22>No Image</text></svg>'" />
                  </td>
                  <td class="py-3 px-4" style="color:var(--ap-text-primary)">
                    ${photo.name ? this.escapeHtml(photo.name) : '<span style="color:var(--ap-text-muted)">—</span>'}
                  </td>
                  <td class="py-3 px-4" style="color:var(--ap-text-secondary)">
                    ${photo.whatsappNumber ? this.escapeHtml(photo.whatsappNumber) : '<span style="color:var(--ap-text-muted)">—</span>'}
                  </td>
                  <td class="py-3 px-4" style="color:var(--ap-text-muted)">${this.formatDate(photo.createdAt)}</td>
                  <td class="py-3 px-4">
                    <button class="btn-delete text-xs font-semibold px-3 py-1.5 rounded-full transition"
                      data-id="${photo.id}"
                      style="background:${this.deleting === photo.id ? 'var(--ap-border)' : 'var(--ap-bg-muted)'};
                        color:#dc2626;border:1px solid #fca5a5;
                        opacity:${this.deleting === photo.id ? 0.6 : 1}">
                      ${this.deleting === photo.id ? 'Menghapus…' : '🗑️ Hapus'}
                    </button>
                  </td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>`;
    }

    return content;
  }

  renderAppearanceTab() {
    const s = this.tabData.settings;
    const siteName = s.site_name || 'Photo Booth';
    const siteHandles = s.site_handles || { instagram: '', tiktok: '' };
    const primaryColor = s.primary_color || '#1e3a5f';
    const accentColor = s.accent_color || '#2563eb';
    const primaryLight = s.primary_light || this.lighten(primaryColor, 30);
    const primaryDark = s.primary_dark || this.darken(primaryColor, 20);
    const accentLight = s.accent_light || this.lighten(accentColor, 50);
    const accentDark = s.accent_dark || this.darken(accentColor, 10);
    // Live preview CSS vars string
    const previewCss = `--ap-purple:${primaryColor};--ap-purple-light:${primaryLight};--ap-purple-dark:${primaryDark};--ap-pink:${accentColor};--ap-pink-light:${accentLight};--ap-pink-dark:${accentDark};--ap-text-primary:${primaryDark};--ap-text-secondary:${primaryColor};--ap-gradient-btn:linear-gradient(135deg,${accentColor} 0%,${primaryColor} 100%);`;

    // Preset palettes
    const presets = [
      { name: 'Biru Tua', primary: '#1e3a5f', accent: '#2563eb' },
      { name: 'Kuning', primary: '#ca8a04', accent: '#eab308' },
      { name: 'Merah', primary: '#b91c1c', accent: '#ef4444' },
      { name: 'Hijau', primary: '#166534', accent: '#22c55e' },
      { name: 'Ungu', primary: '#6b21a8', accent: '#a855f7' },
      { name: 'Orange', primary: '#c2410c', accent: '#f97316' },
      { name: 'Pink', primary: '#be185d', accent: '#ec4899' },
      { name: 'Hitam', primary: '#111827', accent: '#6b7280' },
    ];

    const P = {}; P.brand = `
        <div style="background:var(--ap-bg-card);border:1px solid var(--ap-border);border-radius:16px;padding:20px;box-shadow:var(--ap-shadow-sm)">
          <h3 class="font-bold mb-1" style="color:var(--ap-purple)">🏷️ Nama Brand / Event</h3>
          <p class="text-xs mb-4" style="color:var(--ap-text-muted)">Nama &amp; handle ini dipakai di pesan WhatsApp dan layar welcome</p>
          <div style="display:flex;flex-direction:column;gap:12px">
            <div style="display:flex;align-items:center;flex-wrap:wrap;gap:12px">
              <div>
                <label class="block text-xs font-semibold mb-1" style="color:var(--ap-text-secondary)">Nama Brand</label>
                <input type="text" id="site-name-input"
                  class="text-sm px-4 py-2.5 rounded-xl outline-none"
                  style="background:var(--ap-bg-muted);color:var(--ap-text-primary);border:1px solid var(--ap-border);min-width:280px"
                  placeholder="Contoh: Cantik AI Photobooth"
                  value="${this.escapeHtml(siteName)}" />
              </div>
            </div>

            <!-- Social Handles -->
            <div>
              <label class="block text-xs font-semibold mb-2" style="color:var(--ap-text-secondary)">Social Media</label>
              <div style="display:flex;flex-direction:column;gap:8px">
                <!-- Instagram -->
                <div style="display:flex;align-items:center;gap:8px">
                  <div style="display:flex;align-items:center;gap:4px;min-width:90px">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><defs><linearGradient id="ig1" x1="0%" y1="100%" x2="100%" y2="0%"><stop offset="0%" style="stop-color:#FFDC80"/><stop offset="50%" style="stop-color:#F56040"/><stop offset="100%" style="stop-color:#833AB4"/></linearGradient></defs><rect x="2" y="2" width="20" height="20" rx="5" stroke="url(#ig1)" stroke-width="2" fill="none"/><circle cx="12" cy="12" r="4" stroke="url(#ig1)" stroke-width="2" fill="none"/><circle cx="17.5" cy="6.5" r="1.5" fill="url(#ig1)"/></svg>
                    <span class="text-xs font-semibold" style="color:var(--ap-text-muted)">Instagram</span>
                  </div>
                  <div style="display:flex;align-items:center;gap:4px">
                    <span class="text-sm" style="color:var(--ap-text-muted)">@</span>
                    <input type="text" id="handle-instagram"
                      class="text-sm px-3 py-2 rounded-xl outline-none"
                      style="background:var(--ap-bg-muted);color:var(--ap-text-primary);border:1px solid var(--ap-border);min-width:160px"
                      placeholder="username_ig"
                      value="${this.escapeHtml((siteHandles || {}).instagram || '')}" />
                  </div>
                </div>
                <!-- TikTok -->
                <div style="display:flex;align-items:center;gap:8px">
                  <div style="display:flex;align-items:center;gap:4px;min-width:90px">
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none"><rect x="2" y="2" width="20" height="20" rx="4" fill="#010101"/><path d="M9 12a4 4 0 0 1 4 4V8a4 4 0 0 1 4 4" stroke="#69C9D0" stroke-width="2" stroke-linecap="round" fill="none"/><path d="M9 16a4 4 0 0 1 4 4" stroke="#FF0050" stroke-width="2" stroke-linecap="round" fill="none"/></svg>
                    <span class="text-xs font-semibold" style="color:var(--ap-text-muted)">TikTok</span>
                  </div>
                  <div style="display:flex;align-items:center;gap:4px">
                    <span class="text-sm" style="color:var(--ap-text-muted)">@</span>
                    <input type="text" id="handle-tiktok"
                      class="text-sm px-3 py-2 rounded-xl outline-none"
                      style="background:var(--ap-bg-muted);color:var(--ap-text-primary);border:1px solid var(--ap-border);min-width:160px"
                      placeholder="username_tiktok"
                      value="${this.escapeHtml((siteHandles || {}).tiktok || '')}" />
                  </div>
                </div>
              </div>
              <p class="text-xs mt-2" style="color:var(--ap-text-muted)">Tampil di pesan WhatsApp. Kosongkan jika tidak ada.</p>
            </div>

            <!-- Save button (per-section so users don't have to scroll to bottom) -->
            <div class="mt-3 flex items-center gap-3" style="border-top:1px solid var(--ap-border);padding-top:12px">
              <button id="btn-save-name-handle"
                class="text-xs font-semibold px-4 py-2 rounded-xl text-white transition hover:opacity-85"
                style="background:var(--ap-purple)">
                💾 Simpan Nama &amp; Handle
              </button>
              <span class="text-xs" style="color:var(--ap-text-muted)">Simpan perubahan identitas brand</span>
            </div>
          </div>
        </div>
`; P.colors = `
        <div style="background:var(--ap-bg-card);border:1px solid var(--ap-border);border-radius:16px;padding:20px;box-shadow:var(--ap-shadow-sm)">
          <h3 class="font-bold mb-1" style="color:var(--ap-purple)">🎨Preset Warna</h3>
          <p class="text-xs mb-4" style="color:var(--ap-text-muted)">Klik untuk langsung apply warna jadi</p>
          <div class="grid gap-3" style="grid-template-columns:repeat(auto-fill,minmax(140px,1fr))">
            ${presets.map(p => `
              <button onclick="window.adminApp.applyPreset('${p.primary}', '${p.accent}')"
                class="flex flex-col items-center gap-2 p-3 rounded-xl transition hover:scale-105"
                style="border:2px solid var(--ap-border);cursor:pointer;background:var(--ap-bg-soft)">
                <div style="display:flex;gap:4px">
                  <div style="width:24px;height:24px;border-radius:6px;background:${p.primary}"></div>
                  <div style="width:24px;height:24px;border-radius:6px;background:${p.accent}"></div>
                </div>
                <span class="text-xs font-semibold" style="color:var(--ap-text-primary)">${p.name}</span>
              </button>
            `).join('')}
          </div>
        </div>

        <!-- Manual Color Pickers -->
        <div style="background:var(--ap-bg-card);border:1px solid var(--ap-border);border-radius:16px;padding:20px;box-shadow:var(--ap-shadow-sm)">
          <h3 class="font-bold mb-4" style="color:var(--ap-purple)">🎯 Warna Custom</h3>
          <div class="grid gap-6" style="grid-template-columns:repeat(auto-fit,minmax(200px,1fr))">
            <!-- Primary Color -->
            <div>
              <label class="block text-xs font-semibold mb-2" style="color:var(--ap-text-secondary)">Warna Utama (Teks/Header)</label>
              <div class="flex items-center gap-3">
                <input type="color" id="primary-color-input" value="${primaryColor}"
                  oninput="window.adminApp.updateColorPreview()"
                  style="width:56px;height:56px;border:none;cursor:pointer;border-radius:12px;padding:4px;background:var(--ap-bg-muted);border:2px solid var(--ap-border)" />
                <input type="text" id="primary-color-text" value="${primaryColor}"
                  class="text-sm px-3 py-2 rounded-lg outline-none font-mono"
                  style="background:var(--ap-bg-muted);color:var(--ap-text-primary);border:1px solid var(--ap-border);flex:1"
                  oninput="const v=this.value;if(/^#[0-9a-fA-F]{6}$/.test(v)){document.getElementById('primary-color-input').value=v;window.adminApp.updateColorPreview();}" />
              </div>
              <p class="text-xs mt-1" style="color:var(--ap-text-muted)">Warna untuk teks, tombol, header</p>
            </div>

            <!-- Accent Color -->
            <div>
              <label class="block text-xs font-semibold mb-2" style="color:var(--ap-text-secondary)">Warna Aksen (Tombol/Highlight)</label>
              <div class="flex items-center gap-3">
                <input type="color" id="accent-color-input" value="${accentColor}"
                  oninput="window.adminApp.updateColorPreview()"
                  style="width:56px;height:56px;border:none;cursor:pointer;border-radius:12px;padding:4px;background:var(--ap-bg-muted);border:2px solid var(--ap-border)" />
                <input type="text" id="accent-color-text" value="${accentColor}"
                  class="text-sm px-3 py-2 rounded-lg outline-none font-mono"
                  style="background:var(--ap-bg-muted);color:var(--ap-text-primary);border:1px solid var(--ap-border);flex:1"
                  oninput="const v=this.value;if(/^#[0-9a-fA-F]{6}$/.test(v)){document.getElementById('accent-color-input').value=v;window.adminApp.updateColorPreview();}" />
              </div>
              <p class="text-xs mt-1" style="color:var(--ap-text-muted)">Warna untuk tombol aksi utama</p>
            </div>
          </div>

          <!-- Save button -->
          <div class="mt-6 flex items-center gap-3">
            <button onclick="window.adminApp.handleSaveSettings()"
              class="text-sm font-semibold px-6 py-2.5 rounded-xl text-white transition hover:opacity-85"
              style="background:var(--ap-purple)">
              💾 Simpan Pengaturan
            </button>
            <span class="text-xs" style="color:var(--ap-text-muted)">Pengaturan langsung berlaku di kiosk</span>
          </div>
        </div>
`; P.favicon = `
        <div style="background:var(--ap-bg-card);border:1px solid var(--ap-border);border-radius:16px;padding:20px;box-shadow:var(--ap-shadow-sm)">
          <h3 class="font-bold mb-1" style="color:var(--ap-purple)">⭐ Favicon (Ikon Tab Browser)</h3>
          <p class="text-xs mb-4" style="color:var(--ap-text-muted)">Ikon kecil di tab browser untuk kiosk, admin, dan halaman download. Disarankan gambar persegi (mis. 256×256), PNG/WEBP/ICO, maks 2MB.</p>
          <div style="display:flex;align-items:center;gap:16px;flex-wrap:wrap">
            <div style="width:64px;height:64px;border-radius:14px;border:1px dashed var(--ap-border);background:var(--ap-bg-soft);display:flex;align-items:center;justify-content:center;overflow:hidden">
              <img src="${this.escapeHtml((s.favicon_url || '/assets/img/logo4.png') + '?v=' + (this._faviconTs || '0'))}" alt="Favicon" style="max-width:100%;max-height:100%;object-fit:contain" onerror="this.style.display='none'" />
            </div>
            <button class="text-sm font-semibold px-5 py-2.5 rounded-xl text-white transition hover:opacity-85"
              style="background:var(--ap-purple);border:none;cursor:pointer"
              onclick="document.getElementById('favicon-file-input').click()">
              ${this.uploading === 'favicon' ? 'Mengupload…' : '📤 Ganti Favicon'}
            </button>
            <input type="file" id="favicon-file-input" class="file-input hidden" data-type="favicon"
              accept="image/png,image/webp,image/jpeg,image/x-icon,.ico" />
          </div>
        </div>
    `; return P;
  }

  updateColorPreview() {
    const primary = document.getElementById('primary-color-input')?.value || '#1e3a5f';
    const accent = document.getElementById('accent-color-input')?.value || '#2563eb';
    const primaryLight = this.lighten(primary, 30);
    const primaryDark = this.darken(primary, 20);
    const accentLight = this.lighten(accent, 50);
    const accentDark = this.darken(accent, 10);

    // Update text inputs
    const pt = document.getElementById('primary-color-text');
    if (pt) pt.value = primary;
    const at = document.getElementById('accent-color-text');
    if (at) at.value = accent;

    // Update preview elements
    const btnPrimary = document.getElementById('preview-btn-primary');
    if (btnPrimary) btnPrimary.style.background = `linear-gradient(135deg,${accent} 0%,${primary} 100%)`;
    const btnOutline = document.getElementById('preview-btn-outline');
    if (btnOutline) {
      btnOutline.style.color = primary;
      btnOutline.style.borderColor = primary;
    }
  }

  applyPreset(primary, accent) {
    document.getElementById('primary-color-input').value = primary;
    document.getElementById('accent-color-input').value = accent;
    document.getElementById('primary-color-text').value = primary;
    document.getElementById('accent-color-text').value = accent;
    this.updateColorPreview();
  }

  // ── Utilities ───────────────────────────────────────────

  formatDate(dateStr) {
    try { return new Date(dateStr).toLocaleString('id-ID'); }
    catch { return dateStr; }
  }

  escapeHtml(str) {
    if (!str) return '';
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML;
  }
}

// Auto-init
document.addEventListener('DOMContentLoaded', () => {
  window.adminApp = new AdminDashboard();
  window.adminApp.init();
});
