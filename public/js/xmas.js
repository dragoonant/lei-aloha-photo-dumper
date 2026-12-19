// Christmas decorations and transition effects for the TV screen.
// Everything is inline SVG + CSS animation, so it needs no image files and stays crisp at any size.

const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

const RED = '#d62f2f';
const GREEN = '#1f7a46';
const GOLD = '#f4c542';
const ORNAMENTS = ['#e23b3b', '#f4c542', '#4fa3ff', '#ffffff', '#ff7ad1', '#ffa23a'];

function starPoints(cx, cy, R, r, n = 5) {
  const pts = [];
  for (let i = 0; i < n * 2; i++) {
    const rad = i % 2 ? r : R;
    const a = (Math.PI / n) * i - Math.PI / 2;
    pts.push(`${(cx + rad * Math.cos(a)).toFixed(2)},${(cy + rad * Math.sin(a)).toFixed(2)}`);
  }
  return pts.join(' ');
}

// ---------- art ----------

export function treeSvg({ snow = true } = {}) {
  const orns = [
    [38, 52], [60, 58], [30, 80], [52, 86], [72, 82], [22, 110], [44, 114], [64, 112], [82, 108], [50, 66],
  ]
    .map(
      ([x, y], i) =>
        `<circle class="orn" cx="${x}" cy="${y}" r="${3.6 + (i % 3) * 0.6}" fill="${ORNAMENTS[i % ORNAMENTS.length]}" style="animation-delay:${(
          Math.random() * 2
        ).toFixed(2)}s"/>`,
    )
    .join('');
  const snowCaps = snow
    ? `<path d="M34 60 Q42 56 50 60 Q58 56 66 60 L62 56 L50 40 L38 56 Z" fill="#fff" opacity=".9"/>
       <path d="M30 94 Q40 88 50 93 Q60 88 70 94 L64 88 L50 72 L36 88 Z" fill="#fff" opacity=".75"/>`
    : '';
  return `<svg viewBox="0 0 100 140" preserveAspectRatio="xMidYMax meet">
    <rect x="43" y="120" width="14" height="18" rx="2" fill="#6b3f22"/>
    <path d="M50 14 L80 58 H66 L88 92 H72 L96 124 H4 L28 92 H12 L34 58 H20 Z" fill="${GREEN}"/>
    <path d="M50 14 L80 58 H66 L88 92 H72 L96 124 H50 Z" fill="#17633a"/>
    ${snowCaps}
    <path d="M32 66 Q52 78 72 62" stroke="${GOLD}" stroke-width="2.2" fill="none"/>
    <path d="M22 100 Q50 116 82 96" stroke="${GOLD}" stroke-width="2.2" fill="none"/>
    ${orns}
    <polygon class="tstar" points="${starPoints(50, 13, 13, 5.5)}" fill="${GOLD}"/>
  </svg>`;
}

const PRESENT_COLORS = [
  [RED, GOLD],
  [GREEN, RED],
  [GOLD, RED],
  ['#2b6cb0', '#e8edf3'],
  ['#f5f1ea', RED],
  ['#7b3fa0', GOLD],
  [RED, '#ffffff'],
  [GREEN, GOLD],
];

export function presentSvg() {
  const [box, rib] = pick(PRESENT_COLORS);
  const dots = Math.random() < 0.5;
  return `<svg viewBox="0 0 100 100">
    <rect x="9" y="36" width="82" height="60" rx="4" fill="${box}"/>
    ${
      dots
        ? `<g fill="#fff" opacity=".35"><circle cx="22" cy="52" r="3"/><circle cx="34" cy="76" r="3"/><circle cx="70" cy="50" r="3"/><circle cx="80" cy="80" r="3"/><circle cx="24" cy="88" r="3"/></g>`
        : `<path d="M9 50 L91 50 M9 70 L91 70" stroke="#000" stroke-opacity=".12" stroke-width="6"/>`
    }
    <rect x="5" y="24" width="90" height="16" rx="3" fill="${box}"/>
    <rect x="5" y="36" width="90" height="4" fill="#000" opacity=".18"/>
    <rect x="43" y="24" width="14" height="72" fill="${rib}"/>
    <path d="M50 25 C28 -2 12 14 34 25 Z" fill="${rib}"/>
    <path d="M50 25 C72 -2 88 14 66 25 Z" fill="${rib}"/>
    <circle cx="50" cy="24" r="6" fill="${rib}"/>
  </svg>`;
}

/** A reindeer head peeking up from the bottom edge, with a glowing red nose. */
export function reindeerHeadSvg() {
  return `<svg viewBox="0 0 140 170">
    <g stroke="#d9b98a" stroke-width="7" stroke-linecap="round" fill="none">
      <path d="M50 52 C40 32 36 20 24 4"/><path d="M42 34 L22 30"/><path d="M36 22 L44 6"/>
      <path d="M90 52 C100 32 104 20 116 4"/><path d="M98 34 L118 30"/><path d="M104 22 L96 6"/>
    </g>
    <ellipse cx="30" cy="66" rx="16" ry="8" transform="rotate(-25 30 66)" fill="#7a4a29"/>
    <ellipse cx="30" cy="66" rx="9" ry="4" transform="rotate(-25 30 66)" fill="#e7b38a"/>
    <ellipse cx="110" cy="66" rx="16" ry="8" transform="rotate(25 110 66)" fill="#7a4a29"/>
    <ellipse cx="110" cy="66" rx="9" ry="4" transform="rotate(25 110 66)" fill="#e7b38a"/>
    <rect x="48" y="120" width="44" height="52" fill="#9c6b43"/>
    <ellipse cx="70" cy="86" rx="34" ry="40" fill="#9c6b43"/>
    <ellipse cx="70" cy="114" rx="26" ry="20" fill="#d1a272"/>
    <g class="eyes">
      <ellipse cx="56" cy="80" rx="7" ry="8" fill="#fff"/><circle cx="57" cy="81" r="4" fill="#1b1b1b"/><circle cx="58.5" cy="79.5" r="1.4" fill="#fff"/>
      <ellipse cx="84" cy="80" rx="7" ry="8" fill="#fff"/><circle cx="83" cy="81" r="4" fill="#1b1b1b"/><circle cx="84.5" cy="79.5" r="1.4" fill="#fff"/>
    </g>
    <circle cx="48" cy="98" r="5" fill="#ff8a8a" opacity=".45"/><circle cx="92" cy="98" r="5" fill="#ff8a8a" opacity=".45"/>
    <circle class="rnose" cx="70" cy="104" r="10" fill="#e8262b"/><circle cx="66" cy="100" r="3" fill="#fff" opacity=".6"/>
    <path d="M60 120 Q70 128 80 120" stroke="#5a3418" stroke-width="3" fill="none" stroke-linecap="round"/>
    <rect x="44" y="140" width="52" height="14" rx="3" fill="${RED}"/>
    <path d="M52 140 v14 M64 140 v14 M76 140 v14 M88 140 v14" stroke="#fff" stroke-width="4"/>
    <circle cx="70" cy="160" r="6" fill="${GOLD}"/>
  </svg>`;
}

function reindeerSide(x, y, rudolph) {
  return `<g transform="translate(${x} ${y})">
    <g class="lb"><path d="M14 30 L8 52 L12 62" stroke="#6b4426" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M22 32 L18 54 L22 62" stroke="#5a3820" stroke-width="5" fill="none" stroke-linecap="round"/></g>
    <g class="lf"><path d="M50 30 L60 50 L56 62" stroke="#6b4426" stroke-width="5" fill="none" stroke-linecap="round"/><path d="M58 28 L70 46 L68 58" stroke="#5a3820" stroke-width="5" fill="none" stroke-linecap="round"/></g>
    <path d="M6 20 Q-6 12 0 28 Z" fill="#e7c9a0"/>
    <ellipse cx="34" cy="24" rx="31" ry="14" fill="#8b5a33"/>
    <ellipse cx="36" cy="31" rx="22" ry="6" fill="#c99b6c"/>
    <path d="M54 20 L68 -2 L80 4 L66 30 Z" fill="#8b5a33"/>
    <ellipse cx="80" cy="2" rx="14" ry="8" transform="rotate(18 80 2)" fill="#8b5a33"/>
    <path d="M70 -6 L62 -14 L73 -10 Z" fill="#6b4426"/>
    <path d="M74 -8 L70 -26 M71 -19 L62 -23 M73 -12 L82 -28 M77 -21 L86 -24" stroke="#e2c79c" stroke-width="3" stroke-linecap="round" fill="none"/>
    <circle cx="80" cy="-1" r="1.9" fill="#111"/>
    ${
      rudolph
        ? `<circle class="rnose" cx="94" cy="7" r="5" fill="#ff2a2a"/>`
        : `<circle cx="93.5" cy="7" r="3.5" fill="#3a2414"/>`
    }
    <path d="M60 14 L70 24" stroke="${RED}" stroke-width="5" stroke-linecap="round"/>
    <circle cx="63" cy="20" r="3" fill="${GOLD}"/><circle cx="68" cy="25" r="3" fill="${GOLD}"/>
  </g>`;
}

/** Santa in his sleigh pulled by three reindeer (Rudolph in front), flying to the right. */
export function sleighSvg() {
  const deer = [
    [340, 92, false],
    [450, 84, false],
    [560, 76, true],
  ];
  const reins = deer.map(([x, y]) => `${x + 66},${y + 22}`).join(' ');
  return `<svg viewBox="60 -20 640 200">
    <polyline points="258,66 ${reins}" stroke="${GOLD}" stroke-width="2.5" fill="none"/>
    ${deer.map(([x, y, r]) => reindeerSide(x, y, r)).join('')}
    <path d="M104 74 Q98 26 132 30 Q156 26 152 74 Z" fill="#7a4a24"/>
    <rect x="112" y="18" width="18" height="16" rx="2" fill="${GREEN}"/><rect x="119" y="18" width="4" height="16" fill="${GOLD}"/>
    <rect x="132" y="12" width="16" height="20" rx="2" fill="#2b6cb0"/><rect x="138" y="12" width="4" height="20" fill="#fff"/>
    <g class="wave"><path d="M188 52 Q176 34 182 16" stroke="${RED}" stroke-width="11" stroke-linecap="round" fill="none"/><circle cx="182" cy="13" r="6.5" fill="#fff"/></g>
    <path d="M174 78 Q168 40 205 38 Q240 40 236 78 Z" fill="${RED}"/>
    <rect x="175" y="62" width="60" height="8" fill="#222"/>
    <rect x="199" y="60" width="12" height="12" fill="none" stroke="${GOLD}" stroke-width="2.4"/>
    <path d="M222 50 Q246 56 258 66" stroke="${RED}" stroke-width="12" stroke-linecap="round" fill="none"/>
    <circle cx="258" cy="67" r="6.5" fill="#222"/>
    <circle cx="208" cy="28" r="12.5" fill="#f6c9a8"/>
    <path d="M194 28 Q196 56 208 58 Q221 56 223 28 Q215 37 208 37 Q201 37 194 28 Z" fill="#fff"/>
    <path d="M199 34 Q208 29 217 34 Q208 38 199 34 Z" fill="#eee"/>
    <circle cx="214" cy="30" r="2.8" fill="#e98c78"/>
    <circle cx="214" cy="24" r="1.6" fill="#222"/>
    <path d="M195 20 Q200 1 222 -1 Q238 -3 242 14 Q232 8 225 12 L222 20 Z" fill="${RED}"/>
    <rect x="193" y="16" width="31" height="7" rx="3.5" fill="#fff"/>
    <circle cx="242" cy="15" r="5.5" fill="#fff"/>
    <path d="M92 120 Q82 70 122 70 L252 70 Q272 70 265 100 L252 140 L112 140 Q94 140 92 120 Z" fill="#c62828"/>
    <path d="M100 118 Q96 84 124 82 L250 82" stroke="${GOLD}" stroke-width="4" fill="none"/>
    <path d="M140 104 l8 -8 l8 8 l-8 8 Z M180 104 l8 -8 l8 8 l-8 8 Z M220 104 l8 -8 l8 8 l-8 8 Z" fill="${GOLD}"/>
    <path d="M130 140 L124 158 M236 140 L242 158" stroke="${GOLD}" stroke-width="4"/>
    <path d="M96 158 L262 158 Q290 158 286 138" stroke="${GOLD}" stroke-width="5" fill="none" stroke-linecap="round"/>
    <path d="M96 158 Q72 158 76 142 Q80 130 92 138" stroke="${GOLD}" stroke-width="5" fill="none" stroke-linecap="round"/>
  </svg>`;
}

const STAR_SVG = `<svg viewBox="0 0 20 20"><polygon points="${starPoints(10, 10, 10, 4)}" fill="currentColor"/></svg>`;

// ---------- permanent decorations ----------

/** String of twinkling Christmas lights along the top of the stage. */
export function hangLights(svg, { segs = 9 } = {}) {
  const holder = svg.parentElement;
  holder.querySelectorAll('.bulb').forEach((b) => b.remove());
  const SEGS = segs;
  const SAG = 34;
  let d = '';
  const bulbs = [];
  for (let i = 0; i < SEGS; i++) {
    const x0 = (1000 / SEGS) * i;
    const x1 = (1000 / SEGS) * (i + 1);
    d += `M${x0} 4 Q${(x0 + x1) / 2} ${SAG * 2 - 4} ${x1} 4 `;
    for (const t of [0.2, 0.4, 0.6, 0.8]) {
      const x = (1 - t) ** 2 * x0 + 2 * (1 - t) * t * ((x0 + x1) / 2) + t * t * x1;
      const y = (1 - t) ** 2 * 4 + 2 * (1 - t) * t * (SAG * 2 - 4) + t * t * 4;
      const slope = 2 * (1 - t) * (SAG * 2 - 8) - 2 * t * (SAG * 2 - 8);
      bulbs.push({ x: x / 10, y: (y / 60) * 7, rot: -slope * 0.25 }); // y in vh (the wire is 7vh tall)
    }
  }
  svg.innerHTML = `<path d="${d}" stroke="#16301f" stroke-width="3" fill="none" vector-effect="non-scaling-stroke"/>`;
  const colors = ['#ff3b3b', '#3bff7a', '#ffd23b', '#3bb0ff', '#ff7ad1'];
  for (const [i, b] of bulbs.entries()) {
    const el = document.createElement('i');
    el.className = 'bulb';
    el.style.cssText = `left:${b.x}%;top:${b.y.toFixed(2)}vh;--c:${colors[i % colors.length]};--r:${b.rot}deg;animation-delay:${(
      Math.random() * 3
    ).toFixed(2)}s;animation-duration:${(1.6 + Math.random() * 1.8).toFixed(2)}s`;
    holder.appendChild(el);
  }
}

/** Fill an element with a row of trees (used for the corner trees and the sidebar forest). */
export function plantTrees(el, count, { minH = 60, maxH = 100 } = {}) {
  let html = '';
  for (let i = 0; i < count; i++) {
    const h = rand(minH, maxH);
    html += `<span class="tree" style="height:${h}%;z-index:${Math.round(100 - h)}">${treeSvg()}</span>`;
  }
  el.innerHTML = html;
}

// ---------- falling snow ----------

export function startSnow(canvas, { density = 11000, size = 1, color = '#fff' } = {}) {
  const ctx = canvas.getContext('2d');
  let running = true;
  let w = 0;
  let h = 0;
  let flakes = [];
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  function resize() {
    w = canvas.width = Math.round(innerWidth * dpr);
    h = canvas.height = Math.round(innerHeight * dpr);
    const n = Math.round((innerWidth * innerHeight) / density);
    flakes = Array.from({ length: n }, () => newFlake(true));
  }
  function newFlake(anywhere) {
    const z = Math.random(); // depth: 0 far, 1 near
    return {
      x: Math.random() * w,
      y: anywhere ? Math.random() * h : -10 * dpr,
      r: (0.8 + z * 2.8) * dpr * size,
      vy: (0.35 + z * 1.1) * dpr,
      drift: Math.random() * Math.PI * 2,
      sway: (0.3 + Math.random() * 0.8) * dpr,
      a: 0.35 + z * 0.55,
    };
  }
  let last = performance.now();
  function frame(t) {
    if (!running) return;
    const dt = Math.min(3, (t - last) / 16.7);
    last = t;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = typeof color === 'function' ? color() : color;
    for (const f of flakes) {
      f.drift += 0.012 * dt;
      f.y += f.vy * dt;
      f.x += Math.sin(f.drift) * f.sway * 0.5 * dt;
      if (f.y > h + 10) Object.assign(f, newFlake(false));
      ctx.globalAlpha = f.a;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
      ctx.fill();
    }
    requestAnimationFrame(frame);
  }
  addEventListener('resize', resize);
  resize();
  requestAnimationFrame(frame);
  return {
    stop() {
      running = false;
      ctx.clearRect(0, 0, w, h);
    },
    start() {
      if (running) return;
      running = true;
      last = performance.now();
      requestAnimationFrame(frame);
    },
  };
}

// ---------- transition effects ----------

function remove(el, ms) {
  setTimeout(() => el.remove(), ms);
}

function sparkleTrail(box, source, ms) {
  const timer = setInterval(() => {
    const b = box.getBoundingClientRect();
    const s = source.getBoundingClientRect();
    if (!s.width) return;
    for (let k = 0; k < 2; k++) {
      const el = document.createElement('i');
      el.className = 'sparkle';
      el.innerHTML = STAR_SVG;
      el.style.left = `${s.left - b.left + s.width * rand(0.04, 0.2)}px`;
      el.style.top = `${s.top - b.top + s.height * rand(0.6, 0.85)}px`;
      el.style.color = pick([GOLD, '#fff', '#ffe9a3']);
      el.style.setProperty('--s', rand(0.6, 1.4).toFixed(2));
      box.appendChild(el);
      remove(el, 1300);
    }
  }, 70);
  setTimeout(() => clearInterval(timer), ms);
}

/** Santa's sleigh flies across the top of the box, leaving a trail of stars. */
export function sleigh(box, ms = 5600) {
  const el = document.createElement('div');
  el.className = 'sleigh';
  el.innerHTML = sleighSvg();
  el.style.animationDuration = `${ms}ms`;
  box.appendChild(el);
  sparkleTrail(box, el, ms - 300);
  remove(el, ms + 100);
  return ms;
}

/** Reindeer pop up from the bottom edge, look around, and duck back down. */
export function reindeer(box) {
  // One on each side of the photo, so they frame it instead of covering it.
  const spots = [rand(0, 9), rand(76, 86)];
  spots.forEach((left, i) => {
    const el = document.createElement('div');
    el.className = 'peek';
    el.innerHTML = reindeerHeadSvg();
    el.style.left = `${left}%`;
    el.style.animationDelay = `${i * 0.35}s`;
    el.style.setProperty('--tilt', `${(left < 50 ? 1 : -1) * rand(6, 12)}deg`);
    box.appendChild(el);
    remove(el, 3800 + i * 350);
  });
  return 4500;
}

/** Wrapped presents tumble from the sky and bounce on the ground. */
export function presents(box, count = 16) {
  const h = box.clientHeight;
  for (let i = 0; i < count; i++) {
    const el = document.createElement('div');
    el.className = 'present';
    el.innerHTML = presentSvg();
    const size = rand(0.07, 0.13) * innerHeight;
    el.style.width = el.style.height = `${size}px`;
    el.style.left = `${rand(1, 96)}%`;
    el.style.setProperty('--fall', `${h + size * 0.2}px`);
    el.style.setProperty('--r0', `${rand(-90, 90)}deg`);
    el.style.setProperty('--r1', `${rand(-25, 25)}deg`);
    const dur = rand(2.4, 3.4);
    const delay = rand(0, 1.3);
    el.style.animationDuration = `${dur}s`;
    el.style.animationDelay = `${delay}s`;
    box.appendChild(el);
    remove(el, (dur + delay) * 1000 + 100);
  }
  return 4800;
}

/** A forest of decorated trees springs up along the bottom, then sinks back down. */
export function forest(box) {
  const n = 9;
  for (let i = 0; i < n; i++) {
    const el = document.createElement('div');
    el.className = 'pop-tree';
    el.innerHTML = treeSvg();
    const center = Math.abs(i - (n - 1) / 2) / ((n - 1) / 2); // 0 middle → 1 edges
    el.style.left = `${(i / (n - 1)) * 94 + rand(-1.5, 1.5)}%`;
    el.style.height = `${(14 + center * 16 + rand(-2, 2)).toFixed(1)}vh`;
    el.style.animationDelay = `${(Math.abs(i - (n - 1) / 2) * 0.12).toFixed(2)}s`;
    box.appendChild(el);
    remove(el, 4300);
  }
  return 4600;
}

// ---------- more effects ----------

function spawn(box, cls, html, css = {}) {
  const el = document.createElement('div');
  el.className = cls;
  el.innerHTML = html;
  for (const [k, v] of Object.entries(css)) {
    if (k.startsWith('--')) el.style.setProperty(k, v);
    else el.style[k] = v;
  }
  box.appendChild(el);
  return el;
}

const SKIN = '#f6c9a8';

/** Mele Kalikimaka! Santa in an aloha shirt and lei, surfing a wave along the bottom. */
export function surfSanta(box) {
  const waveLayer = (fill, cls) =>
    `<svg class="${cls}" viewBox="0 0 2000 100" preserveAspectRatio="none"><path d="M0 40 ${Array.from(
      { length: 16 },
      (_, i) => `Q${i * 125 + 62.5} ${i % 2 ? 62 : 14} ${(i + 1) * 125} 40`,
    ).join(' ')} V100 H0 Z" fill="${fill}"/><path d="M0 40 ${Array.from(
      { length: 16 },
      (_, i) => `Q${i * 125 + 62.5} ${i % 2 ? 62 : 14} ${(i + 1) * 125} 40`,
    ).join(' ')}" stroke="#fff" stroke-width="5" fill="none" stroke-dasharray="14 10" vector-effect="non-scaling-stroke"/></svg>`;
  const wave = spawn(box, 'surf-wave', waveLayer('#4fb3e8', 'w2') + waveLayer('#1e88c8', 'w1'));
  const santa = spawn(
    box,
    'surfer',
    `<svg viewBox="0 0 200 230">
      <ellipse cx="100" cy="205" rx="94" ry="12" fill="#ffd23b"/><path d="M14 205 H186" stroke="${RED}" stroke-width="4"/>
      <path d="M84 200 L90 162 M116 200 L110 162" stroke="${SKIN}" stroke-width="11" stroke-linecap="round"/>
      <path d="M78 150 H122 L126 174 H104 L100 164 L96 174 H74 Z" fill="#2b6cb0"/>
      <path d="M78 110 L46 94" stroke="${RED}" stroke-width="12" stroke-linecap="round"/><circle cx="43" cy="93" r="7" fill="${SKIN}"/>
      <g class="shaka"><path d="M122 110 L150 84" stroke="${RED}" stroke-width="12" stroke-linecap="round"/><circle cx="153" cy="81" r="7" fill="${SKIN}"/><path d="M153 81 L162 74 M153 81 L146 72" stroke="${SKIN}" stroke-width="4" stroke-linecap="round"/></g>
      <path d="M76 104 Q100 92 124 104 L127 154 H73 Z" fill="${RED}"/>
      <g fill="#fff"><circle cx="88" cy="122" r="4.5"/><circle cx="113" cy="134" r="4.5"/><circle cx="92" cy="145" r="3.5"/><circle cx="115" cy="114" r="3.5"/></g>
      <g fill="${GOLD}"><circle cx="88" cy="122" r="1.6"/><circle cx="113" cy="134" r="1.6"/><circle cx="92" cy="145" r="1.3"/><circle cx="115" cy="114" r="1.3"/></g>
      <path d="M84 102 Q100 126 116 102" stroke="#ff7ad1" stroke-width="7" stroke-dasharray="0.1 6" stroke-linecap="round" fill="none"/>
      <circle cx="100" cy="76" r="15" fill="${SKIN}"/>
      <path d="M84 76 Q86 108 100 110 Q114 108 116 76 Q108 87 100 87 Q92 87 84 76Z" fill="#fff"/>
      <rect x="87" y="69" width="11" height="7" rx="2.5" fill="#111"/><rect x="102" y="69" width="11" height="7" rx="2.5" fill="#111"/><path d="M98 72 H102" stroke="#111" stroke-width="2"/>
      <path d="M84 66 Q88 44 110 42 Q128 42 135 62 Q124 56 118 60 L116 66 Z" fill="${RED}"/>
      <rect x="82" y="61" width="37" height="8" rx="4" fill="#fff"/><circle cx="135" cy="63" r="6" fill="#fff"/>
    </svg>`,
  );
  remove(wave, 5300);
  remove(santa, 5300);
  return 5600;
}

/** A toy train full of presents chugs along the bottom, puffing smoke. */
export function train(box) {
  const wheel = (x, r) =>
    `<g class="wheel"><circle cx="${x}" cy="${118 - r}" r="${r}" fill="${RED}" stroke="${GOLD}" stroke-width="3"/><path d="M${x - r} ${118 - r} H${x + r} M${x} ${118 - 2 * r} V118" stroke="${GOLD}" stroke-width="2"/></g>`;
  const car = (x, color, load) => `
    <rect x="${x}" y="70" width="104" height="26" rx="4" fill="${color}"/>
    <rect x="${x}" y="70" width="104" height="5" fill="${GOLD}"/>
    ${load}
    ${wheel(x + 24, 11)}${wheel(x + 80, 11)}
    <path d="M${x - 14} 88 H${x}" stroke="#333" stroke-width="4"/>`;
  const box1 = `<rect x="178" y="42" width="30" height="28" rx="2" fill="${GOLD}"/><rect x="190" y="42" width="6" height="28" fill="${RED}"/>
    <rect x="212" y="50" width="26" height="20" rx="2" fill="#2b6cb0"/><rect x="222" y="50" width="6" height="20" fill="#fff"/>
    <rect x="242" y="36" width="20" height="34" rx="2" fill="${RED}"/><rect x="249" y="36" width="6" height="34" fill="${GOLD}"/>`;
  const tree = `<path d="M346 16 L370 50 H360 L378 70 H314 L332 50 H322 Z" fill="${GREEN}"/><polygon points="${starPoints(346, 14, 8, 3.5)}" fill="${GOLD}"/>
    <circle cx="340" cy="44" r="3" fill="#e23b3b"/><circle cx="352" cy="58" r="3" fill="#4fa3ff"/><circle cx="334" cy="62" r="3" fill="${GOLD}"/>`;
  const canes = `<g stroke-width="7" fill="none" stroke-linecap="round">
    <path d="M430 70 V34 Q430 24 440 24 Q450 24 450 34" stroke="#fff"/><path d="M430 70 V34 Q430 24 440 24 Q450 24 450 34" stroke="${RED}" stroke-dasharray="5 5"/>
    <path d="M462 70 V40 Q462 30 472 30 Q482 30 482 40" stroke="#fff"/><path d="M462 70 V40 Q462 30 472 30 Q482 30 482 40" stroke="${RED}" stroke-dasharray="5 5"/></g>
    <circle cx="500" cy="60" r="10" fill="#fbfdff"/><circle cx="500" cy="44" r="7" fill="#fbfdff"/>`;
  const el = spawn(
    box,
    'train',
    `<svg viewBox="0 0 530 125">
      <rect x="84" y="10" width="70" height="12" rx="3" fill="#222"/>
      <rect x="92" y="20" width="56" height="62" rx="4" fill="#c62828"/>
      <rect x="104" y="32" width="30" height="22" rx="3" fill="#ffe9a3"/>
      <rect x="20" y="44" width="78" height="38" rx="17" fill="${GREEN}"/>
      <rect x="44" y="44" width="6" height="38" fill="${GOLD}"/><rect x="68" y="44" width="6" height="38" fill="${GOLD}"/>
      <path d="M34 44 L29 18 H55 L50 44 Z" fill="#222"/><rect x="26" y="14" width="32" height="7" rx="2" fill="#333"/>
      <circle cx="18" cy="58" r="7" fill="#ffe27a"/>
      <path d="M22 84 L4 110 H34 Z" fill="${GOLD}"/>
      <rect x="14" y="82" width="140" height="10" fill="#333"/>
      ${wheel(48, 14)}${wheel(88, 14)}${wheel(130, 14)}
      ${car(168, '#2f6fbf', box1)}${car(296, RED, tree)}${car(424, '#7b3fa0', canes)}
    </svg>`,
  );
  const timer = setInterval(() => {
    const b = box.getBoundingClientRect();
    const s = el.getBoundingClientRect();
    if (!s.width) return;
    const p = spawn(box, 'puff', '', {
      left: `${s.left - b.left + s.width * (42 / 530)}px`,
      top: `${s.top - b.top + s.height * (12 / 125)}px`,
      '--s': rand(0.7, 1.3).toFixed(2),
    });
    remove(p, 1600);
  }, 180);
  setTimeout(() => clearInterval(timer), 5200);
  remove(el, 5600);
  return 5800;
}

/** A snowman slides in from a corner, waves and tips his hat. */
export function snowman(box) {
  const side = Math.random() < 0.5 ? 'left' : 'right';
  const el = spawn(
    box,
    `snowman ${side}`,
    `<svg viewBox="0 0 170 250">
      <g class="arm-l"><path d="M50 118 L12 96 M26 104 L18 88 M20 100 L4 102" stroke="#6b3f22" stroke-width="4.5" stroke-linecap="round" fill="none"/></g>
      <g class="arm-r"><path d="M120 118 L156 88 M144 98 L156 102 M150 92 L150 76" stroke="#6b3f22" stroke-width="4.5" stroke-linecap="round" fill="none"/></g>
      <circle cx="85" cy="198" r="50" fill="#f7fbff"/><circle cx="85" cy="124" r="38" fill="#f7fbff"/><circle cx="85" cy="68" r="29" fill="#f7fbff"/>
      <path d="M50 214 Q85 240 120 214" stroke="#d6e4f0" stroke-width="6" fill="none"/>
      <g fill="#222"><circle cx="85" cy="114" r="4.5"/><circle cx="85" cy="134" r="4.5"/><circle cx="85" cy="186" r="5"/><circle cx="85" cy="206" r="5"/>
        <circle cx="75" cy="62" r="3.8"/><circle cx="95" cy="62" r="3.8"/>
        <circle cx="72" cy="78" r="2"/><circle cx="79" cy="82" r="2"/><circle cx="86" cy="83" r="2"/><circle cx="93" cy="81" r="2"/><circle cx="99" cy="77" r="2"/></g>
      <path d="M85 69 L118 75 L85 76 Z" fill="#ff8a1f"/>
      <path d="M56 92 Q85 104 114 92 L114 102 Q85 114 56 102 Z" fill="${RED}"/>
      <path d="M98 100 L108 138 L94 136 Z" fill="${RED}"/>
      <path d="M66 96 v10 M78 99 v10 M90 99 v10 M102 97 v10 M98 116 l10 -2 M100 126 l9 -2" stroke="#fff" stroke-width="3"/>
      <g class="hat"><rect x="54" y="38" width="62" height="8" rx="4" fill="#222"/><rect x="64" y="4" width="42" height="36" rx="3" fill="#222"/>
        <rect x="64" y="29" width="42" height="7" fill="${RED}"/><circle cx="99" cy="31" r="3.5" fill="${RED}"/><path d="M92 33 l-8 -4 l4 8 Z" fill="${GREEN}"/></g>
    </svg>`,
  );
  remove(el, 4600);
  return 4800;
}

/** A parade of hopping gingerbread men across the bottom. */
export function gingerbread(box) {
  const C = '#b5652b';
  const man = (i) => `<div class="ginger" style="animation-delay:${(i * 0.13).toFixed(2)}s"><svg viewBox="0 0 100 130">
      <g stroke="${C}" stroke-linecap="round"><path d="M38 54 L12 64" stroke-width="17"/><path d="M62 54 L88 64" stroke-width="17"/>
        <path d="M42 86 L32 118" stroke-width="19"/><path d="M58 86 L68 118" stroke-width="19"/></g>
      <rect x="31" y="42" width="38" height="50" rx="14" fill="${C}"/><circle cx="50" cy="26" r="21" fill="${C}"/>
      <g stroke="#fff" stroke-width="2.6" fill="none" stroke-linecap="round">
        <path d="M8 60 l3 6 l3 -6 l3 6"/><path d="M83 60 l3 6 l3 -6 l3 6"/><path d="M25 116 l4 4 l4 -4 l4 4"/><path d="M63 116 l4 4 l4 -4 l4 4"/>
        <path d="M41 32 Q50 40 59 32"/></g>
      <circle cx="42" cy="22" r="3.2" fill="#fff"/><circle cx="58" cy="22" r="3.2" fill="#fff"/>
      <circle cx="50" cy="54" r="4" fill="${i % 2 ? '#e23b3b' : '#2fa36b'}"/><circle cx="50" cy="68" r="4" fill="${i % 2 ? '#2fa36b' : '#e23b3b'}"/><circle cx="50" cy="82" r="4" fill="${GOLD}"/>
      <path d="M36 44 L50 50 L64 44 L60 38 L50 44 L40 38 Z" fill="${['#e23b3b', '#2fa36b', '#4fa3ff'][i % 3]}"/>
    </svg></div>`;
  const el = spawn(box, 'parade', Array.from({ length: 6 }, (_, i) => man(i)).join(''));
  remove(el, 5400);
  return 5600;
}

/** Penguins in Santa hats belly-slide across the snow. */
export function penguins(box) {
  const penguin = `<svg viewBox="0 0 170 80">
    <ellipse cx="88" cy="52" rx="64" ry="22" fill="#1d2330"/><ellipse cx="86" cy="60" rx="52" ry="13" fill="#fff"/>
    <path d="M92 42 Q124 22 146 32 Q122 40 104 52 Z" fill="#0f141d"/>
    <path d="M150 46 L168 38 L164 52 Z M150 56 L168 54 L160 64 Z" fill="#ff9f1c"/>
    <circle cx="34" cy="42" r="21" fill="#1d2330"/><ellipse cx="29" cy="46" rx="13" ry="12" fill="#fff"/>
    <circle cx="25" cy="42" r="3.2" fill="#111"/><circle cx="26" cy="41" r="1" fill="#fff"/>
    <circle cx="30" cy="52" r="3.5" fill="#ff8a8a" opacity=".6"/>
    <path d="M14 46 L0 50 L14 53 Z" fill="#ff9f1c"/>
    <path d="M20 28 Q32 6 54 14 Q66 20 74 30 Q62 26 52 27 L48 30 Z" fill="${RED}"/>
    <path d="M16 30 Q32 18 50 29" stroke="#fff" stroke-width="7" stroke-linecap="round" fill="none"/><circle cx="74" cy="31" r="6" fill="#fff"/>
  </svg>`;
  for (let i = 0; i < 3; i++) {
    const el = spawn(box, 'penguin', penguin, {
      bottom: `${(1 + i * 2.6).toFixed(1)}vh`,
      animationDelay: `${(i * 0.55).toFixed(2)}s`,
      height: `${(10 - i * 1.2).toFixed(1)}vh`,
    });
    remove(el, 4400 + i * 550);
  }
  return 5200;
}

/** Shiny ornaments drop down on strings from the top and swing. */
export function ornaments(box) {
  const xs = [4, 13, 22, 76, 85, 94, 48];
  xs.slice(0, Math.random() < 0.5 ? 6 : 7).forEach((x, i) => {
    const color = ORNAMENTS[i % ORNAMENTS.length];
    const band = color === GOLD || color === '#ffffff' ? RED : GOLD;
    const el = spawn(
      box,
      'bauble',
      `<i class="string"></i><svg viewBox="0 0 60 72">
        <rect x="23" y="2" width="14" height="10" rx="2" fill="${GOLD}"/>
        <circle cx="30" cy="42" r="28" fill="${color}"/>
        <path d="M3 36 Q30 46 57 36" stroke="#fff" stroke-width="4" opacity=".75" fill="none"/>
        <path d="M2 48 l7 -6 l7 6 l7 -6 l7 6 l7 -6 l7 6 l7 -6 l7 6" stroke="${band}" stroke-width="3" fill="none"/>
        <ellipse cx="20" cy="30" rx="6" ry="9" fill="#fff" opacity=".45"/>
      </svg>`,
      {
        left: `${x + rand(-1.5, 1.5)}%`,
        '--len': `${rand(12, 30).toFixed(1)}vh`,
        '--sw': `${rand(7, 14).toFixed(1)}deg`,
        animationDelay: `${(i * 0.12).toFixed(2)}s`,
      },
    );
    remove(el, 4400);
  });
  return 4700;
}

/** Elves peek in from both sides and wink. */
export function elves(box) {
  const elf = (hat) => `<svg viewBox="0 0 140 175">
    <path d="M30 72 Q38 12 112 4 Q88 34 112 72 Z" fill="${hat}"/><circle class="bell" cx="113" cy="7" r="9" fill="${GOLD}"/>
    <path d="M24 98 L0 76 L30 116 Z M116 98 L140 76 L110 116 Z" fill="${SKIN}"/>
    <ellipse cx="70" cy="106" rx="44" ry="40" fill="${SKIN}"/>
    <rect x="20" y="62" width="100" height="16" rx="8" fill="${RED}"/>
    <path d="M26 70 l8 -6 l8 6 l8 -6 l8 6 l8 -6 l8 6 l8 -6 l8 6 l8 -6 l8 6 l8 -6 l8 6" stroke="#fff" stroke-width="2.5" fill="none"/>
    <ellipse cx="54" cy="102" rx="5" ry="7" fill="#222"/>
    <g class="wink"><ellipse cx="86" cy="102" rx="5" ry="7" fill="#222"/></g>
    <circle cx="40" cy="120" r="8" fill="#ff8a8a" opacity=".5"/><circle cx="100" cy="120" r="8" fill="#ff8a8a" opacity=".5"/>
    <circle cx="70" cy="114" r="5" fill="#f0a07c"/>
    <path d="M52 126 Q70 144 88 126" stroke="#a0432a" stroke-width="4" fill="none" stroke-linecap="round"/>
    <path d="M28 146 L48 158 L70 146 L92 158 L112 146 L112 175 H28 Z" fill="${GREEN}"/>
  </svg>`;
  const a = spawn(box, 'elf left', elf(GREEN), { top: `${rand(22, 45).toFixed(0)}%` });
  const b = spawn(box, 'elf right', elf(RED), { top: `${rand(30, 52).toFixed(0)}%`, animationDelay: '0.45s' });
  remove(a, 3900);
  remove(b, 4400);
  return 4600;
}

/** Snowballs fly in and splat against the screen. */
export function snowballs(box) {
  const splat = `<svg viewBox="0 0 100 100"><path d="M50 12 C62 10 64 24 74 22 C86 20 90 34 84 42 C94 50 90 64 78 64 C80 76 68 84 58 76 C52 88 38 86 36 76 C24 82 12 72 18 62 C6 56 8 40 20 38 C16 26 30 18 38 24 C40 14 46 12 50 12 Z" fill="#fbfdff"/>
    <ellipse cx="50" cy="50" rx="20" ry="16" fill="#e3edf6"/><circle cx="92" cy="20" r="4" fill="#fbfdff"/><circle cx="8" cy="84" r="5" fill="#fbfdff"/><circle cx="88" cy="88" r="3" fill="#fbfdff"/><circle cx="14" cy="14" r="3" fill="#fbfdff"/></svg>`;
  const spots = [
    [rand(4, 20), rand(15, 40)],
    [rand(78, 92), rand(12, 35)],
    [rand(6, 22), rand(50, 70)],
    [rand(76, 90), rand(50, 68)],
    [rand(30, 68), rand(8, 22)],
  ];
  spots.forEach(([x, y], i) => {
    const fromLeft = x < 50;
    const el = spawn(box, 'snowball', `<i class="ball"></i><div class="splat">${splat}</div>`, {
      left: `${x}%`,
      top: `${y}%`,
      '--dx': `${fromLeft ? -40 : 40}vw`,
      '--dy': `${rand(30, 60).toFixed(0)}vh`,
      '--rot': `${rand(0, 360).toFixed(0)}deg`,
      '--delay': `${(i * 0.38).toFixed(2)}s`,
    });
    remove(el, 4300 + i * 380);
  });
  return 5400;
}

/** A little plane flies past towing a "Mele Kalikimaka!" banner. */
export function banner(box) {
  const el = spawn(
    box,
    'tow',
    `<svg class="plane" viewBox="0 0 124 64">
      <ellipse class="prop" cx="8" cy="32" rx="2.5" ry="17" fill="#555"/>
      <circle cx="13" cy="32" r="5.5" fill="${GOLD}"/>
      <path d="M14 32 Q20 20 40 20 L100 24 Q112 26 112 32 Q112 38 100 40 L40 44 Q20 44 14 32 Z" fill="${RED}"/>
      <path d="M96 24 L112 4 H119 L111 28 Z" fill="${RED}"/>
      <rect x="34" y="12" width="46" height="5" rx="2.5" fill="#9e1b1b"/><path d="M42 17 V28 M72 17 V28" stroke="#9e1b1b" stroke-width="2"/>
      <ellipse cx="56" cy="36" rx="22" ry="6" fill="#9e1b1b"/>
      <circle cx="58" cy="17" r="7" fill="${SKIN}"/><path d="M51 15 Q55 2 68 6 Q72 10 74 16 Q66 12 64 15 Z" fill="${RED}"/><path d="M50 15 H66" stroke="#fff" stroke-width="4" stroke-linecap="round"/>
      <path d="M52 20 Q58 30 64 20" fill="#fff"/>
      <path d="M44 44 V52 M80 42 V52" stroke="#333" stroke-width="2"/><circle cx="44" cy="54" r="5" fill="#222"/><circle cx="80" cy="54" r="5" fill="#222"/>
    </svg><i class="rope"></i><div class="flag">🌺 Mele Kalikimaka! 🎄</div>`,
  );
  const w = el.offsetWidth;
  el.style.setProperty('--dist', `${box.clientWidth + w + 40}px`);
  remove(el, 5900);
  return 6000;
}

/** Fireworks of gold, red and green stars. */
export function fireworks(box) {
  const colors = [GOLD, '#ff4d4d', '#3bff7a', '#ffffff', '#4fa3ff'];
  const bursts = [
    [rand(10, 28), rand(14, 34)],
    [rand(72, 90), rand(12, 30)],
    [rand(40, 60), rand(10, 22)],
  ];
  bursts.forEach(([x, y], i) => {
    const delay = i * 0.6;
    const rocket = spawn(box, 'rocket', '', { left: `${x}%`, '--y': `${y}%`, animationDelay: `${delay}s` });
    remove(rocket, (delay + 0.8) * 1000);
    const burst = spawn(box, 'burst', '', { left: `${x}%`, top: `${y}%` });
    const color = colors[i % colors.length];
    let html = '';
    for (let k = 0; k < 26; k++) {
      html += `<i style="--a:${((360 / 26) * k + rand(-5, 5)).toFixed(0)}deg;--d:${rand(13, 24).toFixed(1)}vh;color:${
        k % 3 ? color : pick(colors)
      };animation-delay:${(delay + 0.7).toFixed(2)}s">${STAR_SVG}</i>`;
    }
    burst.innerHTML = html;
    remove(burst, (delay + 2.6) * 1000);
  });
  return 4300;
}

export const EFFECTS = {
  sleigh,
  reindeer,
  presents,
  forest,
  surfSanta,
  train,
  snowman,
  gingerbread,
  penguins,
  ornaments,
  elves,
  snowballs,
  banner,
  fireworks,
};

/** Shuffled bag so every effect comes round regularly without repeating back-to-back. */
function bag(items) {
  let left = [];
  let last = null;
  return () => {
    if (!left.length) {
      left = [...items].sort(() => Math.random() - 0.5);
      if (left[0] === last && left.length > 1) left.push(left.shift());
    }
    last = left.shift();
    return last;
  };
}

export const nextEffect = bag(Object.keys(EFFECTS));
export const TRANSITIONS = ['star', 'circle', 'unwrap', 'wipe', 'zoom', 'fade', 'stripes', 'diamond'];
export const nextTransition = bag(TRANSITIONS);

/** Star-shaped reveal keyframes (clip-path polygons need matching point counts, so build them here). */
export function installStarTransition() {
  const frames = [0, 0.5, 1]
    .map((k) => {
      const R = 2 + k * 205;
      return `${k * 100}% { clip-path: polygon(${starPoints(50, 50, R, R * 0.45)
        .split(' ')
        .map((p) => p.split(',').map((v) => `${v}%`).join(' '))
        .join(', ')}); }`;
    })
    .join('\n');
  const style = document.createElement('style');
  style.textContent = `@keyframes tStar { ${frames} }`;
  document.head.appendChild(style);
}
