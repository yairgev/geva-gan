// IndexedDB storage + in-memory image assets
import { uid, loadImage, canvasToBlob, createCanvas } from './util.js';

let dbp;
function open() {
  if (dbp) return dbp;
  dbp = new Promise((res, rej) => {
    const r = indexedDB.open('shirt-studio', 1);
    r.onupgradeneeded = () => {
      const d = r.result;
      for (const s of ['assets', 'templates', 'library', 'kv']) if (!d.objectStoreNames.contains(s)) d.createObjectStore(s);
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
function tx(store, mode, fn) {
  return open().then(d => new Promise((res, rej) => {
    const t = d.transaction(store, mode);
    const req = fn(t.objectStore(store));
    t.oncomplete = () => res(req && req.result);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error);
  }));
}
export const dbPut = (store, key, val) => tx(store, 'readwrite', s => s.put(val, key));
export const dbGet = (store, key) => tx(store, 'readonly', s => s.get(key));
export const dbDel = (store, key) => tx(store, 'readwrite', s => s.delete(key));
export const dbAll = store => tx(store, 'readonly', s => s.getAll());

// ---------- assets ----------
export const assets = new Map(); // id -> { id, blob, url, img, w, h, type }
const pending = new Map();
const MAX_SIDE = 4200;

export async function addAssetFromBlob(blob, { id = uid(), persist = true, maxSide = MAX_SIDE } = {}) {
  let url = URL.createObjectURL(blob);
  let img;
  try { img = await loadImage(url); }
  catch (e) { URL.revokeObjectURL(url); throw e; }
  let w = img.naturalWidth || img.width, hgt = img.naturalHeight || img.height;
  if (blob.type !== 'image/svg+xml' && Math.max(w, hgt) > maxSide) {
    const k = maxSide / Math.max(w, hgt);
    const c = createCanvas(w * k, hgt * k), x = c.getContext('2d');
    x.imageSmoothingQuality = 'high';
    x.drawImage(img, 0, 0, c.width, c.height);
    const jpeg = blob.type === 'image/jpeg';
    blob = await canvasToBlob(c, jpeg ? 'image/jpeg' : 'image/png', 0.95);
    URL.revokeObjectURL(url);
    url = URL.createObjectURL(blob);
    img = await loadImage(url);
    w = c.width; hgt = c.height;
  }
  const a = { id, blob, url, img, w, h: hgt, type: blob.type };
  assets.set(id, a);
  if (persist) await dbPut('assets', id, blob).catch(() => {});
  return a;
}

export async function addAssetFromCanvas(canvas, opts) {
  return addAssetFromBlob(await canvasToBlob(canvas, 'image/png'), opts);
}

export function getAsset(id) {
  if (!id) return Promise.resolve(null);
  if (assets.has(id)) return Promise.resolve(assets.get(id));
  if (pending.has(id)) return pending.get(id);
  const p = dbGet('assets', id)
    .then(blob => (blob ? addAssetFromBlob(blob, { id, persist: false }) : null))
    .catch(() => null)
    .finally(() => pending.delete(id));
  pending.set(id, p);
  return p;
}

export async function ensureDocAssets(doc) {
  const ids = new Set();
  for (const l of doc.layers) { if (l.assetId) ids.add(l.assetId); if (l.origAssetId) ids.add(l.origAssetId); if (l.maskAssetId) ids.add(l.maskAssetId); }
  await Promise.all([...ids].map(getAsset));
}
