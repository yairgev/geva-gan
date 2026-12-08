// Face detection (MediaPipe, runs locally in the browser) + auto-framing of photos inside face slots
import { createCanvas } from './util.js';
import { getAsset } from './db.js';

const MP = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.3.0';
const MODEL = 'https://storage.googleapis.com/mediapipe-models/face_detector/blaze_face_short_range/float16/1/blaze_face_short_range.tflite';
let detectorP = null;
const cache = new Map(); // assetId -> box | null

function getDetector() {
  if (!detectorP) {
    detectorP = (async () => {
      const { FaceDetector, FilesetResolver } = await import(MP + '/vision_bundle.mjs');
      const files = await FilesetResolver.forVisionTasks(MP + '/wasm');
      return FaceDetector.createFromOptions(files, { baseOptions: { modelAssetPath: MODEL }, runningMode: 'IMAGE', minDetectionConfidence: 0.45 });
    })().catch(e => { detectorP = null; throw e; });
  }
  return detectorP;
}

// Returns the biggest face box in asset pixel coords, or null
export async function detectFace(asset) {
  if (cache.has(asset.id)) return cache.get(asset.id);
  let box = null;
  try {
    const det = await getDetector();
    // flatten transparency onto grey: the detector dislikes transparent pixels
    const k = Math.min(1, 1600 / Math.max(asset.w, asset.h));
    const c = createCanvas(asset.w * k, asset.h * k), x = c.getContext('2d');
    x.fillStyle = '#9a9a9a'; x.fillRect(0, 0, c.width, c.height);
    x.drawImage(asset.img, 0, 0, c.width, c.height);
    const res = det.detect(c);
    const best = (res.detections || []).map(d => d.boundingBox).sort((a, b) => b.width * b.height - a.width * a.height)[0];
    if (best) box = { x: best.originX / k, y: best.originY / k, w: best.width / k, h: best.height / k };
  } catch (e) {
    console.warn('face detection unavailable, using fallback', e);
    box = alphaHeadGuess(asset);
  }
  if (!box) box = alphaHeadGuess(asset);
  cache.set(asset.id, box);
  return box;
}

// Fallback for cut-out photos: the head is the top part of the visible subject
function alphaHeadGuess(asset) {
  const k = Math.min(1, 400 / Math.max(asset.w, asset.h));
  const w = Math.round(asset.w * k), hh = Math.round(asset.h * k);
  const c = createCanvas(w, hh), x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(asset.img, 0, 0, w, hh);
  const d = x.getImageData(0, 0, w, hh).data;
  let top = -1;
  const rows = [];
  for (let y = 0; y < hh; y++) {
    let x0 = -1, x1 = -1;
    for (let xx = 0; xx < w; xx++) if (d[(y * w + xx) * 4 + 3] > 100) { if (x0 < 0) x0 = xx; x1 = xx; }
    rows.push([x0, x1]);
    if (x0 >= 0 && top < 0) top = y;
  }
  if (top < 0) return null;
  const opaqueTop = rows.slice(0, 3).some(r => r[0] >= 0 && r[1] - r[0] > w * 0.9);
  if (opaqueTop) return null; // not a cut-out
  const headH = Math.min(hh - top, Math.round(hh * 0.22));
  let x0 = w, x1 = 0;
  for (let y = top; y < top + headH; y++) if (rows[y][0] >= 0) { x0 = Math.min(x0, rows[y][0]); x1 = Math.max(x1, rows[y][1]); }
  const size = Math.min(x1 - x0, headH);
  const cx = (x0 + x1) / 2;
  return { x: (cx - size / 2) / k, y: (top + size * 0.15) / k, w: size / k, h: size / k };
}

// Frame the face inside the layer box (sets crop zoom/offset). Returns true if a face was found.
export async function focusFace(l, { tight = 1.75 } = {}) {
  const a = await getAsset(l.assetId);
  if (!a) return false;
  const f = await detectFace(a);
  if (!f) return false;
  const cx = f.x + f.w / 2, cy = f.y + f.h / 2 - f.h * 0.08; // a bit up: include hair
  const region = Math.max(f.w, f.h) * tight;
  const s0 = Math.max(l.w / a.w, l.h / a.h); // cover scale, cm per px
  const want = Math.min(l.w, l.h) / region;
  const z = Math.max(1, want / s0);
  const s = s0 * z;
  l.fit = 'cover';
  l.crop = { z, x: (s * (a.w / 2 - cx)) / l.w, y: (s * (a.h / 2 - cy)) / l.h };
  return true;
}

// ---------- head cut-out for "head on a character" ----------
// Output geometry is fixed so bodies line up: width 2.6s, height 2.4s (s = face size),
// face centred horizontally, chin at HEAD_CHIN of the height.
export const HEAD_CHIN = 0.81;
const headCache = new Map(); // src asset id -> { asset, skin }

function alphaCoverage(c) {
  const k = Math.min(1, 200 / Math.max(c.width, c.height));
  const t = createCanvas(c.width * k, c.height * k), x = t.getContext('2d', { willReadFrequently: true });
  x.drawImage(c, 0, 0, t.width, t.height);
  const d = x.getImageData(0, 0, t.width, t.height).data;
  let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 200) n++;
  return n / (d.length / 4);
}

function sampleSkin(img, f) {
  const c = createCanvas(40, 30), x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, f.x + f.w * 0.25, f.y + f.h * 0.5, f.w * 0.5, f.h * 0.25, 0, 0, 40, 30);
  const d = x.getImageData(0, 0, 40, 30).data;
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < d.length; i += 4) {
    if (d[i + 3] < 200) continue;
    const l = (d[i] + d[i + 1] + d[i + 2]) / 3;
    if (l < 50 || l > 245 || d[i] < d[i + 2]) continue; // skip shadows, highlights, non-skin
    r += d[i]; g += d[i + 1]; b += d[i + 2]; n++;
  }
  if (n < 20) return null;
  return '#' + [r, g, b].map(v => Math.round(v / n).toString(16).padStart(2, '0')).join('');
}

export async function makeHead(asset, { removeBg, onStatus } = {}) {
  if (headCache.has(asset.id)) return headCache.get(asset.id);
  onStatus?.('🎯 מאתר את הפנים...');
  const f = await detectFace(asset);
  if (!f) throw new Error('לא נמצאו פנים בתמונה');
  const s = Math.max(f.w, f.h), cx = f.x + f.w / 2, chin = f.y + f.h * 1.02;
  const W = Math.round(2.6 * s), H = Math.round(2.4 * s);
  const left = cx - W / 2, top = chin - HEAD_CHIN * H;
  const skin = sampleSkin(asset.img, f) || '#f1c7a3';

  // crop (padding with transparency where the box leaves the photo)
  let crop = createCanvas(W, H);
  crop.getContext('2d').drawImage(asset.img, -left, -top);
  if (alphaCoverage(crop) > 0.97) {
    let cut = null;
    if (removeBg) {
      try {
        onStatus?.('✂️ מסיר רקע מסביב לראש (AI)...');
        const blob = await new Promise(r => crop.toBlob(r, 'image/png'));
        const out = await removeBg(blob);
        const im = await createImageBitmap(out);
        cut = createCanvas(W, H); cut.getContext('2d').drawImage(im, 0, 0, W, H);
      } catch (e) { console.warn('head bg removal failed', e); }
    }
    if (!cut) { // fallback: soft oval around face + hair
      cut = createCanvas(W, H); const x = cut.getContext('2d');
      x.drawImage(crop, 0, 0);
      const m = createCanvas(W, H), mx = m.getContext('2d');
      mx.filter = `blur(${Math.round(s * 0.05)}px)`;
      mx.beginPath(); mx.ellipse(W / 2, chin - top - s * 0.78, s * 0.72, s * 0.98, 0, 0, Math.PI * 2); mx.fill();
      x.globalCompositeOperation = 'destination-in'; x.drawImage(m, 0, 0);
    }
    crop = cut;
  }
  // Shape the cut: a soft oval around face + hair and a short neck below it. Anything else the
  // AI kept (shoulders, scarf, hood, other people, background bits) is cut away with a feathered edge.
  const ctx = crop.getContext('2d');
  const cy = chin - top;
  const fx0 = f.x + f.w / 2 - left; // face centre inside the crop
  const m = createCanvas(W, H), mx = m.getContext('2d');
  mx.filter = `blur(${Math.max(2, Math.round(s * 0.05))}px)`;
  mx.fillStyle = '#000';
  mx.beginPath(); mx.ellipse(fx0, cy - s * 0.92, s * 0.92, s * 1.1, 0, 0, Math.PI * 2); mx.fill();
  const g = mx.createLinearGradient(0, cy - s * 0.1, 0, cy + s * 0.24);
  g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  mx.fillStyle = g; mx.fillRect(fx0 - s * 0.24, cy - s * 0.3, s * 0.48, s * 0.56);
  ctx.globalCompositeOperation = 'destination-in'; ctx.drawImage(m, 0, 0);
  ctx.globalCompositeOperation = 'source-over';

  // Recentre on the visible head (hair can make the head asymmetric to the face box)
  const d = ctx.getImageData(0, 0, W, H).data;
  let sx = 0, sw = 0;
  const y0 = Math.max(0, Math.round(cy - s * 1.6)), y1 = Math.round(cy - s * 0.2);
  for (let y = y0; y < y1; y += 2) for (let x = 0; x < W; x += 2) { const a = d[(y * W + x) * 4 + 3]; if (a > 60) { sx += x * a; sw += a; } }
  const target = W / 2;
  // blend: mostly the face centre (keeps the chin over the body's neck), a bit of the head mass
  const cx2 = sw ? fx0 * 0.6 + (sx / sw) * 0.4 : fx0;
  if (Math.abs(cx2 - target) > 1) {
    const shifted = createCanvas(W, H);
    shifted.getContext('2d').drawImage(crop, Math.round(target - cx2), 0);
    crop = shifted;
  }

  const { addAssetFromCanvas } = await import('./db.js');
  const res = { asset: await addAssetFromCanvas(crop), skin };
  headCache.set(asset.id, res);
  return res;
}
