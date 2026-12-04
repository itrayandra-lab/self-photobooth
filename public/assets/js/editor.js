/**
 * Photo Booth PHP - Editor Module
 * Supports multiple frames and photo filters
 *
 * IMPORTANT: Filter is applied via ctx.filter (canvas drawing operation),
 * NOT via canvas.style.filter (CSS). CSS filter only affects visual display;
 * canvas.toDataURL() captures pixels, so any CSS filter is lost on export.
 * ctx.filter bakes the filter into pixels so it survives export.
 */

const CANVAS_W = 1080;
const CANVAS_H = 1920;
const SLOT_COUNT = 2;

// Fallback slot geometry (frame_2's known layout) — only used if a frame's
// transparent photo-holes can't be auto-detected (e.g. it has no real alpha
// channel at all).
const FALLBACK_NATIVE_SIZE = { w: 2295, h: 4080 };
const FALLBACK_SLOTS = [
  { x: 173, y: 482, width: 1947, height: 1527, radius: 0 },
  { x: 173, y: 2073, width: 1947, height: 1527, radius: 0 },
];

// Admin-uploaded frames can be any size/layout — we can't hardcode their
// photo-hole positions. Instead we scan each frame's alpha channel once
// (cached by URL) to find its actual transparent slot rectangles, so any
// custom frame works correctly without per-frame configuration.
const frameGeometryCache = new Map();

function findTransparentSlots(img, nativeW, nativeH) {
  const WORK_EDGE = 500;
  const scale = WORK_EDGE / Math.max(nativeW, nativeH);
  const workW = Math.max(1, Math.round(nativeW * scale));
  const workH = Math.max(1, Math.round(nativeH * scale));

  const off = document.createElement('canvas');
  off.width = workW;
  off.height = workH;
  const octx = off.getContext('2d');
  octx.drawImage(img, 0, 0, workW, workH);
  const { data } = octx.getImageData(0, 0, workW, workH);

  const total = workW * workH;
  const transparent = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    transparent[i] = data[i * 4 + 3] < 80 ? 1 : 0;
  }

  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  const components = [];

  for (let start = 0; start < total; start++) {
    if (!transparent[start] || visited[start]) continue;
    let qHead = 0, qTail = 0;
    queue[qTail++] = start;
    visited[start] = 1;
    let minX = workW, maxX = 0, minY = workH, maxY = 0, count = 0;

    while (qHead < qTail) {
      const idx = queue[qHead++];
      const x = idx % workW;
      const y = (idx / workW) | 0;
      count++;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;

      if (x > 0 && transparent[idx - 1] && !visited[idx - 1]) { visited[idx - 1] = 1; queue[qTail++] = idx - 1; }
      if (x < workW - 1 && transparent[idx + 1] && !visited[idx + 1]) { visited[idx + 1] = 1; queue[qTail++] = idx + 1; }
      if (y > 0 && transparent[idx - workW] && !visited[idx - workW]) { visited[idx - workW] = 1; queue[qTail++] = idx - workW; }
      if (y < workH - 1 && transparent[idx + workW] && !visited[idx + workW]) { visited[idx + workW] = 1; queue[qTail++] = idx + workW; }
    }

    components.push({ minX, maxX, minY, maxY, count });
  }

  const minArea = total * 0.004; // ignore small anti-aliasing/noise specks
  const scaleBack = 1 / scale;
  return components
    .filter((c) => c.count >= minArea)
    .sort((a, b) => b.count - a.count)
    .slice(0, 6) // frame boleh punya 2-6 lubang foto
    .sort((a, b) => Math.round(a.minY / 20) - Math.round(b.minY / 20) || a.minX - b.minX) // baris dulu, lalu kiri-ke-kanan
    .map((c) => ({
      x: Math.round(c.minX * scaleBack),
      y: Math.round(c.minY * scaleBack),
      width: Math.round((c.maxX - c.minX + 1) * scaleBack),
      height: Math.round((c.maxY - c.minY + 1) * scaleBack),
      radius: 0,
    }));
}

/**
 * Detect a frame's real photo-slot rectangles + native size by scanning its
 * alpha channel for transparent holes. Cached per URL. Falls back to
 * frame_2's known geometry if detection fails (e.g. no transparency).
 */
function detectFrameGeometry(frameUrl) {
  if (frameGeometryCache.has(frameUrl)) {
    return frameGeometryCache.get(frameUrl);
  }

  const promise = new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const nativeW = img.naturalWidth;
      const nativeH = img.naturalHeight;
      let slots = [];
      try {
        slots = findTransparentSlots(img, nativeW, nativeH);
      } catch (e) {
        slots = [];
      }
      if (slots.length >= SLOT_COUNT) {
        resolve({ slots, nativeW, nativeH, img });
      } else {
        resolve({ slots: FALLBACK_SLOTS, nativeW: FALLBACK_NATIVE_SIZE.w, nativeH: FALLBACK_NATIVE_SIZE.h, img });
      }
    };
    img.onerror = () => {
      resolve({ slots: FALLBACK_SLOTS, nativeW: FALLBACK_NATIVE_SIZE.w, nativeH: FALLBACK_NATIVE_SIZE.h, img: null });
    };
    img.src = frameUrl;
  });

  frameGeometryCache.set(frameUrl, promise);
  return promise;
}
window.detectFrameGeometry = detectFrameGeometry;

// Filters: key, label, CSS-filter string. The syntax is identical to Canvas 2D
// ctx.filter, which bakes the filter into pixels so it survives toDataURL
// (canvas.style.filter would not). Works in Chromium/Firefox; Safari < 18 has
// no ctx.filter, so there only "Normal" is offered (see FILTERS_SUPPORTED).
const FILTER_LIST = [
  ['brightness', 'Cerah', 'brightness(1.15) saturate(1.1)'],
  ['none', 'Normal', 'none'],
  ['vivid', 'Vivid', 'saturate(1.55) contrast(1.1) brightness(1.03)'],
  ['warm', 'Golden', 'sepia(0.28) saturate(1.35) hue-rotate(-12deg) brightness(1.07)'],
  ['cool', 'Cool', 'saturate(1.12) hue-rotate(14deg) brightness(1.05) contrast(1.05)'],
  ['dreamy', 'Dreamy', 'brightness(1.12) contrast(0.88) saturate(1.2) hue-rotate(-8deg)'],
  ['fade', 'Fade', 'contrast(0.85) brightness(1.12) saturate(0.75) sepia(0.18)'],
  ['cinema', 'Cinema', 'contrast(1.22) saturate(0.85) sepia(0.15) hue-rotate(-8deg) brightness(0.95)'],
  ['sepia', 'Retro', 'sepia(0.8)'],
  ['grayscale', 'B&W', 'grayscale(100%)'],
  ['noir', 'Noir', 'grayscale(1) contrast(1.45) brightness(0.95)'],
];
const FILTER_MAP = Object.fromEntries(FILTER_LIST.map(([k, , css]) => [k, css]));
const FILTERS_SUPPORTED = (() => {
  try { return 'filter' in CanvasRenderingContext2D.prototype; } catch (e) { return false; }
})();
window.FILTER_LIST = FILTER_LIST;
window.FILTER_MAP = FILTER_MAP;
window.FILTERS_SUPPORTED = FILTERS_SUPPORTED;

// The on-screen preview is rendered at reduced resolution (cheap, instant
// filter switching); the full 1080x1920 render only happens at save time.
const PREVIEW_W = 720;

function loadImg(src) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** Cover-crop source rect for drawing `img` into a w x h box. */
function coverRect(img, w, h) {
  const srcAspect = img.naturalWidth / img.naturalHeight;
  const boxAspect = w / h;
  let sx = 0, sy = 0, sw = img.naturalWidth, sh = img.naturalHeight;
  if (srcAspect > boxAspect) {
    sw = Math.round(img.naturalHeight * boxAspect);
    sx = Math.round((img.naturalWidth - sw) / 2);
  } else {
    sh = Math.round(img.naturalWidth / boxAspect);
    sy = Math.round((img.naturalHeight - sh) / 2);
  }
  return [sx, sy, sw, sh];
}

class PhotoEditor {
  constructor(options) {
    this.photos = options.photos || [];
    this.frameUsed = options.frameUsed || "frame_2";
    this.frameUrl = options.frameUrl || "/assets/frames/frame_2.png";
    this.currentFilter = options.initialFilter || "none";
    this.onStickersChange = options.onStickersChange || (() => {});
    this.geo = null;
    this.photoImgs = null;
    this.layer = null;
    this.raf = 0;
    this.readyPromise = null;
  }

  /** Mount the preview canvas + sticker layer; resolves once the first render is on screen. */
  init() {
    const mount = document.getElementById("editor-mount");
    if (!mount) return Promise.resolve();

    mount.innerHTML = `
      <div class="editor-stage" id="editor-stage">
        <canvas id="editor-canvas" width="${PREVIEW_W}" height="${Math.round(PREVIEW_W * CANVAS_H / CANVAS_W)}"></canvas>
        <div class="sticker-layer" id="sticker-layer"></div>
      </div>
    `;
    this.canvasEl = document.getElementById("editor-canvas");
    this.stageEl = document.getElementById("editor-stage");
    if (window.Stickers) {
      this.layer = new window.Stickers.Layer({
        stage: this.stageEl,
        layerEl: document.getElementById("sticker-layer"),
        onChange: () => this.onStickersChange(this.layer),
      });
    }
    this.readyPromise = this.loadAssets().then(() => {
      this.revealStrip();
      this.drawCanvas();
    });
    return this.readyPromise;
  }

  /** Photos and frame geometry are decoded once and reused by every render. */
  async loadAssets() {
    const [geo, imgs] = await Promise.all([
      detectFrameGeometry(this.frameUrl),
      Promise.all(this.photos.map(loadImg)),
    ]);
    this.geo = geo;
    this.photoImgs = imgs;
  }

  revealStrip() {
    this.stageEl?.classList.add("is-revealed");
  }

  /** Change the active frame */
  async setFrame(frameKey, frameUrl) {
    this.frameUsed = frameKey;
    this.frameUrl = frameUrl;
    if (!this.canvasEl?.isConnected) return;
    this.geo = await detectFrameGeometry(this.frameUrl);
    this.drawCanvas();
  }

  /** Change the photo filter. Re-renders the low-res preview on the next frame. */
  setFilter(filter) {
    this.currentFilter = filter;
    this.drawCanvas();
  }

  /** Coalesced preview render (many taps in one frame = one draw). */
  drawCanvas() {
    if (this.raf || !this.geo) return;
    this.raf = requestAnimationFrame(() => {
      this.raf = 0;
      if (this.canvasEl?.isConnected) this.renderTo(this.canvasEl, PREVIEW_W, false);
    });
  }

  /**
   * Render the framed strip at `width` px wide (height follows 9:16).
   * Filter applies to the photos only; frame and stickers are drawn unfiltered.
   */
  renderTo(canvas, width, withStickers) {
    const geo = this.geo;
    if (!geo || !this.photoImgs) return;
    const W = width;
    const H = Math.round(width * geo.nativeH / geo.nativeW); // rasio asli frame
    canvas.style.aspectRatio = W + ' / ' + H;
    document.documentElement.style.setProperty('--frame-ar', String(geo.nativeW / geo.nativeH));
    if (canvas.width !== W) canvas.width = W;
    if (canvas.height !== H) canvas.height = H;
    const ctx = canvas.getContext("2d");
    const kx = W / geo.nativeW;
    const ky = H / geo.nativeH;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.filter = "none";
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, W, H);

    // ctx.filter is sticky: set for the photos, reset before the frame.
    ctx.filter = FILTERS_SUPPORTED ? (FILTER_MAP[this.currentFilter] || "none") : "none";
    for (let i = 0; i < this.photoImgs.length && i < geo.slots.length; i++) {
      const img = this.photoImgs[i];
      if (!img) continue;
      const s = geo.slots[i];
      const x = Math.round(s.x * kx), y = Math.round(s.y * ky);
      const w = Math.round(s.width * kx), h = Math.round(s.height * ky);
      const [sx, sy, sw, sh] = coverRect(img, w, h);
      ctx.drawImage(img, sx, sy, sw, sh, x, y, w, h);
    }
    ctx.filter = "none";

    // Frame ON TOP — its transparent holes reveal the photos behind.
    if (geo.img) ctx.drawImage(geo.img, 0, 0, W, H);

    if (withStickers && this.layer && window.Stickers) {
      window.Stickers.drawStickers(ctx, this.layer.items, W, H);
    }
  }

  /** Tiny filter preview of the first photo (square cover crop). */
  drawFilterThumb(canvas, filterKey) {
    const img = this.photoImgs && this.photoImgs[0];
    if (!img) return;
    const ctx = canvas.getContext("2d");
    const [sx, sy, sw, sh] = coverRect(img, 1, 1);
    ctx.filter = FILTERS_SUPPORTED ? (FILTER_MAP[filterKey] || "none") : "none";
    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
    ctx.filter = "none";
  }

  fillFilterThumbs(root) {
    (root || document).querySelectorAll("canvas[data-filter-thumb]").forEach((c) => {
      this.drawFilterThumb(c, c.dataset.filterThumb);
    });
  }

  /** Full-resolution export (filter + stickers baked in) as a JPEG data URL. */
  async exportDataUrl() {
    if (this.readyPromise) await this.readyPromise;
    const off = document.createElement("canvas");
    this.renderTo(off, CANVAS_W * 2, true); // 2160x3840: cukup tajam untuk cetak A5/A4
    return off.toDataURL("image/jpeg", 0.92);
  }
}

window.PhotoEditor = PhotoEditor;
