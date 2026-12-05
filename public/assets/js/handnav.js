/**
 * Kontrol sensor tangan OPSIONAL untuk kios tanpa layar sentuh.
 * Aktif hanya bila settings.hand_control = true (atau ?handsim=1 untuk uji tanpa kamera).
 * Mendeteksi tangan (Human/TF.js, lokal di /assets/vendor/human), lalu menerjemahkannya jadi
 * klik / pointerdown+pointerup yang sudah dipahami main.js. Tidak mengubah main.js.
 * Gestur: telunjuk = kursor; tahan 1 dtk di tombol = klik; cubit = klik (atau seret = geser);
 * sapu telapak = geser frame; telapak 1 dtk di welcome = mulai; kepalan 1 dtk = kembali.
 */
(() => {
  'use strict';
  const SIM = /[?&]handsim=1/.test(location.search);
  let DWELL = 1100; const HOLD = 1000, GO = 800, LOST_MS = 700, FPS_MS = 66; // ~15 fps
  const REG = { x0: 0.12, w: 0.76, y0: 0.10, h: 0.75 };     // bagian bingkai kamera yang dipetakan ke seluruh layar
  const SEL = 'button:not(.is-selected),a[href],[data-count],[data-kiosk-back],.template-frame:not(.is-selected),[role=button],.share-icon-button';
  const $ = (s) => document.querySelector(s);
  const clamp = (v) => Math.max(0, Math.min(1, v));

  const S = { on: false, W: innerWidth, H: innerHeight, asp: 4 / 3, seen: 0, pose: 'none', cx: 0, cy: 0, cat: 'None', since: 0, pinchOn: false, npStart: 0, pinchPrev: 0, hist: [], palm: [], trk: [], vt: [], palmSince: 0, palmHeld: 0, fc: null, nf: 0, go: null, sw: null, palmT: -1e9,
    dwellEl: null, dwellT: 0, armed: true, lastClick: { x: -999, y: -999 }, holdT: { palm: 0, fist: 0 }, cool: 0, pinch: null, pinchGap: 0,
    screen: '', screenT: 0, usedT: 0, idleT: 0, status: 'Memuat sensor…' };
  let cursor, ring, hint, hintBody, dot, label, camBox, camV, camC, camTag, ownVideo = null, ownStream = null, human = null;

  // ---------- klasifikasi tangan dari 21 titik (x,y ternormalisasi, koordinat video mentah) ----------
  const d = (a, b) => Math.hypot((a.x - b.x) * S.asp, a.y - b.y);
  const d3 = (a, b) => Math.hypot((a.x - b.x) * S.asp, a.y - b.y, ((a.z || 0) - (b.z || 0)) * S.asp); // 3D: bedakan jempol yang menumpuk telunjuk di gambar vs benar-benar bersentuhan
  function classify(P) {
    const ext = (t, p) => d(P[t], P[0]) > d(P[p], P[0]) * 1.1;
    const f = [ext(8, 6), ext(12, 10), ext(16, 14), ext(20, 18)];
    const n = f.filter(Boolean).length, size = d(P[0], P[9]) || 0.1;
    // cubit gaya Meta Quest: ujung jempol menyentuh ujung telunjuk (jari lain boleh rileks/menekuk); telunjuk tidak boleh menekuk ke telapak (itu kepalan)
    // ambang masuk ketat (0,25), keluar longgar (0,45) agar tidak berkedip; telapak terbuka (menurut model) tidak pernah dihitung cubit
    const pinch = S.cat !== 'Open_Palm' && d3(P[4], P[8]) < size * (S.pinchOn ? 0.45 : 0.25) && d(P[8], P[0]) > d(P[6], P[0]) * 0.95;
    S.pinchOn = pinch;
    if (pinch) return 'pinch';
    if (S.cat === 'Closed_Fist') return 'fist';
    if (S.cat === 'Open_Palm') return 'palm';
    return pinch ? 'pinch' : n === 4 ? 'palm' : n === 0 ? 'fist' : 'point';
  }
  // jumlah jari terangkat 0..5 (ibu jari dihitung bila menjauh dari telapak)
  function fingers(P) {
    const ext = (t, p) => d(P[t], P[0]) > d(P[p], P[0]) * 1.1, size = d(P[0], P[9]) || 0.1;
    const th = d(P[4], P[17]) > d(P[3], P[17]) * 1.08 && d(P[4], P[5]) > size * 0.55;
    return [ext(8, 6), ext(12, 10), ext(16, 14), ext(20, 18), th].filter(Boolean).length;
  }
  // buang deteksi palsu (mis. wajah): skor tinggi, proporsi telapak wajar, ukuran wajar, dan 3 frame berturut-turut
  function plausible(P, h) {
    const L = d(P[0], P[9]), W = d(P[5], P[17]); if (!L || (h.fingerScore ?? 1) < 0.55 || h.score < 0.12) return false;
    const r = W / L, reach = d(P[0], P[12]) / L, ys = P.map((p) => p.y), ht = Math.max(...ys) - Math.min(...ys);
    // skor detektor rendah itu wajar untuk telunjuk/kepalan, jadi dijaga lewat bentuk telapak (wajah: rasio ~0,17)
    return r > (h.score >= 0.6 ? 0.25 : 0.45) && r < 1.6 && reach > 0.9 && reach < 3.2 && ht > 0.1 && ht < 0.9;
  }
  const toScreen = (p) => ({ x: clamp((1 - p.x - REG.x0) / REG.w) * S.W, y: clamp((p.y - REG.y0) / REG.h) * S.H }); // cermin horizontal

  // ---------- target klik ----------
  function findTarget(x, y) {
    const ok = (c) => c && !c.disabled && !c.closest('.is-hidden');
    const hit = document.elementFromPoint(x, y)?.closest(SEL);
    if (ok(hit)) return hit;
    const m = S.W * 0.04; let best = null, bd = 1e9; // magnet: target terdekat dalam margin 4% lebar layar
    for (const c of document.querySelectorAll(SEL)) {
      if (!ok(c)) continue;
      const r = c.getBoundingClientRect();
      if (!r.width || x < r.left - m || x > r.right + m || y < r.top - m || y > r.bottom + m) continue;
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
      if (!c.contains(document.elementFromPoint(Math.min(Math.max(cx, 0), S.W - 1), Math.min(Math.max(cy, 0), S.H - 1)))) continue; // tertutup lapisan lain
      const dd = Math.hypot(cx - x, cy - y);
      if (dd < bd) { bd = dd; best = c; }
    }
    return best;
  }
  const activity = () => { const n = Date.now(); if (n - S.idleT > 1000) { S.idleT = n; window.pbApp?.touchIdle?.(); } };
  function click(el) {
    if (!el) return;
    S.usedT = performance.now(); activity();
    cursor.classList.add('hn-tap'); setTimeout(() => cursor.classList.remove('hn-tap'), 350);
    el.click();
  }
  function swipe(dir, x0, x1) { // dir +1 = frame berikut (seperti seret ke kiri)
    const g = $('#template-frame-list'); if (!g) return false;
    const y = S.H * 0.5, o = { bubbles: true, pointerId: 77, pointerType: 'touch', clientY: y };
    if (x0 == null) { x0 = S.W * (dir > 0 ? 0.7 : 0.3); x1 = S.W * (dir > 0 ? 0.3 : 0.7); }
    g.dispatchEvent(new PointerEvent('pointerdown', { ...o, clientX: x0 }));
    window.dispatchEvent(new PointerEvent('pointerup', { ...o, clientX: x1 }));
    S.usedT = performance.now(); activity();
    return true;
  }
  // saat foto sedang diambil (tombol Mulai nonaktif) semua gestur diabaikan: gerakan berpose tidak boleh membatalkan atau mengulang sesi
  const busy = () => S.screen === 'camera' && !!$('#btn-start')?.disabled;

  // ---------- goresan (swipe) ----------
  // Ayunan awal (tangan ditarik ke arah berlawanan dulu) dan ayunan balik tidak boleh terbaca sebagai swipe:
  // tiap goresan ditahan 0,3 dtk; bila goresan berlawanan datang dalam 0,45 dtk, yang lebih CEPAT menang (swipe asli lebih cepat dari ayunan awal/balik).
  const OPP = { L: 'R', R: 'L', U: 'D', D: 'U' };
  function stroke(c, now) {
    const T = S.sk ||= { prev: null, v: { x: 0, y: 0 }, cur: null, pend: null };
    if (!c) { endStroke(now); T.prev = null; T.v = { x: 0, y: 0 }; return; }
    if (T.prev) {
      const dt = Math.max(16, now - T.prev.t), vx = (c.x - T.prev.x) / dt * 1000 / S.W, vy = (c.y - T.prev.y) / dt * 1000 / S.H;
      T.v = { x: T.v.x * 0.5 + vx * 0.5, y: T.v.y * 0.5 + vy * 0.5 };
      const sp = Math.hypot(T.v.x, T.v.y);
      if (sp > 0.3) {
        if (Math.abs(T.v.x) < Math.abs(T.v.y) * 1.2) { if (T.cur && now - T.cur.tl > 120) endStroke(now); T.prev = { x: c.x, y: c.y, t: now }; return; } // bukan gerak mendatar
        const dir = T.v.x < 0 ? 'L' : 'R';
        if (T.cur && T.cur.dir !== dir) endStroke(now);
        if (!T.cur) T.cur = { dir, x0: T.prev.x, y0: T.prev.y, peak: 0, t: now };
        T.cur.peak = Math.max(T.cur.peak, sp); T.cur.x1 = c.x; T.cur.y1 = c.y; T.cur.tl = now;
      } else if (T.cur && now - T.cur.tl > 100) endStroke(now);
    }
    T.prev = { x: c.x, y: c.y, t: now };
  }
  function endStroke(now) {
    const T = S.sk, c = T && T.cur; if (!c) return; T.cur = null;
    const dx = Math.abs(c.x1 - c.x0), dy = Math.abs(c.y1 - c.y0), horiz = c.dir === 'L' || c.dir === 'R';
    (S.dbg ||= []).push(['end', c.dir, Math.round(dx), Math.round(c.peak * 100) / 100, Math.round(now % 100000)]);
    if (horiz ? dx < S.W * 0.1 || c.peak < 0.4 : true) return; // terlalu pendek / terlalu pelan: bukan swipe sengaja
    if (now < S.cool) return; // sedang jeda sesudah geser/klik
    const ls = S.lastSwipe; if (ls && now - ls.t < 1300 && c.dir === OPP[ls.dir]) return; // ayunan BALIK sesudah swipe: bukan swipe baru
    const st = { dir: c.dir, dist: horiz ? dx : dy, peak: c.peak, t: now };
    if (T.pend && T.pend.dir === OPP[st.dir] && now - T.pend.t < 450) { if (st.peak > T.pend.peak) T.pend = st; } // yang lebih cepat menang
    else T.pend = st;
  }
  function flush(now = performance.now()) {
    const T = S.sk; if (!S.on || !T || busy()) { if (T) { T.cur = null; T.pend = null; } return; }
    if (T.cur && now - T.cur.tl > 130) endStroke(now);
    const p = T.pend; if (!p || now - p.t < 150) return; T.pend = null;
    if (!$('#template-frame-list')) return;
    const n = p.dist >= S.W * 0.5 ? 2 : 1; // satu swipe = satu frame (dua bila sangat lebar): mudah ditebak, animasi mulus
    for (let i = 0; i < n; i++) setTimeout(() => window.pbApp?.shiftFrame(p.dir === 'L' ? 1 : -1), i * 350);
    S.usedT = now; activity(); S.cool = Math.max(S.cool, now + 900 + n * 300); S.dwellEl = null; S.lastSwipe = { dir: p.dir, t: now };
  }

  // ---------- mesin gestur: dipanggil tiap frame deteksi ----------
  function feed(P, now = performance.now()) {
    if (!S.on) return;
    if (!P) { if (now - S.seen > 220) stroke(null, now); if (now - S.seen > LOST_MS) lost(); return; }
    S.seen = now;
    const pose = classify(P) === 'fist' ? 'fist' : 'open'; // hanya dua keadaan: kepalan = jeda (diam), selain itu = aktif
    if (S.pose === 'none') S.since = now;
    const ctr = toScreen({ x: (P[0].x + P[5].x + P[9].x + P[13].x + P[17].x) / 5, y: (P[0].y + P[5].y + P[9].y + P[13].y + P[17].y) / 5 }); // pusat telapak: stabil, tidak ikut jari menekuk
    if (S.pose === 'none') { S.cx = ctr.x; S.cy = ctr.y; }
    S.pose = pose;
    if (pose === 'open') { S.cx += (ctr.x - S.cx) * 0.35; S.cy += (ctr.y - S.cy) * 0.35; }
    activity(); ui(pose, now);
    const ready = pose === 'open' && now - S.since > 600 && now - S.screenT > 800 && !busy();

    // 1) geser kiri/kanan (hanya di layar frame)
    stroke(ready ? ctr : null, now);

    // 2) PILIH: arahkan kursor ke tombol dan tahan sampai lingkaran penuh
    if (!S.armed && Math.hypot(S.cx - S.lastClick.x, S.cy - S.lastClick.y) > S.W * 0.07) S.armed = true; // setelah klik, keluar dulu dari tombol
    let prog = 0, tgt = null;
    if (ready && S.armed && now > S.cool) {
      tgt = findTarget(S.cx, S.cy);
      if (tgt !== S.dwellEl) { S.dwellEl = tgt; S.dwellT = now; }
      if (tgt) { prog = (now - S.dwellT) / (tgt.classList.contains('numpad-key') ? 650 : DWELL); if (prog >= 1) { const key = tgt.classList.contains('numpad-key'); click(tgt); S.armed = key; S.lastClick = { x: S.cx, y: S.cy }; S.dwellEl = null; S.cool = now + (key ? 350 : 700); prog = 0; } }
    } else { S.dwellEl = null; }
    $('.hn-target')?.classList.remove('hn-target'); if (tgt && prog > 0) tgt.classList.add('hn-target');
    ring.style.strokeDashoffset = String(100 - Math.round(clamp(prog) * 100));
  }
  function lost() {
    if (S.pose === 'none') return;
    S.pose = 'none'; S.dwellEl = null; S.pinch = null; S.palm = []; S.sk = null; S.fc = null; S.go = null; S.holdT = { palm: 0, fist: 0 };
    $('.hn-target')?.classList.remove('hn-target');
    cursor.classList.remove('hn-on'); hint.classList.remove('hn-compact'); dot.classList.remove('hn-ok'); label.textContent = S.status === 'ok' ? '' : S.status;
  }

  // ---------- UI ----------
  // satu baris pendek per layar: ikon = aksi
  const HINTS = {
    welcome: [['🖐', 'angkat tangan'], ['👉', 'arahkan'], ['⏳', 'tahan']],
    frames: [['👋', 'geser'], ['👉', 'arahkan'], ['⏳', 'tahan']],
    other: [['👉', 'arahkan'], ['⏳', 'tahan']],
  };
  const hintFor = (sc) => HINTS[sc] || HINTS.other;
  const screenName = () => $('#btn-welcome-start') ? 'welcome' : $('[data-count]') ? 'count' : $('#template-frame-list') ? 'frames'
    : $('#btn-start') ? 'camera' : $('#btn-simpan') ? 'editor' : $('#btn-send-wa') ? 'share' : $('#btn-kembali') ? 'success' : 'other';
  function ui(pose, now) {
    cursor.classList.add('hn-on'); cursor.dataset.pose = pose; dot.classList.add('hn-ok'); label.textContent = '';
    cursor.style.transform = `translate(${S.cx}px,${S.cy}px)`;
  }
  function tick() { // tiap 500 ms: petunjuk mengikuti layar, meringkas bila sudah dipakai
    const s = screenName(), now = performance.now();
    if (s !== S.screen) { S.screen = s; S.screenT = now; hintBody.innerHTML = hintFor(s).map(([i, t]) => `<span class="hn-row"><b>${i}</b>${t}</span>`).join(''); }
    const seen = S.pose !== 'none';
    hint.classList.toggle('hn-compact', seen && now - S.screenT > 7000 && now - S.usedT < 20000);
    S.W = innerWidth; S.H = innerHeight;
  }
  function build() {
    document.head.insertAdjacentHTML('beforeend', '<link rel="stylesheet" href="/assets/css/handnav.css">');
    document.body.classList.add('hand-on');
    document.body.insertAdjacentHTML('beforeend',
      '<div id="hn-cursor" aria-hidden="true"><svg viewBox="-36 -36 72 72"><circle class="hn-bg" r="30"/><circle id="hn-ring" r="30" pathLength="100" stroke-dasharray="100" stroke-dashoffset="100"/></svg><i></i></div>' +
      '<div id="hn-cam"><video muted playsinline></video><canvas width="320" height="240"></canvas><span id="hn-cam-tag">Tangan?</span></div>' +
      '<div id="hn-hint" aria-live="polite"><div class="hn-status"><b id="hn-dot"></b><span id="hn-label"></span></div><div id="hn-body"></div></div>');
    cursor = $('#hn-cursor'); ring = $('#hn-ring'); hint = $('#hn-hint'); hintBody = $('#hn-body'); dot = $('#hn-dot'); label = $('#hn-label');
    label.textContent = S.status;
    camBox = $('#hn-cam'); camV = camBox.querySelector('video'); camC = camBox.querySelector('canvas'); camTag = $('#hn-cam-tag');
  }
  // kotak kecil pratinjau kamera + kerangka tangan (dicerminkan lewat CSS), supaya jelas sensor aktif dan tangan terbaca
  const BONES = [[0,1,2,3,4],[0,5,6,7,8],[0,9,10,11,12],[0,13,14,15,16],[0,17,18,19,20]];
  function preview(v, P) {
    if (!camV) return;
    if (camV.srcObject !== v.srcObject) { camV.srcObject = v.srcObject; camV.play().catch(() => {}); }
    const g = camC.getContext('2d'), W = camC.width = v.videoWidth ? 320 : 320, H = camC.height = Math.round(320 * v.videoHeight / v.videoWidth) || 240;
    camBox.style.aspectRatio = W + '/' + H; g.clearRect(0, 0, W, H);
    camBox.classList.toggle('hn-hit', !!P);
    camTag.textContent = P ? S.nf ? '🖐 ' + S.nf + ' jari' : { point: '☝️ Telunjuk', pinch: '🤏 Cubit', palm: '✋ Telapak', fist: '✊ Kepalan' }[S.pose] || 'Tangan' : 'Tunjukkan tangan';
    if (!P) return;
    g.lineWidth = 3; g.strokeStyle = '#4ade80'; g.fillStyle = '#ffd98a';
    for (const b of BONES) { g.beginPath(); b.forEach((i, k) => (k ? g.lineTo : g.moveTo).call(g, P[i].x * W, P[i].y * H)); g.stroke(); }
    for (const p of P) { g.beginPath(); g.arc(p.x * W, p.y * H, 4, 0, 7); g.fill(); }
  }

  // ---------- kamera + deteksi ----------
  const kioskVideo = () => ['#pb-video', '#welcome-camera'].map($).find((v) => v && v.srcObject && v.readyState >= 2 && v.videoWidth);
  async function frameSource() {
    const kv = kioskVideo();
    if (kv) { if (ownStream) { ownStream.getTracks().forEach((t) => t.stop()); ownStream = null; } return kv; } // pakai stream kios, tanpa kamera kedua
    if (!ownStream) {
      ownStream = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }, audio: false });
      ownVideo ||= Object.assign(document.createElement('video'), { muted: true, playsInline: true });
      ownVideo.srcObject = ownStream; await ownVideo.play().catch(() => {});
    }
    return ownVideo.videoWidth ? ownVideo : null;
  }
  // MediaPipe Gesture Recognizer (lokal): jauh lebih tepat untuk kepalan, telapak, dan telunjuk. Cadangan: Human.
  async function startSensor() {
    try { await startMediaPipe(); } catch (e) { console.warn('MediaPipe gagal, pakai Human:', e); await startHuman(); }
  }
  async function startMediaPipe() {
    const V = '/assets/vendor/mediapipe/', vis = await import(V + 'vision_bundle.mjs'), fs = await vis.FilesetResolver.forVisionTasks(V + 'wasm');
    const make = (delegate) => vis.GestureRecognizer.createFromOptions(fs, { baseOptions: { modelAssetPath: V + 'gesture.dat', delegate }, runningMode: 'VIDEO', numHands: 3,
      minHandDetectionConfidence: 0.5, minHandPresenceConfidence: 0.5, minTrackingConfidence: 0.5 });
    let gr; try { gr = await make('GPU'); } catch { gr = await make('CPU'); }
    S.status = 'ok'; let err = 0, lastT = -1, sticky = null;
    const loop = async () => {
      const t0 = performance.now();
      try {
        if (!document.hidden) {
          const v = await frameSource();
          if (v && v.currentTime !== lastT) {
            lastT = v.currentTime; S.asp = v.videoWidth / v.videoHeight;
            const r = gr.recognizeForVideo(v, t0); let P = null, best = -1;
            // ramai: hanya SATU tangan yang dipakai = yang paling besar/dekat kamera (tangan jauh < 9% tinggi gambar diabaikan); tetap pada tangan itu bila masih ada
            (r.landmarks || []).forEach((L, i) => {
              const K = L.map((p) => ({ x: p.x, y: p.y, z: p.z })), sz = d(K[0], K[9]);
              const g = r.gestures[i] && r.gestures[i][0];
              const near = sticky && Math.hypot(K[9].x - sticky.x, K[9].y - sticky.y) < 0.2 ? 0.03 : 0; // bonus untuk tangan yang sama
              if (sz >= 0.09 && sz + near > best) { best = sz + near; P = K; S.cat = g && g.score > 0.55 ? g.categoryName : 'None'; }
            });
            sticky = P ? { x: P[9].x, y: P[9].y } : null;
            S.ok = P ? (S.ok || 0) + 1 : 0; if (S.ok < 2) P = null; // 2 frame berturut-turut
            feed(P); preview(v, P);
          }
        }
        err = 0; S.status = 'ok';
      } catch (e) { if (!err++) console.warn('handnav:', e); S.status = 'Kamera tidak bisa dipakai'; if (S.pose === 'none') label.textContent = S.status; }
      setTimeout(loop, err ? 3000 : Math.max(0, FPS_MS - (performance.now() - t0)));
    };
    loop();
  }
  async function startHuman() {
    const mod = await import('/assets/vendor/human/human.esm.js');
    const Human = mod.default || mod.Human;
    human = new Human({ modelBasePath: '/assets/vendor/human/models/', backend: 'webgl', debug: false, async: true, warmup: 'none',
      filter: { enabled: false }, face: { enabled: false }, body: { enabled: false }, object: { enabled: false }, gesture: { enabled: false }, segmentation: { enabled: false },
      hand: { enabled: true, maxDetected: 2, iouThreshold: 0.2, minConfidence: 0.12, landmarks: true, skipFrames: 4, skipTime: 120 } });
    await human.load();
    S.status = 'ok';
    const cv = document.createElement('canvas'), cx = cv.getContext('2d', { willReadFrequently: true });
    let err = 0;
    const loop = async () => {
      const t0 = performance.now();
      try {
        if (!document.hidden) {
          const v = await frameSource();
          if (v) {
            cv.width = 320; cv.height = Math.round(320 * v.videoHeight / v.videoWidth); S.asp = v.videoWidth / v.videoHeight;
            cx.drawImage(v, 0, 0, cv.width, cv.height);
            const r = await human.detect(cv); let P = null, hs = 0;
            for (const h of r.hand || []) { // kandidat terbaik yang bentuknya benar-benar tangan
              const K = h.keypoints.map((p) => ({ x: p[0] / cv.width, y: p[1] / cv.height }));
              if (plausible(K, h)) { P = K; hs = h.score; break; }
            }
            S.ok = P ? (S.ok || 0) + 1 : 0; if (S.ok < (hs < 0.4 ? 3 : 2)) P = null; // baru muncul / skor rendah: tunggu beberapa frame
            feed(P); preview(v, P);
          }
        }
        err = 0; S.status = 'ok';
      } catch (e) { if (!err++) console.warn('handnav:', e); S.status = 'Kamera tidak bisa dipakai'; if (S.pose === 'none') label.textContent = S.status; }
      setTimeout(loop, err ? 3000 : Math.max(0, FPS_MS - (performance.now() - t0))); // galat kamera: coba lagi tiap 3 dtk, tanpa banjir log
    };
    loop();
  }

  // ---------- simulasi (uji tanpa kamera): __handnavPose('point'|'pinch'|'palm'|'fist', sx, sy) ----------
  // sx,sy = posisi telunjuk di layar (0..1). Mengembalikan 21 titik mentah seperti keluaran detektor (belum dicermin).
  function synth(pose, sx, sy) {
    const mcp = [[-0.04, -0.12], [0, -0.13], [0.04, -0.12], [0.08, -0.10]]; // telunjuk, tengah, manis, kelingking (u,v)
    const ext = { palm: [1, 1, 1, 1], point: [1, 0, 0, 0], pinch: [0, 1, 1, 1].map((v, i) => i === 0 ? 1 : v), fist: [0, 0, 0, 0] }[pose];
    const U = [[0, 0], [-0.03, -0.03], [-0.05, -0.06], [-0.07, -0.08], [-0.09, -0.10]]; // wrist + jempol 1..4
    const pts = [U[0], U[1], U[2], U[3], U[4]];
    mcp.forEach(([u, v], i) => { const e = ext[i]; pts.push([u, v], [u, v + (e ? -0.05 : -0.03)], [u, v + (e ? -0.08 : 0)], [u, v + (e ? -0.11 : 0.03)]); });
    if (pose === 'pinch') pts[4] = [pts[8][0] + 0.01, pts[8][1]];
    if (pose === 'fist') pts[4] = [-0.03, -0.1];
    const ix = 1 - (REG.x0 + sx * REG.w), iy = REG.y0 + sy * REG.h, ids = [0, 5, 9, 13, 17], t = [ids.reduce((a, i) => a + pts[i][0], 0) / 5, ids.reduce((a, i) => a + pts[i][1], 0) / 5]; // sx,sy = pusat telapak
    return pts.map(([u, v]) => ({ x: ix - (u - t[0]) / (4 / 3), y: iy + (v - t[1]) }));
  }
  function exposeSim() {
    window.__handnavFeed = (P) => { S.asp = 4 / 3; feed(P); };
    window.__handnavPose = (pose, sx, sy) => { S.asp = 4 / 3; feed(synth(pose, sx, sy)); };
    window.__handnavSynth = synth;
    window.__handnavFingers = (pose) => fingers(synth(pose, .5, .5));
    window.__handnavDbg = () => S.dbg;
    window.__handnavState = () => ({ pose: S.pose, cx: Math.round(S.cx), cy: Math.round(S.cy), screen: S.screen, armed: S.armed });
  }

  async function init() {
    let enabled = SIM;
    if (!SIM) {
      try { const d = (await (await fetch('/api/settings.php')).json()).data || {}; enabled = !!d.hand_control; DWELL = Math.min(3000, Math.max(500, +d.hand_dwell_ms || 1100)); } catch { enabled = false; }
    }
    if (!enabled) return; // mati: tidak ada perubahan apa pun pada kios
    build(); S.on = true; tick(); setInterval(tick, 500); setInterval(() => flush(), 80);
    if (SIM) { S.status = 'ok'; label.textContent = 'Mode simulasi'; exposeSim(); return; }
    if (!navigator.mediaDevices?.getUserMedia) { S.status = 'Kamera tidak tersedia'; label.textContent = S.status; return; }
    try { await startSensor(); label.textContent = ''; }
    catch (e) { console.warn('handnav gagal:', e); S.status = 'Sensor tangan gagal dimuat'; label.textContent = S.status; }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
