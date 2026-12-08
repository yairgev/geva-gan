// App bootstrap and actions
import { $, h, toast, downloadBlob, blobToDataURL, dataURLToBlob, uid } from './util.js';
import { state, on, emit, commit, undo, redo, canUndo, canRedo, selected, select, replaceDoc, newDoc, imageLayer, textLayer, findLayer, SIZE_PRESETS } from './state.js';
import { addAssetFromBlob, ensureDocAssets, dbGet, dbPut, assets, getAsset } from './db.js';
import { initStage, draw, fit, zoomBy, zoomPercent } from './stage.js';
import { fitText, fontStr } from './render.js';
import { initPanels, renderProps, renderLayers, renderTools, showTab, refitTexts, clearTplThumbs } from './panels.js';
import { openPhotoEditor } from './photoeditor.js';
import { openExport } from './export.js';
import { openMockup } from './mockup.js';
import { stickerAsset, saveAsTemplate, templateFromArtwork, headify } from './templates.js';
import { focusFace } from './faces.js';
import { readPSD, psdToLayers, openPSDImport, pdfToCanvas, openTemplateBuilder, guessSizeCm } from './importers.js';
import { openBatch } from './batch.js';
import { maybeWelcome, openWelcome } from './welcome.js';
import { initUpdates } from './updates.js';
import { initPhone } from './mobile.js';
import { autoEditOn, autoEditLayer, autoFx } from './autoedit.js';
import { askText, askChoice, confirmBox, modalOpen } from './ui.js';

// ---------- file picking ----------
let pickTarget = null, pickMode = 'photo';
const fileInput = $('#fileInput');
function pick(mode, target = null, multiple = false) {
  pickMode = mode; pickTarget = target;
  fileInput.multiple = multiple;
  fileInput.accept = mode === 'artwork' ? 'image/*,.psd,.pdf,application/pdf' : 'image/*';
  fileInput.value = '';
  fileInput.click();
}
fileInput.addEventListener('change', async () => {
  const files = [...fileInput.files];
  if (!files.length) return;
  if (pickMode === 'photo') await addPhotos(files, pickTarget);
  else if (pickMode === 'clip') for (const f of files) await addClipFile(f);
  else if (pickMode === 'artwork') await artworkFile(files[0]);
});

async function loadFile(file) {
  try {
    return await addAssetFromBlob(file);
  } catch {
    const heic = /heic|heif/i.test(file.type) || /\.hei[cf]$/i.test(file.name);
    toast(heic ? 'קובץ HEIC של אייפון לא נתמך בדפדפן הזה. פתחו ב-Safari, או המירו ל-JPG (בטלפון: הגדרות ← מצלמה ← פורמטים ← "התאמה מרבית").' : `לא הצלחתי לפתוח את "${file.name}"`, 'bad', { ms: 9000 });
    return null;
  }
}

async function addPhotos(files, target = null) {
  const imgs = files.filter(f => f.type.startsWith('image/') || /\.(hei[cf]|jpe?g|png|webp)$/i.test(f.name));
  // several kids' photos + a design with a photo slot = produce the design for every kid
  if (!target && imgs.length > 1 && state.doc.layers.some(l => l.type === 'image' && l.slot)) {
    toast(`${imgs.length} תמונות – פותח הפקה לכולם: כל ילד מקבל את העיצוב הזה, ערוך אוטומטית`, 'info', { ms: 5000 });
    openBatch({ files: imgs });
    return;
  }
  for (const f of files) {
    if (!f.type.startsWith('image/') && !/\.(hei[cf]|jpe?g|png|webp)$/i.test(f.name)) continue;
    const a = await loadFile(f);
    if (!a) continue;
    await dbPut('library', a.id, { id: a.id, assetId: a.id, kind: 'photo', created: Date.now() }).catch(() => {});
    placePhoto(a, target);
    target = null;
  }
  if (document.querySelector('#toolTabs .active')?.dataset.tab === 'photos') renderTools();
}

function placePhoto(a, target = null) {
  const d = state.doc;
  let l = target && findLayer(target.id);
  if (!l) {
    const sel = selected();
    if (sel && sel.type === 'image' && sel.slot && !sel.assetId) l = sel;
  }
  if (!l) l = d.layers.find(x => x.type === 'image' && x.slot && !x.assetId);
  if (l) {
    l.assetId = a.id; l.origAssetId = null; l.crop = { z: 1, x: 0, y: 0 }; l.userPhoto = true;
    if (!l.slot) l.h = l.w * a.h / a.w;
  } else {
    const k = Math.min((d.w * 0.8) / a.w, (d.h * 0.8) / a.h);
    l = imageLayer({ name: 'תמונה', userPhoto: true, assetId: a.id, x: d.w / 2, y: d.h / 2, w: a.w * k, h: a.h * k });
    d.layers.push(l);
  }
  state.sel = l.id;
  commit(); emit('select'); draw();
  const L = l;
  if (autoEditOn()) { runAutoEdit(l); return; }
  if (l.head) { autoHead(l); return; }
  if (l.face) autoFace(l);
  toast('התמונה נוספה ✓', 'ok', { action: { label: '✨ הסר רקע עכשיו', fn: () => editImage(L, { autoAI: true }) } });
}

const hasAnyFx = fx => fx && Object.values(fx).some(Boolean);
async function runAutoEdit(l) {
  const t = toast('🪄 עורך את התמונה אוטומטית...', 'info', { ms: 180000 });
  try {
    const before = JSON.stringify(l);
    const done = l.slot ? await autoEditLayer(state.doc, l, { onStatus: m => { t.textContent = m; } })
      : (l.fx = await autoFx(await getAsset(l.assetId)), ['אור וצבע']);
    await ensureDocAssets(state.doc);
    if (JSON.stringify(l) !== before) commit();
    draw(); emit('select'); t.remove();
    toast('✓ נערך אוטומטית: ' + done.join(' • '), 'ok', { ms: 6000, action: { label: '✨ עריכה ידנית', fn: () => editImage(l) } });
  } catch (e) {
    t.remove(); console.warn(e);
    toast('העריכה האוטומטית נכשלה חלקית: ' + e.message, 'warn', { ms: 8000 });
    draw();
  }
}

async function autoHead(l) {
  const t = toast('✂️ גוזר את הראש...', 'info', { ms: 120000 });
  try {
    await headify(state.doc, l, { onStatus: m => { t.textContent = m; } });
    await ensureDocAssets(state.doc);
    commit(); draw(); emit('select');
    t.remove();
    toast('הראש הולבש על הדמות ✓ צבע העור של הגוף הותאם לילד', 'ok', { ms: 5000 });
    return true;
  } catch (e) {
    t.remove(); console.warn(e);
    toast('לא הצלחתי לגזור ראש: ' + e.message + '. נסו תמונה שבה הפנים ברורות ומול המצלמה.', 'bad', { ms: 8000 });
    return false;
  }
}

async function autoFace(l, quiet = false) {
  const t = quiet ? null : toast('🎯 מאתר את הפנים...', 'info', { ms: 20000 });
  const ok = await focusFace(l);
  t?.remove();
  if (ok) { commit(); draw(); emit('select'); if (!quiet) toast('הפנים במרכז ✓ (אפשר לכוונן עם "זום פנימי")', 'ok'); }
  else if (!quiet) toast('לא זיהיתי פנים – מקמו ידנית עם Alt+גרירה או "זום פנימי"', 'warn', { ms: 6000 });
  return ok;
}

async function addClipFile(f) {
  const a = await loadFile(f);
  if (!a) return;
  await dbPut('library', a.id, { id: a.id, assetId: a.id, kind: 'clip', created: Date.now() }).catch(() => {});
  addClipart(a);
  renderTools();
}

function addClipart(a, name = 'קישוט') {
  const d = state.doc;
  const k = Math.min(d.w * 0.35 / a.w, d.h * 0.35 / a.h);
  const l = imageLayer({ name, assetId: a.id, x: d.w / 2, y: d.h / 2, w: a.w * k, h: a.h * k });
  d.layers.push(l);
  state.sel = l.id;
  commit(); emit('select'); draw();
}

async function addSticker(key) {
  const a = await stickerAsset(key);
  const d = state.doc, s = Math.min(d.w, d.h) * 0.25;
  const l = imageLayer({ name: 'מדבקה', assetId: a.id, x: d.w * 0.78, y: d.h * 0.2, w: s, h: s * a.h / a.w });
  d.layers.push(l);
  state.sel = l.id;
  commit(); emit('select'); draw();
}

async function addText(p) {
  const d = state.doc;
  const l = textLayer({ ...p, x: d.w / 2, y: d.h * 0.15, name: 'טקסט' });
  try { await document.fonts.load(fontStr(l, 40), 'אבג'); } catch {}
  fitText(l, d.vars);
  if (l.w > d.w * 0.95) { const k = (d.w * 0.9) / l.w; l.size *= k; l.strokeW *= k; fitText(l, d.vars); }
  d.layers.push(l);
  state.sel = l.id;
  commit(); emit('select'); draw();
  setTimeout(() => { const t = $('#textEdit'); if (t) { t.focus(); t.select(); } }, 50);
}

function editImage(l, opts = {}) {
  if (!l.assetId) return;
  openPhotoEditor(l, {
    ...opts,
    onApply: ({ asset, original }) => {
      const L = findLayer(l.id);
      if (!L) return;
      const oldA = assets.get(L.assetId);
      L.assetId = asset.id; L.origAssetId = original.id;
      if (!L.slot) {
        // keep the visual scale of the subject: width tracks the trimmed width
        const k = oldA ? asset.w / oldA.w : 1;
        L.w = Math.max(0.5, L.w * Math.min(1, k)); L.h = L.w * asset.h / asset.w;
        L.crop = { z: 1, x: 0, y: 0 };
      } else if (L.mask === 'none' && !L.face) { L.fit = 'contain'; L.crop = { z: 1, x: 0, y: 0 }; }
      commit(); emit('select'); draw();
      if (L.face) autoFace(L, true);
      toast('נשמר ✓ טיפ: נסו "קו מתאר" לבן כדי לקבל מראה של מדבקה', 'ok', { ms: 5000 });
    },
  });
}

function resizeDoc(w, hh) {
  const d = state.doc;
  if (w === d.w && hh === d.h) return;
  const k = Math.min(w / d.w, hh / d.h);
  const ox = (w - d.w * k) / 2, oy = (hh - d.h * k) / 2;
  for (const l of d.layers) {
    l.x = ox + l.x * k; l.y = oy + l.y * k; l.w *= k; l.h *= k;
    if (l.type === 'text') { l.size *= k; l.strokeW *= k; }
    if (l.stroke) l.stroke.w *= k;
  }
  d.w = w; d.h = hh;
  commit(); fit(); renderProps(); updSize();
}

function fitLayer(l, mode) {
  const d = state.doc, ar = l.w / l.h;
  if (mode === 'width') { l.w = d.w - 1; l.h = l.w / ar; }
  else if (mode === 'contain') { const k = Math.min((d.w - 1) / l.w, (d.h - 1) / l.h); l.w *= k; l.h *= k; }
  else { const k = Math.max(d.w / l.w, d.h / l.h); l.w *= k; l.h *= k; }
  l.x = d.w / 2; l.y = d.h / 2; l.rot = 0;
  commit(); draw(); renderProps();
}

function zorder(l, where) {
  const arr = state.doc.layers, i = arr.indexOf(l);
  arr.splice(i, 1);
  const j = where === 'top' ? arr.length : where === 'bottom' ? 0 : where === 'up' ? Math.min(arr.length, i + 1) : Math.max(0, i - 1);
  arr.splice(j, 0, l);
  commit(); draw();
}

function deleteSel() {
  const l = selected();
  if (!l) return;
  state.doc.layers = state.doc.layers.filter(x => x.id !== l.id);
  state.sel = null;
  commit(); emit('select'); draw();
  toast('השכבה נמחקה', 'info', { action: { label: '↶ בטל', fn: () => undo() } });
}

function duplicate() {
  const l = selected();
  if (!l) return;
  const c = JSON.parse(JSON.stringify(l));
  c.id = uid(); c.x += 1; c.y += 1; c.name = l.name + ' (עותק)';
  state.doc.layers.splice(state.doc.layers.indexOf(l) + 1, 0, c);
  state.sel = c.id;
  commit(); emit('select'); draw();
}

async function applyTemplate(fn) {
  const hasContent = state.doc.layers.some(l => !(l.userPhoto && l.assetId));
  if (hasContent && !(await confirmBox('החלפת תבנית', 'התבנית תחליף את העיצוב הנוכחי (התמונה שלכם תישמר ותיכנס לתבנית החדשה). אפשר תמיד לבטל עם ⌘Z.', 'החלף'))) return;
  await fn();
  await ensureDocAssets(state.doc);
  draw();
  for (const l of state.doc.layers) if (l.head && l.assetId && l.assetId !== l.headAsset) await autoHead(l);
  if (autoEditOn()) for (const l of state.doc.layers) if (l.slot && !l.head && l.assetId && !hasAnyFx(l.fx)) await runAutoEdit(l);
  for (const l of state.doc.layers) if (l.face && !l.head && l.assetId) await autoFace(l, true);
  const empty = state.doc.layers.find(l => l.slot && !l.assetId);
  if (empty) toast('עכשיו העלו תמונה – היא תיכנס למקום המסומן', 'info', { action: { label: '📷 העלאה', fn: () => pick('photo', empty) } });
}

async function saveTemplate() {
  if (!state.doc.layers.length) return toast('העיצוב ריק', 'warn');
  const name = await askText('שמירה כתבנית', 'שם לתבנית:', state.doc.name || 'התבנית שלי');
  if (!name) return;
  const hasPhoto = state.doc.layers.some(l => l.userPhoto && l.assetId);
  let slotify = true;
  if (hasPhoto) slotify = (await askChoice('מה לעשות עם התמונה?', 'האם התמונה שבעיצוב היא חלק קבוע מהתבנית, או מקום לתמונה חדשה בכל פעם?', [
    { value: true, label: '📷 מקום לתמונה חדשה', desc: 'בכל שימוש בתבנית תעלו תמונה אחרת (מומלץ)' },
    { value: false, label: '📌 חלק קבוע מהתבנית', desc: 'התמונה תישאר בתבנית' },
  ])) ?? true;
  await saveAsTemplate(name, slotify);
  toast('התבנית נשמרה ✓', 'ok');
  showTab('templates');
}

function uploadArtwork() { pick('artwork'); }
const isTemplateFile = f => /\.(psd|pdf)$/i.test(f.name) || /photoshop|pdf/i.test(f.type);

async function finishTemplate(doc) {
  const d = newDoc(round1(doc.w), round1(doc.h));
  d.name = doc.name || 'תבנית'; d.vars = { ...state.doc.vars }; d.layers = doc.layers;
  const ph = state.doc.layers.find(l => l.userPhoto && l.assetId);
  const slot = d.layers.find(l => l.slot);
  if (ph && slot) { slot.assetId = ph.assetId; slot.origAssetId = ph.origAssetId; }
  replaceDoc(d);
  await ensureDocAssets(state.doc);
  fit(); updSize(); draw();
  for (const l of state.doc.layers) if (l.face && l.assetId) await autoFace(l, true);
  const n = d.layers.filter(l => l.slot).length;
  if (!n) toast('לא סומן מקום לתמונה. אפשר להוסיף אחד בהגדרות העיצוב ("➕ מקום לתמונה").', 'warn', { ms: 8000 });
  if (await confirmBox('לשמור כתבנית?', `התבנית מוכנה (${d.w}×${d.h} ס״מ, ${n} מקומות לתמונה). לשמור אותה ב"התבניות שלי" לשימוש חוזר?`, 'שמור')) {
    const name = await askText('שם לתבנית', 'שם:', d.name);
    if (name) { await saveAsTemplate(name, true); showTab('templates'); toast('נשמר ✓ עכשיו העלו תמונה, או "🏫 הפקה לכל הגן"', 'ok', { ms: 6000 }); }
  }
}
const round1 = v => Math.round(v * 10) / 10;

async function artworkFile(file) {
  const name = file.name.replace(/\.[^.]+$/, '');
  const busy = toast('פותח את הקובץ...', 'info', { ms: 60000 });
  try {
    if (/\.psd$/i.test(file.name) || /photoshop/i.test(file.type)) {
      const { psd, dpi } = await readPSD(file);
      busy.remove();
      openPSDImport(psd, dpi, file.name, state.doc, async (size, opts) => {
        const t = toast('ממיר שכבות...', 'info', { ms: 60000 });
        try {
          const { layers, report } = await psdToLayers(psd, size, opts);
          t.remove();
          const notes = [];
          if (report.effects) notes.push(`${report.effects} שכבות עם אפקטים (זוהר/הדגשה) – רק צל וקו מתאר נתמכים; לתוצאה מדויקת בחרו בפוטושופ Layer → Rasterize → Layer Style`);
          if (report.blend) notes.push(`${report.blend} שכבות עם מצב מיזוג מיוחד – מוצגות כרגילות`);
          toast(`יובאו ${report.images} תמונות, ${report.texts} טקסטים, ${report.slots} מקומות לתמונה` + (notes.length ? '. ⚠️ ' + notes.join('. ') : ''), notes.length ? 'warn' : 'ok', { ms: 12000 });
          await finishTemplate({ w: size[0], h: size[1], layers, name });
        } catch (e) { t.remove(); console.error(e); toast('שגיאה בהמרת ה-PSD: ' + e.message, 'bad', { ms: 8000 }); }
      });
      return;
    }
    let canvas, size;
    if (/\.pdf$/i.test(file.name) || /pdf/i.test(file.type)) {
      const r = await pdfToCanvas(file);
      canvas = r.canvas; size = r.size;
      if (r.pages > 1) toast(`ב-PDF יש ${r.pages} עמודים – משתמש בעמוד הראשון`, 'info');
    } else {
      const a = await addAssetFromBlob(file, { persist: false, maxSide: 5000 });
      canvas = document.createElement('canvas'); canvas.width = a.w; canvas.height = a.h;
      canvas.getContext('2d').drawImage(a.img, 0, 0);
      size = guessSizeCm(a.w, a.h, state.doc, 0);
    }
    busy.remove();
    openTemplateBuilder(canvas, { name, size, onCreate: finishTemplate });
  } catch (e) {
    busy.remove(); console.error(e);
    toast('לא הצלחתי לפתוח את הקובץ: ' + e.message, 'bad', { ms: 8000 });
  }
}

function addSlot() {
  const d = state.doc, s = Math.min(d.w, d.h) * 0.5;
  const l = imageLayer({ name: 'התמונה שלך', slot: true, userPhoto: true, mask: 'oval', fit: 'cover', face: true, x: d.w / 2, y: d.h / 2, w: s, h: s * 1.15 });
  d.layers.push(l); state.sel = l.id; commit(); emit('select'); draw();
  toast('נוסף מקום לתמונה – הזיזו והגדילו אותו למקום הנכון. אפשר לשנות צורה בצד שמאל.', 'ok', { ms: 6000 });
}

// ---------- project files ----------
async function saveProject() {
  const d = JSON.parse(JSON.stringify(state.doc));
  const ids = new Set(d.layers.flatMap(l => [l.assetId, l.origAssetId, l.maskAssetId]).filter(Boolean));
  const files = {};
  for (const id of ids) { const a = await getAsset(id); if (a) files[id] = await blobToDataURL(a.blob); }
  const blob = new Blob([JSON.stringify({ app: 'shirt-studio', version: 1, doc: d, assets: files })], { type: 'application/json' });
  downloadBlob(blob, `${(d.name || 'design').replace(/[\\/:*?"<>|]+/g, '')}.shirt.json`);
  toast('קובץ הפרויקט נשמר ✓ (אפשר לפתוח אותו שוב עם "פתח")', 'ok');
}
async function openProject(file) {
  try {
    const data = JSON.parse(await file.text());
    if (data.app !== 'shirt-studio') throw new Error('bad');
    for (const [id, url] of Object.entries(data.assets || {})) if (!assets.has(id)) await addAssetFromBlob(await dataURLToBlob(url), { id });
    replaceDoc(data.doc, { resetHistory: true });
    await ensureDocAssets(state.doc);
    fit(); updSize();
    toast('הפרויקט נפתח ✓', 'ok');
  } catch { toast('הקובץ לא נראה כמו פרויקט של סטודיו חולצות', 'bad'); }
}
$('#projectInput').addEventListener('change', e => { const f = e.target.files[0]; if (f) openProject(f); e.target.value = ''; });

// ---------- top bar ----------
function updSize() {
  const d = state.doc;
  const p = SIZE_PRESETS.find(x => x.w === d.w && x.h === d.h);
  $('#sizeChip').textContent = `📐 ${d.w}×${d.h} ס״מ${p ? ' · ' + p.name : ''}`;
}
function updHistory() { $('#btnUndo').disabled = !canUndo(); $('#btnRedo').disabled = !canRedo(); }
function updStatus() {
  const d = state.doc, l = selected();
  $('#zoomVal').textContent = zoomPercent() + '%';
  $('#statusBar').textContent = l
    ? `${l.name} • ${l.w.toFixed(1)}×${l.h.toFixed(1)} ס״מ • מיקום ${l.x.toFixed(1)}, ${l.y.toFixed(1)}${l.rot ? ` • ${l.rot}°` : ''}`
    : `${d.layers.length} שכבות • אזור הדפסה ${d.w}×${d.h} ס״מ`;
}

$('#btnNew').onclick = async () => {
  if (state.doc.layers.length && !(await confirmBox('עיצוב חדש', 'להתחיל עיצוב חדש? (את הנוכחי אפשר לשמור קודם עם "שמור")', 'עיצוב חדש'))) return;
  const d = newDoc(state.doc.w, state.doc.h);
  d.vars = { ...state.doc.vars };
  replaceDoc(d);
  fit();
};
$('#btnOpen').onclick = () => $('#projectInput').click();
$('#btnSave').onclick = saveProject;
$('#btnUndo').onclick = undo;
$('#btnRedo').onclick = redo;
$('#btnExport').onclick = () => openExport();
$('#btnMockup').onclick = () => openMockup();
$('#btnBatch').onclick = () => openBatch();
$('#sizeChip').onclick = () => { select(null); renderProps(); };
$('#zoomIn').onclick = () => zoomBy(1.2);
$('#zoomOut').onclick = () => zoomBy(1 / 1.2);
$('#zoomFit').onclick = () => fit();
$('#showSafe').onchange = e => { state.showGuides = e.target.checked; draw(); };

// ---------- keyboard ----------
window.addEventListener('keydown', e => {
  if (modalOpen()) return;
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName);
  const mod = e.metaKey || e.ctrlKey;
  if (mod && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if (mod && e.key.toLowerCase() === 'y' && !typing) { e.preventDefault(); redo(); return; }
  if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); saveProject(); return; }
  if (mod && e.key.toLowerCase() === 'p') { e.preventDefault(); openExport(); return; }
  if (typing) return;
  const l = selected();
  if (mod && e.key.toLowerCase() === 'd') { e.preventDefault(); duplicate(); return; }
  if (e.key === 'Escape') { select(null); draw(); return; }
  if (!l) return;
  if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); deleteSel(); return; }
  const step = e.shiftKey ? 1 : 0.1;
  const mv = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
  if (mv && !l.locked) { e.preventDefault(); l.x += mv[0]; l.y += mv[1]; draw(); updStatus(); arrowCommit(); }
});
let arrowT;
const arrowCommit = () => { clearTimeout(arrowT); arrowT = setTimeout(() => { commit(); renderProps(); }, 400); };

// ---------- drag & drop + paste ----------
const stageBox = $('#stageBox');
let dragDepth = 0;
window.addEventListener('dragenter', e => { if ([...e.dataTransfer.types].includes('Files')) { dragDepth++; stageBox.classList.add('dragover'); } });
window.addEventListener('dragleave', () => { dragDepth = Math.max(0, dragDepth - 1); if (!dragDepth) stageBox.classList.remove('dragover'); });
window.addEventListener('dragover', e => { if ([...e.dataTransfer.types].includes('Files')) e.preventDefault(); });
window.addEventListener('drop', e => {
  if (![...e.dataTransfer.types].includes('Files')) return;
  e.preventDefault(); dragDepth = 0; stageBox.classList.remove('dragover');
  const files = [...e.dataTransfer.files];
  const proj = files.find(f => /\.json$/i.test(f.name));
  if (proj) return openProject(proj);
  const tf = files.find(isTemplateFile);
  if (tf) return artworkFile(tf);
  addPhotos(files);
});
window.addEventListener('paste', e => {
  if (modalOpen() || /INPUT|TEXTAREA/.test(document.activeElement?.tagName)) return;
  const files = [...(e.clipboardData?.files || [])].filter(f => f.type.startsWith('image/'));
  if (files.length) { e.preventDefault(); addPhotos(files); }
});

// ---------- wiring ----------
const actions = {
  pickPhotos: (target) => pick('photo', target || null, !target),
  placePhoto, addSticker, addText, addClipart, editImage, resizeDoc, fitLayer, zorder, deleteSel, duplicate,
  applyTemplate, saveTemplate, uploadArtwork, uploadClipart: () => pick('clip', null, true),
  confirm: confirmBox,
  focusFace: l => autoFace(l),
  makeHead: l => autoHead(l),
  addSlot, openBatch: () => openBatch(),
  openWelcome: () => openWelcome({ onStart: () => showTab('templates') }),
};

on('select', () => { renderProps(); renderLayers(); updStatus(); draw(); });
on('layers', () => { renderLayers(); updStatus(); });
on('history', updHistory);
on('doc', () => { refitTexts(); ensureDocAssets(state.doc).then(draw); renderProps(); renderLayers(); updSize(); updStatus(); draw(); });
on('live', updStatus);
on('zoom', updStatus);

async function boot() {
  initStage($('#stage'), stageBox, {
    onSlotClick: l => pick('photo', l),
    onEditImage: l => editImage(l),
    onEditText: () => setTimeout(() => { const t = $('#textEdit'); if (t) { t.focus(); t.select(); } }, 30),
  });
  initPanels(actions);
  try {
    const saved = await dbGet('kv', 'autosave');
    if (saved) {
      const d = JSON.parse(saved);
      await ensureDocAssets(d);
      replaceDoc(d, { resetHistory: true });
      if (d.layers.length) toast('המשכתי מאיפה שהפסקתם ✓', 'ok');
    } else replaceDoc(newDoc(), { resetHistory: true });
  } catch (e) { console.warn(e); }
  fit(); updSize(); updHistory(); renderProps(); renderLayers(); updStatus();
  document.fonts.ready.then(() => { refitTexts(); clearTplThumbs(); draw(); });
  document.fonts.addEventListener?.('loadingdone', () => { refitTexts(); draw(); });
  initPhone();
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  maybeWelcome();
  initUpdates();
}
boot();

window.__studio = { state, assets, importFile: artworkFile }; // for debugging in the console
