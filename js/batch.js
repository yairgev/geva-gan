// Batch production: one template + photos of a whole class → print-ready sheets for every child
import { h, fill, toast, uid, createCanvas, canvasToBlob, downloadBlob, pngWithDPI, clamp } from './util.js';
import { openModal, slider, selectRow, checkRow } from './ui.js';
import { state } from './state.js';
import { addAssetFromBlob, getAsset } from './db.js';
import { thumbnail, fitText } from './render.js';
import { focusFace } from './faces.js';
import { headify } from './templates.js';
import { autoFx, autoEditOn } from './autoedit.js';
import { openWhatsAppSend } from './whatsapp.js';
import { renderCover } from './cover.js';
import { SIZE_PRESETS } from './state.js';
import { removeBg } from './bg.js';
import { PRINT_TYPES, renderSheet, sheetCapacity, designWithBleed, computeLayout, fullPageOpts } from './export.js';

const JSZIP = 'https://cdn.jsdelivr.net/npm/jszip@3.10.1/+esm';
const PAPERS = [['A4', 'A4'], ['A3', 'A3'], ['Letter', 'Letter']];

// Name from the file name – only if it looks like a real name (phones give IMG_1234, uuids, dates...)
const JUNK = /^(img|image|photo|pic|picture|dsc|pxl|wa|whatsapp|screenshot|scan|download|file|תמונה|צילום|מסך|ilovepdf|edited|copy|עותק)$/i;
const cleanName = f => {
  const all = f.replace(/\.[^.]+$/, '').replace(/[_\-.()\[\]]+/g, ' ').split(/\s+/).filter(Boolean);
  if (all.some(w => JUNK.test(w))) return ''; // camera / WhatsApp / screenshot names
  const words = all.filter(w => !/\d/.test(w) && w.length <= 15);
  const n = words.join(' ').trim();
  return /[\p{L}]{2}/u.test(n) && words.length <= 3 ? n : '';
};

export function openBatch({ files: initial, onClose } = {}) {
  const tpl = JSON.parse(JSON.stringify(state.doc));
  const slots = tpl.layers.filter(l => l.type === 'image' && l.slot);
  if (!slots.length) {
    toast('בעיצוב אין "מקום לתמונה". בחרו או ייבאו תבנית, או הוסיפו "➕ מקום לתמונה" בהגדרות העיצוב.', 'warn', { ms: 8000 });
    return;
  }
  const usesName = tpl.layers.some(l => l.type === 'text' && /\{שם\}/.test(l.text));
  const cutoutSlot = slots[0].mask === 'none' && slots[0].fit === 'contain';
  const rows = [];
  const o = {
    type: PRINT_TYPES.some(t => t.id === localStorage.getItem('ss_type')) ? localStorage.getItem('ss_type') : 'subhard',
    paper: 'A4', copies: 1, gap: 0.3, margin: 0.6, scale: 1, cut: false, cutOff: 0.3, marks: true, ruler: false, boost: 10, bleed: 0.2,
    removeBg: cutoutSlot, dpi: 300, cover: true,
  };
  const info = { gan: localStorage.getItem('ss_gan') || '', teacher: localStorage.getItem('ss_teacher') || '', notes: '' };
  const T = () => PRINT_TYPES.find(t => t.id === o.type);
  const applyType = () => { const t = T(); o.cut = t.cut; o.marks = !!t.defaults?.marks; o.bleed = t.defaults?.bleed || 0; };
  applyType();

  const list = h('div', { class: 'grid batch-list', style: { gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: '12px' } });
  const empty = h('div', { class: 'dropzone', style: { margin: '20px' }, onclick: () => fileIn.click() },
    h('div', { class: 'dz-icon' }, '🏫'), h('b', {}, 'הוסיפו את התמונות של כל הילדים'),
    h('div', { class: 'hint' }, 'אפשר לבחור הרבה תמונות ביחד או לגרור תיקייה שלמה. השם נלקח משם הקובץ (למשל "נועם כהן.jpg").'));
  const main = h('div', { class: 'ex-preview', style: { display: 'block', padding: '16px', overflow: 'auto' } }, empty, list);
  const fileIn = h('input', { type: 'file', accept: 'image/*', multiple: true, hidden: true });
  fileIn.addEventListener('change', () => { addFiles([...fileIn.files]); fileIn.value = ''; });
  main.addEventListener('dragover', e => { e.preventDefault(); e.stopPropagation(); });
  main.addEventListener('drop', e => { e.preventDefault(); e.stopPropagation(); addFiles([...e.dataTransfer.files]); });

  const summary = h('div', { class: 'quality' });
  const side = h('div', { class: 'ex-side' });

  // ---------- rows ----------
  let queue = Promise.resolve();
  function addFiles(files) {
    files = files.filter(f => f.type.startsWith('image/') || /\.(jpe?g|png|webp|heic)$/i.test(f.name));
    if (!files.length) return;
    for (const f of files) {
      const row = { id: uid(), file: f, name: usesName ? cleanName(f.name) : '', age: tpl.vars?.age || '', zoom: 1, dx: 0, dy: 0, status: 'ממתין...', assetId: null, baseCrop: null };
      rows.push(row);
      row.el = card(row);
      list.append(row.el);
      queue = queue.then(() => prepare(row));
    }
    upd();
  }

  async function prepare(row) {
    try {
      setStatus(row, 'טוען...');
      let a = await addAssetFromBlob(row.file);
      if (o.removeBg) {
        setStatus(row, '✨ מסיר רקע...');
        const out = await removeBg(a.blob, { model: 'isnet_fp16' });
        a = await addAssetFromBlob(out);
      }
      row.assetId = a.id;
      if (autoEditOn()) { setStatus(row, '🪄 משפר אור וצבעים...'); row.fx = await autoFx(a); }
      setStatus(row, slots[0].face ? '🎯 מאתר פנים...' : 'מוכן');
      await refresh(row, true);
      setStatus(row, row.faceOk === false ? '⚠️ לא זוהו פנים – כוונו ידנית' : '✓ מוכן', row.faceOk === false ? 'warn' : 'ok');
    } catch (e) {
      console.error(e);
      setStatus(row, '✗ לא הצלחתי לפתוח את הקובץ', 'bad');
      row.failed = true;
    }
    upd();
  }

  async function buildDoc(row, recompute = false) {
    const d = JSON.parse(JSON.stringify(tpl));
    for (const l of d.layers) l.id = uid();
    d.vars = { ...(tpl.vars || {}), name: row.name, age: row.age };
    const slot = d.layers.find(l => l.type === 'image' && l.slot);
    slot.assetId = row.assetId; slot.origAssetId = null;
    if (row.fx) slot.fx = row.fx;
    if (recompute || !row.baseCrop) {
      slot.crop = { z: 1, x: 0, y: 0 };
      if (slot.head) { try { row.faceOk = await headify(d, slot, { ai: true }); row.head = { assetId: slot.assetId, art: d.layers.filter(l => l.art?.skin).map(l => l.assetId) }; } catch { row.faceOk = false; } }
      else if (slot.face) row.faceOk = await focusFace(slot);
      row.baseCrop = { ...slot.crop }; row.fit = slot.fit;
    }
    if (slot.head && row.head && !recompute) { // reuse cut head + recoloured body
      slot.assetId = row.head.assetId; slot.headAsset = row.head.assetId;
      d.layers.filter(l => l.art?.skin).forEach((l, i) => { l.assetId = row.head.art[i] || l.assetId; });
    }
    slot.fit = row.fit;
    slot.crop = { z: row.baseCrop.z * row.zoom, x: row.baseCrop.x + row.dx, y: row.baseCrop.y + row.dy };
    for (const l of d.layers) if (l.type === 'text') fitText(l, d.vars);
    // other empty slots (e.g. sibling) are hidden in batch output
    for (const l of d.layers) if (l.slot && !l.assetId) l.visible = false;
    return d;
  }

  async function refresh(row, recompute = false) {
    if (!row.assetId) return;
    row.doc = await buildDoc(row, recompute);
    const c = thumbnail(row.doc, 420, { export: true });
    row.img.src = c.toDataURL('image/jpeg', 0.85);
  }

  function setStatus(row, t, cls = '') { row.statusEl.textContent = t; row.statusEl.className = 'badge ' + cls; }

  function card(row) {
    row.img = h('img', { alt: '', style: { width: '100%', aspectRatio: `${tpl.w} / ${tpl.h}`, objectFit: 'contain', background: 'repeating-conic-gradient(#eee 0 25%,#fff 0 50%) 0 0/12px 12px', borderRadius: '8px' } });
    row.statusEl = h('span', { class: 'badge' }, row.status);
    const nameIn = h('input', { type: 'text', value: row.name, placeholder: '✏️ כתבי את שם הילד', class: 'field' + (row.name ? '' : ' need') });
    nameIn.addEventListener('input', () => nameIn.classList.toggle('need', !nameIn.value.trim()));
    nameIn.addEventListener('change', () => { row.name = nameIn.value.trim(); refresh(row); });
    row.nameIn = nameIn;
    const nudge = (dx, dy) => () => { row.dx += dx; row.dy += dy; refresh(row); };
    const el = h('div', { class: 'card', style: { background: '#fff', margin: 0, boxShadow: '0 2px 10px rgba(0,0,0,.08)' } },
      row.img,
      h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '6px 0' } }, row.statusEl,
        h('button', { class: 'btn sm danger', title: 'הסרה', onclick: () => { rows.splice(rows.indexOf(row), 1); el.remove(); upd(); } }, '✕')),
      usesName ? nameIn : null,
      h('div', { style: { marginTop: '6px' } },
        slider('זום', 100, { min: 50, max: 300, unit: '%' }, v => { row.zoom = v / 100; }, () => refresh(row)),
        h('div', { class: 'btn-row' },
          h('button', { class: 'btn sm', onclick: nudge(0.04, 0) }, '→'), h('button', { class: 'btn sm', onclick: nudge(-0.04, 0) }, '←'),
          h('button', { class: 'btn sm', onclick: nudge(0, -0.04) }, '↑'), h('button', { class: 'btn sm', onclick: nudge(0, 0.04) }, '↓'),
          h('button', { class: 'btn sm', title: 'איפוס', onclick: () => { row.zoom = 1; row.dx = 0; row.dy = 0; refresh(row); } }, '↺'))));
    return el;
  }

  // ---------- names list ----------
  function pasteNames() {
    const ta = h('textarea', { rows: 12, placeholder: 'שם בכל שורה, לפי סדר התמונות' }, rows.map(r => r.name).join('\n'));
    const m = openModal({
      title: '📋 רשימת שמות', cls: 'dlg',
      body: h('div', {}, h('div', { class: 'hint', style: { marginBottom: '8px' } }, 'הדביקו רשימה (למשל מאקסל או מוואטסאפ) – שם בכל שורה. השמות ישובצו לפי סדר הכרטיסים.'), ta),
      foot: [h('button', { class: 'btn primary', onclick: () => {
        const names = ta.value.split(/\r?\n/).map(s => s.trim()).filter(Boolean);
        rows.forEach((r, i) => { if (names[i] != null) { r.name = names[i]; r.nameIn.value = names[i]; refresh(r); } });
        m.close();
      } }, 'החל'), h('button', { class: 'btn', onclick: () => m.close() }, 'ביטול')],
    });
  }

  function textIn(label, val, fn, multi = false) {
    const i = h(multi ? 'textarea' : 'input', { type: 'text', rows: 3, placeholder: multi ? 'למשל: להדפיס עד יום חמישי, 2 עותקים לנועם...' : '', style: { width: '100%', fontFamily: 'inherit' } });
    i.value = val; i.addEventListener('input', () => fn(i.value));
    return h('label', { style: { display: 'block', marginBottom: '8px', fontSize: '13px' } }, h('div', { class: 'hint' }, label), i);
  }

  // ---------- settings / summary ----------
  function upd() {
    empty.style.display = rows.length ? 'none' : '';
    const ready = rows.filter(r => r.doc).length;
    const cap = Math.max(1, sheetCapacity(tpl, o));
    const sheets = Math.ceil((ready * o.copies) / cap);
    fill(summary, h('span', {}, `${rows.length} ילדים • ${ready} מוכנים`), h('span', { class: 'badge ok' }, ready ? `${sheets} דפים (${cap} בדף)` : '—'));
  }
  function build() {
    fill(side, h('div', { class: 'batch-top' },
      h('h3', {}, '🏫 הפקה לכל הגן'),
      h('div', { class: 'hint', style: { marginBottom: '10px' } }, `התבנית: העיצוב הנוכחי (${tpl.w}×${tpl.h} ס״מ). כל ילד מקבל עותק משלו עם התמונה${usesName ? ' והשם' : ''} שלו.`),
      h('button', { class: 'btn primary big', onclick: () => fileIn.click() }, '📷 הוספת תמונות'),
      h('div', { style: { height: '6px' } }),
      usesName ? h('button', { class: 'btn big', onclick: pasteNames }, '📋 הדבקת רשימת שמות') : h('div', { class: 'hint' }, 'טיפ: הוסיפו לתבנית טקסט עם {שם} כדי שלכל ילד יופיע השם שלו.'),
      summary,
      checkRow('להסיר רקע מכל התמונות (AI)', o.removeBg, v => { o.removeBg = v; if (rows.length) toast('ההגדרה תחול על תמונות שיתווספו מעכשיו', 'info'); })),
      h('div', { class: 'batch-settings' },
      h('h4', {}, 'הדפסה'),
      selectRow('סוג', PRINT_TYPES.filter(t => t.id !== 'dtf').map(t => [t.id, t.name]), o.type, v => { o.type = v; applyType(); build(); }),
      selectRow('דף', PAPERS, o.paper, v => { o.paper = v; Object.assign(o, { margin: 0.6, gap: 0.3, scale: 1 }); applyType(); build(); }),
      selectRow('עותקים לכל ילד', [['1', '1'], ['2', '2'], ['3', '3']], String(o.copies), v => { o.copies = +v; upd(); }),
      slider('גלישה', Math.round(o.bleed * 10), { min: 0, max: 5, unit: ' מ״מ' }, v => { o.bleed = v / 10; upd(); }),
      checkRow('סימני חיתוך', o.marks, v => (o.marks = v)),
      checkRow('קו חיתוך מסביב', o.cut, v => { o.cut = v; upd(); }),
      h('div', { class: 'callout', style: { marginTop: '10px' } }, T().mirror ? '↔ יודפס במראה (נכון ל' + T().name + ')' : 'יודפס בלי מראה'),
      h('h4', {}, '📋 דף הסבר בתחילת ה-PDF'),
      checkRow('להוסיף דף הסבר לגרפיקאית', o.cover, v => { o.cover = v; build(); }),
      o.cover ? [
        textIn('שם הגן', info.gan, v => { info.gan = v; localStorage.setItem('ss_gan', v); }),
        textIn('שם הגננת', info.teacher, v => { info.teacher = v; localStorage.setItem('ss_teacher', v); }),
        textIn('הערות לגרפיקאית', info.notes, v => { info.notes = v; }, true),
      ] : null),
    );
    upd();
  }

  // ---------- output ----------
  function jobs() {
    const ready = rows.filter(r => r.doc);
    if (!ready.length) { toast('אין עדיין ילדים מוכנים', 'warn'); return null; }
    if (!computeLayout(tpl, { ...o, copies: 1 }).n) {
      const fp = fullPageOpts(tpl, o);
      if (fp.scale < 0.9) { toast(`העיצוב (${tpl.w}×${tpl.h} ס״מ) גדול מדף ${o.paper}. בחרו דף גדול יותר.`, 'bad', { ms: 7000 }); return null; }
      Object.assign(o, fp); build();
      toast(`העיצוב בגודל הדף – עובר ל"דף מלא" בלי שוליים (${Math.round(fp.scale * 100)}%). כבו "התאם לדף" במדפסת והדפיסו ללא שוליים.`, 'warn', { ms: 8000 });
    }
    const docs = [];
    for (const r of ready) for (let i = 0; i < o.copies; i++) docs.push(r.doc);
    return docs;
  }
  async function sheets(docs, dpi, onPage) {
    const cap = Math.max(1, sheetCapacity(tpl, o)), out = [];
    for (let i = 0; i < docs.length; i += cap) {
      onPage?.(i / cap + 1, Math.ceil(docs.length / cap));
      out.push(await renderSheet(docs.slice(i, i + cap), o, dpi, T()));
      await new Promise(r => setTimeout(r, 0));
    }
    return out;
  }
  async function makePDF(docs, say) {
      if (!window.jspdf) await new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://cdn.jsdelivr.net/npm/jspdf@4.2.1/dist/jspdf.umd.min.js'; s.onload = res; s.onerror = () => rej(new Error('ספריית PDF לא נטענה')); document.head.append(s); });
      let pdf = null;
      const cap = Math.max(1, sheetCapacity(tpl, o)), total = Math.ceil(docs.length / cap);
      if (o.cover) {
        say('מכין דף הסבר...');
        const ready = rows.filter(r => r.doc);
        const preset = SIZE_PRESETS.find(p => Math.abs(p.w - tpl.w) < 0.05 && Math.abs(p.h - tpl.h) < 0.05);
        const cover = await renderCover({
          ...info, type: T(), ruler: o.ruler, copies: o.copies, pages: total, paper: o.paper,
          product: (tpl.name && tpl.name !== 'העיצוב שלי' ? tpl.name + ' – ' : '') + (preset ? preset.name : 'עיצוב מותאם'),
          sizeText: `${tpl.w}×${tpl.h} ס״מ${o.scale && o.scale !== 1 ? ` (מודפס ב-${Math.round(o.scale * 100)}%)` : ''}${o.bleed ? ` + ${Math.round(o.bleed * 10)} מ״מ גלישה` : ''}`,
          kids: ready.map((r, i) => ({ name: r.name, page: Math.floor((i * o.copies) / cap) + 2 })),
          previewDoc: ready[0]?.doc,
        });
        pdf = new window.jspdf.jsPDF({ unit: 'cm', format: [21, 29.7], orientation: 'portrait', compress: true });
        pdf.addImage(cover.toDataURL('image/jpeg', 0.9), 'JPEG', 0, 0, 21, 29.7, undefined, 'FAST');
      }
      for (let i = 0; i < docs.length; i += cap) {
        say(`מכין דף ${i / cap + 1} מתוך ${total}...`);
        const { page, L } = await renderSheet(docs.slice(i, i + cap), o, o.dpi, T());
        const orient = L.W > L.H ? 'landscape' : 'portrait';
        if (!pdf) pdf = new window.jspdf.jsPDF({ unit: 'cm', format: [L.W, L.H], orientation: orient, compress: true });
        else pdf.addPage([L.W, L.H], orient);
        pdf.addImage(page.toDataURL('image/jpeg', 0.94), 'JPEG', 0, 0, L.W, L.H, undefined, 'FAST');
        await new Promise(r => setTimeout(r, 0));
      }
      return { blob: pdf.output('blob'), name: `${baseName()}_${rows.filter(r => r.doc).length}_ילדים.pdf`, total };
  }
  const baseName = () => (tpl.name && tpl.name !== 'העיצוב שלי' ? tpl.name : 'הפקה').replace(/[\\/:*?"<>|]/g, '');
  async function exportPDF() {
    const docs = jobs(); if (!docs) return;
    const t = toast('מכין PDF...', 'info', { ms: 600000 });
    try {
      const r = await makePDF(docs, x => { t.firstChild.textContent = x; });
      downloadBlob(r.blob, r.name);
      t.remove(); toast(`PDF עם ${r.total} דפים ירד ✓`, 'ok');
    } catch (e) { t.remove(); console.error(e); toast('שגיאה: ' + e.message, 'bad'); }
  }
  async function makeZip(say) {
      const ready = rows.filter(r => r.doc);
      const { default: JSZip } = await import(JSZIP);
      const zip = new JSZip();
      let i = 0;
      for (const r of ready) {
        i++; say(`מכין ${i} מתוך ${ready.length}...`);
        const c = designWithBleed(r.doc, 300, T().mirror, o.bleed);
        const blob = await pngWithDPI(await canvasToBlob(c, 'image/png'), 300);
        zip.file(`${String(i).padStart(2, '0')}_${(r.name || 'ילד').replace(/[\\/:*?"<>|]/g, '')}.png`, blob);
        await new Promise(res => setTimeout(res, 0));
      }
      return { blob: await zip.generateAsync({ type: 'blob' }), name: `${baseName()}_קבצים.zip` };
  }
  async function exportZip() {
    if (!rows.some(r => r.doc)) return toast('אין עדיין ילדים מוכנים', 'warn');
    const t = toast('מכין קבצים...', 'info', { ms: 600000 });
    try {
      const r = await makeZip(x => { t.firstChild.textContent = x; });
      downloadBlob(r.blob, r.name);
      t.remove(); toast('ZIP ירד ✓ – קובץ PNG לכל ילד (300 DPI)', 'ok');
    } catch (e) { t.remove(); console.error(e); toast('שגיאה: ' + e.message, 'bad'); }
  }
  function sendWhatsApp() {
    const docs = jobs(); if (!docs) return;
    const n = rows.filter(r => r.doc).length;
    openWhatsAppSend({
      caption: `היי! מצורפים ${n} עיצובים להדפסה (${T().name}).\nגודל ${tpl.w}×${tpl.h} ס״מ – להדפיס בגודל 100%${T().mirror ? ', הקובץ כבר במראה' : ''}.\nתודה! 🙏`,
      formats: [
        { id: 'pdf', label: `📄 PDF מוכן להדפסה – כל הילדים מסודרים על דפי ${o.paper}`, on: true, make: async say => { const r = await makePDF(jobs(), say); return [r]; } },
        { id: 'zip', label: '🗂️ ZIP – קובץ PNG נפרד לכל ילד (300 DPI, לעריכה אצלה)', on: false, make: async say => [await makeZip(say)] },
      ],
    });
  }
  async function printAll() {
    const docs = jobs(); if (!docs) return;
    const t = toast('מכין להדפסה...', 'info', { ms: 600000 });
    const pages = await sheets(docs, o.dpi, (a, b) => { t.firstChild.textContent = `מכין דף ${a} מתוך ${b}...`; });
    const urls = await Promise.all(pages.map(async p => URL.createObjectURL(await canvasToBlob(p.page, 'image/jpeg', 0.95))));
    const L = pages[0].L;
    const ifr = h('iframe', { style: { position: 'fixed', right: '0', bottom: '0', width: '0', height: '0', border: '0' } });
    document.body.append(ifr);
    const d = ifr.contentDocument;
    d.open();
    d.write(`<!doctype html><html><head><style>@page{size:${L.W}cm ${L.H}cm;margin:0}html,body{margin:0}img{display:block;width:${L.W}cm;height:${L.H}cm;page-break-after:always}</style></head><body>${urls.map(u => `<img src="${u}">`).join('')}</body></html>`);
    d.close();
    await Promise.all([...d.images].map(im => im.complete ? 0 : new Promise(r => (im.onload = r))));
    t.remove();
    ifr.contentWindow.focus(); ifr.contentWindow.print();
    setTimeout(() => { ifr.remove(); urls.forEach(URL.revokeObjectURL); }, 180000);
  }

  if (initial?.length) setTimeout(() => addFiles(initial), 0);
  openModal({
    title: '🏫 הפקה לכל הגן – תבנית אחת, הרבה ילדים', cls: 'ex batch', closeOnEsc: false, onClose,
    body: h('div', { class: 'batch-body', style: { display: 'flex', flex: 1, minHeight: 0 } }, side, main, fileIn),
    foot: [
      h('button', { class: 'btn primary', onclick: exportPDF }, '⬇️ PDF של כל הדפים'),
      h('button', { class: 'btn', onclick: printAll }, '🖨️ הדפסה'),
      h('button', { class: 'btn', onclick: exportZip }, '🗂️ ZIP – קובץ לכל ילד'),
      h('button', { class: 'btn wa', onclick: sendWhatsApp }, '📤 שליחה לגרפיקאית'),
      h('span', { class: 'grow' }),
      h('span', { class: 'hint' }, 'בחלון ההדפסה: גודל 100%'),
    ],
  });
  build();
  void getAsset; void clamp; void createCanvas;
}
