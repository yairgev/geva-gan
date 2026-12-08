// Templates: built-in designs, user-saved templates and templates made from uploaded artwork.
import { ART, STICKERS } from './art.js';
import { addAssetFromBlob, getAsset, dbPut, dbAll, dbDel, assets } from './db.js';
import { state, imageLayer, textLayer, replaceDoc } from './state.js';
import { fitText, thumbnail, fxColor } from './render.js';
import { uid, createCanvas } from './util.js';
import { makeHead } from './faces.js';
import { removeBg } from './bg.js';

// Built-in templates are defined on a 19×24 cm board and scaled to the current print area.
const B = { w: 19, h: 24 };
const T = (props) => ({ kind: 'text', props });
const S = (key, x, y, w, h, extra = {}) => ({ kind: 'svg', key, x, y, w, h, ...extra });
const SLOT = (x, y, w, h, extra = {}) => ({ kind: 'slot', x, y, w, h, ...extra });

export const BUILTIN = [
  {
    id: 'hero', name: 'סופר גיבור', emoji: '🦸', layers: [
      S('burst', 9.5, 12, 18.5, 18.5),
      SLOT(9.5, 13.2, 12.5, 15.5, { hint: 'גוף מלא, מומלץ להסיר רקע' }),
      T({ text: 'סופר {שם}', font: 'Secular One', weight: 400, size: 2.6, color: '#ffe14d', color2: '#ff8c00', strokeColor: '#1d1d1d', strokeW: 0.22, curve: 22, x: 9.5, y: 2.5, shadow: true }),
      T({ text: 'כוח העל שלי: חיוכים!', font: 'Rubik', weight: 900, size: 1.15, color: '#ffffff', strokeColor: '#1d1d1d', strokeW: 0.16, x: 9.5, y: 22.6 }),
    ],
  },
  {
    id: 'bday', name: 'יום הולדת', emoji: '🎂', layers: [
      S('confetti', 9.5, 12, 19, 24),
      S('balloons', 3.1, 8.5, 5.2, 10.4, { rot: -8 }),
      S('balloons', 15.9, 8.5, 5.2, 10.4, { rot: 8, flipX: true }),
      T({ text: '{גיל}', font: 'Fredoka', weight: 700, size: 13, color: '#ffb3d1', color2: '#b9a6ff', strokeColor: '#ffffff', strokeW: 0.3, x: 9.5, y: 11, name: 'מספר גדול' }),
      SLOT(9.5, 13.2, 11.5, 14, { hint: 'מומלץ להסיר רקע' }),
      T({ text: 'מזל טוב!', font: 'Secular One', weight: 400, size: 2.3, color: '#ff4d8d', color2: '#ff2f73', strokeColor: '#ffffff', strokeW: 0.2, curve: 20, x: 9.5, y: 2.3, shadow: true }),
      T({ text: '{שם} חוגג {גיל}', font: 'Rubik', weight: 900, size: 1.5, color: '#6c4dff', strokeColor: '#ffffff', strokeW: 0.16, x: 9.5, y: 22.4 }),
    ],
  },
  {
    id: 'astro', name: 'אסטרונאוט', emoji: '🚀', layers: [
      S('space', 9.5, 10.8, 16.5, 16.5),
      SLOT(9.5, 10.8, 8.8, 8.8, { mask: 'circle', face: true, hint: 'פנים / ראש' }),
      S('helmet', 9.5, 10.8, 10.8, 10.8),
      T({ text: 'חוקר החלל', font: 'Secular One', weight: 400, size: 2.1, color: '#ffffff', color2: '#9bd1ff', strokeColor: '#1b1f3b', strokeW: 0.2, curve: -38, x: 9.5, y: 20.6, shadow: true }),
      T({ text: '{שם}', font: 'Rubik', weight: 900, size: 1.3, color: '#6c4dff', strokeColor: '#ffffff', strokeW: 0.12, x: 9.5, y: 23 }),
    ],
  },
  {
    id: 'soccer', name: 'כוכב כדורגל', emoji: '⚽', layers: [
      S('pitch', 9.5, 11.5, 17, 17),
      T({ text: '10', font: 'Fredoka', weight: 700, size: 10, color: '#ffffff', x: 9.5, y: 10.2, opacity: 0.35, name: 'מספר חולצה' }),
      SLOT(9.5, 12.6, 12, 15, { hint: 'גוף מלא, מומלץ להסיר רקע' }),
      S('ball', 15.2, 18.3, 4, 4),
      T({ text: 'כוכב הכדורגל', font: 'Secular One', weight: 400, size: 2, color: '#ffe14d', color2: '#ffb300', strokeColor: '#0b3d1e', strokeW: 0.2, curve: 22, x: 9.5, y: 2.3, shadow: true }),
      T({ text: '{שם} 10', font: 'Rubik', weight: 900, size: 1.7, color: '#ffffff', strokeColor: '#0b3d1e', strokeW: 0.2, x: 9.5, y: 22.4 }),
    ],
  },
  {
    id: 'king', name: 'מלך / מלכה', emoji: '👑', layers: [
      S('sparkles', 9.5, 12, 19, 24),
      SLOT(9.5, 12.4, 9.6, 9.6, { mask: 'circle', face: true, stroke: 0.35, strokeColor: '#f6c33b', hint: 'פנים / ראש' }),
      S('crown', 9.6, 6.2, 7.8, 5.5, { rot: -9 }),
      T({ text: 'המלך של הבית', font: 'Suez One', weight: 400, size: 1.9, color: '#ffe08a', color2: '#c9961a', strokeColor: '#3a2a00', strokeW: 0.15, curve: -30, x: 9.5, y: 19.7, shadow: true }),
      T({ text: '{שם}', font: 'Secular One', weight: 400, size: 1.5, color: '#3a2a00', x: 9.5, y: 22.4 }),
    ],
  },
  {
    id: 'polaroid', name: 'פולארויד', emoji: '📸', layers: [
      S('polaroid', 9.5, 11, 16.2, 19.2, { rot: -4 }),
      SLOT(9.402, 9.603, 13.2, 13.4, { rot: -4, fit: 'cover', hint: 'כל תמונה, בלי צורך בהסרת רקע' }),
      S('tape', 9.7, 2.6, 5, 1.3, { rot: 3 }),
      T({ text: 'הרגעים הכי יפים ♥', font: 'Amatic SC', weight: 700, size: 2, color: '#33334d', x: 10.0, y: 18.15, rot: -4 }),
    ],
  },
  {
    id: 'sunset', name: 'שקיעה רטרו', emoji: '🌴', layers: [
      S('sunset', 9.5, 10.2, 18.6, 15.5),
      SLOT(9.5, 12.2, 11.5, 14.5, { hint: 'גוף מלא, מומלץ להסיר רקע' }),
      T({ text: 'קיץ 2026', font: 'Secular One', weight: 400, size: 2.4, color: '#ff6b9d', color2: '#ffc46b', strokeColor: '#2d1b4e', strokeW: 0.2, x: 9.5, y: 21.6, shadow: true }),
    ],
  },
  {
    id: 'love', name: 'באהבה', emoji: '💗', layers: [
      S('hearts', 9.5, 12, 19, 24),
      S('heartBg', 9.5, 11, 16.5, 15.5),
      SLOT(9.5, 11.3, 13.2, 12.2, { mask: 'heart', hint: 'כל תמונה' }),
      T({ text: 'הכי אוהבים אותך', font: 'Suez One', weight: 400, size: 1.7, color: '#e63973', strokeColor: '#ffffff', strokeW: 0.14, x: 9.5, y: 21, shadow: false }),
      T({ text: '{שם}', font: 'Amatic SC', weight: 700, size: 2.2, color: '#6c4dff', x: 9.5, y: 22.9 }),
    ],
  },
  {
    id: 'frame', name: 'מסגרת צבעונית', emoji: '🖼️', layers: [
      S('frameRounded', 9.5, 12, 19, 24),
      SLOT(9.5, 11, 15, 17, { mask: 'rounded', hint: 'כל תמונה' }),
      T({ text: '{שם}', font: 'Secular One', weight: 400, size: 2.2, color: '#6c4dff', color2: '#ff4d8d', x: 9.5, y: 21.6 }),
    ],
  },
  {
    id: 'sticker', name: 'מדבקה עם קו לבן', emoji: '✂️', layers: [
      SLOT(9.5, 11.2, 16, 19, { stroke: 0.45, strokeColor: '#ffffff', shadow: true, hint: 'חובה להסיר רקע' }),
      T({ text: '{שם}', font: 'Secular One', weight: 400, size: 2.4, color: '#ff4d8d', strokeColor: '#ffffff', strokeW: 0.25, x: 9.5, y: 22, shadow: true }),
    ],
  },
  ...[['ilGirl', 'bodyGirlIL', 'בת ישראל', '🇮🇱'], ['ilBoy', 'bodyBoyIL', 'בן ישראל', '🇮🇱']].map(([id, body, title, emoji]) => ({
    id, name: title + ' – יום העצמאות', emoji, head: true, layers: [
      S('ilBg', 9.5, 12, 19, 24),
      S(body, 9.5, 15.6, 11.04, 12.42, { skin: true }),
      SLOT(9.5, 7.6, 7.75, 7.13, { head: true, fit: 'contain', hint: 'תמונה אמיתית של הילד – הראש ייגזר לבד' }),
      T({ text: title, font: 'Secular One', weight: 400, size: 2.8, color: '#ffffff', color2: '#dbeafe', strokeColor: '#0038b8', strokeW: 0.26, curve: 18, x: 9.5, y: 2.0, shadow: true }),
      T({ text: '{שם} • חג עצמאות שמח', font: 'Rubik', weight: 900, size: 1.15, color: '#ffffff', strokeColor: '#0038b8', strokeW: 0.14, x: 9.5, y: 22.9 }),
    ],
  })),
  {
    id: 'ilFrame', name: 'יום העצמאות – מסגרת', emoji: '🎆', layers: [
      S('ilBg', 9.5, 12, 19, 24),
      SLOT(9.5, 10.6, 11.2, 11.2, { mask: 'circle', face: true, hint: 'פנים / ראש' }),
      S('ilRing', 9.5, 10.6, 14, 14),
      S('flagIL', 3.4, 19.2, 5, 5, { rot: -14 }),
      S('flagIL', 15.6, 19.2, 5, 5, { rot: 14, flipX: true }),
      T({ text: 'יום העצמאות שמח', font: 'Secular One', weight: 400, size: 2.1, color: '#0038b8', color2: '#2563eb', strokeColor: '#ffffff', strokeW: 0.22, curve: 22, x: 9.5, y: 2.1, shadow: true }),
      T({ text: '{שם}', font: 'Secular One', weight: 400, size: 1.7, color: '#ffffff', strokeColor: '#0038b8', strokeW: 0.18, x: 9.5, y: 22.6 }),
    ],
  },
  ...[
    ['hbHero', 'bodyHero', 'ראש על גיבור-על', '🦹', 'סופר {שם}', '#ffe14d', '#e11d48'],
    ['hbSoccer', 'bodySoccer', 'ראש על כדורגלן', '🥅', '{שם} – כוכב הכדורגל', '#ffffff', '#15803d'],
    ['hbPrincess', 'bodyPrincess', 'ראש על נסיכה', '👸', 'הנסיכה {שם}', '#ffd1ec', '#db2777'],
    ['hbAstro', 'bodyAstro', 'ראש על אסטרונאוט', '🧑‍🚀', 'האסטרונאוט {שם}', '#ffffff', '#1e3a8a'],
  ].map(([id, body, name, emoji, title, c1, c2]) => ({
    id, name, emoji, head: true, layers: [
      ...(body === 'bodyAstro' ? [S('space', 9.5, 12, 19, 19)] : body === 'bodyPrincess' ? [S('sparkles', 9.5, 12, 19, 24)] : body === 'bodyHero' ? [S('burst', 9.5, 13, 19, 19)] : [S('pitch', 9.5, 13, 18, 18)]),
      S(body, 9.5, 15.3, 9, 13.5, { skin: true }),
      SLOT(9.5, 6.6, 8.4, 7.75, { head: true, fit: 'contain', hint: 'תמונה עם פנים – הראש ייגזר אוטומטית' }),
      ...(body === 'bodyPrincess' ? [S('crown', 9.5, 2.5, 4.6, 3.2)] : []),
      T({ text: title, font: 'Secular One', weight: 400, size: 1.7, color: c1, strokeColor: c2, strokeW: 0.18, x: 9.5, y: 23, shadow: true }),
    ],
  })),
  { id: 'blank', name: 'ריק – רק תמונה', emoji: '⬜', layers: [SLOT(9.5, 12, 17, 21.5)] },
];

const artSize = { ilBg: (s) => [s.w, s.h], confetti: (s) => [s.w, s.h], sparkles: (s) => [s.w, s.h], hearts: (s) => [s.w, s.h], frameRounded: (s) => [s.w, s.h] };

async function svgAsset(key, s, skin) {
  const dims = artSize[key] ? artSize[key](s) : [s.w, s.h];
  const id = 'art_' + key + '_' + dims.map(v => Math.round(v * 10)).join('x') + (skin ? '_' + skin.slice(1) : '');
  const have = await getAsset(id);
  if (have) return have;
  const svg = ART[key](...dims, ...(skin ? [skin] : []));
  return addAssetFromBlob(new Blob([svg], { type: 'image/svg+xml' }), { id });
}

export async function stickerAsset(key) {
  const id = 'stk_' + key;
  const have = await getAsset(id);
  if (have) return have;
  const def = STICKERS.find(s => s[0] === key);
  return addAssetFromBlob(new Blob([def[2]()], { type: 'image/svg+xml' }), { id });
}

function fitBox(srcW, srcH, d = state.doc) {
  const k = Math.min(d.w / srcW, d.h / srcH);
  return { k, ox: (d.w - srcW * k) / 2, oy: (d.h - srcH * k) / 2 };
}

function currentPhotos() {
  return state.doc.layers
    .filter(l => l.type === 'image' && l.userPhoto && l.assetId)
    .map(l => ({ assetId: l.assetId, origAssetId: l.origAssetId, fx: l.fx }));
}

export async function buildBuiltin(tpl, photos = currentPhotos(), d = state.doc) {
  const { k, ox, oy } = fitBox(B.w, B.h, d);
  const layers = [];
  for (const s of tpl.layers) {
    const geo = { x: ox + s.x * k, y: oy + s.y * k, w: s.w * k, h: s.h * k, rot: s.rot || 0 };
    if (s.kind === 'svg') {
      const a = await svgAsset(s.key, s);
      layers.push(imageLayer({ name: artName(s.key), assetId: a.id, ...geo, flipX: !!s.flipX, ...(s.skin ? { art: { key: s.key, w: s.w, h: s.h, skin: true } } : {}) }));
    } else if (s.kind === 'slot') {
      const ph = photos.shift();
      layers.push(imageLayer({
        name: s.head ? 'הראש' : 'התמונה שלך', head: !!s.head, slot: true, userPhoto: true, mask: s.mask || 'none', hint: s.hint || '',
        fit: s.fit || ((s.mask || 'none') === 'none' ? 'contain' : 'cover'), face: !!s.face,
        stroke: { w: (s.stroke || 0) * k, color: s.strokeColor || '#ffffff' }, shadow: !!s.shadow, ...geo,
        assetId: ph?.assetId || null, origAssetId: ph?.origAssetId || null, ...(ph?.fx ? { fx: ph.fx } : {}),
      }));
    } else if (s.kind === 'text') {
      const p = s.props;
      const t = textLayer({ ...p, name: p.name || 'טקסט: ' + p.text.slice(0, 14), size: p.size * k, strokeW: (p.strokeW || 0) * k, x: ox + p.x * k, y: oy + p.y * k, rot: p.rot || 0 });
      fitText(t, d.vars);
      layers.push(t);
    }
  }
  return layers;
}

const ART_NAMES = { ilBg: 'רקע יום העצמאות', flagIL: 'דגל ישראל', ilRing: 'מסגרת כחול-לבן', bodyGirlIL: 'גוף בת ישראל', bodyBoyIL: 'גוף בן ישראל', bodyHero: 'גוף גיבור', bodySoccer: 'גוף כדורגלן', bodyPrincess: 'גוף נסיכה', bodyAstro: 'גוף אסטרונאוט', burst: 'רקע פיצוץ קומיקס', confetti: 'קונפטי', balloons: 'בלונים', space: 'חלל', helmet: 'קסדה', pitch: 'מגרש', ball: 'כדור', crown: 'כתר', sparkles: 'נצנצים', polaroid: 'מסגרת פולארויד', tape: 'סלוטייפ', sunset: 'שקיעה', heartBg: 'לב', hearts: 'לבבות', frameRounded: 'מסגרת' };
const artName = k => ART_NAMES[k] || k;

// Turn the photo in layer l into a cut-out head, and recolour skin-toned bodies in the doc.
export async function headify(doc, l, { onStatus, ai = true } = {}) {
  const srcId = l.headSrc && l.assetId === l.headAsset ? l.headSrc : l.assetId;
  const src = await getAsset(srcId);
  if (!src) return false;
  const { asset, skin } = await makeHead(src, { removeBg: ai ? removeBg : null, onStatus });
  Object.assign(l, { assetId: asset.id, headAsset: asset.id, headSrc: src.id, origAssetId: null, fit: 'contain', crop: { z: 1, x: 0, y: 0 }, mask: 'none' });
  await recolorSkin(doc, fxColor(skin, l.fx));
  return true;
}
export async function recolorSkin(doc, skin) {
  for (const b of doc.layers) if (b.art?.skin) { const a = await svgAsset(b.art.key, b.art, skin); b.assetId = a.id; b.art.color = skin; }
}

export async function applyBuiltin(tpl) {
  const layers = await buildBuiltin(tpl);
  const doc = { ...state.doc, layers };
  replaceDoc(doc);
}

// ---------- user templates ----------
export async function listUserTemplates() {
  try { return (await dbAll('templates')).sort((a, b) => b.created - a.created); } catch { return []; }
}

export async function saveAsTemplate(name, slotify = true) {
  const d = JSON.parse(JSON.stringify(state.doc));
  const thumb = thumbnail(d, 380).toDataURL('image/png');
  if (slotify) for (const l of d.layers) if (l.type === 'image' && l.userPhoto) { l.assetId = null; l.origAssetId = null; l.slot = true; l.crop = { z: 1, x: 0, y: 0 }; }
  const t = { id: uid(), name, doc: d, thumb, created: Date.now() };
  await dbPut('templates', t.id, t);
  return t;
}
export const deleteUserTemplate = id => dbDel('templates', id);

export async function applyUserTemplate(t) {
  const photos = currentPhotos();
  const src = JSON.parse(JSON.stringify(t.doc));
  const { k, ox, oy } = fitBox(src.w, src.h);
  for (const l of src.layers) {
    l.id = uid();
    l.x = ox + l.x * k; l.y = oy + l.y * k; l.w *= k; l.h *= k;
    if (l.type === 'text') { l.size *= k; l.strokeW = (l.strokeW || 0) * k; }
    if (l.stroke) l.stroke.w *= k;
    if (l.type === 'image' && l.slot && !l.assetId) {
      const ph = photos.shift();
      if (ph) { l.assetId = ph.assetId; l.origAssetId = ph.origAssetId; }
    }
  }
  await Promise.all(src.layers.flatMap(l => [getAsset(l.assetId), getAsset(l.maskAssetId)]));
  replaceDoc({ ...state.doc, bg: src.bg ?? state.doc.bg, layers: src.layers });
}

// Find the transparent "window" in an uploaded frame (flood fill from the centre)
function findWindow(asset) {
  const S = 220, k = S / Math.max(asset.w, asset.h);
  const w = Math.max(1, Math.round(asset.w * k)), hh = Math.max(1, Math.round(asset.h * k));
  const c = createCanvas(w, hh), x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(asset.img, 0, 0, w, hh);
  const d = x.getImageData(0, 0, w, hh).data;
  const transparent = i => d[i * 4 + 3] < 40;
  let start = Math.floor(hh / 2) * w + Math.floor(w / 2);
  if (!transparent(start)) {
    // search a small neighbourhood
    let found = -1;
    for (let r = 1; r < Math.min(w, hh) / 4 && found < 0; r++)
      for (let dy = -r; dy <= r && found < 0; dy++)
        for (let dx = -r; dx <= r; dx++) {
          const px = Math.floor(w / 2) + dx, py = Math.floor(hh / 2) + dy;
          if (px >= 0 && py >= 0 && px < w && py < hh && transparent(py * w + px)) { found = py * w + px; break; }
        }
    if (found < 0) return null;
    start = found;
  }
  const seen = new Uint8Array(w * hh), st = [start];
  let minX = w, minY = hh, maxX = 0, maxY = 0, n = 0, touchesEdge = false;
  seen[start] = 1;
  while (st.length) {
    const i = st.pop(), px = i % w, py = (i / w) | 0; n++;
    if (px < minX) minX = px; if (px > maxX) maxX = px; if (py < minY) minY = py; if (py > maxY) maxY = py;
    if (px === 0 || py === 0 || px === w - 1 || py === hh - 1) touchesEdge = true;
    for (const j of [i - 1, i + 1, i - w, i + w]) {
      if (j < 0 || j >= w * hh || seen[j]) continue;
      if ((j === i - 1 && px === 0) || (j === i + 1 && px === w - 1)) continue;
      if (transparent(j)) { seen[j] = 1; st.push(j); }
    }
  }
  if (touchesEdge || n < 30) return null;
  return { x: (minX + maxX + 1) / 2 / w, y: (minY + maxY + 1) / 2 / hh, w: (maxX - minX + 1) / w, h: (maxY - minY + 1) / hh };
}

// role: 'frame' (artwork on top, photo shows through transparent window) | 'bg' (artwork behind photo)
export async function templateFromArtwork(blob, role, name) {
  const a = await addAssetFromBlob(blob);
  const d = state.doc;
  const k = Math.min(d.w / a.w, d.h / a.h);
  const aw = a.w * k, ah = a.h * k, ax = d.w / 2, ay = d.h / 2;
  const art = imageLayer({ name: name || (role === 'frame' ? 'מסגרת' : 'רקע'), assetId: a.id, x: ax, y: ay, w: aw, h: ah });
  let slotGeo = { x: ax, y: ay, w: aw * 0.6, h: ah * 0.6 };
  let mask = 'none', found = false;
  if (role === 'frame') {
    const win = findWindow(a);
    if (win) {
      found = true;
      const m = 1.04; // slight overlap so no gap shows
      slotGeo = { x: ax - aw / 2 + win.x * aw, y: ay - ah / 2 + win.y * ah, w: win.w * aw * m, h: win.h * ah * m };
    }
  }
  const photos = currentPhotos();
  const ph = photos.shift();
  const slot = imageLayer({ name: 'התמונה שלך', slot: true, userPhoto: true, mask, ...slotGeo, assetId: ph?.assetId || null, origAssetId: ph?.origAssetId || null });
  const layers = role === 'frame' ? [slot, art] : [art, slot];
  replaceDoc({ ...d, layers });
  return { found };
}

export { assets };
