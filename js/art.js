// Built-in vector artwork (SVG strings). Everything is drawn here — no external images.
const PX = 150; // intrinsic px per cm, comfortably above 300dpi (118 px/cm) for crisp print

const svg = (wcm, hcm, vb, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(wcm * PX)}" height="${Math.round(hcm * PX)}" viewBox="${vb}">${body}</svg>`;

export function shade(hex, k) { // k<0 darker, k>0 lighter
  const n = parseInt(hex.slice(1), 16); let r = n >> 16, g = (n >> 8) & 255, b = n & 255;
  const f = c => Math.round(k < 0 ? c * (1 + k) : c + (255 - c) * k);
  return '#' + [f(r), f(g), f(b)].map(v => v.toString(16).padStart(2, '0')).join('');
}
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function starPts(cx, cy, n, r1, r2, rot = -90) {
  const p = [];
  for (let i = 0; i < n * 2; i++) {
    const a = (rot + (i * 180) / n) * Math.PI / 180, r = i % 2 ? r2 : r1;
    p.push((cx + Math.cos(a) * r).toFixed(1) + ',' + (cy + Math.sin(a) * r).toFixed(1));
  }
  return p.join(' ');
}
const sparklePath = (x, y, r) =>
  `M${x},${y - r} C${x + r * .12},${y - r * .12} ${x + r * .12},${y - r * .12} ${x + r},${y} C${x + r * .12},${y + r * .12} ${x + r * .12},${y + r * .12} ${x},${y + r} C${x - r * .12},${y + r * .12} ${x - r * .12},${y + r * .12} ${x - r},${y} C${x - r * .12},${y - r * .12} ${x - r * .12},${y - r * .12} ${x},${y - r}Z`;
const heartPath = (x, y, s) => // centered heart of width s
  `M${x},${y + s * .42} C${x - s * .38},${y + s * .15} ${x - s * .5},${y - s * .05} ${x - s * .5},${y - s * .2} C${x - s * .5},${y - s * .4} ${x - s * .3},${y - s * .5} ${x - s * .2},${y - s * .5} C${x - s * .1},${y - s * .5} ${x - s * .03},${y - s * .44} ${x},${y - s * .34} C${x + s * .03},${y - s * .44} ${x + s * .1},${y - s * .5} ${x + s * .2},${y - s * .5} C${x + s * .3},${y - s * .5} ${x + s * .5},${y - s * .4} ${x + s * .5},${y - s * .2} C${x + s * .5},${y - s * .05} ${x + s * .38},${y + s * .15} ${x},${y + s * .42}Z`;


const BLUE = '#0038b8';
const davidStar = (cx, cy, r, stroke, sw, fill = 'none') =>
  `<g fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round"><polygon points="${[0, 120, 240].map(a => { const t = (a - 90) * Math.PI / 180; return (cx + Math.cos(t) * r).toFixed(1) + ',' + (cy + Math.sin(t) * r).toFixed(1); }).join(' ')}"/><polygon points="${[60, 180, 300].map(a => { const t = (a - 90) * Math.PI / 180; return (cx + Math.cos(t) * r).toFixed(1) + ',' + (cy + Math.sin(t) * r).toFixed(1); }).join(' ')}"/></g>`;
// waving Israeli flag in a 600x420 box (pole on the left)
const flagIL = (ox = 0, oy = 0, k = 1, pole = true) => `<g transform="translate(${ox},${oy}) scale(${k})">
  ${pole ? `<rect x="18" y="20" width="16" height="560" rx="8" fill="#8b5a2b" stroke="#3b2414" stroke-width="5"/><circle cx="26" cy="18" r="16" fill="#facc15" stroke="#3b2414" stroke-width="5"/>` : ''}
  <path d="M34,40 C180,0 330,90 580,30 L580,350 C330,410 180,320 34,360Z" fill="#ffffff" stroke="#1e293b" stroke-width="6" stroke-linejoin="round"/>
  <path d="M34,78 C180,38 330,128 580,68 L580,108 C330,168 180,78 34,118Z" fill="${BLUE}"/>
  <path d="M34,282 C180,242 330,332 580,272 L580,312 C330,372 180,282 34,322Z" fill="${BLUE}"/>
  ${davidStar(300, 200, 72, BLUE, 15)}
  <path d="M34,40 C180,0 330,90 580,30" fill="none" stroke="#fff" stroke-width="3" opacity=".6"/>
  <path d="M120,60 C200,50 260,110 330,120 L330,300 C260,290 200,240 120,250Z" fill="#000" opacity=".05"/></g>`;
const firework = (x, y, r, col, n = 14) => { let p = ''; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2; p += `<line x1="${(x + Math.cos(a) * r * .3).toFixed(1)}" y1="${(y + Math.sin(a) * r * .3).toFixed(1)}" x2="${(x + Math.cos(a) * r).toFixed(1)}" y2="${(y + Math.sin(a) * r).toFixed(1)}" stroke="${col}" stroke-width="${(r / 14).toFixed(1)}" stroke-linecap="round"/><circle cx="${(x + Math.cos(a) * r * 1.12).toFixed(1)}" cy="${(y + Math.sin(a) * r * 1.12).toFixed(1)}" r="${(r / 18).toFixed(1)}" fill="${col}"/>`; } return p; };

export const ART = {
  burst: (w, h) => svg(w, h, '0 0 1000 1000', `
    <defs>
      <pattern id="dots" width="26" height="26" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><circle cx="13" cy="13" r="6" fill="#ff9f1c"/></pattern>
      <radialGradient id="bg1"><stop offset="0" stop-color="#fff36b"/><stop offset="1" stop-color="#ffd60a"/></radialGradient>
    </defs>
    <polygon points="${starPts(500, 500, 18, 500, 360, -90)}" fill="#e63946" stroke="#1d1d1d" stroke-width="10" stroke-linejoin="round"/>
    <polygon points="${starPts(500, 500, 14, 420, 310, -78)}" fill="#ff8c00" stroke="#1d1d1d" stroke-width="8" stroke-linejoin="round"/>
    <circle cx="500" cy="500" r="300" fill="url(#bg1)" stroke="#1d1d1d" stroke-width="8"/>
    <circle cx="500" cy="500" r="292" fill="url(#dots)" opacity=".55"/>`),

  confetti: (w, h, seed = 7) => {
    const r = rng(seed), W = w * 100, H = h * 100, cols = ['#ff4d8d', '#6c4dff', '#ffd60a', '#19c2a0', '#ff8c42', '#4dabff'];
    let b = '';
    for (let i = 0; i < 95; i++) {
      const x = r() * W, y = r() * H;
      const ex = (x - W / 2) / (W * .32), ey = (y - H / 2) / (H * .34);
      if (ex * ex + ey * ey < 1) continue;
      const c = cols[Math.floor(r() * cols.length)], rot = Math.floor(r() * 180), k = 0.6 + r() * 0.8;
      const t = r();
      if (t < .45) b += `<rect x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${(26 * k).toFixed(0)}" height="${(12 * k).toFixed(0)}" rx="3" fill="${c}" transform="rotate(${rot} ${x.toFixed(0)} ${y.toFixed(0)})"/>`;
      else if (t < .75) b += `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${(8 * k).toFixed(1)}" fill="${c}"/>`;
      else b += `<path d="M${x.toFixed(0)},${y.toFixed(0)} q12,-14 24,0 t24,0" stroke="${c}" stroke-width="${(6 * k).toFixed(1)}" fill="none" stroke-linecap="round" transform="rotate(${rot} ${x.toFixed(0)} ${y.toFixed(0)})"/>`;
    }
    return svg(w, h, `0 0 ${W} ${H}`, b);
  },

  balloons: (w, h) => {
    const one = (cx, cy, rx, c1, c2, id) => `
      <defs><radialGradient id="${id}" cx=".35" cy=".3" r=".75"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></radialGradient></defs>
      <path d="M${cx},${cy + rx * 1.18} C${cx - 30},${cy + rx * 1.18 + 120} ${cx + 40},${cy + rx * 1.18 + 260} 250,960" stroke="#9a9ab0" stroke-width="4" fill="none"/>
      <ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${rx * 1.18}" fill="url(#${id})"/>
      <path d="M${cx - 14},${cy + rx * 1.18 + 16} L${cx},${cy + rx * 1.18 - 4} L${cx + 14},${cy + rx * 1.18 + 16}Z" fill="${c2}"/>
      <ellipse cx="${cx - rx * .38}" cy="${cy - rx * .45}" rx="${rx * .16}" ry="${rx * .28}" fill="#fff" opacity=".55" transform="rotate(25 ${cx - rx * .38} ${cy - rx * .45})"/>`;
    return svg(w, h, '0 0 500 1000',
      one(150, 300, 120, '#ff9ac1', '#ff2f7a', 'b1') + one(350, 240, 115, '#b9a6ff', '#6c4dff', 'b2') + one(255, 480, 110, '#ffe680', '#ffb300', 'b3'));
  },

  space: (w, h) => {
    const r = rng(42); let st = '';
    for (let i = 0; i < 90; i++) {
      const x = r() * 1000, y = r() * 1000, s = r() * 4 + 1;
      st += `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${s.toFixed(1)}" fill="#fff" opacity="${(0.4 + r() * 0.6).toFixed(2)}"/>`;
    }
    for (let i = 0; i < 6; i++) st += `<path d="${sparklePath(r() * 1000, r() * 1000, 14 + r() * 12)}" fill="#fff"/>`;
    return svg(w, h, '0 0 1000 1000', `
      <defs>
        <radialGradient id="sp" cx=".4" cy=".35" r=".8"><stop offset="0" stop-color="#5b3cc4"/><stop offset=".55" stop-color="#26185f"/><stop offset="1" stop-color="#0b0b2b"/></radialGradient>
        <radialGradient id="pl" cx=".35" cy=".3"><stop offset="0" stop-color="#ffd08a"/><stop offset="1" stop-color="#ff6b3d"/></radialGradient>
        <clipPath id="cc"><circle cx="500" cy="500" r="496"/></clipPath>
      </defs>
      <circle cx="500" cy="500" r="496" fill="url(#sp)"/>
      <g clip-path="url(#cc)">${st}
        <circle cx="210" cy="770" r="95" fill="url(#pl)"/>
        <ellipse cx="210" cy="770" rx="175" ry="40" fill="none" stroke="#ffe7b3" stroke-width="14" transform="rotate(-18 210 770)"/>
        <path d="M800,170 a85,85 0 1,0 60,145 a70,70 0 1,1 -60,-145z" fill="#e9e6ff"/>
        <path d="M720,860 l120,-60" stroke="#fff" stroke-width="5" stroke-linecap="round" opacity=".8"/>
      </g>
      <circle cx="500" cy="500" r="496" fill="none" stroke="#a48cff" stroke-width="8"/>`);
  },

  helmet: (w, h) => svg(w, h, '0 0 1000 1000', `
    <defs>
      <linearGradient id="hm" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#d6d9e6"/><stop offset="1" stop-color="#8c90a8"/></linearGradient>
    </defs>
    <path fill-rule="evenodd" d="M500,4 a496,496 0 1,0 0.1,0z M500,96 a404,404 0 1,1 -0.1,0z" fill="url(#hm)" stroke="#545873" stroke-width="10"/>
    <circle cx="500" cy="500" r="404" fill="none" stroke="#545873" stroke-width="12"/>
    ${[45, 135, 225, 315].map(a => { const x = 500 + Math.cos(a * Math.PI / 180) * 450, y = 500 + Math.sin(a * Math.PI / 180) * 450; return `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="16" fill="#b5b9cc" stroke="#545873" stroke-width="5"/>`; }).join('')}
    <path d="M220,330 A330,330 0 0,1 420,150" stroke="#fff" stroke-width="34" fill="none" stroke-linecap="round" opacity=".45"/>
    <path d="M200,420 A330,330 0 0,1 215,375" stroke="#fff" stroke-width="30" fill="none" stroke-linecap="round" opacity=".4"/>
    <rect x="455" y="890" width="90" height="60" rx="10" fill="#ff4d4d" stroke="#545873" stroke-width="6"/>`),

  pitch: (w, h) => {
    let stripes = '';
    for (let i = 0; i < 10; i++) stripes += `<rect x="${i * 100}" y="0" width="100" height="1000" fill="${i % 2 ? '#2fa84f' : '#27924a'}"/>`;
    return svg(w, h, '0 0 1000 1000', `
      <defs><clipPath id="pc"><circle cx="500" cy="500" r="496"/></clipPath></defs>
      <g clip-path="url(#pc)">${stripes}
        <g stroke="#fff" stroke-width="10" fill="none" opacity=".9">
          <line x1="500" y1="0" x2="500" y2="1000"/>
          <circle cx="500" cy="500" r="150"/>
          <rect x="-10" y="330" width="150" height="340"/><rect x="860" y="330" width="150" height="340"/>
          <path d="M140,410 a100,100 0 0,1 0,180"/><path d="M860,410 a100,100 0 0,0 0,180"/>
        </g>
        <circle cx="500" cy="500" r="12" fill="#fff"/>
      </g>
      <circle cx="500" cy="500" r="490" fill="none" stroke="#0b3d1e" stroke-width="14"/>
      <circle cx="500" cy="500" r="470" fill="none" stroke="#fff" stroke-width="6" opacity=".7"/>`);
  },

  ball: (w, h) => {
    const pent = (cx, cy, r, rot) => starPts(cx, cy, 5, r, r * 0.809, rot).split(' ').filter((_, i) => i % 2 === 0).join(' ');
    let edge = '';
    for (let i = 0; i < 5; i++) {
      const a = (-90 + i * 72) * Math.PI / 180;
      const vx = 100 + Math.cos(a) * 30, vy = 100 + Math.sin(a) * 30;
      const ex = 100 + Math.cos(a) * 62, ey = 100 + Math.sin(a) * 62;
      const px = 100 + Math.cos(a) * 92, py = 100 + Math.sin(a) * 92;
      edge += `<line x1="${vx.toFixed(1)}" y1="${vy.toFixed(1)}" x2="${ex.toFixed(1)}" y2="${ey.toFixed(1)}" stroke="#222" stroke-width="4"/>`;
      edge += `<polygon points="${pent(px, py, 27, -90 + i * 72 + 36)}" fill="#222"/>`;
    }
    return svg(w, h, '0 0 200 200', `
      <defs><radialGradient id="bl" cx=".38" cy=".32" r=".75"><stop offset="0" stop-color="#fff"/><stop offset="1" stop-color="#d8dbe4"/></radialGradient>
      <clipPath id="bc"><circle cx="100" cy="100" r="93"/></clipPath></defs>
      <circle cx="100" cy="100" r="93" fill="url(#bl)"/>
      <g clip-path="url(#bc)"><polygon points="${pent(100, 100, 30, -90)}" fill="#222"/>${edge}</g>
      <circle cx="100" cy="100" r="93" fill="none" stroke="#222" stroke-width="5"/>`);
  },

  crown: (w, h) => svg(w, h, '0 0 600 420', `
    <defs><linearGradient id="gd" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff2a8"/><stop offset=".45" stop-color="#f6c33b"/><stop offset="1" stop-color="#c98a0c"/></linearGradient></defs>
    <path d="M70,330 L40,110 L175,215 L300,50 L425,215 L560,110 L530,330Z" fill="url(#gd)" stroke="#8a5a00" stroke-width="10" stroke-linejoin="round"/>
    <rect x="55" y="300" width="490" height="80" rx="14" fill="url(#gd)" stroke="#8a5a00" stroke-width="10"/>
    <circle cx="40" cy="105" r="24" fill="#ff4d6d" stroke="#8a5a00" stroke-width="7"/>
    <circle cx="300" cy="45" r="28" fill="#4dabff" stroke="#8a5a00" stroke-width="7"/>
    <circle cx="560" cy="105" r="24" fill="#ff4d6d" stroke="#8a5a00" stroke-width="7"/>
    <ellipse cx="180" cy="340" rx="26" ry="20" fill="#19c2a0" stroke="#8a5a00" stroke-width="6"/>
    <ellipse cx="300" cy="340" rx="30" ry="22" fill="#ff4d6d" stroke="#8a5a00" stroke-width="6"/>
    <ellipse cx="420" cy="340" rx="26" ry="20" fill="#19c2a0" stroke="#8a5a00" stroke-width="6"/>
    <path d="M110,280 L95,170" stroke="#fff" stroke-width="12" stroke-linecap="round" opacity=".55"/>`),

  sparkles: (w, h, seed = 3) => {
    const r = rng(seed), W = w * 100, H = h * 100; let b = '';
    for (let i = 0; i < 40; i++) {
      const x = r() * W, y = r() * H;
      const ex = (x - W / 2) / (W * .3), ey = (y - H / 2) / (H * .3);
      if (ex * ex + ey * ey < 1) continue;
      const c = ['#f6c33b', '#ffd60a', '#ffb3d1', '#b9a6ff'][Math.floor(r() * 4)];
      if (r() < .5) b += `<path d="${sparklePath(x, y, 18 + r() * 34)}" fill="${c}"/>`;
      else b += `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${(4 + r() * 7).toFixed(1)}" fill="${c}"/>`;
    }
    return svg(w, h, `0 0 ${W} ${H}`, b);
  },

  polaroid: (w, h) => svg(w, h, '-60 -60 1620 1920', `
    <defs><filter id="sh" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="18"/></filter></defs>
    <rect x="10" y="26" width="1500" height="1800" rx="10" fill="#000" opacity=".28" filter="url(#sh)"/>
    <rect x="0" y="0" width="1500" height="1800" rx="10" fill="#fffdf8" stroke="#e8e4da" stroke-width="4"/>
    <rect x="90" y="90" width="1320" height="1340" fill="#e4e2ec"/>`),

  tape: (w, h) => svg(w, h, '0 0 500 130', `
    <path d="M8,10 L20,2 L32,12 L44,2 L56,10 L444,8 L456,0 L468,10 L480,2 L494,12 L492,118 L480,128 L468,118 L456,128 L444,120 L56,122 L44,130 L32,120 L20,128 L6,118Z" fill="#ffe58a" opacity=".82"/>`),

  sunset: (w, h) => {
    const palm = (x, flip) => `<g transform="translate(${x},0) scale(${flip ? -1 : 1},1)" fill="#2d1b4e">
      <path d="M0,1000 C10,820 40,640 110,470" stroke="#2d1b4e" stroke-width="26" fill="none" stroke-linecap="round"/>
      <path d="M110,470 C40,420 -40,440 -90,500 C-20,450 50,455 110,470Z"/>
      <path d="M110,470 C60,380 -10,350 -70,360 C0,380 60,410 110,470Z"/>
      <path d="M110,470 C150,380 230,360 290,390 C220,390 160,420 110,470Z"/>
      <path d="M110,470 C190,440 260,480 300,540 C240,490 180,480 110,470Z"/>
      <path d="M110,470 C120,380 90,320 50,290 C100,340 115,400 110,470Z"/></g>`;
    return svg(w, h, '0 0 1200 1000', `
      <defs>
        <linearGradient id="ss" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe066"/><stop offset=".35" stop-color="#ffa94d"/><stop offset=".62" stop-color="#ff6b8b"/><stop offset="1" stop-color="#b44dea"/></linearGradient>
        <mask id="sm"><circle cx="600" cy="500" r="480" fill="#fff"/>
          ${[[560, 14], [615, 20], [680, 26], [755, 32], [840, 40], [935, 50]].map(([y, hh]) => `<rect x="0" y="${y}" width="1200" height="${hh}" fill="#000"/>`).join('')}
        </mask>
      </defs>
      <circle cx="600" cy="500" r="480" fill="url(#ss)" mask="url(#sm)"/>
      ${palm(160, false)}${palm(1040, true)}`);
  },

  heartBg: (w, h) => svg(w, h, '0 0 1000 940', `
    <defs><linearGradient id="hg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff9ec4"/><stop offset="1" stop-color="#ff2f73"/></linearGradient></defs>
    <path d="${heartPath(500, 470, 1000)}" fill="url(#hg)"/>
    <path d="${heartPath(500, 470, 900)}" fill="none" stroke="#fff" stroke-width="10" stroke-dasharray="4 26" stroke-linecap="round"/>`),

  hearts: (w, h, seed = 11) => {
    const r = rng(seed), W = w * 100, H = h * 100; let b = '';
    for (let i = 0; i < 26; i++) {
      const x = r() * W, y = r() * H;
      const ex = (x - W / 2) / (W * .36), ey = (y - H / 2) / (H * .34);
      if (ex * ex + ey * ey < 1) continue;
      b += `<path d="${heartPath(x, y, 40 + r() * 60)}" fill="${['#ff4d8d', '#ff9ec4', '#e63973', '#ffc2d8'][Math.floor(r() * 4)]}" transform="rotate(${Math.floor(r() * 50 - 25)} ${x.toFixed(0)} ${y.toFixed(0)})"/>`;
    }
    return svg(w, h, `0 0 ${W} ${H}`, b);
  },

  frameRounded: (w, h) => svg(w, h, `0 0 ${w * 100} ${h * 100}`, `
    <rect x="20" y="20" width="${w * 100 - 40}" height="${h * 100 - 40}" rx="120" fill="none" stroke="#6c4dff" stroke-width="40"/>
    <rect x="70" y="70" width="${w * 100 - 140}" height="${h * 100 - 140}" rx="90" fill="none" stroke="#ff4d8d" stroke-width="14" stroke-dasharray="2 34" stroke-linecap="round"/>`),

  // ---------- Yom Ha'atzmaut ----------
  ilBg: (w, h) => { const r = rng(48); let deco = '';
    for (let i = 0; i < 26; i++) deco += davidStar(r() * 1000, 250 + r() * 1000, 10 + r() * 18, r() > .5 ? BLUE : '#7fb2ff', 4, 'none');
    for (let i = 0; i < 40; i++) deco += `<circle cx="${(r() * 1000).toFixed(0)}" cy="${(r() * 1263).toFixed(0)}" r="${(3 + r() * 6).toFixed(1)}" fill="${['#facc15', '#60a5fa', BLUE, '#ffffff'][i % 4]}"/>`;
    let bunt = ''; for (let i = 0; i < 11; i++) { const x = 20 + i * 88, y = 70 + Math.sin(i / 10 * Math.PI) * 60; bunt += `<path d="M${x},${y} L${x + 80},${y + (i < 5 ? 10 : -10)} L${x + 40},${y + 95}Z" fill="${i % 2 ? '#fff' : BLUE}" stroke="#1e293b" stroke-width="3"/>${i % 2 ? davidStar(x + 40, y + 38, 15, BLUE, 4) : davidStar(x + 40, y + 38, 15, '#fff', 4)}`; }
    return svg(w, h, '0 0 1000 1263', `
    <defs><radialGradient id="ilsky" cx=".5" cy=".42" r=".75"><stop offset="0" stop-color="#ffffff"/><stop offset=".55" stop-color="#dbeafe"/><stop offset="1" stop-color="#93c5fd"/></radialGradient>
    <clipPath id="ilc"><rect width="1000" height="1263" rx="60"/></clipPath></defs>
    <g clip-path="url(#ilc)"><rect width="1000" height="1263" fill="url(#ilsky)"/>
    ${Array.from({ length: 18 }, (_, i) => `<path d="M500,560 L${500 + Math.cos(i / 18 * 6.283) * 1400},${560 + Math.sin(i / 18 * 6.283) * 1400} L${500 + Math.cos((i + .5) / 18 * 6.283) * 1400},${560 + Math.sin((i + .5) / 18 * 6.283) * 1400}Z" fill="#ffffff" opacity=".35"/>`).join('')}
    ${firework(150, 330, 110, BLUE)}${firework(860, 300, 95, '#facc15', 12)}${firework(840, 760, 80, '#60a5fa')}${firework(140, 800, 70, '#facc15', 12)}
    ${deco}
    <path d="M-20,1110 C200,1050 380,1150 520,1100 C700,1040 850,1120 1020,1080 L1020,1290 L-20,1290Z" fill="${BLUE}"/>
    <path d="M-20,1150 C200,1090 380,1190 520,1140 C700,1080 850,1160 1020,1120" fill="none" stroke="#fff" stroke-width="16"/>
    <path d="M30,6 C300,180 700,180 970,6" fill="none" stroke="#1e293b" stroke-width="5"/>${bunt}</g>`); },

  flagIL: (w, h) => svg(w, h, '0 0 600 600', flagIL(0, 0, 1)),

  ilRing: (w, h) => { let stars = ''; for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2 - Math.PI / 2; stars += davidStar(500 + Math.cos(a) * 455, 500 + Math.sin(a) * 455, 30, '#fff', 8); }
    return svg(w, h, '0 0 1000 1000', `
    <defs><linearGradient id="ilr" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2563eb"/><stop offset=".5" stop-color="${BLUE}"/><stop offset="1" stop-color="#1e3a8a"/></linearGradient>
    <linearGradient id="ilg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff3b0"/><stop offset=".5" stop-color="#e6b422"/><stop offset="1" stop-color="#a87b0a"/></linearGradient>
    <mask id="ilhole"><rect width="1000" height="1000" fill="#fff"/><circle cx="500" cy="500" r="395" fill="#000"/></mask></defs>
    <g mask="url(#ilhole)"><circle cx="500" cy="500" r="498" fill="url(#ilr)"/><circle cx="500" cy="500" r="412" fill="url(#ilg)"/></g>
    <circle cx="500" cy="500" r="455" fill="none" stroke="#fff" stroke-width="4" stroke-dasharray="6 14"/>${stars}
    <circle cx="500" cy="500" r="498" fill="none" stroke="url(#ilg)" stroke-width="10"/>`); },

  bodyGirlIL: (w, h, skin = '#f1c7a3') => { const sd = shade(skin, -0.18); return svg(w, h, '-100 0 800 900', `
    <defs><linearGradient id="gd" x1="0" x2="1"><stop offset="0" stop-color="#e8eefc"/><stop offset=".5" stop-color="#ffffff"/><stop offset="1" stop-color="#dfe7fb"/></linearGradient></defs>
    ${flagIL(395, 40, 0.5)}
    <rect x="262" y="0" width="76" height="125" rx="28" fill="${skin}" stroke="#1d1d1d" stroke-width="7"/>
    <path d="M262,70 q38,26 76,0" fill="none" stroke="${sd}" stroke-width="10" opacity=".5"/>
    <path d="M185,170 L140,420 Q155,440 178,428 L222,220Z" fill="${skin}" stroke="#1d1d1d" stroke-width="7"/>
    <path d="M415,170 L425,300 L410,330 L378,220Z" fill="${skin}" stroke="#1d1d1d" stroke-width="7"/>
    <circle cx="413" cy="318" r="28" fill="${skin}" stroke="#1d1d1d" stroke-width="7"/>
    <path d="M215,130 Q300,165 385,130 L400,380 L200,380Z" fill="url(#gd)" stroke="#1d1d1d" stroke-width="8" stroke-linejoin="round"/>
    ${davidStar(300, 260, 46, BLUE, 10)}
    <ellipse cx="200" cy="160" rx="55" ry="45" fill="#fff" stroke="#1d1d1d" stroke-width="7"/><ellipse cx="400" cy="160" rx="55" ry="45" fill="#fff" stroke="#1d1d1d" stroke-width="7"/>
    <path d="M200,370 C140,520 80,700 50,860 Q300,895 550,860 C520,700 460,520 400,370Z" fill="url(#gd)" stroke="#1d1d1d" stroke-width="8" stroke-linejoin="round"/>
    <path d="M92,700 Q300,735 508,700 L522,760 Q300,800 78,760Z" fill="${BLUE}"/>
    <path d="M66,800 Q300,838 534,800 L542,840 Q300,880 58,840Z" fill="${BLUE}"/>
    <rect x="196" y="360" width="208" height="30" rx="12" fill="${BLUE}" stroke="#1d1d1d" stroke-width="6"/>
    <path d="M300,360 l-40,-24 l0,48z M300,360 l40,-24 l0,48z" fill="#60a5fa" stroke="#1d1d1d" stroke-width="5"/><circle cx="300" cy="360" r="13" fill="#fff" stroke="#1d1d1d" stroke-width="5"/>
    ${[[150, 600], [300, 560], [450, 620], [230, 660], [380, 650]].map(([x, y]) => `<path d="${sparklePath(x, y, 14)}" fill="#93c5fd"/>`).join('')}`); },

  bodyBoyIL: (w, h, skin = '#f1c7a3') => { const sd = shade(skin, -0.18); return svg(w, h, '-100 0 800 900', `
    ${flagIL(395, 40, 0.5)}
    <rect x="255" y="0" width="90" height="120" rx="30" fill="${skin}" stroke="#1d1d1d" stroke-width="7"/>
    <path d="M255,70 q45,30 90,0" fill="none" stroke="${sd}" stroke-width="12" opacity=".5"/>
    <path d="M150,370 L120,560 Q140,580 165,565 L200,390Z" fill="${skin}" stroke="#1d1d1d" stroke-width="7"/>
    <path d="M440,150 L430,300 L405,330 L400,220Z" fill="#fff" stroke="#1d1d1d" stroke-width="7"/><circle cx="413" cy="318" r="28" fill="${skin}" stroke="#1d1d1d" stroke-width="7"/>
    <path d="M160,140 C200,100 400,100 440,140 L470,240 L410,260 L415,500 L185,500 L185,290 L160,335 L100,300Z" fill="#ffffff" stroke="#1d1d1d" stroke-width="8" stroke-linejoin="round"/>
    <path d="M100,300 L160,335" stroke="${BLUE}" stroke-width="16"/>
    <path d="M250,108 L300,175 L350,108 L330,100 L300,140 L270,100Z" fill="#fff" stroke="#1d1d1d" stroke-width="6" stroke-linejoin="round"/>
    <path d="M300,175 L300,495" stroke="#cbd5e1" stroke-width="5"/>${[230, 300, 370, 440].map(y => `<circle cx="300" cy="${y}" r="7" fill="#94a3b8"/>`).join('')}
    <path d="M222,112 C180,210 175,300 200,360 L235,345 C215,290 225,210 262,120Z" fill="${BLUE}" stroke="#1d1d1d" stroke-width="6"/>
    <path d="M378,112 C420,210 425,300 400,360 L365,345 C385,290 375,210 338,120Z" fill="${BLUE}" stroke="#1d1d1d" stroke-width="6"/>
    ${davidStar(218, 330, 14, '#fff', 4)}${davidStar(382, 330, 14, '#fff', 4)}
    <path d="M183,495 L417,495 L410,810 L318,810 L300,600 L282,810 L190,810Z" fill="#1e40af" stroke="#1d1d1d" stroke-width="8" stroke-linejoin="round"/>
    <path d="M300,500 L300,590" stroke="#1d1d1d" stroke-width="4"/>
    <path d="M185,800 L285,800 L288,850 L150,850 Q150,812 185,800Z" fill="#fff" stroke="#1d1d1d" stroke-width="6"/><path d="M315,800 L415,800 Q450,812 450,850 L312,850Z" fill="#fff" stroke="#1d1d1d" stroke-width="6"/>
    <path d="M150,850 L288,850 M312,850 L450,850" stroke="${BLUE}" stroke-width="10"/>`); },

  // ---------- character bodies (head goes on top; neck at top-centre). skin = hex ----------
  bodyHero: (w, h, skin = '#f1c7a3') => { const sd = shade(skin, -0.18); return svg(w, h, '0 0 600 900', `
    <defs><linearGradient id="hs" x1="0" x2="1"><stop offset="0" stop-color="#1e5bd8"/><stop offset=".5" stop-color="#3b82f6"/><stop offset="1" stop-color="#1e4fc0"/></linearGradient>
    <linearGradient id="hc" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stop-color="#e11d48"/><stop offset="1" stop-color="#9f1239"/></linearGradient></defs>
    <path d="M190,120 C120,300 60,620 20,880 C200,840 400,840 580,880 C540,620 480,300 410,120Z" fill="url(#hc)" stroke="#1d1d1d" stroke-width="8" stroke-linejoin="round"/>
    <rect x="255" y="0" width="90" height="120" rx="30" fill="${skin}" stroke="#1d1d1d" stroke-width="7"/>
    <path d="M255,70 q45,30 90,0" fill="none" stroke="${sd}" stroke-width="12" opacity=".5"/>
    <path d="M170,140 C200,95 400,95 430,140 L470,330 C450,345 430,345 415,335 L410,470 L190,470 L185,335 C170,345 150,345 130,330Z" fill="url(#hs)" stroke="#1d1d1d" stroke-width="8" stroke-linejoin="round"/>
    <path d="M170,140 L95,360 L140,380 L200,230Z" fill="url(#hs)" stroke="#1d1d1d" stroke-width="8" stroke-linejoin="round"/>
    <path d="M430,140 L505,360 L460,380 L400,230Z" fill="url(#hs)" stroke="#1d1d1d" stroke-width="8" stroke-linejoin="round"/>
    <circle cx="112" cy="392" r="36" fill="#e11d48" stroke="#1d1d1d" stroke-width="7"/><circle cx="488" cy="392" r="36" fill="#e11d48" stroke="#1d1d1d" stroke-width="7"/>
    <polygon points="${starPts(300, 255, 5, 78, 34)}" fill="#ffe14d" stroke="#1d1d1d" stroke-width="7" stroke-linejoin="round"/>
    <rect x="188" y="455" width="224" height="40" rx="8" fill="#ffd60a" stroke="#1d1d1d" stroke-width="7"/><rect x="278" y="455" width="44" height="40" fill="#f59e0b" stroke="#1d1d1d" stroke-width="6"/>
    <path d="M192,495 L408,495 L400,740 L318,740 L300,560 L282,740 L200,740Z" fill="#1e3a8a" stroke="#1d1d1d" stroke-width="8" stroke-linejoin="round"/>
    <path d="M196,700 L286,700 L290,800 Q240,815 175,800 Z" fill="#e11d48" stroke="#1d1d1d" stroke-width="8" stroke-linejoin="round"/>
    <path d="M314,700 L404,700 L425,800 Q360,815 310,800 Z" fill="#e11d48" stroke="#1d1d1d" stroke-width="8" stroke-linejoin="round"/>`); },

  bodySoccer: (w, h, skin = '#f1c7a3') => { const sd = shade(skin, -0.18); return svg(w, h, '0 0 600 900', `
    <defs><linearGradient id="sj" x1="0" x2="1"><stop offset="0" stop-color="#facc15"/><stop offset=".5" stop-color="#fde047"/><stop offset="1" stop-color="#eab308"/></linearGradient></defs>
    <rect x="255" y="0" width="90" height="120" rx="30" fill="${skin}" stroke="#1d1d1d" stroke-width="7"/>
    <path d="M255,70 q45,30 90,0" fill="none" stroke="${sd}" stroke-width="12" opacity=".5"/>
    <path d="M150,370 L120,560 Q140,580 165,565 L200,390Z" fill="${skin}" stroke="#1d1d1d" stroke-width="7"/><path d="M450,370 L480,560 Q460,580 435,565 L400,390Z" fill="${skin}" stroke="#1d1d1d" stroke-width="7"/>
    <path d="M160,140 C200,100 400,100 440,140 L500,300 L440,335 L415,290 L415,500 L185,500 L185,290 L160,335 L100,300Z" fill="url(#sj)" stroke="#1d1d1d" stroke-width="8" stroke-linejoin="round"/>
    <path d="M255,108 L300,150 L345,108" fill="none" stroke="#15803d" stroke-width="14" stroke-linejoin="round"/>
    <path d="M100,300 L160,335 M500,300 L440,335" stroke="#15803d" stroke-width="16"/>
    <text x="300" y="370" text-anchor="middle" font-family="Arial Black,Arial" font-weight="900" font-size="150" fill="#15803d" stroke="#0b3d1e" stroke-width="5">10</text>
    <path d="M183,495 L417,495 L425,640 L310,640 L300,580 L290,640 L175,640Z" fill="#ffffff" stroke="#1d1d1d" stroke-width="8" stroke-linejoin="round"/>
    <rect x="205" y="640" width="70" height="80" fill="${skin}" stroke="#1d1d1d" stroke-width="7"/><rect x="325" y="640" width="70" height="80" fill="${skin}" stroke="#1d1d1d" stroke-width="7"/>
    <rect x="200" y="715" width="80" height="95" rx="8" fill="#15803d" stroke="#1d1d1d" stroke-width="7"/><rect x="320" y="715" width="80" height="95" rx="8" fill="#15803d" stroke="#1d1d1d" stroke-width="7"/>
    <path d="M195,805 L285,805 L285,850 L160,850 Q160,815 195,805Z" fill="#111" stroke="#1d1d1d" stroke-width="6"/><path d="M315,805 L405,805 Q440,815 440,850 L315,850Z" fill="#111" stroke="#1d1d1d" stroke-width="6"/>`); },

  bodyPrincess: (w, h, skin = '#f1c7a3') => { const sd = shade(skin, -0.18); return svg(w, h, '0 0 600 900', `
    <defs><linearGradient id="pg" x1="0" x2="1"><stop offset="0" stop-color="#ec4899"/><stop offset=".5" stop-color="#f9a8d4"/><stop offset="1" stop-color="#db2777"/></linearGradient></defs>
    <rect x="262" y="0" width="76" height="125" rx="28" fill="${skin}" stroke="#1d1d1d" stroke-width="7"/>
    <path d="M262,70 q38,26 76,0" fill="none" stroke="${sd}" stroke-width="10" opacity=".5"/>
    <path d="M185,170 L140,420 Q155,440 178,428 L222,220Z" fill="${skin}" stroke="#1d1d1d" stroke-width="7"/><path d="M415,170 L460,420 Q445,440 422,428 L378,220Z" fill="${skin}" stroke="#1d1d1d" stroke-width="7"/>
    <path d="M215,130 Q300,165 385,130 L400,380 L200,380Z" fill="url(#pg)" stroke="#1d1d1d" stroke-width="8" stroke-linejoin="round"/>
    <ellipse cx="200" cy="160" rx="55" ry="45" fill="#f9a8d4" stroke="#1d1d1d" stroke-width="7"/><ellipse cx="400" cy="160" rx="55" ry="45" fill="#f9a8d4" stroke="#1d1d1d" stroke-width="7"/>
    <path d="M200,370 C140,520 70,700 40,870 Q300,905 560,870 C530,700 460,520 400,370Z" fill="url(#pg)" stroke="#1d1d1d" stroke-width="8" stroke-linejoin="round"/>
    <path d="M60,820 Q110,790 160,825 Q210,790 260,825 Q310,790 360,825 Q410,790 460,825 Q510,790 550,820" fill="none" stroke="#fdf2f8" stroke-width="14" stroke-linecap="round"/>
    <rect x="196" y="360" width="208" height="30" rx="12" fill="#a855f7" stroke="#1d1d1d" stroke-width="6"/>
    <path d="M262,120 Q300,150 338,120" fill="none" stroke="#fde047" stroke-width="8"/><circle cx="300" cy="150" r="13" fill="#60a5fa" stroke="#1d1d1d" stroke-width="4"/>
    ${[[150, 560], [300, 520], [450, 600], [220, 700], [380, 720], [300, 640]].map(([x, y]) => `<path d="${sparklePath(x, y, 16)}" fill="#fff"/>`).join('')}`); },

  bodyAstro: (w, h, skin = '#f1c7a3') => svg(w, h, '0 0 600 900', `
    <defs><linearGradient id="as" x1="0" x2="1"><stop offset="0" stop-color="#cbd5e1"/><stop offset=".45" stop-color="#ffffff"/><stop offset="1" stop-color="#b6c2d2"/></linearGradient></defs>
    <rect x="258" y="0" width="84" height="110" rx="28" fill="${skin}" stroke="#1d1d1d" stroke-width="7"/>
    <ellipse cx="300" cy="118" rx="140" ry="42" fill="#94a3b8" stroke="#1d1d1d" stroke-width="8"/><ellipse cx="300" cy="108" rx="118" ry="28" fill="#e2e8f0" stroke="#1d1d1d" stroke-width="6"/>
    <path d="M165,140 C200,120 400,120 435,140 L490,360 L430,385 L410,310 L410,500 L190,500 L190,310 L170,385 L110,360Z" fill="url(#as)" stroke="#1d1d1d" stroke-width="8" stroke-linejoin="round"/>
    <circle cx="140" cy="395" r="42" fill="#f97316" stroke="#1d1d1d" stroke-width="7"/><circle cx="460" cy="395" r="42" fill="#f97316" stroke="#1d1d1d" stroke-width="7"/>
    <rect x="235" y="230" width="130" height="95" rx="14" fill="#334155" stroke="#1d1d1d" stroke-width="6"/>
    <circle cx="268" cy="262" r="13" fill="#ef4444"/><circle cx="300" cy="262" r="13" fill="#22c55e"/><circle cx="332" cy="262" r="13" fill="#3b82f6"/><rect x="255" y="290" width="90" height="16" rx="6" fill="#facc15"/>
    <path d="M190,160 l-10,60 M410,160 l10,60" stroke="#ef4444" stroke-width="12"/>
    <rect x="182" y="490" width="236" height="34" rx="10" fill="#94a3b8" stroke="#1d1d1d" stroke-width="7"/>
    <path d="M190,520 L410,520 L405,760 L320,760 L300,600 L280,760 L195,760Z" fill="url(#as)" stroke="#1d1d1d" stroke-width="8" stroke-linejoin="round"/>
    <path d="M185,745 L290,745 L292,820 Q240,835 165,820Z" fill="#64748b" stroke="#1d1d1d" stroke-width="7"/><path d="M310,745 L415,745 L435,820 Q360,835 308,820Z" fill="#64748b" stroke="#1d1d1d" stroke-width="7"/>`),
};

// ---------- stickers (600x600 each, about 5cm) ----------
const st = body => svg(4, 4, '0 0 600 600', body);
export const STICKERS = [
  ['star', 'כוכב', () => st(`<polygon points="${starPts(300, 320, 5, 280, 125)}" fill="#ffd60a" stroke="#e08a00" stroke-width="22" stroke-linejoin="round"/><path d="M220,230 L260,200" stroke="#fff" stroke-width="22" stroke-linecap="round" opacity=".7"/>`)],
  ['heart', 'לב', () => st(`<path d="${heartPath(300, 310, 560)}" fill="#ff2f73" stroke="#b3104a" stroke-width="18"/><ellipse cx="190" cy="200" rx="40" ry="60" fill="#fff" opacity=".45" transform="rotate(-35 190 200)"/>`)],
  ['bolt', 'ברק', () => st(`<path d="M350,20 L110,340 L280,340 L220,580 L500,230 L320,230 L400,20Z" fill="#ffd60a" stroke="#1d1d1d" stroke-width="22" stroke-linejoin="round"/>`)],
  ['crown', 'כתר', () => ART.crown(4, 2.8)],
  ['balloon', 'בלון', () => st(`<defs><radialGradient id="g" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ff9ac1"/><stop offset="1" stop-color="#e6004c"/></radialGradient></defs><path d="M300,470 C270,520 340,550 300,600" stroke="#888" stroke-width="8" fill="none"/><ellipse cx="300" cy="230" rx="190" ry="225" fill="url(#g)"/><path d="M280,480 L300,452 L320,480Z" fill="#e6004c"/><ellipse cx="220" cy="140" rx="34" ry="62" fill="#fff" opacity=".5" transform="rotate(25 220 140)"/>`)],
  ['sparkle', 'נצנוץ', () => st(`<path d="${sparklePath(300, 300, 280)}" fill="#ffd60a"/><path d="${sparklePath(470, 120, 80)}" fill="#ff9ec4"/><path d="${sparklePath(120, 470, 60)}" fill="#b9a6ff"/>`)],
  ['bubble', 'בועת דיבור', () => st(`<path d="M300,60 C460,60 570,150 570,270 C570,390 460,470 300,470 C270,470 240,467 212,460 L90,560 L130,425 C70,385 30,330 30,270 C30,150 140,60 300,60Z" fill="#fff" stroke="#1d1d1d" stroke-width="20" stroke-linejoin="round"/>`)],
  ['sun', 'שמש', () => st(`${Array.from({ length: 12 }, (_, i) => `<rect x="285" y="10" width="30" height="110" rx="15" fill="#ffb300" transform="rotate(${i * 30} 300 300)"/>`).join('')}<circle cx="300" cy="300" r="170" fill="#ffd60a" stroke="#ffb300" stroke-width="16"/><circle cx="245" cy="280" r="16" fill="#5a3a00"/><circle cx="355" cy="280" r="16" fill="#5a3a00"/><path d="M230,350 Q300,410 370,350" stroke="#5a3a00" stroke-width="14" fill="none" stroke-linecap="round"/>`)],
  ['rainbow', 'קשת', () => st(`${['#ff4d4d', '#ff9f1c', '#ffd60a', '#2ec27e', '#4dabff', '#8a5cff'].map((c, i) => `<path d="M${40 + i * 34},420 A${260 - i * 34},${260 - i * 34} 0 0,1 ${560 - i * 34},420" stroke="${c}" stroke-width="36" fill="none"/>`).join('')}<g fill="#fff"><circle cx="80" cy="440" r="55"/><circle cx="140" cy="455" r="45"/><circle cx="520" cy="440" r="55"/><circle cx="460" cy="455" r="45"/></g>`)],
  ['ball', 'כדורגל', () => ART.ball(4, 4)],
  ['flower', 'פרח', () => st(`${Array.from({ length: 8 }, (_, i) => `<ellipse cx="300" cy="150" rx="75" ry="130" fill="${i % 2 ? '#ff9ec4' : '#ff6fa5'}" transform="rotate(${i * 45} 300 300)"/>`).join('')}<circle cx="300" cy="300" r="95" fill="#ffd60a" stroke="#f0a500" stroke-width="12"/>`)],
  ['paw', 'כף רגל', () => st(`<g fill="#6b4b3a"><ellipse cx="300" cy="400" rx="150" ry="125"/><ellipse cx="135" cy="250" rx="60" ry="80" transform="rotate(-20 135 250)"/><ellipse cx="240" cy="150" rx="60" ry="82"/><ellipse cx="360" cy="150" rx="60" ry="82"/><ellipse cx="465" cy="250" rx="60" ry="80" transform="rotate(20 465 250)"/></g>`)],
  ['music', 'תו מוזיקה', () => st(`<path d="M220,90 L520,40 L520,420" stroke="#6c4dff" stroke-width="40" fill="none" stroke-linejoin="round"/><path d="M220,90 L220,470" stroke="#6c4dff" stroke-width="40"/><ellipse cx="160" cy="480" rx="90" ry="70" fill="#6c4dff" transform="rotate(-20 160 480)"/><ellipse cx="460" cy="430" rx="90" ry="70" fill="#6c4dff" transform="rotate(-20 460 430)"/>`)],
  ['rocket', 'טיל', () => st(`<path d="M300,30 C400,120 420,260 400,400 L200,400 C180,260 200,120 300,30Z" fill="#f2f3f8" stroke="#33364d" stroke-width="16"/><circle cx="300" cy="210" r="55" fill="#4dabff" stroke="#33364d" stroke-width="14"/><path d="M200,330 L120,450 L205,420Z M400,330 L480,450 L395,420Z" fill="#ff4d4d" stroke="#33364d" stroke-width="14" stroke-linejoin="round"/><path d="M240,410 Q300,600 360,410Z" fill="#ffb300"/><path d="M265,410 Q300,520 335,410Z" fill="#ffe680"/>`)],
  ['cake', 'עוגה', () => st(`<rect x="110" y="300" width="380" height="220" rx="24" fill="#ffc2d8" stroke="#b3104a" stroke-width="14"/><path d="M110,350 Q160,400 205,350 Q252,400 300,350 Q348,400 395,350 Q442,400 490,350" stroke="#fff" stroke-width="26" fill="none" stroke-linecap="round"/><rect x="80" y="510" width="440" height="40" rx="20" fill="#d6d9e6"/>${[200, 300, 400].map(x => `<rect x="${x - 12}" y="200" width="24" height="100" rx="8" fill="#6c4dff"/><path d="M${x},140 C${x + 25},175 ${x + 15},200 ${x},200 C${x - 15},200 ${x - 25},175 ${x},140Z" fill="#ffb300"/>`).join('')}`)],
  ['unicorn', 'קרן חד-קרן', () => st(`<path d="M300,20 L380,520 L220,520Z" fill="#ffe680" stroke="#e0a800" stroke-width="14" stroke-linejoin="round"/>${[150, 260, 370].map(y => `<path d="M${300 - (y - 20) * 0.16 - 10},${y} L${300 + (y - 20) * 0.16 + 10},${y - 40}" stroke="#e0a800" stroke-width="12"/>`).join('')}<path d="${sparklePath(120, 160, 60)}" fill="#ff9ec4"/><path d="${sparklePath(490, 300, 50)}" fill="#b9a6ff"/>`)],
];

export const ICON = { ART, STICKERS };
