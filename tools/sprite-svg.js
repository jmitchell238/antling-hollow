// Every sprite as SVG, facing right on a 100x100 board. Plain JS with no imports so the same text runs
// in Figma (use_figma) to build the sprite sheet and in a browser to preview it. The sheet layout is
// mirrored in src/render/atlas.ts.
let gradientId = 0;

const n = (v) => Math.round(v * 100) / 100;

function doc(body, defs, scale) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100" viewBox="0 0 100 100"><defs>${defs.join('')}</defs><g transform="translate(${50 * (1 - scale)} ${50 * (1 - scale)}) scale(${scale})">${body.join('')}</g></svg>`;
}

function painter() {
  const defs = [];
  const body = [];
  const radial = (stops, cx = 0.38, cy = 0.32, r = 0.75) => {
    const id = `g${gradientId++}`;
    defs.push(`<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}">${stops.map(([o, c, a = 1]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a}"/>`).join('')}</radialGradient>`);
    return `url(#${id})`;
  };
  const oval = (x, y, rx, ry, fill, extra = '') => body.push(`<ellipse cx="${n(x)}" cy="${n(y)}" rx="${n(rx)}" ry="${n(ry)}" fill="${fill}" ${extra}/>`);
  const path = (d, fill, stroke = 'none', width = 0, extra = '') => body.push(`<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`);
  const line = (pts, color, width) => path(`M${pts.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}`, 'none', color, width);
  /** A shaded, glossy body part. */
  const chitin = (x, y, rx, ry, c) => {
    oval(x, y, rx, ry, radial([[0, c.light], [0.55, c.base], [1, c.dark]]), `stroke="${c.edge}" stroke-width="0.9"`);
    oval(x - rx * 0.28, y - ry * 0.42, rx * 0.34, ry * 0.2, radial([[0, '#ffffff', 0.85], [1, '#ffffff', 0]], 0.5, 0.5, 0.5));
  };
  const shadow = (x, y, rx, ry) => oval(x, y, rx, ry, radial([[0, '#1a0d05', 0.38], [1, '#1a0d05', 0]], 0.5, 0.5, 0.5));
  return { body, defs, radial, oval, path, line, chitin, shadow, svg: (scale = 1) => doc(body, defs, scale) };
}

// Jobs differ by body, the way real ant castes do: nothing is worn.
const LOOKS = {
  scout: { light: '#ff9a6b', base: '#c63d1d', dark: '#6d1c0b', edge: '#3d0f05', leg: '#4a1608', head: 0.95, thorax: 0.88, gaster: 0.86, jaw: 1, legs: 1.14, thick: 0.85 },
  forager: { light: '#ffd27a', base: '#c47b17', dark: '#6b3f06', edge: '#3f2504', leg: '#4d2e06', head: 0.95, thorax: 1, gaster: 1.28, jaw: 0.9, legs: 1, thick: 1 },
  nurse: { light: '#f7d3b0', base: '#b9744c', dark: '#6d3d22', edge: '#3f2112', leg: '#4d2a17', head: 0.86, thorax: 0.78, gaster: 1.02, jaw: 0.6, legs: 0.84, thick: 0.72 },
  digger: { light: '#b98a63', base: '#6e4526', dark: '#2f1b0c', edge: '#1c0f06', leg: '#2b190b', head: 1.28, thorax: 1.3, gaster: 0.98, jaw: 1.5, legs: 0.95, thick: 1.5 },
  guard: { light: '#8c93a8', base: '#2f3447', dark: '#0d101b', edge: '#04060b', leg: '#141722', head: 1.6, thorax: 1.2, gaster: 0.84, jaw: 2, legs: 1.02, thick: 1.2 },
};

/** Six jointed legs: two tripods that take turns. `step` runs -1..1; `lift` shortens the swinging set. */
function legs(p, L, phase, mode) {
  const rows = [
    { hip: 57, foot: 78, knee: 68, spread: 30 },
    { hip: 52, foot: 52, knee: 53, spread: 37 },
    { hip: 47, foot: 18, knee: 32, spread: 34 },
  ];
  rows.forEach((row, i) => {
    for (const side of [-1, 1]) {
      const tripod = (i + (side > 0 ? 1 : 0)) % 2;
      let swing = 0;
      let lift = 0;
      if (mode === 'walk') {
        const a = phase * Math.PI * 2 + tripod * Math.PI;
        swing = Math.cos(a) * 9;
        lift = Math.max(0, -Math.sin(a));
      } else if (mode === 'dig' && i === 0) {
        swing = Math.sin(phase * Math.PI * 2 + tripod * Math.PI) * 8;
      } else if (mode === 'bite' && i === 0) {
        swing = [0, 7, 9, 3][Math.round(phase * 4) % 4];
      }
      const s = row.spread * L.legs * (1 - lift * 0.16);
      const hip = [row.hip, 50 + side * 5];
      const knee = [row.knee + swing * 0.45, 50 + side * s * 0.66];
      const ankle = [row.foot + swing * 0.9, 50 + side * s * 0.94];
      const toe = [row.foot + swing + (i === 2 ? -6 : 5), 50 + side * s * 1.08];
      const w = L.thick || 1;
      p.line([hip, knee], L.edge, 4.4 * w);
      p.line([hip, knee], L.leg, 3.2 * w);
      p.line([knee, ankle], L.leg, 2.4 * w);
      p.line([ankle, toe], L.leg, 1.5 * w);
      p.oval(knee[0], knee[1], 2 * w, 2 * w, L.leg);
    }
  });
}

function ant(look, action, frame, count) {
  const L = LOOKS[look];
  const p = painter();
  const phase = frame / count;
  const wave = Math.sin(phase * Math.PI * 2);
  let lunge = 0;
  let open = 0.35;
  let feelers = wave * 2;
  if (action === 'walk') feelers = wave * 4;
  if (action === 'idle') feelers = [0, 4, 0, -4][frame % 4];
  if (action === 'dig') { lunge = [0, 4, 6, 2][frame % 4]; open = [1, 0.7, 0.05, 0.5][frame % 4]; feelers = [6, 9, 10, 8][frame % 4]; }
  if (action === 'bite') { lunge = [-2, 3, 8, 2][frame % 4]; open = [0.6, 1.2, 0.1, 0.4][frame % 4]; feelers = [-6, -9, -4, -2][frame % 4]; }
  if (action === 'give') { lunge = [0, 3, 4, 1][frame % 4]; open = [0.2, 0.6, 0.9, 0.5][frame % 4]; feelers = [2, -5, -7, -2][frame % 4]; }
  const bob = action === 'walk' ? Math.sin(phase * Math.PI * 4) * 0.6 : action === 'idle' ? wave * 0.4 : 0;
  const sway = action === 'walk' ? wave * 1.6 : 0;

  p.shadow(48, 54, 36, 19);
  legs(p, L, phase, action);

  // Gaster with its segment bands, the narrow waist, then the thorax.
  const gx = 27 - bob, gy = 50 + sway, grx = 19 * L.gaster, gry = 13.5 * L.gaster;
  p.chitin(gx, gy, grx, gry, L);
  for (const k of [-0.25, 0.15, 0.5]) p.path(`M${n(gx + grx * k)} ${n(gy - gry * 0.86)}Q${n(gx + grx * k - 4)} ${n(gy)} ${n(gx + grx * k)} ${n(gy + gry * 0.86)}`, 'none', L.edge, 0.8, 'opacity="0.5"');
  p.chitin(44.5 + bob, 50 + sway * 0.4, 4.2, 4.6, L);
  p.chitin(55 + bob, 50, 10 * L.thorax, 7.4 * L.thorax, L);

  const hx = 72 - (L.head - 1) * 7 + bob + lunge, hy = 50 - sway * 0.4;
  const hr = 11.5 * L.head, hw = 11 * L.head;
  // Jaws sit under the head so their roots are hidden.
  for (const side of [-1, 1]) {
    const bx = hx + hr * 0.82, by = hy + side * hw * 0.42;
    const tip = [bx + 9.5 * L.jaw, hy + side * (1.5 + open * 8 * L.jaw)];
    p.path(`M${n(bx - 2)} ${n(by - side * 2)}Q${n(bx + 10 * L.jaw)} ${n(by + side * (2 + open * 7))} ${n(tip[0])} ${n(tip[1])}Q${n(bx + 5)} ${n(by - side * 1)} ${n(bx)} ${n(by + side * 3.5)}Z`, L.edge, L.leg, 1);
  }
  p.chitin(hx, hy, hr, hw, L);
  // Compound eyes on the sides of the head.
  for (const side of [-1, 1]) {
    p.oval(hx + hr * 0.18, hy + side * hw * 0.72, 3.4 * L.head, 2.9 * L.head, p.radial([[0, '#55606e'], [0.6, '#12151c'], [1, '#000000']]));
    p.oval(hx + hr * 0.24, hy + side * hw * 0.72 - 1, 1.1, 0.9, '#ffffff', 'opacity="0.9"');
  }
  // Elbowed antennae.
  for (const side of [-1, 1]) {
    const root = [hx + hr * 0.55, hy + side * 3.5];
    const elbow = [hx + hr * 0.75, hy + side * (hw + 8) + feelers * side * 0.3];
    const mid = [elbow[0] + 6, elbow[1] + side * 2 + feelers * 0.5];
    const tip = [elbow[0] + 11 + feelers * 0.3, elbow[1] - side * 1 + feelers];
    p.line([root, elbow], L.leg, 2);
    p.line([elbow, mid, tip], L.leg, 1.6);
    p.oval(tip[0], tip[1], 1.5, 1.5, L.leg);
    p.oval(elbow[0], elbow[1], 1.4, 1.4, L.leg);
  }

  if (action === 'dig') for (const [dx, dy, r] of [[14, -12, 2.4], [18, 9, 1.8], [10, 16, 1.4], [21, -3, 1.6]]) {
    if (frame === 2 || frame === 3) p.oval(hx + dx + (frame - 2) * 4, 50 + dy * (1 + (frame - 2) * 0.3), r, r, '#b07a45', 'stroke="#5a3618" stroke-width="0.6"');
  }
  return p.svg(0.91);
}

/** The same ant from the side, for the surface: feet on the ground line (y = 86), facing right. */
function antSide(look, action, frame, count) {
  const L = LOOKS[look];
  const p = painter();
  const phase = frame / count;
  const wave = Math.sin(phase * Math.PI * 2);
  const give = action === 'give';
  const lunge = give ? [0, 3, 4, 1][frame % 4] : 0;
  const open = give ? [0.2, 0.6, 0.9, 0.5][frame % 4] : 0.3;
  const bob = action === 'walk' ? Math.sin(phase * Math.PI * 4) * 1.2 : wave * 0.5;
  const feelers = action === 'idle' ? [0, 4, 0, -4][frame % 4] : give ? [2, -5, -7, -2][frame % 4] : wave * 4;
  const ground = 86;
  const w = L.thick || 1;
  const dip = give ? [0, 3, 5, 2][frame % 4] : 0;

  p.shadow(48, ground, 38, 6);
  // Three legs each side; knees ride high and the two tripods take turns.
  const leg = (i, far) => {
    const tripod = (i + (far ? 1 : 0)) % 2;
    const a = phase * Math.PI * 2 + tripod * Math.PI;
    const swing = action === 'walk' ? Math.cos(a) * 8 : 0;
    const lift = action === 'walk' ? Math.max(0, -Math.sin(a)) * 7 : 0;
    const hip = [[60, 55, 50][i] + (far ? 3 : 0), 63 + bob];
    const reach = [20, 2, -22][i] * L.legs;
    const foot = [hip[0] + reach + swing + (far ? 4 : 0), ground - lift - (far ? 3 : 0)];
    const knee = [hip[0] + reach * 0.55 + swing * 0.5, hip[1] - 4 - lift * 0.5 + (i === 1 ? 3 : 0)];
    const color = far ? L.edge : L.leg;
    p.line([hip, knee], color, 3.6 * w);
    p.line([knee, [foot[0] - 3, foot[1] - 3]], color, 2.4 * w);
    p.line([[foot[0] - 3, foot[1] - 3], [foot[0] + 3, foot[1]]], color, 1.6 * w);
    p.oval(knee[0], knee[1], 1.9 * w, 1.9 * w, color);
  };
  for (let i = 0; i < 3; i++) leg(i, true);

  const gx = 27, gy = 57 + bob * 0.6, grx = 18 * L.gaster, gry = 13 * L.gaster;
  p.chitin(gx, gy, grx, gry, L);
  for (const k of [-0.25, 0.15, 0.5]) p.path(`M${n(gx + grx * k)} ${n(gy - gry * 0.86)}Q${n(gx + grx * k - 4)} ${n(gy)} ${n(gx + grx * k)} ${n(gy + gry * 0.86)}`, 'none', L.edge, 0.8, 'opacity="0.5"');
  p.chitin(45, 62 + bob, 4.2, 4.4, L);
  p.chitin(55, 58 + bob, 10 * L.thorax, 8 * L.thorax, L);

  const hx = 72 - (L.head - 1) * 7 + lunge, hy = 49 + bob + dip;
  const hr = 11 * L.head, hh = 10 * L.head;
  for (const far of [true, false]) {
    const bx = hx + hr * 0.75, by = hy + hh * (far ? 0.35 : 0.55);
    p.path(`M${n(bx - 3)} ${n(by - 3)}Q${n(bx + 9 * L.jaw)} ${n(by - 2)} ${n(bx + 7.5 * L.jaw)} ${n(by + 3 + open * 7 * (far ? 0.2 : 1))}Q${n(bx + 3)} ${n(by + 3)} ${n(bx - 3)} ${n(by + 3)}Z`, far ? L.dark : L.edge, L.leg, 1);
  }
  const feeler = (far) => {
    const root = [hx + hr * (far ? 0.35 : 0.55), hy - hh * 0.6];
    const elbow = [root[0] + 3 + (far ? -5 : 0), root[1] - 15 + feelers * 0.4];
    const tip = [elbow[0] + 13 + feelers * 0.3, elbow[1] + 5 + feelers];
    p.line([root, elbow], far ? L.edge : L.leg, 2);
    p.line([elbow, [elbow[0] + 8, elbow[1] - 1 + feelers * 0.5], tip], far ? L.edge : L.leg, 1.6);
    p.oval(tip[0], tip[1], 1.5, 1.5, far ? L.edge : L.leg);
  };
  feeler(true);
  p.chitin(hx, hy, hr, hh, L);
  p.oval(hx + hr * 0.3, hy - hh * 0.12, 4 * L.head, 4.4 * L.head, p.radial([[0, '#55606e'], [0.6, '#12151c'], [1, '#000000']]));
  p.oval(hx + hr * 0.38, hy - hh * 0.3, 1.4, 1.2, '#ffffff');
  feeler(false);
  for (let i = 0; i < 3; i++) leg(i, false);
  return p.svg();
}

function queen(action, frame) {
  const L = { light: '#e59a6a', base: '#8f3f1c', dark: '#3f1606', edge: '#240b02', leg: '#35130a', legs: 0.95 };
  const p = painter();
  const phase = frame / 4;
  const wave = Math.sin(phase * Math.PI * 2);
  const push = action === 'lay' ? [1, 1.07, 1.12, 1.03][frame] : 1 + wave * 0.015;
  p.shadow(45, 54, 44, 24);
  legs(p, L, phase, 'idle');
  p.chitin(29 - (push - 1) * 40, 50, 25 * push, 18.5 * push, L);
  for (const k of [-0.5, -0.15, 0.2, 0.55]) p.path(`M${n(29 + 25 * k)} ${n(50 - 16.5 * push)}Q${n(23 + 25 * k)} 50 ${n(29 + 25 * k)} ${n(50 + 16.5 * push)}`, 'none', L.edge, 1.3, 'opacity="0.6"');
  p.chitin(55, 50, 5, 6, L);
  p.chitin(65, 50, 11, 10, L);
  // Old wing stubs.
  for (const side of [-1, 1]) p.path(`M62 ${50 + side * 7}Q50 ${50 + side * 22} 38 ${50 + side * 19}Q50 ${50 + side * 13} 62 ${50 + side * 7}Z`, '#e8f4ff', '#8aa0c0', 0.7, 'opacity="0.55"');
  for (const side of [-1, 1]) p.path(`M84 ${50 + side * 5}Q93 ${50 + side * 9} 93 ${50 + side * 2}Q89 ${50 + side * 5} 86 ${50 + side * 2}Z`, L.dark, L.edge, 0.8);
  p.chitin(80, 50, 10, 11, L);
  for (const side of [-1, 1]) {
    p.oval(81, 50 + side * 8, 3, 2.6, '#0d0a12');
    p.oval(81.5, 50 + side * 8 - 1, 1, 0.8, '#ffffff');
    const f = wave * 3;
    p.line([[85, 50 + side * 4], [88, 50 + side * 19], [96, 50 + side * 21 + f], [99, 50 + side * 17 + f]], L.leg, 1.8);
  }
  return p.svg();
}

function beetle(shell, action, frame) {
  const p = painter();
  const phase = frame / 4;
  const attack = action === 'attack';
  const lunge = attack ? [-2, 3, 7, 2][frame] : 0;
  const L = { edge: shell.edge, leg: shell.leg, legs: 1.02 };
  p.shadow(46, 55, 40, 28);
  legs(p, L, phase, attack ? 'bite' : 'walk');
  const hx = 76 + lunge;
  for (const side of [-1, 1]) {
    const open = attack ? [0.5, 1.2, 0.1, 0.4][frame] : 0.3;
    p.path(`M${hx + 8} ${50 + side * 6}Q${hx + 20} ${50 + side * (8 + open * 8)} ${hx + 19} ${50 + side * open * 7}Q${hx + 14} ${50 + side * 5} ${hx + 9} ${50 + side * 2}Z`, shell.leg, shell.edge, 1);
    p.line([[hx + 6, 50 + side * 8], [hx + 12, 50 + side * 22], [hx + 20, 50 + side * (24 + Math.sin(phase * 6.28) * 3)]], shell.leg, 2);
  }
  p.chitin(hx, 50, 12, 14, shell);
  p.chitin(60 + lunge * 0.5, 50, 13, 19, shell);
  p.chitin(36, 50, 30, 25, shell);
  p.line([[7, 50], [62, 50]], shell.edge, 1.6);
  for (const side of [-1, 1]) {
    for (const k of [8, 15]) p.path(`M14 ${50 + side * k}Q36 ${50 + side * (k + 5)} 58 ${50 + side * k}`, 'none', shell.edge, 0.7, 'opacity="0.45"');
    p.oval(hx + 4, 50 + side * 9, 3.6, 3.2, '#0b0d10');
    p.oval(hx + 4.8, 50 + side * 9 - 1.2, 1.2, 1, '#ffffff');
  }
  if (shell.spots) for (const [x, y, r] of [[24, 40, 3], [40, 63, 3.5], [46, 36, 2.5], [22, 59, 2]]) p.oval(x, y, r, r, '#ffffff', 'opacity="0.85"');
  return p.svg();
}

function spider(action, frame) {
  const p = painter();
  const attack = action === 'attack';
  const phase = frame / 4;
  const lunge = attack ? [-2, 3, 7, 2][frame] : 0;
  p.shadow(46, 55, 42, 30);
  for (let i = 0; i < 4; i++) for (const side of [-1, 1]) {
    const lift = Math.sin(phase * 6.28 + i * 1.7 + (side > 0 ? 3.14 : 0)) * (attack ? 5 : 3);
    const reach = [30, 10, -12, -30][i];
    const front = attack && i === 0 ? lunge * 1.5 : 0;
    const hip = [56 - i * 5, 50 + side * 9];
    const knee = [56 + reach * 0.55 + lift * 0.5 + front, 50 + side * (36 - Math.abs(lift))];
    const toe = [56 + reach * 1.25 + lift + front, 50 + side * (44 - (i === 0 || i === 3 ? 8 : 0))];
    p.line([hip, knee], '#1b0f26', 5);
    p.line([hip, knee], '#4a2a66', 3.4);
    p.line([knee, toe], '#3a2052', 2.6);
    p.oval(knee[0], knee[1], 2.6, 2.6, '#c9a6e8');
  }
  const fur = { light: '#c9a0e8', base: '#6c3f93', dark: '#2c1545', edge: '#1b0f26' };
  p.chitin(30, 50, 22, 21, fur);
  for (let i = 0; i < 46; i++) {
    const a = i * 2.4, r = 3 + (i * 7) % 18;
    p.line([[30 + Math.cos(a) * r, 50 + Math.sin(a) * r], [30 + Math.cos(a) * (r + 3) - 1.5, 50 + Math.sin(a) * (r + 3)]], '#d9bdf0', 0.6);
  }
  p.chitin(62 + lunge, 50, 15, 15, fur);
  for (const side of [-1, 1]) {
    p.oval(72 + lunge, 50 + side * 6, 4.8, 4.8, '#0b0912');
    p.oval(73.2 + lunge, 50 + side * 6 - 1.8, 1.7, 1.5, '#ffffff');
    p.oval(68 + lunge, 50 + side * 12.5, 2.2, 2.2, '#0b0912');
    p.path(`M${75 + lunge} ${50 + side * 3}Q${83 + lunge} ${50 + side * (attack ? 9 : 5)} ${81 + lunge} ${50 + side * 1}Z`, '#e8d8f4', '#1b0f26', 0.8);
  }
  return p.svg();
}

function berry(p, x, y, r, stops, edge) {
  p.oval(x, y, r, r, p.radial(stops), `stroke="${edge}" stroke-width="0.8"`);
  p.oval(x - r * 0.35, y - r * 0.4, r * 0.28, r * 0.18, '#ffffff', 'opacity="0.8"');
}

function leaf(p, x, y, w, h) {
  p.path(`M${x - w} ${y}Q${x} ${y - h} ${x + w} ${y}Q${x} ${y + h} ${x - w} ${y}Z`, p.radial([[0, '#a8e06a'], [1, '#2f6b17']]), '#1f4a0e', 0.8);
  p.line([[x - w, y], [x + w * 0.8, y]], '#1f4a0e', 0.8);
}

function cluster(p, stops, edge) {
  p.shadow(50, 82, 36, 10);
  p.line([[50, 46], [52, 26], [60, 16]], '#4d6b22', 3);
  leaf(p, 68, 22, 18, 13);
  for (const [x, y, r] of [[38, 52, 15], [62, 54, 15], [28, 70, 14], [52, 70, 17], [72, 72, 13], [50, 46, 12]]) berry(p, x, y, r, stops, edge);
}

function gem(p, stops, edge) {
  p.shadow(50, 84, 38, 10);
  for (const [x, top, w, lean] of [[30, 44, 12, -6], [70, 38, 13, 7], [50, 14, 17, 0]]) {
    p.path(`M${x + lean} ${top}L${x + w} ${top + 24}L${x + w * 0.75} 84L${x - w * 0.75} 84L${x - w} ${top + 24}Z`, p.radial(stops, 0.3, 0.25, 0.9), edge, 1.2);
    p.path(`M${x + lean} ${top}L${x + w * 0.15} ${top + 28}L${x} 84L${x - w * 0.75} 84L${x - w} ${top + 24}Z`, '#ffffff', 'none', 0, 'opacity="0.28"');
    p.line([[x + lean, top], [x + w * 0.15, top + 28], [x, 84]], '#ffffff', 0.8);
  }
}

const ITEMS = {
  berry: (p) => cluster(p, [[0, '#ff8d97'], [0.55, '#d11f3f'], [1, '#6e0a20']], '#4a0613'),
  frostberry: (p) => cluster(p, [[0, '#cdeeff'], [0.55, '#3d93d8'], [1, '#123e6e']], '#0c2a4c'),
  seed: (p) => {
    p.shadow(50, 80, 36, 12);
    for (const [x, y, turn] of [[34, 64, -28], [66, 66, 30], [50, 44, 4]]) {
      p.oval(x, y, 13, 21, p.radial([[0, '#fff0c0'], [0.55, '#d69a3a'], [1, '#7c4c10']]), `stroke="#56330a" stroke-width="1" transform="rotate(${turn} ${x} ${y})"`);
      p.path(`M${x} ${y - 16}Q${x + 4} ${y} ${x} ${y + 16}`, 'none', '#7c4c10', 1.2, `transform="rotate(${turn} ${x} ${y})"`);
    }
  },
  mushroom: (p) => {
    p.shadow(50, 86, 32, 9);
    p.path('M40 52Q36 72 38 84Q50 90 62 84Q64 72 60 52Z', p.radial([[0, '#fffaf0'], [1, '#c9ae86']]), '#7b6344', 1);
    p.path('M10 54Q14 16 50 14Q86 16 90 54Q70 64 50 60Q30 64 10 54Z', p.radial([[0, '#ff9c7a'], [0.55, '#c4321f'], [1, '#651007']]), '#3f0a04', 1.2);
    for (const [x, y, rx, ry] of [[32, 32, 7, 5], [55, 24, 8, 5], [72, 40, 6, 5], [48, 44, 4, 3], [21, 47, 4, 3]]) p.oval(x, y, rx, ry, p.radial([[0, '#ffffff'], [1, '#f0dcc8']]));
  },
  crystal: (p) => gem(p, [[0, '#f0fdff'], [0.5, '#69c8ee'], [1, '#1b5f94']], '#0f3d63'),
  icegem: (p) => gem(p, [[0, '#fbf5ff'], [0.5, '#a98ef0'], [1, '#43309a']], '#2b1d6b'),
  egg: (p) => {
    p.shadow(52, 82, 28, 10);
    p.oval(50, 52, 24, 33, p.radial([[0, '#ffffff'], [0.6, '#f4ead2'], [1, '#bfa97e']]), 'stroke="#8d7a54" stroke-width="1"');
    p.oval(52, 58, 11, 18, p.radial([[0, '#e0c78e', 0.7], [1, '#e0c78e', 0]], 0.5, 0.5, 0.5));
    p.oval(41, 37, 6, 10, '#ffffff', 'opacity="0.85"');
  },
  bed: (p) => {
    p.shadow(50, 82, 46, 16);
    p.oval(50, 78, 40, 15, p.radial([[0, '#a9793d'], [1, '#6d471d']]), 'stroke="#4a2e10" stroke-width="1"');
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4, x = 50 + Math.cos(a) * ((i * 11) % 34), y = 78 + Math.sin(a) * ((i * 5) % 11);
      p.line([[x - 8, y + Math.sin(i) * 3], [x + 8, y - Math.sin(i) * 3]], ['#e8c77a', '#c89a4c', '#f4dc9c'][i % 3], 2);
    }
  },
  pebble: (p) => {
    p.shadow(52, 78, 34, 12);
    for (const [x, y, rx, ry] of [[38, 62, 24, 18], [68, 54, 19, 16], [56, 72, 15, 11]]) p.oval(x, y, rx, ry, p.radial([[0, '#e4f6ff'], [0.55, '#7fc4e8'], [1, '#2c6489']]), 'stroke="#1d4763" stroke-width="1"');
  },
};

function item(name) {
  const p = painter();
  ITEMS[name](p);
  return p.svg();
}

const SHELLS = {
  beetle: { light: '#a8ffd0', base: '#178a5c', dark: '#06331f', edge: '#032014', leg: '#0c2b1f' },
  frostbug: { light: '#f4fdff', base: '#74b8dc', dark: '#2a5d80', edge: '#173a52', leg: '#2a5d80', spots: true },
};

/** The sheet: every row is one strip of equal cells. */
function sheet() {
  const rows = [];
  let y = 0;
  const add = (name, size, cells) => {
    rows.push({ name, size, y, cells });
    y += size;
  };
  const ACTIONS = [['idle', 4], ['walk', 8], ['dig', 4], ['bite', 4], ['give', 4]];
  for (const look of Object.keys(LOOKS)) {
    add(look, 144, ACTIONS.flatMap(([action, count]) => Array.from({ length: count }, (_, f) => ({ name: `${look}/${action}/${f}`, svg: () => ant(look, action, f, count) }))));
  }
  add('queen', 256, ['idle', 'lay'].flatMap((a) => [0, 1, 2, 3].map((f) => ({ name: `queen/${a}/${f}`, svg: () => queen(a, f) }))));
  for (const kind of ['beetle', 'spider', 'frostbug']) {
    add(kind, 208, ['idle', 'attack'].flatMap((a) => [0, 1, 2, 3].map((f) => ({ name: `${kind}/${a}/${f}`, svg: () => (kind === 'spider' ? spider(a, f) : beetle(SHELLS[kind], a, f)) }))));
  }
  // Side views go last so the rows above keep their places.
  const sides = [];
  for (const look of Object.keys(LOOKS)) {
    sides.push([`${look}-side`, [['idle', 4], ['walk', 8], ['give', 4]].flatMap(([action, count]) => Array.from({ length: count }, (_, f) => ({ name: `${look}-side/${action}/${f}`, svg: () => antSide(look, action, f, count) })))]);
  }
  add('items', 144, Object.keys(ITEMS).map((name) => ({ name: `item/${name}`, svg: () => item(name) })));
  for (const [name, cells] of sides) add(name, 144, cells);
  return rows;
}
