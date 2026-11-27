/**
 * Hybrid animation showcase: per-fighter scripted combos built from two 4x4 pose sheets,
 * a 6-frame ultimate strip, a 16:9 cut-in, an ultimate "domain" backdrop and full-screen VFX.
 * The timeline API (`k`) is the seed of the v2 move system.
 */
import { Sfx } from './audio.js';
import { FIGHTER_ORDER, FIGHTERS } from './characters.js';
import { drawComicText, drawThemed, FxLayer } from './fx.js';
import { buildScript } from './scripts.js';

const W = 960;
const H = 540;
const GROUND = 468;
const SPRITE = 216;

// name -> [sheet, cell]; B-sheet cells are character-specific moves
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

const params = new URLSearchParams(location.search);
const fx = new FxLayer();
const sfx = new Sfx();
const assets = { fighters: {} };

function load(src) {
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => res(null);
    img.src = src;
  });
}

async function loadFighter(id) {
  const base = `assets/fighters/${id}`;
  const [A, B, ult, cutin, domain] = await Promise.all(
    ['sheetA', 'sheetB', 'ultimate', 'cutin', 'domain'].map((n) => load(`${base}/${n}.webp`))
  );
  assets.fighters[id] = { A, B, ult, cutin, domain };
}

let world;
let A;
let D;
let script = [];
let current = { atk: params.get('fighter') || 'rendy', def: 'nadia' };

function makeActor(id, x, facing) {
  return { id, x, y: GROUND, vx: 0, vy: 0, facing, pose: 'idle1', rot: 0, pop: 1, smear: 0, trail: [], air: false, strip: false, stripFrame: 0, hidden: false, slam: false };
}

function freshWorld() {
  return {
    frame: 0, hitstop: 0, hits: 0, hitsTimer: 0, impact: 0, darken: 0, darkTarget: 0, darkColor: '#000',
    domain: 0, domainTarget: 0, cutin: false, cutinStart: 0, comic: null, callout: null, speedlines: 0, slowmo: 0,
    projectiles: [], cam: { x: W / 2, y: H / 2, zoom: 1, tz: 1, tx: W / 2, ty: H / 2 },
  };
}

// --- timeline API --------------------------------------------------------------------

function api() {
  const F = FIGHTERS[current.atk];
  const k = {
    A, D, F, T: F.theme, GROUND,
    pose(a, pose, { pop = 1.12, smear = 0 } = {}) {
      a.pose = pose;
      a.pop = pop;
      a.smear = smear;
      if (smear >= 3 && a === A) sfx.play('whoosh');
    },
    music(key) {
      sfx.music(key);
    },
    hit(n = 1, { big = false, color = F.theme.primary, at = null, launch = null, stop = 5, low = false } = {}) {
      world.hits += n;
      world.hitsTimer = 90;
      world.hitstop = Math.max(world.hitstop, big ? stop + 4 : stop);
      const px = at ? at[0] : D.x - D.facing * 20;
      const py = at ? at[1] : low ? GROUND - 30 : D.y - 110;
      fx.spawn('spark', px, py, A.facing, { size: big ? 1.5 : 1, color, shake: big ? 14 : 6 });
      sfx.play(big ? 'hit_heavy' : n > 1 ? 'hit_critical' : 'hit_light');
      if (big) world.impact = 3;
      if (launch) {
        D.vx = launch[0];
        D.vy = launch[1];
        D.air = true;
        k.pose(D, 'airHurt', { pop: 1.15 });
      } else if (!D.air) {
        k.pose(D, 'hurt', { pop: 1.1 });
        D.vx = A.facing * 2.5;
      }
    },
    fx(type, x, y, opts = {}) {
      fx.spawn(type, x, y, A.facing, opts);
    },
    burst(x, y, kind, count = 12, opts = {}) {
      fx.spawn('burst', x, y, 1, { kind, count, colors: opts.colors || [F.theme.primary, F.theme.secondary, F.theme.core], ...opts });
    },
    projectile(kind) {
      world.projectiles.push({ kind, x: A.x + A.facing * 70, y: A.y - 110, vx: A.facing * 11, life: 60 });
      sfx.play('fireball');
    },
    shake(n) {
      fx.shake = Math.max(fx.shake, n);
    },
    focus(x, y, zoom) {
      Object.assign(world.cam, { tx: x, ty: y, tz: zoom });
    },
    comic(text, frames = 60, size = 84) {
      world.comic = { text, t: 0, frames, size };
    },
    callout(text) {
      world.callout = { text, t: 0 };
    },
    speedlines(n) {
      world.speedlines = Math.max(world.speedlines, n);
    },
    darken(color) {
      world.darkColor = color;
      world.darkTarget = 0.8;
    },
    lighten() {
      world.darkTarget = 0;
    },
    domain(on) {
      world.domainTarget = on ? 1 : 0;
      if (on) world.darkTarget = 0.25;
    },
    cutin(on) {
      world.cutin = on;
      world.cutinStart = world.frame;
    },
    impact(n) {
      world.impact = n;
    },
    slowmo(n) {
      world.slowmo = n;
    },
    sfx(name) {
      sfx.play(name);
    },
    next() {
      const i = FIGHTER_ORDER.indexOf(current.atk);
      start(FIGHTER_ORDER[(i + 1) % FIGHTER_ORDER.length]);
    },
  };
  return k;
}

function start(atkId) {
  const i = FIGHTER_ORDER.indexOf(atkId);
  current = { atk: atkId, def: FIGHTER_ORDER[(i + 1) % FIGHTER_ORDER.length] };
  world = freshWorld();
  fx.items = [];
  A = makeActor(current.atk, 250, 1);
  D = makeActor(current.def, 600, -1);
  script = buildScript(api());
  document.querySelectorAll('[data-fighter]').forEach((b) => b.classList.toggle('on', b.dataset.fighter === atkId));
  sfx.music('battle');
}

// --- simulation ----------------------------------------------------------------------

function stepActor(a) {
  const F = FIGHTERS[a.id];
  a.pop += (1 - a.pop) * 0.25;
  if (a.smear > 0) a.smear -= 1;
  if (a.strip) a.stripFrame += 1;
  a.x += a.vx;
  if (a.air || a.y < GROUND) {
    a.vy += F.move.gravity;
    a.y += a.vy;
    if (a.y >= GROUND) {
      a.y = GROUND;
      if (a.slam) {
        a.slam = false;
        a.vy = -11;
        fx.spawn('dust', a.x, GROUND, 1, { big: true });
        fx.spawn('shockwave', a.x, GROUND, 1, { color: '#facc15', shake: 16 });
        world.impact = 3;
        sfx.play('slam');
      } else {
        a.vy = 0;
        a.air = false;
        if (a === D) a.pose = world.hits > 40 ? 'ko' : 'hurt';
        if (a === A && !a.strip && ['jump', 'backdash', 'smash', 'airP', 'airK'].includes(a.pose)) {
          a.pose = 'crouch';
          a.pop = 1.15;
        }
        fx.spawn('dust', a.x, GROUND, 1, {});
      }
    }
  }
  if (!a.air) a.vx *= a.id === 'ganjar' && a === A ? 0.88 : 0.8;
  a.x = Math.max(70, Math.min(W - 70, a.x));
  if (a === D && D.air) D.rot += 0.16 * (D.vx >= 0 ? 1 : -1);
  else if (a === D) D.rot *= 0.6;
  if (Math.abs(a.vx) > 6 || Math.abs(a.vy) > 8 || a.smear > 0) a.trail.push({ x: a.x, y: a.y, pose: a.pose, facing: a.facing, rot: a.rot, life: 9 });
  a.trail = a.trail.filter((t) => --t.life > 0);
}

function update() {
  // Run this frame's script actions before advancing, so frame-0 actions (READY call) fire too
  for (const [t, fn] of script) if (t === world.frame) fn();
  world.frame += 1;
  if (world.hitsTimer > 0) world.hitsTimer -= 1;
  for (const key of ['comic', 'callout']) {
    const c = world[key];
    if (c) {
      c.t += 1;
      if (c.t > (c.frames || 52)) world[key] = null;
    }
  }
  if (world.speedlines > 0) world.speedlines -= 1;
  if (world.impact > 0) world.impact -= 1;
  world.darken += (world.darkTarget - world.darken) * 0.12;
  world.domain += (world.domainTarget - world.domain) * 0.1;
  fx.update();
  if (world.hitstop > 0) {
    world.hitstop -= 1;
    return;
  }
  for (const p of world.projectiles) {
    p.x += p.vx;
    p.life -= 1;
    if (Math.abs(p.x - D.x) < 50) {
      p.life = 0;
      world.hits += 1;
      world.hitsTimer = 90;
      fx.spawn('burst', p.x, p.y, 1, { kind: 'heart', count: 14, colors: ['#fb7185', '#fda4af', '#ffffff'] });
      fx.spawn('spark', p.x, p.y, 1, { color: '#fb7185', shake: 8 });
      D.pose = 'hurt';
      D.pop = 1.12;
      sfx.play('hit_heavy');
    }
  }
  world.projectiles = world.projectiles.filter((p) => p.life > 0);
  stepActor(A);
  stepActor(D);
  const c = world.cam;
  c.zoom += (c.tz - c.zoom) * 0.1;
  c.x += (c.tx - c.x) * 0.1;
  c.y += (c.ty - c.y) * 0.1;
  // Keep the zoomed view inside the painted backdrop (which overhangs the screen by 60px)
  const halfW = W / (2 * c.zoom);
  const halfH = H / (2 * c.zoom);
  c.x = Math.max(halfW - 50, Math.min(W + 50 - halfW, c.x));
  c.y = Math.max(halfH - 30, Math.min(H - halfH + 20, c.y));
}

// --- rendering -----------------------------------------------------------------------

function drawCell(a, pose, x, y, facing, rot, scale, alpha = 1) {
  const [sheetKey, cell] = POSE[pose] || POSE.idle1;
  const set = assets.fighters[a.id];
  const sheet = set[sheetKey] || set.A;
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
  ctx.drawImage(sheet, (cell % 4) * cw, Math.floor(cell / 4) * cw, cw, cw, -SPRITE / 2, -SPRITE, SPRITE, SPRITE);
  ctx.restore();
}

function drawActor(a) {
  if (a.hidden) return;
  for (const t of a.trail) drawCell(a, t.pose, t.x, t.y, t.facing, t.rot, 1, (t.life / 9) * 0.32);
  if (a.smear > 0) {
    for (let i = 1; i <= 2; i++) drawCell(a, a.pose, a.x - a.facing * i * 18, a.y, a.facing, a.rot, a.pop * (1 + i * 0.05), 0.06 * a.smear);
  }
  const air = Math.max(0.35, 1 - (GROUND - a.y) / 260);
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(a.x, GROUND + 6, 58 * air, 13 * air, 0, 0, Math.PI * 2);
  ctx.fill();

  const set = assets.fighters[a.id];
  if (a.strip && set.ult) {
    const img = set.ult;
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
  ctx.save();
  ctx.translate(a.x, a.y);
  ctx.scale(a.pop, Math.max(0.85, 2 - a.pop));
  ctx.translate(-a.x, -a.y);
  drawCell(a, a.pose, a.x, a.y, a.facing, a.rot, 1);
  ctx.restore();
}

function drawBackground() {
  if (assets.far) ctx.drawImage(assets.far, -60, -40, W + 120, (W + 120) * (assets.far.naturalHeight / assets.far.naturalWidth));
  if (assets.mid) ctx.drawImage(assets.mid, -120, GROUND + 10 - 600, 1200, 600);
  ctx.fillStyle = '#1b1830';
  ctx.fillRect(-200, GROUND, W + 400, H);
  ctx.fillStyle = 'rgba(255,61,129,0.6)';
  ctx.fillRect(-200, GROUND, W + 400, 3);
  if (world.darken > 0.01) {
    ctx.fillStyle = world.darkColor;
    ctx.globalAlpha = world.darken;
    ctx.fillRect(-300, -300, W + 600, H + 600);
    ctx.globalAlpha = 1;
  }
  const dom = assets.fighters[current.atk].domain;
  if (dom && world.domain > 0.01) {
    ctx.globalAlpha = world.domain;
    ctx.drawImage(dom, -60, -40, W + 120, (W + 120) * (dom.naturalHeight / dom.naturalWidth));
    ctx.globalAlpha = 1;
  }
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
  const F = FIGHTERS[current.atk];
  const img = assets.fighters[current.atk].cutin;
  const t = Math.min(1, (world.frame - world.cutinStart) / 10);
  ctx.save();
  ctx.fillStyle = '#05030a';
  ctx.fillRect(0, 0, W, H);
  if (img) {
    ctx.globalAlpha = t;
    ctx.drawImage(img, (1 - t) * -W, 0, W, H);
  }
  ctx.globalAlpha = 1;
  ctx.translate(0, H - 120);
  ctx.transform(1, 0, -0.25, 1, 0, 0);
  ctx.fillStyle = 'rgba(10,6,20,0.85)';
  ctx.fillRect(140 + (1 - t) * W, 0, W, 84);
  ctx.fillStyle = F.theme.primary;
  ctx.fillRect(140 + (1 - t) * W, 0, W, 5);
  ctx.restore();
  drawComicText(ctx, F.ultName, W / 2 + 140, H - 78, 46, Math.min(1, (world.frame - world.cutinStart - 6) / 40));
}

function drawCallout() {
  const c = world.callout;
  const F = FIGHTERS[current.atk];
  const slide = Math.min(1, c.t / 8);
  ctx.save();
  ctx.translate((1 - slide) * -400, 0);
  ctx.transform(1, 0, -0.25, 1, 0, 0);
  ctx.fillStyle = 'rgba(8,6,18,0.82)';
  ctx.fillRect(40, 150, 520, 54);
  ctx.fillStyle = F.theme.primary;
  ctx.fillRect(40, 150, 8, 54);
  ctx.restore();
  ctx.save();
  ctx.translate((1 - slide) * -400, 0);
  ctx.font = 'italic 900 30px "Arial Black", system-ui';
  ctx.fillStyle = F.theme.core;
  ctx.fillText(`ULTI 1 // ${F.rushName}`, 64, 188);
  ctx.restore();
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
  drawActor(D);
  drawActor(A);
  for (const p of world.projectiles) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.shadowBlur = 24;
    ctx.shadowColor = '#fb7185';
    drawThemed(ctx, 'heart', 34, '#fb7185');
    ctx.restore();
  }
  fx.draw(ctx, W, H);
  ctx.restore();

  if (world.cutin) {
    drawCutin();
    drawSpeedlines();
  } else if (world.speedlines > 0) {
    drawSpeedlines();
  }
  if (world.impact > 0) {
    ctx.globalCompositeOperation = 'difference';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);
    ctx.globalCompositeOperation = 'source-over';
  }
  if (world.callout) drawCallout();
  if (world.hits >= 2 && world.hitsTimer > 0) drawComicText(ctx, `${world.hits} HITS!`, 150, 110, 52, 1);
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

/** Headless capture: ?fighter=x&at=200,260 renders those frames into a 3-column grid. */
function captureGrid(frames) {
  const big = document.createElement('canvas');
  const cols = 3;
  big.width = W;
  big.height = Math.round((H / cols) * Math.ceil(frames.length / cols));
  const bctx = big.getContext('2d');
  let fi = 0;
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

function buildMenu() {
  const bar = document.getElementById('fighters');
  for (const id of FIGHTER_ORDER) {
    const b = document.createElement('button');
    b.dataset.fighter = id;
    b.textContent = FIGHTERS[id].name;
    b.addEventListener('click', () => {
      sfx.unlock();
      start(id);
    });
    bar.appendChild(b);
  }
  const unlock = () => {
    sfx.unlock();
    sfx.music('battle');
    document.getElementById('tap')?.remove();
  };
  document.addEventListener('pointerdown', unlock, { once: true });
}

Promise.all([
  ...FIGHTER_ORDER.map(loadFighter),
  load('assets/stages/neon-alley_far.webp').then((i) => (assets.far = i)),
  load('assets/stages/neon-alley_mid.webp').then((i) => (assets.mid = i)),
]).then(() => {
  start(current.atk);
  const capture = params.get('at');
  if (capture) {
    document.getElementById('tap')?.remove();
    captureGrid(capture.split(',').map(Number));
    return;
  }
  buildMenu();
  requestAnimationFrame(loop);
});
