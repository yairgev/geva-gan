// Interactive design canvas: view transform, drawing, selection, drag / scale / rotate / crop-pan
import { DEG, clamp, checkerPattern } from './util.js';
import { state, selected, select, commit, emit } from './state.js';
import { drawLayer, fitText } from './render.js';

let cv, ctx, box, hooks = {};
let dpr = 1;
export const view = { s: 20, ox: 0, oy: 0 };
let guides = { v: false, h: false };
let hoverId = null;
let drag = null;
let raf = 0;

export function initStage(canvas, container, h) {
  cv = canvas; box = container; hooks = h;
  ctx = cv.getContext('2d');
  new ResizeObserver(() => resize()).observe(box);
  cv.addEventListener('pointerdown', onDown);
  cv.addEventListener('pointermove', onMove);
  cv.addEventListener('pointerup', onUp);
  cv.addEventListener('pointercancel', onUp);
  cv.addEventListener('dblclick', onDbl);
  cv.addEventListener('wheel', onWheel, { passive: false });
  cv.addEventListener('pointerleave', () => { if (!drag) { hoverId = null; draw(); } });
  resize();
}

function resize() {
  const r = box.getBoundingClientRect();
  dpr = window.devicePixelRatio || 1;
  cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
  cv.style.width = r.width + 'px'; cv.style.height = r.height + 'px';
  if (!view.fitted || !view.userZoom) fit(); else draw();
}

export function fit() {
  const r = box.getBoundingClientRect();
  if (!r.width) return;
  const pad = 56;
  const d = state.doc;
  view.s = Math.max(2, Math.min((r.width - pad * 2) / d.w, (r.height - pad * 2) / d.h));
  view.ox = (r.width - d.w * view.s) / 2;
  view.oy = (r.height - d.h * view.s) / 2;
  view.fitted = true;
  view.userZoom = false;
  emit('zoom');
  draw();
}

export function zoomBy(f, cx, cy) {
  const r = box.getBoundingClientRect();
  if (cx == null) { cx = r.width / 2; cy = r.height / 2; }
  const ns = clamp(view.s * f, 2, 400);
  const k = ns / view.s;
  view.ox = cx - (cx - view.ox) * k;
  view.oy = cy - (cy - view.oy) * k;
  view.s = ns;
  view.userZoom = true;
  emit('zoom');
  draw();
}
// zoom percent relative to real size on a ~96dpi screen
export const zoomPercent = () => Math.round((view.s / (96 / 2.54)) * 100);

export function draw() {
  if (raf) return;
  raf = requestAnimationFrame(() => { raf = 0; paint(); });
}

function paint() {
  const d = state.doc;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, cv.width, cv.height);
  const x0 = view.ox, y0 = view.oy, W = d.w * view.s, H = d.h * view.s;

  // paper
  ctx.save();
  ctx.shadowColor = 'rgba(30,30,60,.22)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 8;
  ctx.fillStyle = '#fff'; ctx.fillRect(x0, y0, W, H);
  ctx.restore();
  ctx.fillStyle = d.bg || checkerPattern(ctx, 10);
  ctx.fillRect(x0, y0, W, H);

  if (!d.layers.length) {
    ctx.save();
    ctx.fillStyle = '#8a7dff'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = 'rtl';
    ctx.font = `${Math.max(28, W * 0.12)}px sans-serif`; ctx.fillText('👕', x0 + W / 2, y0 + H / 2 - W * 0.12);
    ctx.font = `700 ${Math.max(13, W * 0.045)}px Rubik, sans-serif`;
    ctx.fillText('בחרו תבנית או העלו תמונה', x0 + W / 2, y0 + H / 2 + W * 0.02);
    ctx.font = `400 ${Math.max(11, W * 0.032)}px Rubik, sans-serif`; ctx.fillStyle = '#9a9cb5';
    ctx.fillText('אפשר גם לגרור תמונה לכאן', x0 + W / 2, y0 + H / 2 + W * 0.09);
    ctx.restore();
  }

  // content outside the print area (faded)
  ctx.save();
  ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, 2e5); ctx.rect(x0, y0, W, H); ctx.clip('evenodd');
  ctx.globalAlpha = 0.22;
  ctx.translate(x0, y0);
  for (const l of d.layers) drawLayer(ctx, l, view.s, {});
  ctx.restore();

  // content inside
  ctx.save();
  ctx.beginPath(); ctx.rect(x0, y0, W, H); ctx.clip();
  ctx.translate(x0, y0);
  for (const l of d.layers) drawLayer(ctx, l, view.s, {});
  ctx.restore();

  // guides
  if (state.showGuides) {
    ctx.save();
    ctx.strokeStyle = 'rgba(108,77,255,.35)'; ctx.lineWidth = 1; ctx.setLineDash([6, 6]);
    const m = 1 * view.s; // 1cm safety margin
    ctx.strokeRect(x0 + m, y0 + m, W - 2 * m, H - 2 * m);
    ctx.restore();
  }
  ctx.save();
  ctx.strokeStyle = 'rgba(0,0,0,.25)'; ctx.lineWidth = 1;
  ctx.strokeRect(x0 + 0.5, y0 + 0.5, W - 1, H - 1);
  ctx.restore();
  if (guides.v || guides.h) {
    ctx.save(); ctx.strokeStyle = '#ff2d87'; ctx.lineWidth = 1;
    if (guides.v) { ctx.beginPath(); ctx.moveTo(x0 + W / 2, y0 - 20); ctx.lineTo(x0 + W / 2, y0 + H + 20); ctx.stroke(); }
    if (guides.h) { ctx.beginPath(); ctx.moveTo(x0 - 20, y0 + H / 2); ctx.lineTo(x0 + W + 20, y0 + H / 2); ctx.stroke(); }
    ctx.restore();
  }

  // dimension labels
  ctx.save();
  ctx.fillStyle = '#7a7f9c'; ctx.font = '12px Rubik, sans-serif'; ctx.textAlign = 'center';
  ctx.fillText(`${d.w} ס״מ`, x0 + W / 2, y0 - 10);
  ctx.translate(x0 + W + 16, y0 + H / 2); ctx.rotate(Math.PI / 2);
  ctx.fillText(`${d.h} ס״מ`, 0, 0);
  ctx.restore();

  // hover
  const hv = hoverId && hoverId !== state.sel && d.layers.find(l => l.id === hoverId);
  if (hv) outline(hv, 'rgba(108,77,255,.55)', 1);
  const sel = selected();
  if (sel) {
    outline(sel, '#6c4dff', 1.5);
    if (!sel.locked) handles(sel);
  }
}

// ---------- geometry ----------
const toScreen = (x, y) => ({ x: view.ox + x * view.s, y: view.oy + y * view.s });
function corner(l, lx, ly) {
  const a = l.rot * DEG, c = Math.cos(a), s = Math.sin(a);
  return { x: l.x + lx * c - ly * s, y: l.y + lx * s + ly * c };
}
function local(l, p) {
  const dx = p.x - l.x, dy = p.y - l.y, a = -l.rot * DEG, c = Math.cos(a), s = Math.sin(a);
  return { x: dx * c - dy * s, y: dx * s + dy * c };
}
function outline(l, color, w) {
  const pts = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => toScreen(...Object.values(corner(l, a * l.w / 2, b * l.h / 2))));
  ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = w;
  ctx.beginPath(); pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath(); ctx.stroke();
  ctx.restore();
}
function handleList(l) {
  const hw = l.w / 2, hh = l.h / 2, list = [
    ['nw', -hw, -hh], ['ne', hw, -hh], ['se', hw, hh], ['sw', -hw, hh],
  ];
  if (l.type === 'image') list.push(['e', hw, 0], ['w', -hw, 0], ['n', 0, -hh], ['s', 0, hh]);
  list.push(['rot', 0, -hh - 30 / view.s]);
  return list.map(([n, lx, ly]) => { const p = corner(l, lx, ly); return { n, ...toScreen(p.x, p.y) }; });
}
function handles(l) {
  const hs = handleList(l);
  const top = toScreen(...Object.values(corner(l, 0, -l.h / 2)));
  const rot = hs.find(x => x.n === 'rot');
  ctx.save();
  ctx.strokeStyle = '#6c4dff'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(rot.x, rot.y); ctx.stroke();
  for (const p of hs) {
    ctx.beginPath();
    if (p.n === 'rot') { ctx.arc(p.x, p.y, 7, 0, Math.PI * 2); ctx.fillStyle = '#6c4dff'; ctx.fill(); ctx.fillStyle = '#fff'; ctx.font = '10px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('↻', p.x, p.y + 0.5); continue; }
    const sz = p.n.length === 2 ? 5 : 4;
    ctx.rect(p.x - sz, p.y - sz, sz * 2, sz * 2);
    ctx.fillStyle = '#fff'; ctx.fill(); ctx.stroke();
  }
  ctx.restore();
}

function ptr(e) {
  const r = cv.getBoundingClientRect();
  const sx = e.clientX - r.left, sy = e.clientY - r.top;
  return { sx, sy, x: (sx - view.ox) / view.s, y: (sy - view.oy) / view.s };
}
function hit(p) {
  const ls = state.doc.layers;
  for (let i = ls.length - 1; i >= 0; i--) {
    const l = ls[i];
    if (!l.visible || l.locked) continue;
    const q = local(l, p);
    if (Math.abs(q.x) <= l.w / 2 && Math.abs(q.y) <= l.h / 2) return l;
  }
  return null;
}
function handleHit(p) {
  const l = selected();
  if (!l || l.locked) return null;
  for (const hnd of handleList(l)) if (Math.hypot(hnd.x - p.sx, hnd.y - p.sy) <= 9) return hnd.n;
  return null;
}
const cursors = { nw: 'nwse-resize', se: 'nwse-resize', ne: 'nesw-resize', sw: 'nesw-resize', e: 'ew-resize', w: 'ew-resize', n: 'ns-resize', s: 'ns-resize', rot: 'grab' };

// ---------- pointer ----------
function onDown(e) {
  const p = ptr(e);
  cv.setPointerCapture(e.pointerId);
  if (spaceDown || e.button === 1) { drag = { mode: 'view', p0: p, ox: view.ox, oy: view.oy }; return; }
  const hn = handleHit(p);
  const l0 = selected();
  if (hn) {
    drag = { mode: hn, p0: p, l: l0, snap: JSON.parse(JSON.stringify(l0)) };
    return;
  }
  const l = hit(p);
  if (!l) { select(null); drag = { mode: 'view', p0: p, ox: view.ox, oy: view.oy, click: true }; draw(); return; }
  select(l.id);
  const pan = e.altKey && l.type === 'image' && l.assetId;
  drag = { mode: pan ? 'pan' : 'move', p0: p, l, snap: JSON.parse(JSON.stringify(l)), click: true };
  draw();
}

function onMove(e) {
  const p = ptr(e);
  if (!drag) {
    const hn = handleHit(p);
    if (hn) { cv.style.cursor = cursors[hn]; return; }
    const l = hit(p);
    cv.style.cursor = spaceDown ? 'grab' : l ? (e.altKey && l.type === 'image' ? 'all-scroll' : 'move') : 'default';
    const id = l ? l.id : null;
    if (id !== hoverId) { hoverId = id; draw(); }
    return;
  }
  const dx = p.x - drag.p0.x, dy = p.y - drag.p0.y;
  if (drag.click && Math.hypot(p.sx - drag.p0.sx, p.sy - drag.p0.sy) > 3) drag.click = false;
  if (drag.click) return;
  if (drag.mode === 'view') { view.ox = drag.ox + (p.sx - drag.p0.sx); view.oy = drag.oy + (p.sy - drag.p0.sy); draw(); return; }
  const l = drag.l, s0 = drag.snap;
  drag.moved = true;
  switch (drag.mode) {
    case 'move': {
      let nx = s0.x + dx, ny = s0.y + dy;
      const th = 8 / view.s, d = state.doc;
      guides = { v: false, h: false };
      if (!e.shiftKey) {
        if (Math.abs(nx - d.w / 2) < th) { nx = d.w / 2; guides.v = true; }
        if (Math.abs(ny - d.h / 2) < th) { ny = d.h / 2; guides.h = true; }
      }
      l.x = nx; l.y = ny; break;
    }
    case 'pan': {
      const a = -l.rot * DEG, c = Math.cos(a), s = Math.sin(a);
      let lx = dx * c - dy * s, ly = dx * s + dy * c;
      if (l.flipX) lx = -lx; if (l.flipY) ly = -ly;
      l.crop = { ...l.crop, x: s0.crop.x + lx / l.w, y: s0.crop.y + ly / l.h };
      break;
    }
    case 'rot': {
      let ang = Math.atan2(p.y - l.y, p.x - l.x) / DEG + 90;
      if (e.shiftKey) ang = Math.round(ang / 15) * 15;
      else { const n = Math.round(ang / 45) * 45; if (Math.abs(ang - n) < 3) ang = n; }
      ang = ((ang + 180) % 360 + 360) % 360 - 180;
      l.rot = Math.round(ang * 10) / 10; break;
    }
    case 'e': case 'w': case 'n': case 's': {
      const q = local(l, p);
      if (drag.mode === 'e' || drag.mode === 'w') l.w = Math.max(0.3, Math.abs(q.x) * 2);
      else l.h = Math.max(0.3, Math.abs(q.y) * 2);
      break;
    }
    default: { // corners: uniform scale
      const d0 = Math.hypot(drag.p0.x - s0.x, drag.p0.y - s0.y) || 1;
      const d1 = Math.hypot(p.x - s0.x, p.y - s0.y);
      let k = d1 / d0;
      k = Math.max(k, 0.3 / Math.min(s0.w, s0.h));
      if (l.type === 'text') {
        l.size = Math.max(0.2, s0.size * k);
        l.strokeW = s0.strokeW * k;
        fitText(l, state.doc.vars);
      } else {
        l.w = s0.w * k; l.h = s0.h * k;
        if (s0.stroke) l.stroke = { ...s0.stroke, w: s0.stroke.w * k };
      }
    }
  }
  emit('live');
  draw();
}

function onUp(e) {
  if (!drag) return;
  const d = drag; drag = null;
  guides = { v: false, h: false };
  try { cv.releasePointerCapture(e.pointerId); } catch {}
  if (d.moved) { commit(); emit('select'); }
  else if (d.click && d.l && d.l.slot && !d.l.assetId && hooks.onSlotClick) hooks.onSlotClick(d.l);
  draw();
}

function onDbl(e) {
  const l = hit(ptr(e));
  if (!l) return;
  if (l.type === 'image' && l.assetId) hooks.onEditImage?.(l);
  else if (l.type === 'image' && l.slot) hooks.onSlotClick?.(l);
  else if (l.type === 'text') hooks.onEditText?.(l);
}

function onWheel(e) {
  e.preventDefault();
  const p = ptr(e);
  if (e.ctrlKey || e.metaKey) zoomBy(Math.exp(-e.deltaY * 0.01), p.sx, p.sy);
  else { view.ox -= e.deltaX; view.oy -= e.deltaY; draw(); }
}

let spaceDown = false;
window.addEventListener('keydown', e => { if (e.code === 'Space' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) { spaceDown = true; if (cv) cv.style.cursor = 'grab'; } });
window.addEventListener('keyup', e => { if (e.code === 'Space') spaceDown = false; });
