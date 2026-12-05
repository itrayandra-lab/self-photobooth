/**
 * Photo Booth PHP - Camera Capture Module
 * Uses native getUserMedia API (replaces react-webcam)
 */

const cfgSec = (k, d) => Math.min(10, Math.max(1, +((window.pbCfg || {})[k]) || d)); // diatur admin (Pengaturan > Kamera)
const TOTAL_PHOTOS = 2;
const INTERMISSION_SEC = 3;
// The live composite canvas is half-resolution (the frame art is a separate
// <img> layered on top by CSS) and the live slot is drawn at most ~30x/sec.
// Drawing code keeps using 1080x1920 "design" coordinates via ctx scale.
const LIVE_SCALE = 0.5;
const LIVE_W = 1080 * LIVE_SCALE;
const LIVE_H = 1920 * LIVE_SCALE;
const LIVE_FRAME_MS = 33;

class PhotoCamera {
  constructor(options) {
    this.onComplete = options.onComplete || (() => {});
    this.containerEl = options.containerEl;
    // The active frame's photo-slot aspect ratio (width/height), so the live
    // preview crops to exactly what the final framed photo will show —
    // otherwise the frame crops portrait selfies much tighter than preview.
    this.captureAspect = options.captureAspect || (1947 / 1527);
    this.frameUrl = options.frameUrl || '/assets/frames/frame_2.png';
    this.filter = options.filter || 'brightness';
    this.frameSlots = [];
    this.liveCanvas = null;
    this.liveCtx = null;
    this.liveImages = [];
    this.liveDrawRaf = null;
    this.photos = [];
    this.capturing = false;
    this.countdown = null;
    this.isIntermission = false;
    this.currentTake = 1;
    this.total = TOTAL_PHOTOS; // jumlah foto = jumlah lubang frame aktif (2-6)
    this.videoEl = null;
    this.stream = null;
    this.countdownInterval = null;
    this.countdownValue = 0;
    this.cameraReady = false;
    this.cameraError = null;
    this.audioContext = null;
  }

  /**
   * Initialize camera stream
   */
  async init() {
    this.createCameraUI();

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 1920 },
          height: { ideal: 1440 },
          aspectRatio: { ideal: 4 / 3 },
          facingMode: 'user',
        },
        audio: false,
      });

      if (this.videoEl) {
        this.videoEl.srcObject = this.stream;
        this.videoEl.play();
      }

      // Wait for video to be ready
      if (this.videoEl) {
        await new Promise((resolve) => {
          if (this.videoEl.readyState >= 2) {
            resolve();
          } else {
            this.videoEl.addEventListener('canplay', resolve, { once: true });
          }
        });
      }

      this.cameraReady = true;
      this.cameraError = null;

      await this.prepareLiveComposite();

      // Enable the start button
      if (this.btnStartEl) {
        this.btnStartEl.disabled = false;
        this.btnStartEl.innerHTML = 'Mulai foto <span>&rarr;</span>';
      }
      this.setStatus('');
    } catch (err) {
      console.error('Camera error:', err);
      console.error('  name:', err.name);
      console.error('  message:', err.message);
      console.error('  secure context:', window.isSecureContext);
      console.error('  mediaDevices:', !!navigator.mediaDevices);
      console.error('  location:', window.location.href);
      this.cameraReady = false;
      this.cameraError = err;
      this.showCameraError(err);
    }
  }

  /**
   * Create the camera UI elements
   */
  createCameraUI() {
    const container = document.getElementById('camera-mount');
    if (!container) return;

    container.innerHTML = `
      <div class="camera-stage" data-state="ready">
        <div class="camera-visual">
        <div class="camera-container">
          <canvas
            id="pb-live-canvas"
            width="${LIVE_W}"
            height="${LIVE_H}"
            style="width:100%;height:100%;display:block;background:#111"
          ></canvas>
          <img class="camera-frame-img" src="${this.frameUrl}" alt="" decoding="async" draggable="false" />
          <video
            id="pb-video"
            autoplay
            playsinline
            muted
            style="
              width: 100%;
              height: 100%;
              object-fit: cover;
              display: none;
              background: #000;
              border-radius: 0.75rem;
            "
          ></video>
          <div id="camera-overlay" class="camera-overlay" style="display:none;"></div>
        </div>
        </div>

        <div class="camera-control-dock">
          <div id="progress-dots" class="progress-dots"></div>
          <div id="camera-status" class="camera-status" aria-live="polite"></div>
          <button id="btn-start" class="kiosk-button camera-start-button">
            Mulai foto <span>&rarr;</span>
          </button>
        </div>
      </div>
    `;

    this.videoEl = document.getElementById('pb-video');
    this.liveCanvas = document.getElementById('pb-live-canvas');
    this.liveCtx = this.liveCanvas?.getContext('2d') || null;
    this.overlayEl = document.getElementById('camera-overlay');
    this.statusEl = document.getElementById('camera-status');
    this.dotsEl = document.getElementById('progress-dots');
    this.btnStartEl = document.getElementById('btn-start');

    this.renderProgressDots();
    this.prepareLiveComposite(); // rasio + jumlah foto langsung, tanpa menunggu izin kamera
    this.bindEvents();

    // Start with button disabled until camera is ready
    if (this.btnStartEl) {
      this.btnStartEl.disabled = true;
      this.btnStartEl.textContent = 'Menyiapkan kamera...';
    }
  }

  setStatus(title, detail = '') {
    if (!this.statusEl) return;
    this.statusEl.innerHTML = `<strong>${title}</strong>${detail ? `<span>${detail}</span>` : ''}`;
  }

  setStageState(state, liveCopy = '') {
    const stage = document.querySelector('.camera-stage');
    if (stage) stage.dataset.state = state;
  }

  ensureAudio() {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!this.audioContext) this.audioContext = new AudioCtx();
    if (this.audioContext.state === 'suspended') this.audioContext.resume().catch(() => {});
    return this.audioContext;
  }

  playTone(frequency = 720, duration = 0.12, delay = 0, volume = 0.12) {
    const ctx = this.ensureAudio();
    if (!ctx) return;
    const start = ctx.currentTime + delay;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = 'sine';
    oscillator.frequency.setValueAtTime(frequency, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.03);
  }

  playCountdownBeep(value) {
    this.playTone(value === 1 ? 1080 : 760, value === 1 ? 0.2 : 0.12, 0, 0.14);
  }

  playShutter() {
    this.playTone(1320, 0.07, 0, 0.16);
    this.playTone(820, 0.11, 0.08, 0.11);
  }

  async prepareLiveComposite() {
    if (!this.liveCanvas || !this.liveCtx) return;

    try {
      const geometry = window.detectFrameGeometry
        ? await window.detectFrameGeometry(this.frameUrl)
        : null;
      const nativeW = geometry?.nativeW || 2295;
      const nativeH = geometry?.nativeH || 4080;
      const slots = geometry?.slots || [
        { x: 173, y: 482, width: 1947, height: 1527 },
        { x: 173, y: 2073, width: 1947, height: 1527 },
      ];
      // rasio kanvas mengikuti frame (9:16, A5, strip, ...), bukan 9:16 tetap
      this.designH = Math.round(1080 * nativeH / nativeW);
      document.documentElement.style.setProperty('--frame-ar', String(nativeW / nativeH));
      this.liveCanvas.height = this.designH * LIVE_SCALE;
      this.frameSlots = slots.map((slot) => ({
        x: slot.x * 1080 / nativeW,
        y: slot.y * this.designH / nativeH,
        w: slot.width * 1080 / nativeW,
        h: slot.height * this.designH / nativeH,
      }));
      this.total = Math.min(6, Math.max(2, this.frameSlots.length));
      this.renderProgressDots();
      if (this.frameSlots.length) {
        this.captureAspect = this.frameSlots.reduce((sum, slot) => sum + slot.w / slot.h, 0) / this.frameSlots.length;
      }
    } catch (err) {
      console.warn('Live frame preview unavailable:', err);
      this.frameSlots = [
        { x: 81, y: 227, w: 915, h: 718 },
        { x: 81, y: 975, w: 915, h: 718 },
      ];
    }

    this.drawLiveComposite();
  }

  loadImage(src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => resolve(null);
      img.src = src;
    });
  }

  drawPhotoCover(source, slot) {
    if (!source || !this.liveCtx) return;
    const sw = source.videoWidth || source.naturalWidth || source.width;
    const sh = source.videoHeight || source.naturalHeight || source.height;
    if (!sw || !sh) return;
    const srcAspect = sw / sh;
    const slotAspect = slot.w / slot.h;
    let sx = 0, sy = 0, cropW = sw, cropH = sh;
    if (srcAspect > slotAspect) {
      cropW = sh * slotAspect;
      sx = (sw - cropW) / 2;
    } else {
      cropH = sw / slotAspect;
      sy = (sh - cropH) / 2;
    }
    this.liveCtx.save();
    this.liveCtx.filter = (window.FILTER_MAP && window.FILTER_MAP[this.filter]) || 'none'; // shared with editor.js
    this.liveCtx.drawImage(source, sx, sy, cropW, cropH, slot.x, slot.y, slot.w, slot.h);
    this.liveCtx.filter = 'none';
    this.liveCtx.restore();
  }

  /** Draw one photo slot: captured still, or live video if it is the active one. */
  drawSlotContent(index) {
    const ctx = this.liveCtx;
    const slot = this.frameSlots[index];
    if (!ctx || !slot) return;
    ctx.fillStyle = '#111';
    ctx.fillRect(slot.x, slot.y, slot.w, slot.h);
    const still = this.liveImages[index];
    if (still) {
      this.drawPhotoCover(still, slot);
      return;
    }
    const isLive = index === Math.min(this.photos.length, this.total - 1)
      && (this.capturing || this.photos.length === 0)
      && this.videoEl?.readyState >= 2;
    if (isLive) {
      this.drawPhotoCover(this.videoEl, slot);
    } else {
      ctx.fillStyle = 'rgba(255,255,255,0.28)';
      ctx.font = 'bold 92px Arial';
      ctx.textAlign = 'center';
      ctx.fillText(String(index + 1), slot.x + slot.w / 2, slot.y + slot.h / 2 + 32);
    }
  }

  /** Redraw every slot (state changes); the frame art is a CSS-layered <img>. */
  drawLiveComposite() {
    if (!this.liveCtx || !this.frameSlots.length) return;
    this.liveCtx.setTransform(LIVE_SCALE, 0, 0, LIVE_SCALE, 0, 0);
    this.frameSlots.forEach((_, i) => this.drawSlotContent(i));
    if (!this.liveDrawRaf && this.cameraReady) this.startLiveLoop();
  }

  /** Per-frame loop: only the live slot is redrawn, throttled to ~30fps. */
  startLiveLoop() {
    let last = 0;
    const tick = (now) => {
      if (!this.cameraReady || !this.liveCtx) { this.liveDrawRaf = null; return; }
      this.liveDrawRaf = requestAnimationFrame(tick);
      if (now - last < LIVE_FRAME_MS) return;
      last = now;
      if (this.capturing || this.photos.length === 0) {
        this.drawSlotContent(Math.min(this.photos.length, this.total - 1));
      }
    };
    this.liveDrawRaf = requestAnimationFrame(tick);
  }

  bindEvents() {
    if (this.btnStartEl) {
      this.btnStartEl.addEventListener('click', () => {
        if (!this.cameraReady) {
          if (this.statusEl) {
            this.statusEl.innerHTML = `<p class="text-sm" style="color:#b91c1c">Kamera belum siap. Izinkan akses kamera lalu refresh halaman.</p>`;
          }
          return;
        }
        this.ensureAudio();
        this.startCapture();
      });
    }
  }

  renderProgressDots() {
    if (!this.dotsEl) return;
    let html = '';
    for (let i = 0; i < this.total; i++) {
      const completed = i < this.photos.length;
      const current = !completed && i === Math.min(this.photos.length, this.total - 1);
      html += `
        <div class="photo-step ${completed ? 'is-complete' : ''} ${current ? 'is-current' : ''}">
          <span class="photo-step-number">${completed ? '&#10003;' : i + 1}</span>
          <span>Foto ${i + 1}</span>
        </div>`;
    }
    this.dotsEl.innerHTML = html;
  }


  showOverlay(type, value) {
    if (!this.overlayEl) return;

    this.positionOverlayInActiveSlot();

    if (type === 'countdown' || type === 'intermission') {
      this.overlayEl.style.display = 'flex';
      this.overlayEl.style.background = 'rgba(1, 10, 23, 0.38)';
      this.overlayEl.innerHTML = `
        <div class="slot-message">
          <span class="slot-message-label">FOTO ${this.currentTake} DARI ${this.total}</span>
          <span class="camera-countdown" aria-label="${value}">${value}</span>
          <span class="slot-message-hint">${value === 1 ? 'Tahan pose!' : 'Siapkan pose'}</span>
        </div>
      `;
    } else if (type === 'pause') {
      this.overlayEl.style.display = 'flex';
      this.overlayEl.style.background = 'rgba(1, 10, 23, 0.42)';
      this.overlayEl.innerHTML = `
        <div class="slot-message slot-message--pause">
          <span class="slot-success-mark">&#10003;</span>
          <span class="slot-message-label">FOTO ${this.photos.length} TERSIMPAN</span>
          <strong>Ganti pose!</strong>
          <span class="slot-message-hint">Foto ke-${this.currentTake} segera dimulai</span>
        </div>
      `;
    } else {
      this.overlayEl.style.display = 'none';
    }
  }

  hideOverlay() {
    if (this.overlayEl) {
      this.overlayEl.style.display = 'none';
      this.overlayEl.style.inset = '0';
    }
  }

  positionOverlayInActiveSlot() {
    if (!this.overlayEl) return;
    const slot = this.frameSlots[Math.min(this.photos.length, this.total - 1)];
    if (!slot) return;
    this.overlayEl.style.inset = 'auto';
    this.overlayEl.style.left = `${slot.x / 1080 * 100}%`;
    this.overlayEl.style.top = `${slot.y / (this.designH || 1920) * 100}%`;
    this.overlayEl.style.width = `${slot.w / 1080 * 100}%`;
    this.overlayEl.style.height = `${slot.h / (this.designH || 1920) * 100}%`;
  }

  /** White shutter flash over the slot that just fired + a small pop of the frame. */
  flashSlot(index) {
    const box = this.liveCanvas?.parentElement;
    const slot = this.frameSlots[index];
    if (!box || !slot) return;
    const flash = document.createElement('div');
    flash.className = 'camera-flash';
    flash.style.cssText = `left:${slot.x / 1080 * 100}%;top:${slot.y / (this.designH || 1920) * 100}%;width:${slot.w / 1080 * 100}%;height:${slot.h / (this.designH || 1920) * 100}%`;
    flash.addEventListener('animationend', () => flash.remove());
    box.appendChild(flash);
    box.classList.remove('is-shot');
    void box.offsetWidth; // restart the CSS animation
    box.classList.add('is-shot');
  }

  showCameraError(err) {
    let msg = 'Tidak dapat mengakses kamera.';
    let hint = '';

    if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
      msg = 'Akses kamera ditolak.';
      hint = 'Klik ikon 🔒 / kamera di address bar browser, lalu izinkan akses kamera, lalu refresh halaman.';
    } else if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
      msg = 'Kamera tidak ditemukan.';
      hint = 'Pastikan perangkat memiliki kamera dan kamera tidak sedang digunakan aplikasi lain.';
    } else if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
      msg = 'Kamera sedang digunakan.';
      hint = 'Tutup aplikasi lain yang menggunakan kamera (Zoom, Teams, dll), lalu refresh.';
    } else if (err.name === 'OverconstrainedError') {
      msg = 'Pengaturan kamera tidak didukung.';
      hint = 'Kamera tidak mendukung resolusi yang diminta. Silakan coba di browser lain.';
    } else if (err.name === 'SecurityError') {
      msg = 'Akses kamera diblokir.';
      hint = 'Kamera hanya bisa diakses via HTTPS atau localhost. Pastikan site dibuka dengan URL yang benar.';
    }

    if (this.statusEl) {
      this.statusEl.innerHTML = `
        <div class="camera-error">
          <p class="camera-error-icon">⚠️</p>
          <p class="camera-error-msg">${msg}</p>
          ${hint ? `<p class="camera-error-hint">💡 ${hint}</p>` : ''}
          <button onclick="location.reload()" class="camera-error-btn">🔄 Refresh &amp; Coba Lagi</button>
        </div>
      `;
    }
    if (this.btnStartEl) {
      this.btnStartEl.disabled = true;
      this.btnStartEl.textContent = '📷 Kamera Tidak Ada';
    }
  }

  startCapture() {
    if (this.capturing) return;
    if (!this.cameraReady) {
      if (this.statusEl) {
        this.statusEl.innerHTML = `<p class="text-sm" style="color:#b91c1c">Camera not ready. Please allow camera access and refresh the page.</p>`;
      }
      return;
    }

    this.photos = [];
    this.liveImages = [];
    this.currentTake = 1;
    this.isIntermission = false;
    this.capturing = true;
    this.setStageState('countdown', `FOTO 1 DARI ${this.total}`);

    if (this.btnStartEl) this.btnStartEl.style.display = 'none';
    this.setStatus('');

    this.renderProgressDots();

    this.startCountdown(cfgSec('countdown_sec', 3));
  }

  startCountdown(seconds) {
    // Bersihin interval sebelumnya biar ngga double
    if (this.countdownInterval) {
      clearInterval(this.countdownInterval);
      this.countdownInterval = null;
    }
    this.countdownValue = seconds;
    if (this.currentTake > 1) this.setStatus(`Foto ${this.currentTake} dari ${this.total}`, 'Tahan pose kamu!');
    this.showOverlay(this.currentTake > 1 ? 'intermission' : 'countdown', seconds);
    this.setStageState('countdown', `FOTO ${this.currentTake} · ${seconds}`);
    this.playCountdownBeep(seconds);

    this.countdownInterval = setInterval(() => {
      this.countdownValue--;

      if (this.countdownValue > 0) {
        this.showOverlay(this.currentTake > 1 ? 'intermission' : 'countdown', this.countdownValue);
        this.setStageState('countdown', `FOTO ${this.currentTake} · ${this.countdownValue}`);
        this.playCountdownBeep(this.countdownValue);
      } else {
        clearInterval(this.countdownInterval);
        this.countdownInterval = null;
        setTimeout(() => this.capturePhoto(), 100);
      }
    }, 1000);
  }

  capturePhoto(retry = false) {
    if (!this.videoEl || !this.stream) {
      if (!retry) {
        // Retry once after a short delay in case stream just connected
        setTimeout(() => this.capturePhoto(true), 200);
        return;
      }
      // Still no camera - abort and show error
      console.error('Camera capture failed: no video stream available');
      this.capturing = false;
      clearInterval(this.countdownInterval);
      this.hideOverlay();
      if (this.btnStartEl) {
        this.btnStartEl.style.display = '';
        this.btnStartEl.disabled = false;
        this.btnStartEl.innerHTML = 'Coba lagi <span>→</span>';
      }
      if (this.statusEl) {
        this.statusEl.innerHTML = `<p class="text-sm" style="color:#b91c1c">Gagal mengambil foto. Pastikan browser punya akses kamera.</p>`;
      }
      return;
    }

    this.playShutter();
    this.flashSlot(Math.min(this.photos.length, this.total - 1));
    this.setStageState('captured', 'JEPRET!');
    const video = this.videoEl;
    const vw = video.videoWidth || 1920;
    const vh = video.videoHeight || 1440;

    // Crop the raw frame to the same aspect ratio the live preview shows
    // (object-fit: cover on a fixed-aspect container, this.captureAspect),
    // centered — so the captured photo matches exactly what the user saw,
    // and matches what the frame's photo slot will show once composed.
    const srcAspect = vw / vh;
    let sx = 0, sy = 0, sw = vw, sh = vh;
    if (srcAspect > this.captureAspect) {
      sw = Math.round(vh * this.captureAspect);
      sx = Math.round((vw - sw) / 2);
    } else {
      sh = Math.round(vw / this.captureAspect);
      sy = Math.round((vh - sh) / 2);
    }

    // Cap capture resolution — the strip slots only need ~920px per photo,
    // so capturing at full resolution wastes upload size and processing time.
    const MAX_EDGE = 1280;
    const cw = Math.min(sw, MAX_EDGE);
    const ch = Math.round(cw / this.captureAspect);

    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d');

    ctx.drawImage(video, sx, sy, sw, sh, 0, 0, cw, ch);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    this.photos.push(dataUrl);
    const photoIndex = this.photos.length - 1;
    this.loadImage(dataUrl).then((img) => {
      this.liveImages[photoIndex] = img;
      this.drawLiveComposite();
    });
    this.drawLiveComposite();
    this.renderProgressDots();

    if (this.photos.length < this.total) {
      // Langsung tampilkan pause screen
      this.isIntermission = true;
      this.startIntermission();
    } else if (this.photos.length >= this.total) {
      // Done!
      this.capturing = false;
      if (this.countdownInterval) {
        clearInterval(this.countdownInterval);
        this.countdownInterval = null;
      }
      this.setStageState('complete', 'SELESAI');
      this.drawLiveComposite();
      setTimeout(() => {
        this.onComplete(this.photos.slice(0, this.total));
      }, 500);
    }
  }

  startIntermission() {
    if (!this.capturing || this.photos.length >= this.total) return;

    // Tampilkan pause screen "Siapkan Pose Baru" selama 3 detik
    this.currentTake = this.photos.length + 1;
    this.showOverlay('pause', null);
    this.setStatus(`Foto ${this.photos.length} tersimpan ✓`, `Ganti pose, Foto ${this.currentTake} segera dimulai`);
    this.setStageState('intermission', 'GANTI POSE');
    this.playTone(620, 0.1, 0, 0.1);
    this.playTone(840, 0.13, 0.14, 0.11);

    // Setelah 3 detik, mulai countdown foto 2
    this.countdownInterval = setTimeout(() => {
      this.startCountdown(cfgSec('countdown_sec', 3));
    }, cfgSec('pose_gap_sec', 3) * 1000);
  }

  /**
   * Cleanup
   */
  destroy() {
    this.cameraReady = false;
    if (this.liveDrawRaf) {
      cancelAnimationFrame(this.liveDrawRaf);
      this.liveDrawRaf = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
    }
    if (this.countdownInterval) {
      clearInterval(this.countdownInterval);
    }
    if (this.audioContext) {
      this.audioContext.close().catch(() => {});
      this.audioContext = null;
    }
    const container = document.getElementById('camera-mount');
    if (container) container.innerHTML = '';
  }
}

// Export for use in main.js
window.PhotoCamera = PhotoCamera;
