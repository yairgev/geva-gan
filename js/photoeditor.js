// Photo editor: AI background removal, magic wand, erase/restore brush, crop, rotate, edge refine
import { h, createCanvas, canvasToBlob, loadImage, toast, clamp } from './util.js';
import { openModal, slider, checkRow } from './ui.js';
import { assets, addAssetFromCanvas, getAsset } from './db.js';
import { removeBg } from './bg.js';

const MAX_WORK = 3000;

export async function openPhotoEditor(layer, { onApply, autoAI = false } = {}) {
  const cur = await getAsset(layer.assetId);
  const orig = (await getAsset(layer.origAssetId)) || cur;
  if (!cur) return;
  const k = Math.min(1, MAX_WORK / Math.max(cur.w, cur.h));
  const W = Math.round(cur.w * k), H = Math.round(cur.h * k);

  // src = full colour original (aligned with work), work = image with edited alpha
  let src = createCanvas(W, H), work = createCanvas(W, H);
  src.getContext('2d').drawImage(orig.img, 0, 0, W, H);
  work.getContext('2d').drawImage(cur.img, 0, 0, W, H);

  let tool = 'erase', brush = 40, hard = 70, tol = 28, contiguous = true, zoom = 1, compare = false, autoTrim = true;
  let crop = null, painting = false, last = null;
  const undo = [], redo = [];

  // ---------- view ----------
  const view = h('div', { class: 'pe-view' });
  const holder = h('div', { class: 'pe-canvas-wrap pe-bg-checker' });
  const cursor = h('div', { class: 'pe-cursor' });
  const cropBox = h('div', { class: 'pe-crop' });
  holder.append(work, cursor, cropBox);
  view.append(holder);

  function setZoom(z) {
    zoom = clamp(z, 0.05, 6);
    work.style.width = W2() * zoom + 'px'; work.style.height = H2() * zoom + 'px';
    if (src.parentNode) { src.style.width = work.style.width; src.style.height = work.style.height; }
    zoomVal.textContent = Math.round(zoom * 100) + '%';
    drawCrop();
  }
  const W2 = () => work.width, H2 = () => work.height;
  function fitZoom() {
    const r = view.getBoundingClientRect();
    setZoom(Math.min((r.width - 60) / W2(), (r.height - 60) / H2(), 2));
  }

  // ---------- history ----------
  const snap = () => { const c = createCanvas(work.width, work.height); c.getContext('2d').drawImage(work, 0, 0); return c; };
  const snapSrc = () => { const c = createCanvas(src.width, src.height); c.getContext('2d').drawImage(src, 0, 0); return c; };
  function push(geo = false) {
    undo.push({ work: snap(), src: geo ? snapSrc() : null });
    if (undo.length > 14) undo.shift();
    redo.length = 0; updBtns();
  }
  function swapIn(st) {
    if (st.src) { replaceCanvas('src', st.src); }
    replaceCanvas('work', st.work);
  }
  function replaceCanvas(which, c) {
    if (which === 'work') {
      work.width = c.width; work.height = c.height; work.getContext('2d').drawImage(c, 0, 0);
    } else {
      src.width = c.width; src.height = c.height; src.getContext('2d').drawImage(c, 0, 0);
    }
    setZoom(zoom);
  }
  function doUndo() {
    if (!undo.length) return;
    const st = undo.pop();
    redo.push({ work: snap(), src: st.src ? snapSrc() : null });
    swapIn(st); updBtns();
  }
  function doRedo() {
    if (!redo.length) return;
    const st = redo.pop();
    undo.push({ work: snap(), src: st.src ? snapSrc() : null });
    swapIn(st); updBtns();
  }

  // ---------- operations ----------
  const wctx = () => work.getContext('2d', { willReadFrequently: true });
  function imgPt(e) {
    const r = work.getBoundingClientRect();
    return { x: (e.clientX - r.left) * work.width / r.width, y: (e.clientY - r.top) * work.height / r.height };
  }
  const tmp = createCanvas(2, 2);
  function dab(x, y) {
    const r = brush / 2, c = wctx();
    const hardness = Math.min(0.98, hard / 100);
    if (tool === 'erase') {
      const g = c.createRadialGradient(x, y, r * hardness, x, y, r);
      g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.save(); c.globalCompositeOperation = 'destination-out'; c.fillStyle = g;
      c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.fill(); c.restore();
    } else {
      const d = Math.ceil(r * 2) + 2;
      if (tmp.width !== d) { tmp.width = d; tmp.height = d; }
      const t = tmp.getContext('2d');
      t.globalCompositeOperation = 'source-over'; t.clearRect(0, 0, d, d);
      const g = t.createRadialGradient(d / 2, d / 2, r * hardness, d / 2, d / 2, r);
      g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      t.fillStyle = g; t.fillRect(0, 0, d, d);
      t.globalCompositeOperation = 'source-in';
      t.drawImage(src, -(x - d / 2), -(y - d / 2));
      c.drawImage(tmp, x - d / 2, y - d / 2);
    }
  }
  function strokeTo(p) {
    if (!last) { dab(p.x, p.y); last = p; return; }
    const dist = Math.hypot(p.x - last.x, p.y - last.y), step = Math.max(1, brush * 0.18);
    for (let s = step; s <= dist; s += step) dab(last.x + (p.x - last.x) * s / dist, last.y + (p.y - last.y) * s / dist);
    last = p;
  }

  function wand(seeds, tolerance = tol, cont = contiguous) {
    const c = wctx(), w = work.width, hh = work.height;
    const id = c.getImageData(0, 0, w, hh), d = id.data;
    const T = (tolerance / 100) * 441, T2 = T * T, soft = T * 1.25, S2 = soft * soft;
    const kill = new Float32Array(w * hh); // 0..1 amount of alpha to remove
    for (const s0 of seeds) {
      const sx = clamp(Math.floor(s0.x), 0, w - 1), sy = clamp(Math.floor(s0.y), 0, hh - 1), si = (sy * w + sx) * 4;
      const r0 = d[si], g0 = d[si + 1], b0 = d[si + 2];
      const dist2 = i => { const dr = d[i] - r0, dg = d[i + 1] - g0, db = d[i + 2] - b0; return dr * dr + dg * dg + db * db; };
      if (!cont) {
        for (let p = 0; p < w * hh; p++) {
          const q = dist2(p * 4);
          if (q <= T2) kill[p] = 1; else if (q < S2) kill[p] = Math.max(kill[p], 1 - (Math.sqrt(q) - T) / (soft - T));
        }
        continue;
      }
      const seen = new Uint8Array(w * hh), st = new Int32Array(w * hh);
      let top = 0; st[top++] = sy * w + sx; seen[sy * w + sx] = 1;
      while (top) {
        const p = st[--top];
        const q = dist2(p * 4);
        if (q > S2 && d[p * 4 + 3] > 0) continue;
        kill[p] = q <= T2 || d[p * 4 + 3] === 0 ? 1 : Math.max(kill[p], 1 - (Math.sqrt(q) - T) / (soft - T));
        if (q > T2 && d[p * 4 + 3] > 0) continue; // soft edge pixels do not propagate
        const x = p % w;
        if (x > 0 && !seen[p - 1]) { seen[p - 1] = 1; st[top++] = p - 1; }
        if (x < w - 1 && !seen[p + 1]) { seen[p + 1] = 1; st[top++] = p + 1; }
        if (p >= w && !seen[p - w]) { seen[p - w] = 1; st[top++] = p - w; }
        if (p < w * (hh - 1) && !seen[p + w]) { seen[p + w] = 1; st[top++] = p + w; }
      }
    }
    for (let p = 0; p < w * hh; p++) if (kill[p]) d[p * 4 + 3] = Math.round(d[p * 4 + 3] * (1 - kill[p]));
    c.putImageData(id, 0, 0);
  }

  function alphaOp(fn) {
    const c = wctx(), w = work.width, hh = work.height;
    const id = c.getImageData(0, 0, w, hh), d = id.data;
    const a = new Uint8ClampedArray(w * hh);
    for (let i = 0; i < w * hh; i++) a[i] = d[i * 4 + 3];
    const out = fn(a, w, hh);
    for (let i = 0; i < w * hh; i++) d[i * 4 + 3] = out[i];
    c.putImageData(id, 0, 0);
  }
  const boxBlur = (a, w, hh, r) => {
    const t = new Float32Array(w * hh), o = new Uint8ClampedArray(w * hh);
    for (let y = 0; y < hh; y++) { let s = 0; const row = y * w; for (let x = -r; x <= r; x++) s += a[row + clamp(x, 0, w - 1)]; for (let x = 0; x < w; x++) { t[row + x] = s / (2 * r + 1); s += a[row + Math.min(x + r + 1, w - 1)] - a[row + Math.max(x - r, 0)]; } }
    for (let x = 0; x < w; x++) { let s = 0; for (let y = -r; y <= r; y++) s += t[clamp(y, 0, hh - 1) * w + x]; for (let y = 0; y < hh; y++) { o[y * w + x] = s / (2 * r + 1); s += t[Math.min(y + r + 1, hh - 1) * w + x] - t[Math.max(y - r, 0) * w + x]; } }
    return o;
  };
  const smooth = () => { push(); alphaOp((a, w, hh) => { const b = boxBlur(a, w, hh, Math.max(1, Math.round(Math.max(w, hh) / 1500))); for (let i = 0; i < b.length; i++) b[i] = clamp((b[i] - 128) * 1.6 + 128, 0, 255); return b; }); };
  const feather = () => { push(); alphaOp((a, w, hh) => boxBlur(a, w, hh, Math.max(1, Math.round(Math.max(w, hh) / 700)))); };
  const shrink = () => {
    push();
    alphaOp((a, w, hh) => {
      const o = new Uint8ClampedArray(a);
      const r = Math.max(1, Math.round(Math.max(w, hh) / 1200));
      for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) {
        let m = a[y * w + x];
        if (!m) continue;
        for (let dy = -r; dy <= r && m; dy++) for (let dx = -r; dx <= r; dx++) {
          const xx = x + dx, yy = y + dy;
          const v = xx < 0 || yy < 0 || xx >= w || yy >= hh ? 0 : a[yy * w + xx];
          if (v < m) m = v;
        }
        o[y * w + x] = m;
      }
      return o;
    });
  };
  const invert = () => { push(); alphaOp(a => { const o = new Uint8ClampedArray(a.length); for (let i = 0; i < a.length; i++) o[i] = 255 - a[i]; return o; }); };
  const resetAll = () => { push(true); replaceCanvas('src', (() => { const c = createCanvas(W, H); c.getContext('2d').drawImage(orig.img, 0, 0, W, H); return c; })()); replaceCanvas('work', src); };

  function geoOp(fn) {
    push(true);
    const nw = fn(work), ns = fn(src);
    replaceCanvas('work', nw); replaceCanvas('src', ns);
    fitZoom();
  }
  const rotate90 = () => geoOp(c => { const o = createCanvas(c.height, c.width), x = o.getContext('2d'); x.translate(o.width, 0); x.rotate(Math.PI / 2); x.drawImage(c, 0, 0); return o; });
  const flip = () => geoOp(c => { const o = createCanvas(c.width, c.height), x = o.getContext('2d'); x.translate(o.width, 0); x.scale(-1, 1); x.drawImage(c, 0, 0); return o; });
  const cropTo = (r) => geoOp(c => { const o = createCanvas(r.w, r.h); o.getContext('2d').drawImage(c, -r.x, -r.y); return o; });

  function alphaBBox() {
    const c = wctx(), w = work.width, hh = work.height, d = c.getImageData(0, 0, w, hh).data;
    let x0 = w, y0 = hh, x1 = -1, y1 = -1;
    for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return null;
    const m = Math.round(Math.max(w, hh) * 0.01);
    x0 = Math.max(0, x0 - m); y0 = Math.max(0, y0 - m); x1 = Math.min(w - 1, x1 + m); y1 = Math.min(hh - 1, y1 + m);
    return { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
  }
  function trim() {
    const b = alphaBBox();
    if (!b) { toast('התמונה ריקה לגמרי', 'warn'); return; }
    if (b.w === work.width && b.h === work.height) { toast('אין שוליים שקופים לחיתוך'); return; }
    cropTo(b);
  }

  async function runAI(model) {
    aiBtn.disabled = true; aiBtn.innerHTML = '<span class="spinner"></span> מסיר רקע...';
    prog.style.display = 'block'; progBar.style.width = '3%';
    progText.textContent = 'טוען מודל בינה מלאכותית (בפעם הראשונה זה לוקח קצת זמן)...';
    try {
      const blob = await canvasToBlob(src, 'image/png');
      const t0 = performance.now();
      const out = await removeBg(blob, {
        model,
        progress: (key, cur, total) => {
          const pct = total ? Math.round((cur / total) * 100) : 0;
          progBar.style.width = Math.max(3, Math.min(97, pct)) + '%';
          progText.textContent = key.includes('fetch') ? `מוריד מודל... ${pct}%` : 'מעבד את התמונה...';
        },
      });
      const url = URL.createObjectURL(out);
      const img = await loadImage(url);
      push();
      const c = wctx();
      c.clearRect(0, 0, work.width, work.height);
      c.drawImage(img, 0, 0, work.width, work.height);
      URL.revokeObjectURL(url);
      progBar.style.width = '100%';
      progText.textContent = `✓ הרקע הוסר (${((performance.now() - t0) / 1000).toFixed(1)} שניות). אפשר לתקן עם המברשות.`;
      toast('הרקע הוסר! בדקו את הקצוות על רקע שחור/ירוק ותקנו במברשת במידת הצורך', 'ok', { ms: 6000 });
      setBg('black');
    } catch (err) {
      console.error(err);
      progText.textContent = '';
      prog.style.display = 'none';
      toast('הסרת רקע אוטומטית נכשלה (צריך חיבור לאינטרנט בפעם הראשונה). אפשר להשתמש ב"מטה קסם" או במחק.', 'bad', { ms: 8000 });
    } finally {
      aiBtn.disabled = false; aiBtn.innerHTML = '✨ הסרת רקע אוטומטית (AI)';
    }
  }

  // ---------- pointer ----------
  holder.addEventListener('pointerdown', e => {
    if (e.button !== 0) return;
    const p = imgPt(e);
    if (tool === 'wand') { push(); wand([p]); return; }
    if (tool === 'crop') { crop = { x0: p.x, y0: p.y, x1: p.x, y1: p.y }; holder.setPointerCapture(e.pointerId); painting = true; drawCrop(); return; }
    if (tool === 'erase' || tool === 'restore') { push(); painting = true; last = null; strokeTo(p); holder.setPointerCapture(e.pointerId); }
  });
  holder.addEventListener('pointermove', e => {
    const r = holder.getBoundingClientRect();
    if (tool === 'erase' || tool === 'restore') {
      cursor.style.display = 'block';
      cursor.style.left = e.clientX - r.left + 'px'; cursor.style.top = e.clientY - r.top + 'px';
      cursor.style.width = cursor.style.height = brush * zoom * (work.getBoundingClientRect().width / (work.width * zoom)) + 'px';
      cursor.style.borderColor = tool === 'erase' ? '#ff4d6d' : '#19c27e';
    } else cursor.style.display = 'none';
    if (!painting) return;
    const p = imgPt(e);
    if (tool === 'crop') { crop.x1 = clamp(p.x, 0, work.width); crop.y1 = clamp(p.y, 0, work.height); drawCrop(); return; }
    strokeTo(p);
  });
  const end = () => { painting = false; last = null; };
  holder.addEventListener('pointerup', end);
  holder.addEventListener('pointercancel', end);
  holder.addEventListener('pointerleave', () => { cursor.style.display = 'none'; });
  view.addEventListener('wheel', e => {
    if (e.ctrlKey || e.metaKey) { e.preventDefault(); setZoom(zoom * Math.exp(-e.deltaY * 0.01)); }
    else if (e.altKey && (tool === 'erase' || tool === 'restore')) { e.preventDefault(); brush = clamp(brush * Math.exp(-e.deltaY * 0.003), 2, 600); brushSl.querySelector('input').value = brush; }
  }, { passive: false });

  function cropRect() {
    if (!crop) return null;
    const x = Math.round(Math.min(crop.x0, crop.x1)), y = Math.round(Math.min(crop.y0, crop.y1));
    const w = Math.round(Math.abs(crop.x1 - crop.x0)), hh = Math.round(Math.abs(crop.y1 - crop.y0));
    return w > 4 && hh > 4 ? { x, y, w, h: hh } : null;
  }
  function drawCrop() {
    const r = cropRect();
    if (!r || tool !== 'crop') { cropBox.style.display = 'none'; return; }
    const s = work.getBoundingClientRect().width / work.width;
    Object.assign(cropBox.style, { display: 'block', left: r.x * s + 'px', top: r.y * s + 'px', width: r.w * s + 'px', height: r.h * s + 'px' });
  }

  // ---------- side panel ----------
  const aiBtn = h('button', { class: 'ai-btn', onclick: () => runAI(quality.value) }, '✨ הסרת רקע אוטומטית (AI)');
  const prog = h('div', { class: 'progress' }), progBar = h('div'); prog.append(progBar);
  const progText = h('div', { class: 'hint' });
  const quality = h('select', { class: 'field' },
    h('option', { value: 'isnet_fp16' }, 'איכות גבוהה (מומלץ)'),
    h('option', { value: 'isnet' }, 'איכות מקסימלית (איטי)'),
    h('option', { value: 'isnet_quint8' }, 'מהיר'));

  const toolBtns = {};
  const toolDefs = [['erase', '🧽', 'מחק'], ['restore', '🖌️', 'שחזור'], ['wand', '🪄', 'מטה קסם'], ['crop', '✂️', 'חיתוך']];
  const toolGrid = h('div', { class: 'tool-grid', style: { gridTemplateColumns: 'repeat(4,1fr)' } },
    toolDefs.map(([id, ic, name]) => (toolBtns[id] = h('button', { onclick: () => setTool(id) }, h('i', {}, ic), name))));
  const brushSl = slider('גודל מברשת', brush, { min: 2, max: 400 }, v => (brush = v));
  const hardSl = slider('קשיחות', hard, { min: 0, max: 100, unit: '%' }, v => (hard = v));
  const tolSl = slider('רגישות', tol, { min: 1, max: 80 }, v => (tol = v));
  const contChk = checkRow('רק אזור רציף', contiguous, v => (contiguous = v));
  const brushBox = h('div', {}, brushSl, hardSl, h('div', { class: 'hint' }, 'טיפ: Alt + גלגלת = שינוי גודל מברשת. ⌘ + גלגלת = זום.'));
  const wandBox = h('div', {}, tolSl, contChk, h('div', { class: 'hint' }, 'לחצו על צבע הרקע כדי למחוק אותו. מעולה לרקע לבן/חלק.'));
  const cropBoxUI = h('div', {}, h('div', { class: 'hint', style: { marginBottom: '6px' } }, 'גררו מלבן על התמונה ואז לחצו "החל חיתוך". מעולה לחיתוך רק הראש.'),
    h('button', { class: 'btn big', onclick: () => { const r = cropRect(); if (!r) return toast('קודם גררו מלבן על התמונה', 'warn'); cropTo(r); crop = null; drawCrop(); } }, '✂️ החל חיתוך'));
  function setTool(t) {
    tool = t;
    for (const [id, b] of Object.entries(toolBtns)) b.classList.toggle('on', id === t);
    brushBox.style.display = t === 'erase' || t === 'restore' ? '' : 'none';
    wandBox.style.display = t === 'wand' ? '' : 'none';
    cropBoxUI.style.display = t === 'crop' ? '' : 'none';
    holder.style.cursor = t === 'wand' ? 'crosshair' : t === 'crop' ? 'crosshair' : 'none';
    if (t !== 'crop') { crop = null; drawCrop(); }
  }

  const bgs = ['checker', 'white', 'black', 'green', 'pink'];
  const bgRow = h('div', { class: 'bg-swatches' }, bgs.map(b => h('button', {
    'data-bg': b, title: 'רקע תצוגה', onclick: () => setBg(b),
    style: { background: b === 'checker' ? 'repeating-conic-gradient(#ccc 0 25%,#fff 0 50%) 0 0/10px 10px' : { white: '#fff', black: '#111', green: '#1fd655', pink: '#ff9ec7' }[b] },
  })));
  function setBg(b) {
    holder.className = 'pe-canvas-wrap pe-bg-' + b;
    bgRow.querySelectorAll('button').forEach(x => x.classList.toggle('on', x.dataset.bg === b));
  }

  const undoB = h('button', { class: 'btn', onclick: doUndo }, '↶ בטל');
  const redoB = h('button', { class: 'btn', onclick: doRedo }, '↷ חזור');
  function updBtns() { undoB.disabled = !undo.length; redoB.disabled = !redo.length; }
  const zoomVal = h('span', { class: 'hint' }, '100%');
  const cmpBtn = h('button', { class: 'btn' }, '👁️ לפני/אחרי (החזיקו)');
  const showCmp = on => {
    compare = on;
    if (on) { src.style.position = 'absolute'; src.style.inset = '0'; src.style.width = work.style.width; src.style.height = work.style.height; holder.append(src); }
    else src.remove();
  };
  cmpBtn.addEventListener('pointerdown', () => showCmp(true));
  cmpBtn.addEventListener('pointerup', () => showCmp(false));
  cmpBtn.addEventListener('pointerleave', () => compare && showCmp(false));

  const side = h('div', { class: 'pe-side' },
    h('h3', {}, 'הסרת רקע'),
    h('label', { class: 'row' }, h('span', {}, 'מודל'), quality),
    aiBtn, prog, progText,
    h('div', { class: 'btn-row', style: { margin: '8px 0 4px' } },
      h('button', { class: 'btn sm', onclick: () => { push(); wand([{ x: 0, y: 0 }, { x: work.width - 1, y: 0 }, { x: 0, y: work.height - 1 }, { x: work.width - 1, y: work.height - 1 }], 14, true); toast('הרקע הבהיר בקצוות הוסר'); } }, '⬜ הסר רקע חלק מהקצוות')),
    h('h4', {}, 'כלים ידניים'),
    toolGrid, brushBox, wandBox, cropBoxUI,
    h('h4', {}, 'שיפור קצוות'),
    h('div', { class: 'btn-row' },
      h('button', { class: 'btn sm', title: 'מחליק קצוות משוננים', onclick: smooth }, 'החלקה'),
      h('button', { class: 'btn sm', title: 'מכווץ את הקצה ב-1–2 פיקסלים כדי להוריד "הילה" של רקע', onclick: shrink }, 'הסר הילה'),
      h('button', { class: 'btn sm', title: 'קצה רך', onclick: feather }, 'ריכוך')),
    h('h4', {}, 'סיבוב וחיתוך'),
    h('div', { class: 'btn-row' },
      h('button', { class: 'btn sm', onclick: rotate90 }, '⟳ 90°'),
      h('button', { class: 'btn sm', onclick: flip }, '⇋ היפוך'),
      h('button', { class: 'btn sm', onclick: trim }, '▣ חתוך שקוף'),
      h('button', { class: 'btn sm', onclick: invert, title: 'הופך בין מה שנמחק למה שנשאר' }, '◐ הפוך')),
    h('h4', {}, 'תצוגה'),
    bgRow,
    h('div', { class: 'btn-row' }, cmpBtn),
    h('div', { class: 'row', style: { marginTop: '8px' } }, h('span', {}, 'זום'),
      h('button', { class: 'btn sm', onclick: () => setZoom(zoom / 1.25) }, '−'), zoomVal,
      h('button', { class: 'btn sm', onclick: () => setZoom(zoom * 1.25) }, '+'),
      h('button', { class: 'btn sm', onclick: fitZoom }, 'התאם')),
    h('h4', {}, 'שמירה'),
    checkRow('חתוך שוליים שקופים בשמירה', autoTrim, v => (autoTrim = v)),
    h('button', { class: 'btn sm danger', onclick: resetAll }, '↺ חזרה לתמונה המקורית'),
  );

  const body = h('div', { style: { display: 'flex', flex: 1, minHeight: 0 } }, side, view);
  const m = openModal({
    title: '✨ עריכת תמונה — הסרת רקע וגזירה', cls: 'pe', body, closeOnEsc: false,
    foot: [
      h('button', { class: 'btn primary', onclick: apply }, '✓ שמור והחזר לעיצוב'),
      h('button', { class: 'btn', onclick: () => m.close() }, 'ביטול'),
      h('span', { class: 'grow' }), undoB, redoB,
    ],
  });
  const keyH = e => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? doRedo() : doUndo(); }
    if (e.key === '[') brush = Math.max(2, brush * 0.85);
    if (e.key === ']') brush = Math.min(600, brush * 1.18);
  };
  window.addEventListener('keydown', keyH, true);
  const obs = new MutationObserver(() => { if (!m.el.isConnected) { window.removeEventListener('keydown', keyH, true); obs.disconnect(); } });
  obs.observe(document.getElementById('modalRoot'), { childList: true });

  setTool('erase'); setBg('checker'); updBtns();
  requestAnimationFrame(fitZoom);
  if (autoAI) runAI('isnet_fp16');

  async function apply() {
    let fw = work, fs = src;
    if (autoTrim) {
      const b = alphaBBox();
      if (b && (b.w < work.width || b.h < work.height)) {
        const cut = c => { const o = createCanvas(b.w, b.h); o.getContext('2d').drawImage(c, -b.x, -b.y); return o; };
        fw = cut(work); fs = cut(src);
      }
    }
    const a1 = await addAssetFromCanvas(fw);
    const a2 = await addAssetFromCanvas(fs);
    m.close();
    onApply?.({ asset: a1, original: a2 });
  }
}

export { assets };
