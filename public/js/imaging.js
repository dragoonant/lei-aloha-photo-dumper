// Client-side image processing: crop/resize, "film" look, date stamp, JPEG encoding.

export const FULL_MAX = 2048;
export const THUMB_MAX = 480;

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function fit(w, h, max) {
  const s = Math.min(1, max / Math.max(w, h));
  return [Math.round(w * s), Math.round(h * s)];
}

function toBlob(canvas, quality) {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode image'))), 'image/jpeg', quality),
  );
}

/**
 * Draw `source` (video, image or bitmap) into a new canvas.
 * crop: {sx, sy, sw, sh} in source pixels; mirror flips horizontally (selfie preview).
 */
export function drawSource(source, crop, { max = FULL_MAX, mirror = false } = {}) {
  const [w, h] = fit(crop.sw, crop.sh, max);
  const canvas = makeCanvas(w, h);
  const ctx = canvas.getContext('2d');
  if (mirror) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(source, crop.sx, crop.sy, crop.sw, crop.sh, 0, 0, w, h);
  return canvas;
}

/** Centered crop of a (sw x sh) source to the given aspect ratio (width / height). */
export function coverCrop(sw, sh, aspect) {
  if (sw / sh > aspect) {
    const cw = Math.round(sh * aspect);
    return { sx: Math.round((sw - cw) / 2), sy: 0, sw: cw, sh };
  }
  const ch = Math.round(sw / aspect);
  return { sx: 0, sy: Math.round((sh - ch) / 2), sw, sh: ch };
}

// Per-channel tone curves for a warm, slightly faded disposable-camera look.
const LUT = (() => {
  const r = new Uint8ClampedArray(256);
  const g = new Uint8ClampedArray(256);
  const b = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i++) {
    const x = i / 255;
    // Gentle S-curve for contrast.
    const s = x < 0.5 ? 2 * x * x : 1 - 2 * (1 - x) * (1 - x);
    const c = x * 0.55 + s * 0.45;
    // Lifted blacks + warm cast.
    r[i] = 255 * (0.06 + c * 0.96);
    g[i] = 255 * (0.05 + c * 0.9);
    b[i] = 255 * (0.08 + c * 0.78);
  }
  return { r, g, b };
})();

export function applyFilmLook(canvas, date = new Date()) {
  const { width: w, height: h } = canvas;
  const ctx = canvas.getContext('2d');
  const img = ctx.getImageData(0, 0, w, h);
  const d = img.data;
  const sat = 1.12;
  for (let i = 0; i < d.length; i += 4) {
    let r = LUT.r[d[i]];
    let g = LUT.g[d[i + 1]];
    let b = LUT.b[d[i + 2]];
    const l = 0.299 * r + 0.587 * g + 0.114 * b;
    const grain = (Math.random() - 0.5) * 14;
    d[i] = l + (r - l) * sat + grain;
    d[i + 1] = l + (g - l) * sat + grain;
    d[i + 2] = l + (b - l) * sat + grain;
  }
  ctx.putImageData(img, 0, 0);

  // Vignette.
  const grad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.hypot(w, h) / 2);
  grad.addColorStop(0, 'rgba(0,0,0,0)');
  grad.addColorStop(1, 'rgba(20,8,0,0.38)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  drawDateStamp(ctx, w, h, date);
  return canvas;
}

function drawDateStamp(ctx, w, h, date) {
  const yy = String(date.getFullYear()).slice(-2);
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const dd = String(date.getDate()).padStart(2, '0');
  const text = `'${yy}  ${mm}  ${dd}`;
  const size = Math.round(Math.min(w, h) * 0.045);
  ctx.save();
  ctx.font = `700 ${size}px "Courier New", ui-monospace, monospace`;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'bottom';
  const x = w - size * 1.2;
  const y = h - size * 0.9;
  ctx.shadowColor = 'rgba(255, 120, 20, 0.85)';
  ctx.shadowBlur = size * 0.45;
  ctx.fillStyle = '#ff9a3c';
  ctx.globalAlpha = 0.92;
  ctx.fillText(text, x, y);
  ctx.restore();
}

/** Encode a processed canvas into full-size + thumbnail JPEG blobs. */
export async function encode(canvas) {
  const photo = await toBlob(canvas, 0.88);
  const [tw, th] = fit(canvas.width, canvas.height, THUMB_MAX);
  const t = makeCanvas(tw, th);
  t.getContext('2d').drawImage(canvas, 0, 0, tw, th);
  const thumb = await toBlob(t, 0.75);
  return { photo, thumb, width: canvas.width, height: canvas.height };
}

/** Decode a picked file (respects EXIF orientation in modern browsers). */
export function loadImageFile(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ img, release: () => URL.revokeObjectURL(url) });
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Couldn't read ${file.name || 'that image'} — try a JPEG or PNG.`));
    };
    img.src = url;
  });
}
