// Modal + form helpers
import { $, h, fmt } from './util.js';

export function openModal({ title, cls = '', body, foot, onClose, closeOnEsc = true }) {
  let closed = false;
  const back = h('div', { class: 'modal-back' });
  const m = h('div', { class: 'modal ' + cls },
    h('div', { class: 'modal-head' }, h('h2', {}, title), h('button', { class: 'btn ghost icon', title: 'סגירה', onclick: () => close() }, '✕')),
    h('div', { class: 'modal-body' }, body),
    foot ? h('div', { class: 'modal-foot' }, foot) : null);
  back.append(m);
  $('#modalRoot').append(back);
  const esc = e => { if (e.key === 'Escape' && closeOnEsc) close(); };
  window.addEventListener('keydown', esc);
  function close(v) {
    if (closed) return; closed = true;
    window.removeEventListener('keydown', esc);
    back.remove();
    onClose?.(v);
  }
  return { close, el: m };
}
export const modalOpen = () => !!$('#modalRoot').children.length;

export function askText(title, label, def = '') {
  return new Promise(res => {
    const inp = h('input', { class: 'field', type: 'text', value: def, style: { width: '100%' } });
    const ok = () => { const v = inp.value.trim(); m.close(); res(v || null); };
    inp.addEventListener('keydown', e => { if (e.key === 'Enter') ok(); });
    const m = openModal({
      title, cls: 'dlg',
      body: h('div', {}, h('div', { class: 'hint', style: { marginBottom: '8px' } }, label), inp),
      foot: [h('button', { class: 'btn primary', onclick: ok }, 'אישור'), h('button', { class: 'btn', onclick: () => { m.close(); res(null); } }, 'ביטול')],
      onClose: () => res(null),
    });
    setTimeout(() => { inp.focus(); inp.select(); }, 30);
  });
}

export function askChoice(title, text, choices) {
  return new Promise(res => {
    const m = openModal({
      title, cls: 'dlg',
      body: h('div', {},
        h('div', { class: 'hint', style: { marginBottom: '12px', fontSize: '14px' }, html: text }),
        choices.map(c => h('button', { class: 'ptype', style: { width: '100%', textAlign: 'right', background: '#fff' }, onclick: () => { m.close(); res(c.value); } },
          h('b', {}, c.label), c.desc ? h('small', {}, c.desc) : null))),
      onClose: () => res(null),
    });
  });
}

export function confirmBox(title, text, okLabel = 'אישור', danger = false) {
  return new Promise(res => {
    const m = openModal({
      title, cls: 'dlg', body: h('div', { class: 'hint', style: { fontSize: '14px' }, html: text }),
      foot: [h('button', { class: 'btn ' + (danger ? 'danger' : 'primary'), onclick: () => { m.close(); res(true); } }, okLabel),
        h('button', { class: 'btn', onclick: () => { m.close(); res(false); } }, 'ביטול')],
      onClose: () => res(false),
    });
  });
}

// ---------- form rows ----------
export function slider(label, value, { min = 0, max = 100, step = 1, digits = 0, unit = '' } = {}, onInput, onChange) {
  const val = h('span', { class: 'val' }, fmt(value, digits) + unit);
  const inp = h('input', { type: 'range', min, max, step, value });
  inp.addEventListener('input', () => { val.textContent = fmt(+inp.value, digits) + unit; onInput(+inp.value); });
  inp.addEventListener('change', () => onChange && onChange(+inp.value));
  inp.addEventListener('dblclick', () => { const d = min < 0 ? 0 : min; inp.value = d; inp.dispatchEvent(new Event('input')); inp.dispatchEvent(new Event('change')); });
  return h('label', { class: 'row', title: 'דאבל-קליק לאיפוס' }, h('span', {}, label), inp, val);
}
export function colorRow(label, value, onInput, onChange, extra) {
  const inp = h('input', { type: 'color', value: value || '#000000' });
  inp.addEventListener('input', () => onInput(inp.value));
  inp.addEventListener('change', () => onChange && onChange(inp.value));
  return h('label', { class: 'row' }, h('span', {}, label), inp, extra || h('span', { style: { flex: 1 } }));
}
export function selectRow(label, options, value, onChange) {
  const s = h('select', {}, options.map(([v, t]) => h('option', { value: v, selected: v === value }, t)));
  s.addEventListener('change', () => onChange(s.value));
  return h('label', { class: 'row' }, h('span', {}, label), s);
}
export function checkRow(label, value, onChange) {
  const c = h('input', { type: 'checkbox', checked: value });
  c.addEventListener('change', () => onChange(c.checked));
  return h('label', { class: 'chk', style: { marginBottom: '8px', fontSize: '13px' } }, c, label);
}
export function seg(options, value, onChange) {
  const wrap = h('div', { class: 'seg' });
  for (const [v, t] of options) {
    const b = h('button', { class: v === value ? 'on' : '', onclick: () => { [...wrap.children].forEach(x => x.classList.remove('on')); b.classList.add('on'); onChange(v); } }, t);
    wrap.append(b);
  }
  return wrap;
}
