// Studio templates (shipped with the site to every teacher) + "new version available" notice
// + owner-only publishing, which works only when the app runs locally through serve.py.
import { toast, dataURLToBlob, blobToDataURL } from './util.js';
import { addAssetFromBlob, getAsset } from './db.js';
import { thumbnail } from './render.js';

const nocache = { cache: 'no-store' };
let current = null;

export function initUpdates() {
  const check = async () => {
    try {
      const v = (await (await fetch('version.json', nocache)).json()).version;
      if (current == null) current = v;
      else if (v !== current) {
        current = v;
        toast('✨ יש עדכון חדש לסטודיו (עיצובים / שיפורים)', 'info', { ms: 600000, action: { label: '🔄 עדכון עכשיו', fn: () => location.reload() } });
      }
    } catch { /* offline or no version file */ }
  };
  check();
  setInterval(check, 10 * 60 * 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) check(); });
}

// ---------- studio templates ----------
export async function listStudioTemplates() {
  try { return (await (await fetch('templates/index.json', nocache)).json()).templates || []; } catch { return []; }
}

export async function loadStudioTemplate(entry) {
  const t = await (await fetch('templates/' + entry.file, nocache)).json();
  for (const [id, url] of Object.entries(t.assets || {})) {
    if (!(await getAsset(id))) await addAssetFromBlob(await dataURLToBlob(url), { id });
  }
  return { ...entry, doc: t.doc };
}

// ---------- owner tools (only via local serve.py) ----------
const api = (p, body) => fetch('/api/' + p, { method: body ? 'POST' : 'GET', headers: { 'X-Studio': '1', 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) })
  .then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'שגיאה ' + r.status); return j; });

let ownerP = null;
export const isOwner = () => (ownerP ??= api('studio/info').then(j => !!j.owner).catch(() => false));

export async function publishTemplate(t) {
  const ids = new Set();
  for (const l of t.doc.layers) for (const k of ['assetId', 'origAssetId', 'maskAssetId']) if (l[k] && !l.userPhoto) ids.add(l[k]);
  // photo slots ship empty: never publish a child's photo
  const doc = JSON.parse(JSON.stringify(t.doc));
  for (const l of doc.layers) if (l.userPhoto || l.slot) { l.assetId = null; l.origAssetId = null; l.headAsset = null; l.headSrc = null; }
  for (const l of doc.layers) if (l.maskAssetId) ids.add(l.maskAssetId);
  const assets = {};
  for (const id of ids) {
    if (!doc.layers.some(l => l.assetId === id || l.maskAssetId === id)) continue;
    const a = await getAsset(id); if (a) assets[id] = await blobToDataURL(a.blob);
  }
  // fresh preview from the photo-less doc (the saved thumb may show a child)
  const thumb = thumbnail(doc, 380).toDataURL('image/png');
  return api('studio/publish', { id: t.id, name: t.name, thumb, doc, assets });
}
export const unpublishTemplate = id => api('studio/publish', { remove: id });
export const deploy = () => api('studio/deploy', {});
