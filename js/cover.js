// First page of the batch PDF: an explanation sheet for the graphic designer / print shop.
import { createCanvas } from './util.js';
import { thumbnail } from './render.js';

const W = 1240, H = 1754; // A4 portrait @150dpi
const PX = W / 21;        // px per cm
const FONT = '"Rubik", "Heebo", Arial, sans-serif';

function wrap(ctx, text, maxW) {
  const out = [];
  for (const para of String(text).split('\n')) {
    let line = '';
    for (const w of para.split(/\s+/)) {
      const t = line ? line + ' ' + w : w;
      if (ctx.measureText(t).width > maxW && line) { out.push(line); line = w; } else line = t;
    }
    out.push(line);
  }
  return out;
}

/**
 * info: { gan, teacher, notes, product, sizeText, type, mirror, paper, kids: [{name, page}], copies, pages, previewDoc }
 */
export async function renderCover(info) {
  await document.fonts.load(`700 30px Rubik`).catch(() => {});
  const c = createCanvas(W, H), x = c.getContext('2d');
  x.fillStyle = '#fff'; x.fillRect(0, 0, W, H);
  x.direction = 'rtl'; x.textAlign = 'right'; x.textBaseline = 'top';
  const R = W - 1.4 * PX, L = 1.4 * PX;

  // header band
  const g = x.createLinearGradient(0, 0, W, 0); g.addColorStop(0, '#7c3aed'); g.addColorStop(1, '#ec4899');
  x.fillStyle = g; x.fillRect(0, 0, W, 3.3 * PX);
  x.fillStyle = '#fff'; x.font = `700 ${0.95 * PX}px ${FONT}`;
  x.fillText('דף הסבר – הזמנת הדפסה', R, 0.6 * PX);
  x.font = `400 ${0.48 * PX}px ${FONT}`;
  const who = [info.gan && `גן: ${info.gan}`, info.teacher && `גננת: ${info.teacher}`, new Date().toLocaleDateString('he-IL')].filter(Boolean).join('   •   ');
  x.fillText(who, R, 1.95 * PX);

  // preview (left)
  let y = 4.1 * PX;
  const pvW = 7.2 * PX, pvH = 9.6 * PX;
  if (info.previewDoc) {
    const t = thumbnail(info.previewDoc, 900, { export: true });
    const k = Math.min(pvW / t.width, pvH / t.height), tw = t.width * k, th = t.height * k;
    x.fillStyle = '#f4f1fb'; x.fillRect(L - 8, y - 8, pvW + 16, pvH + 16);
    x.drawImage(t, L + (pvW - tw) / 2, y + (pvH - th) / 2, tw, th);
    x.font = `400 ${0.36 * PX}px ${FONT}`; x.fillStyle = '#6b7280'; x.textAlign = 'center';
    x.fillText('דוגמה (הילד הראשון)', L + pvW / 2, y + pvH + 0.3 * PX);
    x.textAlign = 'right';
  }

  // details table (right)
  const rows = [
    ['מוצר', info.product],
    ['גודל העיצוב', info.sizeText],
    ['סוג הדפסה', info.type.name],
    ['מראה', info.type.mirror ? 'כן – הקובץ כבר הפוך, לא להפוך שוב ↔' : 'לא – להדפיס כמו שזה'],
    ['נייר', info.paper],
    ['מספר ילדים', String(info.kids.length)],
    ['עותקים לכל ילד', String(info.copies)],
    ['דפים להדפסה', `${info.pages} (עמודים 2–${info.pages + 1} בקובץ)`],
  ];
  const tR = R, tW = R - (L + pvW + 0.8 * PX);
  for (const [k, v] of rows) {
    x.fillStyle = '#6b7280'; x.font = `500 ${0.4 * PX}px ${FONT}`; x.fillText(k, tR, y);
    x.fillStyle = '#111827'; x.font = `700 ${0.5 * PX}px ${FONT}`;
    const lines = wrap(x, v, tW);
    lines.forEach((ln, i) => x.fillText(ln, tR, y + 0.5 * PX + i * 0.62 * PX));
    y += 0.55 * PX + lines.length * 0.62 * PX + 0.18 * PX;
    x.strokeStyle = '#eee'; x.beginPath(); x.moveTo(tR, y - 0.1 * PX); x.lineTo(tR - tW, y - 0.1 * PX); x.stroke();
  }
  y = Math.max(y, 4.1 * PX + pvH + 1.0 * PX);

  // how to print
  const box = (title, lines, color) => {
    x.font = `500 ${0.42 * PX}px ${FONT}`;
    const wrapped = lines.flatMap((ln, i) => wrap(x, `${i + 1}. ${ln}`, R - L - 0.8 * PX));
    const bh = 1.1 * PX + wrapped.length * 0.58 * PX;
    x.fillStyle = color; x.beginPath(); x.roundRect(L, y, R - L, bh, 0.3 * PX); x.fill();
    x.fillStyle = '#111827'; x.font = `700 ${0.52 * PX}px ${FONT}`; x.fillText(title, R - 0.4 * PX, y + 0.3 * PX);
    x.font = `500 ${0.42 * PX}px ${FONT}`; x.fillStyle = '#1f2937';
    wrapped.forEach((ln, i) => x.fillText(ln, R - 0.4 * PX, y + 1.0 * PX + i * 0.58 * PX));
    y += bh + 0.45 * PX;
  };
  box('🖨️ איך להדפיס', [
    'להדפיס בגודל 100% ("גודל אמיתי" / Actual size) – בלי "התאם לדף" / Fit to page.',
    ...(info.ruler ? ['לבדוק את הסרגל של 5 ס״מ בתחתית הדף הראשון לפני שמדפיסים הכל.'] : []),
    ...info.type.steps,
  ], '#eef2ff');
  if (info.notes?.trim()) box('📝 הערות מהגננת', info.notes.trim().split('\n'), '#fff7ed');

  // kids list
  x.fillStyle = '#111827'; x.font = `700 ${0.52 * PX}px ${FONT}`;
  x.fillText(`👧🧒 רשימת הילדים (${info.kids.length})`, R, y); y += 0.85 * PX;
  const cols = info.kids.length > 36 ? 4 : 3, colW = (R - L) / cols, lineH = 0.52 * PX;
  const perCol = Math.ceil(info.kids.length / cols);
  const maxRows = Math.floor((H - 1.6 * PX - y) / lineH);
  x.font = `400 ${0.38 * PX}px ${FONT}`;
  info.kids.forEach((k, i) => {
    const col = Math.floor(i / perCol), row = i % perCol;
    if (row >= maxRows) return;
    const cx = R - col * colW;
    x.fillStyle = '#111827';
    x.fillText(`${i + 1}. ${k.name || 'ללא שם'}`, cx, y + row * lineH);
    x.fillStyle = '#9ca3af'; x.textAlign = 'left';
    x.fillText(`עמ׳ ${k.page}`, cx - colW + 0.5 * PX, y + row * lineH);
    x.textAlign = 'right';
  });
  if (perCol > maxRows) { x.fillStyle = '#b45309'; x.fillText(`+ עוד ${info.kids.length - maxRows * cols} ילדים בקובץ`, R, H - 1.9 * PX); }

  x.fillStyle = '#9ca3af'; x.font = `400 ${0.32 * PX}px ${FONT}`; x.textAlign = 'center';
  x.fillText('נוצר באפליקציית גבע ציוד לגן • כל ילד מופיע בעמוד המצוין ליד שמו', W / 2, H - 1.0 * PX);
  return c;
}
