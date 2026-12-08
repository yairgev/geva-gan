// Side panels: tool tabs (photos, templates, text, stickers, guide), properties, layers
import { $, h, fmt, round, toast, svgUrl, clamp } from './util.js';
import { state, selected, select, commit, emit, SIZE_PRESETS, textLayer, findLayer } from './state.js';
import { MASKS, maskIconSVG, layerDPI, fitText, fontStr, thumbnail, hasFx } from './render.js';
import { slider, colorRow, selectRow, checkRow, seg } from './ui.js';
import { assets, dbAll, dbDel, getAsset } from './db.js';
import { BUILTIN, buildBuiltin, applyBuiltin, listUserTemplates, applyUserTemplate, deleteUserTemplate } from './templates.js';
import { STICKERS } from './art.js';
import { autoEditOn, setAutoEdit } from './autoedit.js';
import { listStudioTemplates, loadStudioTemplate, isOwner, publishTemplate, unpublishTemplate, deploy } from './updates.js';
import { draw } from './stage.js';

let A = {}; // actions supplied by main
let tab = 'photos';

export const FONTS = [
  ['Rubik', 'רוביק', 900], ['Heebo', 'היבו', 900], ['Secular One', 'סקולר', 400], ['Suez One', 'סואץ', 400],
  ['Varela Round', 'ורלה עגול', 400], ['Amatic SC', 'אמטיק – כתב יד', 700], ['Karantina', 'קרנטינה', 700],
  ['Frank Ruhl Libre', 'פרנק רוהל', 900], ['Bellefair', 'בלפייר', 400], ['Fredoka', 'Fredoka (אנגלית/מספרים)', 700],
];

export const TEXT_PRESETS = [
  { label: 'כותרת קומיקס', p: { text: 'סופר {שם}', font: 'Secular One', weight: 400, size: 2.4, color: '#ffe14d', color2: '#ff8c00', strokeColor: '#1d1d1d', strokeW: 0.22, curve: 20, shadow: true } },
  { label: 'שם בקשת', p: { text: '{שם}', font: 'Rubik', weight: 900, size: 2.6, color: '#ff4d8d', color2: '#6c4dff', strokeColor: '#ffffff', strokeW: 0.2, curve: 30 } },
  { label: 'כתב יד', p: { text: 'אני אוהב אותך', font: 'Amatic SC', weight: 700, size: 2.2, color: '#33334d' } },
  { label: 'אלגנטי זהב', p: { text: '{שם}', font: 'Frank Ruhl Libre', weight: 900, size: 2.2, color: '#ffe08a', color2: '#b8860b', strokeColor: '#3a2a00', strokeW: 0.08 } },
  { label: 'עגול וחמוד', p: { text: 'בן {גיל}!', font: 'Varela Round', weight: 400, size: 2, color: '#19c2a0', strokeColor: '#ffffff', strokeW: 0.22, shadow: true } },
  { label: 'מספר ענק', p: { text: '{גיל}', font: 'Fredoka', weight: 700, size: 8, color: '#6c4dff', color2: '#ff4d8d', strokeColor: '#ffffff', strokeW: 0.3 } },
  { label: 'כותרת צרה', p: { text: 'הצוות הכי טוב', font: 'Karantina', weight: 700, size: 3, color: '#1d2033' } },
  { label: 'טקסט רגיל', p: { text: 'טקסט חופשי', font: 'Heebo', weight: 700, size: 1.4, color: '#1d2033' } },
];

export function initPanels(actions) {
  A = actions;
  $('#toolTabs').addEventListener('click', e => {
    const b = e.target.closest('button[data-tab]');
    if (b) showTab(b.dataset.tab);
  });
  showTab('photos');
}

export function showTab(t) {
  tab = t;
  document.querySelectorAll('#toolTabs button').forEach(b => b.classList.toggle('active', b.dataset.tab === t));
  renderTools();
}

export async function renderTools() {
  const body = $('#toolBody');
  const fn = { photos: photosTab, templates: templatesTab, text: textTab, stickers: stickersTab, guide: guideTab }[tab];
  body.replaceChildren(...[].concat(await fn()).flat(Infinity).filter(Boolean));
}

// ---------- photos ----------
async function photosTab() {
  const lib = (await dbAll('library').catch(() => [])).filter(x => x.kind === 'photo').sort((a, b) => b.created - a.created);
  const grid = h('div', { class: 'grid g3' });
  for (const it of lib.slice(0, 60)) {
    const tile = h('div', { class: 'tile', title: 'הוסף לעיצוב' });
    const img = h('img', { alt: '' });
    getAsset(it.assetId).then(a => { if (a) img.src = a.url; else tile.remove(); });
    tile.append(img, h('button', { class: 'tile-del', title: 'מחק מהרשימה', onclick: async e => { e.stopPropagation(); await dbDel('library', it.id); renderTools(); } }, '✕'));
    tile.addEventListener('click', async () => { const a = await getAsset(it.assetId); if (a) A.placePhoto(a); });
    grid.append(tile);
  }
  return [
    h('h3', {}, 'התמונה של הילד'),
    h('div', { class: 'dropzone', onclick: () => A.pickPhotos() },
      h('div', { class: 'dz-icon' }, '📷'), h('b', {}, 'העלו תמונה'),
      h('div', { class: 'hint' }, 'או גררו לכאן / לאזור העיצוב, או הדביקו (⌘V)'), h('div', { class: 'hint', style: { marginTop: '4px', color: 'var(--accent)' } }, '💡 בוחרים כמה תמונות בבת אחת? כל ילד מקבל את העיצוב הזה')),
    h('div', { class: 'callout', style: { marginTop: '10px', background: '#f1ecff' } },
      checkRow('🪄 עריכה אוטומטית מלאה', autoEditOn(), v => { setAutoEdit(v); toast(v ? 'מעכשיו כל תמונה נערכת לבד' : 'עריכה אוטומטית כבויה', 'info'); }),
      h('div', { class: 'hint' }, 'מכניסים תמונה אמיתית של הילד – והאפליקציה לבד: משפרת אור וצבעים, מסירה רקע כשצריך, גוזרת ראש לדמויות וממרכזת את הפנים במסגרת.')),
    h('div', { class: 'callout', style: { marginTop: '12px' } },
      h('b', {}, '📸 טיפים לתמונה מושלמת'),
      h('ul', { style: { margin: '6px 0 0', paddingRight: '18px' } },
        h('li', {}, 'תמונה חדה ובאור טוב (יום, ליד חלון).'),
        h('li', {}, 'רקע פשוט ונקי = הסרת רקע מושלמת.'),
        h('li', {}, 'לראש בלבד: צלמו מקרוב, ובעורך השתמשו ב"חיתוך" או בצורת עיגול.'),
        h('li', {}, 'גוף מלא: צלמו מגובה המותניים של הילד, כשכל הגוף בפריים.'),
        h('li', {}, 'הקובץ המקורי מהטלפון (לא צילום מסך / וואטסאפ דחוס).'))),
    lib.length ? h('h4', {}, 'תמונות קודמות') : null,
    grid,
  ];
}

// ---------- templates ----------
const tplThumbs = new Map();
export async function builtinThumb(tpl) {
  if (tplThumbs.has(tpl.id)) return tplThumbs.get(tpl.id);
  const doc = { w: 19, h: 24, bg: null, vars: state.doc.vars, layers: [] };
  doc.layers = await buildBuiltin(tpl, [], doc);
  const url = thumbnail(doc, 300).toDataURL('image/png');
  tplThumbs.set(tpl.id, url);
  return url;
}
export const clearTplThumbs = () => tplThumbs.clear();

function varsCard() {
  const d = state.doc;
  const mk = (key, label, ph) => {
    const i = h('input', { type: 'text', value: d.vars?.[key] || '', placeholder: ph });
    i.addEventListener('input', () => { state.doc.vars[key] = i.value; refitTexts(); draw(); });
    i.addEventListener('change', () => { commit(); tplThumbs.clear(); if (tab === 'templates') renderTools(); });
    return h('label', {}, h('b', {}, label), i);
  };
  return h('div', { class: 'card' },
    h('div', { style: { fontWeight: 700, fontSize: '13.5px', marginBottom: '8px' } }, '✏️ התאמה אישית'),
    h('div', { class: 'pair' }, mk('name', 'שם', 'נועם'), mk('age', 'גיל', '5')),
    h('div', { class: 'hint' }, 'השם והגיל נכנסים אוטומטית לכל הטקסטים בתבנית (במקום {שם} ו-{גיל}).'));
}
export function refitTexts() {
  for (const l of state.doc.layers) if (l.type === 'text') fitText(l, state.doc.vars);
}

async function templatesTab() {
  const grid = h('div', { class: 'grid' });
  for (const t of BUILTIN) {
    const img = h('img', { alt: t.name });
    builtinThumb(t).then(u => (img.src = u));
    grid.append(h('button', { class: 'tile tpl', onclick: () => A.applyTemplate(() => applyBuiltin(t)) }, img, h('div', { class: 'tile-name' }, `${t.emoji} ${t.name}`)));
  }
  const [mine, studio, owner] = await Promise.all([listUserTemplates(), listStudioTemplates(), isOwner()]);
  const studioIds = new Set(studio.map(t => t.id));
  const studioGrid = h('div', { class: 'grid' });
  for (const t of studio) {
    studioGrid.append(h('div', { class: 'tile tpl', onclick: () => A.applyTemplate(async () => applyUserTemplate(await loadStudioTemplate(t))) },
      h('img', { src: 'templates/' + t.thumb, alt: t.name }), h('div', { class: 'tile-name' }, '⭐ ' + t.name),
      owner ? h('button', { class: 'tile-del', title: 'הסרה מהסטודיו', onclick: async e => { e.stopPropagation(); if (await A.confirm('הסרה מהסטודיו', `להסיר את "${t.name}" מהעיצובים של הסטודיו? (ייעלם לגננות אחרי העלאת עדכון)`)) { await unpublishTemplate(t.id); renderTools(); } } }, '✕') : null));
  }
  const mineGrid = h('div', { class: 'grid' });
  for (const t of mine) {
    mineGrid.append(h('div', { class: 'tile tpl', onclick: () => A.applyTemplate(() => applyUserTemplate(t)) },
      h('img', { src: t.thumb, alt: t.name }), h('div', { class: 'tile-name' }, t.name),
      owner ? h('button', { class: 'btn sm', style: { position: 'absolute', bottom: '30px', insetInline: '6px', fontSize: '11px', padding: '3px' }, onclick: async e => {
        e.stopPropagation();
        try { await publishTemplate(t); toast(`"${t.name}" נוסף לעיצובים של הסטודיו ✓ עכשיו "🚀 העלאת עדכון" כדי שיגיע לגננות`, 'ok', { ms: 8000 }); renderTools(); }
        catch (err) { toast('שגיאה: ' + err.message, 'bad'); }
      } }, studioIds.has(t.id) ? '🔄 עדכן בסטודיו' : '⭐ הוסף לסטודיו') : null,
      h('button', { class: 'tile-del', title: 'מחיקת תבנית', onclick: async e => { e.stopPropagation(); if (await A.confirm('מחיקת תבנית', `למחוק את "${t.name}"?`)) { await deleteUserTemplate(t.id); renderTools(); } } }, '✕')));
  }
  const deployBtn = owner ? h('button', { class: 'btn primary', style: { width: '100%', marginTop: '10px' }, onclick: async () => {
    if (!(await A.confirm('העלאת עדכון', 'להעלות את הגרסה הנוכחית של הסטודיו (כולל העיצובים המסומנים ⭐) לאתר? כל הגננות יקבלו אותה תוך כמה דקות.', 'העלה'))) return;
    const tt = toast('מעלה עדכון...', 'info', { ms: 120000 });
    try { const r = await deploy(); tt.remove(); toast(r.message || 'העדכון עלה ✓', 'ok', { ms: 9000 }); }
    catch (err) { tt.remove(); toast('ההעלאה נכשלה: ' + err.message, 'bad', { ms: 12000 }); }
  } }, '🚀 העלאת עדכון לגננות') : null;
  return [
    h('h3', {}, 'תבניות'),
    h('div', { class: 'dropzone', onclick: () => A.uploadArtwork() },
      h('div', { class: 'dz-icon' }, '🧩'), h('b', {}, 'ייבוא תבנית עריכה'),
      h('div', { class: 'hint' }, 'PSD (פוטושופ) • PDF • PNG / JPG מ-Canva או מכל אתר')),
    h('div', { style: { height: '10px' } }),
    varsCard(),
    h('div', { class: 'hint', style: { marginBottom: '10px' } }, 'בחירת תבנית שומרת את התמונה שכבר העליתם ומכניסה אותה למקום המתאים.'),
    studio.length ? [h('h4', {}, '⭐ עיצובים של הסטודיו'), studioGrid] : null,
    h('h4', {}, studio.length ? 'כל העיצובים' : 'עיצובים מוכנים'),
    grid,
    h('h4', {}, 'התבניות שלי'),
    h('div', { class: 'btn-row', style: { marginBottom: '10px' } },
      h('button', { class: 'btn sm', onclick: () => A.saveTemplate() }, '💾 שמור עיצוב כתבנית'),
    ),
    mine.length ? mineGrid : h('div', { class: 'hint' }, 'עוד אין. ייבאו תבנית עריכה או שמרו עיצוב כתבנית.'),
    owner ? h('div', { class: 'callout', style: { marginTop: '14px' } }, h('b', {}, '🛠️ מצב בעלים (רק במחשב שלך)'),
      h('div', { class: 'hint' }, '"⭐ הוסף לסטודיו" על תבנית → היא תופיע לכל הגננות. בסוף – "העלאת עדכון".'), deployBtn) : null,
  ];
}

// ---------- text ----------
function textTab() {
  return [
    h('h3', {}, 'טקסט'),
    varsCard(),
    TEXT_PRESETS.map(tp => h('button', {
      class: 'text-preset',
      style: { fontFamily: `"${tp.p.font}"`, fontWeight: tp.p.weight, color: tp.p.color2 ? tp.p.color2 : tp.p.color, WebkitTextStroke: tp.p.strokeW ? `1px ${tp.p.strokeColor}` : '', background: tp.p.color === '#ffe14d' || tp.p.color === '#ffe08a' ? '#2b2d42' : '#fff' },
      onclick: () => A.addText(tp.p),
    }, tp.label)),
    h('div', { class: 'hint' }, 'טיפ: דאבל-קליק על טקסט בעיצוב כדי לערוך אותו. אפשר לכתוב {שם} ו-{גיל}.'),
  ];
}

// ---------- stickers ----------
async function stickersTab() {
  const grid = h('div', { class: 'grid g3' });
  for (const [key, name, fn] of STICKERS) grid.append(h('button', { class: 'tile', title: name, onclick: () => A.addSticker(key) }, h('img', { src: svgUrl(fn()), alt: name })));
  const lib = (await dbAll('library').catch(() => [])).filter(x => x.kind === 'clip').sort((a, b) => b.created - a.created);
  const mine = h('div', { class: 'grid g3' });
  for (const it of lib) {
    const img = h('img', { alt: '' });
    getAsset(it.assetId).then(a => a && (img.src = a.url));
    mine.append(h('div', { class: 'tile', onclick: async () => { const a = await getAsset(it.assetId); if (a) A.addClipart(a); } }, img,
      h('button', { class: 'tile-del', onclick: async e => { e.stopPropagation(); await dbDel('library', it.id); renderTools(); } }, '✕')));
  }
  return [
    h('h3', {}, 'מדבקות וקישוטים'), grid,
    h('h4', {}, 'הקישוטים שלי'),
    h('button', { class: 'btn big', onclick: () => A.uploadClipart() }, '⬆️ העלאת PNG / לוגו / ציור'),
    h('div', { style: { height: '8px' } }), mine,
  ];
}

function guideTab() {
  const k = (...a) => a.map(x => h('kbd', {}, x));
  return [
    h('button', { class: 'btn primary', style: { width: '100%', marginBottom: '10px' }, onclick: () => A.openWelcome() }, '👋 הסבר קצר מההתחלה'),
    h('h3', {}, 'איך זה עובד'),
    h('ol', { class: 'steps', style: { fontSize: '13.5px' } },
      h('li', {}, h('b', {}, 'בחרו תבנית'), ' (או התחילו ריק) ומלאו שם וגיל.'),
      h('li', {}, h('b', {}, 'העלו תמונה'), ' – היא נכנסת אוטומטית למקום של התמונה.'),
      h('li', {}, h('b', {}, 'הסירו רקע'), ' בלחיצה (AI) ותקנו במברשת אם צריך.'),
      h('li', {}, 'הזיזו, הגדילו, סובבו. Alt+גרירה מזיז את התמונה בתוך המסגרת.'),
      h('li', {}, h('b', {}, 'הדמיה על חולצה'), ' – בודקים צבע ומידה.'),
      h('li', {}, h('b', {}, 'הכנה להדפסה'), ' – בוחרים סוג נייר (מראה, קו חיתוך והוראות גיהוץ מגיעים אוטומטית).')),
    h('h4', {}, 'קיצורי מקלדת'),
    h('div', { class: 'hint', style: { lineHeight: 2 } },
      h('div', {}, k('⌘', 'Z'), ' ביטול  ', k('⇧', '⌘', 'Z'), ' חזרה'),
      h('div', {}, k('⌘', 'D'), ' שכפול  ', k('Delete'), ' מחיקה'),
      h('div', {}, k('←', '→', '↑', '↓'), ' הזזה (Shift = 1 ס״מ)'),
      h('div', {}, k('Shift'), ' בזמן סיבוב = קפיצות של 15°'),
      h('div', {}, k('Space'), '+גרירה / גלגלת = הזזת התצוגה'),
      h('div', {}, k('⌘'), '+גלגלת = זום'),
      h('div', {}, k('Alt'), '+גרירה על תמונה = הזזה בתוך המסגרת'),
      h('div', {}, k('⌘', 'S'), ' שמירת קובץ פרויקט')),
    h('h4', {}, 'איזה נייר לקנות?'),
    h('div', { class: 'card hint' },
      h('p', { style: { margin: '0 0 6px' } }, h('b', {}, 'חולצה לבנה/בהירה: '), 'נייר העברה "Light T-shirt transfer" (למדפסת דיו). מודפס במראה – האפליקציה עושה את זה לבד.'),
      h('p', { style: { margin: '0 0 6px' } }, h('b', {}, 'חולצה כהה/צבעונית: '), 'נייר "Dark T-shirt transfer". לא במראה, וגוזרים מסביב.'),
      h('p', { style: { margin: 0 } }, h('b', {}, 'הכי עמיד: '), 'שולחים קובץ PNG שקוף לבית דפוס DTF.')),
  ];
}

// ---------- properties ----------
const num = (v, d = 2) => round(v, d);
function pairNum(label, value, onSet, step = 0.1) {
  const i = h('input', { type: 'number', step, value: num(value) });
  i.addEventListener('change', () => { const v = parseFloat(i.value); if (!isNaN(v)) onSet(v); });
  return h('label', {}, h('b', {}, label), i);
}
const live = () => { draw(); emit('live'); };
const done = () => { commit(); draw(); };

export function renderProps() {
  const body = $('#propsBody');
  const l = selected();
  body.replaceChildren(...[].concat(l ? (l.type === 'text' ? textProps(l) : imageProps(l)) : docProps()).flat(Infinity).filter(Boolean));
}

function docProps() {
  const d = state.doc;
  const presetId = (SIZE_PRESETS.find(p => p.w === d.w && p.h === d.h) || {}).id || 'custom';
  const nameIn = h('input', { type: 'text', value: d.name });
  nameIn.addEventListener('change', () => { d.name = nameIn.value; commit(); });
  return [
    d.layers.length ? null : h('div', { class: 'callout' }, h('b', {}, '👋 ברוכים הבאים!'), h('div', {}, 'מתחילים בשני צעדים: בוחרים ', h('a', { href: '#', onclick: e => { e.preventDefault(); showTab('templates'); } }, 'תבנית'), ' ומעלים ', h('a', { href: '#', onclick: e => { e.preventDefault(); A.pickPhotos(); } }, 'תמונה'), '.')),
    h('h3', {}, 'הגדרות העיצוב'),
    h('label', { class: 'row' }, h('span', {}, 'שם'), nameIn),
    selectRow('אזור הדפסה', [...SIZE_PRESETS.map(p => [p.id, `${p.name} – ${p.w}×${p.h} ס״מ`]), ['custom', 'מותאם אישית']], presetId, v => {
      const p = SIZE_PRESETS.find(x => x.id === v);
      if (p) A.resizeDoc(p.w, p.h);
    }),
    h('div', { class: 'pair' },
      pairNum('רוחב', d.w, v => A.resizeDoc(clamp(v, 2, 60), d.h), 0.5),
      pairNum('גובה', d.h, v => A.resizeDoc(d.w, clamp(v, 2, 80)), 0.5)),
    h('div', { class: 'hint', style: { marginBottom: '12px' } }, 'בס״מ – זה הגודל האמיתי שיודפס על החולצה. רוב ניירות ההעברה הם A4 (עד 19×27 ס״מ).'),
    h('h4', {}, 'רקע'),
    seg([['none', 'שקוף (מומלץ)'], ['color', 'צבע מלא']], d.bg ? 'color' : 'none', v => { d.bg = v === 'color' ? '#ffffff' : null; done(); renderProps(); }),
    d.bg ? colorRow('צבע רקע', d.bg, v => { d.bg = v; live(); }, done) : null,
    h('div', { class: 'hint' }, 'רקע שקוף = רק הדמויות והטקסט מודפסים, והחולצה נראית מסביב.'),
    h('h4', {}, 'מה עכשיו?'),
    h('div', { class: 'btn-row', style: { marginBottom: '6px' } },
      h('button', { class: 'btn sm', onclick: () => A.addSlot() }, '➕ מקום לתמונה'),
      h('button', { class: 'btn sm', onclick: () => A.openBatch() }, '🏫 הפקה לכל הגן')),
    h('div', { class: 'btn-row' },
      h('button', { class: 'btn sm', onclick: () => A.pickPhotos() }, '📷 תמונה'),
      h('button', { class: 'btn sm', onclick: () => A.addText(TEXT_PRESETS[1].p) }, '🔤 טקסט'),
      h('button', { class: 'btn sm', onclick: () => showTab('templates') }, '🎨 תבנית')),
  ];
}

function header(l, icon) {
  const nameIn = h('input', { type: 'text', value: l.name, style: { fontWeight: 700 } });
  nameIn.addEventListener('change', () => { l.name = nameIn.value; done(); });
  return [
    h('div', { class: 'row', style: { marginBottom: '10px' } }, h('span', { style: { width: 'auto', fontSize: '18px' } }, icon), nameIn,
      h('button', { class: 'btn sm', title: l.locked ? 'שחרור נעילה' : 'נעילה', onclick: () => { l.locked = !l.locked; done(); renderProps(); } }, l.locked ? '🔒' : '🔓'),
      h('button', { class: 'btn sm danger', title: 'מחיקה', onclick: () => A.deleteSel() }, '🗑')),
  ];
}

function geometry(l) {
  const isImg = l.type === 'image';
  const ratio = l.w / l.h;
  return h('details', { class: 'sec', open: true }, h('summary', {}, 'מיקום וגודל'),
    h('div', { class: 'pair' },
      pairNum('X', l.x, v => { l.x = v; done(); }),
      pairNum('Y', l.y, v => { l.y = v; done(); })),
    isImg ? h('div', { class: 'pair' },
      pairNum('רוחב', l.w, v => { v = Math.max(0.2, v); if (l.fit !== 'free') l.h = v / ratio; l.stroke && (l.stroke.w *= v / l.w); l.w = v; done(); renderProps(); }),
      pairNum('גובה', l.h, v => { v = Math.max(0.2, v); l.w = v * ratio; l.h = v; done(); renderProps(); })) : null,
    slider('סיבוב', l.rot, { min: -180, max: 180, unit: '°' }, v => { l.rot = v; live(); }, done),
    slider('שקיפות', Math.round(l.opacity * 100), { min: 5, max: 100, unit: '%' }, v => { l.opacity = v / 100; live(); }, done),
    h('div', { class: 'btn-row', style: { marginBottom: '6px' } },
      h('button', { class: 'btn sm', title: 'מרכז אופקי', onclick: () => { l.x = state.doc.w / 2; done(); renderProps(); } }, '↔ מרכז'),
      h('button', { class: 'btn sm', title: 'מרכז אנכי', onclick: () => { l.y = state.doc.h / 2; done(); renderProps(); } }, '↕ מרכז'),
      h('button', { class: 'btn sm', title: 'היפוך אופקי', onclick: () => { l.flipX = !l.flipX; done(); } }, '⇋'),
      h('button', { class: 'btn sm', title: 'היפוך אנכי', onclick: () => { l.flipY = !l.flipY; done(); } }, '⇵')),
    isImg ? h('div', { class: 'btn-row' },
      h('button', { class: 'btn sm', onclick: () => A.fitLayer(l, 'width') }, 'התאם לרוחב'),
      h('button', { class: 'btn sm', onclick: () => A.fitLayer(l, 'contain') }, 'התאם לאזור'),
      h('button', { class: 'btn sm', onclick: () => A.fitLayer(l, 'cover') }, 'מלא אזור')) : null,
  );
}

function arrange(l) {
  return h('details', { class: 'sec', open: true }, h('summary', {}, 'סדר'),
    h('div', { class: 'btn-row' },
      h('button', { class: 'btn sm', onclick: () => A.zorder(l, 'top') }, '⤒ למעלה'),
      h('button', { class: 'btn sm', onclick: () => A.zorder(l, 'up') }, '↑'),
      h('button', { class: 'btn sm', onclick: () => A.zorder(l, 'down') }, '↓'),
      h('button', { class: 'btn sm', onclick: () => A.zorder(l, 'bottom') }, '⤓ למטה'),
      h('button', { class: 'btn sm', onclick: () => A.duplicate() }, '⧉ שכפל')));
}

function qualityBadge(l) {
  const a = assets.get(l.assetId);
  if (!a) return null;
  const dpi = Math.round(layerDPI(l, a));
  const [cls, txt] = dpi >= 250 ? ['ok', 'מעולה'] : dpi >= 200 ? ['ok', 'טובה'] : dpi >= 130 ? ['warn', 'בינונית'] : ['bad', 'נמוכה – יצא מפוקסל'];
  return h('div', { class: 'quality' }, h('span', {}, `איכות הדפסה: ${dpi} DPI`), h('span', { class: 'badge ' + cls }, txt));
}

function imageProps(l) {
  const a = l.assetId && assets.get(l.assetId);
  const fxPresets = [
    ['רגיל', { b: 0, c: 0, s: 0, warm: 0, gray: 0, sepia: 0 }], ['חי', { b: 4, c: 12, s: 30, warm: 4, gray: 0, sepia: 0 }],
    ['ש/ל', { b: 4, c: 20, s: 0, warm: 0, gray: 100, sepia: 0 }], ['וינטג׳', { b: 6, c: -8, s: -10, warm: 10, gray: 0, sepia: 55 }],
    ['קומיקס', { b: 6, c: 40, s: 45, warm: 0, gray: 0, sepia: 0 }],
  ];
  const fxRow = (label, key, min, max) => slider(label, l.fx[key] || 0, { min, max }, v => { l.fx = { ...l.fx, [key]: v }; live(); }, done);
  return [
    header(l, l.slot && !a ? '📷' : '🖼️'),
    !a && l.slot ? h('button', { class: 'btn primary big', onclick: () => A.pickPhotos(l) }, '📷 בחרו תמונה למקום הזה') : null,
    a ? h('button', { class: 'ai-btn', onclick: () => A.editImage(l) }, '✨ הסרת רקע / עריכת תמונה') : null,
    a ? h('div', { class: 'btn-row', style: { marginBottom: '6px' } },
      h('button', { class: 'btn sm', onclick: () => A.pickPhotos(l) }, '🔄 החלף תמונה'),
      h('button', { class: 'btn sm', title: 'זיהוי פנים אוטומטי וזום עליהן', onclick: () => A.focusFace(l) }, '🎯 פוקוס על הפנים'),
      l.headAsset !== l.assetId ? h('button', { class: 'btn sm', title: 'גוזר רק את הראש (עם שיער) – להלבשה על דמות', onclick: () => A.makeHead(l) }, '✂️ גזור ראש') : null,
      l.slot ? h('button', { class: 'btn sm', onclick: () => { l.assetId = null; l.origAssetId = null; done(); renderProps(); } }, '⊘ רוקן') : null) : null,
    a ? qualityBadge(l) : null,
    geometry(l),
    h('details', { class: 'sec', open: true }, h('summary', {}, 'צורה'),
      h('div', { class: 'mask-grid' }, MASKS.map(([id, name]) => h('button', {
        class: (l.mask || 'none') === id ? 'on' : '', title: name, html: maskIconSVG(id),
        onclick: () => {
          l.mask = id;
          if (['circle'].includes(id) && Math.abs(l.w - l.h) > 0.01) { const s = Math.min(l.w, l.h); l.w = l.h = s; }
          if (id !== 'none' && l.fit === 'contain') l.fit = 'cover';
          done(); renderProps();
        },
      }))),
      a ? h('div', {},
        seg([['cover', 'מילוי המסגרת'], ['contain', 'כל התמונה']], l.fit || 'cover', v => { l.fit = v; done(); renderProps(); }),
        slider('זום פנימי', Math.round((l.crop?.z || 1) * 100), { min: 30, max: 400, unit: '%' }, v => { l.crop = { ...l.crop, z: v / 100 }; live(); }, () => { done(); }),
        slider('הזזה ↔', Math.round((l.crop?.x || 0) * 100), { min: -100, max: 100 }, v => { l.crop = { ...l.crop, x: v / 100 }; live(); }, done),
        slider('הזזה ↕', Math.round((l.crop?.y || 0) * 100), { min: -100, max: 100 }, v => { l.crop = { ...l.crop, y: v / 100 }; live(); }, done),
        h('div', { class: 'hint' }, 'או: Alt + גרירה על התמונה כדי למקם אותה בתוך הצורה.')) : null),
    h('details', { class: 'sec', open: !!l.stroke?.w || !!l.shadow }, h('summary', {}, 'קו מתאר ("מדבקה") וצל'),
      slider('עובי קו', Math.round((l.stroke?.w || 0) * 10), { min: 0, max: 12, unit: ' מ״מ' }, v => { l.stroke = { ...l.stroke, w: v / 10 }; live(); }, done),
      colorRow('צבע קו', l.stroke?.color || '#ffffff', v => { l.stroke = { ...l.stroke, color: v }; live(); }, done),
      checkRow('צל מתחת', l.shadow, v => { l.shadow = v; done(); }),
      h('div', { class: 'hint' }, 'קו לבן מסביב לדמות אחרי הסרת רקע נותן מראה של מדבקה – נראה מדהים על חולצות.')),
    a ? h('details', { class: 'sec', open: hasFx(l.fx) }, h('summary', {}, 'צבעים ותאורה'),
      h('div', { class: 'btn-row', style: { marginBottom: '8px' } }, fxPresets.map(([n, fx]) => h('button', { class: 'btn sm', onclick: () => { l.fx = { ...fx }; done(); renderProps(); } }, n))),
      fxRow('בהירות', 'b', -60, 60), fxRow('ניגודיות', 'c', -60, 80), fxRow('רוויה', 's', -100, 100),
      fxRow('חום', 'warm', -50, 50), fxRow('שחור-לבן', 'gray', 0, 100), fxRow('ספיה', 'sepia', 0, 100),
      h('div', { class: 'hint' }, 'טיפ: הדפסה על בד "שותה" צבע – רוויה +15 וניגודיות +10 עוזרים.')) : null,
    arrange(l),
  ];
}

function textProps(l) {
  const ta = h('textarea', { id: 'textEdit', rows: 2 }, l.text);
  ta.addEventListener('input', () => { l.text = ta.value; fitText(l, state.doc.vars); live(); });
  ta.addEventListener('change', done);
  const refit = () => { fitText(l, state.doc.vars); live(); };
  const fontSel = h('select', {}, FONTS.map(([f, n]) => h('option', { value: f, selected: f === l.font, style: { fontFamily: `"${f}"` } }, n)));
  fontSel.addEventListener('change', async () => {
    const f = FONTS.find(x => x[0] === fontSel.value);
    l.font = f[0]; l.weight = f[2];
    try { await document.fonts.load(fontStr(l, 40), l.text); } catch {}
    refit(); done();
  });
  const grad = !!l.color2;
  return [
    header(l, '🔤'),
    ta,
    h('div', { class: 'hint', style: { margin: '4px 0 10px' } }, 'אפשר לכתוב {שם} ו-{גיל} – יתעדכנו אוטומטית. Enter = שורה חדשה.'),
    h('label', { class: 'row' }, h('span', {}, 'גופן'), fontSel),
    slider('גודל', round(l.size, 1), { min: 0.5, max: 16, step: 0.1, digits: 1, unit: ' ס״מ' }, v => { const k = v / l.size; l.size = v; l.strokeW *= k; refit(); }, done),
    seg([['solid', 'צבע אחד'], ['grad', 'מעבר צבעים']], grad ? 'grad' : 'solid', v => { l.color2 = v === 'grad' ? (l.color2 || '#6c4dff') : null; done(); renderProps(); }),
    colorRow(grad ? 'צבע עליון' : 'צבע', l.color, v => { l.color = v; live(); }, done),
    grad ? colorRow('צבע תחתון', l.color2, v => { l.color2 = v; live(); }, done) : null,
    h('details', { class: 'sec', open: true }, h('summary', {}, 'קו מתאר וצל'),
      slider('עובי קו', Math.round((l.strokeW || 0) * 100), { min: 0, max: 60, unit: '' }, v => { l.strokeW = v / 100; refit(); }, done),
      colorRow('צבע קו', l.strokeColor, v => { l.strokeColor = v; live(); }, done),
      checkRow('צל', l.shadow, v => { l.shadow = v; done(); })),
    h('details', { class: 'sec', open: true }, h('summary', {}, 'עיקול וריווח'),
      slider('עיקול', l.curve || 0, { min: -180, max: 180, unit: '°' }, v => { l.curve = v; refit(); }, done),
      h('div', { class: 'hint', style: { marginBottom: '8px' } }, 'חיובי = קשת למעלה (מעל הראש), שלילי = חיוך (מתחת).'),
      slider('רווח שורות', Math.round((l.lineH || 1.1) * 100), { min: 70, max: 200, unit: '%' }, v => { l.lineH = v / 100; refit(); }, done)),
    geometry(l),
    arrange(l),
  ];
}

// ---------- layers list ----------
export function renderLayers() {
  const ul = $('#layersList');
  const ls = [...state.doc.layers].reverse();
  ul.replaceChildren(...ls.map(l => {
    const a = l.type === 'image' && l.assetId && assets.get(l.assetId);
    const thumb = h('span', { class: 'lthumb' }, a ? h('img', { src: a.url, alt: '' }) : l.type === 'text' ? 'T' : l.slot ? '📷' : '🖼️');
    const li = h('li', { class: (l.id === state.sel ? 'sel ' : '') + (l.visible ? '' : 'hidden'), draggable: 'true', 'data-id': l.id },
      thumb, h('span', { class: 'lname' }, l.type === 'text' ? (l.text.split('\n')[0] || 'טקסט') : l.name),
      h('button', { class: 'lbtn', title: l.visible ? 'הסתר' : 'הצג', onclick: e => { e.stopPropagation(); l.visible = !l.visible; done(); } }, l.visible ? '👁' : '◌'),
      h('button', { class: 'lbtn', title: 'נעילה', onclick: e => { e.stopPropagation(); l.locked = !l.locked; done(); } }, l.locked ? '🔒' : '🔓'));
    li.addEventListener('click', () => select(l.id));
    li.addEventListener('dragstart', e => { li.classList.add('dragging'); e.dataTransfer.setData('text/layer', l.id); e.dataTransfer.effectAllowed = 'move'; });
    li.addEventListener('dragend', () => li.classList.remove('dragging'));
    li.addEventListener('dragover', e => { if ([...e.dataTransfer.types].includes('text/layer')) { e.preventDefault(); li.classList.add('drop-before'); } });
    li.addEventListener('dragleave', () => li.classList.remove('drop-before'));
    li.addEventListener('drop', e => {
      e.preventDefault(); li.classList.remove('drop-before');
      const id = e.dataTransfer.getData('text/layer');
      if (!id || id === l.id) return;
      const arr = state.doc.layers, from = arr.findIndex(x => x.id === id);
      const [m] = arr.splice(from, 1);
      const to = arr.findIndex(x => x.id === l.id);
      arr.splice(to + 1, 0, m); // dropped "above" target in visual list = after it in array
      done();
    });
    return li;
  }));
  if (!ls.length) ul.append(h('li', { class: 'hint', style: { cursor: 'default' } }, 'אין עדיין שכבות'));
}

export { findLayer, textLayer, fmt, toast };
