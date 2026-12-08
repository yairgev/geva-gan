// Importing ready-made editing templates: Photoshop PSD, PDF, and images from Canva / websites.
import { h, fill, createCanvas, canvasToBlob, loadImage, toast, clamp, fmt, round } from './util.js';
import { openModal, slider, checkRow, seg } from './ui.js';
import { addAssetFromCanvas, addAssetFromBlob } from './db.js';
import { imageLayer, textLayer } from './state.js';
import { fitText } from './render.js';

const AGPSD = 'https://cdn.jsdelivr.net/npm/ag-psd@34.2.4/+esm';
const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/build';
const PH_RE = /(photo|image|picture|\bpic\b|placeholder|insert|your|face|head|kid|child|תמונ|צילום|פנים|ראש|הכנס|ילד|כאן)/i;
const FACE_RE = /(face|head|פנים|ראש)/i;

const FONT_MAP = [
  [/rubik/i, 'Rubik', 900], [/heebo/i, 'Heebo', 900], [/secular/i, 'Secular One', 400], [/suez/i, 'Suez One', 400],
  [/varela/i, 'Varela Round', 400], [/amatic/i, 'Amatic SC', 700], [/karantina/i, 'Karantina', 700],
  [/frank|ruhl|david|narkis|times/i, 'Frank Ruhl Libre', 900], [/bellefair/i, 'Bellefair', 400], [/fredoka/i, 'Fredoka', 700],
];
function mapFont(name = '') {
  for (const [re, f, w] of FONT_MAP) if (re.test(name)) return [f, w];
  return ['Rubik', /light|thin|regular|book/i.test(name) ? 500 : /black|heavy|ultra|extra/i.test(name) ? 900 : 700];
}
const hex = c => c ? '#' + [c.r, c.g, c.b].map(v => clamp(Math.round(v ?? 0), 0, 255).toString(16).padStart(2, '0')).join('') : '#000000';

// physical size from file metadata, or a sensible default keeping the aspect
export function guessSizeCm(pxW, pxH, doc, dpi) {
  if (dpi && dpi >= 100) {
    const w = (pxW / dpi) * 2.54, hh = (pxH / dpi) * 2.54;
    if (Math.max(w, hh) >= 4 && Math.max(w, hh) <= 120) return [round(w, 1), round(hh, 1)];
  }
  const long = Math.max(doc.w, doc.h, 24);
  return pxW >= pxH ? [round(long, 1), round(long * pxH / pxW, 1)] : [round(long * pxW / pxH, 1), round(long, 1)];
}

// ======================= PSD =======================
function alphaCoverage(c) {
  const s = Math.min(1, 200 / Math.max(c.width, c.height));
  const t = createCanvas(c.width * s, c.height * s), x = t.getContext('2d', { willReadFrequently: true });
  x.drawImage(c, 0, 0, t.width, t.height);
  const d = x.getImageData(0, 0, t.width, t.height).data;
  let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 128) n++;
  return n / (d.length / 4);
}

function layerMask(L, base, w, hh) {
  let m = null;
  if (base && base.canvas) {
    m = createCanvas(w, hh);
    m.getContext('2d').drawImage(base.canvas, (base.left || 0) - L.left, (base.top || 0) - L.top);
  }
  const mk = L.mask;
  if (mk && mk.canvas && !mk.disabled) {
    const mc = createCanvas(w, hh), x = mc.getContext('2d', { willReadFrequently: true });
    const def = mk.defaultColor ?? 255;
    x.fillStyle = `rgb(${def},${def},${def})`; x.fillRect(0, 0, w, hh);
    x.clearRect((mk.left ?? 0) - L.left, (mk.top ?? 0) - L.top, mk.canvas.width, mk.canvas.height);
    x.drawImage(mk.canvas, (mk.left ?? 0) - L.left, (mk.top ?? 0) - L.top);
    const id = x.getImageData(0, 0, w, hh), d = id.data;
    for (let i = 0; i < d.length; i += 4) { d[i + 3] = d[i]; d[i] = d[i + 1] = d[i + 2] = 0; }
    x.putImageData(id, 0, 0);
    if (m) { const mx = m.getContext('2d'); mx.globalCompositeOperation = 'destination-in'; mx.drawImage(mc, 0, 0); }
    else m = mc;
  }
  return m;
}

export async function readPSD(file) {
  const { readPsd } = await import(AGPSD);
  const psd = readPsd(await file.arrayBuffer(), { skipThumbnail: true });
  const ri = psd.imageResources?.resolutionInfo;
  let dpi = ri?.horizontalResolution || 0;
  if (ri?.horizontalResolutionUnit === 'PPCM') dpi *= 2.54;
  return { psd, dpi };
}

// Turns a parsed PSD into editor layers. size = [wcm, hcm] of the product.
// shrink a pixel layer to its visible (alpha) content so bounds are real
function trimLayer(L) {
  const c = L.canvas; if (!c || !c.width || !c.height || L.mask) return;
  const W = c.width, H = c.height, d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H).data;
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0, i = y * W * 4 + 3; x < W; x++, i += 4) if (d[i] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  if (x1 < 0) { L.right = L.left; return; }
  if (x0 === 0 && y0 === 0 && x1 === W - 1 && y1 === H - 1) return;
  const w = x1 - x0 + 1, h = y1 - y0 + 1, n = createCanvas(w, h);
  n.getContext('2d').drawImage(c, -x0, -y0);
  L.canvas = n; L.left = (L.left || 0) + x0; L.top = (L.top || 0) + y0; L.right = L.left + w; L.bottom = L.top + h;
}

export async function psdToLayers(psd, size, { editableText = true } = {}) {
  const [Wcm, Hcm] = size;
  const kx = Wcm / psd.width, ky = Hcm / psd.height; // cm per px
  const k = (kx + ky) / 2;
  const items = [];
  const walk = (list, op, hiddenParent) => {
    for (let i = 0; i < list.length; i++) {
      const L = list[i];
      if (L.hidden || hiddenParent) continue;
      if (L.children) { walk(L.children, op * (L.opacity ?? 1), false); continue; }
      let base = null;
      if (L.clipping) for (let j = i - 1; j >= 0; j--) if (!list[j].clipping) { base = list[j]; break; }
      items.push({ L, op: op * (L.opacity ?? 1), base });
    }
  };
  walk(psd.children || [], 1, false);

  const layers = [], report = { images: 0, texts: 0, slots: 0, skipped: 0, effects: 0, blend: 0 };
  for (const { L } of items) if (!L.text || !editableText) trimLayer(L);
  for (const { L, op, base } of items) {
    const w = (L.right ?? 0) - (L.left ?? 0), hh = (L.bottom ?? 0) - (L.top ?? 0);
    const name = L.name || 'שכבה';
    const big = w * hh > psd.width * psd.height * 0.85;
    const isPh = !!L.placedLayer && !big || (PH_RE.test(name) && !big && !L.text);
    if (L.blendMode && !/normal|pass/i.test(L.blendMode)) report.blend++;
    if (L.effects && Object.keys(L.effects).some(e => !['dropShadow', 'stroke', 'disabled', 'scale'].includes(e))) report.effects++;

    if (isPh) {
      // the photo window: clipping base shape > layer mask > own alpha
      let box = { left: L.left, top: L.top, w, h: hh };
      let maskCanvas = null;
      if (base && base.canvas) {
        const bw = base.right - base.left, bh = base.bottom - base.top;
        box = { left: base.left, top: base.top, w: bw, h: bh };
        maskCanvas = createCanvas(bw, bh);
        maskCanvas.getContext('2d').drawImage(base.canvas, 0, 0);
        if (alphaCoverage(maskCanvas) > 0.985) maskCanvas = null;
      } else if (w && hh) {
        const lm = layerMask(L, null, w, hh);
        if (lm && alphaCoverage(lm) < 0.985) maskCanvas = lm;
        else if (L.canvas && alphaCoverage(L.canvas) < 0.97) maskCanvas = L.canvas;
      }
      if (!box.w || !box.h) { report.skipped++; continue; }
      let mask = 'none', maskAssetId = null;
      if (maskCanvas) { const ma = await addAssetFromCanvas(maskCanvas); mask = 'custom'; maskAssetId = ma.id; }
      layers.push(imageLayer({
        name: 'התמונה שלך' + (report.slots ? ` ${report.slots + 1}` : ''), slot: true, userPhoto: true,
        x: (box.left + box.w / 2) * kx, y: (box.top + box.h / 2) * ky, w: box.w * kx, h: box.h * ky,
        mask, maskAssetId, fit: 'cover', face: FACE_RE.test(name) || mask !== 'none', opacity: op,
        hint: maskCanvas ? 'זום אוטומטי על הפנים' : '',
      }));
      report.slots++;
      continue;
    }

    if (L.text && editableText) {
      const t = L.text;
      const st = { ...(t.style || {}), ...((t.styleRuns && t.styleRuns[0]?.style) || {}) };
      const tr = t.transform || [1, 0, 0, 1, 0, 0];
      const sc = Math.hypot(tr[0], tr[1]) || 1;
      const [font, weight] = mapFont(st.font?.name);
      const txt = (t.text || '').replace(/\r\n?/g, '\n').replace(/\u0003/g, '\n').trim();
      if (txt) {
        const tl = textLayer({
          name: 'טקסט: ' + txt.slice(0, 16), text: txt, font, weight,
          size: (st.fontSize || 24) * sc * k, color: st.fillColor ? hex(st.fillColor) : '#000000',
          x: ((L.left + L.right) / 2) * kx, y: ((L.top + L.bottom) / 2) * ky,
          rot: round((Math.atan2(tr[1], tr[0]) * 180) / Math.PI, 1), opacity: op, lineH: 1.15,
        });
        const fx = L.effects || {};
        const strk = Array.isArray(fx.stroke) ? fx.stroke[0] : fx.stroke;
        if (strk && strk.enabled !== false && strk.size) { tl.strokeW = (strk.size.value || 0) * k; tl.strokeColor = hex(strk.color); }
        const ds = Array.isArray(fx.dropShadow) ? fx.dropShadow[0] : fx.dropShadow;
        if (ds && ds.enabled !== false) tl.shadow = true;
        fitText(tl);
        if (!(L.right > L.left)) { // no bounds stored: anchor from the transform (baseline point)
          const j = st.justification || t.paragraphStyle?.justification || 'left';
          tl.x = tr[4] * kx + (/center/.test(j) ? 0 : /right/.test(j) ? -tl.w / 2 : tl.w / 2);
          tl.y = tr[5] * ky - tl.h * 0.3;
        }
        layers.push(tl);
        report.texts++;
        continue;
      }
    }

    if (!L.canvas || !w || !hh) { report.skipped++; continue; }
    let c = L.canvas;
    const m = layerMask(L, base, w, hh);
    if (m) {
      const cc = createCanvas(w, hh), x = cc.getContext('2d');
      x.drawImage(c, 0, 0); x.globalCompositeOperation = 'destination-in'; x.drawImage(m, 0, 0);
      c = cc;
    }
    const a = await addAssetFromCanvas(c, { maxSide: 6000 });
    const il = imageLayer({ name, assetId: a.id, x: (L.left + w / 2) * kx, y: (L.top + hh / 2) * ky, w: w * kx, h: hh * ky, opacity: op });
    const fx = L.effects || {};
    const strk = Array.isArray(fx.stroke) ? fx.stroke[0] : fx.stroke;
    if (strk && strk.enabled !== false && strk.size && /out/i.test(strk.position || 'outside')) il.stroke = { w: (strk.size.value || 0) * k, color: hex(strk.color) };
    const ds = Array.isArray(fx.dropShadow) ? fx.dropShadow[0] : fx.dropShadow;
    if (ds && ds.enabled !== false) il.shadow = true;
    layers.push(il);
    report.images++;
  }
  return { layers, report };
}

// ======================= PDF =======================
export async function pdfToCanvas(file) {
  const pdfjs = await import(PDFJS + '/pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = PDFJS + '/pdf.worker.min.mjs';
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
  const page = await pdf.getPage(1);
  const v1 = page.getViewport({ scale: 1 });
  const scale = Math.min(4000 / Math.max(v1.width, v1.height), 300 / 72);
  const vp = page.getViewport({ scale });
  const canvas = createCanvas(vp.width, vp.height);
  await page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport: vp, background: 'rgba(0,0,0,0)' }).promise;
  return { canvas, size: [round((v1.width / 72) * 2.54, 1), round((v1.height / 72) * 2.54, 1)], pages: pdf.numPages };
}

// ======================= region tools =======================
// Flood-fill a region of similar colour (or transparency) from a seed; fills enclosed holes.
export function floodRegion(img, W, H, sx, sy, tol) {
  const d = img.data, R = new Uint8Array(W * H);
  const si = (sy * W + sx) * 4;
  const seedT = d[si + 3] < 40;
  const r0 = d[si], g0 = d[si + 1], b0 = d[si + 2];
  const T = ((tol / 100) * 441) ** 2;
  const ok = p => {
    const i = p * 4;
    if (seedT) return d[i + 3] < 40;
    if (d[i + 3] < 40) return false;
    const dr = d[i] - r0, dg = d[i + 1] - g0, db = d[i + 2] - b0;
    return dr * dr + dg * dg + db * db <= T;
  };
  const st = new Int32Array(W * H); let top = 0;
  st[top++] = sy * W + sx; R[sy * W + sx] = 1;
  let n = 0, touches = false;
  while (top) {
    const p = st[--top], x = p % W; n++;
    if (x === 0 || x === W - 1 || p < W || p >= W * (H - 1)) touches = true;
    if (x > 0 && !R[p - 1] && ok(p - 1)) { R[p - 1] = 1; st[top++] = p - 1; }
    if (x < W - 1 && !R[p + 1] && ok(p + 1)) { R[p + 1] = 1; st[top++] = p + 1; }
    if (p >= W && !R[p - W] && ok(p - W)) { R[p - W] = 1; st[top++] = p - W; }
    if (p < W * (H - 1) && !R[p + W] && ok(p + W)) { R[p + W] = 1; st[top++] = p + W; }
  }
  if (!touches) fillHoles(R, W, H);
  return { R, n, touches };
}
function fillHoles(R, W, H) {
  const ext = new Uint8Array(W * H), st = new Int32Array(W * H); let top = 0;
  const push = p => { if (!R[p] && !ext[p]) { ext[p] = 1; st[top++] = p; } };
  for (let x = 0; x < W; x++) { push(x); push((H - 1) * W + x); }
  for (let y = 0; y < H; y++) { push(y * W); push(y * W + W - 1); }
  while (top) {
    const p = st[--top], x = p % W;
    if (x > 0) push(p - 1); if (x < W - 1) push(p + 1);
    if (p >= W) push(p - W); if (p < W * (H - 1)) push(p + W);
  }
  for (let p = 0; p < W * H; p++) if (!ext[p]) R[p] = 1;
}
function bbox(R, W, H) {
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (R[y * W + x]) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
}
function maskCanvas(R, W, H) {
  const c = createCanvas(W, H), x = c.getContext('2d'), id = x.createImageData(W, H);
  for (let p = 0; p < W * H; p++) if (R[p]) { id.data[p * 4 + 3] = 255; }
  x.putImageData(id, 0, 0);
  return c;
}
// Find enclosed transparent windows (e.g. inside a frame PNG)
export function autoWindows(img, W, H) {
  const d = img.data, seen = new Uint8Array(W * H), out = [];
  const step = Math.max(2, Math.round(Math.min(W, H) / 60));
  for (let y = step; y < H - step; y += step) for (let x = step; x < W - step; x += step) {
    const p = y * W + x;
    if (seen[p] || d[p * 4 + 3] >= 40) continue;
    const r = floodRegion(img, W, H, x, y, 0);
    for (let q = 0; q < W * H; q++) if (r.R[q]) seen[q] = 1;
    if (!r.touches && r.n > W * H * 0.01) out.push(r.R);
  }
  return out;
}

// ======================= template builder (image / PDF / Canva) =======================
export function openTemplateBuilder(srcCanvas, { name = 'תבנית', size, onCreate }) {
  const W = srcCanvas.width, H = srcCanvas.height;
  const img = srcCanvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, W, H);
  const regions = []; // {kind:'hole', R, box} | {kind:'shape', shape, box}
  let mode = 'click', tol = 18, faces = true, whiteBg = false, lock = true;
  let [wcm, hcm] = size;
  const ratio = W / H;

  for (const R of autoWindows(img, W, H)) regions.push({ kind: 'hole', R, box: bbox(R, W, H) });

  const ov = createCanvas(W, H);
  const holder = h('div', { style: { position: 'relative', margin: 'auto', background: 'repeating-conic-gradient(#ddd 0 25%,#fff 0 50%) 0 0/16px 16px', boxShadow: '0 8px 30px rgba(0,0,0,.3)' } });
  const view = h('div', { class: 'pe-view', style: { display: 'flex', padding: '24px' } }, holder);
  srcCanvas.style.display = 'block'; ov.style.position = 'absolute'; ov.style.inset = '0';
  holder.append(srcCanvas, ov);
  const dragBox = h('div', { class: 'pe-crop' });
  holder.append(dragBox);

  function layout() {
    const r = view.getBoundingClientRect();
    const k = Math.min((r.width - 48) / W, (r.height - 48) / H);
    for (const c of [srcCanvas, ov]) { c.style.width = W * k + 'px'; c.style.height = H * k + 'px'; }
    holder.style.width = W * k + 'px'; holder.style.height = H * k + 'px';
  }
  function paint() {
    const x = ov.getContext('2d');
    x.clearRect(0, 0, W, H);
    regions.forEach((rg, i) => {
      const t = createCanvas(W, H), tx = t.getContext('2d');
      if (rg.kind === 'hole') { tx.drawImage(rg.mc || (rg.mc = maskCanvas(rg.R, W, H)), 0, 0); }
      else { tx.fillStyle = '#000'; tx.beginPath(); if (rg.shape === 'oval') tx.ellipse(rg.box.x + rg.box.w / 2, rg.box.y + rg.box.h / 2, rg.box.w / 2, rg.box.h / 2, 0, 0, 7); else tx.rect(rg.box.x, rg.box.y, rg.box.w, rg.box.h); tx.fill(); }
      tx.globalCompositeOperation = 'source-in'; tx.fillStyle = 'rgba(108,77,255,.55)'; tx.fillRect(0, 0, W, H);
      x.drawImage(t, 0, 0);
      x.save(); x.fillStyle = '#fff'; x.strokeStyle = '#6c4dff'; x.lineWidth = Math.max(2, W / 400);
      const cx = rg.box.x + rg.box.w / 2, cy = rg.box.y + rg.box.h / 2, rr = Math.max(14, W / 50);
      x.beginPath(); x.arc(cx, cy, rr, 0, 7); x.fill(); x.stroke();
      x.fillStyle = '#6c4dff'; x.font = `700 ${rr * 1.2}px Rubik`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(i + 1), cx, cy + 1);
      x.restore();
    });
    regionInfo.textContent = regions.length ? `${regions.length} מקומות לתמונה מסומנים` : 'עוד לא סומן מקום לתמונה';
  }
  const pt = e => { const r = ov.getBoundingClientRect(); return { x: clamp(Math.round((e.clientX - r.left) * W / r.width), 0, W - 1), y: clamp(Math.round((e.clientY - r.top) * H / r.height), 0, H - 1) }; };
  let drag = null;
  ov.addEventListener('pointerdown', e => {
    const p = pt(e);
    // click on an existing region removes it
    const hit = regions.findIndex(rg => rg.kind === 'hole' ? rg.R[p.y * W + p.x] : (p.x >= rg.box.x && p.x <= rg.box.x + rg.box.w && p.y >= rg.box.y && p.y <= rg.box.y + rg.box.h));
    if (hit >= 0 && mode === 'click') { regions.splice(hit, 1); paint(); return; }
    if (mode === 'click') {
      const r = floodRegion(img, W, H, p.x, p.y, tol);
      if (r.touches && r.n > W * H * 0.4) { toast('האזור הזה נוגע בקצה התמונה וגדול מדי – הקטינו את "רגישות" או סמנו מלבן/עיגול', 'warn', { ms: 6000 }); return; }
      if (r.n < 50) { toast('אזור קטן מדי – נסו להגדיל רגישות', 'warn'); return; }
      regions.push({ kind: 'hole', R: r.R, box: bbox(r.R, W, H) });
      paint();
    } else { drag = { p0: p, p1: p }; ov.setPointerCapture(e.pointerId); }
  });
  ov.addEventListener('pointermove', e => {
    if (!drag) return;
    drag.p1 = pt(e);
    const r = ov.getBoundingClientRect(), s = r.width / W;
    const x = Math.min(drag.p0.x, drag.p1.x), y = Math.min(drag.p0.y, drag.p1.y);
    Object.assign(dragBox.style, { display: 'block', left: x * s + 'px', top: y * s + 'px', width: Math.abs(drag.p1.x - drag.p0.x) * s + 'px', height: Math.abs(drag.p1.y - drag.p0.y) * s + 'px', borderRadius: mode === 'oval' ? '50%' : '0' });
  });
  ov.addEventListener('pointerup', () => {
    if (!drag) return;
    const { p0, p1 } = drag; drag = null; dragBox.style.display = 'none';
    const box = { x: Math.min(p0.x, p1.x), y: Math.min(p0.y, p1.y), w: Math.abs(p1.x - p0.x), h: Math.abs(p1.y - p0.y) };
    if (box.w > 10 && box.h > 10) { regions.push({ kind: 'shape', shape: mode, box }); paint(); }
  });

  const regionInfo = h('div', { class: 'quality' });
  const wIn = h('input', { type: 'number', step: '0.1', value: wcm });
  const hIn = h('input', { type: 'number', step: '0.1', value: hcm });
  wIn.addEventListener('change', () => { wcm = clamp(+wIn.value || wcm, 2, 150); if (lock) { hcm = round(wcm / ratio, 1); hIn.value = hcm; } });
  hIn.addEventListener('change', () => { hcm = clamp(+hIn.value || hcm, 2, 150); if (lock) { wcm = round(hcm * ratio, 1); wIn.value = wcm; } });
  const presets = [['פלייסמט A4', 29.7, 21], ['פלייסמט A3', 42, 29.7], ['A4 לאורך', 21, 29.7], ['חולצה ילד', 19, 24], ['מגנט', 9, 6], ['ספל', 20, 8.5]];

  const side = h('div', { class: 'pe-side', style: { width: '320px' } },
    h('h3', {}, 'איפה נכנסת התמונה?'),
    h('div', { class: 'hint', style: { marginBottom: '10px' } }, 'סמנו את ה"חלון" של התמונה בתבנית. אם יש אזור ריק/אחיד (למשל העיגול בתוך המסגרת) – פשוט לחצו עליו. אם יש שם תמונה לדוגמה – ציירו מלבן או עיגול מעליה.'),
    seg([['click', '👆 לחיצה על אזור'], ['oval', '⬭ עיגול'], ['rect', '▭ מלבן']], mode, v => { mode = v; }),
    slider('רגישות', tol, { min: 2, max: 60 }, v => (tol = v)),
    regionInfo,
    h('div', { class: 'btn-row', style: { marginBottom: '8px' } },
      h('button', { class: 'btn sm', onclick: () => { regions.pop(); paint(); } }, '↶ בטל אחרון'),
      h('button', { class: 'btn sm', onclick: () => { regions.length = 0; paint(); } }, 'נקה הכל')),
    h('div', { class: 'hint' }, 'לחיצה על אזור מסומן מוחקת אותו. אפשר לסמן כמה מקומות (למשל אח ואחות).'),
    h('h4', {}, 'גודל המוצר בס״מ'),
    h('div', { class: 'pair' }, h('label', {}, h('b', {}, 'רוחב'), wIn), h('label', {}, h('b', {}, 'גובה'), hIn)),
    h('div', { class: 'btn-row', style: { marginBottom: '8px' } }, presets.map(([n, a, b]) => h('button', {
      class: 'btn sm', onclick: () => {
        const land = ratio >= 1;
        [wcm, hcm] = land === a >= b ? [a, b] : [b, a];
        if (lock) hcm = round(wcm / ratio, 1);
        wIn.value = wcm; hIn.value = hcm;
      },
    }, n))),
    checkRow('לשמור על פרופורציות התבנית', lock, v => (lock = v)),
    h('h4', {}, 'אפשרויות'),
    checkRow('זום אוטומטי על הפנים בכל תמונה', faces, v => (faces = v)),
    checkRow('להפוך רקע לבן לשקוף (לחולצות)', whiteBg, v => (whiteBg = v)),
  );

  const m = openModal({
    title: `🧩 יצירת תבנית עריכה – ${name}`, cls: 'pe', closeOnEsc: false,
    body: h('div', { style: { display: 'flex', flex: 1, minHeight: 0 } }, side, view),
    foot: [h('button', { class: 'btn primary', onclick: create }, '✓ צור תבנית'), h('button', { class: 'btn', onclick: () => m.close() }, 'ביטול')],
  });
  requestAnimationFrame(() => { layout(); paint(); });
  if (regions.length) toast(`זיהיתי ${regions.length} חלון שקוף בתבנית ✓`, 'ok');

  async function create() {
    if (!regions.length && !confirm('לא סומן מקום לתמונה. ליצור תבנית בלי מקום לתמונה?')) return;
    const kx = wcm / W, ky = hcm / H;
    // art with holes punched out
    const art = createCanvas(W, H), ax = art.getContext('2d', { willReadFrequently: true });
    ax.drawImage(srcCanvas, 0, 0);
    if (whiteBg) {
      const id = ax.getImageData(0, 0, W, H);
      const seeds = [[0, 0], [W - 1, 0], [0, H - 1], [W - 1, H - 1]];
      for (const [x, y] of seeds) {
        const i = (y * W + x) * 4;
        if (id.data[i + 3] > 200 && id.data[i] > 235 && id.data[i + 1] > 235 && id.data[i + 2] > 235) {
          const r = floodRegion(id, W, H, x, y, 8);
          for (let p = 0; p < W * H; p++) if (r.R[p]) id.data[p * 4 + 3] = 0;
        }
      }
      ax.putImageData(id, 0, 0);
    }
    const below = [], above = [];
    let n = 0;
    for (const rg of regions) {
      n++;
      const b = rg.box;
      if (rg.kind === 'hole') {
        const mc = rg.mc || maskCanvas(rg.R, W, H);
        ax.globalCompositeOperation = 'destination-out'; ax.drawImage(mc, 0, 0); ax.globalCompositeOperation = 'source-over';
        // slot mask = region grown by ~0.4% so the photo tucks under the frame edge
        const g = Math.max(2, Math.round(Math.max(W, H) * 0.004));
        const sm = createCanvas(b.w + g * 2, b.h + g * 2), sx = sm.getContext('2d');
        for (let a = 0; a < 16; a++) sx.drawImage(mc, -b.x + g + Math.cos(a / 16 * 6.283) * g, -b.y + g + Math.sin(a / 16 * 6.283) * g);
        sx.drawImage(mc, -b.x + g, -b.y + g);
        const ma = await addAssetFromCanvas(sm);
        below.push(imageLayer({
          name: 'התמונה שלך' + (regions.length > 1 ? ` ${n}` : ''), slot: true, userPhoto: true, mask: 'custom', maskAssetId: ma.id, fit: 'cover', face: faces,
          x: (b.x + b.w / 2) * kx, y: (b.y + b.h / 2) * ky, w: (b.w + g * 2) * kx, h: (b.h + g * 2) * ky,
        }));
      } else {
        above.push(imageLayer({
          name: 'התמונה שלך' + (regions.length > 1 ? ` ${n}` : ''), slot: true, userPhoto: true, mask: rg.shape === 'oval' ? 'oval' : 'none', fit: 'cover', face: faces,
          x: (b.x + b.w / 2) * kx, y: (b.y + b.h / 2) * ky, w: b.w * kx, h: b.h * ky,
        }));
      }
    }
    const a = await addAssetFromCanvas(art, { maxSide: 6000 });
    const artL = imageLayer({ name: 'תבנית: ' + name, assetId: a.id, x: wcm / 2, y: hcm / 2, w: wcm, h: hcm, locked: true });
    m.close();
    onCreate({ w: wcm, h: hcm, layers: [...below, artL, ...above], name });
  }
}

// ======================= PSD dialog =======================
export function openPSDImport(psd, dpi, fileName, doc, onCreate) {
  let [wcm, hcm] = guessSizeCm(psd.width, psd.height, doc, dpi);
  let editableText = true;
  const prev = psd.canvas ? (() => { const c = createCanvas(psd.canvas.width, psd.canvas.height); c.getContext('2d').drawImage(psd.canvas, 0, 0); c.style.maxWidth = '100%'; c.style.maxHeight = '420px'; c.style.boxShadow = '0 6px 20px rgba(0,0,0,.2)'; return c; })() : h('div', { class: 'hint' }, 'אין תצוגה מקדימה בקובץ');
  const count = { layers: 0, texts: 0, ph: 0 };
  const walk = l => l.forEach(L => { if (L.children) walk(L.children); else { count.layers++; if (L.text) count.texts++; if (L.placedLayer || PH_RE.test(L.name || '')) count.ph++; } });
  walk(psd.children || []);
  const wIn = h('input', { type: 'number', step: '0.1', value: wcm });
  const hIn = h('input', { type: 'number', step: '0.1', value: hcm });
  const ratio = psd.width / psd.height;
  wIn.addEventListener('change', () => { wcm = +wIn.value || wcm; hcm = round(wcm / ratio, 1); hIn.value = hcm; });
  hIn.addEventListener('change', () => { hcm = +hIn.value || hcm; wcm = round(hcm * ratio, 1); wIn.value = wcm; });
  const m = openModal({
    title: `🎨 ייבוא PSD – ${fileName}`, cls: 'dlg', closeOnEsc: true,
    body: h('div', {},
      h('div', { style: { textAlign: 'center', marginBottom: '12px' } }, prev),
      h('div', { class: 'quality' }, h('span', {}, `${count.layers} שכבות • ${count.texts} טקסטים • ${psd.width}×${psd.height} px${dpi ? ` • ${Math.round(dpi)} DPI` : ''}`),
        h('span', { class: 'badge ' + (count.ph ? 'ok' : 'warn') }, count.ph ? `${count.ph} מקום לתמונה` : 'לא נמצא מקום לתמונה')),
      h('h4', {}, 'גודל המוצר בס״מ'),
      h('div', { class: 'pair' }, h('label', {}, h('b', {}, 'רוחב'), wIn), h('label', {}, h('b', {}, 'גובה'), hIn)),
      checkRow('טקסטים ניתנים לעריכה (אחרת – נשארים בדיוק כמו בקובץ)', editableText, v => (editableText = v)),
      h('div', { class: 'callout', style: { marginTop: '8px' } },
        h('b', {}, 'איך מזהים את מקום התמונה? '),
        'שכבת Smart Object, או שכבה ששמה כולל "תמונה" / "photo" / "פנים". אם התמונה "חתוכה" (Clipping Mask) לתוך צורה – הצורה תהיה החלון. ',
        count.ph ? '' : h('b', {}, 'לא נמצאה כזו – אחרי הייבוא אפשר לסמן את המקום ידנית.'))),
    foot: [h('button', { class: 'btn primary', onclick: async () => { m.close(); onCreate([wcm, hcm], { editableText }); } }, '✓ ייבוא'), h('button', { class: 'btn', onclick: () => m.close() }, 'ביטול')],
  });
}

export { loadImage, canvasToBlob, addAssetFromBlob, fill, fmt };
