// First-run explanation for a kindergarten teacher (shown once, and again from the guide tab)
import { h } from './util.js';
import { openModal } from './ui.js';

const KEY = 'ss_welcomed';
const STEPS = [
  ['🎨', 'בוחרים עיצוב', 'בלשונית "תבניות" – למשל "בת ישראל", "בן ישראל" או עיצוב של הסטודיו.'],
  ['📷', 'מעלים את התמונות של כל הילדים', 'מסמנים את כל התמונות בבת אחת (מהטלפון או מהמחשב). כדאי ששם הקובץ יהיה שם הילד – ואז השם מופיע לבד על העיצוב.'],
  ['🪄', 'האפליקציה עורכת לבד', 'משפרת אור וצבעים, מסירה רקע, גוזרת את הראש ומלבישה על הדמות. אפשר לתקן זום לכל ילד אם צריך.'],
  ['📄', 'מקבלים PDF אחד ארוך', 'בעמוד הראשון – דף הסבר לגרפיקאית עם רשימת כל הילדים. אחריו – כל הדפים מוכנים להדפסה.'],
  ['📤', 'שולחים לגרפיקאית', 'כפתור "שליחה לגרפיקאית" פותח את וואטסאפ עם הקובץ – בוחרים אותה ושולחים.'],
];

export function maybeWelcome() { if (!localStorage.getItem(KEY)) openWelcome(); }

export function openWelcome({ onStart } = {}) {
  const m = openModal({
    title: '👋 ברוכה הבאה לגבע ציוד לגן!',
    body: h('div', { style: { padding: '6px 20px 10px', maxWidth: '560px' } },
      h('p', { style: { margin: '0 0 14px', fontSize: '15px' } }, 'ככה מכינים מתנה מודפסת לכל ילדי הגן – בחמש דקות:'),
      ...STEPS.map(([ic, t, d], i) => h('div', { style: { display: 'flex', gap: '12px', alignItems: 'flex-start', marginBottom: '12px' } },
        h('div', { style: { fontSize: '28px', lineHeight: 1, width: '38px', textAlign: 'center' } }, ic),
        h('div', {}, h('b', { style: { fontSize: '15px' } }, `${i + 1}. ${t}`), h('div', { class: 'hint', style: { fontSize: '13px' } }, d)))),
      h('div', { class: 'callout', style: { marginTop: '6px' } }, '💡 התמונות של הילדים נשארות רק במכשיר שלך – לא עולות לשום מקום עד שאת שולחת את ה-PDF.')),
    foot: [h('button', { class: 'btn primary big', onclick: () => { localStorage.setItem(KEY, '1'); m.close(); onStart?.(); } }, 'בואי נתחיל ←')],
  });
  return m;
}
