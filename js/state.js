// Document model, selection, undo/redo, autosave
import { uid, debounce } from './util.js';
import { dbPut } from './db.js';

const listeners = {};
export const on = (ev, fn) => (listeners[ev] ||= []).push(fn);
export const emit = (ev, ...a) => (listeners[ev] || []).forEach(f => f(...a));

// Print-area presets (cm). Most home transfer paper is A4, so the default fits A4.
export const SIZE_PRESETS = [
  { id: 'kid-s', name: 'ילדים 2–5', w: 16, h: 20, note: 'נכנס ב-A4' },
  { id: 'kid', name: 'ילדים 6–10', w: 19, h: 24, note: 'נכנס ב-A4' },
  { id: 'a4', name: 'A4 מלא (נוער / מבוגר)', w: 19, h: 27, note: 'נכנס ב-A4' },
  { id: 'adult', name: 'מבוגר גדול', w: 27, h: 35, note: 'דורש A3' },
  { id: 'pocket', name: 'סמל כיס / לב', w: 9, h: 9, note: 'כמה עותקים בדף' },
  { id: 'baby', name: 'בגד גוף תינוק', w: 12, h: 14, note: 'כמה עותקים בדף' },
  { id: 'bag', name: 'תיק בד / כרית', w: 25, h: 25, note: 'דורש A3' },
  { id: 'placemat', name: 'פלייסמט A4 לרוחב', w: 29.7, h: 21, note: 'סובלימציה' },
  { id: 'placemat-l', name: 'פלייסמט גדול', w: 43, h: 30, note: 'A3+' },
  { id: 'magnet', name: 'מגנט', w: 9, h: 6, note: 'כמה בדף' },
  { id: 'mug', name: 'ספל (עוטף)', w: 20, h: 8.5, note: 'סובלימציה' },
  { id: 'puzzle', name: 'פאזל A4', w: 29, h: 20, note: 'סובלימציה' },
  { id: 'coaster', name: 'תחתית לכוס', w: 9.5, h: 9.5, note: 'כמה בדף' },
];

export function newDoc(w = 19, h = 24) {
  return { v: 1, name: 'העיצוב שלי', w, h, bg: null, vars: { name: 'נועם', age: '5' }, layers: [] };
}

export const state = { doc: newDoc(), sel: null, showGuides: true };

export function imageLayer(p = {}) {
  return {
    id: uid(), type: 'image', name: 'תמונה', x: 0, y: 0, w: 10, h: 10, rot: 0, opacity: 1,
    flipX: false, flipY: false, visible: true, locked: false,
    assetId: null, origAssetId: null, slot: false, userPhoto: false, hint: '',
    mask: 'none', fit: 'cover', crop: { z: 1, x: 0, y: 0 },
    fx: { b: 0, c: 0, s: 0, warm: 0, gray: 0, sepia: 0 },
    stroke: { w: 0, color: '#ffffff' }, shadow: false,
    ...p,
  };
}

export function textLayer(p = {}) {
  return {
    id: uid(), type: 'text', name: 'טקסט', x: 0, y: 0, w: 4, h: 2, rot: 0, opacity: 1,
    flipX: false, flipY: false, visible: true, locked: false,
    text: 'טקסט', font: 'Rubik', weight: 900, size: 2, color: '#ff3b6b', color2: null,
    strokeColor: '#ffffff', strokeW: 0, curve: 0, lineH: 1.1, shadow: false,
    ...p,
  };
}

export const selected = () => state.doc.layers.find(l => l.id === state.sel) || null;
export const findLayer = id => state.doc.layers.find(l => l.id === id) || null;

export function select(id) {
  if (state.sel === id) return;
  state.sel = id;
  emit('select');
}

// ---------- history ----------
let undoStack = [], redoStack = [];
let last = JSON.stringify(state.doc);

export function commit() {
  const now = JSON.stringify(state.doc);
  if (now === last) return;
  undoStack.push(last);
  if (undoStack.length > 100) undoStack.shift();
  redoStack = [];
  last = now;
  emit('history');
  emit('layers');
  autosave();
}
function restore(json) {
  last = json;
  state.doc = JSON.parse(json);
  if (!findLayer(state.sel)) state.sel = null;
  emit('doc');
  emit('history');
  autosave();
}
export function undo() { if (undoStack.length) { redoStack.push(last); restore(undoStack.pop()); } }
export function redo() { if (redoStack.length) { undoStack.push(last); restore(redoStack.pop()); } }
export const canUndo = () => undoStack.length > 0;
export const canRedo = () => redoStack.length > 0;

export function replaceDoc(doc, { resetHistory = false } = {}) {
  if (!doc.vars) doc.vars = { name: '', age: '' };
  if (resetHistory) { undoStack = []; redoStack = []; last = JSON.stringify(doc); state.doc = doc; state.sel = null; emit('doc'); emit('history'); autosave(); return; }
  state.doc = doc;
  state.sel = null;
  commit();
  emit('doc');
}

export const autosave = debounce(() => { dbPut('kv', 'autosave', JSON.stringify(state.doc)).catch(() => {}); }, 700);

// text with personalization tokens {שם} {גיל}
export function resolveText(text, vars = state.doc.vars || {}) {
  const t = String(text ?? '')
    .replace(/\{שם\}/g, vars.name || '')
    .replace(/\{גיל\}/g, vars.age || '');
  // an empty name must not leave dangling separators ("• חג שמח")
  return t.replace(/^[\s•·|\-–—,]+|[\s•·|\-–—,]+$/g, '').replace(/\s{2,}/g, ' ');
}
