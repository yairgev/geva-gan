// Print preparation: transfer-paper presets, page layout, cut lines, calibration ruler, PNG/PDF/print
import { h, fill, createCanvas, canvasToBlob, downloadBlob, pngWithDPI, toast, debounce, fmt, clamp } from './util.js';
import { openModal, slider, checkRow, selectRow } from './ui.js';
import { state } from './state.js';
import { renderDesign, dilate, layerDPI } from './render.js';
import { assets } from './db.js';
import { openWhatsAppSend } from './whatsapp.js';

export const PRINT_TYPES = [
  {
    id: 'light', name: 'נייר העברה לבד בהיר', icon: '⚪', desc: 'לחולצה לבנה / בהירה — מודפס במראה', mirror: true, cut: true, whiteWarn: true,
    steps: [
      'מדפסת הזרקת דיו: בחרו "נייר צילום / איכות מרבית" וכבו "התאמה לדף" (100%).',
      'מדפיסים על הצד המצופה (בדרך כלל הצד הלבן החלק, בלי הקווים על הגב).',
      'מחכים 10–15 דקות לייבוש מלא.',
      'גוזרים לאורך קו החיתוך האפור (כ-3 מ״מ מסביב לעיצוב).',
      'מניחים את הנייר עם הצד המודפס כלפי החולצה, על משטח קשה וחלק (לא קרש גיהוץ רך).',
      'מגהץ על חום מקסימלי בלי קיטור, לחץ חזק ותנועה איטית 30–60 שניות לכל אזור, כולל הקצוות. במכבש חום: בערך 180–190°C, 15–25 שניות.',
      'מקלפים את הגב לפי הוראות היצרן (חם או קר). את החולצה מכבסים הפוכה, ב-30°, אחרי 24 שעות.',
    ],
  },
  {
    id: 'dark', name: 'נייר העברה לבד כהה', icon: '⚫', desc: 'לחולצה שחורה / צבעונית — בלי מראה, עם רקע לבן', mirror: false, cut: true, whiteOk: true,
    steps: [
      'מדפיסים רגיל (בלי מראה!) על הצד הלבן של הנייר, איכות מרבית, גודל 100%.',
      'ייבוש מלא 15 דקות.',
      'גוזרים בדיוק על קו החיתוך: כל מה שבתוך הקו יופיע לבן על החולצה.',
      'מקלפים את נייר הגב ומניחים את העיצוב עם הפנים למעלה על החולצה.',
      'מכסים בנייר אפייה / סיליקון (מגיע בדרך כלל עם הנייר) ומגהצים/כובשים לפי הוראות הנייר.',
    ],
  },
  {
    id: 'sub', name: 'סובלימציה', icon: '🔥', desc: 'לחולצת פוליאסטר לבנה/בהירה — במראה', mirror: true, cut: false, whiteWarn: true,
    steps: [
      'רק עם מדפסת שיש בה דיו סובלימציה, על נייר סובלימציה.',
      'הגדרות מדפסת: איכות גבוהה, נייר רגיל/מט, גודל 100%.',
      'החולצה חייבת להיות פוליאסטר (לפחות 65%) ובהירה. על כותנה זה לא נתפס.',
      'מכבש: בערך 195–200°C, 45–60 שניות, לחץ בינוני. מקבעים את הנייר בסרט חום.',
      'מסירים את הנייר מיד כשהוא עדיין חם.',
    ],
  },
  {
    id: 'subhard', name: 'סובלימציה – פלייסמט / מגנט / ספל', icon: '🍽️', desc: 'מוצרים קשיחים מצופים – במראה, עם גלישה וסימני חיתוך', mirror: true, cut: false,
    defaults: { marks: true, bleed: 0.2, ruler: true },
    steps: [
      'מדפסת עם דיו סובלימציה, נייר סובלימציה, איכות גבוהה, גודל 100%.',
      'הגלישה (2–3 מ״מ) דואגת שלא יישאר פס לבן בקצה המוצר. סימני החיתוך מראים איפה המוצר עצמו.',
      'מקבעים את הנייר על המוצר (הצד המודפס כלפי הציפוי) עם סרט חום.',
      'פלייסמט / פאזל / מגנט במכבש שטוח: בדרך כלל 190–200°C, 60–80 שניות, לחץ בינוני (לפי הוראות יצרן הלוחות).',
      'ספל במכבש ספלים: בערך 180–200°C, 120–180 שניות.',
      'מסירים את הנייר מיד, ואם צריך מעגלים פינות בחותך פינות.',
    ],
  },
  {
    id: 'dtf', name: 'קובץ לבית דפוס (DTF / DTG)', icon: '🏭', desc: 'PNG שקוף באיכות מלאה, בלי מראה', mirror: false, cut: false, whiteOk: true, fileOnly: true,
    steps: [
      'מורידים PNG שקוף ב-300 DPI ושולחים לבית הדפוס.',
      'הגודל המדויק בס״מ מופיע בשם הקובץ, כדאי לציין אותו גם בהודעה.',
      'ב-DTF/DTG הלבן מודפס בדיו לבנה אמיתית, אז זה מתאים גם לחולצות כהות.',
    ],
  },
  {
    id: 'paper', name: 'הדפסת בדיקה / מדבקה', icon: '📄', desc: 'על נייר רגיל, כדי לבדוק גודל וצבעים', mirror: false, cut: false, whiteOk: true,
    steps: ['מדפיסים בגודל 100% ובודקים עם סרגל שהריבוע/הסרגל יצא בגודל הנכון.', 'מניחים את הדף על החולצה כדי לבדוק גודל ומיקום לפני שמדפיסים על נייר יקר.'],
  },
];

const PAPERS = { A4: [21, 29.7], A3: [29.7, 42], Letter: [21.59, 27.94], A5: [14.8, 21] };

export function computeLayout(doc, o) {
  let [pw, ph] = o.paper === 'custom' ? [o.cw, o.ch] : PAPERS[o.paper];
  const bl = o.bleed || 0;
  const dw = (doc.w + 2 * bl) * o.scale, dh = (doc.h + 2 * bl) * o.scale;
  const m = o.margin, gap = o.gap;
  const extra = o.cut ? o.cutOff * 2 : 0;
  const fit = (W, H, ruler) => {
    const usableH = H - 2 * m - (ruler ? 1.1 : 0);
    const cols = Math.floor((W - 2 * m + gap) / (dw + extra + gap));
    const rows = Math.floor((usableH + gap) / (dh + extra + gap));
    return { W, H, cols: Math.max(0, cols), rows: Math.max(0, rows), cap: Math.max(0, cols) * Math.max(0, rows), ruler };
  };
  const want = o.copies === 'max' ? Infinity : o.copies;
  const cands = [];
  for (const ruler of o.ruler ? [true, false] : [false]) {
    cands.push(fit(pw, ph, ruler), fit(ph, pw, ruler));
  }
  // prefer: fits wanted copies > has ruler > portrait > more copies
  cands.sort((a, b) =>
    (Math.min(b.cap, want) - Math.min(a.cap, want)) || (b.ruler - a.ruler) || ((a.W > a.H) - (b.W > b.H)) || (b.cap - a.cap));
  const L = cands[0];
  const n = Math.min(L.cap, want);
  if (!n) return { ...L, n: 0, dw, dh, cells: [] };
  const cols = Math.min(L.cols, n), rows = Math.ceil(n / cols);
  const gw = cols * (dw + extra) + (cols - 1) * gap, gh = rows * (dh + extra) + (rows - 1) * gap;
  const x0 = (L.W - gw) / 2 + extra / 2, y0 = (L.H - (L.ruler ? 1.1 : 0) - gh) / 2 + extra / 2;
  const cells = [];
  for (let i = 0; i < n; i++) {
    const c = i % cols, r = Math.floor(i / cols);
    cells.push({ x: x0 + c * (dw + extra + gap), y: y0 + r * (dh + extra + gap) });
  }
  return { ...L, n, dw, dh, cells };
}

// ---------- image ops ----------
function vibrance(canvas, amt) {
  if (!amt) return;
  const c = canvas.getContext('2d', { willReadFrequently: true });
  const id = c.getImageData(0, 0, canvas.width, canvas.height), d = id.data, k = amt / 100;
  for (let i = 0; i < d.length; i += 4) {
    if (!d[i + 3]) continue;
    const r = d[i], g = d[i + 1], b = d[i + 2], mx = Math.max(r, g, b), L = (r + g + b) / 3;
    const s = k * (1 - (mx - Math.min(r, g, b)) / 255) * 1.4 + k * 0.4;
    d[i] = r + (r - L) * s; d[i + 1] = g + (g - L) * s; d[i + 2] = b + (b - L) * s;
  }
  c.putImageData(id, 0, 0);
}

// Contour cut-line around the visible design (holes filled, smoothed by the offset)
export function cutContour(design, offPx, lineColor = '#8d8fa3', lwPx = 3, solidOnly = false) {
  const f = Math.min(1, 1200 / Math.max(design.width, design.height));
  const w = Math.ceil(design.width * f), hh = Math.ceil(design.height * f);
  const off = offPx * f, pad = Math.ceil(off + 8);
  const W = w + pad * 2, H = hh + pad * 2;
  const m = createCanvas(W, H), mc = m.getContext('2d', { willReadFrequently: true });
  mc.drawImage(design, pad, pad, w, hh);
  let id = mc.getImageData(0, 0, W, H), d = id.data;
  for (let i = 0; i < d.length; i += 4) { const a = d[i + 3] > 60 ? 255 : 0; d[i] = d[i + 1] = d[i + 2] = 0; d[i + 3] = a; }
  mc.putImageData(id, 0, 0);
  const dl = createCanvas(W, H), dc = dl.getContext('2d', { willReadFrequently: true });
  if (off > 0.5) dilate(dc, m, off, '#000'); else dc.drawImage(m, 0, 0);
  id = dc.getImageData(0, 0, W, H); d = id.data;
  // flood the outside; everything not reached is "solid" (fills holes)
  const ext = new Uint8Array(W * H), st = new Int32Array(W * H);
  let top = 0; st[top++] = 0; ext[0] = 1;
  while (top) {
    const p = st[--top], x = p % W;
    const nb = [x > 0 ? p - 1 : -1, x < W - 1 ? p + 1 : -1, p - W, p + W];
    for (const q of nb) if (q >= 0 && q < W * H && !ext[q] && d[q * 4 + 3] < 128) { ext[q] = 1; st[top++] = q; }
  }
  for (let p = 0; p < W * H; p++) { d[p * 4] = d[p * 4 + 1] = d[p * 4 + 2] = 255; d[p * 4 + 3] = ext[p] ? 0 : 255; }
  const S = createCanvas(W, H); S.getContext('2d').putImageData(id, 0, 0);
  if (solidOnly) return { canvas: S, pad: pad / f, scale: 1 / f };
  const R = createCanvas(W, H), rc = R.getContext('2d');
  dilate(rc, S, Math.max(1, lwPx * f), lineColor);
  rc.globalCompositeOperation = 'destination-out'; rc.drawImage(S, 0, 0);
  return { canvas: R, pad: pad / f, scale: 1 / f };
}

function whiteShare(design) {
  const s = Math.min(1, 300 / Math.max(design.width, design.height));
  const c = createCanvas(design.width * s, design.height * s), x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(design, 0, 0, c.width, c.height);
  const d = x.getImageData(0, 0, c.width, c.height).data;
  let op = 0, wh = 0;
  for (let i = 0; i < d.length; i += 4) if (d[i + 3] > 200) { op++; if (d[i] > 232 && d[i + 1] > 232 && d[i + 2] > 232) wh++; }
  return op ? wh / op : 0;
}

// design canvas incl. bleed (content scaled slightly so the background runs past the trim line)
export function designWithBleed(doc, dpi, mirror, bleedCm) {
  const base = renderDesign(doc, dpi, { mirror });
  if (!bleedCm) return base;
  const b = Math.round((bleedCm * dpi) / 2.54);
  const c = createCanvas(base.width + 2 * b, base.height + 2 * b), x = c.getContext('2d');
  const k = Math.max(c.width / base.width, c.height / base.height);
  x.imageSmoothingQuality = 'high';
  x.drawImage(base, (c.width - base.width * k) / 2, (c.height - base.height * k) / 2, base.width * k, base.height * k);
  return c;
}

// Borderless "one design = whole page" (placemat A4 on A4 sublimation paper etc.)
export function fullPageOpts(doc, o) {
  const [pw, ph] = o.paper === 'custom' ? [o.cw, o.ch] : PAPERS[o.paper];
  const sc = Math.max(...[[pw, ph], [ph, pw]].map(([a, b]) => Math.min(a / doc.w, b / doc.h)));
  return { margin: 0, gap: 0, marks: false, ruler: false, bleed: 0, cut: false, scale: Math.min(1, Math.floor(sc * 1000) / 1000) };
}

export function sheetCapacity(doc, o) { return computeLayout(doc, { ...o, copies: 'max' }).cap; }

// Render one sheet. docs: list of designs to place in order (may be different kids)
export async function renderSheet(docs, o, dpi, type) {
  await document.fonts.ready;
  const L = computeLayout(docs[0], { ...o, copies: docs.length });
  const ppc = dpi / 2.54;
  const page = createCanvas(L.W * ppc, L.H * ppc), ctx = page.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, page.width, page.height);
  if (!L.n) return { page, L };
  const cache = new Map();
  let first = null;
  L.cells.forEach((cell, i) => {
    const doc = docs[i];
    if (!doc) return;
    if (!cache.has(doc)) {
      const design = designWithBleed(doc, dpi * o.scale, type.mirror, o.bleed || 0);
      vibrance(design, o.boost);
      const cut = o.cut ? cutContour(design, o.cutOff * ppc, '#8d8fa3', Math.max(1, 0.02 * ppc)) : null;
      cache.set(doc, { design, cut });
    }
    const { design, cut } = cache.get(doc);
    first ||= design;
    const x = cell.x * ppc, y = cell.y * ppc;
    ctx.drawImage(design, x, y);
    if (cut) ctx.drawImage(cut.canvas, x - cut.pad, y - cut.pad, cut.canvas.width * cut.scale, cut.canvas.height * cut.scale);
    if (o.marks) {
      ctx.save(); ctx.strokeStyle = '#000'; ctx.lineWidth = Math.max(1, 0.01 * ppc);
      const e = o.cut ? o.cutOff * ppc : -(o.bleed || 0) * o.scale * ppc, len = 0.5 * ppc, gap = 0.15 * ppc + Math.max(0, (o.bleed || 0) * o.scale * ppc);
      const bx = x - e, by = y - e, bw = design.width + 2 * e, bh = design.height + 2 * e;
      for (const [cx, cy, sx, sy] of [[bx, by, -1, -1], [bx + bw, by, 1, -1], [bx, by + bh, -1, 1], [bx + bw, by + bh, 1, 1]]) {
        ctx.beginPath();
        ctx.moveTo(cx + sx * gap, cy); ctx.lineTo(cx + sx * (gap + len), cy);
        ctx.moveTo(cx, cy + sy * gap); ctx.lineTo(cx, cy + sy * (gap + len));
        ctx.stroke();
      }
      ctx.restore();
    }
  });
  if (L.ruler) drawRuler(ctx, ppc, L);
  if (o.margin >= 0.45) {
    ctx.save();
    ctx.fillStyle = '#9a9cb0'; ctx.font = `${0.22 * ppc}px Rubik, sans-serif`; ctx.direction = 'rtl'; ctx.textAlign = 'right'; ctx.textBaseline = 'top';
    ctx.fillText(`${type.name} • ${type.mirror ? 'מודפס במראה ✓' : 'ללא מראה'} • ${fmt(docs[0].w * o.scale, 1)}×${fmt(docs[0].h * o.scale, 1)} ס״מ${o.bleed ? ` + גלישה ${fmt(o.bleed * 10, 1)} מ״מ` : ''} • הדפיסו ב-100%`, page.width - o.margin * ppc * 0.6, o.margin * ppc * 0.25);
    ctx.restore();
  }
  return { page, L, design: first };
}

export async function renderPage(doc, o, dpi, type) {
  const L = computeLayout(doc, o);
  return renderSheet(Array(Math.max(1, L.n)).fill(doc), o, dpi, type);
}

function drawRuler(ctx, ppc, L) {
  const y = (L.H - 0.95) * ppc, x = 1.0 * ppc, len = 5 * ppc;
  ctx.save();
  ctx.strokeStyle = '#555'; ctx.fillStyle = '#555'; ctx.lineWidth = Math.max(1, 0.012 * ppc);
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y); ctx.stroke();
  for (let i = 0; i <= 50; i++) {
    const t = i % 10 === 0 ? 0.3 : i % 5 === 0 ? 0.2 : 0.1;
    ctx.beginPath(); ctx.moveTo(x + i * 0.1 * ppc, y); ctx.lineTo(x + i * 0.1 * ppc, y - t * ppc); ctx.stroke();
  }
  ctx.font = `${0.2 * ppc}px Rubik, sans-serif`; ctx.textBaseline = 'top'; ctx.textAlign = 'center';
  for (let i = 0; i <= 5; i++) ctx.fillText(String(i), x + i * ppc, y + 0.06 * ppc);
  ctx.direction = 'rtl'; ctx.textAlign = 'left';
  ctx.fillText('← סרגל בדיקה: חייב לצאת בדיוק 5 ס״מ. אם לא – כבו "התאם לדף" בהגדרות ההדפסה', x + len + 0.3 * ppc, y - 0.12 * ppc);
  ctx.restore();
}

// ---------- preflight ----------
export function preflight(doc, o, type, design) {
  const out = [];
  const layers = doc.layers.filter(l => l.visible);
  if (!layers.length) out.push(['bad', 'העיצוב ריק – אין מה להדפיס.']);
  for (const l of layers) {
    if (l.type === 'image' && l.slot && !l.assetId) out.push(['warn', `יש מקום לתמונה ריק ("${l.name}") – הוא לא יודפס. הוסיפו תמונה או הסתירו את השכבה.`]);
    if (l.type === 'image' && l.assetId) {
      const dpi = layerDPI(l, assets.get(l.assetId)) / o.scale;
      if (dpi < 120) out.push(['bad', `"${l.name}": רזולוציה נמוכה מאוד (${Math.round(dpi)} DPI) – ייצא מפוקסל. הקטינו את התמונה או השתמשו בתמונה מקורית גדולה יותר.`]);
      else if (dpi < 200) out.push(['warn', `"${l.name}": רזולוציה בינונית (${Math.round(dpi)} DPI). על בד זה בדרך כלל בסדר, אבל חדות מרבית מגיעה מ-250+.`]);
    }
    const r = Math.abs(Math.cos(l.rot * Math.PI / 180)), s = Math.abs(Math.sin(l.rot * Math.PI / 180));
    const bw = (l.w * r + l.h * s) / 2, bh = (l.w * s + l.h * r) / 2;
    if (l.x - bw < -0.05 || l.y - bh < -0.05 || l.x + bw > doc.w + 0.05 || l.y + bh > doc.h + 0.05)
      out.push(['warn', `"${l.name}" יוצא מגבולות אזור ההדפסה – החלק שבחוץ ייחתך.`]);
    else if (l.type === 'text' && (l.x - bw < 0.5 || l.x + bw > doc.w - 0.5)) out.push(['warn', `הטקסט "${l.name}" צמוד מאוד לקצה – מומלץ להשאיר לפחות חצי ס״מ.`]);
  }
  if (design && type.whiteWarn) {
    const ws = whiteShare(design);
    if (ws > 0.03) out.push(['warn', `כ-${Math.round(ws * 100)}% מהעיצוב לבן. ב${type.name} הלבן לא מודפס – הוא יקבל את צבע החולצה. על חולצה לבנה זה מצוין; על חולצה צבעונית בחרו "נייר העברה לבד כהה" או DTF.`]);
  }
  if (type.id === 'dark' && !doc.bg) out.push(['ok', 'בנייר כהה האזור שבתוך קו החיתוך יהיה לבן על החולצה – זה תקין ומעוצב כמו מדבקה.']);
  if (doc.bg && (type.id === 'light' || type.id === 'sub')) out.push(['warn', 'לעיצוב יש צבע רקע מלא – הוא יודפס כמלבן. אם רוצים רק את הדמויות, הגדירו רקע "שקוף" בהגדרות העיצוב.']);
  if (o.scale < 0.999) out.push(['warn', `העיצוב מוקטן ל-${Math.round(o.scale * 100)}% כדי להיכנס לדף.`]);
  if (!out.some(x => x[0] !== 'ok')) out.unshift(['ok', 'הכל נראה מצוין – מוכן להדפסה! ✓']);
  return out;
}

// ---------- outputs ----------
async function printCanvas(canvas, wcm, hcm) {
  const blob = await canvasToBlob(canvas, 'image/png');
  const url = URL.createObjectURL(blob);
  const ifr = h('iframe', { style: { position: 'fixed', right: '0', bottom: '0', width: '0', height: '0', border: '0' } });
  document.body.append(ifr);
  const d = ifr.contentDocument;
  d.open();
  d.write(`<!doctype html><html><head><title>הדפסה</title><style>@page{size:${wcm}cm ${hcm}cm;margin:0}html,body{margin:0;padding:0}img{display:block;width:${wcm}cm;height:${hcm}cm}</style></head><body><img src="${url}"></body></html>`);
  d.close();
  const img = d.querySelector('img');
  await new Promise(r => (img.complete ? r() : (img.onload = r)));
  ifr.contentWindow.focus();
  ifr.contentWindow.print();
  setTimeout(() => { ifr.remove(); URL.revokeObjectURL(url); }, 120000);
}

function loadJsPDF() {
  if (window.jspdf) return Promise.resolve();
  return new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = 'https://cdn.jsdelivr.net/npm/jspdf@4.2.1/dist/jspdf.umd.min.js';
    s.onload = () => res();
    s.onerror = () => rej(new Error('ספריית PDF לא נטענה (צריך אינטרנט). השתמשו ב-PNG או בהדפסה ישירה.'));
    document.head.append(s);
  });
}

const safeName = s => (s || 'design').replace(/[\\/:*?"<>|]+/g, '').trim().replace(/\s+/g, '_');

// ---------- dialog ----------
export function openExport(initialType) {
  const doc = state.doc;
  const o = {
    type: initialType || localStorage.getItem('ss_type') || 'light',
    paper: localStorage.getItem('ss_paper') || 'A4', cw: 21, ch: 29.7,
    dpi: 300, copies: 1, gap: 0.3, margin: 0.6, scale: 1,
    cut: true, cutOff: 0.3, marks: false, ruler: true, boost: 10, bleed: 0,
  };
  const T = () => PRINT_TYPES.find(t => t.id === o.type) || PRINT_TYPES[0];
  o.cut = T().cut;
  Object.assign(o, T().defaults || {});

  const pv = createCanvas(10, 10);
  const pvInfo = h('div', { class: 'hint', style: { position: 'absolute', bottom: '8px', right: '12px', left: '12px', textAlign: 'center' } });
  const preview = h('div', { class: 'ex-preview' }, pv, pvInfo);
  const warnList = h('ul', { class: 'warn-list' });
  const stepsBox = h('ol', { class: 'steps' });
  const side = h('div', { class: 'ex-side' });

  const refresh = debounce(async () => {
    const type = T();
    const { page, L, design } = await renderPage(doc, o, 40, type);
    pv.width = page.width; pv.height = page.height;
    pv.getContext('2d').drawImage(page, 0, 0);
    const r = preview.getBoundingClientRect();
    const k = Math.min((r.width - 60) / page.width, (r.height - 70) / page.height);
    pv.style.width = page.width * k + 'px'; pv.style.height = page.height * k + 'px';
    pvInfo.textContent = L.n
      ? `${L.W > L.H ? 'לרוחב' : 'לאורך'} • ${L.n} ${L.n === 1 ? 'עותק' : 'עותקים'} בדף • עיצוב ${fmt(L.dw, 1)}×${fmt(L.dh, 1)} ס״מ${type.mirror ? ' • במראה ↔' : ''}`
      : '⚠️ העיצוב גדול מהדף';
    const list = preflight(doc, o, type, design || renderDesign(doc, 30));
    if (!L.n) {
      const fitScale = Math.min(1, ...[[L.W, L.H], [L.H, L.W]].map(([a, b]) => Math.max(Math.min((a - 2 * o.margin - (o.cut ? o.cutOff * 2 : 0)) / doc.w, (b - 2 * o.margin - (o.cut ? o.cutOff * 2 : 0)) / doc.h), 0)));
      list.unshift(['bad', `העיצוב (${doc.w}×${doc.h} ס״מ) לא נכנס בדף ${o.paper}. אפשר לעבור ל-A3, או להקטין ל-${Math.floor(fitScale * 100)}%.`]);
      fill(warnList, ...list.map(([c, t]) => h('li', { class: c }, t)),
        h('li', { class: 'warn' }, h('div', { class: 'btn-row' },
          h('button', { class: 'btn sm', onclick: () => { o.paper = 'A3'; build(); } }, 'עבור ל-A3'),
          h('button', { class: 'btn sm', onclick: () => { o.scale = Math.floor(fitScale * 100) / 100; build(); } }, 'הקטן להתאמה'),
          h('button', { class: 'btn sm', onclick: () => { Object.assign(o, fullPageOpts(doc, o)); build(); } }, 'דף מלא בלי שוליים'))));
    } else fill(warnList, ...list.map(([c, t]) => h('li', { class: c }, t)));
  }, 120);

  function build() {
    const type = T();
    fill(stepsBox, ...type.steps.map(s => h('li', {}, s)));
    fill(side, 
      h('h3', {}, '1. על מה מדפיסים?'),
      PRINT_TYPES.map(t => h('div', {
        class: 'ptype' + (t.id === o.type ? ' on' : ''),
        onclick: () => { o.type = t.id; o.cut = t.cut; Object.assign(o, { marks: false, bleed: 0 }, t.defaults || {}); localStorage.setItem('ss_type', t.id); build(); },
      }, h('b', {}, `${t.icon} ${t.name}`), h('small', {}, t.desc))),
      type.fileOnly ? null : h('div', {},
        h('h3', { style: { marginTop: '16px' } }, '2. דף והגדרות'),
        selectRow('גודל דף', [['A4', 'A4 (רוב ניירות ההעברה)'], ['A3', 'A3'], ['Letter', 'Letter'], ['A5', 'A5'], ['custom', 'מותאם אישית']], o.paper, v => { o.paper = v; localStorage.setItem('ss_paper', v); build(); }),
        o.paper === 'custom' ? h('div', { class: 'pair' },
          h('label', {}, h('b', {}, 'רוחב'), numIn(o.cw, v => { o.cw = v; refresh(); })),
          h('label', {}, h('b', {}, 'גובה'), numIn(o.ch, v => { o.ch = v; refresh(); }))) : null,
        selectRow('עותקים', [['1', 'עותק אחד'], ['2', '2'], ['4', '4'], ['6', '6'], ['max', 'כמה שנכנס בדף']], String(o.copies), v => { o.copies = v === 'max' ? 'max' : +v; refresh(); }),
        slider('גודל', Math.round(o.scale * 100), { min: 20, max: 100, unit: '%' }, v => { o.scale = v / 100; refresh(); }),
        slider('שוליים', o.margin * 10, { min: 3, max: 20, unit: ' מ״מ' }, v => { o.margin = v / 10; refresh(); }),
        checkRow('קו חיתוך מסביב לעיצוב', o.cut, v => { o.cut = v; refresh(); }),
        o.cut ? slider('מרחק קו', o.cutOff * 10, { min: 1, max: 10, unit: ' מ״מ' }, v => { o.cutOff = v / 10; refresh(); }) : null,
        checkRow('סימני חיתוך בפינות', o.marks, v => { o.marks = v; refresh(); }),
        slider('גלישה (Bleed)', Math.round(o.bleed * 10), { min: 0, max: 5, unit: ' מ״מ' }, v => { o.bleed = v / 10; refresh(); }),
        h('div', { class: 'hint', style: { marginBottom: '8px' } }, 'לפלייסמטים/מגנטים בסובלימציה: 2–3 מ״מ גלישה + סימני חיתוך, כדי שלא יישאר פס לבן בקצה.'),
        checkRow('סרגל בדיקה 5 ס״מ (לוודא שאין הקטנה)', o.ruler, v => { o.ruler = v; refresh(); }),
        slider('חיזוק צבעים', o.boost, { min: 0, max: 40, unit: '%' }, v => { o.boost = v; refresh(); }),
        selectRow('איכות', [['300', '300 DPI (מומלץ)'], ['200', '200 DPI (קובץ קטן)'], ['600', '600 DPI (מקסימום)']], String(o.dpi), v => { o.dpi = +v; })),
      h('h3', { style: { marginTop: '16px' } }, 'בדיקת מוכנות'),
      warnList,
      h('details', { class: 'sec', open: true }, h('summary', {}, `📋 איך מעבירים לחולצה – ${type.name}`), stepsBox),
    );
    footBuild();
    refresh();
  }
  function numIn(v, fn) {
    const i = h('input', { type: 'number', step: '0.1', value: v });
    i.addEventListener('change', () => fn(clamp(+i.value || 1, 2, 200)));
    return i;
  }

  async function produce(kind, { ret = false } = {}) {
    const type = T();
    let got = null;
    const out = (blob, name) => { if (ret) got = { blob, name }; else downloadBlob(blob, name); };
    const busy = ret ? null : toast('מכין קובץ באיכות מלאה...', 'info', { ms: 60000 });
    try {
      await new Promise(r => setTimeout(r, 30));
      const fileBase = `${safeName(doc.name)}_${fmt(doc.w * o.scale, 1)}x${fmt(doc.h * o.scale, 1)}cm`;
      if (kind === 'design') {
        await document.fonts.ready;
        let dpi = o.dpi;
        const area = (doc.w * o.scale * dpi / 2.54) * (doc.h * o.scale * dpi / 2.54);
        if (area > 60e6) dpi = Math.floor(dpi * Math.sqrt(60e6 / area));
        const c = renderDesign(doc, dpi * o.scale, { mirror: type.mirror });
        vibrance(c, type.id === 'dtf' ? 0 : o.boost);
        const blob = await pngWithDPI(await canvasToBlob(c, 'image/png'), dpi);
        out(blob, `${fileBase}_${dpi}dpi${type.mirror ? '_mirror' : ''}.png`);
      } else {
        let dpi = o.dpi;
        const L = computeLayout(doc, o);
        if (!L.n) throw new Error('העיצוב לא נכנס בדף');
        const area = (L.W * dpi / 2.54) * (L.H * dpi / 2.54);
        if (area > 80e6) dpi = Math.floor(dpi * Math.sqrt(80e6 / area));
        const { page } = await renderPage(doc, o, dpi, type);
        if (kind === 'png') {
          const blob = await pngWithDPI(await canvasToBlob(page, 'image/png'), dpi);
          out(blob, `${fileBase}_${o.paper}_${type.id}_${dpi}dpi.png`);
        } else if (kind === 'pdf') {
          await loadJsPDF();
          const pdf = new window.jspdf.jsPDF({ unit: 'cm', format: [L.W, L.H], orientation: L.W > L.H ? 'landscape' : 'portrait', compress: true });
          pdf.addImage(page.toDataURL('image/jpeg', 0.95), 'JPEG', 0, 0, L.W, L.H, undefined, 'FAST');
          out(pdf.output('blob'), `${fileBase}_${o.paper}_${type.id}.pdf`);
        } else if (kind === 'print') {
          await printCanvas(page, L.W, L.H);
        }
      }
      if (ret) return got;
      busy.remove();
      toast(kind === 'print' ? 'נפתח חלון הדפסה. ודאו שהגודל 100% / "גודל אמיתי"!' : 'הקובץ ירד ✓', 'ok', { ms: 6000 });
    } catch (e) {
      if (ret) throw e;
      busy.remove();
      console.error(e);
      toast('שגיאה: ' + e.message, 'bad', { ms: 7000 });
    }
  }

  function sendWA() {
    const type = T();
    const vars = state.doc.vars || {};
    openWhatsAppSend({
      caption: `היי! מצורף עיצוב להדפסה${vars.name ? ' של ' + vars.name : ''} (${type.name}).\nגודל ${fmt(doc.w * o.scale, 1)}×${fmt(doc.h * o.scale, 1)} ס״מ – להדפיס בגודל 100%${type.mirror ? ', הקובץ כבר במראה' : ''}.\nתודה! 🙏`,
      formats: type.fileOnly
        ? [{ id: 'design', label: '🖼️ העיצוב – PNG שקוף 300 DPI', on: true, make: async () => [await produce('design', { ret: true })] }]
        : [
          { id: 'pdf', label: `📄 PDF מוכן להדפסה (דף ${o.paper})`, on: true, make: async () => [await produce('pdf', { ret: true })] },
          { id: 'design', label: '🖼️ רק העיצוב – PNG שקוף 300 DPI (לעריכה אצלה)', on: false, make: async () => [await produce('design', { ret: true })] },
        ],
    });
  }

  const foot = h('div', { style: { display: 'flex', gap: '8px', width: '100%', alignItems: 'center' } });
  const footBuild = () => {
    const type = T();
    fill(foot, 
      type.fileOnly
        ? h('button', { class: 'btn primary', onclick: () => produce('design') }, '⬇️ הורדת PNG שקוף (300 DPI)')
        : [h('button', { class: 'btn primary', onclick: () => produce('print') }, '🖨️ הדפסה עכשיו'),
          h('button', { class: 'btn', onclick: () => produce('pdf') }, '⬇️ PDF'),
          h('button', { class: 'btn', onclick: () => produce('png') }, '⬇️ PNG של הדף'),
          h('button', { class: 'btn ghost', onclick: () => produce('design') }, 'רק העיצוב (PNG שקוף)')],
      h('button', { class: 'btn wa', onclick: sendWA }, '📤 שליחה לגרפיקאית'),
      h('span', { class: 'grow' }),
      h('span', { class: 'hint' }, 'בחלון ההדפסה: גודל 100% / "Actual size", בלי "Fit to page"'),
    );
  };

  openModal({ title: '🖨️ הכנה להדפסה', cls: 'ex', body: h('div', { style: { display: 'flex', flex: 1, minHeight: 0 } }, side, preview), foot });
  build();
}
