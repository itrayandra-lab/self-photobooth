const $ = id => document.getElementById(id);
const WEB = location.pathname.startsWith('/studio'); // dibuka dari photobooth-php: simpan langsung jadi frame kios
window.WIN_OVR = null; // jendela foto bebas (pecahan), diisi editor
const QS = new URLSearchParams(location.search), EDIT = WEB ? (QS.get('edit') || '') : '', EMBED = WEB && QS.has('embed'); // ?edit=<kunci frame>: buka frame kios untuk diedit; ?embed=1: tampil sebagai popup di admin
if (EMBED) document.body.classList.add('embed');
let ILL = {}, cur = null;
window.FRAME = { img: null, layout: 'tiga', ink: '#ffffff' };
const today = () => new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const short = () => new Date().toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' });
const sub = (t, v) => t.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');

function opts(el, obj, f) { Object.entries(obj).forEach(([k, v]) => el.add(new Option(f(v), k))); }
function fieldsFrom(ev, br) { // isi otomatis semua kolom teks dari acara + merek
  const E = EVENTS[ev], B = BRANDS[br], v = { nama: $('f-nama').value || 'Raka', umur: $('f-umur').value || '21', merek: B.label && br !== 'none' ? B.label.toUpperCase() : 'KAMI', fakta: br !== 'none' ? B.fact : 'Setiap detail dipersiapkan dengan teliti oleh seluruh tim agar hari ini berjalan sempurna.' };
  const set = (id, t) => { $(id).value = sub(t, v).replace(/^ · /, '').replace(/^· /, ''); };
  set('f-mast', br !== 'none' ? B.mast : E.mast); set('f-head', E.head); set('f-sub', E.sub); E.caps.forEach((c, i) => set('f-cap' + i, c));
  set('f-motto', br !== 'none' ? B.motto : E.motto); set('f-footer', br !== 'none' ? (B.footer + ' · ' + sub(E.footer, v).replace(/^.* · /, '')) : sub(E.footer, v).replace(/^ · /, ''));
  set('f-art', E.art.map(a => sub(a, v)).join('\n\n')); if (br !== 'none') $('f-place').value = B.place; syncNameRow();
}
function syncNameRow() { // Nama/Umur hanya relevan bagi acara yang teksnya memakai {nama}/{umur}; selain itu disembunyikan supaya tidak menyesatkan
  const raw = JSON.stringify(EVENTS[$('s-event').value] || {}) + JSON.stringify(BRANDS[$('s-brand').value] || {}), n = raw.includes('{nama}'), u = raw.includes('{umur}');
  $('f-nama').parentElement.parentElement.style.display = n || u ? '' : 'none'; $('f-nama').parentElement.style.display = n ? '' : 'none'; $('f-umur').parentElement.style.display = u ? '' : 'none';
}
function readD() {
  const ev = $('s-event').value, br = $('s-brand').value, B = BRANDS[br], E = EVENTS[ev], g = id => $(id).value.trim();
  return { mast: g('f-mast'), head: g('f-head'), sub: g('f-sub'), caps: [g('f-cap0'), g('f-cap1'), g('f-cap2')], art: [...g('f-art').split(/\n\s*\n/), ...FILLER], motto: g('f-motto'), footer: g('f-footer'), edition: g('f-ed'), date: g('f-date'), dateShort: g('f-date'), place: g('f-place'), price: 'HARGA: SENYUM',
    eventLabel: (br !== 'none' ? B.label + ' ' : '') + E.label, illusKey: E.illus, pal: br !== 'none' ? B.pal : E.pal, mastFace: br !== 'none' ? B.mastFace : null };
}
function palFor(D) { return { ...PALETTES[D.pal], mastFace: D.mastFace || 'cas' }; }
async function loadIll(key) { if (!ILL[key]) { ILL[key] = null; if (ILL_LIST.includes('illus-' + key)) ILL[key] = await new Promise(r => { const i = new Image(); i.onload = () => r(i); i.onerror = () => r(null); i.src = `assets/illus/illus-${key}.png`; }); } return ILL[key]; }
let ILL_LIST = [];

async function build(fmt, style, D) { const t = buildTemplate(fmt, style, D, palFor(D), await loadIll(D.illusKey)); t.meta = { fmt, style }; return t; }
let busy = false;
async function preview() {
  if (busy) return; busy = true; try {
    $('status').textContent = 'menggambar…'; await new Promise(r => setTimeout(r, 20));
    const D = readD(), t = await build($('s-format').value, $('s-style').value, D); cur = { t, D };
    const pv = previewCanvas(t, 1100), box = $('pv'); box.width = pv.width; box.height = pv.height; box.getContext('2d').drawImage(pv, 0, 0);
    $('status').textContent = `${t.canvas.width}×${t.canvas.height} px · ${t.wins.length} jendela foto`; overlay();
  } catch (e) { $('status').textContent = 'gagal: ' + e.message; console.error(e); } finally { busy = false; }
}
const b64 = blob => new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result.split(',')[1]); f.readAsDataURL(blob); });
const toBlob = cv => new Promise(r => cv.toBlob(r, 'image/png'));
const slug = t => t.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const FIELDS = ['f-nama', 'f-umur', 'f-date', 'f-place', 'f-ed', 'f-mast', 'f-head', 'f-sub', 'f-cap0', 'f-cap1', 'f-cap2', 'f-motto', 'f-footer', 'f-art'];
function designNow() { const f = {}; FIELDS.forEach(id => f[id] = $(id).value); return { fmt: $('s-format').value, count: +$('s-count').value, style: $('s-style').value, event: $('s-event').value, brand: $('s-brand').value, f, win: WIN_OVR }; }
async function saveWeb(t, forceKey) { // kirim ke photobooth: kunci = gaya__merek__acara[__rasio] (dibaca galeri admin)
  const br = $('s-brand').value, fx = { kiosa5: 'a4a5', kiosstrip: 'strip', kios4x6: '4x6' }[t.meta.fmt] || '', ev = $('s-event').value;
  const nf = window.WANT_COUNT && window.WANT_COUNT !== 3 ? '-' + WANT_COUNT + 'foto' : '', key = [slug(STYLES[t.meta.style].label), br === 'none' ? 'umum' : slug(BRANDS[br].label), slug(EVENTS[ev].label) + nf + (WIN_OVR ? '-edit' : '')].join('__') + (fx ? '__' + fx : '');
  const useKey = forceKey || key, fd = new FormData(); fd.append('frame', await toBlob(t.canvas), useKey + '.png'); fd.append('name', useKey); fd.append('n', t.wins.length);
  fd.append('design', JSON.stringify(designNow())); fd.append('ms', STYLES[t.meta.style].label); fd.append('mb', br === 'none' ? 'Umum' : BRANDS[br].label); fd.append('me', EVENTS[ev].label);
  const r = await fetch('/api/upload-frame.php', { method: 'POST', body: fd }), j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || r.status);
  if (EMBED) parent.postMessage({ type: 'studio-saved', key: useKey }, location.origin);
  return { name: useKey, zip: 'tayang di kios (galeri frame admin)' };
}
// ---- editor jendela foto: seret = pindah, sudut kanan-bawah = ubah ukuran (hanya frame satu sel) ----
function overlay() {
  const ov = $('ov'); ov.replaceChildren(); if (!$('ed-on').checked || !cur || !cur.t.single || cur.t.meta.style === 'polaroid') { // polaroid miring: belum bisa diatur bebas
    ov.style.display = 'none'; return; }
  ov.style.display = 'block'; const F = cur.t.canvas;
  cur.t.wins.forEach((w, i) => {
    const d = document.createElement('div'), h = document.createElement('div'), pc = (v, T) => (v / T * 100) + '%';
    d.style.cssText = `position:absolute;left:${pc(w.x, F.width)};top:${pc(w.y, F.height)};width:${pc(w.w, F.width)};height:${pc(w.h, F.height)};border:2px dashed #ffb703;background:rgba(255,183,3,.18);cursor:move;touch-action:none;color:#ffb703;font:700 16px system-ui;display:flex;align-items:center;justify-content:center`;
    d.textContent = i + 1; h.style.cssText = 'position:absolute;right:-2px;bottom:-2px;width:18px;height:18px;background:#ffb703;cursor:nwse-resize'; d.append(h); ov.append(d);
    d.onpointerdown = e => {
      e.preventDefault(); const rs = e.target === h, r = ov.getBoundingClientRect(), s = { x: e.clientX, y: e.clientY, l: d.offsetLeft, t: d.offsetTop, w: d.offsetWidth, h: d.offsetHeight };
      d.setPointerCapture(e.pointerId);
      d.onpointermove = m => { const dx = m.clientX - s.x, dy = m.clientY - s.y;
        if (rs) { d.style.width = Math.max(30, Math.min(s.w + dx, r.width - s.l)) + 'px'; d.style.height = Math.max(30, Math.min(s.h + dy, r.height - s.t)) + 'px'; }
        else { d.style.left = Math.max(0, Math.min(s.l + dx, r.width - s.w)) + 'px'; d.style.top = Math.max(0, Math.min(s.t + dy, r.height - s.h)) + 'px'; } };
      d.onpointerup = () => { d.onpointermove = d.onpointerup = null; WIN_OVR = WIN_OVR || cur.t.wins.map(q => ({ x: q.x / F.width, y: q.y / F.height, w: q.w / F.width, h: q.h / F.height }));
        WIN_OVR[i] = { x: d.offsetLeft / r.width, y: d.offsetTop / r.height, w: d.offsetWidth / r.width, h: d.offsetHeight / r.height }; preview(); };
    };
  });
}
async function saveT(t, forceKey) {
  if (WEB) return saveWeb(t, forceKey);
  const name = t.xml.match(/Template Name="([^"]+)"/)[1].replace(/&amp;/g, '&');
  const files = { [name + ' Frame.png']: await b64(await toBlob(t.canvas)), 'preview.png': await b64(await toBlob(previewCanvas(t, 900))), 'template.xml': btoa(unescape(encodeURIComponent(t.xml))) };
  const r = await fetch('/api/save', { method: 'POST', body: JSON.stringify({ name, files }) }), j = await r.json(); if (!r.ok) throw new Error(j.error); return { name, zip: j.zip };
}
async function saveOne(asNew) { if (!cur) await preview(); try { const r = await saveT(cur.t, EDIT && !asNew ? EDIT : ''); log(`✔ ${r.name} → ${r.zip}`); lib(); } catch (e) { log('✘ ' + e.message); } }
const checked = n => [...document.querySelectorAll(`input[name=${n}]:checked`)].map(e => e.value);
function updCount() { $('count').textContent = checked('bf').length * checked('bs').length * checked('be').length * checked('bc').length + ' template'; }
async function saveBatch() {
  const fs = checked('bf'), ss = checked('bs'), es = checked('be'), cs = checked('bc'), br = $('s-brand').value, total = fs.length * ss.length * es.length * cs.length; let n = 0;
  if (!total) return log('pilih minimal satu format, gaya, dan acara');
  for (const ev of es) { $('s-event').value = ev; fieldsFrom(ev, br); const D = readD(); for (const st of ss) for (const f of fs) for (const cn of cs) { window.WANT_COUNT = +cn; WIN_OVR = null;
    $('status').textContent = `membuat ${++n}/${total}…`; await new Promise(r => { const c = new MessageChannel(); c.port1.onmessage = r; c.port2.postMessage(0); }); try { const r = await saveT(await build(f, st, D)); log(`✔ ${n}/${total} ${r.name}`); } catch (e) { log(`✘ ${ev}/${st}/${f}: ${e.message}`); } } }
  $('status').textContent = 'selesai'; lib(); preview();
}
async function lib() { const l = await (await fetch('/api/library')).json(); $('libn').textContent = '(' + l.length + ')'; const box = $('lib'); box.replaceChildren(); l.forEach(n => { const d = document.createElement('div'), i = document.createElement('img'), t = document.createElement('div'); i.src = '/out/' + encodeURIComponent(n) + '/preview.png'; i.loading = 'lazy'; i.style.cssText = 'width:100%;border-radius:4px'; t.textContent = n.replace(/^Vixv /, ''); t.style.cssText = 'font-size:10px;color:#8a93a3'; d.append(i, t); box.append(d); }); }
const log = t => { const l = $('log'); l.textContent = t + '\n' + l.textContent; };

(async () => {
  ILL_LIST = (await (await fetch(WEB ? 'api/illus.php' : 'api/illus')).json());
  opts($('s-format'), WEB ? Object.fromEntries(Object.entries(FORMATS).filter(([, v]) => v.kios)) : FORMATS, v => v.label); opts($('s-style'), STYLES, v => v.label + ' — ' + v.desc); opts($('s-event'), EVENTS, v => v.label); opts($('s-brand'), BRANDS, v => v.label);
  Object.entries(FORMATS).forEach(([k, v]) => $('bfs').insertAdjacentHTML('beforeend', `<label><input type=checkbox name=bf value=${k} ${['a4', 'a5', 'a5x3'].includes(k) ? 'checked' : ''}> ${v.label}</label>`));
  Object.entries(STYLES).forEach(([k, v]) => $('bss').insertAdjacentHTML('beforeend', `<label><input type=checkbox name=bs value=${k} ${k.startsWith('koran') ? 'checked' : ''}> ${v.label}</label>`));
  Object.entries(EVENTS).forEach(([k, v]) => $('bes').insertAdjacentHTML('beforeend', `<label><input type=checkbox name=be value=${k} checked> ${v.label}</label>`));
  $('f-date').value = short(); $('f-place').value = 'Bandung'; $('f-ed').value = 'VOL. I · NO. 1'; $('f-nama').value = 'Raka'; $('f-umur').value = '21';
  fieldsFrom('ulang-tahun', 'none'); $('s-style').value = 'koran-klasik'; $('s-format').value = WEB ? 'kiosa5' : 'a4';
  ['s-event', 's-brand'].forEach(id => $(id).onchange = () => { fieldsFrom($('s-event').value, $('s-brand').value); preview(); });
  ['f-nama', 'f-umur'].forEach(id => $(id).onchange = () => { fieldsFrom($('s-event').value, $('s-brand').value); preview(); });
  ['s-format', 's-style', 's-count'].forEach(id => $(id).onchange = () => { WIN_OVR = null; window.WANT_COUNT = +$('s-count').value; preview(); }); document.querySelectorAll('.txt').forEach(e => e.onchange = preview);
  document.querySelectorAll('input[type=checkbox]').forEach(e => e.onchange = updCount); updCount();
  if (!WEB) lib(); $('ed-on').onchange = overlay; $('ed-reset').onclick = () => { WIN_OVR = null; preview(); }; $('b-prev').onclick = preview; $('b-save').onclick = () => saveOne(false); $('b-savenew').onclick = () => saveOne(true); $('b-batch').onclick = saveBatch; await document.fonts.ready;
  if (EDIT) await loadEdit();
  preview();
})();
async function loadEdit() { // isi studio dari desain tersimpan; frame lama tanpa desain: tebak dari kunci (gaya__merek__acara[__rasio]) dan isi teks bawaan
  $('b-save').textContent = 'Simpan perubahan'; $('b-savenew').style.display = '';
  const by = (obj, sl, f) => Object.keys(obj).find(k => slug(f(obj[k])) === sl);
  let d = null; try { d = (await (await fetch('/api/frame-edit.php?frame_key=' + encodeURIComponent(EDIT))).json()).design; } catch {}
  if (!d) {
    const P = EDIT.split('__'), ev = (P[2] || '').replace(/-(\d)foto$/, '').replace(/-edit$/, ''), n = (P[2] || '').match(/-(\d)foto/);
    d = { fmt: { a4a5: 'kiosa5', strip: 'kiosstrip', '4x6': 'kios4x6' }[P[3]] || 'kios', count: n ? +n[1] : 3, style: by(STYLES, P[0], v => v.label), event: by(EVENTS, ev, v => v.label), brand: P[1] === 'umum' ? 'none' : by(BRANDS, P[1], v => v.label) };
    $('status').textContent = 'frame ini dibuat sebelum desain disimpan: teks diisi bawaan acara, ubah sesukamu lalu Simpan perubahan';
  }
  if (d.fmt && $('s-format').querySelector('option[value=' + d.fmt + ']')) $('s-format').value = d.fmt;
  $('s-count').value = d.count || 3; window.WANT_COUNT = +$('s-count').value;
  if (d.style && STYLES[d.style]) $('s-style').value = d.style;
  if (d.brand && BRANDS[d.brand]) $('s-brand').value = d.brand;
  if (d.event && EVENTS[d.event]) $('s-event').value = d.event;
  if (d.f) FIELDS.forEach(id => { if (d.f[id] != null) $(id).value = d.f[id]; }); else fieldsFrom($('s-event').value, $('s-brand').value);
  syncNameRow(); WIN_OVR = d.win || null; if (WIN_OVR) $('ed-on').checked = true;
}
