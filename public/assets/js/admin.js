/**
 * Photo Booth PHP - Admin Dashboard Logic
 * Tabs: photos | frames | appearance (brand + colors) | welcome
 */

class AdminDashboard {
  constructor() {
    this.currentTab = 'photos';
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


  // ── Galeri frame (filter + tayang) ─────────────────────
  frameInfo(key) {
    const P = key.split('__');
    const nice = (t) => (t || '').split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
    if (P.length >= 3) { const size = { a4a5: 'A4/A5' }[P[3]] || '9:16'; const n = ((this.tabData.settings.frame_meta || {})[key] || {}).n; return { style: nice(P[0]), brand: nice(P[1]), event: nice(P[2]).replace(/ (2|4) Foto| Edit/g, ''), size, foto: n ? n + ' foto' : '?', label: nice(P[0]) + ' · ' + nice(P[1]) + ' · ' + nice(P[2]) + ' · ' + size + (n ? ' · ' + n + ' foto' : '') }; }
    return { style: 'Lainnya', brand: '-', event: '-', size: '-', foto: '-', label: key };
  }

  frameFilterBar(keys) {
    const uniq = (f) => [...new Set(keys.map((k) => this.frameInfo(k)[f]))].sort();
    const sel = (id, f, title) => `<select id="${id}" class="text-xs px-3 py-2 rounded-xl" style="background:var(--ap-bg-muted);color:var(--ap-text-primary);border:1px solid var(--ap-border)"><option value="">${title}</option>${uniq(f).map((v) => `<option>${this.escHtml(v)}</option>`).join('')}</select>`;
    const btn = (id, t) => `<button id="${id}" class="text-xs font-semibold px-3 py-2 rounded-xl" style="background:var(--ap-bg-muted);color:var(--ap-text-primary);border:1px solid var(--ap-border)">${t}</button>`;
    return `<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:12px">
      <input id="fq-q" placeholder="cari frame…" class="text-xs px-3 py-2 rounded-xl" style="background:var(--ap-bg-muted);color:var(--ap-text-primary);border:1px solid var(--ap-border);min-width:160px">
      ${sel('fq-foto', 'foto', 'Semua jumlah foto')}${sel('fq-size', 'size', 'Semua rasio')}${sel('fq-style', 'style', 'Semua gaya')}${sel('fq-brand', 'brand', 'Semua merek')}${sel('fq-event', 'event', 'Semua acara')}
      <label class="text-xs" style="color:var(--ap-text-secondary)"><input type="checkbox" id="fq-on"> hanya yang tayang</label>
      ${btn('fq-all', '✔ Tayangkan yang terlihat')}${btn('fq-none', '✖ Sembunyikan yang terlihat')}
      <label class="text-xs" style="color:var(--ap-text-secondary)">Tampil di kios per jumlah foto: <select id="fq-max" class="text-xs px-2 py-1 rounded-lg" style="background:var(--ap-bg-muted);color:var(--ap-text-primary);border:1px solid var(--ap-border)">${[3,4,5,6,7,8,9].map((n) => `<option value="${n}" ${n === Math.min(9, Math.max(3, parseInt(this.tabData.settings.max_slides, 10) || 6)) ? 'selected' : ''}>${n}${n === 6 ? ' (disarankan)' : ''}</option>`).join('')}</select> frame</label>
      <button id="fq-save" class="text-xs font-semibold px-4 py-2 rounded-xl text-white" style="background:var(--ap-purple)">💾 Simpan tayang (<span id="fq-n">0</span>)</button></div>`;
  }

  escHtml(t) { return String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

  enabledSet() {
    if (!this.fEnabled) {
      const s = this.tabData.settings, all = Object.keys(s.available_frames || {});
      this.fEnabled = new Set(Array.isArray(s.enabled_frames) && s.enabled_frames.length ? s.enabled_frames : all);
    }
    return this.fEnabled;
  }

  visibleFrameKeys() {
    const f = this.fq || {}, en = this.enabledSet(), q = (f.q || '').toLowerCase();
    return Object.keys(this.tabData.settings.available_frames || {}).filter((k) => {
      const i = this.frameInfo(k);
      return (!q || (k + ' ' + i.label).toLowerCase().includes(q)) && (!f.foto || i.foto === f.foto) && (!f.size || i.size === f.size) && (!f.style || i.style === f.style) && (!f.brand || i.brand === f.brand) && (!f.event || i.event === f.event) && (!f.on || en.has(k));
    });
  }

  frameGridHtml() {
    const s = this.tabData.settings, fr = s.available_frames || {}, en = this.enabledSet(), act = s.active_frame || 'frame_2';
    const keys = this.visibleFrameKeys();
    const n = document.getElementById('fg-count'); if (n) n.textContent = keys.length;
    const m = document.getElementById('fq-n'); if (m) m.textContent = en.size;
    return keys.map((k) => {
      const i = this.frameInfo(k), on = en.has(k), e = this.escHtml(k);
      return `<div class="frame-card ${k === act ? 'active-frame' : ''}" style="position:relative;opacity:${on ? 1 : .5}">
        <img src="${this.escHtml(fr[k])}" alt="${e}" loading="lazy" style="width:100%;aspect-ratio:3/4;object-fit:contain;background:#222" onerror="this.style.display='none'">
        <div class="p-2"><p class="text-xs font-semibold" style="color:var(--ap-text-primary)">${this.escHtml(i.label)}</p>
          <label class="text-xs" style="color:var(--ap-text-secondary)"><input type="checkbox" class="fg-on" data-frame="${e}" ${on ? 'checked' : ''}> tayang</label>
          <div class="flex gap-2 mt-1 flex-wrap">${k === act ? '<span class="text-xs font-semibold">✓ Bawaan</span>' : `<button class="btn-set-frame text-xs font-semibold" data-frame="${e}" style="color:var(--ap-purple)">Jadikan bawaan</button><button class="btn-delete-frame text-xs font-semibold" data-frame="${e}" data-url="${this.escHtml(fr[k])}" style="color:#dc2626">Hapus</button>`}</div></div></div>`;
    }).join('') || '<p class="text-xs" style="color:var(--ap-text-muted)">Tidak ada frame yang cocok.</p>';
  }

  refreshFrameGrid() { const g = document.getElementById('frame-grid'); if (g) g.innerHTML = this.frameGridHtml(); }

  bindFrameGallery() {
    document.addEventListener('input', (e) => { if (e.target.id === 'fq-q') { (this.fq = this.fq || {}).q = e.target.value; this.refreshFrameGrid(); } });
    document.addEventListener('change', (e) => {
      const t = e.target, f = (this.fq = this.fq || {});
      if (t.id === 'fq-foto') f.foto = t.value; else if (t.id === 'fq-size') f.size = t.value; else if (t.id === 'fq-style') f.style = t.value; else if (t.id === 'fq-brand') f.brand = t.value; else if (t.id === 'fq-event') f.event = t.value; else if (t.id === 'fq-on') f.on = t.checked;
      else if (t.classList.contains('fg-on')) { t.checked ? this.enabledSet().add(t.dataset.frame) : this.enabledSet().delete(t.dataset.frame); const m = document.getElementById('fq-n'); if (m) m.textContent = this.enabledSet().size; return; }
      else return;
      this.refreshFrameGrid();
    });
    document.addEventListener('click', async (e) => {
      const id = e.target.id;
      if (id === 'pr-load') {
        const j = await (await fetch('/api/print.php')).json(), sel = document.getElementById('pr-printer'), cur = sel.value;
        sel.innerHTML = '<option value="">(bawaan Windows)</option>' + (j.printers || []).map((p) => `<option value="${this.escHtml(p.name)}" ${p.name === cur ? 'selected' : ''}>${this.escHtml(p.name)}</option>`).join('');
        window.showToast('Kertas yang dikenali printer: ' + ((j.printers.find((p) => p.name === sel.value) || j.printers[0] || { papers: [] }).papers.slice(0, 8).join(', ')), 'success');
      } else if (id === 'pr-save') {
        const g = (i) => document.getElementById(i);
        await this.saveSettings({ ...this.tabData.settings, auto_print: g('pr-auto').checked, printer: g('pr-printer').value, paper: g('pr-paper').value.trim(), copies: Math.max(1, +g('pr-copies').value || 1), print_layout: g('pr-layout').value });
      } else if (id === 'hc-save') {
        await this.saveSettings({ ...this.tabData.settings, hand_control: document.getElementById('hc-on').checked });
      } else if (id === 'fq-all' || id === 'fq-none') { this.visibleFrameKeys().forEach((k) => id === 'fq-all' ? this.enabledSet().add(k) : this.enabledSet().delete(k)); this.refreshFrameGrid(); }
      else if (id === 'fq-save') {
        const en = this.enabledSet(), all = Object.keys(this.tabData.settings.available_frames || {});
        await this.saveSettings({ ...this.tabData.settings, max_slides: parseInt(document.getElementById('fq-max').value, 10) || 6, enabled_frames: en.size === all.length ? [] : [...en] });
      }
    });
  }

  // ── Events ─────────────────────────────────────────────

  bindEvents() {
    this.bindFrameGallery();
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
    const activeFrame = document.getElementById('active-frame-input')?.value;
    const siteName = document.getElementById('site-name-input')?.value?.trim();
    const handleIg = document.getElementById('handle-instagram')?.value?.replace('@', '').trim() || '';
    const handleTt = document.getElementById('handle-tiktok')?.value?.replace('@', '').trim() || '';
    const primaryColor = document.getElementById('primary-color-input')?.value || '#1e3a5f';
    const accentColor = document.getElementById('accent-color-input')?.value || '#2563eb';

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
      case 'appearance':
        main.innerHTML = this.renderAppearanceTab();
        break;
      case 'welcome':
        main.innerHTML = this.renderWelcomeTab();
        break;
      default:
        main.innerHTML = this.renderPhotosTab();
    }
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

  renderFramesTab() {
    const s = this.tabData.settings;
    const activeFrame = s.active_frame || 'frame_2';
    const availableFrames = s.available_frames || { 'frame_2': '/assets/frames/frame_2.png' };
    const frameKeys = Object.keys(availableFrames);

    return `
      <div class="space-y-6">
        <a href="/studio/studio.html" target="_blank" style="display:block;background:linear-gradient(135deg,var(--ap-purple),#7c3aed);color:#fff;border-radius:16px;padding:18px 20px;text-decoration:none;font-weight:700">🎨 Studio Desain: buat frame sendiri (ubah teks, pilih gaya &amp; ukuran A4/A5/strip, atur posisi jendela foto bebas) lalu langsung tayang di kios →</a>
        <!-- Upload zone -->
        <div style="background:var(--ap-bg-card);border:1px solid var(--ap-border);border-radius:16px;padding:20px;box-shadow:var(--ap-shadow-sm)">
          <h3 class="font-bold mb-1" style="color:var(--ap-purple)">📤 Upload Frame Baru</h3>
          <p class="text-xs mb-4" style="color:var(--ap-text-muted)">Upload frame transparan (PNG/WEBP) dengan 2 lubang foto. Frame baru otomatis jadi frame aktif dan masuk pilihan layar kiosk.</p>
          <div class="upload-zone" id="frame-upload-zone"
            onclick="document.getElementById('frame-file-input').click()">
            <input type="file" id="frame-file-input" class="file-input hidden" data-type="frame"
              accept="image/png,image/webp" />
            <p class="text-3xl mb-2">🖼️</p>
            <p class="font-semibold text-sm" style="color:var(--ap-purple)">Klik atau drag & drop file frame</p>
            <p class="text-xs mt-1" style="color:var(--ap-text-muted)">Format: PNG atau WEBP transparan • Wajib 2 lubang foto • Maks: 10MB</p>
            ${this.uploading === 'frame' ? '<p class="text-xs mt-2 animate-pulse" style="color:var(--ap-purple)">Mengupload…</p>' : ''}
          </div>
        </div>

        <!-- Cetak otomatis -->
        <div style="background:var(--ap-bg-card);border:1px solid var(--ap-border);border-radius:16px;padding:20px;box-shadow:var(--ap-shadow-sm)">
          <h3 class="font-bold mb-1" style="color:var(--ap-purple)">🖨️ Cetak Otomatis</h3>
          <p class="text-xs mb-3" style="color:var(--ap-text-muted)">Setiap foto yang disimpan tamu langsung dikirim ke printer. Ukuran kertas harus sama dengan di pengaturan printer Windows. Mode Cetak (A4/A5) pas satu halaman. Foto Sosmed 9:16 otomatis diulang supaya kertas penuh (A5 = 3 salinan kiri-tengah-kanan untuk dipotong); pilih "1 salinan" atau "2 salinan" bila mau lain.</p>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:end">
            <label class="text-xs" style="color:var(--ap-text-secondary)"><input type="checkbox" id="pr-auto" ${s.auto_print ? 'checked' : ''}> cetak otomatis</label>
            <div><label class="block text-xs">Printer</label><select id="pr-printer" class="text-xs px-3 py-2 rounded-xl" style="background:var(--ap-bg-muted);color:var(--ap-text-primary);border:1px solid var(--ap-border);min-width:200px"><option value="${this.escHtml(s.printer || '')}">${this.escHtml(s.printer || '(bawaan Windows)')}</option></select></div>
            <button id="pr-load" class="text-xs font-semibold px-3 py-2 rounded-xl" style="background:var(--ap-bg-muted);color:var(--ap-text-primary);border:1px solid var(--ap-border)">Muat daftar printer</button>
            <div><label class="block text-xs">Kertas</label><input id="pr-paper" value="${this.escHtml(s.paper || 'A5')}" class="text-xs px-3 py-2 rounded-xl" style="width:90px;background:var(--ap-bg-muted);color:var(--ap-text-primary);border:1px solid var(--ap-border)"></div>
            <div><label class="block text-xs">Salinan</label><input id="pr-copies" type="number" min="1" value="${s.copies || 1}" class="text-xs px-3 py-2 rounded-xl" style="width:70px;background:var(--ap-bg-muted);color:var(--ap-text-primary);border:1px solid var(--ap-border)"></div>
            <div><label class="block text-xs">Tata letak kertas</label><select id="pr-layout" class="text-xs px-3 py-2 rounded-xl" style="background:var(--ap-bg-muted);color:var(--ap-text-primary);border:1px solid var(--ap-border)">
              ${[['auto', 'Otomatis (ikut rasio frame, paling penuh)'], ['single', '1 salinan per kertas'], ['tile2', '2 salinan kiri-kanan'], ['tile3', '3 salinan (strip A5)'], ['tile4', '4 salinan (2x2)'], ['tile6', '6 salinan (3x2)']].map(([v, t]) => `<option value="${v}" ${(s.print_layout || 'auto') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></div>
            <button id="pr-save" class="text-xs font-semibold px-4 py-2 rounded-xl text-white" style="background:var(--ap-purple)">💾 Simpan cetak</button>
          </div>
        </div>

        <!-- Kontrol sensor tangan -->
        <div style="background:var(--ap-bg-card);border:1px solid var(--ap-border);border-radius:16px;padding:20px;box-shadow:var(--ap-shadow-sm)">
          <h3 class="font-bold mb-1" style="color:var(--ap-purple)">🖐️ Kontrol Sensor Tangan (TV tanpa layar sentuh)</h3>
          <p class="text-xs mb-3" style="color:var(--ap-text-muted)">Tamu menggerakkan kursor dengan ujung telunjuk (tahan 1 detik = klik, atau cubit jempol+telunjuk), sapu telapak untuk geser frame, kepalan 1 detik = kembali. Memakai kamera kios yang sama (tanpa kamera kedua) dan pustaka lokal, jalan offline. Bila mati, kios persis seperti biasa. Muat ulang halaman kios setelah mengubah.</p>
          <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:end">
            <label class="text-xs" style="color:var(--ap-text-secondary)"><input type="checkbox" id="hc-on" ${s.hand_control ? 'checked' : ''}> aktifkan kontrol tangan</label>
            <button id="hc-save" class="text-xs font-semibold px-4 py-2 rounded-xl text-white" style="background:var(--ap-purple)">💾 Simpan kontrol tangan</button>
          </div>
        </div>

        <!-- Active frame selector -->
        <div style="background:var(--ap-bg-card);border:1px solid var(--ap-border);border-radius:16px;padding:20px;box-shadow:var(--ap-shadow-sm)">
          <h3 class="font-bold mb-1" style="color:var(--ap-purple)">✅ Frame Aktif</h3>
          <p class="text-xs mb-4" style="color:var(--ap-text-muted)">Pilih frame yang akan dipakai saat pengguna foto</p>
          <div style="display:flex;gap:12px;align-items:center;flex-wrap:wrap">
            <select id="active-frame-input"
              class="text-sm px-4 py-2.5 rounded-xl outline-none"
              style="background:var(--ap-bg-muted);color:var(--ap-text-primary);border:1px solid var(--ap-border);min-width:200px">
              ${frameKeys.map(key => `
                <option value="${key}" ${key === activeFrame ? 'selected' : ''}>${key}</option>
              `).join('')}
            </select>
            <button id="btn-save-settings"
              class="text-xs font-semibold px-4 py-2 rounded-xl text-white transition"
              style="background:var(--ap-purple)">
              💾 Jadikan Aktif
            </button>
            <span class="text-xs" style="color:var(--ap-text-muted)">Frame aktif ditampilkan ke pengguna saat foto</span>
          </div>
        </div>

        <!-- Galeri frame: filter + pilih yang tayang di kios -->
        <div style="background:var(--ap-bg-card);border:1px solid var(--ap-border);border-radius:16px;padding:20px;box-shadow:var(--ap-shadow-sm)">
          <h3 class="font-bold mb-1" style="color:var(--ap-purple)">🗂️ Galeri Frame (<span id="fg-count">${frameKeys.length}</span>)</h3>
          <p class="text-xs mb-3" style="color:var(--ap-text-muted)">Centang frame yang boleh dipilih tamu di layar kios, lalu klik Simpan. Kios hanya menampilkan sebanyak angka di bawah (maks 9) per jumlah foto, diambil dari yang dicentang. Tema acara dipilih di sini, bukan oleh tamu.</p>
          ${this.frameFilterBar(frameKeys)}
          <div id="frame-grid" class="grid gap-3" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr))">${this.frameGridHtml()}</div>
        </div>
      </div>
    `;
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

    return `
      <div class="space-y-6">
        <!-- Site Name + Handle -->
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

        <!-- Color Presets -->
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

        <!-- Favicon -->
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
      </div>
    `;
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
