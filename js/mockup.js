// T-shirt mockup: shirt colour, size (real proportions) and print-method simulation
import { h, fill, createCanvas, fmt } from './util.js';
import { openModal, selectRow } from './ui.js';
import { state } from './state.js';
import { renderDesign } from './render.js';
import { cutContour, PRINT_TYPES } from './export.js';

export const SHIRT_SIZES = [
  ['k2', 'ילדים 2–3', 32, 17], ['k4', 'ילדים 4–5', 35, 19], ['k6', 'ילדים 6–7', 38, 21], ['k8', 'ילדים 8–9', 41, 23],
  ['k10', 'ילדים 10–11', 44, 25], ['k12', 'ילדים 12–14', 47, 26], ['S', 'מבוגר S', 49, 27], ['M', 'מבוגר M', 52, 28],
  ['L', 'מבוגר L', 55, 30], ['XL', 'מבוגר XL', 58, 30], ['XXL', 'מבוגר XXL', 62, 31],
];
const COLORS = [
  ['#f7f7f5', 'לבן'], ['#1c1c1e', 'שחור'], ['#b9bcc4', 'אפור'], ['#1f2a44', 'כחול נייבי'], ['#2a52be', 'כחול'], ['#a9d1f0', 'תכלת'],
  ['#c8102e', 'אדום'], ['#f6b6c9', 'ורוד'], ['#f7d64a', 'צהוב'], ['#2e7d4f', 'ירוק'], ['#6a4c93', 'סגול'], ['#f28c28', 'כתום'],
];

function shirtPath(ctx) {
  ctx.beginPath();
  ctx.moveTo(340, 70);
  ctx.bezierCurveTo(390, 150, 610, 150, 660, 70);
  ctx.lineTo(845, 135);
  ctx.quadraticCurveTo(930, 250, 990, 385);
  ctx.lineTo(838, 452);
  ctx.quadraticCurveTo(812, 420, 790, 385);
  ctx.quadraticCurveTo(785, 720, 802, 1062);
  ctx.quadraticCurveTo(500, 1088, 198, 1062);
  ctx.quadraticCurveTo(215, 720, 210, 385);
  ctx.quadraticCurveTo(188, 420, 162, 452);
  ctx.lineTo(10, 385);
  ctx.quadraticCurveTo(70, 250, 155, 135);
  ctx.closePath();
}
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const f = v => Math.max(0, Math.min(255, Math.round(v * k)));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}
const isDark = hex => { const n = parseInt(hex.slice(1), 16); return ((n >> 16) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114) < 140; };

let noise = null;
function noisePattern(ctx) {
  if (!noise) {
    noise = createCanvas(128, 128);
    const x = noise.getContext('2d'), id = x.createImageData(128, 128);
    for (let i = 0; i < id.data.length; i += 4) { const v = 128 + (Math.random() - 0.5) * 70; id.data[i] = id.data[i + 1] = id.data[i + 2] = v; id.data[i + 3] = 255; }
    x.putImageData(id, 0, 0);
  }
  return ctx.createPattern(noise, 'repeat');
}

export function drawMockup(canvas, { color, sizeId, typeId, yOffset = 0 }) {
  const S = 2; // render scale
  canvas.width = 1000 * S; canvas.height = 1100 * S;
  const ctx = canvas.getContext('2d');
  ctx.setTransform(S, 0, 0, S, 0, 0);
  ctx.clearRect(0, 0, 1000, 1100);
  const size = SHIRT_SIZES.find(s => s[0] === sizeId) || SHIRT_SIZES[3];
  const chest = size[2];
  const ppc = 580 / chest; // body width at armpits = 580 units

  // drop shadow + base
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.25)'; ctx.shadowBlur = 40; ctx.shadowOffsetY = 18;
  shirtPath(ctx); ctx.fillStyle = color; ctx.fill(); ctx.restore();

  // design
  ctx.save(); shirtPath(ctx); ctx.clip();
  const doc = state.doc;
  const dpi = ppc * 2.54 * S * 1.2;
  const design = renderDesign(doc, dpi);
  const dw = doc.w * ppc, dh = doc.h * ppc;
  const top = 128 + chest * 0.17 * ppc + yOffset * ppc;
  const dx = 500 - dw / 2;
  const type = PRINT_TYPES.find(t => t.id === typeId) || PRINT_TYPES[0];
  if (type.id === 'dark') {
    const cut = cutContour(design, 0.3 * dpi / 2.54, '#000', 1, true);
    const k = dw / design.width;
    ctx.drawImage(cut.canvas, dx - cut.pad * k, top - cut.pad * k, cut.canvas.width * cut.scale * k, cut.canvas.height * cut.scale * k);
  }
  if ((type.id === 'light' || type.id === 'sub') && !isDarkWhite(color)) ctx.globalCompositeOperation = 'multiply';
  ctx.globalAlpha = type.id === 'sub' ? 0.95 : 1;
  ctx.drawImage(design, dx, top, dw, dh);
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';

  // fabric shading (applies to shirt + print)
  ctx.globalCompositeOperation = 'multiply';
  let g = ctx.createLinearGradient(0, 0, 1000, 0);
  g.addColorStop(0, 'rgba(0,0,0,.16)'); g.addColorStop(0.2, 'rgba(0,0,0,.10)'); g.addColorStop(0.3, 'rgba(0,0,0,.03)'); g.addColorStop(0.5, 'rgba(0,0,0,0)');
  g.addColorStop(0.7, 'rgba(0,0,0,.03)'); g.addColorStop(0.8, 'rgba(0,0,0,.10)'); g.addColorStop(1, 'rgba(0,0,0,.16)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1000, 1100);
  for (const [x1, y1, x2, y2, a] of [[300, 560, 400, 900, .05], [700, 520, 620, 940, .045], [260, 930, 520, 1050, .04]]) {
    ctx.save(); ctx.lineCap = 'round'; ctx.strokeStyle = `rgba(0,0,0,${a})`; ctx.lineWidth = 40; ctx.filter = 'blur(22px)';
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo((x1 + x2) / 2 + 40, (y1 + y2) / 2, x2, y2); ctx.stroke(); ctx.restore();
  }
  ctx.globalCompositeOperation = 'screen';
  g = ctx.createRadialGradient(470, 420, 30, 470, 420, 420);
  g.addColorStop(0, 'rgba(255,255,255,.10)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, 1000, 1100);
  ctx.globalCompositeOperation = 'overlay'; ctx.globalAlpha = 0.18;
  ctx.fillStyle = noisePattern(ctx); ctx.fillRect(0, 0, 1000, 1100);
  ctx.restore();

  // seams and collar
  ctx.save();
  ctx.strokeStyle = shade(color, isDark(color) ? 1.6 : 0.82); ctx.lineWidth = 3;
  ctx.setLineDash([7, 6]);
  ctx.beginPath(); ctx.moveTo(845, 135); ctx.quadraticCurveTo(800, 260, 790, 385); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(155, 135); ctx.quadraticCurveTo(200, 260, 210, 385); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(210, 1040); ctx.quadraticCurveTo(500, 1064, 790, 1040); ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath(); ctx.moveTo(340, 70); ctx.bezierCurveTo(390, 150, 610, 150, 660, 70);
  ctx.lineWidth = 26; ctx.strokeStyle = shade(color, isDark(color) ? 1.25 : 0.9); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(352, 64); ctx.bezierCurveTo(400, 126, 600, 126, 648, 64);
  ctx.bezierCurveTo(600, 40, 400, 40, 352, 64);
  ctx.fillStyle = shade(color, 0.55); ctx.fill();
  ctx.restore();

  return { chest, maxW: size[3], top, dw, dh, ppc };
}
const isDarkWhite = c => c.toLowerCase() === '#f7f7f5';

export function openMockup() {
  const doc = state.doc;
  const o = {
    color: localStorage.getItem('ss_shirt') || '#f7f7f5',
    sizeId: localStorage.getItem('ss_size') || 'k8',
    typeId: localStorage.getItem('ss_type') || 'light',
    yOffset: 0,
  };
  const cv = createCanvas(10, 10);
  cv.style.maxHeight = '100%'; cv.style.maxWidth = '100%';
  const view = h('div', { class: 'mk-view' }, cv);
  const info = h('div', {});
  const side = h('div', { class: 'mk-side' });

  function render() {
    const r = drawMockup(cv, o);
    const rect = view.getBoundingClientRect();
    const k = Math.min((rect.width - 40) / 1000, (rect.height - 40) / 1100);
    cv.style.width = 1000 * k + 'px'; cv.style.height = 1100 * k + 'px';
    const pct = Math.round((doc.w / r.chest) * 100);
    const notes = [];
    if (doc.w > r.maxW) notes.push(['bad', `העיצוב (${doc.w} ס״מ) רחב מדי לחולצה במידה הזאת. מומלץ עד ${r.maxW} ס״מ – הקטינו את אזור ההדפסה או בחרו "גודל" קטן יותר בהדפסה.`]);
    else if (doc.w > r.maxW * 0.92) notes.push(['warn', 'העיצוב כמעט ברוחב המקסימלי לחולצה הזאת – יכול להגיע מתחת לבית השחי.']);
    else notes.push(['ok', `גודל מתאים ✓ (${pct}% מרוחב החזה)`]);
    const dark = isDark(o.color) || ['#c8102e', '#2a52be', '#6a4c93', '#2e7d4f', '#1f2a44'].includes(o.color);
    if (dark && (o.typeId === 'light' || o.typeId === 'sub')) notes.push(['bad', 'על חולצה כהה/צבעונית נייר בהיר וסובלימציה כמעט לא נראים (ככה זה ייראה בפועל). בחרו "נייר העברה לבד כהה" או DTF.']);
    if (o.typeId === 'dark') notes.push(['ok', 'בנייר כהה העיצוב יושב על "מדבקה" לבנה בצורת קו החיתוך – כך נראה כאן.']);
    fill(info, 
      h('ul', { class: 'warn-list' }, notes.map(([c, t]) => h('li', { class: c }, t))),
      h('div', { class: 'hint' }, `רוחב חזה החולצה ≈ ${r.chest} ס״מ • העיצוב ${fmt(doc.w)}×${fmt(doc.h)} ס״מ • רוחב הדפסה מומלץ עד ${r.maxW} ס״מ`));
  }

  function build() {
    fill(side, 
      h('h3', {}, 'צבע חולצה'),
      h('div', { class: 'swatches' }, COLORS.map(([c, n]) => h('button', {
        class: c === o.color ? 'on' : '', title: n, style: { background: c },
        onclick: () => { o.color = c; localStorage.setItem('ss_shirt', c); build(); },
      }))),
      selectRow('מידה', SHIRT_SIZES.map(s => [s[0], s[1]]), o.sizeId, v => { o.sizeId = v; localStorage.setItem('ss_size', v); build(); }),
      selectRow('שיטת הדפסה', PRINT_TYPES.filter(t => t.id !== 'paper').map(t => [t.id, t.name]), o.typeId, v => { o.typeId = v; build(); }),
      h('label', { class: 'row' }, h('span', {}, 'מיקום'),
        (() => { const i = h('input', { type: 'range', min: -4, max: 8, step: 0.5, value: o.yOffset }); i.addEventListener('input', () => { o.yOffset = +i.value; render(); }); return i; })()),
      h('h4', {}, 'בדיקה'), info,
      h('div', { class: 'callout', style: { marginTop: '12px' } }, '💡 טיפ: המרחק המקובל מהצווארון לראש ההדפסה הוא בערך 3 אצבעות בילדים ו-4 אצבעות במבוגרים.'),
    );
    render();
  }

  openModal({ title: '👕 הדמיה על חולצה', cls: 'mk', body: h('div', { style: { display: 'flex', flex: 1, minHeight: 0 } }, side, view) });
  document.fonts.ready.then(build);
}
