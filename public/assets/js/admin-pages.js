/**
 * Admin: halaman Frame (galeri CRUD), Cetak & Bayar, Pengaturan. Melengkapi AdminDashboard (admin.js).
 */
(() => {
  const P = AdminDashboard.prototype;
  const E = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nice = (t) => (t || '').split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
  const SORTS = { name: 'Nama A-Z', foto: 'Jumlah foto', on: 'Tayang dulu', off: 'Tersembunyi dulu' };

  // ── Data frame ────────────────────────────────────────
  P.frameInfo = function (key) {
    const m = (this.tabData.settings.frame_meta || {})[key] || {}, p = key.split('__'), has = p.length >= 3;
    const style = m.s || (has ? nice(p[0]) : 'Lainnya'), brand = m.b || (has ? nice(p[1]) : '-');
    const event = m.e || (has ? nice(p[2]).replace(/ (2|4) Foto| Edit/g, '') : '-');
    const size = has ? ({ a4a5: 'A4/A5' }[p[3]] || '9:16') : (m.w && m.h ? (m.w > m.h ? 'Lanskap' : '9:16') : '-');
    const label = m.l || (has ? [nice(p[0]), nice(p[1]), nice(p[2])].join(' · ') : key);
    return { style, brand, event, size, foto: m.n ? m.n + ' foto' : '?', n: m.n || 0, label, custom: !!(m.l || m.s || m.b || m.e) };
  };

  P.fv = function () { return (this._fv ||= { q: '', foto: '', size: '', style: '', brand: '', event: '', tab: 'all', sort: 'name', group: '', page: 1, per: 12, view: 'grid', sel: new Set() }); };

  P.frameKeysFiltered = function () {
    const f = this.fv(), en = this.enabledSet(), q = f.q.toLowerCase(), act = this.tabData.settings.active_frame;
    const keys = Object.keys(this.tabData.settings.available_frames || {}).filter((k) => {
      const i = this.frameInfo(k);
      return (!q || (k + ' ' + i.label + ' ' + i.style + ' ' + i.brand + ' ' + i.event).toLowerCase().includes(q)) && (!f.foto || i.foto === f.foto) && (!f.size || i.size === f.size) && (!f.style || i.style === f.style) && (!f.brand || i.brand === f.brand) && (!f.event || i.event === f.event) && (f.tab === 'all' || (f.tab === 'on') === (en.has(k) || k === act));
    });
    const L = (k) => this.frameInfo(k).label.toLowerCase();
    const cmp = { name: (a, b) => L(a).localeCompare(L(b)), foto: (a, b) => this.frameInfo(b).n - this.frameInfo(a).n || L(a).localeCompare(L(b)), on: (a, b) => en.has(b) - en.has(a) || L(a).localeCompare(L(b)), off: (a, b) => en.has(a) - en.has(b) || L(a).localeCompare(L(b)) }[f.sort];
    const G = (k) => f.group ? this.frameInfo(k)[f.group] : '';
    return keys.sort((a, b) => G(a).localeCompare(G(b)) || cmp(a, b));
  };

  // ── Halaman Frame ─────────────────────────────────────
  P.renderFramesTab = function () {
    const s = this.tabData.settings, fr = s.available_frames || {}, keys = Object.keys(fr), f = this.fv(), act = s.active_frame || 'frame_2';
    const en = this.enabledSet(), uniq = (k) => [...new Set(keys.map((x) => this.frameInfo(x)[k]))].sort();
    const sel = (id, k, t) => `<select id="${id}" class="ap-in"><option value="">${t}</option>${uniq(k).map((v) => `<option ${f[k] === v ? 'selected' : ''}>${E(v)}</option>`).join('')}</select>`;
    const cnt = { all: keys.length, on: keys.filter((k) => en.has(k) || k === act).length };
    const tab = (id, t, n) => `<button class="ap-tab ${f.tab === id ? 'on' : ''}" data-ft="${id}">${t} <i>${n}</i></button>`;
    return `<div class="space-y-6">
      <a href="/studio/studio.html" target="_blank" class="ap-banner">🎨 Studio Desain: buat frame sendiri (teks, gaya, ukuran A4/A5/strip, posisi jendela foto) lalu langsung tayang di kios →</a>
      <div class="ap-two">
        <div class="ap-card"><h3>✅ Frame Aktif (bawaan)</h3><p class="ap-sub">Frame yang terpilih otomatis saat tamu mulai foto.</p>
          <div style="display:flex;gap:14px;align-items:center"><img src="${E(fr[act] || '')}" alt="" style="height:130px;width:auto;max-width:90px;object-fit:contain;background:#0006;border-radius:10px;border:1px solid var(--ap-border)" onerror="this.style.visibility='hidden'">
            <div style="min-width:0"><b style="color:var(--ap-text-primary)">${E(this.frameInfo(act).label)}</b><p class="ap-sub" style="margin:2px 0 8px">${E(act)}</p>
              <p class="ap-sub">Ganti: buka <b>Edit</b> pada frame di galeri, lalu <b>Jadikan bawaan</b>.</p></div></div></div>
        <div class="ap-card"><h3>📤 Upload Frame Baru</h3><p class="ap-sub">PNG/WEBP transparan dengan minimal 2 jendela foto, maks 10 MB. Boleh pilih banyak file sekaligus; nama frame = nama file.</p>
          <div class="upload-zone" id="frame-upload-zone" onclick="document.getElementById('frame-file-input').click()" style="padding:18px">
            <input type="file" id="frame-file-input" class="file-input hidden" data-type="frame" accept="image/png,image/webp" multiple>
            <p class="font-semibold text-sm" style="color:var(--ap-purple)">🖼️ Klik atau seret file frame ke sini</p>
            ${this.uploading === 'frame' ? '<p class="text-xs mt-2 animate-pulse" style="color:var(--ap-purple)">Mengupload…</p>' : ''}</div>
          <label class="ap-sub" style="display:block;margin-top:8px"><input type="checkbox" id="fu-act"> jadikan bawaan (bila hanya 1 file)</label></div>
      </div>
      <div class="ap-card"><h3>🗂️ Galeri Frame (<span id="fg-count">${keys.length}</span>)</h3>
        <p class="ap-sub">Atur frame yang tayang di kios, ubah nama/gaya/merek/acara lewat <b>Edit</b>, hapus, atau kelola banyak sekaligus dengan kotak pilih. Kios menampilkan maks angka di kanan atas per jumlah foto.</p>
        <div id="fg-matrix"></div>
        <div class="ap-tabs">${tab('all', 'Semua', cnt.all)}${tab('on', 'Tayang', cnt.on)}${tab('off', 'Tersembunyi', cnt.all - cnt.on)}</div>
        <div class="ap-bar"><input id="fq-q" class="ap-in" placeholder="cari nama, gaya, merek…" value="${E(f.q)}" style="min-width:200px">
          ${sel('fq-foto', 'foto', 'Jumlah foto')}${sel('fq-size', 'size', 'Rasio')}${sel('fq-style', 'style', 'Gaya')}${sel('fq-brand', 'brand', 'Merek')}${sel('fq-event', 'event', 'Acara')}
          <select id="fq-sort" class="ap-in">${Object.entries(SORTS).map(([v, t]) => `<option value="${v}" ${f.sort === v ? 'selected' : ''}>Urut: ${t}</option>`).join('')}</select>
          <select id="fq-group" class="ap-in"><option value="">Tanpa kelompok</option>${[['brand', 'Merek'], ['event', 'Acara'], ['style', 'Gaya'], ['foto', 'Jumlah foto'], ['size', 'Rasio']].map(([v, t]) => `<option value="${v}" ${f.group === v ? 'selected' : ''}>Kelompokkan: ${t}</option>`).join('')}</select>
          <select id="fq-per" class="ap-in">${[12, 24, 48, 96].map((n) => `<option value="${n}" ${f.per === n ? 'selected' : ''}>${n} / halaman</option>`).join('')}</select>
          <span class="ap-seg"><button class="${f.view === 'grid' ? 'on' : ''}" data-fview="grid" title="Kartu">▦</button><button class="${f.view === 'list' ? 'on' : ''}" data-fview="list" title="Daftar">☰</button></span>
          <button id="fq-reset" class="ap-btn ghost">Reset filter</button></div>
        <div class="ap-bar" id="fg-bulk"></div>
        <div id="fg-body"></div><div id="fg-pager" class="ap-pager"></div>
        <div class="ap-bar" style="margin-top:14px;border-top:1px solid var(--ap-border);padding-top:12px">
          <label class="ap-sub">Tampil di kios per jumlah foto: <select id="fq-max" class="ap-in" style="display:inline-block">${[3, 4, 5, 6, 7, 8, 9].map((n) => `<option value="${n}" ${n === Math.min(9, Math.max(3, parseInt(s.max_slides, 10) || 6)) ? 'selected' : ''}>${n}${n === 6 ? ' (disarankan)' : ''}</option>`).join('')}</select> frame</label>
          <button id="fq-save" class="ap-btn">💾 Simpan tayang (<span id="fq-n">${en.size}</span>)</button><span id="fq-dirty" class="ap-sub" style="color:#f2c77c"></span></div>
      </div></div>`;
  };

  P.afterFramesRender = function () { this.refreshGallery(); };

  // Ringkasan: untuk tiap jumlah foto, berapa frame yang tayang dan berapa yang benar-benar tampil di kios (batas per jumlah foto).
  // Aturan kios (main.js keysFor): frame dikelompokkan per jumlah foto, diambil maks N pertama; frame bawaan selalu ikut.
  P.fgMatrix = function () {
    const box = document.getElementById('fg-matrix'); if (!box) return;
    const s = this.tabData.settings, en = this.enabledSet(), act = s.active_frame, mx = parseInt((document.getElementById('fq-max') || {}).value, 10) || Math.min(9, Math.max(3, parseInt(s.max_slides, 10) || 6));
    const rows = {};
    Object.keys(s.available_frames || {}).forEach((k) => {
      const i = this.frameInfo(k); if (!i.n) return; const r = (rows[i.n] ||= { all: 0, on: 0, print: 0, social: 0 });
      r.all++; if (en.has(k) || k === act) { r.on++; i.size === '9:16' ? r.social++ : r.print++; }
    });
    const ns = Object.keys(rows).map(Number).sort((a, b) => a - b);
    box.innerHTML = '<table class="ap-table" style="margin:6px 0 10px"><tr><th>Jumlah foto</th><th>Frame</th><th>Tayang</th><th>Tampil di kios</th><th>Cetak A4/A5</th><th>Sosmed 9:16</th><th>Status</th></tr>' + ns.map((n) => {
      const r = rows[n], shown = Math.min(r.on, mx);
      const st = !r.on ? '<span style="color:#f87171">⚠ kosong: pilihan ' + n + ' foto tidak muncul di kios</span>' : r.on > mx ? '<span style="color:#f2c77c">⚠ ' + (r.on - mx) + ' frame tidak tampil (batas ' + mx + ')</span>' : '<span style="color:#86efac">✓ semua tampil</span>';
      return '<tr><td><b>' + n + ' foto</b></td><td>' + r.all + '</td><td>' + r.on + '</td><td><b>' + shown + '</b></td><td>' + r.print + '</td><td>' + r.social + '</td><td>' + st + '</td></tr>';
    }).join('') + '</table>';
  };

  P.refreshGallery = function () {
    const body = document.getElementById('fg-body'); if (!body) return;
    const s = this.tabData.settings, fr = s.available_frames || {}, en = this.enabledSet(), act = s.active_frame, f = this.fv();
    const keys = this.frameKeysFiltered(), pages = Math.max(1, Math.ceil(keys.length / f.per)); f.page = Math.min(f.page, pages);
    const view = keys.slice((f.page - 1) * f.per, f.page * f.per);
    this.fgMatrix();
    document.getElementById('fg-count').textContent = keys.length + (keys.length !== Object.keys(fr).length ? ' / ' + Object.keys(fr).length : '');
    document.getElementById('fq-n').textContent = en.size;
    const sel = [...f.sel].filter((k) => fr[k]); f.sel = new Set(sel);
    const allSel = view.length && view.every((k) => f.sel.has(k));
    document.getElementById('fg-bulk').innerHTML = `<label class="ap-sub"><input type="checkbox" id="fg-selall" ${allSel ? 'checked' : ''}> pilih halaman ini</label><button class="ap-btn ghost" id="fg-selflt">Pilih semua hasil filter (${keys.length})</button>
      <span class="ap-sub"><b>${sel.length}</b> dipilih</span>${sel.length ? '<button class="ap-btn ghost" data-bulk="on">✔ Tayangkan</button><button class="ap-btn ghost" data-bulk="off">✖ Sembunyikan</button><button class="ap-btn ghost" data-bulk="info">✏️ Ubah info</button><button class="ap-btn danger" data-bulk="del">🗑 Hapus</button><button class="ap-btn ghost" data-bulk="clr">Batal pilih</button>' : '<button class="ap-btn ghost" data-bulk="onflt">✔ Tayangkan hasil filter</button><button class="ap-btn ghost" data-bulk="offflt">✖ Sembunyikan hasil filter</button>'}`;
    const chk = (k) => `<input type="checkbox" class="fg-sel" data-k="${E(k)}" ${f.sel.has(k) ? 'checked' : ''}>`;
    const G = (k) => f.group ? this.frameInfo(k)[f.group] : null, gCount = {}; if (f.group) keys.forEach((k) => { const g = G(k); gCount[g] = (gCount[g] || 0) + 1; });
    const gHead = (g) => `<div class="ghead"><b>${E(g)}</b><span class="ap-sub">${gCount[g]} frame</span><button class="ap-btn ghost" data-grp="on" data-g="${E(g)}">✔ Tayangkan grup</button><button class="ap-btn ghost" data-grp="off" data-g="${E(g)}">✖ Sembunyikan grup</button><button class="ap-btn ghost" data-grp="sel" data-g="${E(g)}">☑ Pilih grup</button></div>`;
    if (!view.length) body.innerHTML = '<p class="ap-sub" style="padding:24px;text-align:center">Tidak ada frame yang cocok dengan filter.</p>';
    else if (f.view === 'list') {
      let lastL = null; body.innerHTML = `<table class="ap-table"><tr><th></th><th></th><th>Nama</th><th>Gaya</th><th>Merek</th><th>Acara</th><th>Foto</th><th>Rasio</th><th>Tayang</th><th></th></tr>${view.map((k) => {
        const i = this.frameInfo(k), on = en.has(k), gr = f.group && G(k) !== lastL ? (lastL = G(k), `<tr><td colspan="10" style="padding:0">${gHead(lastL)}</td></tr>`) : '';
        return gr + `<tr class="${on ? '' : 'is-off'}"><td>${chk(k)}</td><td><img src="${E(fr[k])}" loading="lazy" style="height:46px;width:30px;object-fit:contain;background:#0006;border-radius:4px"></td><td><b>${E(i.label)}</b>${k === act ? ' <span class="fbadge" style="position:static">Bawaan</span>' : ''}<br><span class="ap-sub">${E(k)}</span></td><td>${E(i.style)}</td><td>${E(i.brand)}</td><td>${E(i.event)}</td><td>${E(i.foto)}</td><td>${E(i.size)}</td><td><input type="checkbox" class="fg-on" data-k="${E(k)}" ${on || k === act ? 'checked' : ''} ${k === act ? 'disabled' : ''}></td>
        <td style="white-space:nowrap"><button class="ap-btn ghost fe-open" data-k="${E(k)}">✏️ Edit</button></td></tr>`;
      }).join('')}</table>`;
    } else {
      let out = '', last = null, open = false;
      view.forEach((k) => {
        const i = this.frameInfo(k), on = en.has(k) || k === act;
        if (f.group && G(k) !== last) { if (open) out += '</div>'; last = G(k); out += gHead(last); open = false; }
        if (!open) { out += '<div class="fgrid">'; open = true; }
        out += `<div class="fcard ${k === act ? 'is-act' : ''} ${on ? '' : 'is-off'}"><label class="fsel">${chk(k)}</label>${k === act ? '<span class="fbadge">Bawaan</span>' : ''}
          <img src="${E(fr[k])}" alt="${E(k)}" loading="lazy" onerror="this.style.display='none'">
          <div class="fbody"><b title="${E(k)}">${E(i.label)}</b><span class="ap-sub">${E(i.style)} · ${E(i.brand)}</span><span class="ap-sub">${E(i.event)}</span><span class="chips"><i>${E(i.foto)}</i><i>${E(i.size)}</i></span>
          <div class="frow"><label class="ap-sub"><input type="checkbox" class="fg-on" data-k="${E(k)}" ${on ? 'checked' : ''} ${k === act ? 'disabled' : ''}> Tayang</label><button class="ap-btn ghost fe-open" data-k="${E(k)}">✏️ Edit</button></div></div></div>`;
      });
      body.innerHTML = out + (open ? '</div>' : '');
    }
    const pg = (n, t, dis, on) => `<button class="ap-btn ${on ? '' : 'ghost'}" data-fpage="${n}" ${dis ? 'disabled' : ''}>${t}</button>`;
    const nums = []; for (let n = 1; n <= pages; n++) if (n === 1 || n === pages || Math.abs(n - f.page) <= 2) nums.push(n); else if (nums[nums.length - 1] !== '…') nums.push('…');
    document.getElementById('fg-pager').innerHTML = pages > 1 ? pg(f.page - 1, '‹ Sebelumnya', f.page === 1) + nums.map((n) => n === '…' ? '<span class="ap-sub">…</span>' : pg(n, n, false, n === f.page)).join('') + pg(f.page + 1, 'Berikutnya ›', f.page === pages) + `<span class="ap-sub">Halaman ${f.page}/${pages} · ${keys.length} frame</span>` : `<span class="ap-sub">${keys.length} frame</span>`;
  };

  P.markFrameDirty = function () { const d = document.getElementById('fq-dirty'); if (d) d.textContent = '● ada perubahan belum disimpan'; };

  // ── Modal edit frame ──────────────────────────────────
  // Edit frame = popup besar: tab Desain (Studio penuh, hanya frame buatan Studio) dan tab Info & tayang.
  P.openFrameEditor = function (key, tab) {
    const studio = key.split('__').length >= 3, t = tab || (studio ? 'design' : 'info');
    let box = document.getElementById('fe-modal'); if (!box) { box = document.createElement('div'); box.id = 'fe-modal'; document.body.appendChild(box); }
    box.dataset.k = key; box.dataset.tab = t;
    const tabs = `<div class="ap-tabs" style="margin:6px 0 10px">${studio ? `<button class="ap-tab ${t === 'design' ? 'on' : ''}" data-fe="tab-design">🎨 Desain (Studio)</button>` : ''}<button class="ap-tab ${t === 'info' ? 'on' : ''}" data-fe="tab-info">📝 Info &amp; tayang</button></div>`;
    const head = `<button class="fe-x" data-fe="close">✕</button><h3>✏️ Edit frame <code style="font-size:11px;font-weight:400;color:var(--ap-text-muted)">${E(key)}</code></h3>${tabs}`;
    if (t === 'design') box.innerHTML = `<div class="fe-card" style="width:min(1500px,98vw);padding:14px 16px">${head}<iframe id="fe-studio" src="/studio/studio.html?embed=1&edit=${encodeURIComponent(key)}" style="width:100%;height:76vh;border:1px solid var(--ap-border);border-radius:10px;background:#0e1116"></iframe><p class="ap-sub" style="margin-top:6px">Ubah gaya, merek, acara, teks, jumlah foto, dan posisi jendela foto; klik <b>Simpan perubahan</b> (menimpa frame ini, yang lama disimpan di folder old) atau <b>Simpan sebagai frame baru</b>.</p></div>`;
    else box.innerHTML = this.frameInfoForm(key, head);
    box.style.display = 'flex';
  };

  P.frameInfoForm = function (key, head) {
    const s = this.tabData.settings, fr = s.available_frames || {}, i = this.frameInfo(key), m = (s.frame_meta || {})[key] || {}, act = s.active_frame === key;
    const fld = (id, t, v, ph) => `<label class="ap-fld"><span>${t}</span><input id="${id}" class="ap-in" value="${E(v)}" placeholder="${E(ph)}"></label>`;
    return `<div class="fe-card">${head}
      <div style="display:flex;gap:16px;flex-wrap:wrap"><div style="width:150px"><img src="${E(fr[key])}" style="width:150px;max-height:260px;object-fit:contain;background:#0006;border-radius:10px;border:1px solid var(--ap-border)">
        <button class="ap-btn ghost" style="width:100%;margin-top:8px" data-fe="img">🖼️ Ganti gambar</button><input type="file" id="fe-file" class="hidden" accept="image/png,image/webp"></div>
        <div style="flex:1;min-width:240px;display:grid;gap:10px">${fld('fe-l', 'Nama tampilan', m.l || '', i.label)}
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">${fld('fe-s', 'Gaya', m.s || '', i.style)}${fld('fe-b', 'Merek', m.b || '', i.brand)}${fld('fe-e', 'Acara', m.e || '', i.event)}
          <label class="ap-fld"><span>Jumlah foto</span><select id="fe-n" class="ap-in">${[2, 3, 4, 5, 6].map((n) => `<option value="${n}" ${(m.n || 3) === n ? 'selected' : ''}>${n} foto</option>`).join('')}</select></label></div>
          <p class="ap-sub">Kosongkan nama/gaya/merek/acara untuk memakai nilai otomatis dari nama file. Rasio: ${E(i.size)}.</p></div></div>
      <div class="ap-bar" style="margin-top:16px"><button class="ap-btn" data-fe="save">💾 Simpan</button>${act ? '<span class="fbadge" style="position:static">Frame bawaan</span>' : '<button class="ap-btn ghost" data-fe="act">⭐ Jadikan bawaan</button><button class="ap-btn danger" data-fe="del">🗑 Hapus frame</button>'}<button class="ap-btn ghost" data-fe="close" style="margin-left:auto">Tutup</button></div></div>`;
  };

  P.frameEditAction = async function (a) {
    const box = document.getElementById('fe-modal'), key = box.dataset.k, g = (id) => (document.getElementById(id)?.value || '').trim();
    if (a === 'bulksave') {
      const ks = this._bulkKeys || [], body = {}; ['s', 'b', 'e'].forEach((x) => { const v = g('fb-' + x); if (v) body[x] = v; });
      if (!Object.keys(body).length) return window.showToast('Isi minimal satu kolom', 'error');
      for (const k of ks) await fetch('/api/frame-edit.php', { method: 'POST', body: JSON.stringify({ frame_key: k, ...body }) });
      await this.loadSettings(); box.style.display = 'none'; window.showToast(ks.length + ' frame diperbarui', 'success'); this.render(); return;
    }
    if (a === 'close') { box.style.display = 'none'; box.innerHTML = ''; return; }
    if (a === 'tab-design' || a === 'tab-info') { this.openFrameEditor(key, a.slice(4)); return; }
    if (a === 'img') { document.getElementById('fe-file').click(); return; }
    if (a === 'save') {
      const j = await (await fetch('/api/frame-edit.php', { method: 'POST', body: JSON.stringify({ frame_key: key, l: g('fe-l'), s: g('fe-s'), b: g('fe-b'), e: g('fe-e'), n: +g('fe-n') }) })).json();
      if (!j.success) return window.showToast(j.error || 'Gagal menyimpan', 'error');
      await this.loadSettings(); box.style.display = 'none'; window.showToast('Frame diperbarui', 'success'); this.render();
    } else if (a === 'act') { box.style.display = 'none'; await this.handleSetFrame(key); }
    else if (a === 'del') { if (await this.deleteFrames([key])) box.style.display = 'none'; }
  };

  P.openBulkInfo = function (keys) {
    this._bulkKeys = keys; let box = document.getElementById('fe-modal'); if (!box) { box = document.createElement('div'); box.id = 'fe-modal'; document.body.appendChild(box); }
    const fl = (id, t) => `<label class="ap-fld"><span>${t}</span><input id="${id}" class="ap-in" placeholder="(tidak diubah)"></label>`;
    box.innerHTML = `<div class="fe-card" style="width:min(460px,100%)"><button class="fe-x" data-fe="close">✕</button><h3>✏️ Ubah info ${keys.length} frame</h3><p class="ap-sub" style="margin:6px 0 12px">Kolom yang diisi diterapkan ke semua frame terpilih; kolom kosong dibiarkan.</p><div style="display:grid;gap:10px">${fl('fb-b', 'Merek')}${fl('fb-e', 'Acara')}${fl('fb-s', 'Gaya')}</div><div class="ap-bar" style="margin-top:14px"><button class="ap-btn" data-fe="bulksave">💾 Terapkan</button><button class="ap-btn ghost" data-fe="close">Batal</button></div></div>`;
    box.style.display = 'flex';
  };

  P.deleteFrames = async function (keys) {
    if (!keys.length || !confirm(keys.length === 1 ? 'Hapus frame "' + keys[0] + '"? (file dipindah ke folder old)' : 'Hapus ' + keys.length + ' frame terpilih? (file dipindah ke folder old)')) return false;
    let ok = 0, err = '';
    for (const k of keys) {
      try { const j = await (await fetch('/api/delete-frame.php', { method: 'POST', body: JSON.stringify({ frame_key: k }) })).json(); if (j.success) { ok++; this.enabledSet().delete(k); this.fv().sel.delete(k); } else err = j.error || 'gagal'; } catch (e) { err = e.message; }
    }
    await this.loadSettings(); this.render();
    window.showToast(ok + ' frame dihapus' + (err ? ' · ' + err : ''), err ? 'error' : 'success');
    return ok > 0;
  };

  P.uploadFrames = async function (files) {
    const list = [...files], keys = []; this.uploading = 'frame'; this.render();
    for (const file of list) {
      const fd = new FormData(); fd.append('frame', file);
      try { const j = await (await fetch('/api/upload-frame.php', { method: 'POST', body: fd })).json(); if (j.success) keys.push(j.frame_key); else window.showToast(file.name + ': ' + (j.error || 'gagal'), 'error'); } catch (e) { window.showToast(file.name + ': ' + e.message, 'error'); }
    }
    const act = document.getElementById('fu-act')?.checked; this.uploading = null;
    await this.loadSettings();
    const s = this.tabData.settings, patch = {};
    if (Array.isArray(s.enabled_frames) && s.enabled_frames.length) patch.enabled_frames = [...new Set([...s.enabled_frames, ...keys])]; // frame baru ikut tayang
    if (act && keys.length === 1) patch.active_frame = keys[0];
    this.fEnabled = null;
    if (Object.keys(patch).length) await this.saveSettings({ ...this.tabData.settings, ...patch }); else this.render();
    if (keys.length) window.showToast(keys.length + ' frame diupload', 'success');
  };

  P.replaceFrameImage = async function (file) {
    const box = document.getElementById('fe-modal'), key = box.dataset.k, fd = new FormData(); fd.append('frame', file); fd.append('name', key);
    const j = await (await fetch('/api/upload-frame.php', { method: 'POST', body: fd })).json();
    if (!j.success) return window.showToast(j.error || 'Gagal mengganti gambar', 'error');
    await this.loadSettings(); this.openFrameEditor(key, 'info'); this.render(); window.showToast('Gambar frame diganti (yang lama disimpan di folder old)', 'success');
  };

// ── Beranda ───────────────────────────────────────────
  P.renderHomeTab = function () {
    return `<div class="space-y-6"><div id="hm-stats" class="hm-grid"></div>
      <div class="ap-two"><div class="ap-card"><h3>✅ Cek kesiapan</h3><p class="ap-sub">Hal yang perlu diperhatikan sebelum kios dipakai.</p><div id="hm-check" style="margin-top:8px"></div></div>
      <div class="ap-card"><h3>⚡ Aksi cepat</h3><div class="ap-bar" style="flex-direction:column;align-items:stretch">
        <button class="ap-btn" data-go="frames">🎞️ Kelola frame</button><button class="ap-btn ghost" data-go="print:pesanan">🧾 Pesanan &amp; antrean cetak</button><button class="ap-btn ghost" data-go="print:voucher">🎟️ Atur voucher</button><button class="ap-btn ghost" data-go="settings:kamera">📷 Ritme sesi foto</button>
        <a class="ap-btn ghost" href="/" target="_blank" style="text-decoration:none;text-align:center">🖥️ Buka kios</a><a class="ap-btn ghost" href="/studio/studio.html" target="_blank" style="text-decoration:none;text-align:center">🎨 Studio desain frame</a></div></div></div></div>`;
  };
  P.fillHome = async function () {
    const s = this.tabData.settings, ph = this.tabData.photos || [], fr = Object.keys(s.available_frames || {}), en = this.enabledSet(), act = s.active_frame, meta = s.frame_meta || {};
    let o = { sum: { today: 0, allt: 0, n: 0, sheets: 0, queue: 0 } }; try { o = await (await fetch('/api/pay.php?a=orders')).json(); } catch {}
    const rp = (n) => 'Rp ' + Number(n || 0).toLocaleString('id-ID'), td = new Date().toDateString(), c = (v, t, sub) => `<div class="hm-c"><b>${v}</b><span>${t}</span>${sub ? `<small>${sub}</small>` : ''}</div>`;
    const box = document.getElementById('hm-stats'); if (!box) return;
    const live = fr.filter((k) => en.has(k) || k === act).length;
    box.innerHTML = c(ph.length, 'Foto tersimpan', ph.filter((x) => new Date(x.createdAt).toDateString() === td).length + ' hari ini') + c(rp(o.sum.today), 'Pendapatan hari ini', 'total ' + rp(o.sum.allt)) + c(o.sum.n, 'Pesanan lunas', o.sum.sheets + ' lembar') + c(+o.sum.queue || 0, 'Antrean cetak', +o.sum.queue ? 'menunggu printer' : 'kosong') + c(live + '/' + fr.length, 'Frame tayang') + c(ph.filter((x) => x.whatsappNumber).length, 'Nomor WhatsApp');
    const chk = [], add = (ok, t, go) => chk.push(`<div class="hm-k ${ok === true ? 'ok' : ok === false ? 'bad' : 'info'}"><span>${ok === true ? '✔' : ok === false ? '⚠' : 'ℹ'}</span><div>${t}${go ? ` <button class="ap-btn ghost" data-go="${go}" style="padding:2px 10px">buka</button>` : ''}</div></div>`);
    add(fr.includes(act), 'Frame bawaan: <b>' + E(this.frameInfo(act).label) + '</b>', 'frames');
    [2, 3, 4].forEach((n) => { const k = fr.filter((x) => (en.has(x) || x === act) && (meta[x] || {}).n === n).length; if (!k) add(false, 'Tidak ada frame tayang untuk <b>' + n + ' foto</b>; tamu yang memilih ' + n + ' foto tidak punya pilihan.', 'frames'); });
    add(live > 0, live + ' frame tayang di kios (maks ' + (s.max_slides || 6) + ' per jumlah foto).', 'frames');
    if (s.pay_enabled) { add(+s.price_per_sheet > 0, 'Cetak berbayar aktif, harga <b>' + rp(s.price_per_sheet) + '</b> per lembar.' + (+s.price_per_sheet > 0 ? '' : ' Harga 0: pembayaran tidak bermakna.'), 'print:bayar'); if (s.auto_print) add(null, 'Cetak otomatis tidak jalan selama cetak berbayar aktif (cetak setelah lunas).', 'print:printer'); }
    else add(null, 'Cetak berbayar mati: tombol Cetak gratis.', 'print:bayar');
    if (+o.sum.queue) add(false, '<b>' + o.sum.queue + ' pesanan</b> lunas tapi belum tercetak (printer mati/habis kertas).', 'print:pesanan');
    add(null, 'Printer: ' + E(s.printer || '(bawaan Windows)') + ', kertas ' + E(s.paper || 'A4') + ', mode ' + E(s.print_mode || 'color') + '.', 'print:printer');
    add(!!s.site_name && s.site_name !== 'Photo Booth', 'Nama brand: <b>' + E(s.site_name || '-') + '</b>' + (s.site_name === 'Photo Booth' ? ' (masih bawaan, ganti dengan nama acara/usaha)' : ''), 'settings:brand');
    add(null, 'Kontrol tangan: ' + (s.hand_control ? 'aktif' : 'mati') + ' · hitung mundur ' + (s.countdown_sec || 3) + ' dtk.', 'settings:tangan');
    document.getElementById('hm-check').innerHTML = chk.join('');
  };

  // ── Sistem & cadangan ─────────────────────────────────
  P.renderSystemCard = function () {
    return `<div class="space-y-6"><div class="ap-card"><h3>💾 Cadangan pengaturan</h3><p class="ap-sub">Unduh semua pengaturan (nama brand, warna, harga, printer, ritme sesi, kontrol tangan; voucher dan gambar frame tidak ikut) sebagai berkas, atau pulihkan dari berkas.</p>
      <div class="ap-bar"><button class="ap-btn" id="sys-export">⬇ Unduh pengaturan</button><button class="ap-btn ghost" onclick="document.getElementById('sys-file').click()">⬆ Pulihkan dari berkas</button><input type="file" id="sys-file" class="hidden" accept="application/json,.json"></div></div>
      <div class="ap-card"><h3>🔗 Tautan penting</h3><table class="ap-table"><tr><th>Halaman</th><th>Alamat</th></tr>${[['Kios (layar tamu)', '/'], ['Remote HP', '/remote.html'], ['Studio desain frame', '/studio/studio.html'], ['Kios mode simulasi tangan', '/?handsim=1']].map(([t, u]) => `<tr><td>${t}</td><td><a href="${u}" target="_blank" style="color:var(--ap-purple)">${location.origin}${u}</a> <button class="ap-btn ghost" data-copy="${location.origin}${u}" style="padding:2px 10px">salin</button></td></tr>`).join('')}</table></div></div>`;
  };

  // ── Halaman Cetak & Bayar ─────────────────────────────
  const SUBS = {
    print: [['bayar', '💳 Harga & Midtrans'], ['voucher', '🎟️ Voucher'], ['pesanan', '🧾 Pesanan & Antrean'], ['printer', '🖨️ Printer']],
    settings: [['brand', '🏷️ Brand & Sosmed'], ['warna', '🎨 Warna'], ['awal', '👋 Layar Awal & Kios'], ['kamera', '📷 Kamera & Sesi'], ['tangan', '🖐️ Kontrol Tangan'], ['ikon', '⭐ Favicon'], ['sistem', '🧰 Sistem & Cadangan']],
  };
  P.subOf = function (page) { return ((this._sub ||= {})[page] ||= SUBS[page][0][0]); };
  P.subNav = function (page) { const cur = this.subOf(page); return `<div class="ap-tabs">${SUBS[page].map(([id, t]) => `<button class="ap-tab ${cur === id ? 'on' : ''}" data-sub="${page}:${id}">${t}</button>`).join('')}</div>`; };

  const field = (id, t, v, ex = '', hint = '') => `<label class="ap-fld"><span>${t}</span><input id="${id}" class="ap-in" value="${E(v)}" ${ex}>${hint ? `<small class="ap-sub">${hint}</small>` : ''}</label>`;
  const setNum = (k, t, v, min, max, hint, step = 1) => `<label class="ap-fld"><span>${t}</span><input class="ap-in" type="number" data-set="${k}" data-num min="${min}" max="${max}" step="${step}" value="${E(v)}" style="max-width:160px"><small class="ap-sub">${hint}</small></label>`;

  const rp = (n) => 'Rp ' + Number(n || 0).toLocaleString('id-ID');
  const tgl = (id, on, t, d) => `<label style="display:flex;gap:12px;align-items:center;justify-content:space-between;padding:10px 0;border-top:1px solid var(--ap-border)"><span><b style="color:var(--ap-text-primary);font-size:13px">${t}</b><br><span class="ap-sub">${d}</span></span><span class="sw"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}><i></i></span></label>`;
  P.pvStatus = function (r) {
    const used = (this.pvUsed || {})[r[0].toUpperCase()] || 0, q = +r[3] || 0, u = r[4] || '';
    if (u && new Date(u + 'T23:59:59') < new Date()) return '<span class="bdg bad">kedaluwarsa</span> ' + used + 'x';
    if (q && used >= q) return '<span class="bdg warn">habis</span> ' + used + '/' + q;
    return '<span class="bdg ok">aktif</span> ' + used + 'x' + (q ? ' / ' + q : '');
  };
  P.payExtra = function () {
    const rows = [...document.querySelectorAll('#pay-tiers .pt-row')].map((r) => ({ min: Math.min(10, Math.max(2, +r.querySelector('.pt-min').value || 0)), price: Math.max(0, +r.querySelector('.pt-price').value || 0) })).filter((t) => t.min >= 2);
    return { pay_expiry_min: Math.min(60, Math.max(5, +(document.getElementById('pay-exp')?.value) || 15)), price_tiers: rows };
  };
  P.tierRow = function (m, pr) { return `<div class="pt-row ap-bar" style="margin:4px 0"><span class="ap-sub">Beli</span><input class="ap-in pt-min" type="number" min="2" max="10" value="${m}" style="width:70px"><span class="ap-sub">lembar atau lebih → Rp</span><input class="ap-in pt-price" type="number" min="0" value="${pr}" style="width:110px"><span class="ap-sub">per lembar</span><button class="ap-btn ghost" data-pt="del" style="padding:4px 10px">✕</button></div>`; };
  P.payPreview = function () {
    const box = document.getElementById('pay-prev'); if (!box) return;
    const v = (id) => +(document.getElementById(id)?.value) || 0, price = v('pay-price'), strike = v('pay-strike'), max = Math.min(10, Math.max(1, v('pay-max') || 10)), tiers = this.payExtra().price_tiers.sort((a, b) => a.min - b.min);
    const unit = (q) => tiers.reduce((u, t) => q >= t.min && t.price < u ? t.price : u, price);
    box.innerHTML = '<table class="ap-table"><tr><th>Lembar</th><th>Harga / lembar</th><th>Total bayar</th><th>Hemat</th></tr>' + Array.from({ length: max }, (_, k) => k + 1).map((q) => { const u = unit(q), hemat = (strike > u ? strike : price) * q - u * q; return `<tr><td>${q}</td><td>${rp(u)}${u < price ? ' <span class="bdg gold">paket</span>' : ''}</td><td><b style="color:var(--ap-text-primary)">${rp(u * q)}</b></td><td>${hemat > 0 ? rp(hemat) : '-'}</td></tr>`; }).join('') + '</table>' +
      `<div class="dlgprev" style="margin-top:12px"><b>🖨️ Cetak foto</b><div style="margin:6px 0">${strike > price ? '<s style="opacity:.5">' + rp(strike) + '</s> ' : ''}<b style="font-size:1.3rem">${rp(price)}</b> / lembar${tiers.length ? '<div style="font-size:.8rem;opacity:.8">' + tiers.map((t) => 'beli ' + t.min + '+ : ' + rp(t.price) + '/lembar').join(' · ') + '</div>' : ''}</div><span class="ap-sub">Seperti inilah tampilan di kios dan HP tamu</span></div>`;
  };
  P.fillEnv = async function () {
    const b = document.getElementById('pay-env'); if (!b) return;
    try {
      const j = await (await fetch('/api/pay.php?a=env')).json(), ok = (x, t, f) => x ? '<span class="bdg ok">' + t + '</span>' : '<span class="bdg bad">' + f + '</span>';
      b.innerHTML = `<div class="kv"><span>Mode</span>${j.production ? '<span class="bdg warn">PRODUKSI (uang sungguhan)</span>' : '<span class="bdg gold">SANDBOX (uji coba)</span>'}</div>
        <div class="kv"><span>Kunci server Midtrans</span>${ok(j.serverKey, 'terisi', 'BELUM diisi')}</div><div class="kv"><span>Kunci klien Midtrans</span>${ok(j.clientKey, 'terisi', 'BELUM diisi')}</div>
        <div class="kv"><span>Alamat publik</span><span>${E(j.base)} ${ok(j.https, 'HTTPS', 'bukan HTTPS: notifikasi otomatis nonaktif')}</span></div>
        <div class="kv"><span>URL notifikasi</span><span><code style="font-size:11px">${E(j.notify)}</code> <button class="ap-btn ghost" data-copy="${E(j.notify)}" style="padding:2px 10px">salin</button></span></div>`;
    } catch { b.textContent = 'status tidak bisa dimuat'; }
  };
  P.prLayoutPrev = function () {
    const v = document.getElementById('pr-layout')?.value || 'auto', g = { auto: [1, 1], single: [1, 1], tile2: [2, 1], tile3: [3, 1], tile4: [2, 2], tile6: [3, 2] }[v], box = document.getElementById('pr-prev'); if (!box) return;
    const A = (document.getElementById('pr-paper')?.value || 'A4').toUpperCase(), r = A.includes('A5') ? 0.71 : 1.414;
    box.innerHTML = `<div class="paper" style="grid-template-columns:repeat(${g[0]},1fr);height:${Math.round(120 * r)}px">${Array.from({ length: g[0] * g[1] }, () => '<i></i>').join('')}</div>`;
  };

  P.renderPrintTab = function () {
    const s = this.tabData.settings, sub = this.subOf('print'); let c = '';
    if (sub === 'bayar') c = `<div class="ap-card hero ${s.pay_enabled ? 'on' : ''}"><div><h3>💳 Cetak berbayar ${s.pay_enabled ? '<span class="bdg ok">AKTIF</span>' : '<span class="bdg">MATI</span>'}</h3><p class="ap-sub" style="max-width:640px">Bila aktif, tombol Cetak (kios dan remote HP) meminta jumlah lembar, kode voucher, lalu pembayaran Midtrans. Kertas dicetak otomatis setelah lunas (dicek ulang di server). Bila mati, cetak gratis seperti biasa.</p></div><span class="sw"><input type="checkbox" id="pay-on" ${s.pay_enabled ? 'checked' : ''}><i></i></span></div>
      <div class="ap-two"><div class="ap-card" id="pay-form"><h3>🏷️ Harga</h3><p class="ap-sub">Harga yang dibayar = harga per lembar (atau harga paket) dikurangi voucher.</p>
        <div class="ap-bar" style="align-items:start">${[['pay-price', 'Harga per lembar (Rp)', s.price_per_sheet || 0, 'dibayar tamu'], ['pay-strike', 'Harga coret (Rp, 0 = tanpa)', s.price_strike || 0, 'hanya tampilan'], ['pay-max', 'Maks lembar / pesanan', s.pay_max_qty || 10, '1 sampai 10'], ['pay-exp', 'Batas bayar (menit)', s.pay_expiry_min || 15, '5 sampai 60, lewat = batal']].map(([i, t, v, h]) => field(i, t, v, 'type="number" min="0" style="max-width:150px"', h)).join('')}</div>
        <h3 style="margin-top:14px">📦 Harga paket (bertingkat)</h3><p class="ap-sub">Makin banyak lembar, makin murah per lembar. Kosongkan bila tidak dipakai.</p>
        <div id="pay-tiers">${(s.price_tiers || []).map((t) => this.tierRow(t.min, t.price)).join('')}</div><button class="ap-btn ghost" data-pt="add" style="margin-top:6px">＋ Tambah paket</button><br>
        <button id="pay-save" class="ap-btn" style="margin-top:14px">💾 Simpan harga</button></div>
      <div class="ap-card"><h3>👁️ Pratinjau tamu</h3><p class="ap-sub">Hitungan langsung dari isian di samping (belum disimpan sampai klik Simpan).</p><div id="pay-prev" style="margin-top:8px"></div></div></div>
      <div class="ap-card"><h3>🔌 Koneksi Midtrans</h3><p class="ap-sub">Kunci disimpan di berkas rahasia server (.env), bukan di sini. Isi <b>URL notifikasi</b> di dashboard Midtrans (Settings, Payment, Notification URL) agar lunas terdeteksi otomatis walau layar kios ditutup.</p><div id="pay-env" style="margin-top:6px">memuat…</div></div>`;
    else if (sub === 'voucher') c = `<div class="ap-card"><div class="flex items-center justify-between mb-1" style="gap:8px;flex-wrap:wrap"><h3>🎟️ Voucher (tersimpan otomatis)</h3><div class="ap-bar" style="margin:0"><span class="ap-sub">Buat cepat:</span><button class="ap-btn ghost" data-pvp="free">🎁 Gratis 1x pakai</button><button class="ap-btn ghost" data-pvp="half">½ Diskon 50%</button><button class="ap-btn ghost" data-pvp="rp5">Rp Potong 5.000</button><button id="pv-add" class="ap-btn">＋ Voucher kosong</button></div></div>
        <p class="ap-sub">Jenis: <b>persen</b> atau <b>nominal</b>. Persen 100 = gratis tanpa Midtrans. Kuota 0 = tanpa batas. "Sampai" kosong = tanpa batas waktu. Ubah isian langsung di tabel; tersimpan sendiri.</p>
        <textarea id="pay-vouchers" style="display:none"></textarea><div id="pay-vtable" class="text-xs" style="overflow-x:auto;margin-top:8px"></div></div>`;
    else if (sub === 'pesanan') c = `<div class="ap-card"><div class="flex items-center justify-between mb-1"><h3>🧾 Pesanan & antrean cetak</h3><div class="ap-bar" style="margin:0"><button id="po-csv" class="ap-btn ghost">⬇ Ekspor CSV</button><button id="po-refresh" class="ap-btn ghost">↻ Segarkan</button></div></div>
        <p class="ap-sub">Pesanan lunas yang belum tercetak (printer mati/habis kertas) masuk antrean dan dicetak otomatis begitu printer siap. Segar otomatis tiap 30 detik.</p>
        <div id="pay-orders" style="margin-top:10px;color:var(--ap-text-secondary)">memuat…</div>
        <div class="ap-bar" id="po-bar" style="margin-top:14px"></div><div id="po-list" style="overflow-x:auto"></div></div>`;
    else c = `<div class="ap-two"><div class="ap-card"><h3>🖨️ Cetak otomatis</h3><p class="ap-sub">Kapan foto dikirim ke printer.</p>
        ${tgl('pr-auto', s.auto_print, 'Cetak otomatis', 'Setiap foto tersimpan langsung dicetak' + (s.pay_enabled ? ' (tidak jalan saat cetak berbayar aktif)' : ''))}${tgl('pr-btn', s.print_button !== false, 'Tombol Cetak di layar hasil', 'Tamu bisa menekan Cetak sendiri')}</div>
        <div class="ap-card"><h3>🖨️ Printer & kertas</h3><p class="ap-sub">Ukuran kertas harus sama dengan di pengaturan printer Windows.</p>
          <div class="ap-bar" style="align-items:end"><label class="ap-fld"><span>Printer</span><select id="pr-printer" class="ap-in" style="min-width:210px"><option value="${E(s.printer || '')}">${E(s.printer || '(bawaan Windows)')}</option></select></label><button id="pr-load" class="ap-btn ghost">Muat daftar printer</button></div>
          <div class="ap-bar">${field('pr-paper', 'Kertas', s.paper || 'A4', 'style="width:90px"')}${field('pr-copies', 'Salinan per foto', s.copies || 1, 'type="number" min="1" style="width:90px"')}</div><p class="ap-sub" id="pr-info"></p></div></div>
      <div class="ap-card"><h3>📐 Tata letak & mode cetak</h3><p class="ap-sub">Foto Sosmed 9:16 diulang supaya kertas penuh (A5 = 3 salinan kiri-tengah-kanan untuk dipotong).</p>
        <div style="display:flex;gap:24px;flex-wrap:wrap;align-items:start;margin-top:8px"><div id="pr-prev"></div><div class="ap-bar" style="align-items:start;flex:1">
          <label class="ap-fld"><span>Tata letak kertas</span><select id="pr-layout" class="ap-in">${[['auto', 'Otomatis (ikut rasio frame, paling penuh)'], ['single', '1 salinan per kertas'], ['tile2', '2 salinan kiri-kanan'], ['tile3', '3 salinan (strip A5)'], ['tile4', '4 salinan (2x2)'], ['tile6', '6 salinan (3x2)']].map(([v, t]) => `<option value="${v}" ${(s.print_layout || 'auto') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
          <label class="ap-fld"><span>Mode cetak</span><select id="pr-mode" class="ap-in">${[['color', 'Warna (kualitas biasa)'], ['vintage', 'Vintage (hitam putih)'], ['eco', 'Hemat (draft, tetap rapi)']].map(([v, t]) => `<option value="${v}" ${(s.print_mode || 'color') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label></div></div></div>
      <div><button id="pr-save" class="ap-btn">💾 Simpan pengaturan cetak</button></div>`;
    return `<div class="space-y-6">${this.subNav('print')}${c}</div>`;
  };

  // ── Pesanan (daftar, filter, harian, CSV) ──
  const OLAB = { pending: ['⏳ menunggu bayar', 'warn'], paid: ['💰 lunas, antre cetak', 'gold'], printing: ['🖨️ mencetak', 'gold'], printed: ['✅ tercetak', 'ok'], failed: ['✖ batal/kedaluwarsa', 'bad'] };
  P.loadOrders = async function () {
    const box = document.getElementById('pay-orders'); if (!box) return;
    try {
      const j = this._ord = await (await fetch('/api/pay.php?a=orders&lim=300')).json(), q = +j.sum.queue || 0, max = Math.max(1, ...j.daily.map((d) => +d.total));
      const card = (v, t) => `<div class="hm-c"><b style="font-size:20px">${v}</b><span>${t}</span></div>`;
      box.innerHTML = (q ? `<div class="mb-3 p-3 rounded-xl" style="background:rgba(242,199,124,.14);border:1px solid rgba(242,199,124,.4)"><b>${q} pesanan sudah lunas tapi belum tercetak</b> (printer mati atau bermasalah). Dicetak otomatis begitu printer siap. <button id="po-flush" class="ap-btn" style="margin-left:6px">🖨️ Cetak semua antrean</button></div>` : '') +
        `<div class="hm-grid">${card(rp(j.sum.today), 'Hari ini')}${card(rp(j.sum.allt), 'Total pendapatan')}${card(j.sum.n, 'Pesanan lunas')}${card(j.sum.sheets, 'Lembar tercetak/terjual')}${card(q, 'Antrean cetak')}</div>` +
        (j.daily.length ? '<table class="ap-table" style="margin-top:12px"><tr><th>7 hari terakhir</th><th>Pesanan</th><th>Lembar</th><th>Diskon</th><th>Pendapatan</th><th></th></tr>' + j.daily.map((d) => `<tr><td>${E(d.d)}</td><td>${d.n}</td><td>${d.sheets}</td><td>${rp(d.disc)}</td><td><b style="color:var(--ap-text-primary)">${rp(d.total)}</b></td><td style="width:30%"><div class="pbar"><i style="width:${Math.round(d.total / max * 100)}%"></i></div></td></tr>`).join('') + '</table>' : '');
      const bar = document.getElementById('po-bar'), f = (this._of ||= { st: 'all', q: '' }), cnt = j.counts || {};
      if (bar && !bar.dataset.ok) { bar.dataset.ok = 1; bar.innerHTML = `<input id="po-q" class="ap-in" placeholder="cari kode pesanan / voucher…" style="min-width:220px">${[['all', 'Semua'], ['paid', 'Antre'], ['printed', 'Tercetak'], ['pending', 'Menunggu'], ['failed', 'Batal']].map(([k, t]) => `<button class="ap-tab ${f.st === k ? 'on' : ''}" data-pof="${k}">${t} <i>${k === 'all' ? Object.values(cnt).reduce((a, b) => a + b, 0) : (cnt[k] || 0)}</i></button>`).join('')}`; }
      this.renderOrderRows();
    } catch { box.textContent = 'gagal memuat pesanan'; }
  };
  P.orderRowsFiltered = function () { const f = this._of || { st: 'all', q: '' }, q = (f.q || '').toLowerCase(); return ((this._ord || {}).orders || []).filter((o) => (f.st === 'all' || o.status === f.st || (f.st === 'paid' && o.status === 'printing')) && (!q || (o.order_id + ' ' + (o.voucher || '')).toLowerCase().includes(q))); };
  P.renderOrderRows = function () {
    const box = document.getElementById('po-list'); if (!box) return; const rows = this.orderRowsFiltered();
    box.innerHTML = rows.length ? '<table class="ap-table"><tr><th>Waktu</th><th>Pesanan</th><th>Lembar</th><th>Voucher</th><th>Diskon</th><th>Total</th><th>Status</th><th></th></tr>' + rows.map((o) => { const l = OLAB[o.status] || [o.status, '']; return `<tr><td>${E(o.created_at)}</td><td><code style="font-size:11px">${E(o.order_id)}</code></td><td>${o.qty}</td><td>${E(o.voucher || '-')}</td><td>${rp(o.discount)}</td><td>${rp(o.total)}</td><td><span class="bdg ${l[1]}">${l[0]}</span></td><td>${['paid', 'printed'].includes(o.status) ? `<button class="ap-btn ghost po-reprint" data-o="${E(o.order_id)}" style="padding:3px 10px">Cetak ulang</button>` : ''}</td></tr>`; }).join('') + '</table>' : '<p class="ap-sub" style="padding:18px;text-align:center">Tidak ada pesanan yang cocok.</p>';
  };
  P.exportOrders = function () {
    const r = this.orderRowsFiltered(), csv = ['waktu,pesanan,lembar,voucher,diskon,total,status'].concat(r.map((o) => [o.created_at, o.order_id, o.qty, o.voucher, o.discount, o.total, o.status].map((x) => '"' + String(x ?? '').replace(/"/g, '""') + '"').join(','))).join('\n');
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' })); a.download = 'pesanan-cetak-' + new Date().toISOString().slice(0, 10) + '.csv'; a.click();
  };

  // ── Halaman Foto ──
  const rel = (u) => { try { const x = new URL(u); return x.pathname + x.search; } catch { return u; } };
  P.ph = function () { return (this._ph ||= { q: '', range: 'all', wa: 'all', page: 1, per: 24, view: 'grid' }); };
  P.renderPhotosTab = function () {
    if (this.loading) return '<p class="text-sm animate-pulse" style="color:var(--ap-text-muted)">Memuat…</p>';
    const f = this.ph(), o = (v, cur, t) => `<option value="${v}" ${String(cur) === String(v) ? 'selected' : ''}>${t}</option>`;
    return `<div class="space-y-6"><div class="ap-card"><div class="ap-bar" style="margin-top:0"><input id="ph-q" class="ap-in" placeholder="cari nama, WhatsApp, kode, frame…" value="${E(f.q)}" style="min-width:240px">
      <select id="ph-range" class="ap-in">${o('all', f.range, 'Semua tanggal')}${o('today', f.range, 'Hari ini')}${o('7', f.range, '7 hari terakhir')}</select>
      <select id="ph-wa" class="ap-in">${o('all', f.wa, 'Semua')}${o('yes', f.wa, 'Ada nomor WhatsApp')}${o('no', f.wa, 'Tanpa WhatsApp')}</select>
      <select id="ph-per" class="ap-in">${[12, 24, 48, 96].map((n) => o(n, f.per, n + ' / halaman')).join('')}</select>
      <span class="ap-seg"><button class="${f.view === 'grid' ? 'on' : ''}" data-pview="grid">▦</button><button class="${f.view === 'list' ? 'on' : ''}" data-pview="list">☰</button></span><span class="ap-sub" id="ph-count"></span></div>
      <div id="ph-body"></div><div id="ph-pager" class="ap-pager"></div></div></div>`;
  };
  P.refreshPhotos = function () {
    const body = document.getElementById('ph-body'); if (!body) return;
    const f = this.ph(), all = this.tabData.photos || [], q = f.q.toLowerCase(), now = Date.now();
    const list = all.filter((p) => (!q || ((p.name || '') + ' ' + (p.whatsappNumber || '') + ' ' + (p.downloadCode || '') + ' ' + this.frameInfo(p.frameUsed || '').label).toLowerCase().includes(q)) && (f.wa === 'all' || (f.wa === 'yes') === !!p.whatsappNumber) && (f.range === 'all' || now - new Date(String(p.createdAt).replace(' ', 'T')).getTime() < (f.range === 'today' ? 86400000 : 7 * 86400000)));
    const pages = Math.max(1, Math.ceil(list.length / f.per)); f.page = Math.min(f.page, pages); const view = list.slice((f.page - 1) * f.per, f.page * f.per);
    document.getElementById('ph-count').textContent = list.length + ' dari ' + all.length + ' foto';
    const acts = (p) => `<a class="ap-btn ghost" href="${E(rel(p.imageUrl))}" target="_blank" style="text-decoration:none;padding:4px 9px" title="Lihat">🔍</a><a class="ap-btn ghost" href="${E(rel(p.downloadUrl || p.imageUrl))}" target="_blank" style="text-decoration:none;padding:4px 9px" title="Halaman unduh tamu">⬇</a><button class="ap-btn ghost ph-print" data-f="${E(rel(p.imageUrl).split('/').pop().split('?')[0])}" style="padding:4px 9px" title="Cetak">🖨</button>${p.whatsappNumber ? `<a class="ap-btn ghost" href="https://wa.me/${E(String(p.whatsappNumber).replace(/\D/g, ''))}" target="_blank" style="text-decoration:none;padding:4px 9px" title="Buka WhatsApp">💬</a>` : ''}<button class="btn-delete ap-btn danger" data-id="${E(p.id)}" style="padding:4px 9px" title="Hapus">🗑</button>`;
    if (!view.length) body.innerHTML = '<p class="ap-sub" style="padding:30px;text-align:center">' + (all.length ? 'Tidak ada foto yang cocok.' : '📭 Belum ada foto.') + '</p>';
    else if (f.view === 'list') body.innerHTML = '<table class="ap-table"><tr><th></th><th>Waktu</th><th>Nama</th><th>WhatsApp</th><th>Frame</th><th>Kode</th><th></th></tr>' + view.map((p) => `<tr><td><img src="${E(rel(p.imageUrl))}" loading="lazy" style="height:56px;width:38px;object-fit:cover;border-radius:4px"></td><td>${E(this.formatDate(p.createdAt))}</td><td>${E(p.name || '-')}</td><td>${E(p.whatsappNumber || '-')}</td><td>${E(this.frameInfo(p.frameUsed || '').label)}</td><td><code style="font-size:11px">${E(p.downloadCode || '')}</code></td><td style="white-space:nowrap">${acts(p)}</td></tr>`).join('') + '</table>';
    else body.innerHTML = '<div class="pgrid">' + view.map((p) => `<div class="pcard"><img src="${E(rel(p.imageUrl))}" loading="lazy" onerror="this.style.opacity=.2"><div class="fbody"><b>${E(p.name || 'Tanpa nama')}</b><span class="ap-sub">${E(this.formatDate(p.createdAt))}</span><span class="ap-sub">${p.whatsappNumber ? '📱 ' + E(p.whatsappNumber) : 'tanpa WhatsApp'}</span><span class="ap-sub" title="${E(p.frameUsed || '')}" style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${E(this.frameInfo(p.frameUsed || '').label)}</span><div class="frow" style="flex-wrap:wrap;justify-content:flex-start">${acts(p)}</div></div></div>`).join('') + '</div>';
    const pg = (n, t, dis, on) => `<button class="ap-btn ${on ? '' : 'ghost'}" data-ppage="${n}" ${dis ? 'disabled' : ''}>${t}</button>`;
    document.getElementById('ph-pager').innerHTML = pages > 1 ? pg(f.page - 1, '‹', f.page === 1) + `<span class="ap-sub">Halaman ${f.page}/${pages}</span>` + pg(f.page + 1, '›', f.page === pages) : '';
  };

  // ── Kop halaman ──
  const HEAD = { home: ['🏠', 'Beranda', 'Ringkasan hari ini dan hal yang perlu diperhatikan'], photos: ['🖼️', 'Foto', 'Semua foto yang diambil tamu: cari, unduh, cetak ulang, hapus'], frames: ['🎞️', 'Frame', 'Galeri bingkai: atur yang tayang di kios, edit lewat Studio, upload'], print: ['🖨️', 'Cetak & Bayar', 'Harga, voucher, pesanan, antrean, dan printer'], settings: ['⚙️', 'Pengaturan', 'Brand, warna, layar awal, kamera, kontrol tangan, cadangan'] };
  P.renderKpi = function () { const k = document.getElementById('admin-kpi'); if (k) k.innerHTML = ''; }; // ringkasan hanya di Beranda
  P.pageHead = function () { const h = HEAD[this.currentTab]; const m = document.getElementById('admin-main'); if (h && m && !m.querySelector('.ph')) m.insertAdjacentHTML('afterbegin', `<div class="ph"><span>${h[0]}</span><div><h2>${h[1]}</h2><p>${h[2]}</p></div></div>`); };

  // ── Halaman Pengaturan ────────────────────────────────
  P.renderSettingsTab = function () {
    const s = this.tabData.settings, sub = this.subOf('settings'), A = this.renderAppearanceTab();
    let c = '';
    if (sub === 'brand') c = A.brand;
    else if (sub === 'warna') c = A.colors;
    else if (sub === 'ikon') c = A.favicon;
    else if (sub === 'sistem') c = this.renderSystemCard();
    else if (sub === 'awal') c = this.renderWelcomeTab();
    else if (sub === 'kamera') c = `<div class="ap-card set-card"><h3>📷 Kamera & Sesi</h3><p class="ap-sub">Atur ritme sesi foto dan kapan kios kembali sendiri ke layar awal. Berlaku di kios setelah halaman kios dimuat ulang.</p>
        <div class="ap-bar" style="align-items:start">${setNum('countdown_sec', 'Hitung mundur sebelum foto (detik)', s.countdown_sec || 3, 1, 10, '1 sampai 10, bawaan 3')}${setNum('pose_gap_sec', 'Jeda ganti pose antar foto (detik)', s.pose_gap_sec || 3, 1, 10, '1 sampai 10, bawaan 3')}
        ${setNum('idle_share_sec', 'Kembali ke awal bila layar hasil diam (detik)', s.idle_share_sec || 90, 20, 900, '20 sampai 900, bawaan 90')}${setNum('idle_success_sec', 'Kembali ke awal setelah sukses terkirim (detik)', s.idle_success_sec || 30, 10, 600, '10 sampai 600, bawaan 30')}</div>
        <button class="ap-btn set-save" style="margin-top:12px">💾 Simpan</button></div>`;
    else c = `<div class="ap-card set-card"><h3>🖐️ Kontrol Sensor Tangan (TV tanpa layar sentuh)</h3><p class="ap-sub">Tamu menggerakkan kursor dengan ujung telunjuk. Memakai kamera kios yang sama (tanpa kamera kedua) dan pustaka lokal, jalan offline. Bila mati, kios persis seperti biasa. Muat ulang halaman kios setelah mengubah.</p>
        <label class="ap-sub" style="display:block;margin:10px 0"><input type="checkbox" data-set="hand_control" ${s.hand_control ? 'checked' : ''}> <b>aktifkan kontrol tangan</b></label>
        ${setNum('hand_dwell_ms', 'Lama menahan telunjuk untuk klik (ms)', s.hand_dwell_ms || 1100, 500, 3000, '500 = cepat tapi mudah salah klik, 3000 = lambat dan aman; bawaan 1100', 100)}
        <table class="ap-table" style="margin-top:12px"><tr><th>Gerakan</th><th>Fungsi</th></tr><tr><td>☝️ Telunjuk diam di tombol</td><td>Klik (setelah lama tahan di atas)</td></tr><tr><td>🤏 Cubit jempol + telunjuk</td><td>Klik langsung</td></tr><tr><td>🖐️ Sapu telapak kiri/kanan</td><td>Geser pilihan frame</td></tr><tr><td>✊ Kepalan 1 detik</td><td>Kembali</td></tr></table>
        <p class="ap-sub" style="margin-top:8px">Uji tanpa kamera: buka <a href="/?handsim=1" target="_blank" style="color:var(--ap-purple)">kios mode simulasi</a>.</p>
        <button class="ap-btn set-save" style="margin-top:12px">💾 Simpan</button></div>`;
    return `<div class="space-y-6">${this.subNav('settings')}${c}</div>`;
  };

  P.saveSettingCard = async function (card) {
    const v = {};
    card.querySelectorAll('[data-set]').forEach((el) => {
      if (el.type === 'checkbox') v[el.dataset.set] = el.checked;
      else if (el.hasAttribute('data-num')) v[el.dataset.set] = Math.min(+el.max, Math.max(+el.min, +el.value || +el.min));
      else v[el.dataset.set] = el.value.trim();
    });
    await this.saveSettings({ ...this.tabData.settings, ...v });
  };

  // ── Event ─────────────────────────────────────────────
  let timer;
  P.bindPages = function () {
    const f = () => this.fv(), re = () => { f().page = 1; this.refreshGallery(); };
    document.addEventListener('input', (e) => {
      if (e.target.closest('#pay-form')) this.payPreview();
      if (e.target.id === 'ph-q') { clearTimeout(timer); timer = setTimeout(() => { this.ph().q = e.target.value; this.ph().page = 1; this.refreshPhotos(); }, 200); }
      if (e.target.id === 'po-q') { (this._of ||= { st: 'all', q: '' }).q = e.target.value; this.renderOrderRows(); }
      if (e.target.id === 'pr-paper') this.prLayoutPrev(); if (e.target.id === 'fq-q') { clearTimeout(timer); timer = setTimeout(() => { f().q = e.target.value; re(); }, 200); } });
    document.addEventListener('change', async (e) => {
      const t = e.target, k = t.dataset.k;
      if (t.id === 'pr-layout') this.prLayoutPrev();
      if (['ph-range', 'ph-wa', 'ph-per'].includes(t.id)) { const f = this.ph(); f[t.id.slice(3)] = t.id === 'ph-per' ? +t.value : t.value; f.page = 1; this.refreshPhotos(); }
      if (['fq-foto', 'fq-size', 'fq-style', 'fq-brand', 'fq-event'].includes(t.id)) { f()[t.id.slice(3)] = t.value; re(); }
      else if (t.id === 'fq-sort') { f().sort = t.value; re(); }
      else if (t.id === 'fq-group') { f().group = t.value; re(); }
      else if (t.id === 'fq-per') { f().per = +t.value; re(); }
      else if (t.id === 'fq-max') { this.markFrameDirty(); this.fgMatrix(); }
      else if (t.classList.contains('fg-on')) { t.checked ? this.enabledSet().add(k) : this.enabledSet().delete(k); document.getElementById('fq-n').textContent = this.enabledSet().size; this.markFrameDirty(); if (f().tab !== 'all') this.refreshGallery(); }
      else if (t.classList.contains('fg-sel')) { t.checked ? f().sel.add(k) : f().sel.delete(k); this.refreshGallery(); }
      else if (t.id === 'fg-selall') { this.frameKeysFiltered().slice((f().page - 1) * f().per, f().page * f().per).forEach((x) => t.checked ? f().sel.add(x) : f().sel.delete(x)); this.refreshGallery(); }
      else if (t.id === 'sys-file' && t.files[0]) { try { const o = JSON.parse(await t.files[0].text()); ['available_frames', 'frame_meta', 'base_url'].forEach((k) => delete o[k]); if (confirm('Pulihkan ' + Object.keys(o).length + ' pengaturan dari berkas? Pengaturan sekarang akan tertimpa.')) await this.saveSettings({ ...this.tabData.settings, ...o }); } catch { window.showToast('Berkas tidak valid', 'error'); } t.value = ''; }
      else if (t.id === 'fe-file' && t.files[0]) { await this.replaceFrameImage(t.files[0]); t.value = ''; }
    });
    document.addEventListener('click', async (e) => {
      const t = e.target, b = t.closest('button'); if (!b) { if (t.id === 'fe-modal') t.style.display = 'none'; return; }
      const d = b.dataset;
      if (d.pt === 'add') { document.getElementById('pay-tiers').insertAdjacentHTML('beforeend', this.tierRow(3, Math.round((+document.getElementById('pay-price').value || 0) * 0.8))); this.payPreview(); return; }
      if (d.pt === 'del') { b.closest('.pt-row').remove(); this.payPreview(); return; }
      if (d.pvp) { const r = () => Array.from({ length: 6 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.random() * 32 | 0]).join(''), L = { free: 'FREE-' + r() + '|persen|100|1|', half: 'HEMAT50-' + r() + '|persen|50|0|', rp5: 'POTONG5K-' + r() + '|nominal|5000|0|' }[d.pvp], ta = document.getElementById('pay-vouchers'); ta.value = (ta.value ? ta.value + '\n' : '') + L; await fetch('/api/pay.php?a=vouchers', { method: 'POST', body: JSON.stringify({ text: ta.value }) }); this.renderVouchers(); window.showToast('Voucher ' + L.split('|')[0] + ' dibuat', 'success'); return; }
      if (d.pof) { (this._of ||= { st: 'all', q: '' }).st = d.pof; document.querySelectorAll('[data-pof]').forEach((x) => x.classList.toggle('on', x.dataset.pof === d.pof)); this.renderOrderRows(); return; }
      if (b.id === 'po-csv') { this.exportOrders(); return; }
      if (d.pview) { this.ph().view = d.pview; this.render(); return; }
      if (d.ppage) { this.ph().page = +d.ppage; this.refreshPhotos(); return; }
      if (b.classList.contains('ph-print')) { b.disabled = true; try { const j = await (await fetch('/api/print.php', { method: 'POST', body: JSON.stringify({ file: d.f }) })).json(); window.showToast(j.ok ? 'Dikirim ke printer' : (j.msg || j.error || 'Gagal mencetak'), j.ok ? 'success' : 'error'); } catch { window.showToast('Gagal mencetak', 'error'); } b.disabled = false; return; }
      if (d.ft) { f().tab = d.ft; f().page = 1; this.render(); }
      else if (d.sub) { const [pg, id] = d.sub.split(':'); (this._sub ||= {})[pg] = id; this.render(); }
      else if (d.grp) { const act = this.tabData.settings.active_frame; this.frameKeysFiltered().filter((k) => this.frameInfo(k)[f().group] === d.g).forEach((k) => d.grp === 'sel' ? f().sel.add(k) : d.grp === 'on' ? this.enabledSet().add(k) : k !== act && this.enabledSet().delete(k)); if (d.grp !== 'sel') this.markFrameDirty(); this.refreshGallery(); }
      else if (d.go) { const [pg, sb] = d.go.split(':'); if (sb) (this._sub ||= {})[pg] = sb; document.querySelector('.tab-btn[data-tab=' + pg + ']')?.click(); }
      else if (d.copy) { navigator.clipboard?.writeText(d.copy); window.showToast('Tautan disalin', 'success'); }
      else if (b.id === 'sys-export') { const o = { ...this.tabData.settings }; ['available_frames', 'frame_meta', 'base_url'].forEach((k) => delete o[k]); const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([JSON.stringify(o, null, 2)], { type: 'application/json' })); a.download = 'photobooth-pengaturan-' + new Date().toISOString().slice(0, 10) + '.json'; a.click(); }
      else if (d.fview) { f().view = d.fview; this.render(); }
      else if (d.fpage) { f().page = +d.fpage; this.refreshGallery(); document.getElementById('fg-count')?.scrollIntoView({ block: 'start', behavior: 'smooth' }); }
      else if (b.id === 'fq-reset') { Object.assign(f(), { q: '', foto: '', size: '', style: '', brand: '', event: '', page: 1 }); this.render(); }
      else if (b.id === 'fg-selflt') { this.frameKeysFiltered().forEach((k) => f().sel.add(k)); this.refreshGallery(); }
      else if (d.bulk) {
        const act = this.tabData.settings.active_frame, sel = [...f().sel], flt = this.frameKeysFiltered();
        if (d.bulk === 'clr') f().sel.clear();
        else if (d.bulk === 'info') { this.openBulkInfo(sel); return; }
        else if (d.bulk === 'del') { await this.deleteFrames(sel.filter((k) => k !== act)); return; }
        else { const ks = d.bulk.endsWith('flt') ? flt : sel, on = d.bulk.startsWith('on'); ks.forEach((k) => on ? this.enabledSet().add(k) : k !== act && this.enabledSet().delete(k)); this.markFrameDirty(); }
        this.refreshGallery();
      } else if (d.k && b.classList.contains('fe-open')) this.openFrameEditor(d.k);
      else if (d.fe) await this.frameEditAction(d.fe);
      else if (b.classList.contains('set-save')) await this.saveSettingCard(b.closest('.set-card'));
    });
  };

  window.addEventListener('message', async (e) => {
    if (e.origin !== location.origin || !e.data || e.data.type !== 'studio-saved') return;
    const box = document.getElementById('fe-modal'), app = window.adminApp; if (box) { box.style.display = 'none'; box.innerHTML = ''; }
    await app.loadSettings(); app.fEnabled = null; const st = app.tabData.settings; if (st.enabled_frames?.length && !st.enabled_frames.includes(e.data.key)) await app.saveSettings({ ...st, enabled_frames: [...st.enabled_frames, e.data.key] }); else app.render(); window.showToast('Frame disimpan dari Studio', 'success');
  });

  const _render = P.render;
  P.render = function () {
    const main = document.getElementById('admin-main'); if (!main) return;
    if (this.currentTab === 'home') { main.innerHTML = this.renderHomeTab(); this.renderKpi(); this.fillHome(); this.pageHead(); return; }
    if (this.currentTab === 'print') { main.innerHTML = this.renderPrintTab(); { const u = this.subOf('print'); if (u === 'voucher') this.loadVouchers(); else if (u === 'pesanan') this.loadOrders(); else if (u === 'bayar') { this.payPreview(); this.fillEnv(); } else if (u === 'printer') { this.prLayoutPrev(); } } this.renderKpi(); this.pageHead(); return; }
    if (this.currentTab === 'settings') { main.innerHTML = this.renderSettingsTab(); if (this.subOf('settings') === 'awal') this.loadKiosks(); this.renderKpi(); this.pageHead(); return; }
    _render.call(this);
    if (this.currentTab === 'frames') this.afterFramesRender();
    if (this.currentTab === 'photos') this.refreshPhotos();
    this.pageHead();
  };
})();
