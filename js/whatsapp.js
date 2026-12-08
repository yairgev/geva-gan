// "Send to the graphic designer on WhatsApp" – via the local bridge in serve.py (→ ~/whatsapp-mcp)
import { h, fill, toast, downloadBlob } from './util.js';
import { openModal } from './ui.js';

const API = (p, opts = {}) => fetch('/api/wa/' + p, { ...opts, headers: { 'X-Studio': '1', ...(opts.headers || {}) } })
  .then(async r => { const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || 'שגיאה ' + r.status); return j; });

const KEY = 'ss_wa_contact';
const saved = () => { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } };

/**
 * formats: [{ id, label, make: async (onProgress) => [{ blob, name }] , on: bool }]
 * caption: default message text
 */
export function openWhatsAppSend({ title = 'שליחה לגרפיקאית', formats, caption = '' }) {
  let contact = saved();
  const chosen = new Set(formats.filter(f => f.on).map(f => f.id));
  const status = h('div', { class: 'hint' }, 'בודק חיבור לוואטסאפ...');
  const who = h('div');
  const results = h('div', { class: 'grid', style: { gap: '4px', marginTop: '6px' } });
  const search = h('input', { type: 'text', placeholder: 'חיפוש איש קשר (שם או מספר)...', style: { width: '100%' } });
  const msg = h('textarea', { rows: 4, style: { width: '100%', fontFamily: 'inherit' } }); msg.value = caption;
  const sendBtn = h('button', { class: 'btn primary', onclick: send }, '📲 שלח עכשיו');
  let connected = false, mode = 'checking', prepared = null;

  function drawWho() {
    if (mode === 'share') {
      fill(who, h('div', { class: 'hint' }, 'הקובץ יוכן, ואז ייפתח חלון שיתוף – בוחרים וואטסאפ ואת הגרפיקאית. (במחשב בלי חלון שיתוף: הקובץ יורד ונפתח וואטסאפ, ומצרפים אותו.)'));
      sendBtn.disabled = false;
      return;
    }
    fill(who, contact
      ? h('div', { class: 'callout', style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center' } },
        h('div', {}, h('b', {}, '👩‍🎨 ' + contact.name), h('div', { class: 'hint' }, contact.phone ? '+' + contact.phone : '')),
        h('button', { class: 'btn sm', onclick: () => { contact = null; drawWho(); search.focus(); } }, 'החלף'))
      : h('div', {}, h('label', { class: 'hint' }, 'למי לשלוח? (נשמר לפעם הבאה)'), search, results));
    sendBtn.disabled = !contact || !connected;
  }
  let tmr;
  search.addEventListener('input', () => {
    clearTimeout(tmr);
    tmr = setTimeout(async () => {
      const q = search.value.trim();
      if (!q) return fill(results);
      try {
        const list = await API('contacts?q=' + encodeURIComponent(q));
        fill(results, (list.length ? list : []).slice(0, 8).map(c => h('button', {
          class: 'btn sm', style: { justifyContent: 'flex-start', textAlign: 'right' },
          onclick: () => { contact = { to: c.jid || c.phone, name: c.name || c.phone, phone: c.phone }; localStorage.setItem(KEY, JSON.stringify(contact)); drawWho(); },
        }, `${c.name || ''} ${c.phone ? '· +' + c.phone : ''}`)),
        !list.length && /^\+?\d[\d\s-]{7,}$/.test(q) ? h('button', { class: 'btn sm', onclick: () => {
          let p = q.replace(/\D/g, ''); if (p.startsWith('0')) p = '972' + p.slice(1);
          contact = { to: p, name: '+' + p, phone: p }; localStorage.setItem(KEY, JSON.stringify(contact)); drawWho();
        } }, `שלח למספר ${q}`) : null,
        !list.length && !/\d{7}/.test(q) ? h('div', { class: 'hint' }, 'לא נמצא. אפשר להקליד מספר טלפון.') : null);
      } catch (e) { fill(results, h('div', { class: 'hint' }, e.message)); }
    }, 250);
  });

  const m = openModal({
    title: '📲 ' + title,
    body: h('div', { style: { padding: '4px 18px 8px', minWidth: '380px', maxWidth: '540px' } },
      status, who,
      h('h4', { style: { margin: '14px 0 6px' } }, 'מה לשלוח'),
      ...formats.map(f => { const c = h('input', { type: 'checkbox', checked: chosen.has(f.id) }); c.onchange = () => { c.checked ? chosen.add(f.id) : chosen.delete(f.id); if (prepared) { prepared = null; sendBtn.textContent = '📄 הכנת הקובץ'; } }; return h('label', { class: 'chk', style: { display: 'flex', gap: '6px', marginBottom: '6px' } }, c, f.label); }),
      h('h4', { style: { margin: '14px 0 6px' } }, 'הודעה'), msg),
    foot: [sendBtn, h('button', { class: 'btn', onclick: () => m.close() }, 'ביטול')],
  });
  drawWho();

  const shareMode = () => {
    mode = 'share';
    status.textContent = '📤 שליחה דרך חלון השיתוף של המכשיר';
    status.style.color = '';
    sendBtn.textContent = '📄 הכנת הקובץ';
    drawWho();
  };
  API('status').then(s => {
    if (!s.connected) return shareMode(); // no direct line from this device – use the share sheet
    mode = 'direct'; connected = true;
    status.textContent = '✅ וואטסאפ מחובר – נשלח ישירות';
    status.style.color = 'var(--ok, #16a34a)';
    drawWho();
  }).catch(shareMode);

  async function makeAll(t) {
    const files = [];
    for (const f of formats.filter(f => chosen.has(f.id))) files.push(...await f.make(txt => { t.firstChild.textContent = txt; }));
    return files;
  }
  async function share() {
    if (prepared) { // second click: still inside the user's tap, so the share sheet is allowed
      const files = prepared.map(f => new File([f.blob], f.name, { type: f.blob.type || 'application/pdf' }));
      const text = msg.value.trim();
      try {
        if (navigator.canShare?.({ files })) {
          await navigator.share({ files, text });
          m.close(); toast('✓ נשלח', 'ok');
          return;
        }
      } catch (e) { if (e.name === 'AbortError') return; console.warn(e); }
      prepared.forEach(f => downloadBlob(f.blob, f.name));
      window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank');
      m.close();
      toast('הקובץ ירד ✓ בוואטסאפ: בוחרים את הגרפיקאית ומצרפים את הקובץ (📎) מתיקיית ההורדות', 'ok', { ms: 12000 });
      return;
    }
    if (!chosen.size) return toast('בחרו מה לשלוח', 'warn');
    const t = toast('מכין קובץ...', 'info', { ms: 900000 });
    sendBtn.disabled = true;
    try {
      prepared = await makeAll(t);
      t.remove();
      const mb = prepared.reduce((a, f) => a + f.blob.size, 0) / 1048576;
      sendBtn.textContent = `📤 שליחה בוואטסאפ (${mb.toFixed(1)}MB)`;
      sendBtn.disabled = false;
      toast('הקובץ מוכן – לחצו "שליחה בוואטסאפ"', 'ok');
    } catch (e) { t.remove(); sendBtn.disabled = false; console.error(e); toast('שגיאה: ' + e.message, 'bad', { ms: 9000 }); }
  }

  async function send() {
    if (mode === 'share') return share();
    if (!contact || !chosen.size) return toast('בחרו איש קשר ומה לשלוח', 'warn');
    const t = toast('מכין קבצים...', 'info', { ms: 900000 });
    sendBtn.disabled = true;
    try {
      const files = await makeAll(t);
      const big = files.find(f => f.blob.size > 100 * 1024 * 1024);
      if (big) throw new Error(`הקובץ ${big.name} גדול מ-100MB. נסו לשלוח PDF במקום ZIP.`);
      for (let i = 0; i < files.length; i++) {
        const f = files[i];
        t.firstChild.textContent = `שולח ${i + 1} מתוך ${files.length} ל${contact.name}... (${(f.blob.size / 1048576).toFixed(1)}MB)`;
        const qs = new URLSearchParams({ to: contact.to, name: f.name, caption: i === 0 ? msg.value.trim() : '' });
        await API('send-file?' + qs, { method: 'POST', body: f.blob, headers: { 'Content-Type': 'application/octet-stream' } });
      }
      t.remove(); m.close();
      toast(`✓ נשלח ל${contact.name} בוואטסאפ (${files.length} ${files.length === 1 ? 'קובץ' : 'קבצים'})`, 'ok', { ms: 7000 });
    } catch (e) {
      t.remove(); sendBtn.disabled = false; console.error(e);
      toast('השליחה נכשלה: ' + e.message, 'bad', { ms: 9000 });
    }
  }
}
