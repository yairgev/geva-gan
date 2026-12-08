// Rendering of layers (screen + print). Units: layer geometry in cm, drawn at `ppc` pixels per cm.
import { createCanvas, DEG, isHebrew } from './util.js';
import { assets } from './db.js';
import { resolveText } from './state.js';

export const MASKS = [
  ['none', 'ללא'], ['oval', 'אליפסה'], ['circle', 'עיגול'], ['soft', 'אליפסה רכה'], ['rounded', 'מעוגל'],
  ['heart', 'לב'], ['star', 'כוכב'], ['hex', 'משושה'], ['shield', 'מגן'], ['cloud', 'ענן'],
];

export function maskPath(ctx, shape, w, h) {
  ctx.beginPath();
  switch (shape) {
    case 'oval': case 'soft':
      ctx.ellipse(w / 2, h / 2, w / 2, h / 2, 0, 0, Math.PI * 2); break;
    case 'circle': {
      const r = Math.min(w, h) / 2; ctx.arc(w / 2, h / 2, r, 0, Math.PI * 2); break;
    }
    case 'rounded': {
      const r = Math.min(w, h) * 0.12;
      ctx.moveTo(r, 0); ctx.arcTo(w, 0, w, h, r); ctx.arcTo(w, h, 0, h, r); ctx.arcTo(0, h, 0, 0, r); ctx.arcTo(0, 0, w, 0, r); ctx.closePath(); break;
    }
    case 'heart': {
      const P = (x, y) => [x * w, y * h];
      ctx.moveTo(...P(0.5, 0.97));
      ctx.bezierCurveTo(...P(0.12, 0.70), ...P(0, 0.47), ...P(0, 0.29));
      ctx.bezierCurveTo(...P(0, 0.11), ...P(0.14, 0.01), ...P(0.28, 0.01));
      ctx.bezierCurveTo(...P(0.40, 0.01), ...P(0.47, 0.08), ...P(0.5, 0.17));
      ctx.bezierCurveTo(...P(0.53, 0.08), ...P(0.60, 0.01), ...P(0.72, 0.01));
      ctx.bezierCurveTo(...P(0.86, 0.01), ...P(1, 0.11), ...P(1, 0.29));
      ctx.bezierCurveTo(...P(1, 0.47), ...P(0.88, 0.70), ...P(0.5, 0.97));
      ctx.closePath(); break;
    }
    case 'star': {
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 0.45 : 1;
        const x = w / 2 + Math.cos(a) * r * (w / 2) / 0.951;
        const y = h * (1 + Math.sin(a) * r) / 1.809;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.closePath(); break;
    }
    case 'hex': {
      for (let i = 0; i < 6; i++) {
        const a = i * Math.PI / 3;
        const x = w / 2 + Math.cos(a) * w / 2, y = h / 2 + Math.sin(a) * h / 2;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      }
      ctx.closePath(); break;
    }
    case 'shield': {
      ctx.moveTo(w * 0.5, 0);
      ctx.quadraticCurveTo(w * 0.78, h * 0.1, w, h * 0.08);
      ctx.lineTo(w, h * 0.45);
      ctx.bezierCurveTo(w, h * 0.75, w * 0.75, h * 0.9, w * 0.5, h);
      ctx.bezierCurveTo(w * 0.25, h * 0.9, 0, h * 0.75, 0, h * 0.45);
      ctx.lineTo(0, h * 0.08);
      ctx.quadraticCurveTo(w * 0.22, h * 0.1, w * 0.5, 0);
      ctx.closePath(); break;
    }
    case 'cloud': {
      const c = [[0.25, 0.58, 0.24], [0.45, 0.38, 0.3], [0.7, 0.42, 0.27], [0.78, 0.66, 0.22], [0.5, 0.7, 0.28], [0.22, 0.72, 0.2]];
      for (const [cx, cy, r] of c) { ctx.moveTo(cx * w + r * w, cy * h); ctx.ellipse(cx * w, cy * h, r * w, r * h * 1.1, 0, 0, Math.PI * 2); }
      break;
    }
    default:
      ctx.rect(0, 0, w, h);
  }
}

export function maskIconSVG(shape) {
  const paths = {
    none: '<rect x="4" y="6" width="24" height="20" rx="2"/>',
    oval: '<ellipse cx="16" cy="16" rx="10" ry="13"/>',
    circle: '<circle cx="16" cy="16" r="12"/>',
    soft: '<defs><radialGradient id="sg"><stop offset=".6" stop-color="currentColor"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></radialGradient></defs><ellipse cx="16" cy="16" rx="12" ry="14" fill="url(#sg)"/>',
    rounded: '<rect x="4" y="6" width="24" height="20" rx="6"/>',
    heart: '<path d="M16 28C6 21 3 16 3 11a6.5 6.5 0 0 1 13-2 6.5 6.5 0 0 1 13 2c0 5-3 10-13 17z"/>',
    star: '<path d="M16 3l3.8 8.2 8.9 1-6.6 6 1.9 8.8L16 22.5 8 27l1.9-8.8-6.6-6 8.9-1z"/>',
    hex: '<path d="M4 16l6-11h12l6 11-6 11H10z"/>',
    shield: '<path d="M16 3c4 2 8 2 11 2v10c0 8-6 12-11 14C11 27 5 23 5 15V5c3 0 7 0 11-2z"/>',
    cloud: '<path d="M9 25a6 6 0 0 1-1-12 8 8 0 0 1 15-2 6.5 6.5 0 0 1 1 14z"/>',
  };
  return `<svg viewBox="0 0 32 32" fill="currentColor" style="color:#6c4dff">${paths[shape] || paths.none}</svg>`;
}

// ---------- pixel filters ----------
export const hasFx = fx => fx && (fx.b || fx.c || fx.s || fx.warm || fx.gray || fx.sepia);
function applyFx(c, W, H, fx) {
  const id = c.getImageData(0, 0, W, H), d = id.data;
  const br = (fx.b || 0) * 1.6;
  const cv = (fx.c || 0) * 2.55;
  const cf = (259 * (cv + 255)) / (255 * (259 - cv));
  const sat = 1 + (fx.s || 0) / 100;
  const gray = (fx.gray || 0) / 100, sep = (fx.sepia || 0) / 100, warm = (fx.warm || 0) * 0.35;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] === 0) continue;
    let r = d[i], g = d[i + 1], b = d[i + 2];
    r = cf * (r - 128) + 128 + br; g = cf * (g - 128) + 128 + br; b = cf * (b - 128) + 128 + br;
    const L = 0.299 * r + 0.587 * g + 0.114 * b;
    r = L + (r - L) * sat; g = L + (g - L) * sat; b = L + (b - L) * sat;
    if (gray) { r += (L - r) * gray; g += (L - g) * gray; b += (L - b) * gray; }
    if (sep) {
      const sr = r * 0.393 + g * 0.769 + b * 0.189, sg = r * 0.349 + g * 0.686 + b * 0.168, sb = r * 0.272 + g * 0.534 + b * 0.131;
      r += (sr - r) * sep; g += (sg - g) * sep; b += (sb - b) * sep;
    }
    if (warm) { r += warm; b -= warm; }
    d[i] = r; d[i + 1] = g; d[i + 2] = b;
  }
  c.putImageData(id, 0, 0);
}

// Same colour transform for a single hex colour (used to match body skin to an edited face)
export function fxColor(hex, fx) {
  if (!hasFx(fx)) return hex;
  const c = createCanvas(1, 1), x = c.getContext('2d', { willReadFrequently: true });
  x.fillStyle = hex; x.fillRect(0, 0, 1, 1); applyFx(x, 1, 1, fx);
  const d = x.getImageData(0, 0, 1, 1).data;
  return '#' + [d[0], d[1], d[2]].map(v => v.toString(16).padStart(2, '0')).join('');
}

// Effective print resolution of an image layer (dots per inch)
export function layerDPI(l, asset) {
  if (!asset) return Infinity;
  const z = l.crop?.z || 1;
  const cmPerPx = (l.fit === 'contain' ? Math.min : Math.max)(l.w / asset.w, l.h / asset.h) * z;
  return 2.54 / cmPerPx;
}

// Silhouette dilation: draws `src` in `color` grown by `r` px into ctx at (ox,oy)
export function dilate(ctx, src, r, color, ox = 0, oy = 0) {
  const sil = createCanvas(src.width, src.height), sc = sil.getContext('2d');
  sc.drawImage(src, 0, 0);
  sc.globalCompositeOperation = 'source-in';
  sc.fillStyle = color; sc.fillRect(0, 0, sil.width, sil.height);
  const steps = Math.min(72, Math.max(16, Math.ceil(r * 1.2)));
  const rings = r > 8 ? [1, 0.66, 0.33] : [1, 0.5];
  for (const k of rings)
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      ctx.drawImage(sil, ox + Math.cos(a) * r * k, oy + Math.sin(a) * r * k);
    }
  ctx.drawImage(sil, ox, oy);
}

// Build processed bitmap for an image layer: cover-fit + crop, filters, mask, sticker outline
export function processImage(l, asset, W, H) {
  W = Math.max(1, Math.round(W)); H = Math.max(1, Math.round(H));
  const base = createCanvas(W, H), c = base.getContext('2d', { willReadFrequently: !!hasFx(l.fx) });
  c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
  const iw = asset.w, ih = asset.h, z = l.crop?.z || 1;
  const s = (l.fit === 'contain' ? Math.min : Math.max)(W / iw, H / ih) * z;
  const dw = iw * s, dh = ih * s;
  const dx = (W - dw) / 2 + (l.crop?.x || 0) * W, dy = (H - dh) / 2 + (l.crop?.y || 0) * H;
  c.drawImage(asset.img, dx, dy, dw, dh);
  if (hasFx(l.fx)) applyFx(c, W, H, l.fx);
  if (l.mask === 'custom') {
    const m = assets.get(l.maskAssetId);
    if (m) { c.globalCompositeOperation = 'destination-in'; c.drawImage(m.img, 0, 0, W, H); c.globalCompositeOperation = 'source-over'; }
  } else if (l.mask && l.mask !== 'none') {
    c.globalCompositeOperation = 'destination-in';
    if (l.mask === 'soft') {
      c.save(); c.translate(W / 2, H / 2); c.scale(W / 2, H / 2);
      const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
      g.addColorStop(0, '#000'); g.addColorStop(0.62, '#000'); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.fillRect(-1, -1, 2, 2); c.restore();
    } else { maskPath(c, l.mask, W, H); c.fillStyle = '#000'; c.fill(); }
    c.globalCompositeOperation = 'source-over';
  }
  const sw = l.stroke?.w > 0 ? (l.stroke.w / l.w) * W : 0;
  if (sw < 0.5) return { canvas: base, pad: 0, W, H };
  const pad = Math.ceil(sw) + 2;
  const out = createCanvas(W + pad * 2, H + pad * 2), o = out.getContext('2d');
  dilate(o, base, sw, l.stroke.color || '#fff', pad, pad);
  o.drawImage(base, pad, pad);
  return { canvas: out, pad, W, H };
}

const procCache = new Map();
const keyOf = (l, a) => [l.assetId, a.w, a.h, l.mask, l.maskAssetId, !!assets.get(l.maskAssetId), l.fit, l.crop?.z, l.crop?.x, l.crop?.y, JSON.stringify(l.fx),
  l.stroke?.w > 0 ? (l.stroke.w / l.w).toFixed(4) + l.stroke.color : 0, (l.w / l.h).toFixed(3)].join('|');

function screenProcessed(l, asset) {
  const key = keyOf(l, asset);
  const hit = procCache.get(l.id);
  if (hit && hit.key === key) return hit.res;
  const aspect = l.w / l.h, long = 1300;
  const W = aspect >= 1 ? long : long * aspect, H = aspect >= 1 ? long / aspect : long;
  const res = processImage(l, asset, W, H);
  procCache.set(l.id, { key, res });
  return res;
}
export const clearProcCache = () => procCache.clear();

// ---------- text ----------
const measCtx = createCanvas(4, 4).getContext('2d');
export const fontStr = (l, px) => `${l.weight || 700} ${px}px "${l.font}", "Rubik", sans-serif`;

// split into visual-order glyph runs (handles Hebrew with embedded numbers/latin)
function visualRuns(text) {
  const tokens = text.match(/[0-9A-Za-z]+(?:[.,:/\-][0-9A-Za-z]+)*|[\s\S]/g) || [];
  if (isHebrew(text)) tokens.reverse();
  return tokens;
}

export function measureText(l, vars) {
  const px = 100, ppc = 100;
  const text = resolveText(l.text, vars) || ' ';
  measCtx.font = fontStr(l, l.size * px);
  const lines = text.split('\n');
  const lh = l.size * ppc * (l.lineH || 1.15);
  let maxW = 0;
  for (const ln of lines) maxW = Math.max(maxW, measCtx.measureText(ln || ' ').width);
  const sw = (l.strokeW || 0) * ppc;
  let w = maxW + sw * 2 + l.size * ppc * 0.12;
  let hgt = lines.length * lh + sw * 2;
  const ang = Math.abs(l.curve || 0) * DEG;
  if (ang > 0.01 && lines.length === 1) {
    const r = maxW / ang;
    const sag = r * (1 - Math.cos(Math.min(ang, Math.PI * 1.9) / 2));
    w = (ang >= Math.PI ? 2 * r : 2 * r * Math.sin(ang / 2)) + l.size * ppc * 1.1 + sw * 2;
    hgt = hgt + sag;
  }
  return { w: w / ppc, h: hgt / ppc };
}
export function fitText(l, vars) { const m = measureText(l, vars); l.w = m.w; l.h = m.h; return l; }

function drawTextLayer(ctx, l, ppc, vars) {
  const fs = l.size * ppc;
  const text = resolveText(l.text, vars);
  ctx.font = fontStr(l, fs);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.direction = isHebrew(text) ? 'rtl' : 'ltr';
  ctx.lineJoin = 'round'; ctx.miterLimit = 2;
  const H = l.h * ppc;
  let fill = l.color || '#000';
  if (l.color2) {
    const g = ctx.createLinearGradient(0, -H / 2, 0, H / 2);
    g.addColorStop(0, l.color); g.addColorStop(1, l.color2);
    fill = g;
  }
  const sw = (l.strokeW || 0) * ppc;
  const shadow = () => {
    if (!l.shadow) return;
    ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = fs * 0.12; ctx.shadowOffsetX = fs * 0.04; ctx.shadowOffsetY = fs * 0.06;
  };
  const noShadow = () => { ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0; ctx.shadowOffsetX = 0; ctx.shadowOffsetY = 0; };
  const ang = (l.curve || 0) * DEG;
  const lines = text.split('\n');

  if (Math.abs(ang) > 0.01 && lines.length === 1) {
    const runs = visualRuns(lines[0]);
    ctx.direction = 'ltr';
    const widths = runs.map(t => ctx.measureText(t).width);
    const total = widths.reduce((a, b) => a + b, 0) || 1;
    const r = total / Math.abs(ang);
    const sag = r * (1 - Math.cos(Math.min(Math.abs(ang), Math.PI * 1.9) / 2));
    const up = ang > 0;
    const place = (fn) => {
      let s = -total / 2;
      runs.forEach((t, i) => {
        const mid = s + widths[i] / 2; s += widths[i];
        const th = mid / r;
        ctx.save();
        if (up) { ctx.translate(r * Math.sin(th), r - r * Math.cos(th) - sag / 2); ctx.rotate(th); }
        else { ctx.translate(r * Math.sin(th), -(r - r * Math.cos(th)) + sag / 2); ctx.rotate(-th); }
        fn(t);
        ctx.restore();
      });
    };
    if (sw > 0) { shadow(); ctx.strokeStyle = l.strokeColor; ctx.lineWidth = sw * 2; place(t => ctx.strokeText(t, 0, 0)); noShadow(); }
    else shadow();
    ctx.fillStyle = fill; place(t => ctx.fillText(t, 0, 0)); noShadow();
    return;
  }
  const lh = fs * (l.lineH || 1.15);
  const y0 = -((lines.length - 1) * lh) / 2;
  if (sw > 0) {
    shadow(); ctx.strokeStyle = l.strokeColor; ctx.lineWidth = sw * 2;
    lines.forEach((ln, i) => ctx.strokeText(ln, 0, y0 + i * lh)); noShadow();
  } else shadow();
  ctx.fillStyle = fill;
  lines.forEach((ln, i) => ctx.fillText(ln, 0, y0 + i * lh));
  noShadow();
}

// ---------- slot placeholder ----------
function drawSlot(ctx, l, W, H, ppc) {
  ctx.save();
  ctx.translate(-W / 2, -H / 2);
  const m = l.mask === 'custom' && assets.get(l.maskAssetId);
  if (m) {
    const t = createCanvas(Math.max(1, W), Math.max(1, H)), tc = t.getContext('2d');
    tc.fillStyle = 'rgba(108,77,255,0.35)'; tc.fillRect(0, 0, t.width, t.height);
    tc.globalCompositeOperation = 'destination-in'; tc.drawImage(m.img, 0, 0, t.width, t.height);
    ctx.drawImage(t, 0, 0, W, H);
    ctx.setLineDash([ppc * 0.35, ppc * 0.25]); ctx.lineWidth = Math.max(1, ppc * 0.03); ctx.strokeStyle = '#6c4dff'; ctx.strokeRect(0, 0, W, H);
  } else {
    maskPath(ctx, l.mask === 'soft' ? 'oval' : l.mask, W, H);
    ctx.fillStyle = 'rgba(108,77,255,0.10)'; ctx.fill();
    ctx.setLineDash([ppc * 0.35, ppc * 0.25]); ctx.lineWidth = Math.max(1.5, ppc * 0.06); ctx.strokeStyle = '#6c4dff'; ctx.stroke();
  }
  ctx.setLineDash([]);
  const fs = Math.max(9, Math.min(W, H) * 0.09);
  ctx.fillStyle = '#6c4dff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = 'rtl';
  ctx.font = `${fs * 2.2}px sans-serif`; ctx.fillText('📷', W / 2, H / 2 - fs * 1.4);
  ctx.font = `700 ${fs}px Rubik, sans-serif`; ctx.fillText('לחצו להוספת תמונה', W / 2, H / 2 + fs * 0.6);
  if (l.hint) { ctx.font = `400 ${fs * 0.75}px Rubik, sans-serif`; ctx.fillText(l.hint, W / 2, H / 2 + fs * 1.8); }
  ctx.restore();
}

// ---------- layer + doc ----------
export function drawLayer(ctx, l, ppc, opts = {}) {
  if (!l.visible) return;
  ctx.save();
  ctx.translate(l.x * ppc, l.y * ppc);
  if (l.rot) ctx.rotate(l.rot * DEG);
  ctx.scale(l.flipX ? -1 : 1, l.flipY ? -1 : 1);
  ctx.globalAlpha *= l.opacity ?? 1;
  if (l.type === 'image') {
    const W = l.w * ppc, H = l.h * ppc;
    const asset = l.assetId && assets.get(l.assetId);
    if (!asset) { if (l.slot && !opts.export) drawSlot(ctx, l, W, H, ppc); }
    else {
      const res = opts.export ? processImage(l, asset, W, H) : screenProcessed(l, asset);
      const k = W / res.W;
      if (l.shadow) {
        ctx.shadowColor = 'rgba(0,0,0,0.42)'; ctx.shadowBlur = 0.4 * ppc;
        ctx.shadowOffsetX = 0.12 * ppc; ctx.shadowOffsetY = 0.2 * ppc;
      }
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(res.canvas, -W / 2 - res.pad * k, -H / 2 - res.pad * k, res.canvas.width * k, res.canvas.height * k);
    }
  } else if (l.type === 'text') drawTextLayer(ctx, l, ppc, opts.vars);
  ctx.restore();
}

export function renderDesign(doc, dpi, { mirror = false, includeBg = true } = {}) {
  const ppc = dpi / 2.54;
  const W = Math.round(doc.w * ppc), H = Math.round(doc.h * ppc);
  const c = createCanvas(W, H), ctx = c.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  if (mirror) { ctx.translate(W, 0); ctx.scale(-1, 1); }
  if (doc.bg && includeBg) { ctx.fillStyle = doc.bg; ctx.fillRect(0, 0, W, H); }
  for (const l of doc.layers) drawLayer(ctx, l, ppc, { export: true, vars: doc.vars });
  return c;
}

export function thumbnail(doc, maxSide = 360, opts = {}) {
  const ppc = maxSide / Math.max(doc.w, doc.h);
  const c = createCanvas(doc.w * ppc, doc.h * ppc), ctx = c.getContext('2d');
  if (doc.bg) { ctx.fillStyle = doc.bg; ctx.fillRect(0, 0, c.width, c.height); }
  for (const l of doc.layers) drawLayer(ctx, l, ppc, { vars: doc.vars, ...opts });
  return c;
}
