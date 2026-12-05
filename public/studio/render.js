// Penggambar bingkai. Tiap gaya: fn(c, w, h, D, P, K) menggambar di sel (0,0,w,h) dan mengembalikan jendela foto [{x,y,w,h,n,rot}].
// Bagian foto dibolongi (transparan); LumaBooth menaruh foto di bawah gambar ini.
const FF = { cas: '"Adobe Caslon Pro"', gar: '"Adobe Garamond Pro"', min: '"Minion Pro"', beb: '"Bebas Neue"', traj: '"Trajan Pro 3"', type: '"Letter Gothic Std"', scr: 'Gabriola', hand: '"Segoe Script"', src: '"Source Sans Pro"', myr: '"Myriad Pro"', cha: '"Chaparral Pro"', lit: '"Lithos Pro"', tnr: '"Times New Roman"' };

const rnd = seed => { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const setF = (c, face, px, st = '') => { c.font = `${st} ${px}px ${face}`.trim(); };

function paper(c, w, h, P, seed = 3) {
  c.fillStyle = P.paper; c.fillRect(0, 0, w, h);
  if (!P.age) return;
  const r = rnd(seed), n = Math.round(w * h / 2600 * P.age), s = w / 1000;
  for (let i = 0; i < n; i++) { c.fillStyle = r() < .5 ? `rgba(110,85,40,${r() * .07})` : `rgba(255,255,255,${r() * .18})`; const z = (1 + r() * 2.4) * s; c.fillRect(r() * w, r() * h, z, z * (r() < .3 ? 5 : 1)); }
  const g = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * .42, w / 2, h / 2, Math.max(w, h) * .78); g.addColorStop(0, 'rgba(120,90,40,0)'); g.addColorStop(1, `rgba(120,90,40,${.16 * P.age})`); c.fillStyle = g; c.fillRect(0, 0, w, h);
}
function T(c, text, x, y, o = {}) { // teks satu baris; o.max = lebar maksimal (otomatis mengecil)
  let px = o.px || 20; const face = o.face || FF.cas; c.letterSpacing = (o.ls || 0) + 'px'; setF(c, face, px, o.st);
  if (o.max) while (c.measureText(text).width > o.max && px > 6) { px -= .5; setF(c, face, px, o.st); }
  c.fillStyle = o.color || '#000'; c.textAlign = o.align || 'left'; c.textBaseline = 'alphabetic'; c.fillText(text, x, y); c.letterSpacing = '0px'; return px;
}
function wrap(c, text, maxW) { const out = []; let line = ''; for (const wd of text.split(/\s+/)) { const t = line ? line + ' ' + wd : wd; if (c.measureText(t).width > maxW && line) { out.push(line); line = wd; } else line = t; } if (line) out.push(line); return out; }
function fitLines(c, text, face, st, maxW, maxPx, minPx, maxLines) { let px = maxPx, lines; for (; px >= minPx; px -= 1) { setF(c, face, px, st); lines = wrap(c, text, maxW); if (lines.length <= maxLines) break; } return { px, lines }; }
function flow(c, text, x, y, w, h, cols, gap, px, lead, color, face, drop, skip) { // skip = {col, h}: kolom itu mulai lebih bawah (untuk ilustrasi) // teks mengalir antar kolom, huruf besar di awal
  const cw = (w - gap * (cols - 1)) / cols; setF(c, face, px); c.fillStyle = color; c.textAlign = 'left'; let col = 0, cy = y + px + (skip && skip.col === 0 ? skip.h : 0); const words = text.split(/\s+/); let line = '', indent = 0, dropLines = 0;
  if (drop) { const ch = words[0][0]; words[0] = words[0].slice(1); const dpx = px * 2.9; setF(c, FF.cas, dpx, 'bold'); c.fillText(ch, x, y + dpx * .78); indent = c.measureText(ch).width + px * .35; dropLines = 3; setF(c, face, px); }
  const flush = () => { if (cy > y + h) { col++; cy = y + px + (skip && skip.col === col ? skip.h : 0); indent = 0; dropLines = 0; } if (col >= cols) return false; c.fillText(line, x + col * (cw + gap) + (dropLines > 0 ? indent : 0), cy); cy += lead; if (dropLines > 0) dropLines--; line = ''; return true; };
  for (const wd of words) { const t = line ? line + ' ' + wd : wd; if (c.measureText(t).width > cw - (dropLines > 0 ? indent : 0) && line) { if (!flush()) return; line = wd; } else line = t; }
  if (line) flush();
}
function box(c, x, y, w, h, bw, col, W, n, rot) {
  if (window.WIN_COUNT && n > WIN_COUNT) return; // jumlah foto < 3: jendela ke-3 tidak dibuat
  const o = window.WIN_OVR && WIN_OVR[n - 1]; // posisi jendela diatur bebas dari editor (pecahan 0-1 dari sel)
  if (o) { x = o.x * CELL.w; y = o.y * CELL.h; w = o.w * CELL.w; h = o.h * CELL.h; rot = 0; }
  c.fillStyle = col; c.fillRect(x - bw, y - bw, w + 2 * bw, h + 2 * bw); W.push({ x, y, w, h, n, rot: rot || 0 }); }
const holes = (c, W) => W.forEach(q => c.clearRect(q.x, q.y, q.w, q.h));
function cap(c, text, x, y, w, px, color, face) { if (window.NO_CAPS) return; T(c, text, x + w / 2, y, { face: face || FF.gar, px, color, align: 'center', st: 'italic', max: w }); }
function illusDraw(c, img, x, y, w, h) { if (!img) return; const sh = img.height * .92, k = Math.min(w / img.width, h / sh); c.save(); c.globalCompositeOperation = 'multiply'; c.drawImage(img, 0, 0, img.width, sh, x + (w - img.width * k) / 2, y + (h - sh * k) / 2, img.width * k, sh * k); c.restore(); } // potong 8% bawah: FLUX sering menulis teks ngawur di sudut

// ---------- KORAN ----------
function news(c, w, h, D, P, K) {
  const s = w / 1000, nar = K.narrow, m = (nar ? 42 : 56) * s, iw = w - 2 * m, W = [], ink = P.ink, ac = P.accent;
  paper(c, w, h, P, 3); let y = m * .75; const mp = (nar ? 11.5 : 13.5) * s;
  if (nar) T(c, D.edition + '  ·  ' + D.dateShort, w / 2, y + mp, { face: FF.type, px: mp, color: ink, align: 'center', ls: mp * .08, max: iw });
  else { T(c, D.edition, m, y + mp, { face: FF.type, px: mp, color: ink, ls: mp * .1 }); T(c, (D.date + (D.place ? '  ·  ' + D.place : '')).toUpperCase(), w / 2, y + mp, { face: FF.type, px: mp, color: ink, align: 'center', ls: mp * .1, max: iw * .55 }); T(c, D.price, w - m, y + mp, { face: FF.type, px: mp, color: ink, align: 'right', ls: mp * .1 }); }
  y += mp + 9 * s; c.fillStyle = ink; c.fillRect(m, y, iw, 3.5 * s); c.fillRect(m, y + 7 * s, iw, 1.2 * s); y += 15 * s;
  const mf = FF[P.mastFace || 'cas']; let px = nar ? 112 * s : 150 * s; c.letterSpacing = s * 1.5 + 'px'; setF(c, mf, px, 'bold');
  while (c.measureText(D.mast).width > iw * (P.mastBand ? .94 : 1) && px > 10) { px -= 1; setF(c, mf, px, 'bold'); } c.letterSpacing = '0px';
  if (P.mastBand) { c.fillStyle = ac; c.fillRect(m, y, iw, px * 1.12); T(c, D.mast, w / 2, y + px * .86, { face: mf, px, color: '#fff', align: 'center', st: 'bold', ls: s * 1.5 }); y += px * 1.12 + 8 * s; }
  else { T(c, D.mast, w / 2, y + px * .82, { face: mf, px, color: ink, align: 'center', st: 'bold', ls: s * 1.5 }); y += px * 1.02 + 10 * s; }
  c.fillStyle = ink; c.fillRect(m, y, iw, 1.2 * s); y += 4 * s; const ep = (nar ? 14 : 17) * s;
  T(c, D.motto, w / 2, y + ep * 1.05, { face: FF.gar, px: ep, color: ink, align: 'center', st: 'italic', max: iw * .96 }); y += ep * 1.5 + 5 * s; c.fillRect(m, y, iw, 3.5 * s); y += 16 * s;
  const hf = FF[P.headFace || 'beb']; let hl = fitLines(c, D.head.toUpperCase(), hf, '', iw, (nar ? 108 : 124) * s, nar ? 34 * s : 80 * s, 1); if (hl.lines.length > 1) hl = fitLines(c, D.head.toUpperCase(), hf, '', iw, (nar ? 108 : 124) * s, 34 * s, nar ? 3 : 2);
  setF(c, hf, hl.px); hl.lines.forEach(l => { T(c, l, w / 2, y + hl.px * .86, { face: hf, px: hl.px, color: P.headColor || ink, align: 'center', ls: hl.px * .015 }); y += hl.px * .92; }); y += 8 * s;
  const sp = (nar ? 17 : 24) * s, sl = fitLines(c, D.sub, FF.gar, 'italic', iw * .94, sp, sp * .6, nar ? 3 : 2); setF(c, FF.gar, sl.px, 'italic');
  sl.lines.forEach(l => { T(c, l, w / 2, y + sl.px, { face: FF.gar, px: sl.px, color: ink, align: 'center', st: 'italic' }); y += sl.px * 1.18; }); y += 8 * s; c.fillStyle = ink; c.fillRect(m, y, iw, 1.2 * s); y += 14 * s;
  const F = (nar ? 44 : 66) * s, R = h - m * .55 - F - y, bw = 3.5 * s, cp = (nar ? 13 : 15) * s, cg = 12 * s;
  if (nar) { const wh = (R - 3 * (cp + cg * 2)) / 3; for (let i = 0; i < 3; i++) { box(c, m, y, iw, wh, bw, ink, W, i + 1); y += wh + bw + cp * .95; cap(c, D.caps[i], m, y, iw, cp, ink); y += cg * 1.6; } }
  else {
    const hh = R * .385, ph = R * .215; box(c, m, y, iw, hh, bw, ink, W, 1); y += hh + bw + cp * 1.05; cap(c, D.caps[0], m, y, iw, cp, ink); y += cg * 1.4;
    const pw = (iw - cg * 2) / 2; box(c, m, y, pw, ph, bw, ink, W, 2); box(c, m + pw + cg * 2, y, pw, ph, bw, ink, W, 3); y += ph + bw + cp * 1.05; cap(c, D.caps[1], m, y, pw, cp, ink); cap(c, D.caps[2], m + pw + cg * 2, y, pw, cp, ink); y += cg * 1.6;
    const ah = h - m * .55 - F - y; if (ah > 120 * s) { c.fillStyle = ink; c.fillRect(m, y - cg * .7, iw, 1.2 * s); const cols = 3, gap = 22 * s, cw = (iw - gap * 2) / 3, px = 17 * s, lead = px * 1.3;
      const ih = K.ill ? Math.min(ah * .5, cw * .9) : 0; if (K.ill) illusDraw(c, K.ill, m + 2 * (cw + gap), y, cw, ih); flow(c, D.art.join(' '), m, y, iw, ah, cols, gap, px, lead, ink, FF.gar, true, K.ill ? { col: 2, h: ih + 10 * s } : null); }
  }
  c.fillStyle = ink; c.fillRect(m, h - m * .55 - F + 6 * s, iw, 1.2 * s); T(c, D.footer, w / 2, h - m * .55 - F * .25, { face: FF.type, px: (nar ? 10 : 12.5) * s, color: ink, align: 'center', max: iw, ls: s * .6 });
  holes(c, W); return W;
}

// ---------- MAJALAH ----------
function mag(c, w, h, D, P, K) {
  const s = w / 1000, W = [{ x: 0, y: 0, w, h, n: 1 }], nar = K.narrow, m = 50 * s;
  c.clearRect(0, 0, w, h);
  const o1 = window.WIN_OVR && WIN_OVR[0]; if (o1) { Object.assign(W[0], { x: o1.x * w, y: o1.y * h, w: o1.w * w, h: o1.h * h }); c.fillStyle = '#14120f'; c.fillRect(0, 0, w, h); c.clearRect(W[0].x, W[0].y, W[0].w, W[0].h); } // hero dipindah: sisanya digelapkan
  let g = c.createLinearGradient(0, 0, 0, h * .3); g.addColorStop(0, 'rgba(0,0,0,.6)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h * .3);
  g = c.createLinearGradient(0, h * .52, 0, h); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.72)'); c.fillStyle = g; c.fillRect(0, h * .52, w, h * .48);
  const mp = (nar ? 128 : 200) * s, px = T(c, D.mast.replace(/^THE /, ''), w / 2, m + mp * .8, { face: FF.beb, px: mp, color: '#fff', align: 'center', max: w - 2 * m, ls: s * 4 });
  T(c, D.date.toUpperCase() + '  ·  ' + D.edition, w / 2, m + px * .8 + 24 * s, { face: FF.type, px: (nar ? 11 : 14) * s, color: '#fff', align: 'center', ls: s * 2, max: w - 2 * m });
  const bh = (nar ? 24 : 34) * s; c.fillStyle = P.accent; c.fillRect(m, m + px * .8 + 52 * s, (nar ? 200 : 260) * s, bh); T(c, 'EDISI KHUSUS', m + 12 * s, m + px * .8 + 52 * s + bh * .72, { face: FF.beb, px: bh * .7, color: '#fff', ls: s * 2 });
  const iw = (nar ? .4 : .27) * w, ih = iw * .75, bb = 9 * s, ix = w - m - iw;
  [[2, h - m - ih * 2 - 24 * s], [3, h - m - ih]].forEach(([n, iy]) => { if (window.WIN_COUNT && n > WIN_COUNT) return; let [x, y, wd, ht] = [ix, iy, iw, ih]; const o = window.WIN_OVR && WIN_OVR[n - 1]; if (o) [x, y, wd, ht] = [o.x * w, o.y * h, o.w * w, o.h * h]; c.fillStyle = '#fff'; c.fillRect(x - bb, y - bb, wd + 2 * bb, ht + 2 * bb); W.push({ x, y, w: wd, h: ht, n }); c.clearRect(x, y, wd, ht); });
  const hf = fitLines(c, D.head.toUpperCase(), FF.beb, '', w * (nar ? .52 : .55), (nar ? 92 : 128) * s, 30 * s, nar ? 5 : 4); let y = h * (nar ? .52 : .56);
  setF(c, FF.beb, hf.px); hf.lines.forEach((l, i) => { T(c, l, m, y + hf.px * .86, { face: FF.beb, px: hf.px, color: i === 0 ? '#fff' : '#fff', ls: hf.px * .01 }); y += hf.px * .9; });
  const sp = (nar ? 15 : 21) * s, sl = fitLines(c, D.sub, FF.gar, 'italic', w * (nar ? .5 : .52), sp, sp * .6, 4); setF(c, FF.gar, sl.px, 'italic'); y += 8 * s;
  sl.lines.forEach(l => { T(c, l, m, y + sl.px, { face: FF.gar, px: sl.px, color: '#fff', st: 'italic' }); y += sl.px * 1.2; });
  c.fillStyle = '#fff'; c.fillRect(m, h - m - (nar ? 62 : 96) * s, (nar ? 130 : 190) * s, (nar ? 62 : 96) * s); const r = rnd(7); c.fillStyle = '#000';
  for (let x = m + 8 * s; x < m + (nar ? 122 : 182) * s; x += (1 + r() * 3.2) * s) c.fillRect(x, h - m - (nar ? 54 : 86) * s, (1 + r() * 1.8) * s, (nar ? 40 : 66) * s);
  holes(c, W.slice(1)); c.clearRect(0, 0, 0, 0); return W;
}

// ---------- FILM ----------
function film(c, w, h, D, P, K) {
  const s = w / 1000, W = []; c.fillStyle = '#16130f'; c.fillRect(0, 0, w, h); const sw = w * .1, hw = sw * .5, hh = sw * .7, step = sw * 1.5;
  c.save(); c.globalCompositeOperation = 'destination-out';
  [sw * .25, w - sw * .25 - hw].forEach(x => { for (let y = step * .4; y < h - hh; y += step) { c.beginPath(); c.roundRect(x, y, hw, hh, hw * .25); c.fill(); } }); c.restore();
  const m = sw * 1.3, iw = w - 2 * m, top = 70 * s, bot = 62 * s, gap = 38 * s, wh = (h - top - bot - gap * 2) / 3, fp = 12 * s;
  T(c, D.mast.replace(/^THE /, ''), w / 2, 46 * s, { face: FF.type, px: 17 * s, color: P.accent, align: 'center', ls: s * 3, max: iw });
  for (let i = 0; i < 3; i++) { const y = top + i * (wh + gap); box(c, m, y, iw, wh, 8 * s, '#0b0a08', W, i + 1); T(c, `${i + 1}A   ▸`, m, y + wh + 30 * s, { face: FF.type, px: 13 * s, color: P.accent, ls: s * 2 }); T(c, 'VIXV 400', w - m, y + wh + 30 * s, { face: FF.type, px: 13 * s, color: P.accent, align: 'right', ls: s * 2 }); }
  T(c, D.dateShort.toUpperCase(), w / 2, h - 22 * s, { face: FF.type, px: 14 * s, color: P.accent, align: 'center', ls: s * 3, max: iw });
  holes(c, W); return W;
}

// ---------- POLAROID ----------
function pol(c, cx, cy, pw, ph, photoW, photoH, rot, label, W, n, P, s) {
  const a = rot * Math.PI / 180; c.save(); c.translate(cx, cy); c.rotate(a); c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 22 * s; c.shadowOffsetY = 8 * s; c.fillStyle = '#fdfcf8'; c.fillRect(-pw / 2, -ph / 2, pw, ph); c.shadowColor = 'transparent';
  const top = (pw - photoW) / 2, hy = -ph / 2 + top; c.clearRect(-photoW / 2, hy, photoW, photoH);
  T(c, label, 0, hy + photoH + (ph - top - photoH) * .62, { face: FF.scr, px: 40 * s, color: '#2b2b2b', align: 'center', max: pw * .88 });
  c.fillStyle = 'rgba(235,222,160,.78)'; c.fillRect(-45 * s, -ph / 2 - 16 * s, 90 * s, 34 * s); c.restore();
  const ox = 0, oy = hy + photoH / 2 - 0, hx = cx + (ox * Math.cos(a) - oy * Math.sin(a)), hyy = cy + (ox * Math.sin(a) + oy * Math.cos(a)); W.push({ x: hx - photoW / 2, y: hyy - photoH / 2, w: photoW, h: photoH, n, rot });
}
function polaroid(c, w, h, D, P, K) {
  const s = w / 1000, nar = K.narrow, W = []; paper(c, w, h, P, 11);
  const ty = (nar ? 90 : 150) * s; T(c, D.head.replace(/\s+/g, ' ').toLowerCase().replace(/(^|\s)\S/g, x => x.toUpperCase()), w / 2, ty, { face: FF.scr, px: (nar ? 64 : 100) * s, color: P.ink, align: 'center', max: w * .86 });
  T(c, D.dateShort, w / 2, ty + 38 * s, { face: FF.hand, px: (nar ? 17 : 22) * s, color: P.accent, align: 'center', max: w * .8 });
  if (nar) { const pw = w * .86, pa = (h - ty - 70 * s) / 3 - 14 * s, ph = pa, pwid = pw * .9, phh = ph * .72; for (let i = 0; i < 3; i++) pol(c, w / 2, ty + 62 * s + ph / 2 + i * (ph + 14 * s), pw, ph, pwid, phh, [-2.2, 1.8, -1.2][i], D.caps[i], W, i + 1, P, s); }
  else { const base = w * .5, ph1 = base * 1.12, y0 = ty + 70 * s + ph1 / 2; pol(c, w * .5, y0, base, ph1, base * .88, base * .88 * .78, -2.5, D.caps[0], W, 1, P, s); const b2 = w * .4, ph2 = b2 * 1.18, y2 = y0 + ph1 / 2 + ph2 / 2 - 30 * s; pol(c, w * .27, y2, b2, ph2, b2 * .88, b2 * .88 * .78, 4, D.caps[1], W, 2, P, s); pol(c, w * .73, y2 + 20 * s, b2, ph2, b2 * .88, b2 * .88 * .78, -3.5, D.caps[2], W, 3, P, s); }
  T(c, D.footer, w / 2, h - 36 * s, { face: FF.type, px: (nar ? 10 : 13) * s, color: P.ink, align: 'center', max: w * .9 }); return W;
}

// ---------- EDITORIAL MINIMAL ----------
function editorial(c, w, h, D, P, K) {
  const s = w / 1000, nar = K.narrow, m = (nar ? 44 : 70) * s, iw = w - 2 * m, W = [], ink = P.ink; paper(c, w, h, P, 21); let y = m;
  c.fillStyle = ink; c.fillRect(m, y, iw, 2 * s); y += 24 * s; const mp = (nar ? 11 : 14) * s;
  T(c, D.edition, m, y, { face: FF.type, px: mp, color: ink, ls: mp * .15 }); T(c, D.dateShort.toUpperCase(), w - m, y, { face: FF.type, px: mp, color: ink, align: 'right', ls: mp * .15, max: iw * .6 }); y += 14 * s; c.fillRect(m, y, iw, 1 * s); y += (nar ? 20 : 34) * s;
  const hl = fitLines(c, D.head, FF.gar, 'italic bold', iw, (nar ? 80 : 150) * s, 30 * s, nar ? 4 : 3); setF(c, FF.gar, hl.px, 'italic bold'); hl.lines.forEach(l => { T(c, l, m, y + hl.px * .8, { face: FF.gar, px: hl.px, color: ink, st: 'italic bold' }); y += hl.px * .96; });
  y += 6 * s; const sp = (nar ? 14 : 22) * s, sl = fitLines(c, D.sub, FF.gar, '', iw * .86, sp, sp * .6, 3); setF(c, FF.gar, sl.px); sl.lines.forEach(l => { T(c, l, m, y + sl.px, { face: FF.gar, px: sl.px, color: P.accent }); y += sl.px * 1.25; }); y += (nar ? 16 : 30) * s;
  const F = (nar ? 40 : 70) * s, R = h - m - F - y, gap = (nar ? 14 : 24) * s, bw = 2 * s;
  if (nar) { const wh = (R - gap * 2) / 3; for (let i = 0; i < 3; i++) { box(c, m, y, iw, wh, bw, ink, W, i + 1); y += wh + gap; } }
  else { const hh = R * .56; box(c, m, y, iw, hh, bw, ink, W, 1); y += hh + gap; const pw = (iw - gap) / 2, ph = R - hh - gap; box(c, m, y, pw, ph, bw, ink, W, 2); box(c, m + pw + gap, y, pw, ph, bw, ink, W, 3); }
  c.fillStyle = ink; c.fillRect(m, h - m - F * .5, iw, 1 * s); T(c, D.footer, w / 2, h - m + 4 * s, { face: FF.type, px: (nar ? 10 : 13) * s, color: ink, align: 'center', max: iw, ls: s * .8 });
  holes(c, W); return W;
}

// bingkai dari gambar sendiri (ChatGPT, Canva, dll): gambar jadi latar penuh, jendela foto dibolongi, teks tetap bisa diubah.
// FRAME = {img, layout: satu|dua|tiga|empat, ink}; diisi studio.js
function bingkai(c, w, h, D, P, K) {
  const s = w / 1000, F = window.FRAME || {}, nar = K.narrow, W = [], ink = F.ink || '#ffffff'; paper(c, w, h, P, 5);
  if (F.img) { const k = Math.max(w / F.img.width, h / F.img.height); c.drawImage(F.img, (w - F.img.width * k) / 2, (h - F.img.height * k) / 2, F.img.width * k, F.img.height * k); }
  const m = (nar ? 40 : 70) * s, iw = w - 2 * m, topH = (D.head ? (nar ? 150 : 250) : 40) * s, botH = (D.footer ? 70 : 30) * s, y0 = m + topH, R = h - m - botH - y0, gap = (nar ? 14 : 22) * s, bw = 5 * s;
  c.save(); c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = 8 * s;
  if (D.head) { const hl = fitLines(c, D.head, FF.beb, '', iw, (nar ? 70 : 120) * s, 28 * s, 2); hl.lines.forEach((l, i) => T(c, l, w / 2, m + hl.px * (.9 + i * 1), { face: FF.beb, px: hl.px, color: ink, align: 'center', max: iw })); if (D.sub) T(c, D.sub, w / 2, m + topH - 14 * s, { face: FF.gar, px: (nar ? 15 : 24) * s, color: ink, align: 'center', st: 'italic', max: iw }); }
  if (D.footer) T(c, D.footer, w / 2, h - m - 6 * s, { face: FF.type, px: (nar ? 10 : 14) * s, color: ink, align: 'center', max: iw, ls: s });
  c.restore();
  const L = nar ? 'tiga-v' : (F.layout || 'tiga');
  if (L === 'tiga-v') { const wh = (R - gap * 2) / 3; for (let i = 0; i < 3; i++) box(c, m, y0 + i * (wh + gap), iw, wh, bw, '#fff', W, i + 1); }
  else if (L === 'satu') box(c, m, y0, iw, R, bw, '#fff', W, 1);
  else if (L === 'dua') { const hh = (R - gap) / 2; box(c, m, y0, iw, hh, bw, '#fff', W, 1); box(c, m, y0 + hh + gap, iw, hh, bw, '#fff', W, 2); }
  else if (L === 'empat') { const pw = (iw - gap) / 2, ph = (R - gap) / 2; [[0, 0], [1, 0], [0, 1], [1, 1]].forEach(([i, j], n) => box(c, m + i * (pw + gap), y0 + j * (ph + gap), pw, ph, bw, '#fff', W, n + 1)); }
  else { const hh = R * .56; box(c, m, y0, iw, hh, bw, '#fff', W, 1); const pw = (iw - gap) / 2, ph = R - hh - gap; box(c, m, y0 + hh + gap, pw, ph, bw, '#fff', W, 2); box(c, m + pw + gap, y0 + hh + gap, pw, ph, bw, '#fff', W, 3); }
  holes(c, W); return W;
}

// ---------- GAYA TAMBAHAN: NYT, futuristik, retro, art deco ----------
// tata letak 3 foto di area (x,y,w,h): stack = 3 sama besar; hero = 1 besar + 2 kecil; zig = selang-seling kiri/kanan; duo = 2 kecil di atas + 1 lebar
function lay3(c, W, x, y, w, h, mode, gap, bw, col) {
  if (mode === 'hero') { const hh = h * .55, pw = (w - gap) / 2, ph = h - hh - gap; box(c, x, y, w, hh, bw, col, W, 1); box(c, x, y + hh + gap, pw, ph, bw, col, W, 2); box(c, x + pw + gap, y + hh + gap, pw, ph, bw, col, W, 3); }
  else if (mode === 'zig') { const ww = w * .8, hh = (h - gap * 2) / 3; [0, 1, 2].forEach(i => box(c, i % 2 ? x + w - ww : x, y + i * (hh + gap), ww, hh, bw, col, W, i + 1)); }
  else if (mode === 'duo') { const th = h * .3, pw = (w - gap) / 2; box(c, x, y, pw, th, bw, col, W, 1); box(c, x + pw + gap, y, pw, th, bw, col, W, 2); box(c, x, y + th + gap, w, h - th - gap, bw, col, W, 3); }
  else { const hh = (h - gap * 2) / 3; [0, 1, 2].forEach(i => box(c, x, y + i * (hh + gap), w, hh, bw, col, W, i + 1)); }
}
function headBlock(c, D, w, y, iw, face, st, maxPx, minPx, color, ls) { // judul 1-2 baris di tengah; mengembalikan y berikutnya
  const hl = fitLines(c, D.head, face, st, iw, maxPx, minPx, 2); setF(c, face, hl.px, st);
  hl.lines.forEach(l => { T(c, l, w / 2, y + hl.px * .85, { face, px: hl.px, color, align: 'center', st, max: iw, ls: ls || 0 }); y += hl.px * 1.0; }); return y + hl.px * .1;
}

function nyt(c, w, h, D, P, K) { // koran besar gaya New York Times: masthead tebal, telinga kotak, aturan tipis-tebal-tipis
  const s = w / 1000, nar = K.narrow, m = (nar ? 44 : 64) * s, iw = w - 2 * m, ink = '#111', W = []; paper(c, w, h, P, 11); let y = m;
  const ear = (nar ? 74 : 110) * s, ey = y; c.strokeStyle = ink; c.lineWidth = 1.5 * s;
  [m, w - m - ear].forEach((x, i) => { c.strokeRect(x, ey, ear, ear * .78); T(c, i ? D.edition : 'CUACA', x + ear / 2, ey + ear * .22, { face: FF.type, px: 8.5 * s, color: ink, align: 'center', max: ear - 8 * s, ls: s }); wrap(c, i ? D.motto : 'Cerah, penuh senyum', ear - 10 * s).slice(0, 3).forEach((l, k) => T(c, l, x + ear / 2, ey + ear * .38 + k * 12 * s, { face: FF.gar, px: 10 * s, color: ink, align: 'center', st: 'italic', max: ear - 8 * s })); });
  const mw = iw - 2 * ear - 20 * s; T(c, D.mast.replace(/^THE /, 'The '), w / 2, ey + (nar ? 52 : 80) * s, { face: FF.cas, px: (nar ? 54 : 90) * s, color: ink, align: 'center', st: 'bold', max: mw });
  y = ey + ear * .78 + 14 * s; c.fillStyle = ink; c.fillRect(m, y, iw, 1 * s); c.fillRect(m, y + 4 * s, iw, 3 * s); c.fillRect(m, y + 10 * s, iw, 1 * s); y += 26 * s;
  const mp = (nar ? 10.5 : 13) * s; T(c, D.edition, m, y, { face: FF.type, px: mp, color: ink, ls: mp * .1 }); T(c, D.dateShort, w / 2, y, { face: FF.type, px: mp, color: ink, align: 'center', max: iw * .45 }); T(c, D.price, w - m, y, { face: FF.type, px: mp, color: ink, align: 'right', max: iw * .3 }); y += 10 * s; c.fillRect(m, y, iw, 1 * s); y += 14 * s;
  y = headBlock(c, D, w, y, iw, FF.cas, 'bold', (nar ? 62 : 100) * s, 26 * s, ink); const sp = (nar ? 15 : 22) * s; T(c, D.sub, w / 2, y + sp, { face: FF.gar, px: sp, color: '#333', align: 'center', st: 'italic', max: iw }); y += sp * 1.8;
  const F = (nar ? 44 : 60) * s, R = h - m - F - y; lay3(c, W, m, y, iw, R, nar ? 'stack' : 'hero', (nar ? 12 : 18) * s, 2 * s, ink); // sempit: 3 jendela landscape
  T(c, D.footer, w / 2, h - m, { face: FF.type, px: (nar ? 9.5 : 12.5) * s, color: ink, align: 'center', max: iw, ls: s * .6 }); c.fillStyle = ink; c.fillRect(m, h - m - F * .6, iw, 1 * s);
  holes(c, W); return W;
}

function futur(c, w, h, D, P, K) { // neon gelap: grid HUD, siku siber, judul bercahaya, jendela selang-seling
  const s = w / 1000, nar = K.narrow, m = (nar ? 46 : 70) * s, iw = w - 2 * m, W = [], N1 = '#19f3ff', N2 = P.accent && P.accent !== '#000000' ? P.accent : '#ff2bd6', bg = c.createLinearGradient(0, 0, 0, h);
  bg.addColorStop(0, '#04050d'); bg.addColorStop(.55, '#0a0f2a'); bg.addColorStop(1, '#14052a'); c.fillStyle = bg; c.fillRect(0, 0, w, h);
  c.strokeStyle = 'rgba(25,243,255,.10)'; c.lineWidth = s; for (let x = 0; x < w; x += 40 * s) { c.beginPath(); c.moveTo(x, 0); c.lineTo(x, h); c.stroke(); } for (let y = 0; y < h; y += 40 * s) { c.beginPath(); c.moveTo(0, y); c.lineTo(w, y); c.stroke(); }
  const gl = c.createRadialGradient(w * .8, h * .1, 0, w * .8, h * .1, w * .8); gl.addColorStop(0, N2 + '55'); gl.addColorStop(1, 'transparent'); c.fillStyle = gl; c.fillRect(0, 0, w, h);
  let y = m; T(c, D.mast.toUpperCase(), m, y + 12 * s, { face: FF.type, px: (nar ? 12 : 16) * s, color: N1, ls: 4 * s, max: iw * .7 }); T(c, D.dateShort.toUpperCase(), w - m, y + 12 * s, { face: FF.type, px: (nar ? 11 : 14) * s, color: N2, align: 'right', ls: 2 * s, max: iw * .3 }); y += 30 * s;
  c.fillStyle = N1; c.fillRect(m, y, iw, 2 * s); y += 18 * s;
  c.save(); c.shadowColor = N1; c.shadowBlur = 26 * s; y = headBlock(c, D, w, y, iw, FF.beb, '', (nar ? 96 : 150) * s, 34 * s, '#ffffff', 2 * s); c.restore();
  const sp = (nar ? 13 : 19) * s; T(c, D.sub.toUpperCase(), w / 2, y + sp, { face: FF.type, px: sp, color: N2, align: 'center', ls: 2 * s, max: iw }); y += sp * 2;
  const F = (nar ? 44 : 64) * s, R = h - m - F - y, bw = 4 * s;
  const G = []; lay3(c, G, m + 10 * s, y, iw - 20 * s, R, 'zig', (nar ? 16 : 24) * s, 0, '#000'); G.forEach(q => W.push(q));
  W.forEach((q, i) => { c.save(); c.shadowColor = i % 2 ? N2 : N1; c.shadowBlur = 22 * s; c.strokeStyle = i % 2 ? N2 : N1; c.lineWidth = bw; c.strokeRect(q.x - bw, q.y - bw, q.w + 2 * bw, q.h + 2 * bw); c.restore(); const L = 22 * s; c.fillStyle = '#fff'; [[q.x - 12 * s, q.y - 12 * s, 1, 1], [q.x + q.w + 12 * s, q.y - 12 * s, -1, 1], [q.x - 12 * s, q.y + q.h + 12 * s, 1, -1], [q.x + q.w + 12 * s, q.y + q.h + 12 * s, -1, -1]].forEach(([cx, cy, dx, dy]) => { c.fillRect(Math.min(cx, cx + dx * L), cy - s, L, 2 * s); c.fillRect(cx - s, Math.min(cy, cy + dy * L), 2 * s, L); }); T(c, 'SHOT 0' + q.n, i % 2 ? q.x + q.w - 4 * s : q.x + 4 * s, q.y + q.h + 28 * s, { face: FF.type, px: 10 * s, color: '#fff', align: i % 2 ? 'right' : 'left', ls: 2 * s }); });
  T(c, D.footer.toUpperCase(), w / 2, h - m + 4 * s, { face: FF.type, px: (nar ? 9.5 : 12) * s, color: N1, align: 'center', max: iw, ls: 2 * s });
  holes(c, W); return W;
}

function retro(c, w, h, D, P, K) { // 70-an: pita matahari terbenam, krem hangat, jendela bingkai coklat tebal
  const s = w / 1000, nar = K.narrow, m = (nar ? 44 : 64) * s, iw = w - 2 * m, W = [], cream = '#f4e6c8', brown = '#4a2c17', cols = ['#f2a900', '#e8742c', P.accent && P.accent !== '#000000' ? P.accent : '#c43d2b', '#7a3b1f'];
  c.fillStyle = cream; c.fillRect(0, 0, w, h); paper(c, w, h, { paper: cream, age: .5 }, 31);
  const bh = (nar ? 190 : 300) * s; c.fillStyle = cols[0]; c.beginPath(); c.arc(w / 2, bh * .62, bh * .3, Math.PI, 0); c.fill(); cols.forEach((col, i) => { c.fillStyle = col; c.fillRect(0, bh * (.62 + i * .1), w, bh * .085); });
  let y = m * .6; T(c, D.mast, w / 2, y + 22 * s, { face: FF.hand, px: (nar ? 22 : 30) * s, color: brown, align: 'center', max: iw });
  y = bh * 1.05; c.save(); c.shadowColor = cols[1]; c.shadowOffsetX = 4 * s; c.shadowOffsetY = 4 * s; y = headBlock(c, D, w, y, iw, FF.beb, '', (nar ? 90 : 140) * s, 34 * s, brown, 2 * s); c.restore();
  const sp = (nar ? 15 : 22) * s; T(c, D.sub, w / 2, y + sp, { face: FF.scr, px: sp * 1.2, color: cols[2], align: 'center', max: iw }); y += sp * 2;
  const F = (nar ? 46 : 64) * s, R = h - m - F - y; lay3(c, W, m + 10 * s, y, iw - 20 * s, R, nar ? 'stack' : 'hero', (nar ? 20 : 26) * s, 12 * s, brown);
  W.forEach(q => { c.strokeStyle = cream; c.lineWidth = 4 * s; c.strokeRect(q.x - 5 * s, q.y - 5 * s, q.w + 10 * s, q.h + 10 * s); });
  T(c, D.footer, w / 2, h - m + 2 * s, { face: FF.myr, px: (nar ? 10 : 13) * s, color: brown, align: 'center', max: iw, ls: s, st: 'bold' });
  holes(c, W); return W;
}

function artdeco(c, w, h, D, P, K) { // art deco: biru malam, emas, kipas sinar, bingkai ganda
  const s = w / 1000, nar = K.narrow, m = (nar ? 46 : 70) * s, iw = w - 2 * m, W = [], gold = '#d4af5a', navy = '#0d1830';
  const bg = c.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#12224a'); bg.addColorStop(1, navy); c.fillStyle = bg; c.fillRect(0, 0, w, h);
  c.strokeStyle = gold; c.lineWidth = 3 * s; c.strokeRect(m * .45, m * .45, w - m * .9, h - m * .9); c.lineWidth = 1 * s; c.strokeRect(m * .7, m * .7, w - m * 1.4, h - m * 1.4);
  const cx = w / 2, cy = m + (nar ? 100 : 150) * s, R = (nar ? 150 : 230) * s; c.strokeStyle = gold; for (let a = Math.PI; a <= 2 * Math.PI + .01; a += Math.PI / 16) { c.lineWidth = 1.5 * s; c.beginPath(); c.moveTo(cx + Math.cos(a) * R * .35, cy + Math.sin(a) * R * .35); c.lineTo(cx + Math.cos(a) * R, cy + Math.sin(a) * R); c.stroke(); } [.35, .6, .85, 1].forEach(k => { c.beginPath(); c.arc(cx, cy, R * k, Math.PI, 2 * Math.PI); c.stroke(); });
  let y = cy + 22 * s; T(c, D.mast.toUpperCase(), cx, y + 10 * s, { face: FF.traj, px: (nar ? 17 : 24) * s, color: gold, align: 'center', ls: 5 * s, max: iw }); y += 36 * s;
  y = headBlock(c, D, w, y, iw, FF.traj, '', (nar ? 54 : 84) * s, 24 * s, '#f6e7bd', 2 * s); const sp = (nar ? 14 : 20) * s; T(c, D.sub, cx, y + sp, { face: FF.gar, px: sp, color: gold, align: 'center', st: 'italic', max: iw }); y += sp * 2;
  c.fillStyle = gold; [-1, 1].forEach(d => { c.fillRect(cx + d * 40 * s - (d < 0 ? 120 * s : 0), y, 120 * s, 1.5 * s); }); c.save(); c.translate(cx, y + .7 * s); c.rotate(Math.PI / 4); c.fillRect(-6 * s, -6 * s, 12 * s, 12 * s); c.restore(); y += 24 * s;
  const F = (nar ? 46 : 66) * s, R2 = h - m - F - y; lay3(c, W, m + 14 * s, y, iw - 28 * s, R2, nar ? 'stack' : 'hero', (nar ? 14 : 20) * s, 5 * s, gold);
  T(c, D.footer.toUpperCase(), cx, h - m - 4 * s, { face: FF.traj, px: (nar ? 9 : 12) * s, color: gold, align: 'center', max: iw - 20 * s, ls: 3 * s });
  holes(c, W); return W;
}


// ---------- MAJALAH FASHION (cover, beauty, fashion grid) ----------
// Jendela tetap 16:9; susunannya beda tiap gaya. TILES[kunci](N, Uw, gp) -> sel [x,y,w,h] dalam zona foto Uw lebar. window.ZONE = zona foto (pecahan sel) dipakai presetFor.
const R169 = 16 / 9;
const TILES = {
  cover(N, Uw, gp) { const c = [[0, 0, Uw, Uw / R169]], sm = Uw * .3; for (let i = 0; i < N - 1; i++) c.push([Uw - (N - 1 - i) * sm - (N - 2 - i) * gp, Uw / R169 + gp, sm, sm / R169]); return c; },
  stag(N, Uw, gp) { if (N === 4) { const w = (Uw - gp) / 2, h = w / R169; return [[0, 0, w, h], [w + gp, h * .5, w, h], [0, h + gp, w, h], [w + gp, h * 1.5 + gp, w, h]]; }
    const w = Uw * (N === 2 ? .68 : .62), h = w / R169; return Array.from({ length: N }, (_, i) => [i % 2 ? Uw - w : 0, i * (h + gp), w, h]); },
  collage(N, Uw, gp) { const hf = Uw / R169, hh = (Uw - gp) / 2 / R169;
    if (N === 2) { const w = Uw * .8, h = w / R169; return [[0, 0, w, h], [Uw - w, h + gp, w, h]]; }
    if (N === 3) return [[0, 0, Uw, hf], [0, hf + gp, (Uw - gp) / 2, hh], [(Uw + gp) / 2, hf + gp, (Uw - gp) / 2, hh]];
    const a = Uw * .6, c = Uw - a - gp, ha = a / R169, hc = c / R169; return [[0, 0, a, ha], [a + gp, 0, c, hc], [0, ha + gp, c, hc], [c + gp, ha + gp, a, ha]]; },
};
const tileFit = (key, N, zx, zy, zw, zh, gp) => { const cs = TILES[key](N, zw, gp), W = Math.max(...cs.map(q => q[0] + q[2])), H = Math.max(...cs.map(q => q[1] + q[3])), k = Math.min(1, zw / W, zh / H), ox = (zw - W * k) / 2, oy = ['cover', 'stairs', 'side', 'twin'].includes(key) ? 0 : (zh - H * k) / 2;
  return cs.map(q => ({ x: zx + ox + q[0] * k, y: zy + oy + q[1] * k, w: q[2] * k, h: q[3] * k })); };
function zoneBoxes(c, W, key, zx, zy, zw, zh, gp, bw, col) { // jendela bawaan (3 foto) atau susunan WIN_OVR dari editor/jumlah foto
  window.ZONE = { x: zx / CELL.w, y: zy / CELL.h, w: zw / CELL.w, h: zh / CELL.h };
  tileFit(key, window.WIN_COUNT || 3, zx, zy, zw, zh, gp).forEach((q, i) => box(c, q.x, q.y, q.w, q.h, bw, col, W, i + 1)); }
const barcode = (c, x, y, w, h, s, seed) => { c.fillStyle = '#fff'; c.fillRect(x, y, w, h); const r = rnd(seed); c.fillStyle = '#000'; for (let bx = x + 6 * s; bx < x + w - 8 * s; bx += (1 + r() * 3) * s) c.fillRect(bx, y + 6 * s, (1 + r() * 1.6) * s, h - 12 * s); };
const brandWord = D => D.mast.replace(/^THE /, '').replace(/['’]S\b/, '').split(' ')[0].toUpperCase();

function vogue(c, w, h, D, P, K) { // sampul fashion: masthead serif raksasa, hero 16:9 selebar halaman, baris foto kecil, judul besar
  const s = w / 1000, nar = K.narrow, m = (nar ? 40 : 52) * s, iw = w - 2 * m, W = [], ink = '#0e0e0e', ac = P.accent && P.accent !== '#000000' ? P.accent : '#b3202a';
  const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#f3eee6'); g.addColorStop(1, '#e6dfd3'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  let y = m * .7; const mp = (nar ? 10.5 : 13) * s; T(c, D.edition.toUpperCase(), m, y + mp, { face: FF.src, px: mp, color: ink, ls: mp * .25, max: iw * .3 }); T(c, D.dateShort.toUpperCase(), w / 2, y + mp, { face: FF.src, px: mp, color: ink, align: 'center', ls: mp * .25, max: iw * .3 }); T(c, D.price.toUpperCase(), w - m, y + mp, { face: FF.src, px: mp, color: ink, align: 'right', ls: mp * .25, max: iw * .3 });
  y += mp * 1.9; const nm = brandWord(D); let px = (nar ? 210 : 300) * s; c.letterSpacing = -px * .03 + 'px'; setF(c, FF.tnr, px, 'bold'); while (c.measureText(nm).width > iw && px > 20) { px -= 2; c.letterSpacing = -px * .03 + 'px'; setF(c, FF.tnr, px, 'bold'); } c.letterSpacing = '0px';
  T(c, nm, w / 2, y + px * .78, { face: FF.tnr, px, color: ink, align: 'center', st: 'bold', ls: -px * .03 }); y += px * .78 + 18 * s;
  const zw = w, hh = zw / R169, gp = 10 * s, sm = zw * .3, zh = hh + gp + sm / R169; zoneBoxes(c, W, 'cover', 0, y, zw, zh, gp, 0, ink);
  const ty = y + zh + 26 * s; T(c, 'ESPECIAL', m, ty + 14 * s, { face: FF.src, px: 13 * s, color: ac, ls: 5 * s, st: 'bold' });
  const hf = fitLines(c, D.head, FF.tnr, 'bold', iw * (nar ? .6 : .56), (nar ? 74 : 104) * s, 30 * s, 4); let ly = ty + 22 * s; setF(c, FF.tnr, hf.px, 'bold');
  hf.lines.forEach(l => { T(c, l, m, ly + hf.px * .85, { face: FF.tnr, px: hf.px, color: ink, st: 'bold', ls: -hf.px * .01 }); ly += hf.px * .92; });
  const sp = (nar ? 14 : 19) * s, sl = fitLines(c, D.sub, FF.gar, 'italic', iw * .52, sp, sp * .6, 3); ly += 8 * s; sl.lines.forEach(l => { T(c, l, m, ly + sl.px, { face: FF.gar, px: sl.px, color: '#333', st: 'italic' }); ly += sl.px * 1.2; });
  const cx = w - m - iw * .36, cp = (nar ? 11 : 14) * s; c.fillStyle = ac; c.fillRect(cx, ty + 10 * s, 3 * s, h - m - ty - 40 * s);
  D.caps.slice(0, 3).forEach((cl, i) => { T(c, cl, cx + 16 * s, ty + 28 * s + i * cp * 2.6, { face: FF.src, px: cp, color: ink, st: i ? '' : 'bold', max: iw * .34, ls: cp * .04 }); });
  barcode(c, w - m - (nar ? 120 : 176) * s, h - m - (nar ? 56 : 84) * s, (nar ? 120 : 176) * s, (nar ? 56 : 84) * s, s, 21); T(c, D.footer, m, h - m, { face: FF.src, px: 10 * s, color: '#555', max: iw * .5, ls: s });
  holes(c, W); return W;
}

function beauty(c, w, h, D, P, K) { // beauty editorial: blush & krim, judul serif italic raksasa, foto selang-seling kiri-kanan di atas blok warna
  const s = w / 1000, nar = K.narrow, m = (nar ? 44 : 60) * s, iw = w - 2 * m, W = [], ink = '#2a1c1f', ac = P.accent && P.accent !== '#000000' ? P.accent : '#b76e79';
  c.fillStyle = '#f7ece8'; c.fillRect(0, 0, w, h); c.fillStyle = ac + '33'; c.fillRect(0, h * .2, w * .46, h * .56); c.fillStyle = '#e9d3cb'; c.fillRect(w * .62, h * .3, w * .38, h * .5);
  let y = m * .8; T(c, brandWord(D) + '  ·  BEAUTY ISSUE', m, y + 14 * s, { face: FF.src, px: (nar ? 11 : 14) * s, color: ink, ls: 5 * s, max: iw * .7 }); T(c, D.dateShort.toUpperCase(), w - m, y + 14 * s, { face: FF.src, px: (nar ? 11 : 14) * s, color: ink, align: 'right', ls: 3 * s, max: iw * .3 });
  y += 30 * s; const hf = fitLines(c, D.head, FF.cas, 'italic bold', iw, (nar ? 120 : 170) * s, 44 * s, 2); setF(c, FF.cas, hf.px, 'italic bold');
  hf.lines.forEach(l => { T(c, l, m, y + hf.px * .85, { face: FF.cas, px: hf.px, color: ink, st: 'italic bold', ls: -hf.px * .015 }); y += hf.px * .9; }); y += 10 * s;
  const sp = (nar ? 15 : 21) * s; T(c, D.sub, m, y + sp, { face: FF.gar, px: sp, color: '#5a4247', st: 'italic', max: iw * .8 }); y += sp * 2.2;
  const F2 = (nar ? 74 : 100) * s, zh = h - m - F2 - y, bw = 7 * s; zoneBoxes(c, W, 'stag', m, y, iw, zh, 14 * s, bw, '#fff');
  const by = h - m - F2 * .55; c.fillStyle = ac; c.fillRect(m, by - 14 * s, 60 * s, 3 * s); T(c, D.motto, m, by + 12 * s, { face: FF.gar, px: (nar ? 14 : 19) * s, color: ink, st: 'italic', max: iw * .6 });
  barcode(c, w - m - (nar ? 92 : 130) * s, by - 20 * s, (nar ? 92 : 130) * s, (nar ? 44 : 62) * s, s, 9); T(c, D.footer, m, h - m * .5, { face: FF.src, px: 9.5 * s, color: '#7a6469', ls: s, max: iw * .7 });
  holes(c, W); return W;
}

function fashion(c, w, h, D, P, K) { // fashion grid: warna pekat, tipografi sans besar, kolase jendela asimetris, teks vertikal
  const s = w / 1000, nar = K.narrow, m = (nar ? 40 : 54) * s, iw = w - 2 * m, W = [], ac = P.accent && P.accent !== '#000000' ? P.accent : '#b3121f', ink = '#fff';
  const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, ac); g.addColorStop(1, '#5c0b12'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  let y = m * .8; T(c, brandWord(D) + ' MAGAZINE', m, y + 14 * s, { face: FF.beb, px: (nar ? 22 : 30) * s, color: ink, ls: 6 * s, max: iw * .6 }); T(c, D.edition.toUpperCase() + '  ·  ' + D.dateShort.toUpperCase(), w - m, y + 14 * s, { face: FF.src, px: (nar ? 10 : 13) * s, color: ink, align: 'right', ls: 3 * s, max: iw * .4 });
  y += 36 * s; const hf = fitLines(c, D.head.toUpperCase(), FF.beb, '', iw, (nar ? 150 : 210) * s, 60 * s, 3); setF(c, FF.beb, hf.px);
  hf.lines.forEach(l => { T(c, l, m, y + hf.px * .86, { face: FF.beb, px: hf.px, color: ink, ls: hf.px * .005 }); y += hf.px * .88; }); y += 14 * s;
  const F2 = (nar ? 70 : 96) * s, zh = h - m - F2 - y; c.fillStyle = '#fff'; const bw = 5 * s; zoneBoxes(c, W, 'collage', m, y, iw, zh, 12 * s, bw, '#fff');
  const sp = (nar ? 14 : 20) * s; T(c, D.sub, m, h - m - F2 + sp, { face: FF.src, px: sp, color: ink, max: iw * .62, st: '' }); T(c, D.caps[0] || '', m, h - m - F2 + sp * 2.4, { face: FF.src, px: sp * .75, color: '#ffd9dc', max: iw * .62, ls: s });
  c.save(); c.translate(w - m * .45, h - m); c.rotate(-Math.PI / 2); T(c, D.footer.toUpperCase(), 0, 0, { face: FF.src, px: 10 * s, color: '#ffd9dc', ls: 3 * s, max: h * .5 }); c.restore();
  barcode(c, w - m - (nar ? 92 : 130) * s, h - m - (nar ? 52 : 74) * s, (nar ? 92 : 130) * s, (nar ? 52 : 74) * s, s, 5);
  holes(c, W); return W;
}

// ---------- GAYA KORAN/TABLOID/POP/GRID (tata letak jendela 16:9 yang berbeda-beda) ----------
Object.assign(TILES, {
  stairs(N, Uw, gp) { const w = Uw * (N === 2 ? .72 : N === 3 ? .66 : .6), h = w / R169; return Array.from({ length: N }, (_, i) => [i * (Uw - w) / Math.max(1, N - 1), i * (h + gp), w, h]); },
  side(N, Uw, gp) { const a = Uw * .64, b = Uw - a - gp, hb = b / R169, c = [[0, 0, a, a / R169]]; for (let i = 0; i < N - 1; i++) c.push([a + gp, i * (hb + gp), b, hb]); return c; },
  funnel(N, Uw, gp) { let y = 0; return Array.from({ length: N }, (_, i) => { const w = Uw * (1 - .14 * i), h = w / R169, r = [(Uw - w) / 2, y, w, h]; y += h + gp; return r; }); },
  twin(N, Uw, gp) { const hw = (Uw - gp) / 2, hh = hw / R169, fh = Uw / R169; let y = 0; const out = [], half = () => { out.push([0, y, hw, hh], [hw + gp, y, hw, hh]); y += hh + gp; };
    if (N === 2) { const w = Uw * .55; out.push([0, 0, Uw, fh], [Uw - w, fh + gp, w, w / R169]); } else if (N === 3) { half(); out.push([0, y, Uw, fh]); } else { out.push([0, 0, Uw, fh]); y = fh + gp; half(); out.push([0, y, Uw, fh]); } return out; },
});
const bandText = (c, D, x, y, w, yEnd, cols, px, color, face) => { if (yEnd - y > px * 5) flow(c, D.art.join(' '), x, y, w, yEnd - y, cols, px * 1.5, px, px * 1.3, color, face || FF.gar, true); }; // kolom artikel di sisa ruang di bawah jendela
const freeText = (c, D, r, px, color, face) => { if (r.w > px * 9 && r.h > px * 4) flow(c, D.art.join(' '), r.x, r.y, r.w, r.h, 1, px * 1.2, px, px * 1.3, color, face || FF.gar, false); }; // isi ruang kosong di sisi jendela dengan teks artikel

function tempo(c, w, h, D, P, K) { // Tempo Doeloe: kertas sepia tua, bingkai ganda, jendela bertangga dengan kolom teks di sisinya
  const s = w / 1000, nar = K.narrow, m = (nar ? 46 : 62) * s, iw = w - 2 * m, W = [], ink = '#2b1d10', ac = P.accent && P.accent !== '#000000' ? P.accent : '#8b2e1a';
  paper(c, w, h, { paper: '#e6d3a8', age: 1.4 }, 41); c.strokeStyle = ink; c.lineWidth = 3.5 * s; c.strokeRect(m * .4, m * .4, w - m * .8, h - m * .8); c.lineWidth = 1 * s; c.strokeRect(m * .58, m * .58, w - m * 1.16, h - m * 1.16);
  let y = m * .95; const mp = (nar ? 11 : 13.5) * s;
  T(c, D.edition.toUpperCase(), m, y + mp, { face: FF.type, px: mp, color: ink, ls: mp * .1, max: iw * .32 }); T(c, D.dateShort.toUpperCase(), w - m, y + mp, { face: FF.type, px: mp, color: ink, align: 'right', ls: mp * .1, max: iw * .32 });
  y += mp + 10 * s; c.fillStyle = ink; c.fillRect(m, y, iw, 3 * s); c.fillRect(m, y + 6 * s, iw, 1 * s); y += 14 * s;
  const mf = FF.cas; let px = (nar ? 100 : 128) * s; c.letterSpacing = s + 'px'; setF(c, mf, px, 'bold'); while (c.measureText(D.mast).width > iw && px > 10) { px -= 1; setF(c, mf, px, 'bold'); } c.letterSpacing = '0px';
  T(c, D.mast, w / 2, y + px * .8, { face: mf, px, color: ink, align: 'center', st: 'bold', ls: s }); y += px * .98 + 4 * s;
  T(c, '✦  ' + D.motto.replace(/"/g, '') + '  ✦', w / 2, y + 14 * s, { face: FF.gar, px: (nar ? 14 : 17) * s, color: ac, align: 'center', st: 'italic', max: iw }); y += 28 * s; c.fillStyle = ink; c.fillRect(m, y, iw, 1.2 * s); c.fillRect(m, y + 4 * s, iw, 3 * s); y += 24 * s;
  const hf = fitLines(c, D.head.toUpperCase(), FF.cas, 'bold', iw, (nar ? 70 : 86) * s, 28 * s, 3); setF(c, FF.cas, hf.px, 'bold'); hf.lines.forEach(l => { T(c, l, w / 2, y + hf.px * .85, { face: FF.cas, px: hf.px, color: ink, align: 'center', st: 'bold', ls: hf.px * .02, max: iw }); y += hf.px * .95; }); y += 8 * s;
  const sp = (nar ? 15 : 20) * s; T(c, D.sub, w / 2, y + sp, { face: FF.gar, px: sp, color: '#4a3520', align: 'center', st: 'italic', max: iw }); y += sp * 1.9; c.fillStyle = ink; c.fillRect(m, y, iw, 1.2 * s); y += 16 * s;
  const F = (nar ? 40 : 52) * s, zh = h - m - F - y, gp = 14 * s; zoneBoxes(c, W, 'stairs', m, y, iw, zh, gp, 5 * s, ink);
  W.forEach(q => { c.strokeStyle = '#e6d3a8'; c.lineWidth = 1.5 * s; c.strokeRect(q.x - 3 * s, q.y - 3 * s, q.w + 6 * s, q.h + 6 * s); });
  const tp = (nar ? 13 : 15) * s, a = W[0], b = W[W.length - 1];
  if (a) freeText(c, D, { x: a.x + a.w + 16 * s, y: a.y, w: m + iw - a.x - a.w - 16 * s, h: a.h }, tp, ink, FF.gar);
  if (b && W.length > 1) freeText(c, D, { x: m, y: b.y, w: b.x - m - 16 * s, h: b.h }, tp, ink, FF.gar);
  const lowT = Math.max(...W.map(q => q.y + q.h)) + 22 * s; bandText(c, D, m, lowT, iw, h - m - F * .8 - 10 * s, nar ? 2 : 3, tp, ink, FF.gar);
  c.fillStyle = ink; c.fillRect(m, h - m - F * .8, iw, 1.2 * s); T(c, D.footer, w / 2, h - m - F * .3, { face: FF.type, px: (nar ? 9.5 : 12) * s, color: ink, align: 'center', max: iw, ls: s * .6 });
  holes(c, W); return W;
}

function tabloid(c, w, h, D, P, K) { // tabloid harian: pita merah raksasa, judul bersorot kuning, 1 foto hero + tumpukan, nomor merah
  const s = w / 1000, nar = K.narrow, m = (nar ? 36 : 48) * s, iw = w - 2 * m, W = [], ink = '#111', red = P.accent && P.accent !== '#000000' ? P.accent : '#d9141e', yel = '#ffe600';
  c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); const bh = (nar ? 130 : 170) * s; c.fillStyle = red; c.fillRect(0, 0, w, bh);
  T(c, brandWord(D) + ' DAILY', w / 2, bh * .78, { face: FF.beb, px: bh * .85, color: '#fff', align: 'center', ls: bh * .02, max: iw }); c.fillStyle = ink; c.fillRect(0, bh, w, 28 * s);
  T(c, D.edition.toUpperCase() + '   ·   ' + D.dateShort.toUpperCase() + '   ·   ' + D.price.toUpperCase(), w / 2, bh + 19 * s, { face: FF.src, px: 12 * s, color: '#fff', align: 'center', ls: 2 * s, max: iw, st: 'bold' });
  let y = bh + 28 * s + 24 * s; const hf = fitLines(c, D.head.toUpperCase(), FF.beb, '', iw * .98, (nar ? 120 : 150) * s, 46 * s, 3);
  hf.lines.forEach(l => { setF(c, FF.beb, hf.px); const lw = c.measureText(l).width + 24 * s; c.fillStyle = yel; c.fillRect(m, y, lw, hf.px * .92); T(c, l, m + 12 * s, y + hf.px * .78, { face: FF.beb, px: hf.px, color: ink, ls: hf.px * .005 }); y += hf.px * .98; }); y += 10 * s;
  const sp = (nar ? 17 : 22) * s; T(c, D.sub, m, y + sp, { face: FF.src, px: sp, color: red, st: 'bold', max: iw * .66 }); const bx = w - m - 56 * s, by = y + sp * .4, R1 = 56 * s;
  c.fillStyle = yel; c.strokeStyle = ink; c.lineWidth = 3 * s; c.beginPath(); for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12, r = i % 2 ? R1 * .78 : R1; c.lineTo(bx + Math.cos(a) * r, by + Math.sin(a) * r); } c.closePath(); c.fill(); c.stroke(); T(c, 'EKSKLUSIF!', bx, by + 7 * s, { face: FF.beb, px: 24 * s, color: red, align: 'center', max: R1 * 1.3 }); y += sp * 1.9 + 8 * s + R1 * .5;
  const F = (nar ? 44 : 56) * s, zh = h - F - y - 14 * s, gp = 12 * s; zoneBoxes(c, W, 'side', m, y, iw, zh, gp, 5 * s, ink);
  W.forEach(q => { c.fillStyle = red; c.beginPath(); c.arc(q.x, q.y, 20 * s, 0, 7); c.fill(); T(c, String(q.n), q.x, q.y + 8 * s, { face: FF.beb, px: 26 * s, color: '#fff', align: 'center' }); });
  const a = W[0], low = Math.max(...W.map(q => q.y + q.h)); if (a) freeText(c, D, { x: a.x, y: a.y + a.h + 16 * s, w: a.w, h: low - a.y - a.h - 16 * s }, (nar ? 14 : 16) * s, ink, FF.src);
  bandText(c, D, m, low + 22 * s, iw, h - F - 12 * s, nar ? 2 : 3, (nar ? 14 : 16) * s, ink, FF.src);
  c.fillStyle = ink; c.fillRect(0, h - F, w, F); T(c, D.footer.toUpperCase(), w / 2, h - F * .38, { face: FF.src, px: (nar ? 10 : 12) * s, color: '#fff', align: 'center', max: iw, ls: 2 * s, st: 'bold' });
  holes(c, W); return W;
}

function pop(c, w, h, D, P, K) { // pesta pop: gradasi magenta-oranye, confetti, judul miring, jendela bertingkat makin kecil dengan bingkai putih bersorot
  const s = w / 1000, nar = K.narrow, m = (nar ? 44 : 60) * s, iw = w - 2 * m, W = [], ink = '#3a0d3a', g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#ff3d8b'); g.addColorStop(.6, '#ff8a3d'); g.addColorStop(1, '#ffc93d'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  const r = rnd(77), cols = ['#ffffff', '#2fe6d1', '#ffe600', '#7a3bff', '#ff3d8b']; for (let i = 0; i < 170; i++) { c.fillStyle = cols[i % 5] + (r() < .5 ? 'cc' : '88'); const x = r() * w, y = r() * h, z = (5 + r() * 14) * s; if (r() < .5) { c.beginPath(); c.arc(x, y, z / 2, 0, 7); c.fill(); } else { c.save(); c.translate(x, y); c.rotate(r() * 6); c.fillRect(-z, -z / 3, z * 2, z * .6); c.restore(); } }
  let y = m * .8; c.fillStyle = ink; const pw = Math.min(iw * .7, 420 * s); c.beginPath(); c.roundRect(m, y, pw, 40 * s, 20 * s); c.fill(); T(c, brandWord(D) + ' PARTY TIMES', m + pw / 2, y + 27 * s, { face: FF.beb, px: 26 * s, color: '#fff', align: 'center', ls: 4 * s, max: pw - 24 * s }); T(c, D.dateShort.toUpperCase(), w - m, y + 27 * s, { face: FF.src, px: 13 * s, color: ink, align: 'right', st: 'bold', ls: 2 * s, max: iw * .26 }); y += 70 * s;
  c.save(); c.translate(w / 2, y); c.rotate(-.045); const hf = fitLines(c, D.head.toUpperCase(), FF.beb, '', iw * .96, (nar ? 130 : 170) * s, 50 * s, 2); setF(c, FF.beb, hf.px); let hy = 0;
  hf.lines.forEach(l => { T(c, l, 5 * s, hy + hf.px * .85 + 5 * s, { face: FF.beb, px: hf.px, color: ink, align: 'center', ls: hf.px * .01 }); T(c, l, 0, hy + hf.px * .85, { face: FF.beb, px: hf.px, color: '#fff', align: 'center', ls: hf.px * .01 }); hy += hf.px * .9; }); c.restore(); y += hy + 14 * s;
  const sp = (nar ? 16 : 22) * s; T(c, D.sub, w / 2, y + sp, { face: FF.src, px: sp, color: ink, align: 'center', st: 'bold', max: iw }); y += sp * 2;
  const F = (nar ? 50 : 66) * s, zh = h - m - F - y; c.save(); c.shadowColor = 'rgba(58,13,58,.45)'; c.shadowBlur = 20 * s; c.shadowOffsetY = 9 * s; zoneBoxes(c, W, 'funnel', m, y, iw, zh, 16 * s, 14 * s, '#fff'); c.restore();
  const b = W[W.length - 1]; if (b) { c.fillStyle = '#ffe600'; c.strokeStyle = ink; c.lineWidth = 3 * s; const bx = Math.min(w - m - 40 * s, b.x + b.w), by = b.y + b.h, R1 = 46 * s; c.beginPath(); for (let i = 0; i < 20; i++) { const a = i * Math.PI / 10, rr = i % 2 ? R1 * .76 : R1; c.lineTo(bx + Math.cos(a) * rr, by + Math.sin(a) * rr); } c.closePath(); c.fill(); c.stroke(); T(c, 'SNAP!', bx, by + 8 * s, { face: FF.beb, px: 26 * s, color: ink, align: 'center', max: R1 * 1.2 }); }
  c.fillStyle = ink; c.beginPath(); c.roundRect(m, h - m - F * .55, iw, 36 * s, 18 * s); c.fill(); T(c, D.footer, w / 2, h - m - F * .55 + 24 * s, { face: FF.src, px: (nar ? 10.5 : 13) * s, color: '#fff', align: 'center', max: iw - 30 * s, ls: s });
  holes(c, W); return W;
}

function brother(c, w, h, D, P, K) { // grid bersih: sisi gelap bertulisan vertikal, judul rata kiri raksasa, jendela 1-2-1 bergantian lebar dan sempit
  const s = w / 1000, nar = K.narrow, sb = (nar ? 78 : 110) * s, m = (nar ? 36 : 50) * s, x0 = sb + m, iw = w - x0 - m, W = [], ink = '#14161c', ac = P.accent && P.accent !== '#000000' ? P.accent : '#ff5a1f';
  c.fillStyle = '#f2f0ea'; c.fillRect(0, 0, w, h); c.fillStyle = ink; c.fillRect(0, 0, sb, h); c.fillStyle = ac; c.fillRect(sb, 0, 10 * s, h);
  c.save(); c.translate(sb * .72, h - m); c.rotate(-Math.PI / 2); T(c, brandWord(D), 0, 0, { face: FF.beb, px: sb * .78, color: '#fff', ls: sb * .08, max: h * .62 }); T(c, D.edition.toUpperCase(), h * .66, 0, { face: FF.src, px: 14 * s, color: ac, ls: 4 * s, st: 'bold', max: h * .25 }); c.restore();
  let y = m * .9; T(c, D.dateShort.toUpperCase() + '  ·  ' + (D.place || '').toUpperCase(), x0, y + 14 * s, { face: FF.src, px: 13 * s, color: ink, ls: 3 * s, st: 'bold', max: iw }); y += 40 * s;
  const hf = fitLines(c, D.head.toUpperCase(), FF.beb, '', iw, (nar ? 130 : 160) * s, 46 * s, 3); hf.lines.forEach(l => { T(c, l, x0, y + hf.px * .85, { face: FF.beb, px: hf.px, color: ink, ls: hf.px * .005, max: iw }); y += hf.px * .9; }); y += 10 * s;
  c.fillStyle = ac; c.fillRect(x0, y, 80 * s, 8 * s); y += 26 * s; const sp = (nar ? 16 : 21) * s, sl = fitLines(c, D.sub, FF.src, '', iw * .9, sp, sp * .7, 2); sl.lines.forEach(l => { T(c, l, x0, y + sl.px, { face: FF.src, px: sl.px, color: '#444' }); y += sl.px * 1.3; }); y += 18 * s;
  const F = (nar ? 36 : 44) * s, zh = h - m - F - y; zoneBoxes(c, W, 'twin', x0, y, iw, zh, 12 * s, 4 * s, ink);
  W.forEach(q => T(c, String(q.n).padStart(2, '0'), q.x + q.w, q.y + q.h + 18 * s, { face: FF.beb, px: 18 * s, color: ac, align: 'right', ls: s }));
  bandText(c, D, x0, Math.max(...W.map(q => q.y + q.h)) + 34 * s, iw, h - m * 1.05, nar ? 1 : 2, (nar ? 13 : 16) * s, '#333', FF.src);
  T(c, D.footer, x0, h - m * .7, { face: FF.src, px: (nar ? 9.5 : 11.5) * s, color: '#666', max: iw, ls: s });
  holes(c, W); return W;
}

const STYLES = {
  'koran-klasik': { label: 'Koran Klasik', fn: news, desc: 'Kertas tua, tinta hitam, masthead serif, kolom artikel', pal: P => ({ ...P }) },
  'koran-modern': { label: 'Koran Modern', fn: news, desc: 'Kertas bersih, pita masthead berwarna, judul sans', pal: P => ({ ...P, mastBand: true, mastFace: P.mastFace && P.mastFace !== 'cas' ? P.mastFace : 'beb' }) },
  majalah: { label: 'Sampul Majalah', fn: mag, desc: 'Foto penuh dengan judul sampul besar dan barcode', pal: P => ({ ...P }) },
  'film-strip': { label: 'Film Strip', fn: film, desc: 'Strip film hitam dengan lubang sprocket dan nomor frame', stripsOnPage: true, pal: P => ({ ...P }) },
  polaroid: { label: 'Polaroid Scrapbook', fn: polaroid, desc: 'Foto polaroid miring di atas kertas kraft dengan selotip', pal: P => ({ ...P, paper: P.polPaper || '#d9c3a0', ink: '#3b2a1a', accent: '#a4452c', age: .8 }) },
  nyt: { label: 'Koran Besar NYT', fn: nyt, desc: 'Gaya koran besar New York Times: masthead tebal, telinga kotak, aturan tipis-tebal', pal: P => ({ ...P, paper: '#f7f4ec', ink: '#111111', age: .25 }) },
  futuristik: { label: 'Futuristik Neon', fn: futur, desc: 'Gelap, grid HUD, neon cyan-magenta, jendela selang-seling', pal: P => ({ ...P, paper: '#04050d' }) },
  retro: { label: 'Retro 70-an', fn: retro, desc: 'Pita matahari terbenam, krem hangat, bingkai coklat tebal', pal: P => ({ ...P, paper: '#f4e6c8' }) },
  artdeco: { label: 'Art Deco Emas', fn: artdeco, desc: 'Biru malam, kipas emas, bingkai ganda ala Great Gatsby', pal: P => ({ ...P, paper: '#0d1830' }) },
  'bingkai-gambar': { label: 'Bingkai dari Gambar', fn: bingkai, desc: 'Pakai gambar bingkai sendiri (ChatGPT/Canva), teks bisa diubah', pal: P => ({ ...P, paper: '#222222' }) },
  vogue: { label: 'Sampul Fashion', fn: vogue, tiles: 'cover', desc: 'Masthead serif raksasa, foto hero penuh, baris foto kecil, judul besar ala majalah mode', pal: P => ({ ...P }) },
  beauty: { label: 'Beauty Editorial', fn: beauty, tiles: 'stag', desc: 'Blush dan krim, judul serif italic, foto selang-seling kiri-kanan', pal: P => ({ ...P }) },
  fashion: { label: 'Fashion Grid', fn: fashion, tiles: 'collage', desc: 'Warna pekat, tipografi sans besar, kolase jendela asimetris', pal: P => ({ ...P }) },
  tempo: { label: 'Tempo Doeloe', fn: tempo, tiles: 'stairs', desc: 'Kertas sepia tua, bingkai ganda, jendela bertangga dengan kolom teks di sisinya', pal: P => ({ ...P }) },
  tabloid: { label: 'Tabloid Harian', fn: tabloid, tiles: 'side', desc: 'Pita merah raksasa, judul bersorot kuning, foto hero dan tumpukan bernomor', pal: P => ({ ...P }) },
  pop: { label: 'Pesta Pop', fn: pop, tiles: 'funnel', desc: 'Gradasi magenta-oranye, confetti, judul miring, jendela makin kecil bersorot', pal: P => ({ ...P }) },
  brother: { label: 'Brother Grid', fn: brother, tiles: 'twin', desc: 'Sisi gelap bertulisan vertikal, judul rata kiri, jendela 1-2-1 lebar dan sempit', pal: P => ({ ...P }) },
  editorial: { label: 'Editorial Minimal', fn: editorial, desc: 'Putih bersih, garis tipis, judul italic besar', pal: P => ({ ...P }) },
};

// bangun satu template penuh: kanvas bingkai, daftar jendela foto, XML, pratinjau.
function buildTemplate0(fmtKey, styleKey, D, P, ill) {
  const F = FORMATS[fmtKey], st = STYLES[styleKey], p = st.pal(P), cv = document.createElement('canvas'); cv.width = F.w; cv.height = F.h; const c = cv.getContext('2d');
  let grid = F.grid; if (!grid && st.stripsOnPage && !F.kios) grid = [2, 1]; const [gc, gr] = grid || [1, 1], cw = F.w / gc, ch = F.h / gr, wins = [];
  for (let j = 0; j < gr; j++) for (let i = 0; i < gc; i++) {
    window.CELL = { w: cw, h: ch }; c.save(); c.translate(i * cw, j * ch); c.beginPath(); c.rect(0, 0, cw, ch); c.clip();
    const ww = st.fn(c, cw, ch, D, p, { narrow: cw / ch < .62, ill }); c.restore(); ww.forEach(q => wins.push({ ...q, x: q.x + i * cw, y: q.y + j * ch }));
    if (grid && i > 0) { c.fillStyle = 'rgba(0,0,0,.35)'; [0, F.h - 30].forEach(yy => c.fillRect(i * cw - 1, yy, 2, 30)); }
  }
  if (gc * gr === 1 && window.WIN_OVR && window.WIN_COUNT > 3 && !st.tiles) for (let i = 3; i < WIN_COUNT; i++) { const o = WIN_OVR[i]; if (!o) continue; const q = { x: o.x * cw, y: o.y * ch, w: o.w * cw, h: o.h * ch, n: i + 1 }, bw = 8 * cw / 1000; c.fillStyle = p.ink; c.fillRect(q.x - bw, q.y - bw, q.w + 2 * bw, q.h + 2 * bw); c.clearRect(q.x, q.y, q.w, q.h); wins.push(q); }
  return { single: gc * gr === 1, canvas: cv, wins, xml: toXml(F, `Vixv ${st.label}${window.WIN_COUNT && WIN_COUNT !== 3 ? ' ' + WIN_COUNT + ' Foto' : ''}${styleKey === 'bingkai-gambar' && window.FRAME && FRAME.tag ? ' ' + FRAME.tag : ''} - ${D.eventLabel} - ${F.name}`, wins, p.paper), pal: p };
}
function toXml(F, name, wins, bg) {
  const q = s => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'), A = 'IsVisible="True" Opacity="100" ShadowEnabled="False" ShadowColor="#FF000000" ShadowDepth="10" ShadowRadius="20" ShadowDirection="-45"', fn = name + ' Frame.png';
  const col = '#FF' + bg.slice(1).toUpperCase(), els = [`    <Image Name="${q(name + ' Frame')}" ${A} Width="${F.w}" Height="${F.h}" Top="0" Left="0" ImagePath="${q(fn)}" KeepAspect="True" Thickness="0" StrokeColor="#FF000000" ZIndex="${wins.length + 1}" />`];
  wins.forEach((w, k) => els.push(`    <Photo Name="Photo ${w.n}${k >= 3 ? ' (' + (k + 1) + ')' : ''}" ${A} Width="${Math.round(w.w)}" Height="${Math.round(w.h)}" Top="${Math.round(w.y)}" Left="${Math.round(w.x)}" ImagePath="" KeepAspect="True" Thickness="0" StrokeColor="#FF000000" PhotoNumber="${w.n}" Rotation="${w.rot || 0}" ZIndex="${k + 1}" />`));
  return `<?xml version="1.0" encoding="UTF-8"?>\n<Template Name="${q(name)}" Width="${F.w}" Height="${F.h}" Dimensions="0" Resolution="300" BackgroundColor="${col}" print_2_per_page="False" PrintToSecondaryPrinter="False" IsLegacy="True">\n  <Elements>\n${els.join('\n')}\n  </Elements>\n</Template>\n`;
}
function previewCanvas(t, max = 900) { // bingkai di atas foto contoh berwarna
  const F = t.canvas, k = Math.min(1, max / Math.max(F.width, F.height)), cv = document.createElement('canvas'); cv.width = Math.round(F.width * k); cv.height = Math.round(F.height * k); const c = cv.getContext('2d'); c.fillStyle = '#777'; c.fillRect(0, 0, cv.width, cv.height);
  t.wins.forEach((w, i) => { const g = c.createLinearGradient(w.x * k, w.y * k, (w.x + w.w) * k, (w.y + w.h) * k); g.addColorStop(0, ['#7d9db5', '#c79d86', '#8fae8a'][i % 3]); g.addColorStop(1, '#4a4f58'); c.save(); c.translate((w.x + w.w / 2) * k, (w.y + w.h / 2) * k); c.rotate((w.rot || 0) * Math.PI / 180); c.fillStyle = g; c.fillRect(-w.w * k / 2, -w.h * k / 2, w.w * k, w.h * k); c.fillStyle = 'rgba(255,255,255,.55)'; c.font = `bold ${Math.min(w.w, w.h) * k * .5}px sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(w.n, 0, 0); c.restore(); });
  c.drawImage(F, 0, 0, cv.width, cv.height); return cv;
}

// jumlah foto 2/3/4: bangun biasa lalu susun ulang jendela di area yang sama. Format kios: SEMUA jendela 16:9 (sesuai kamera landscape).
const WIN_AR = 16 / 9;
function presetFor(N, styleKey, wins, cw, ch) {
  const f = wins.map(q => ({ x: q.x / cw, y: q.y / ch, w: q.w / cw, h: q.h / ch })), R = WIN_AR;
  if (STYLES[styleKey].tiles && window.ZONE) { const z = window.ZONE, zw = z.w * cw, zh = z.h * ch; return tileFit(STYLES[styleKey].tiles, N, z.x * cw, z.y * ch, zw, zh, Math.max(10, cw * .012)).map(q => ({ x: q.x / cw, y: q.y / ch, w: q.w / cw, h: q.h / ch })); }
  if (styleKey === 'majalah') { // sampul: hero 16:9 selebar halaman + kotak kecil 16:9 bertumpuk dari bawah kanan
    const hh = cw / R / ch, hero = { x: 0, y: Math.max(.17, .555 - hh), w: 1, h: hh }, out = [hero];
    const sm = f[1], sh = sm.w * cw / R / ch, gp = .012, bottom = f[2].y + f[2].h;
    for (let i = 0; i < N - 1; i++) out.push({ x: sm.x, y: bottom - sh * (N - 1 - i) - gp * (N - 2 - i), w: sm.w, h: sh });
    return out;
  }
  const x0 = Math.min(...f.map(q => q.x)), y0 = Math.min(...f.map(q => q.y)), x1 = Math.max(...f.map(q => q.x + q.w)), y1 = Math.max(...f.map(q => q.y + q.h));
  const Uw = (x1 - x0) * cw, Uh = (y1 - y0) * ch, gp = Math.max(10, cw * .014), cand = [];
  const fit = cells => { const W = Math.max(...cells.map(c => c[0] + c[2])), H = Math.max(...cells.map(c => c[1] + c[3])), k = Math.min(1, Uw / W, Uh / H), ox = (Uw - W * k) / 2; return cells.map(c => [ox + c[0] * k, c[1] * k, c[2] * k, c[3] * k]); };
  { const h = Uw / R, cells = []; for (let i = 0; i < N; i++) cells.push([0, i * (h + gp), Uw, h]); cand.push(fit(cells)); } // tumpuk, lebar penuh (diskalakan agar muat)
  if (N >= 3) { const k = N - 1, sw = (Uw - gp * (k - 1)) / k, sh = sw / R, hh = Uw / R, cells = [[0, 0, Uw, hh]]; for (let i = 0; i < k; i++) cells.push([i * (sw + gp), hh + gp, sw, sh]); cand.push(fit(cells)); } // 1 besar + baris kecil
  if (N === 4) { const sw = (Uw - gp) / 2, sh = sw / R, cells = []; for (let i = 0; i < 4; i++) cells.push([(i % 2) * (sw + gp), Math.floor(i / 2) * (sh + gp), sw, sh]); cand.push(fit(cells)); } // 2x2
  const area = cs => cs.reduce((t, c) => t + c[2] * c[3], 0); let cells = cand.sort((p, q) => area(q) - area(p))[0];
  const used = Math.max(...cells.map(c => c[1] + c[3])), dy = styleKey === 'film-strip' ? (Uh - used) / 2 : 0;
  return cells.map(c => ({ x: x0 + c[0] / cw, y: y0 + (c[1] + dy) / ch, w: c[2] / cw, h: c[3] / ch }));
}
function buildTemplate(fmtKey, styleKey, D, P, ill) {
  const F = FORMATS[fmtKey], kios = F.kios && styleKey !== 'polaroid';
  const N = kios ? (window.WANT_COUNT || 3) : (window.WANT_COUNT && window.WANT_COUNT !== 3 && styleKey !== 'polaroid' ? window.WANT_COUNT : null);
  window.WIN_COUNT = null; window.NO_CAPS = false;
  if (!N) return buildTemplate0(fmtKey, styleKey, D, P, ill);
  const saved = window.WIN_OVR; let t = buildTemplate0(fmtKey, styleKey, D, P, ill);
  if (!t.single) return t;
  const auto = !window.WIN_OVR || window.WIN_OVR.length !== N;
  if (auto) window.WIN_OVR = presetFor(N, styleKey, t.wins, t.canvas.width, t.canvas.height);
  window.WIN_COUNT = N; window.NO_CAPS = true;
  t = buildTemplate0(fmtKey, styleKey, D, P, ill); window.NO_CAPS = false; window.WIN_COUNT = null; if (auto) window.WIN_OVR = saved; return t;
}
