/**
 * Hybrid animation prototype: a scripted MUGEN-style combo built from two 4x4 pose sheets,
 * a 6-frame ultimate strip, a 16:9 cut-in and full-screen VFX.
 * The timeline here is the seed of the v2 move system (moves = data steps + fx events).
 */
import { drawComicText, FxLayer } from './fx.js';

const W = 960;
const H = 540;
const GROUND = 468;
const SPRITE = 216;

// name -> [sheet, cell]
const POSE = {
  idle1: ['A', 0], idle2: ['A', 1], walk1: ['A', 2], walk2: ['A', 3], crouch: ['A', 4], jump: ['A', 5],
  block: ['A', 6], hurt: ['A', 7], lp: ['A', 8], hp: ['A', 9], lk: ['A', 10], hk: ['A', 11],
  charge: ['A', 12], blast: ['A', 13], ko: ['A', 14], win: ['A', 15],
  dash: ['B', 0], backdash: ['B', 1], crLP: ['B', 2], sweep: ['B', 3], launcher: ['B', 4], airP: ['B', 5],
  airK: ['B', 6], smash: ['B', 7], grab: ['B', 8], throw: ['B', 9], airHurt: ['B', 10], tumble: ['B', 11],
  getup: ['B', 12], powerup: ['B', 13], taunt: ['B', 14], rush: ['B', 15],
};

const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');
canvas.width = W;
canvas.height = H;

function load(src) {
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => res(null);
    img.src = src;
  });
}

const fx = new FxLayer();

function makeActor(sheets, x, facing) {
  return { sheets, x, y: GROUND, vx: 0, vy: 0, facing, pose: 'idle1', rot: 0, pop: 1, smear: 0, trail: [], air: false, strip: null, stripFrame: 0, hidden: false };
}

const world = {
  frame: 0,
  hitstop: 0,
  hits: 0,
  hitsTimer: 0,
  impact: 0,
  darken: 0,
  darkColor: '#000000',
  cutin: 0,
  comic: null,
  speedlines: 0,
  cam: { x: W / 2, y: H / 2, zoom: 1, tz: 1, tx: W / 2, ty: H / 2 },
  slowmo: 0,
};

let A; // attacker (Rendy)
let D; // defender (Nadia)
let assets;

// --- helpers used by the script --------------------------------------------------

function setPose(a, pose, { pop = 1.12, smear = 0 } = {}) {
  a.pose = pose;
  a.pop = pop;
  a.smear = smear;
}

function hit(n = 1, { big = false, color = '#facc15', at = null, launch = null, stop = 5 } = {}) {
  world.hits += n;
  world.hitsTimer = 90;
  world.hitstop = Math.max(world.hitstop, big ? stop + 4 : stop);
  const px = at ? at[0] : D.x - D.facing * 20;
  const py = at ? at[1] : D.y - 110;
  fx.spawn('spark', px, py, A.facing, { size: big ? 1.5 : 1, color, shake: big ? 14 : 6 });
  if (big) world.impact = 3;
  if (launch) {
    D.vx = launch[0];
    D.vy = launch[1];
    D.air = true;
    setPose(D, 'hurt', { pop: 1.15 });
  } else if (!D.air) {
    setPose(D, 'hurt', { pop: 1.1 });
    D.vx = A.facing * 2.5;
  }
}

function comic(text, frames = 60, size = 84) {
  world.comic = { text, t: 0, frames, size };
}

function focus(x, y, zoom) {
  world.cam.tx = x;
  world.cam.ty = y;
  world.cam.tz = zoom;
}

// --- the combo script: [startFrame, action] ----------------------------------------

const SCRIPT = [
  [0, () => { comic('READYYY!', 55); focus(W / 2, H / 2, 1); }],
  [60, () => comic('FIGHHHT!!', 50)],
  [110, () => setPose(A, 'taunt')],
  [140, () => { setPose(A, 'dash', { smear: 6 }); A.vx = 15; fx.spawn('dust', A.x, GROUND, -1, {}); }],
  [156, () => { A.vx = 0; setPose(A, 'lp', { smear: 3 }); hit(1); }],
  [166, () => { setPose(A, 'hp', { smear: 4 }); A.x += 10; hit(1); }],
  [178, () => { setPose(A, 'sweep', { smear: 4 }); hit(1, { at: [D.x - 30, GROUND - 30] }); }],
  [192, () => {
    setPose(A, 'launcher', { pop: 1.2, smear: 5 });
    hit(1, { big: true, launch: [2, -21] });
    fx.spawn('pillar', D.x, GROUND, 1, { color: '#f97316' });
    fx.spawn('slash', A.x + 60, GROUND - 150, A.facing, { color: '#38bdf8', size: 1.4 });
    focus(D.x - 60, 220, 1.15);
  }],
  [204, () => { setPose(A, 'jump'); A.vy = -19; A.vx = 4; A.air = true; }],
  [222, () => { setPose(A, 'airP', { smear: 4 }); hit(1, { launch: [1.5, -7] }); }],
  [232, () => { setPose(A, 'airK', { smear: 4 }); hit(1, { launch: [1.5, -7] }); fx.spawn('slash', D.x, D.y - 100, 1, { color: '#a78bfa' }); }],
  [242, () => { setPose(A, 'airP', { smear: 4 }); hit(1, { launch: [1.5, -6] }); }],
  [254, () => {
    setPose(A, 'smash', { pop: 1.25, smear: 6 });
    hit(1, { big: true, launch: [0, 26], stop: 8 });
    D.slam = true;
  }],
  [300, () => { setPose(A, 'rush', { pop: 1.15 }); A.vx = 3; focus(D.x - 80, 300, 1.1); }],
  ...Array.from({ length: 13 }, (_, i) => [302 + i * 3, () => {
    setPose(A, i % 2 ? 'rush' : 'hp', { pop: 1.06, smear: 2 });
    hit(1, { at: [D.x - 30 + Math.random() * 30, GROUND - 90 - Math.random() * 60], stop: 1, color: i % 2 ? '#22d3ee' : '#facc15' });
  }]),
  // ULTIMATE: phase 1 power-up
  [350, () => {
    A.vx = 0;
    setPose(A, 'powerup', { pop: 1.25 });
    world.darkColor = '#1a0505';
    world.darken = 1;
    fx.spawn('aura', A.x, GROUND, 1, { color: '#d97757', life: 46 });
    fx.spawn('shockwave', A.x, GROUND, 1, { color: '#d97757', shake: 12 });
    comic('ULTIMATE!!', 46, 76);
    focus(A.x, 300, 1.35);
  }],
  // phase 2 full-screen cut-in
  [398, () => { world.cutin = 1; world.speedlines = 60; focus(W / 2, H / 2, 1); }],
  // phase 3 teleport slashes
  [450, () => { world.cutin = 0; world.darkColor = '#000000'; }],
  ...Array.from({ length: 8 }, (_, i) => [452 + i * 6, () => {
    A.hidden = i % 2 === 0;
    A.x = D.x + (i % 2 ? -110 : 110);
    A.facing = i % 2 ? 1 : -1;
    setPose(A, i % 2 ? 'hp' : 'hk', { pop: 1.2, smear: 3 });
    fx.spawn('bigslash', D.x, D.y - 100, 1, { ang: [-0.6, 0.5, -0.2, 0.9][i % 4], color: i % 2 ? '#d97757' : '#4ade80' });
    hit(2, { stop: 2, color: '#ffffff' });
    world.impact = i % 3 === 0 ? 2 : 0;
  }]),
  // phase 4 ultimate strip + beam
  [502, () => {
    A.hidden = false;
    A.facing = 1;
    A.x = D.x - 260;
    A.strip = 'ult';
    A.stripFrame = 0;
    world.darkColor = '#120804';
    focus(A.x + 150, 300, 1.12);
  }],
  [528, () => { fx.spawn('beam', A.x + 70, GROUND - 105, 1, { color: '#d97757', shake: 18, flash: true }); }],
  ...Array.from({ length: 10 }, (_, i) => [532 + i * 3, () => hit(2, { stop: 1, color: '#fef3c7', at: [D.x, D.y - 100 + (Math.random() - 0.5) * 60] })]),
  // phase 5 explosion
  [566, () => {
    A.strip = null;
    setPose(A, 'blast');
    world.impact = 4;
    hit(6, { big: true, launch: [9, -16], stop: 10 });
    fx.spawn('shockwave', D.x, GROUND, 1, { size: 1.6, color: '#ffffff', shake: 24, flash: true });
    fx.spawn('pillar', D.x, GROUND, 1, { color: '#ef4444' });
    fx.spawn('debris', D.x, GROUND, 1, { count: 24 });
    world.slowmo = 60;
    focus(D.x + 60, 280, 1.2);
  }],
  [640, () => { world.darken = 0; comic('K.O.!!', 80, 110); focus(W / 2, H / 2, 1); }],
  [700, () => { setPose(A, 'win', { pop: 1.2 }); comic('WINNER!!!', 90, 90); }],
  [820, () => reset()],
];

function reset() {
  A = makeActor(assets.rendy, 250, 1);
  D = makeActor(assets.nadia, 600, -1);
  Object.assign(world, { frame: 0, hits: 0, hitsTimer: 0, darken: 0, cutin: 0, comic: null, slowmo: 0, impact: 0 });
  world.cam = { x: W / 2, y: H / 2, zoom: 1, tz: 1, tx: W / 2, ty: H / 2 };
}

// --- simulation ---------------------------------------------------------------------

function stepActor(a) {
  a.pop += (1 - a.pop) * 0.25;
  if (a.smear > 0) a.smear -= 1;
  if (a.strip) a.stripFrame += 1;
  a.x += a.vx;
  if (a.air || a.y < GROUND) {
    a.vy += 0.95;
    a.y += a.vy;
    if (a.y >= GROUND) {
      a.y = GROUND;
      if (a === D && a.slam) {
        // Ground bounce from the smash
        a.slam = false;
        a.vy = -11;
        fx.spawn('dust', a.x, GROUND, 1, { big: true });
        fx.spawn('shockwave', a.x, GROUND, 1, { color: '#facc15', shake: 16 });
        world.impact = 3;
      } else {
        a.vy = 0;
        a.air = false;
        if (a === D) setPose(D, world.hits > 30 ? 'ko' : 'hurt', { pop: 1.05 });
        if (a === A && !a.strip && ['jump', 'smash', 'airP', 'airK'].includes(a.pose)) setPose(A, 'crouch', { pop: 1.15 });
        fx.spawn('dust', a.x, GROUND, 1, {});
      }
    }
  }
  if (!a.air) a.vx *= 0.8;
  a.x = Math.max(70, Math.min(W - 70, a.x));
  if (a === D && D.air) D.rot += 0.18 * (D.vx >= 0 ? 1 : -1);
  else if (a === D) D.rot *= 0.6;

  // Afterimage trail while moving fast
  if (Math.abs(a.vx) > 6 || Math.abs(a.vy) > 8 || a.smear > 0) a.trail.push({ x: a.x, y: a.y, pose: a.pose, facing: a.facing, rot: a.rot, life: 9 });
  a.trail = a.trail.filter((t) => --t.life > 0);
}

function update() {
  world.frame += 1;
  for (const [t, fn] of SCRIPT) if (t === world.frame) fn();
  if (world.hitsTimer > 0) world.hitsTimer -= 1;
  if (world.comic) {
    world.comic.t += 1;
    if (world.comic.t > world.comic.frames) world.comic = null;
  }
  if (world.speedlines > 0) world.speedlines -= 1;
  if (world.impact > 0) world.impact -= 1;
  fx.update();
  if (world.hitstop > 0) {
    world.hitstop -= 1;
    return;
  }
  stepActor(A);
  stepActor(D);
  const c = world.cam;
  c.zoom += (c.tz - c.zoom) * 0.1;
  c.x += (c.tx - c.x) * 0.1;
  c.y += (c.ty - c.y) * 0.1;
}

// --- rendering --------------------------------------------------------------------

function drawCell(a, pose, x, y, facing, rot, scale, alpha = 1, tint = null) {
  const [sheetKey, cell] = POSE[pose] || POSE.idle1;
  const sheet = a.sheets[sheetKey] || a.sheets.A;
  if (!sheet) return;
  const cw = sheet.naturalWidth / 4;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.translate(x, y);
  if (rot) {
    ctx.translate(0, -SPRITE / 2);
    ctx.rotate(rot);
    ctx.translate(0, SPRITE / 2);
  }
  ctx.scale(facing * scale, scale);
  if (tint) {
    ctx.shadowColor = tint;
    ctx.shadowBlur = 22;
  }
  ctx.drawImage(sheet, (cell % 4) * cw, Math.floor(cell / 4) * cw, cw, cw, -SPRITE / 2, -SPRITE, SPRITE, SPRITE);
  ctx.restore();
}

function drawActor(a, tint) {
  if (a.hidden) return;
  for (const t of a.trail) drawCell(a, t.pose, t.x, t.y, t.facing, t.rot, 1, (t.life / 9) * 0.35, tint);
  // Smear: stretched copies behind the motion on the first frames of a strike
  if (a.smear > 0) {
    for (let i = 1; i <= 2; i++) {
      ctx.save();
      ctx.globalAlpha = 0.18 * a.smear;
      drawCell(a, a.pose, a.x - a.facing * i * 18, a.y, a.facing, a.rot, a.pop * (1 + i * 0.05), 0.25);
      ctx.restore();
    }
  }
  // Shadow
  const air = Math.max(0.35, 1 - (GROUND - a.y) / 260);
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(a.x, GROUND + 6, 58 * air, 13 * air, 0, 0, Math.PI * 2);
  ctx.fill();

  if (a.strip && assets.rendyUlt) {
    const img = assets.rendyUlt;
    const frames = 6;
    const idx = Math.min(frames - 1, Math.floor(a.stripFrame / 6));
    const fw = img.naturalWidth / frames;
    const fh = img.naturalHeight;
    const dh = SPRITE * 1.1;
    const dw = dh * (fw / fh);
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.scale(a.facing * a.pop, a.pop);
    ctx.drawImage(img, idx * fw, 0, fw, fh, -dw / 2, -dh, dw, dh);
    ctx.restore();
    return;
  }
  // Squash & stretch "pop" on every pose change
  const sx = a.pop;
  const sy = 2 - a.pop;
  ctx.save();
  ctx.translate(a.x, a.y);
  ctx.scale(sx, Math.max(0.85, sy));
  ctx.translate(-a.x, -a.y);
  drawCell(a, a.pose, a.x, a.y, a.facing, a.rot, 1);
  ctx.restore();
}

function drawBackground() {
  const far = assets.far;
  const mid = assets.mid;
  if (far) ctx.drawImage(far, -60, -40, W + 120, (W + 120) * (far.naturalHeight / far.naturalWidth));
  if (mid) ctx.drawImage(mid, -120, GROUND + 10 - 600, 1200, 600);
  ctx.fillStyle = '#1b1830';
  ctx.fillRect(-200, GROUND, W + 400, H);
  ctx.fillStyle = 'rgba(255,61,129,0.6)';
  ctx.fillRect(-200, GROUND, W + 400, 3);
}

function drawSpeedlines() {
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  for (let i = 0; i < 70; i++) {
    const a = Math.random() * Math.PI * 2;
    const r0 = 180 + Math.random() * 120;
    ctx.lineWidth = 1 + Math.random() * 3;
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r0, Math.sin(a) * r0);
    ctx.lineTo(Math.cos(a) * 900, Math.sin(a) * 900);
    ctx.stroke();
  }
  ctx.restore();
}

function drawCutin() {
  const img = assets.cutin;
  const t = Math.min(1, (world.frame - 398) / 10);
  ctx.save();
  ctx.fillStyle = '#05030a';
  ctx.fillRect(0, 0, W, H);
  if (img) {
    const x = (1 - t) * -W;
    ctx.globalAlpha = t;
    ctx.drawImage(img, x, 0, W, H);
  }
  // Slanted title band
  ctx.globalAlpha = 1;
  ctx.translate(0, H - 120);
  ctx.transform(1, 0, -0.25, 1, 0, 0);
  ctx.fillStyle = 'rgba(10,6,20,0.85)';
  ctx.fillRect(140 + (1 - t) * W, 0, W, 84);
  ctx.fillStyle = '#d97757';
  ctx.fillRect(140 + (1 - t) * W, 0, W, 5);
  ctx.restore();
  drawComicText(ctx, 'CLAUDE CODE OVERDRIVE', W / 2 + 140, H - 78, 46, Math.min(1, (world.frame - 404) / 40));
}

function render() {
  const c = world.cam;
  ctx.save();
  if (fx.shake > 0.5) ctx.translate((Math.random() - 0.5) * fx.shake * 2, (Math.random() - 0.5) * fx.shake * 2);
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.scale(c.zoom, c.zoom);
  ctx.translate(-c.x, -c.y);
  drawBackground();
  if (world.darken > 0) {
    ctx.fillStyle = world.darkColor;
    ctx.globalAlpha = 0.82;
    ctx.fillRect(-200, -200, W + 400, H + 400);
    ctx.globalAlpha = 1;
  }
  drawActor(D, null);
  drawActor(A, '#d97757');
  fx.draw(ctx, W, H);
  ctx.restore();

  if (world.speedlines > 0 && !world.cutin) drawSpeedlines();
  if (world.cutin) {
    drawCutin();
    drawSpeedlines();
  }
  if (world.impact > 0) {
    // Impact frame: invert the whole screen for a couple of frames
    ctx.globalCompositeOperation = 'difference';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';
  }
  if (world.hits >= 2 && world.hitsTimer > 0) {
    drawComicText(ctx, `${world.hits} HITS!`, 150, 110, 52, 1);
  }
  if (world.comic) drawComicText(ctx, world.comic.text, W / 2, H / 2 - 40, world.comic.size, world.comic.t / world.comic.frames);
  ctx.restore();
}

let acc = 0;
let last = performance.now();
function loop(now) {
  const dt = Math.min(50, now - last);
  last = now;
  acc += dt;
  const step = 1000 / 60;
  while (acc >= step) {
    acc -= step;
    if (world.slowmo > 0) {
      world.slowmo -= 1;
      if (world.slowmo % 2) continue;
    }
    update();
  }
  render();
  requestAnimationFrame(loop);
}

/** Headless capture: ?at=200,260,... renders those script frames into a grid and stops. */
function captureGrid(frames) {
  const big = document.createElement('canvas');
  const cols = 3;
  const rows = Math.ceil(frames.length / cols);
  big.width = W;
  big.height = Math.round((H / cols) * rows);
  const bctx = big.getContext('2d');
  let fi = 0;
  reset();
  for (let f = 1; f <= frames[frames.length - 1]; f++) {
    update();
    if (f === frames[fi]) {
      render();
      bctx.drawImage(canvas, (fi % cols) * (W / cols), Math.floor(fi / cols) * (H / cols), W / cols, H / cols);
      fi += 1;
    }
  }
  canvas.width = big.width;
  canvas.height = big.height;
  canvas.getContext('2d').drawImage(big, 0, 0);
  document.title = 'done';
}

Promise.all([
  load('assets/fighters/rendy/sheetA.webp'),
  load('assets/fighters/rendy/sheetB.webp'),
  load('assets/fighters/nadia/sheetA.webp'),
  load('assets/fighters/rendy/ultimate.webp'),
  load('assets/fighters/rendy/cutin.webp'),
  load('assets/stages/neon-alley_far.webp'),
  load('assets/stages/neon-alley_mid.webp'),
]).then(([ra, rb, na, ult, cutin, far, mid]) => {
  assets = { rendy: { A: ra, B: rb }, nadia: { A: na }, rendyUlt: ult, cutin, far, mid };
  reset();
  const at = new URLSearchParams(location.search).get('at');
  if (at) captureGrid(at.split(',').map(Number));
  else requestAnimationFrame(loop);
});
