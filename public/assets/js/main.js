/**
 * Photo Booth PHP - Main Page Logic
 * Kiosk flow: Welcome → Frame → Camera → Review → Share → Success
 */

// Kiosk idle auto-return: on these phases, with no touch for the timeout,
// the session resets to the welcome screen (a gentle toast counts down first).
const IDLE_TIMEOUT_MS = 90000;        // layar bagikan
const IDLE_SUCCESS_TIMEOUT_MS = 30000; // success screen (nothing left to do)
const IDLE_WARN_MS = 10000;           // toast appears this long before reset
const IDLE_PHASES = ['share', 'success'];
const CONFETTI_MS = 2400;

class PhotoBoothApp {
  constructor() {
    this.phase = 'welcome';
    this.photos = [];
    this.finalImage = "";
    this.frameUsed = "frame_2";
    this.frameMeta = {}; this.mode = null; this.photoCount = null; this.cat = 'all'; this.maxSlides = 6;
    this.activeFrameUrl = "";
    this.availableFrames = {
      frame_1: "/assets/frames/frame_1.png",
      frame_2: "/assets/frames/frame_2.png",
      frame_3: "/assets/frames/frame_3.png",
      frame_4: "/assets/frames/frame_4.png",
      frame_5: "/assets/frames/frame_5.png",
    };
    this.siteName = "Photo Booth";
    // Welcome screen assets: shipped defaults, overridable from admin settings
    // (welcome_video_url / welcome_frame_url / welcome_button_url).
    this.welcomeVideoUrl = "/assets/welcome/background-frame-welcome.mp4";
    this.welcomeFrameUrl = "/assets/welcome/background-frame-welcome.png";
    this.welcomeButtonUrl = "/assets/welcome/tombol-start.png";
    this.publicBaseUrl = window.location.origin;
    this.name = "";
    this.whatsapp = "";
    this.result = null;
    this.loading = false;
    this.sendingWA = false;
    this.error = "";
    this.camera = null;
    this.editor = null;
    this.configLoaded = false;
    this.configPromise = null;
    this.welcomeStream = null;
    this.welcomeShimmerFrame = null;
    this.welcomeShimmerLastTime = 0;
    this.welcomeShimmerCanvas = null;
    this.welcomeShimmerContext = null;
    this.welcomeShimmerParticles = [];
    this.selectedFilter = "brightness"; // none, grayscale, sepia, brightness
    this.captureAspect = 1947 / 1527; // overwritten once the active frame's real slot ratio is detected
  }

  init() {
    this.bindNavEvents();
    // tema welcome per kios (dari remote.js setelah daftar sidik jari) dan putar layar: gambar ulang welcome
    const redraw = () => { if (this.phase === 'welcome') this.renderPhase(); };
    window.addEventListener('pb-kiosk', redraw);
    window.matchMedia('(orientation: landscape)').addEventListener('change', redraw);
    this.startIdleWatch();
    // Render the welcome screen immediately with shipped defaults so the
    // kiosk never shows a blank page while waiting on the database/API.
    this.renderPhase();
    // Welcome sudah dirender langsung oleh PHP supaya tidak menunggu database.
    // Konfigurasi dimuat paralel dan baru diwajibkan ketika masuk pemilihan frame.
    this.configPromise = this.loadConfig().then(() => {
      if (this.phase === 'welcome') { if (this.welcomeThemeSetting) document.querySelector('.welcome-land')?.setAttribute('data-theme', this.welcomeTheme()); this.applyWelcomeAssets(); }
      else if (this.phase === 'template' || this.phase === 'camera') this.renderPhase();
    });
  }

  async loadConfig() {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 20000); // lewat tunnel/internet lambat 2,5 dtk terlalu pendek: frame, jumlah foto, dan tombol Cetak hilang (welcome sudah dirender PHP, jadi tidak ada layar kosong)
    try {
      const res = await fetch('/api/settings.php', { signal: controller.signal });
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.data) {
          window.pbCfg = data.data; // pengaturan admin (hitung mundur, jeda, waktu diam) dibaca kamera & layar bagikan
          this.frameUsed = data.data.active_frame || 'frame_2';
          // Server list is the source of truth (admin may delete/upload frames);
          // keep the shipped defaults only if the server returns none.
          const serverFrames = data.data.available_frames || {};
          const en = data.data.enabled_frames; // admin: frame yang boleh tayang (kosong = semua)
          const shown = Array.isArray(en) && en.length ? Object.fromEntries(Object.entries(serverFrames).filter(([k]) => en.includes(k) || k === data.data.active_frame)) : serverFrames;
          if (Object.keys(shown).length) this.availableFrames = shown;
          this.frameMeta = data.data.frame_meta || {};
          this.maxSlides = Math.min(9, Math.max(3, parseInt(data.data.max_slides, 10) || 6));
          this.printButton = data.data.print_button !== false;
          if (!this.availableFrames[this.frameUsed]) {
            this.frameUsed = Object.keys(this.availableFrames)[0] || 'frame_2';
          }
          this.siteName = data.data.site_name || 'Photo Booth';
          this.welcomeVideoUrl = data.data.welcome_video_url || this.welcomeVideoUrl;
          this.welcomeFrameUrl = data.data.welcome_frame_url || this.welcomeFrameUrl;
          this.welcomeButtonUrl = data.data.welcome_button_url || this.welcomeButtonUrl;
          this.welcomeThemeSetting = data.data.welcome_theme || '';
          const configuredBase = (data.data.base_url || '').replace(/\/$/, '');
          this.publicBaseUrl = configuredBase && configuredBase !== 'http://localhost:8000'
            ? configuredBase
            : window.location.origin;
          this.activeFrameUrl = this.availableFrames[this.frameUsed] || '';
        }
      }
    } catch {}
    clearTimeout(timeoutId);
    this.configLoaded = true;
    await this.loadCaptureAspect();
  }

  /**
   * Figure out the active frame's photo-slot aspect ratio so the live
   * camera preview can crop to match exactly what the final framed photo
   * will look like — otherwise the frame (often landscape-shaped slots)
   * crops portrait selfie photos much tighter than what was previewed.
   */
  async loadCaptureAspect() {
    const fallbackAspect = 1947 / 1527; // frame_2's known slot ratio
    try {
      const frameUrl = this.activeFrameUrl || '/assets/frames/' + this.frameUsed + '.png';
      if (window.detectFrameGeometry) {
        const { slots } = await window.detectFrameGeometry(frameUrl);
        if (slots && slots.length) {
          const avg = slots.reduce((sum, s) => sum + s.width / s.height, 0) / slots.length;
          this.captureAspect = avg;
          return;
        }
      }
    } catch {}
    this.captureAspect = fallbackAspect;
  }

  backButtonMarkup(target, label) {
    return `
      <button type="button" class="kiosk-back-button" data-kiosk-back="${target}" aria-label="${label}">
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
          <path d="M15 18l-6-6 6-6"></path>
        </svg>
      </button>
    `;
  }

  bindNavEvents() {
    document.addEventListener("click", async (e) => {
      const modeBtn = e.target.closest('[data-mode]');
      if (modeBtn) { this.mode = modeBtn.dataset.mode; this.photoCount = null; this.cat = 'all'; this.renderPhase(); return; }
      const countBtn = e.target.closest('[data-count]');
      if (countBtn) { const n = +countBtn.dataset.count; if (!e.isTrusted || n === this.cntSel) { this.photoCount = n; this.cat = 'all'; this.renderPhase(); } else { this.cntSel = n; this.updateCountGallery(); } return; }
      if (e.target.closest('#btn-pick-count')) { this.photoCount = this.cntSel; this.cat = 'all'; this.renderPhase(); return; }
      const catBtn = e.target.closest('[data-cat]');
      if (catBtn) { this.cat = catBtn.dataset.cat; this.renderPhase(); return; }
      const backButton = e.target.closest('[data-kiosk-back]');
      if (backButton && backButton.dataset.kioskBack === 'count') { this.photoCount = null; this.cat = 'all'; this.renderPhase(); return; }
      if (backButton && backButton.dataset.kioskBack === 'mode') { this.mode = null; this.photoCount = null; this.cat = 'all'; this.renderPhase(); return; }
      if (backButton) {
        this.goToPhase(backButton.dataset.kioskBack);
        return;
      }
      // Detail phase buttons
      if (e.target.id === "btn-simpan" || e.target.closest("#btn-simpan")) {
        this.handleSimpan();
      }
      if (e.target.id === "btn-back-to-camera") {
        this.goToPhase("camera");
      }
      if (e.target.id === "btn-next-template" || e.target.closest("#btn-next-template")) {
        this.goToPhase("camera");
      }
      if (e.target.id === "btn-frame-prev" || e.target.closest("#btn-frame-prev")) {
        this.shiftFrame(-1);
      }
      if (e.target.id === "btn-frame-next" || e.target.closest("#btn-frame-next")) {
        this.shiftFrame(1);
      }
      if (e.target.id === "btn-welcome-start" || e.target.closest("#btn-welcome-start")) {
        this.mode = null; this.photoCount = null; this.cat = 'all';
        this.goToPhase("template");
      }
      const scrollArrow = e.target.closest(".scroll-arrow");
      if (scrollArrow) this.scrollTools(scrollArrow);
      const toolTab = e.target.closest("[data-tool-tab]");
      if (toolTab) this.showToolTab(toolTab.dataset.toolTab);
      const stickerCat = e.target.closest("[data-sticker-cat]");
      if (stickerCat) this.showStickerCat(stickerCat.dataset.stickerCat);
      const stickerBtn = e.target.closest("[data-sticker]");
      if (stickerBtn) this.editor?.layer?.add(stickerBtn.dataset.sticker);
      const stickerAct = e.target.closest("[data-sticker-action]");
      if (stickerAct) this.handleStickerAction(stickerAct.dataset.stickerAction);
      const filterChip = e.target.closest(".filter-chip");
      if (filterChip) {
        this.selectedFilter = filterChip.dataset.filter;
        document.querySelectorAll('.filter-chip').forEach((chip) => {
          chip.classList.toggle('is-selected', chip === filterChip);
        });
        this.editor?.setFilter(this.selectedFilter);
      }
      // Share phase buttons
      if (e.target.id === "btn-send-wa" || e.target.closest("#btn-send-wa")) {
        this.showWaAuto();
      }
      if (e.target.id === "btn-close-wa-form" || e.target.closest("#btn-close-wa-form")) {
        this.hideWhatsAppForm();
      }
      if (e.target.id === "btn-submit-wa" || e.target.closest("#btn-submit-wa")) {
        this.handleSendWhatsApp();
      }
      if (e.target.id === "btn-toggle-numpad" || e.target.closest("#btn-toggle-numpad")) {
        this.toggleNumpad();
      }
      if (e.target.id === "wa-whatsapp-input") {
        this.showNumpad();
      }
      if (e.target.closest(".numpad-key")) {
        this.handleNumpadKey(e.target.closest(".numpad-key").dataset.key);
      }
      if (e.target.id === "btn-qr" || e.target.closest("#btn-qr")) {
        this.showQRCode();
      }
      if (e.target.id === "btn-close-qr" || e.target.closest("#btn-close-qr")) {
        this.showQRCode();
      }
      if (e.target.closest("#btn-print")) this.printPhoto();
      // Success phase
      if (e.target.id === "btn-kembali" || e.target.closest("#btn-kembali")) {
        this.handleReset();
      }
      // Frame selection
      if (e.target.closest(".frame-thumb")) {
        const frameKey = e.target.closest(".frame-thumb").dataset.frame;
        if (frameKey) this.selectFrame(frameKey);
      }
      if (e.target.closest(".frame-dot")) {
        const frameKey = e.target.closest(".frame-dot").dataset.frame;
        if (frameKey) this.selectFrame(frameKey);
      }
    });
    document.addEventListener("input", (e) => {
      if (e.target.name === "wa-whatsapp") this.whatsapp = e.target.value;
    });
  }

  handleCameraComplete(shots) {
    if (!shots || shots.length === 0) return;
    this.camera?.destroy();
    this.camera = null;
    this.photos = shots;
    this.goToPhase("detail");
  }

  goToPhase(phase, options = {}) {
    if (this.phase === 'welcome' && phase !== 'welcome') {
      this.stopWelcomeCamera();
      // Release the looping background video's decoder (6MB mp4) off-welcome.
      const bg = document.querySelector('.welcome-background-video');
      if (bg) { bg.pause(); bg.removeAttribute('src'); bg.load(); }
    }
    if (this.phase === 'detail' && phase !== 'detail') this.editor = null;
    if (this.phase === 'camera' && phase !== 'camera') {
      this.camera?.destroy();
      this.camera = null;
    }
    this.phase = phase;
    this.touchIdle();
    this.renderPhase();
  }

  // ──────────────────────────────────────────────────────────────
  // IDLE AUTO-RETURN
  // ──────────────────────────────────────────────────────────────
  touchIdle() {
    this.lastActivity = Date.now();
    this.hideIdleToast();
  }

  startIdleWatch() {
    this.lastActivity = Date.now();
    ['pointerdown', 'keydown', 'touchstart'].forEach((type) => {
      document.addEventListener(type, () => this.touchIdle(), { capture: true, passive: true });
    });
    setInterval(() => this.checkIdle(), 1000);
  }

  checkIdle() {
    if (!IDLE_PHASES.includes(this.phase) || this.loading || this.sendingWA) {
      this.hideIdleToast();
      return;
    }
    const c = window.pbCfg || {}, num = (v, d, lo, hi) => Math.min(hi, Math.max(lo, +v || d)) * 1000;
    const limit = this.phase === 'success' ? num(c.idle_success_sec, 30, 10, 600) : num(c.idle_share_sec, 90, 20, 900);
    const left = limit - (Date.now() - this.lastActivity);
    if (left <= 0) {
      this.hideIdleToast();
      this.handleReset();
    } else if (left <= IDLE_WARN_MS) {
      this.showIdleToast(Math.ceil(left / 1000));
    }
  }

  showIdleToast(seconds) {
    let toast = document.getElementById('idle-toast');
    if (!toast) {
      toast = document.createElement('div');
      toast.id = 'idle-toast';
      toast.className = 'idle-toast';
      toast.setAttribute('role', 'status');
      document.body.appendChild(toast);
    }
    toast.innerHTML = `Kembali ke awal dalam <b>${seconds}</b> detik<small>Sentuh layar untuk lanjut</small>`;
  }

  hideIdleToast() {
    document.getElementById('idle-toast')?.remove();
  }

  // ──────────────────────────────────────────────────────────────
  // CONFETTI (success screen): one small canvas, self-removing
  // ──────────────────────────────────────────────────────────────
  launchConfetti() {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const canvas = document.createElement('canvas');
    canvas.className = 'confetti-canvas';
    const W = canvas.width = Math.min(window.innerWidth, 1080) / 2;
    const H = canvas.height = Math.min(window.innerHeight, 1920) / 2;
    document.body.appendChild(canvas);
    const ctx = canvas.getContext('2d');
    const colors = ['#f2c77c', '#fff3d6', '#ffffff', '#5da8ff', '#ff8fb1', '#9be7c4'];
    const bits = Array.from({ length: 90 }, () => ({
      x: W / 2 + (Math.random() - .5) * W * .3,
      y: H * .55,
      vx: (Math.random() - .5) * 9,
      vy: -(5 + Math.random() * 9),
      w: 3 + Math.random() * 4,
      h: 5 + Math.random() * 6,
      rot: Math.random() * 6.28,
      vr: (Math.random() - .5) * .4,
      color: colors[(Math.random() * colors.length) | 0],
    }));
    const start = performance.now();
    const tick = (now) => {
      const t = now - start;
      if (t > CONFETTI_MS || !canvas.isConnected) { canvas.remove(); return; }
      ctx.clearRect(0, 0, W, H);
      ctx.globalAlpha = Math.min(1, (CONFETTI_MS - t) / 600);
      for (const b of bits) {
        b.vy += .28; b.vx *= .995; b.x += b.vx; b.y += b.vy; b.rot += b.vr;
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.rot);
        ctx.fillStyle = b.color;
        ctx.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
        ctx.restore();
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  renderPhase() {
    const mount = document.getElementById("phase-mount");
    if (!mount) return;

    document.body.classList.toggle('welcome-mode', this.phase === 'welcome');
    document.body.classList.toggle('immersive-mode', this.phase !== 'welcome');

    if (this.phase === "welcome") {
      this.renderWelcomePhase(mount);
    } else if (this.phase === "template") {
      this.renderTemplatePhase(mount);
    } else if (this.phase === "camera") {
      document.documentElement.style.setProperty('--frame-ar', String(this.frameAr(this.frameUsed)));
      mount.innerHTML = `
        <section class="camera-page-shell">
          ${this.backButtonMarkup('template', 'Kembali pilih frame')}
          <div id="camera-mount" class="camera-screen"></div>
        </section>
      `;
      this.camera?.destroy();
      this.camera = new PhotoCamera({
        onComplete: (shots) => this.handleCameraComplete(shots),
        captureAspect: this.captureAspect,
        frameUrl: this.activeFrameUrl || '/assets/frames/' + this.frameUsed + '.png',
        filter: this.selectedFilter,
      });
      this.camera.init();
    } else if (this.phase === "detail") {
      this.renderDetailPhase(mount);
    } else if (this.phase === "share") {
      this.renderSharePhase(mount);
    } else if (this.phase === "success") {
      this.renderSuccessPhase(mount);
    }
  }

  /** Layar landscape (kios lebar/tablet): welcome HTML/CSS sendiri; potret tetap memakai welcome 9:16. */
  isLandscape() { return window.matchMedia('(orientation: landscape) and (min-width: 700px)').matches; }

  welcomeTheme() {
    const t = (window.PB_KIOSK && window.PB_KIOSK.theme) || this.welcomeThemeSetting || 'aurora';
    return /^[a-z0-9_-]{1,20}$/.test(t) ? t : 'aurora';
  }

  renderWelcomeLandscape(mount) {
    document.body.classList.add('welcome-land-on');
    mount.innerHTML = `
      <section class="welcome-shell welcome-land" data-theme="${this.esc(this.welcomeTheme())}" aria-label="Selamat datang di ${this.esc(this.siteName)}">
        <div class="wl-bg" aria-hidden="true"><i></i><i></i><i></i></div>
        <div class="wl-copy">
          <p class="wl-kicker">Photo Booth</p>
          <h1 class="wl-title">${this.esc(this.siteName)}</h1>
          <p class="wl-sub">Berfoto seru, hasilnya langsung jadi dan bisa dibawa pulang.</p>
          <ol class="wl-steps"><li><b>1</b>Pilih frame</li><li><b>2</b>Berpose</li><li><b>3</b>Simpan &amp; bagikan</li></ol>
          <button id="btn-welcome-start" class="wl-start" aria-label="Mulai photo booth"><span>Sentuh untuk mulai</span><svg viewBox="0 0 24 24" width="34" height="34" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>
        </div>
        <div class="wl-cam">
          <div class="welcome-camera-placeholder" aria-hidden="true">Menyiapkan kamera…</div>
          <video class="welcome-camera" id="welcome-camera" autoplay playsinline muted aria-label="Live camera preview"></video>
        </div>
      </section>`;
    this.startWelcomeCamera();
  }

  renderWelcomePhase(mount) {
    document.body.classList.remove('welcome-land-on');
    if (this.isLandscape()) return this.renderWelcomeLandscape(mount);
    mount.innerHTML = `
      <section class="welcome-shell" aria-label="Selamat datang di ${this.esc(this.siteName)}">
        <img class="welcome-frame-overlay" src="${this.esc(this.welcomeFrameUrl)}" alt="" aria-hidden="true" />
        <video class="welcome-background-video" loop playsinline preload="none" data-src="${this.esc(this.welcomeVideoUrl)}" aria-hidden="true"></video>
        <div class="welcome-camera-placeholder" aria-hidden="true">Menyiapkan kamera…</div>
        <video class="welcome-camera" id="welcome-camera" autoplay playsinline muted aria-label="Live camera preview"></video>
        <div class="welcome-camera-fx" aria-hidden="true"></div>
        <canvas class="welcome-shimmer-canvas" aria-hidden="true"></canvas>
        <button id="btn-welcome-start" class="welcome-start-button" aria-label="Mulai photo booth">
          <img src="${this.esc(this.welcomeButtonUrl)}" alt="Touch to start" />
        </button>
      </section>
    `;
    this.applyWelcomeAssets();
    this.startWelcomeBackgroundVideo();
    this.startWelcomeCamera();
  }

  /** Push the (possibly admin-customised) welcome asset URLs into the DOM. */
  applyWelcomeAssets() {
    const q = (u) => String(u).replace(/["\\]/g, '');
    document.documentElement.style.setProperty('--welcome-frame-url', `url("${q(this.welcomeFrameUrl)}")`);
    const overlay = document.querySelector('.welcome-frame-overlay');
    if (overlay && overlay.getAttribute('src') !== this.welcomeFrameUrl) overlay.setAttribute('src', this.welcomeFrameUrl);
    const btn = document.querySelector('#btn-welcome-start img');
    if (btn && btn.getAttribute('src') !== this.welcomeButtonUrl) btn.setAttribute('src', this.welcomeButtonUrl);
    const video = document.querySelector('.welcome-background-video');
    if (video && video.dataset.src !== this.welcomeVideoUrl) {
      video.dataset.src = this.welcomeVideoUrl;
      if (video.getAttribute('src')) {
        video.classList.remove('is-ready');
        video.src = this.welcomeVideoUrl;
        video.load();
      }
    }
  }

  startWelcomeBackgroundVideo() {
    const video = document.querySelector('.welcome-background-video');
    if (!video || video.src) return;
    const loadVideo = () => {
      if (!video.isConnected || this.phase !== 'welcome') return;
      video.src = video.dataset.src;
      video.addEventListener('canplay', () => {
        video.classList.add('is-ready');
        video.muted = false;
        video.volume = 1;
        video.play().catch(() => {
          video.muted = true;
          video.play().catch(() => {});
        });
      }, { once:true });
      const enableAudio = () => {
        if (!video.isConnected) return;
        video.muted = false;
        video.volume = 1;
        video.play().catch(() => {});
      };
      document.addEventListener('pointerdown', enableAudio, { once:true, capture:true });
      document.addEventListener('keydown', enableAudio, { once:true, capture:true });
      video.load();
    };
    if (document.readyState === 'complete') setTimeout(loadVideo, 120);
    else window.addEventListener('load', () => setTimeout(loadVideo, 120), { once:true });
  }

  async startWelcomeCamera() {
    this.startWelcomeBackgroundVideo();
    const video = document.getElementById('welcome-camera');
    if (!video || !navigator.mediaDevices?.getUserMedia) return;

    this.stopWelcomeCamera();
    this.startWelcomeShimmerEffect();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: this.isLandscape() ? 1280 : 640 },
          height: { ideal: this.isLandscape() ? 720 : 360 },
          aspectRatio: { ideal: 16 / 9 },
          facingMode: 'user',
        },
        audio: false,
      });

      // Permission can resolve after the visitor has already tapped Start.
      if (this.phase !== 'welcome' || !document.body.contains(video)) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }

      this.welcomeStream = stream;
      video.srcObject = stream;
      await video.play().catch(() => {});
      video.closest('.welcome-shell')?.classList.add('is-camera-ready');
    } catch (error) {
      console.warn('Welcome camera unavailable:', error);
      video.closest('.welcome-shell')?.classList.add('is-camera-unavailable');
    }
  }

  stopWelcomeCamera() {
    if (this.welcomeShimmerFrame) cancelAnimationFrame(this.welcomeShimmerFrame);
    this.welcomeShimmerFrame = null;
    this.welcomeShimmerLastTime = 0;
    this.welcomeShimmerCanvas = null;
    this.welcomeShimmerContext = null;
    this.welcomeShimmerParticles = [];
    if (this.welcomeStream) {
      this.welcomeStream.getTracks().forEach((track) => track.stop());
      this.welcomeStream = null;
    }
    const video = document.getElementById('welcome-camera');
    if (video) video.srcObject = null;
  }

  startWelcomeShimmerEffect() {
    const canvas = document.querySelector('.welcome-shimmer-canvas');
    if (!canvas) return;
    const width = 280;
    const height = 500;
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) return;
    this.welcomeShimmerCanvas = canvas;
    this.welcomeShimmerContext = context;
    this.welcomeShimmerParticles = Array.from({ length: 40 }, (_, index) => ({
      progress: Math.random(),
      speed: .008 + Math.random() * .014,
      lane: index % 3,
      phase: Math.random() * Math.PI * 2,
      radius: .42 + Math.random() * 1.05,
      alpha: .28 + Math.random() * .62,
      gold: Math.random() > .58,
    }));

    const draw = (time) => {
      if (this.phase !== 'welcome' || !canvas.isConnected || !this.welcomeShimmerContext) return;
      this.welcomeShimmerFrame = requestAnimationFrame(draw);
      if (time - this.welcomeShimmerLastTime < 42) return;
      const delta = Math.min(80, time - (this.welcomeShimmerLastTime || time)) / 1000;
      this.welcomeShimmerLastTime = time;
      context.clearRect(0, 0, width, height);
      context.globalCompositeOperation = 'lighter';

      this.welcomeShimmerParticles.forEach((particle) => {
        particle.progress = (particle.progress + particle.speed * delta) % 1;
        const x = particle.progress * width;
        const arch = Math.pow(particle.progress - .5, 2) * height * .16;
        const wave = Math.sin(particle.progress * Math.PI * (2.25 + particle.lane * .28) + particle.phase) * (7 + particle.lane * 2);
        const y = height * (.065 + particle.lane * .055) + arch + wave;
        const twinkle = .38 + .62 * Math.abs(Math.sin(time * .0008 + particle.phase));
        const opacity = particle.alpha * twinkle;

        // Soft halo + core instead of shadowBlur (shadowBlur is very slow on weak GPUs).
        const rgb = particle.gold ? '255,222,166' : '255,255,250';
        context.fillStyle = `rgba(${rgb},${opacity * .22})`;
        context.beginPath();
        context.arc(x, y, particle.radius * 3, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = `rgba(${rgb},${opacity})`;
        context.beginPath();
        context.arc(x, y, particle.radius, 0, Math.PI * 2);
        context.fill();
      });
      context.globalCompositeOperation = 'source-over';
    };

    this.welcomeShimmerFrame = requestAnimationFrame(draw);
  }

  // TEMPLATE PHASE: choose the frame before opening the camera
  // ── pengelompokan frame: jumlah foto (2/3/4), kategori acara/merek, rasio ──
  nice(t) { return (t || '').split('-').map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' '); }
  frameN(key) { return (this.frameMeta[key] || {}).n || 3; }
  frameAr(key) { const m = this.frameMeta[key]; return m && m.w && m.h ? m.w / m.h : 9 / 16; }
  frameCats(key) { // ['e:idul-fitri', 'b:lunaray'] dari kunci gaya__merek__acara[__rasio]
    const P = key.split('__'); if (P.length < 3) return [];
    const ev = P[2].replace(/-(2|4)foto|-edit/g, ''); const c = ['e:' + ev]; if (P[1] && P[1] !== 'umum') c.push('b:' + P[1]); return c;
  }
  catLabel(c) {
    const icons = { 'ulang-tahun': '🎂', 'idul-fitri': '🌙', 'natal-tahun-baru': '🎄', pernikahan: '💍', wisuda: '🎓', 'kunjungan-pabrik': '🏭', 'peluncuran-produk': '🚀', 'gathering-kantor': '🤝' };
    const v = c.slice(2); return c[0] === 'e' ? (icons[v] ? icons[v] + ' ' : '') + this.nice(v) : '🏷️ ' + this.nice(v);
  }
  frameMode(key) { return this.frameAr(key) > .62 ? 'print' : 'sosmed'; } // A4/A5 = cetak, 9:16 = sosmed
  modeKeys() { return Object.keys(this.availableFrames); } // semua frame tayang; cetak atau posting ditentukan rasio frame, bukan pilihan tamu
  renderModePhase(mount, modes) {
    const info = { print: ['🖨️', 'Cetak', 'Kertas A5 / A4', 'Hasil dicetak, rasio kertas'], sosmed: ['📱', 'Sosial Media', 'Layar penuh 9:16', 'Langsung enak di-post'] };
    mount.innerHTML = `
      <section class="choice-screen template-screen">
        ${this.backButtonMarkup('welcome', 'Kembali ke halaman awal')}
        <div class="choice-heading"><h1>Hasil fotonya untuk apa?</h1><p>Pilih salah satu</p></div>
        <div class="count-grid">${modes.map((m) => `
          <button class="count-card" data-mode="${m}">
            <b>${info[m][0]}</b><span style="font-weight:800;font-size:1.25rem">${info[m][1]}</span>
            <small>${info[m][2]}</small><small>${info[m][3]}</small>
          </button>`).join('')}</div>
      </section>`;
  }
  visibleKeys() {
    return this.keysFor(this.photoCount);
  }
  keysFor(n) { return this.modeKeys().filter((k) => this.frameN(k) === n).slice(0, this.maxSlides); } // batas dari admin (default 6, maks 9)

  renderCountPhase(mount, counts) { // karusel yang sama dengan pilihan frame; tombol HP tetap 2/3/4 (cmd count:N)
    if (!counts.includes(this.cntSel)) this.cntSel = counts[0];
    mount.innerHTML = `
      <section class="choice-screen template-screen">
        ${this.backButtonMarkup('welcome', 'Kembali')}
        <div class="choice-heading"><h1>Mau berapa foto?</h1></div>
        <p class="tpl-label" id="tpl-label"></p>
        <div id="cnt-big" style="text-align:center;font-size:clamp(1.6rem,5vw,2.6rem);font-weight:900;color:#fff;line-height:1;margin:.6rem 0 -.4rem;position:relative;z-index:5"></div>
        <div class="template-gallery" id="template-frame-list">${counts.map((n) => { const k = this.keysFor(n)[0]; return `
          <button class="frame-thumb template-frame" data-count="${n}" style="--ar:${this.frameAr(k)}" aria-label="${n} foto">
            <span class="template-frame-art"><img src="${this.availableFrames[k]}" alt="${n} foto" decoding="async" draggable="false" /></span>
          </button>`; }).join('')}</div>
        <div class="template-action-dock">
          <div class="gallery-navigation">
            <button id="btn-frame-prev" class="gallery-arrow" aria-label="Sebelumnya">&#8592;</button>
            <div class="gallery-dots">${counts.map((n) => `<button class="frame-dot" data-cdot="${n}" aria-label="${n} foto"></button>`).join('')}</div>
            <button id="btn-frame-next" class="gallery-arrow" aria-label="Berikutnya">&#8594;</button>
          </div>
          <button id="btn-pick-count" class="kiosk-button">Pilih <span id="cnt-n"></span> foto <span>→</span></button>
        </div>
      </section>`;
    this.updateCountGallery(); this.bindTemplateGestures();
  }

  updateCountGallery() {
    const cards = [...document.querySelectorAll('.template-frame[data-count]')], ns = cards.map((c) => +c.dataset.count), sel = Math.max(0, ns.indexOf(this.cntSel));
    cards.forEach((c, i) => {
      let o = i - sel; if (o > ns.length / 2) o -= ns.length; if (o < -ns.length / 2) o += ns.length;
      c.dataset.position = String(Math.max(-2, Math.min(2, o))); c.classList.toggle('is-hidden', Math.abs(o) > 2);
      c.classList.toggle('is-selected', i === sel); c.setAttribute('aria-pressed', i === sel);
      c.querySelector('.template-check')?.remove(); if (i === sel) c.insertAdjacentHTML('beforeend', '<span class="template-check" aria-hidden="true">&#10003;</span>');
    });
    document.querySelectorAll('.frame-dot[data-cdot]').forEach((d) => d.classList.toggle('is-selected', +d.dataset.cdot === this.cntSel));
    const lab = document.getElementById('tpl-label'); if (lab) lab.innerHTML = `<b>${this.cntSel} foto</b> · ${this.keysFor(this.cntSel).length} pilihan frame`;
    const big = document.getElementById('cnt-big'); if (big) big.textContent = this.cntSel + ' foto per frame'; const fit = () => { const c = document.querySelector('.template-frame[data-count].is-selected img'); if (!c) return; big.style.transform = ''; const d = c.getBoundingClientRect().top - big.getBoundingClientRect().bottom - 30; big.style.transform = 'translateY(' + Math.max(0, d) + 'px)'; }; cancelAnimationFrame(this._fitRaf); const t0 = performance.now(); const loop = () => { fit(); if (performance.now() - t0 < 1500) this._fitRaf = requestAnimationFrame(loop); }; loop();
    const t = document.getElementById('cnt-n'); if (t) t.textContent = this.cntSel;
  }

  renderTemplatePhase(mount) {
    const counts = [...new Set(this.modeKeys().map((k) => this.frameN(k)))].sort();
    if (this.photoCount === null || !counts.includes(this.photoCount)) {
      if (counts.length > 1) return this.renderCountPhase(mount, counts);
      this.photoCount = counts[0] || 3;
    }
    const frameKeys = this.visibleKeys();
    if (frameKeys.length && !frameKeys.includes(this.frameUsed)) { this.frameUsed = frameKeys[0]; this.activeFrameUrl = this.availableFrames[frameKeys[0]]; this.loadCaptureAspect(); }
    const cats = [];
    const chipsHtml = false ? `<div class="cat-row"><button class="cat-chip ${this.cat === 'all' ? 'is-on' : ''}" data-cat="all">Semua</button>${cats.map((c) => `<button class="cat-chip ${this.cat === c ? 'is-on' : ''}" data-cat="${c}">${this.catLabel(c)}</button>`).join('')}</div>` : '';
    const framesHtml = frameKeys.map((key, index) => {
      const url = this.availableFrames[key];
      const isActive = this.frameUsed === key;
      return `
        <button class="frame-thumb template-frame ${isActive ? "is-selected" : ""}"
          data-frame="${key}" style="--ar:${this.frameAr(key)}"
          aria-label="Pilih frame ${index + 1}"
          aria-pressed="${isActive}">
          <span class="template-frame-art">
            <img src="${url}" alt="Preview frame ${index + 1}" decoding="async" loading="${isActive ? 'eager' : 'lazy'}" draggable="false" />
          </span>
          ${isActive ? '<span class="template-check" aria-hidden="true">&#10003;</span>' : ''}
        </button>`;
    }).join('');
    const dotsHtml = frameKeys.map((key, index) => `
      <button class="frame-dot ${this.frameUsed === key ? 'is-selected' : ''}"
        data-frame="${key}" aria-label="Pilih frame ${index + 1}"></button>
    `).join('');

    mount.innerHTML = `
      <section class="choice-screen template-screen">
        ${this.backButtonMarkup(counts.length > 1 ? 'count' : 'welcome', 'Kembali')}
        <div class="choice-heading">
          <h1>Frame mana yang kamu suka?</h1>
        </div>
        ${chipsHtml}
        <p class="tpl-label" id="tpl-label"></p>
        <div class="template-gallery" id="template-frame-list">
          ${framesHtml || '<p class="text-sm" style="color:var(--ap-text-muted)">Belum ada frame tersedia.</p>'}
        </div>
        <div class="template-action-dock">
          <div class="gallery-navigation">
            <button id="btn-frame-prev" class="gallery-arrow" aria-label="Frame sebelumnya">&#8592;</button>
            <div class="gallery-dots" aria-label="Pilihan frame">${dotsHtml}</div>
            <button id="btn-frame-next" class="gallery-arrow" aria-label="Frame berikutnya">&#8594;</button>
          </div>
          <button id="btn-next-template" class="kiosk-button" ${frameKeys.length ? '' : 'disabled'}>
            Pilih frame ini <span>→</span>
          </button>
        </div>
      </section>
    `;
    this.updateTemplateGallery();
    this.bindTemplateGestures();
  }

  shiftFrame(direction) {
    if (document.querySelector('.template-frame[data-count]')) { const ns = [...document.querySelectorAll('.template-frame[data-count]')].map((c) => +c.dataset.count); this.cntSel = ns[(Math.max(0, ns.indexOf(this.cntSel)) + direction + ns.length) % ns.length]; return this.updateCountGallery(); }
    const keys = this.visibleKeys();
    if (!keys.length) return;
    const current = Math.max(0, keys.indexOf(this.frameUsed));
    const next = (current + direction + keys.length) % keys.length;
    this.selectFrame(keys[next]);
  }

  updateTemplateGallery() {
    const keys = this.visibleKeys();
    const lab = document.getElementById('tpl-label');
    if (lab) {
      const P = this.frameUsed.split('__'), ar = this.frameAr(this.frameUsed);
      const size = ar > .8 ? 'Landscape' : ar > .68 ? 'A4/A5' : ar > .62 ? '4x6' : ar > .52 ? '9:16' : 'Strip';
      lab.innerHTML = P.length >= 3 ? `<b>${this.nice(P[2].replace(/-(2|4)foto|-edit/g, ''))}</b> · ${P[1] === 'umum' ? 'Umum' : this.nice(P[1])} · ${this.nice(P[0])} · ${size}` : '';
    }
    const selectedIndex = Math.max(0, keys.indexOf(this.frameUsed));
    document.querySelectorAll('.template-frame').forEach((card) => {
      const index = keys.indexOf(card.dataset.frame);
      let offset = index - selectedIndex;
      if (offset > keys.length / 2) offset -= keys.length;
      if (offset < -keys.length / 2) offset += keys.length;
      const position = Math.max(-2, Math.min(2, offset));
      card.dataset.position = String(position);
      card.classList.toggle('is-hidden', Math.abs(offset) > 2);
    });
    document.querySelectorAll('.frame-dot').forEach((dot) => {
      dot.classList.toggle('is-selected', dot.dataset.frame === this.frameUsed);
    });
  }

  bindTemplateGestures() {
    const gallery = document.getElementById('template-frame-list');
    if (!gallery) return;
    // Swipe left/right (touch or mouse drag). No pointer capture, so tapping a
    // side card still selects it; a click right after a swipe is swallowed.
    let startX = null;
    let swiped = false;
    gallery.addEventListener('pointerdown', (event) => {
      startX = event.clientX;
      swiped = false;
    });
    const finishSwipe = (event) => {
      if (startX === null) return;
      const distance = event.clientX - startX;
      startX = null;
      if (Math.abs(distance) > 35) {
        swiped = true;
        this.shiftFrame(distance < 0 ? 1 : -1);
      }
    };
    gallery.addEventListener('pointerup', finishSwipe);
    window.addEventListener('pointerup', finishSwipe);
    gallery.addEventListener('pointercancel', (event) => finishSwipe(event));
    gallery.addEventListener('click', (event) => {
      if (swiped) { event.stopPropagation(); event.preventDefault(); swiped = false; }
    }, true);
    gallery.addEventListener('dragstart', (event) => event.preventDefault());
  }

  // ──────────────────────────────────────────────────────────────
  // DETAIL PHASE: final preview + Simpan
  // ──────────────────────────────────────────────────────────────
  renderDetailPhase(mount) {
    const filters = window.FILTER_LIST || [['none', 'Normal']];
    const supported = window.FILTERS_SUPPORTED !== false;
    const cats = (window.Stickers && window.Stickers.CATS) || [];
    const chipsHtml = filters.filter(([key]) => supported || key === 'none').map(([key, label]) => `
      <button type="button" class="filter-chip ${this.selectedFilter === key ? 'is-selected' : ''}" data-filter="${key}" aria-label="Filter ${this.esc(label)}">
        <canvas class="filter-thumb" width="96" height="96" data-filter-thumb="${key}" aria-hidden="true"></canvas>
        <span>${this.esc(label)}</span>
      </button>`).join('');
    const trayHtml = cats.map((cat, i) => `
      <div class="sticker-group" data-sticker-group="${cat.key}">
        ${cat.items.map((g) => g.startsWith('T:')
          ? `<button type="button" class="sticker-btn sticker-btn--text" data-sticker="${g}" aria-label="Stiker ${this.esc(g.slice(2))}">${this.esc(g.slice(2))}</button>`
          : `<button type="button" class="sticker-btn" data-sticker="${g}" aria-label="Stiker ${g}">${g}</button>`).join('')}
      </div>`).join('');
    const catsHtml = cats.map((cat, i) => `
      <button type="button" class="sticker-cat" data-sticker-cat="${cat.key}">${this.esc(cat.label)}</button>`).join('');

    mount.innerHTML = `
      <section class="kiosk-flow-screen review-screen">
        <div class="flow-heading">
          <h1>Hasil foto</h1>
          <p class="flow-hint">Pilih filter atau stiker, lalu simpan</p>
        </div>
        <div class="review-layout">
          <div class="review-preview-card">
            <div id="editor-mount" class="review-preview"></div>
          </div>
          <div class="tools-panel">
            <div class="tool-tabs" role="tablist">
              <button type="button" class="tool-tab is-selected" data-tool-tab="filters" role="tab">Filter</button>
              ${cats.length ? '<button type="button" class="tool-tab" data-tool-tab="stickers" role="tab">Stiker</button>' : ''}
            </div>
            <div class="tool-pane" id="pane-filters">
              <div class="scroll-wrap">
                <button type="button" class="scroll-arrow scroll-arrow--prev" data-scroll-dir="-1" aria-label="Geser ke kiri">&#8249;</button>
                <div class="filter-bar" id="filter-bar" role="group" aria-label="Pilih filter">${chipsHtml}</div>
                <button type="button" class="scroll-arrow scroll-arrow--next" data-scroll-dir="1" aria-label="Geser ke kanan">&#8250;</button>
              </div>
            </div>
            <div class="tool-pane" id="pane-stickers" hidden>
              <div class="sticker-cats">${catsHtml}<span class="sticker-count" id="sticker-count"></span></div>
              <div class="scroll-wrap">
                <button type="button" class="scroll-arrow scroll-arrow--prev" data-scroll-dir="-1" aria-label="Geser ke kiri">&#8249;</button>
                <div class="sticker-tray" id="sticker-tray">${trayHtml}</div>
                <button type="button" class="scroll-arrow scroll-arrow--next" data-scroll-dir="1" aria-label="Geser ke kanan">&#8250;</button>
              </div>
              <div class="sticker-actions" id="sticker-actions">
                <button type="button" class="sticker-action" data-sticker-action="smaller" aria-label="Perkecil">&minus;</button>
                <button type="button" class="sticker-action" data-sticker-action="bigger" aria-label="Perbesar">+</button>
                <button type="button" class="sticker-action" data-sticker-action="rotl" aria-label="Putar kiri">&#8634;</button>
                <button type="button" class="sticker-action" data-sticker-action="rotr" aria-label="Putar kanan">&#8635;</button>
                <button type="button" class="sticker-action" data-sticker-action="dup" aria-label="Gandakan">Gandakan</button>
                <button type="button" class="sticker-action sticker-action--danger" data-sticker-action="del" aria-label="Hapus stiker">Hapus</button>
                <button type="button" class="sticker-action" data-sticker-action="clear" aria-label="Hapus semua stiker">Hapus semua</button>
              </div>
            </div>
          </div>
          <aside class="review-action-panel review-bottom-dock">
            <strong class="review-question">Sudah pas?</strong>
            <button id="btn-back-to-camera" class="kiosk-text-button">
              Ambil ulang
            </button>
            <button id="btn-simpan" class="kiosk-button kiosk-button--wide">
              Simpan &amp; lanjut <span>&rarr;</span>
            </button>
          </aside>
        </div>
      </section>
    `;

    // Init editor (a fresh editor per visit: retaking photos resets stickers)
    this.editor = new PhotoEditor({
      photos: this.photos,
      frameUsed: this.frameUsed,
      frameUrl: this.activeFrameUrl || '/assets/frames/' + this.frameUsed + '.png',
      initialFilter: this.selectedFilter,
      onStickersChange: (layer) => this.syncStickerUI(layer),
    });
    this.showStickerCat(cats[0]?.key);
    this.syncStickerUI(null);
    this.initScrollers();
    const editor = this.editor;
    editor.init().then(() => {
      if (this.editor === editor) editor.fillFilterThumbs(document.getElementById('filter-bar'));
    });
  }

  /** The element that actually scrolls inside a .scroll-wrap (visible sticker group or the filter bar). */
  scrollerOf(wrap) {
    return wrap.querySelector('.filter-bar, .sticker-group:not([hidden])');
  }

  scrollTools(arrow) {
    const wrap = arrow.closest('.scroll-wrap');
    const scroller = wrap && this.scrollerOf(wrap);
    if (!scroller) return;
    scroller.scrollBy({ left: Number(arrow.dataset.scrollDir) * Math.max(160, scroller.clientWidth * 0.75), behavior: 'smooth' });
  }

  updateScrollArrows(wrap) {
    const scroller = this.scrollerOf(wrap);
    if (!scroller) return;
    const max = scroller.scrollWidth - scroller.clientWidth;
    wrap.querySelector('.scroll-arrow--prev').disabled = scroller.scrollLeft <= 2;
    wrap.querySelector('.scroll-arrow--next').disabled = scroller.scrollLeft >= max - 2;
    wrap.classList.toggle('no-scroll', max <= 2);
  }

  /** Arrow buttons + drag-to-scroll (mouse) for the filter bar and sticker tray. */
  initScrollers() {
    document.querySelectorAll('.tools-panel .scroll-wrap').forEach((wrap) => {
      const refresh = () => this.updateScrollArrows(wrap);
      wrap.addEventListener('scroll', refresh, { capture: true, passive: true });
      new ResizeObserver(refresh).observe(wrap);
      let drag = null;
      wrap.addEventListener('pointerdown', (e) => {
        const scroller = this.scrollerOf(wrap);
        if (e.pointerType !== 'mouse' || !scroller || !scroller.contains(e.target)) return;
        drag = { x: e.clientX, left: scroller.scrollLeft, moved: false, scroller };
      });
      window.addEventListener('pointermove', (e) => {
        if (!drag) return;
        const dx = e.clientX - drag.x;
        if (Math.abs(dx) > 6) drag.moved = true;
        if (drag.moved) drag.scroller.scrollLeft = drag.left - dx;
      });
      window.addEventListener('pointerup', () => {
        if (drag?.moved) { const d = drag; d.scroller.dataset.justDragged = '1'; setTimeout(() => delete d.scroller.dataset.justDragged, 0); }
        drag = null;
      });
      wrap.addEventListener('click', (e) => {
        if (this.scrollerOf(wrap)?.dataset.justDragged) { e.stopPropagation(); e.preventDefault(); }
      }, true);
      requestAnimationFrame(refresh);
    });
  }

  /** Review tools: switch between the Filter and Stiker panes. */
  showToolTab(tab) {
    document.querySelectorAll('.tool-tab').forEach((b) => b.classList.toggle('is-selected', b.dataset.toolTab === tab));
    document.getElementById('pane-filters')?.toggleAttribute('hidden', tab !== 'filters');
    document.getElementById('pane-stickers')?.toggleAttribute('hidden', tab !== 'stickers');
    document.querySelectorAll('.tools-panel .scroll-wrap').forEach((w) => this.updateScrollArrows(w));
  }

  showStickerCat(key) {
    document.querySelectorAll('.sticker-cat').forEach((b) => b.classList.toggle('is-selected', b.dataset.stickerCat === key));
    document.querySelectorAll('.sticker-group').forEach((g) => g.toggleAttribute('hidden', g.dataset.stickerGroup !== key));
    document.querySelectorAll('.tools-panel .scroll-wrap').forEach((w) => this.updateScrollArrows(w));
  }

  /** Reflect sticker selection/count in the toolbar. */
  syncStickerUI(layer) {
    const count = layer ? layer.items.length : 0;
    const label = document.getElementById('sticker-count');
    if (label) label.textContent = `${count}/${window.Stickers?.MAX || 12}`;
    const actions = document.getElementById('sticker-actions');
    if (actions) {
      actions.classList.toggle('has-selection', !!(layer && layer.selected()));
      actions.classList.toggle('has-stickers', count > 0);
    }
  }

  handleStickerAction(action) {
    const layer = this.editor?.layer;
    if (!layer) return;
    if (action === 'bigger') layer.scaleBy(1.15);
    else if (action === 'smaller') layer.scaleBy(1 / 1.15);
    else if (action === 'rotl') layer.rotateBy(-Math.PI / 12);
    else if (action === 'rotr') layer.rotateBy(Math.PI / 12);
    else if (action === 'dup') layer.duplicate();
    else if (action === 'del') layer.removeSelected();
    else if (action === 'clear') layer.clear();
  }

  selectFrame(frameKey) {
    this.frameUsed = frameKey;
    document.documentElement.style.setProperty('--frame-ar', String(this.frameAr(frameKey))); // rasio frame terpilih (kamera/editor/hasil)
    this.activeFrameUrl = this.availableFrames[frameKey] || '';
    this.loadCaptureAspect();
    if (this.editor && this.phase === 'detail') {
      this.editor.setFrame(frameKey, this.activeFrameUrl || '/assets/frames/' + frameKey + '.png');
    }
    // Update frame button styles
    document.querySelectorAll('.frame-thumb').forEach((btn) => {
      const isActive = btn.dataset.frame === frameKey;
      btn.classList.toggle('is-selected', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
      const check = btn.querySelector('.template-check');
      if (btn.classList.contains('template-frame')) {
        if (isActive && !check) {
          btn.insertAdjacentHTML('beforeend', '<span class="template-check" aria-hidden="true">&#10003;</span>');
        } else if (!isActive && check) {
          check.remove();
        }
      }
    });
    this.updateTemplateGallery();
  }

  async handleSimpan() {
    if (!this.photos.length) return;
    this.loading = true;
    const btn = document.getElementById("btn-simpan");
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = '<span class="spinner" style="display:inline-block;width:1.25rem;height:1.25rem;border:2px solid rgba(255,255,255,0.3);border-top-color:#fff;border-radius:50%;animation:spin 0.8s linear infinite;margin-right:0.5rem"></span> Menyimpan…';
    }
    try {
      // Full-res (1080x1920) render with current frame + filter + stickers
      this.finalImage = await this.editor.exportDataUrl();

      // Upload to server
      const fd = new FormData();
      fd.append("imageData", this.finalImage);
      fd.append("whatsappNumber", this.whatsapp || '');
      fd.append("frameUsed", this.frameUsed);
      fd.append("name", this.name || '');
      const res = await fetch("/api/upload.php", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload gagal");

      this.result = {
        imageUrl: data.imageUrl,
        id: data.id || null,
        whatsappNumber: this.whatsapp,
        name: this.name,
        downloadCode: data.downloadCode || null,
      };
      this.goToPhase("share");
    } catch (err) {
      this.error = err.message || "Terjadi kesalahan";
      alert(this.error);
    } finally {
      this.loading = false;
      const btnFinal = document.getElementById("btn-simpan");
      if (btnFinal) {
        btnFinal.disabled = false;
        btnFinal.innerHTML = "Simpan &amp; lanjut <span>&rarr;</span>";
      }
    }
  }

  // ──────────────────────────────────────────────────────────────
  // SHARE PHASE: WhatsApp + QR Code options
  // ──────────────────────────────────────────────────────────────
  renderSharePhase(mount) {
    if (!this.result) return;
    const dl = this.getDownloadUrl(this.result.imageUrl);
    const dlName = this.result.imageUrl.split("/").pop()?.split("?")[0] || "photo_strip.jpg";

    mount.innerHTML = `
      <section class="kiosk-flow-screen share-screen">
        <div class="flow-heading">
          <h1>Simpan fotomu</h1>
          <p class="flow-hint">Pilih cara menyimpan atau cetak fotomu</p>
        </div>

        <div class="share-layout">
          <div class="share-photo-card">
            <div class="share-card-glow" aria-hidden="true"></div>
            <img src="${this.result.imageUrl}" alt="Hasil photo strip" />
          </div>

          <div class="share-action-panel">
            <div id="qr-preview" class="share-subpanel" style="display:none"></div>

            <div id="wa-form" class="share-subpanel" style="display:none">
              <div class="subpanel-heading">
                <div><span class="flow-kicker">WHATSAPP</span><h2>Masukkan nomor</h2></div>
                <div class="subpanel-actions">
                  <button id="btn-toggle-numpad" type="button" class="icon-close-button" title="Buka keypad angka" aria-label="Buka keypad angka">&#128290;</button>
                  <button id="btn-close-wa-form" class="icon-close-button" aria-label="Tutup">×</button>
                </div>
              </div>
              <label class="kiosk-field-label" for="wa-whatsapp-input">Nomor WhatsApp</label>
              <input type="tel" id="wa-whatsapp-input" name="wa-whatsapp" placeholder="08xx xxxx xxxx"
                inputmode="numeric" class="kiosk-phone-input" value="${this.esc(this.whatsapp)}" />
              <div id="wa-numpad" class="kiosk-numpad" style="display:none">
                ${["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((n) => `
                  <button type="button" class="numpad-key" data-key="${n}">${n}</button>
                `).join("")}
                <button type="button" class="numpad-key numpad-key--small" data-key="clear">Hapus</button>
                <button type="button" class="numpad-key" data-key="0">0</button>
                <button type="button" class="numpad-key" data-key="back">⌫</button>
              </div>
              <div id="wa-send-error" class="kiosk-error" style="display:none"></div>
              <div id="wa-service-status" class="service-status" aria-live="polite">Memeriksa layanan WhatsApp...</div>
              <button id="btn-submit-wa" class="kiosk-button kiosk-button--wide" disabled>Memeriksa WhatsApp...</button>
            </div>

            <div id="share-buttons" class="share-buttons">
              <button id="btn-send-wa" class="share-icon-button share-icon-button--primary"
                aria-label="Kirim ke WhatsApp" title="WhatsApp">
                <img src="/assets/img/wa.png" alt="" aria-hidden="true" /><span class="sib-l">WhatsApp</span>
              </button>
              <button id="btn-qr" class="share-icon-button" aria-label="Tampilkan kode QR" title="QR">
                <img src="/assets/img/qr.png" alt="" aria-hidden="true" /><span class="sib-l">Kode QR</span>
              </button>
              <a href="${dl}" download="${dlName}" class="share-icon-button"
                aria-label="Unduh foto" title="Unduh">
                <img src="/assets/img/unduh.png" alt="" aria-hidden="true" /><span class="sib-l">Unduh</span>
              </a>
              ${this.printButton ? `<button id="btn-print" class="share-icon-button" aria-label="Cetak foto" title="Cetak">
                <img src="/assets/img/cetak.png" alt="" aria-hidden="true" /><span class="sib-l">Cetak</span>
              </button>` : ''}
              <button id="btn-kembali" class="share-icon-button" aria-label="Selesai dan kembali ke beranda" title="Beranda">
                <img src="/assets/img/home.png" alt="" aria-hidden="true" /><span class="sib-l">Beranda</span>
              </button>
            </div>
          </div>
        </div>
      </section>
    `;
  }

  toast(msg, ms = 3500) {
    document.getElementById('pb-toast')?.remove();
    const t = document.createElement('div'); t.id = 'pb-toast'; t.textContent = msg;
    t.style.cssText = 'position:fixed;left:50%;bottom:6%;transform:translateX(-50%);max-width:90vw;text-align:center;background:rgba(8,20,45,.94);color:#fff;padding:.9rem 1.6rem;border-radius:1.2rem;font-weight:700;z-index:9999;box-shadow:0 8px 30px #0008';
    document.body.appendChild(t); if (ms) setTimeout(() => t.remove(), ms);
  }

  // Cetak berbayar: jumlah lembar -> voucher -> Midtrans Snap -> tunggu server memastikan lunas dan mencetak. Semua harga dihitung ulang di server.
  payDialog(inf, code) {
    if (document.getElementById('pay-ov')) return;
    const rp = (n) => 'Rp ' + Number(n).toLocaleString('id-ID'), ov = document.createElement('div'); ov.id = 'pay-ov'; let qty = 1, vc = '', busy = false;
    ov.style.cssText = 'position:fixed;inset:0;z-index:9000;background:rgba(5,12,30,.8);display:flex;align-items:center;justify-content:center;font-family:inherit';
    const btn = 'border:0;border-radius:1rem;font-weight:800;cursor:pointer;';
    ov.innerHTML = `<div style="background:linear-gradient(155deg,#12365e,#071a36);color:#f6efdd;border:1px solid rgba(255,255,255,.16);border-radius:1.6rem;padding:1.6rem;width:min(92vw,26rem);box-shadow:0 20px 60px #0009;text-align:center">
      <div style="font-size:1.3rem;font-weight:800">🖨️ Cetak foto</div>
      <div style="margin:.8rem 0">${inf.strike > inf.price ? `<s style="opacity:.5">${rp(inf.strike)}</s> ` : ''}<b style="font-size:1.3rem">${rp(inf.price)}</b> / lembar${(inf.tiers || []).length ? `<div style="font-size:.8rem;opacity:.8;margin-top:2px">${inf.tiers.map((t) => 'beli ' + t.min + '+ : ' + rp(t.price) + '/lembar').join(' · ')}</div>` : ''}</div>
      <div style="display:flex;align-items:center;justify-content:center;gap:1rem;margin:.6rem 0"><button id="pq-" style="${btn}width:3rem;height:3rem;font-size:1.6rem;background:rgba(255,255,255,.1);color:#f6efdd">−</button><b id="pq" style="font-size:1.8rem;min-width:2.5rem">1</b><button id="pq+" style="${btn}width:3rem;height:3rem;font-size:1.6rem;background:rgba(255,255,255,.1);color:#f6efdd">+</button></div>
      <div style="display:flex;gap:.5rem;margin:.8rem 0"><input id="pv" placeholder="Kode voucher" autocomplete="off" style="flex:1;min-width:0;padding:.7rem 1rem;border-radius:1rem;border:1px solid rgba(255,255,255,.2);background:rgba(255,255,255,.07);color:#f6efdd;text-transform:uppercase"><button id="pvb" style="${btn}padding:0 1rem;background:rgba(255,255,255,.1);color:#f6efdd">Pakai</button></div>
      <div id="pt" style="font-size:1.1rem;margin:.6rem 0;min-height:3rem"></div>
      <div style="display:flex;gap:.6rem"><button id="px" style="${btn}flex:1;padding:.9rem;background:rgba(255,255,255,.1);color:#f6efdd">Batal</button><button id="pb" style="${btn}flex:2;padding:.9rem;background:linear-gradient(135deg,#fff3d6,#f2c77c);color:#06203d">Bayar</button></div></div>`;
    document.body.appendChild(ov);
    const $ = (i) => ov.querySelector('#' + CSS.escape(i)), close = () => ov.remove();
    let seq = 0;
    const quote = async () => {
      const n = ++seq, j = await (await fetch('/api/pay.php?a=quote', { method: 'POST', body: JSON.stringify({ qty, voucher: vc }) })).json();
      if (n !== seq) return; // jawaban lama tidak boleh menimpa yang baru
      if (!j.ok && vc) { vc = ''; this.toast(j.error || 'Voucher tidak berlaku', 3500); return quote(); }
      $('pq').textContent = qty;
      $('pt').innerHTML = j.ok ? (j.discount ? `<s style="opacity:.5">${rp(j.subtotal)}</s> · voucher ${j.voucher} −${rp(j.discount)}<br>` : '') + `Total <b style="font-size:1.5rem">${rp(j.total)}</b>` : (j.error || 'Gagal menghitung');
    };
    $('pq-').onclick = () => { if (qty > 1) { qty--; quote(); } };
    $('pq+').onclick = () => { if (qty < inf.maxQty) { qty++; quote(); } };
    $('pvb').onclick = () => { vc = $('pv').value.trim(); quote(); };
    $('pv').onkeydown = (e) => { if (e.key === 'Enter') $('pvb').click(); };
    $('px').onclick = () => { if (!busy) close(); };
    $('pb').onclick = async () => {
      if (busy) return; busy = true; $('pb').textContent = 'Memproses…';
      try {
        const c = await (await fetch('/api/pay.php?a=create', { method: 'POST', body: JSON.stringify({ code, qty, voucher: vc }) })).json();
        if (!c.ok) throw new Error(c.error || 'gagal membuat pembayaran');
        if (c.total > 0) {
          await new Promise((res, rej) => { if (window.snap) return res(); const sc = document.createElement('script'); sc.src = c.snapUrl; sc.dataset.clientKey = c.clientKey; sc.onload = res; sc.onerror = () => rej(new Error('Midtrans tidak terjangkau')); document.head.appendChild(sc); });
          const ok = await new Promise((res) => window.snap.pay(c.token, { onSuccess: () => res(true), onPending: () => res(true), onError: () => res(false), onClose: () => res(false) }));
          if (!ok) { fetch('/api/pay.php?a=cancel', { method: 'POST', body: JSON.stringify({ order: c.order }) }).catch(() => {}); this.toast('Pembayaran dibatalkan', 3000); busy = false; $('pb').textContent = 'Bayar'; return; }
        }
        close(); this.toast('Memastikan pembayaran…', 0);
        let st = c.final || {}; // lunas diputuskan server (cek status Midtrans), bukan klien
        for (let i = 0; i < 120 && !['printed', 'failed'].includes(st.status); i++) { await new Promise((r) => setTimeout(r, 2000)); st = await (await fetch('/api/pay.php?a=status&order=' + c.order)).json(); }
        if (st.status !== 'printed') return this.toast(st.status === 'failed' ? 'Pembayaran gagal atau kedaluwarsa' : 'Pembayaran belum terkonfirmasi, hubungi petugas dengan kode ' + c.order, 8000);
        let msg = 'Printer belum merespons, hubungi petugas. Kode ' + c.order;
        for (let i = 0; i < 40; i++) { await new Promise((r) => setTimeout(r, 750)); const q = await (await fetch('/api/print-photo.php?job=' + st.job)).json(); if (q.done) { msg = q.ok ? 'Lunas! Fotomu sedang dicetak 🖨️' : 'Lunas, tapi gagal mencetak: ' + (q.msg || 'cek printer') + '. Hubungi petugas, kode ' + c.order; break; } }
        this.toast(msg, 8000);
      } catch (e) { busy = false; if (ov.isConnected) { $('pb').textContent = 'Bayar'; } this.toast(e.message, 5000); }
    };
    quote();
  }

  startPaySweep() { setInterval(() => { if (!document.hidden) fetch('/api/pay.php?a=info').catch(() => {}); }, 30000); } // memicu penyapu antrean cetak di server

  async printPhoto() { // kirim ke printer, lalu tunggu hasil sebenarnya (berhasil / alasan gagal), bukan sekadar "terkirim"
    const b = document.getElementById('btn-print'), code = this.result?.downloadCode;
    if (!b || !code || b.disabled || this._printing) return;
    try { const inf = await (await fetch('/api/pay.php?a=info')).json(); if (inf.enabled) return this.payDialog(inf, code); } catch { /* info gagal: cetak gratis tidak dibuka bila berbayar; server tetap menolak (402) */ }
    this._printing = true; b.disabled = true; b.style.opacity = '.5';
    this.toast('Mengirim ke printer… 🖨️', 0);
    let msg = 'Printer belum siap, hubungi petugas';
    try {
      const r = await fetch('/api/print-photo.php', { method: 'POST', body: JSON.stringify({ code }) }), j = await r.json();
      if (r.status === 429) msg = 'Sedang dicetak, tunggu sebentar ya';
      else if (r.ok && j.job) {
        msg = 'Printer belum merespons, hubungi petugas';
        for (let i = 0; i < 40; i++) {
          await new Promise((res) => setTimeout(res, 750));
          const q = await (await fetch('/api/print-photo.php?job=' + j.job)).json();
          if (q.done) { msg = q.ok ? 'Fotomu sedang dicetak, tunggu di printer ya 🖨️' : 'Belum bisa mencetak: ' + (q.msg || 'cek printer') + '. Hubungi petugas.'; break; }
        }
      }
    } catch { /* pesan bawaan */ }
    this.toast(msg, 6000); this._printing = false;
    setTimeout(() => { b.disabled = false; b.style.opacity = ''; }, 20000);
  }

  // WhatsApp otomatis: QR membuka chat ke nomor booth dengan kode foto; tamu tekan Kirim, foto dibalas otomatis (webhook). Tanpa ketik nomor. Tanpa nomor booth/kode: form ketik nomor.
  async showWaAuto() {
    const qr = document.getElementById('qr-preview'), code = this.result?.downloadCode; let n = '';
    try { n = (await (await fetch('/api/remote.php?a=wa', { signal: AbortSignal.timeout(4000) })).json()).n || ''; } catch {}
    if (!qr || !n || !code) return this.showWhatsAppForm();
    const link = 'https://wa.me/' + n + '?text=' + encodeURIComponent(['Halo! 👋', '(kode foto: ' + code + ')', 'Tekan KIRIM ya, momen fotomu langsung dikirim ke chat ini. 📸'].join('\n'));
    const form = document.getElementById('wa-form'); if (form) form.style.display = 'none';
    qr.style.display = 'block';
    qr.innerHTML = '<div class="subpanel-heading"><div><span class="flow-kicker">WHATSAPP</span><h2>Scan, lalu tekan Kirim</h2></div><button id="btn-close-qr" class="icon-close-button" aria-label="Tutup">×</button></div><div class="qr-code-shell"><img width="240" height="240" src="https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=' + encodeURIComponent(link) + '" alt="QR WhatsApp"></div><p class="qr-help">Fotomu langsung masuk ke WhatsApp-mu, tanpa ketik nomor.</p><button id="btn-wa-manual" class="kiosk-button kiosk-button--wide" type="button">Ketik nomor saja <span>→</span></button>';
    document.getElementById('btn-wa-manual').onclick = () => this.showWhatsAppForm();
  }

  async showWhatsAppForm() {
    const form = document.getElementById("wa-form");
    const qr = document.getElementById('qr-preview');
    if (qr) qr.style.display = 'none';
    if (form) form.style.display = "block";
    if (document.body.classList.contains('hand-on')) { const pad = document.getElementById('wa-numpad'); if (pad && (!pad.style.display || pad.style.display === 'none')) this.toggleNumpad(); } // kontrol tangan: tombol angka langsung tampil
    const status = document.getElementById('wa-service-status');
    const submit = document.getElementById('btn-submit-wa');
    try {
      const response = await fetch('/api/waha-health.php', { signal: AbortSignal.timeout(5000) });
      const data = await response.json();
      if (status) {
        status.className = `service-status ${data.success ? 'is-online' : 'is-offline'}`;
        status.textContent = data.success ? 'WhatsApp siap mengirim' : 'WhatsApp belum terhubung. Hubungi petugas booth.';
      }
      if (submit) {
        submit.disabled = !data.success;
        submit.innerHTML = data.success ? 'Kirim foto <span>&rarr;</span>' : 'WhatsApp belum aktif';
      }
    } catch {
      if (status) {
        status.className = 'service-status is-offline';
        status.textContent = 'Status WhatsApp belum dapat diperiksa.';
      }
      if (submit) {
        submit.disabled = true;
        submit.textContent = 'WhatsApp belum aktif';
      }
    }
  }

  hideWhatsAppForm() {
    const form = document.getElementById("wa-form");
    if (form) form.style.display = "none";
  }

  toggleNumpad() {
    const pad = document.getElementById("wa-numpad");
    if (!pad) return;
    const isHidden = pad.style.display === "none" || !pad.style.display;
    pad.style.display = isHidden ? "grid" : "none";
  }

  showNumpad() {
    const pad = document.getElementById("wa-numpad");
    if (pad) pad.style.display = "grid";
  }

  handleNumpadKey(key) {
    const input = document.getElementById("wa-whatsapp-input");
    if (!input) return;
    let val = input.value || "";
    if (key === "back") {
      val = val.slice(0, -1);
    } else if (key === "clear") {
      val = "";
    } else {
      val += key;
    }
    input.value = val;
    this.whatsapp = val;
  }

  showQRCode() {
    const qrPreview = document.getElementById("qr-preview");
    const form = document.getElementById('wa-form');
    if (!qrPreview || !this.result) return;

    if (qrPreview.style.display === "none" || qrPreview.style.display === "") {
      // Show QR code
      if (form) form.style.display = 'none';
      qrPreview.style.display = "block";
      const qrBase = this.publicBaseUrl || window.location.origin;
      const qrUrl = this.result.downloadCode
        ? qrBase + '/download.php?code=' + encodeURIComponent(this.result.downloadCode)
        : new URL(this.result.imageUrl, qrBase + '/').href;
      qrPreview.innerHTML = `
        <div class="subpanel-heading">
          <div><span class="flow-kicker">SCAN QR</span><h2>Arahkan kamera ponsel</h2></div>
          <button id="btn-close-qr" class="icon-close-button" aria-label="Tutup">×</button>
        </div>
        <div class="qr-code-shell">
          <img id="qr-code-image" width="240" height="240" src="https://api.qrserver.com/v1/create-qr-code/?size=240x240&data=${encodeURIComponent(qrUrl)}" alt="QR untuk mengunduh foto" />
        </div>
        <p class="qr-help">Tautan akan membuka hasil foto siap unduh.</p>
        <a href="${qrUrl}" target="_blank" class="kiosk-button kiosk-button--wide">Buka tautan <span>→</span></a>
      `;
      document.getElementById('qr-code-image')?.addEventListener('error', () => {
        const shell = document.querySelector('.qr-code-shell');
        if (shell) shell.innerHTML = '<p class="qr-fallback">QR belum termuat.<br>Gunakan tombol buka tautan.</p>';
      }, { once: true });
    } else {
      // Hide QR
      qrPreview.style.display = "none";
      qrPreview.innerHTML = "";
    }
  }

  async handleSendWhatsApp() {
    const waWhatsapp = document.querySelector('input[name="wa-whatsapp"]')?.value?.trim() || '';
    const errEl = document.getElementById("wa-send-error");
    const btn = document.getElementById("btn-submit-wa");

    if (!waWhatsapp) {
      if (errEl) {
        errEl.style.display = "block";
        errEl.style.background = "rgba(220,38,38,0.1)";
        errEl.style.color = "#dc2626";
        errEl.textContent = "Masukkan nomor WhatsApp kamu ya!";
      }
      return;
    }

    const phoneDigits = waWhatsapp.replace(/\D/g, '');
    if (phoneDigits.length < 9 || phoneDigits.length > 15) {
      if (errEl) {
        errEl.style.display = "block";
        errEl.textContent = "Nomor WhatsApp belum valid. Periksa kembali ya.";
      }
      return;
    }

    this.sendingWA = true;
    if (btn) {
      btn.disabled = true;
      btn.textContent = "Mengirim…";
    }
    if (errEl) errEl.style.display = "none";

    try {
      // Save whatsapp to result for next time
      this.whatsapp = waWhatsapp;

      const res = await fetch("/api/send-whatsapp.php", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          whatsappNumber: waWhatsapp,
          imageUrl: this.result.imageUrl,
          id: this.result.id,
        }),
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        if (errEl) {
          errEl.style.display = "block";
          errEl.style.background = "rgba(220,38,38,0.1)";
          errEl.style.color = "#dc2626";
          errEl.textContent = data.error || "Gagal mengirim. Coba lagi ya!";
        }
        return;
      }

      // Success → go to success phase
      this.goToPhase("success");
    } catch (err) {
      if (errEl) {
        errEl.style.display = "block";
        errEl.style.background = "rgba(220,38,38,0.1)";
        errEl.style.color = "#dc2626";
        errEl.textContent = "Koneksi gagal. Coba lagi ya!";
      }
    } finally {
      this.sendingWA = false;
      if (btn) {
        btn.disabled = false;
        btn.textContent = "Kirim foto →";
      }
    }
  }

  // ──────────────────────────────────────────────────────────────
  // SUCCESS PHASE: Photo sent confirmation
  // ──────────────────────────────────────────────────────────────
  renderSuccessPhase(mount) {
    mount.innerHTML = `
      <section class="kiosk-flow-screen success-screen">
        <div class="success-card">
          <h1>Foto terkirim</h1>
          <img class="success-photo" src="${this.result?.imageUrl || ''}" alt="Photo strip yang dikirim" />
          <div class="success-action-dock">
            <span><b>✓</b> Cek WhatsApp kamu</span>
            <button id="btn-kembali" class="kiosk-button">Sesi baru <span>&rarr;</span></button>
          </div>
        </div>
      </section>
    `;
    this.launchConfetti();
  }

  handleReset() {
    this.hideIdleToast();
    this.touchIdle();
    this.phase = "welcome";
    this.photos = [];
    this.finalImage = "";
    this.frameUsed = this.frameUsed || "frame_2";
    this.name = "";
    this.whatsapp = "";
    this.result = null;
    this.error = "";
    this.sendingWA = false;
    this.selectedFilter = "brightness";
    this.camera?.destroy();
    this.camera = null;
    this.editor = null;
    this.renderPhase();
  }

  getDownloadUrl(imageUrl) {
    if (!imageUrl) return "#";
    const filename = imageUrl.split("/").pop()?.split("?")[0];
    return filename
      ? `/api/download.php?file=${encodeURIComponent(filename)}`
      : imageUrl;
  }

  esc(str) {
    if (!str) return "";
    const d = document.createElement("div");
    d.textContent = str;
    return d.innerHTML;
  }
}

document.addEventListener("DOMContentLoaded", () => {
  window.pbApp = new PhotoBoothApp();
  window.pbApp.init();
  window.pbApp.startPaySweep();
});
