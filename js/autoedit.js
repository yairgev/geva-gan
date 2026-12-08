// Fully automatic photo editing: a real photo goes in, a finished design comes out.
// Enhance (light / contrast / colour cast) -> background removal when the slot needs a cut-out
// -> head cut for character slots -> face framing for frame/circle slots.
import { createCanvas, clamp } from './util.js';
import { addAssetFromBlob, addAssetFromCanvas, getAsset } from './db.js';
import { removeBg } from './bg.js';
import { focusFace } from './faces.js';
import { headify } from './templates.js';

const KEY = 'ss_autoedit';
export const autoEditOn = () => localStorage.getItem(KEY) !== '0';
export const setAutoEdit = v => localStorage.setItem(KEY, v ? '1' : '0');

const fxCache = new Map();
// Auto "levels": brightness, contrast, saturation and colour-cast fix from the histogram
export async function autoFx(asset) {
  if (fxCache.has(asset.id)) return fxCache.get(asset.id);
  const k = Math.min(1, 220 / Math.max(asset.w, asset.h));
  const c = createCanvas(asset.w * k, asset.h * k), x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(asset.img, 0, 0, c.width, c.height);
  const d = x.getImageData(0, 0, c.width, c.height).data;
  let n = 0, sL = 0, sL2 = 0, sR = 0, sB = 0, sS = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 128) continue;
    const r = d[i], g = d[i + 1], b = d[i + 2], L = 0.299 * r + 0.587 * g + 0.114 * b;
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b);
    n++; sL += L; sL2 += L * L; sR += r; sB += b; sS += mx ? (mx - mn) / mx : 0;
  }
  if (!n) return { b: 0, c: 0, s: 0, warm: 0, gray: 0, sepia: 0 };
  const mean = sL / n, sd = Math.sqrt(Math.max(0, sL2 / n - mean * mean)), sat = sS / n, cast = (sB - sR) / n;
  const fx = {
    b: Math.round(clamp((132 - mean) / 2.2, -18, 28)),      // dark phone photos get lifted
    c: Math.round(clamp((58 - sd) * 0.45, -6, 18)),          // flat photos get punch
    s: Math.round(sat < 0.18 ? 18 : sat < 0.3 ? 12 : 6),     // prints look duller than screens
    warm: Math.round(clamp(cast * 0.5, 0, 14)),              // fix blue indoor/shade cast
    gray: 0, sepia: 0,
  };
  fxCache.set(asset.id, fx);
  return fx;
}

function trimAlpha(canvas) {
  const W = canvas.width, H = canvas.height, d = canvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y += 2) for (let xx = 0; xx < W; xx += 2) if (d[(y * W + xx) * 4 + 3] > 20) { if (xx < x0) x0 = xx; if (xx > x1) x1 = xx; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) return canvas;
  const p = 4; x0 = Math.max(0, x0 - p); y0 = Math.max(0, y0 - p); x1 = Math.min(W - 1, x1 + p); y1 = Math.min(H - 1, y1 + p);
  const o = createCanvas(x1 - x0 + 1, y1 - y0 + 1); o.getContext('2d').drawImage(canvas, -x0, -y0);
  return o;
}

const cutCache = new Map();
export async function autoCutout(asset) {
  if (cutCache.has(asset.id)) return cutCache.get(asset.id);
  const out = await removeBg(asset.blob, { model: 'isnet_fp16' });
  const raw = await addAssetFromBlob(out, { persist: false });
  const c = createCanvas(raw.w, raw.h); c.getContext('2d').drawImage(raw.img, 0, 0);
  const a = await addAssetFromCanvas(trimAlpha(c));
  cutCache.set(asset.id, a);
  return a;
}

// Does this slot want the child cut out of the background? (full-body / free-standing slots)
export const wantsCutout = l => l.slot && !l.head && (l.mask || 'none') === 'none' && !l.maskAssetId && l.fit === 'contain';

// Edit layer l (already holding the raw photo) in place. Returns a short summary of what was done.
export async function autoEditLayer(doc, l, { onStatus } = {}) {
  const done = [];
  const src = await getAsset(l.assetId);
  if (!src) return done;
  onStatus?.('🪄 משפר אור וצבעים...');
  l.fx = await autoFx(src); done.push('אור וצבע');
  if (l.head) {
    await headify(doc, l, { onStatus }); done.push('גזירת ראש', 'התאמת צבע עור');
  } else if (wantsCutout(l)) {
    onStatus?.('✂️ מסיר רקע (AI)...');
    try {
      const cut = await autoCutout(src);
      Object.assign(l, { assetId: cut.id, origAssetId: src.id, crop: { z: 1, x: 0, y: 0 } });
      done.push('הסרת רקע');
    } catch (e) { console.warn('auto cutout failed', e); }
  }
  if (l.face && !l.head) {
    onStatus?.('🎯 ממרכז את הפנים...');
    if (await focusFace(l)) done.push('מרכוז פנים');
  }
  return done;
}
