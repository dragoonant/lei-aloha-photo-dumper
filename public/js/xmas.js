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
export function hangLights(svg) {
  const holder = svg.parentElement;
  const SEGS = 9;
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

export function startSnow(canvas) {
  const ctx = canvas.getContext('2d');
  let w = 0;
  let h = 0;
  let flakes = [];
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  function resize() {
    w = canvas.width = Math.round(innerWidth * dpr);
    h = canvas.height = Math.round(innerHeight * dpr);
    const n = Math.round((innerWidth * innerHeight) / 11000);
    flakes = Array.from({ length: n }, () => newFlake(true));
  }
  function newFlake(anywhere) {
    const z = Math.random(); // depth: 0 far, 1 near
    return {
      x: Math.random() * w,
      y: anywhere ? Math.random() * h : -10 * dpr,
      r: (0.8 + z * 2.8) * dpr,
      vy: (0.35 + z * 1.1) * dpr,
      drift: Math.random() * Math.PI * 2,
      sway: (0.3 + Math.random() * 0.8) * dpr,
      a: 0.35 + z * 0.55,
    };
  }
  let last = performance.now();
  function frame(t) {
    const dt = Math.min(3, (t - last) / 16.7);
    last = t;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#fff';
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

export const EFFECTS = { sleigh, reindeer, presents, forest };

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
export const TRANSITIONS = ['star', 'circle', 'unwrap', 'wipe', 'zoom', 'fade'];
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
