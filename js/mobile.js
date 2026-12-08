// Phone mode for the kindergarten teacher: pick a design → add all the kids' photos → PDF → send.
// Reuses the batch production screen (which goes full-screen on phones).
import { h, fill, toast } from './util.js';
import { replaceDoc, newDoc } from './state.js';
import { BUILTIN, buildBuiltin, applyUserTemplate } from './templates.js';
import { listStudioTemplates, loadStudioTemplate } from './updates.js';
import { builtinThumb } from './panels.js';
import { ensureDocAssets } from './db.js';
import { openBatch } from './batch.js';
import { openWelcome } from './welcome.js';

export const isPhone = () => matchMedia('(max-width: 760px)').matches && sessionStorage.getItem('ss_desktop') !== '1';

export function initPhone() {
  if (!isPhone()) return false;
  document.body.classList.add('phone');
  showHome();
  return true;
}

async function start(make, name) {
  const t = toast('פותח את העיצוב...', 'info', { ms: 30000 });
  try {
    await make();
    t.remove();
    openBatch({});
  } catch (e) { t.remove(); console.error(e); toast('לא הצלחתי לפתוח את העיצוב: ' + e.message, 'bad'); }
}

async function showHome() {
  const studio = await listStudioTemplates();
  const grid = h('div', { class: 'tgrid' });
  const card = (img, name, onclick) => h('button', { class: 'tcard', onclick }, img, h('div', {}, name));

  for (const t of studio) {
    grid.append(card(h('img', { src: 'templates/' + t.thumb, alt: '' }), '⭐ ' + t.name, () => start(async () => {
      const full = await loadStudioTemplate(t);
      const d = newDoc(full.doc.w, full.doc.h); d.name = t.name;
      replaceDoc(d, { resetHistory: true });
      await applyUserTemplate(full);
      await ensureDocAssets((await import('./state.js')).state.doc);
    })));
  }
  for (const t of BUILTIN.filter(t => t.id !== 'blank')) {
    const img = h('img', { alt: '' });
    builtinThumb(t).then(u => (img.src = u));
    grid.append(card(img, `${t.emoji} ${t.name}`, () => start(async () => {
      const d = newDoc(); d.name = t.name;
      d.layers = await buildBuiltin(t, [], d);
      replaceDoc(d, { resetHistory: true });
      await ensureDocAssets(d);
    })));
  }

  const home = h('div', { class: 'mhome' },
    h('div', { class: 'mhome-top' }, h('div', { class: 'logo' }, '👕'), h('div', {}, h('h1', {}, 'גבע ציוד לגן'), h('div', { class: 'hint' }, 'מתנה מודפסת לכל ילד – מהטלפון'))),
    h('div', { class: 'steps3' },
      h('div', {}, h('b', {}, '🎨'), '1. בוחרים עיצוב'),
      h('div', {}, h('b', {}, '📷'), '2. תמונות הילדים'),
      h('div', {}, h('b', {}, '📤'), '3. שולחים')),
    h('h2', {}, 'בחרי עיצוב'),
    grid,
    h('div', { class: 'links' },
      h('button', { class: 'btn', onclick: () => openWelcome() }, '👋 איך זה עובד'),
      h('button', { class: 'btn ghost', onclick: () => { sessionStorage.setItem('ss_desktop', '1'); home.remove(); document.body.classList.remove('phone'); } }, '🖥️ עורך מלא')));
  document.body.append(home);
}
