/**
 * Photo Booth PHP - Sticker module
 * Emoji / text-badge stickers placed on the review strip.
 *
 * Each sticker is { id, glyph, x, y, size, rot } where x/y are the sticker
 * CENTER as a ratio of the strip (0..1), size is a ratio of the strip WIDTH
 * and rot is radians. Ratios make the low-res preview and the full-res export
 * identical. The same drawGlyph() paints both the on-screen sticker (a tiny
 * canvas) and the exported image, so what you see is what you save.
 * No network assets: emoji come from the OS emoji font.
 */
(function () {
  const MAX_STICKERS = 12;
  const MIN_SIZE = 0.08;
  const MAX_SIZE = 0.6;
  const EL_PX = 160; // backing resolution of the on-screen sticker canvas
  const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';

  const STICKER_CATS = [
    { key: 'love', label: 'Love', items: ['❤️', '💖', '💕', '💘', '💋', '😍', '🥰', '🌹', '💌', '💝'] },
    { key: 'cute', label: 'Lucu', items: ['🐱', '🐻', '🐰', '🐶', '🦋', '🌸', '🎀', '🍓', '☁️', '🌈', '🧸', '🐥'] },
    { key: 'party', label: 'Pesta', items: ['✨', '⭐', '🌟', '👑', '🎉', '🎈', '🥳', '📸', '🔥', '💎', '🎊', '🍾'] },
    { key: 'text', label: 'Teks', items: ['T:WOW!', 'T:CUTE', 'T:LOVE', 'T:BFF', 'T:SLAY', 'T:YAY!', 'T:OMG', 'T:HAPPY'] },
  ];

  /** Paint a glyph centered on (0,0) within a size x size box. */
  function drawGlyph(ctx, glyph, size) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    if (glyph.startsWith('T:')) {
      const text = glyph.slice(2);
      let fs = size * 0.36;
      ctx.font = `900 ${fs}px Geist, "Arial Black", Arial, sans-serif`;
      const w = ctx.measureText(text).width;
      if (w > size * 0.92) {
        fs *= (size * 0.92) / w;
        ctx.font = `900 ${fs}px Geist, "Arial Black", Arial, sans-serif`;
      }
      ctx.lineJoin = 'round';
      ctx.lineWidth = Math.max(2, fs * 0.22);
      ctx.strokeStyle = '#04142b';
      ctx.fillStyle = '#f2c77c';
      ctx.strokeText(text, 0, 0);
      ctx.fillText(text, 0, 0);
    } else {
      ctx.font = `${size * 0.78}px ${EMOJI_FONT}`;
      ctx.fillText(glyph, 0, size * 0.04);
    }
    ctx.restore();
  }

  /** Bake stickers into an export/preview context of W x H. */
  function drawStickers(ctx, items, W, H) {
    ctx.save();
    ctx.filter = 'none';
    for (const st of items) {
      ctx.save();
      ctx.translate(st.x * W, st.y * H);
      ctx.rotate(st.rot);
      drawGlyph(ctx, st.glyph, st.size * W);
      ctx.restore();
    }
    ctx.restore();
  }

  class StickerLayer {
    /**
     * @param {{stage:HTMLElement, layerEl:HTMLElement, onChange?:Function}} o
     */
    constructor(o) {
      this.stage = o.stage;
      this.layerEl = o.layerEl;
      this.onChange = o.onChange || (() => {});
      this.items = [];
      this.selId = null;
      this.uid = 0;
      this.pointers = new Map();
      // Tapping the photo (not a sticker) deselects.
      this.stage.addEventListener('pointerdown', (e) => {
        if (!e.target.closest('.sticker')) this.select(null);
      });
    }

    get full() { return this.items.length >= MAX_STICKERS; }
    selected() { return this.items.find((s) => s.id === this.selId) || null; }

    add(glyph) {
      if (this.full) return false;
      const it = {
        id: ++this.uid,
        glyph,
        x: 0.5 + (Math.random() - 0.5) * 0.4,
        y: 0.5 + (Math.random() - 0.5) * 0.5,
        size: 0.22,
        rot: (Math.random() - 0.5) * 0.4,
      };
      this.items.push(it);
      this.mount(it);
      this.select(it.id);
      return true;
    }

    mount(it) {
      const el = document.createElement('canvas');
      el.className = 'sticker sticker-pop';
      el.width = EL_PX;
      el.height = EL_PX;
      const ctx = el.getContext('2d');
      ctx.translate(EL_PX / 2, EL_PX / 2);
      drawGlyph(ctx, it.glyph, EL_PX);
      it.el = el;
      this.place(it);
      el.addEventListener('animationend', () => el.classList.remove('sticker-pop'));
      el.addEventListener('pointerdown', (e) => this.onDown(e, it));
      el.addEventListener('pointermove', (e) => this.onMove(e, it));
      const up = (e) => this.pointers.delete(e.pointerId);
      el.addEventListener('pointerup', up);
      el.addEventListener('pointercancel', up);
      this.layerEl.appendChild(el);
    }

    place(it) {
      const s = it.el.style;
      s.left = (it.x * 100) + '%';
      s.top = (it.y * 100) + '%';
      s.width = (it.size * 100) + '%';
      s.transform = `translate(-50%,-50%) rotate(${it.rot}rad)`;
    }

    onDown(e, it) {
      e.preventDefault();
      this.select(it.id);
      // Raise to top (z-order = array order, matches export).
      if (this.items[this.items.length - 1] !== it) {
        this.items.splice(this.items.indexOf(it), 1);
        this.items.push(it);
        this.layerEl.appendChild(it.el);
      }
      try { it.el.setPointerCapture(e.pointerId); } catch (_) {}
      this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    onMove(e, it) {
      const prev = this.pointers.get(e.pointerId);
      if (!prev || it.id !== this.selId) return;
      const rect = this.layerEl.getBoundingClientRect();
      if (!rect.width) return;
      if (this.pointers.size >= 2) {
        // Pinch: scale + rotate by the change in distance/angle between two fingers.
        const others = [...this.pointers.entries()].find(([id]) => id !== e.pointerId);
        if (others) {
          const o = others[1];
          const d0 = Math.hypot(prev.x - o.x, prev.y - o.y);
          const d1 = Math.hypot(e.clientX - o.x, e.clientY - o.y);
          const a0 = Math.atan2(prev.y - o.y, prev.x - o.x);
          const a1 = Math.atan2(e.clientY - o.y, e.clientX - o.x);
          if (d0 > 8) it.size = Math.min(MAX_SIZE, Math.max(MIN_SIZE, it.size * (d1 / d0)));
          it.rot += a1 - a0;
        }
      } else {
        it.x = Math.min(1, Math.max(0, it.x + (e.clientX - prev.x) / rect.width));
        it.y = Math.min(1, Math.max(0, it.y + (e.clientY - prev.y) / rect.height));
      }
      prev.x = e.clientX;
      prev.y = e.clientY;
      this.place(it);
    }

    select(id) {
      this.selId = id;
      for (const s of this.items) s.el.classList.toggle('is-selected', s.id === id);
      this.onChange();
    }

    scaleBy(f) {
      const it = this.selected();
      if (!it) return;
      it.size = Math.min(MAX_SIZE, Math.max(MIN_SIZE, it.size * f));
      this.place(it);
    }

    rotateBy(rad) {
      const it = this.selected();
      if (!it) return;
      it.rot += rad;
      this.place(it);
    }

    duplicate() {
      const it = this.selected();
      if (!it || this.full) return;
      const copy = { ...it, id: ++this.uid, x: Math.min(1, it.x + 0.06), y: Math.min(1, it.y + 0.04), el: null };
      this.items.push(copy);
      this.mount(copy);
      this.select(copy.id);
    }

    removeSelected() {
      const it = this.selected();
      if (!it) return;
      it.el.remove();
      this.items.splice(this.items.indexOf(it), 1);
      this.select(null);
    }

    clear() {
      this.items.forEach((s) => s.el.remove());
      this.items.length = 0;
      this.select(null);
    }
  }

  window.Stickers = { CATS: STICKER_CATS, MAX: MAX_STICKERS, drawGlyph, drawStickers, Layer: StickerLayer };
})();
