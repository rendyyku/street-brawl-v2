/**
 * Game renderer: draws an Engine state with the hybrid sprite look (pose sheets + ultimate strip,
 * squash/stretch pop, smears, afterimages) and turns engine events into VFX, audio, comic text,
 * domain backdrops, cut-ins and camera moves. Purely visual — no game logic here.
 */
import { FIGHTERS } from '../characters.js';
import { GROUND, H, MAX_METER, TICK, ULTI1_COST, W } from '../engine/data.js';
import { drawComicText, drawThemed, FxLayer } from '../fx.js';

const SPRITE = 216;

export const POSE = {
  idle1: ['A', 0], idle2: ['A', 1], walk1: ['A', 2], walk2: ['A', 3], crouch: ['A', 4], jump: ['A', 5],
  block: ['A', 6], hurt: ['A', 7], lp: ['A', 8], hp: ['A', 9], lk: ['A', 10], hk: ['A', 11],
  charge: ['A', 12], blast: ['A', 13], ko: ['A', 14], win: ['A', 15],
  dash: ['B', 0], backdash: ['B', 1], crLP: ['B', 2], sweep: ['B', 3], launcher: ['B', 4], airP: ['B', 5],
  airK: ['B', 6], smash: ['B', 7], grab: ['B', 8], throw: ['B', 9], airHurt: ['B', 10], tumble: ['B', 11],
  getup: ['B', 12], powerup: ['B', 13], taunt: ['B', 14], rush: ['B', 15],
};

const PROJECTILE_STYLE = {
  code: { kind: 'code', color: '#d97757', glow: '#4ade80' },
  heart: { kind: 'heart', color: '#fb7185', glow: '#fda4af' },
  bicycle: { kind: 'bicycle', color: '#facc15', glow: '#f59e0b' },
  notif: { kind: 'notif', color: '#dc2626', glow: '#facc15' },
  lunch: { kind: 'lunch', color: '#f97316', glow: '#fde68a' },
  coin: { kind: 'coin', color: '#facc15', glow: '#fef08a' },
};

function load(src) {
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => res(null);
    img.src = src;
  });
}

export async function loadFighterArt(id) {
  const base = `assets/fighters/${id}`;
  const [A, B, ult, cutin, domain, portrait, intro] = await Promise.all(
    ['sheetA', 'sheetB', 'ultimate', 'cutin', 'domain', 'portrait', 'intro'].map((n) => load(`${base}/${n}.webp`))
  );
  const art = { A, B, ult, cutin, domain, portrait, intro };
  if (id === 'timothy') {
    const car = await load(`${base}/car.webp`);
    if (car) art.cars = tintCars(car);
  }
  return art;
}

/** One supercar sprite -> six paint jobs ("McLaren lu warna apa, bos?"). Pixel recolour works on every browser. */
const CAR_PAINTS = [null, [0, 0, 0.12], [0, 0, 0.92], [275, 0.75, 0.5], [140, 0.75, 0.42], [210, 0.85, 0.5]];

function tintCars(img) {
  const out = [];
  for (const paint of CAR_PAINTS) {
    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const g = c.getContext('2d');
    g.drawImage(img, 0, 0);
    if (paint) {
      const data = g.getImageData(0, 0, c.width, c.height);
      const d = data.data;
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i] / 255;
        const gg = d[i + 1] / 255;
        const b = d[i + 2] / 255;
        const max = Math.max(r, gg, b);
        const min = Math.min(r, gg, b);
        const l = (max + min) / 2;
        const s = max === min ? 0 : (max - min) / (1 - Math.abs(2 * l - 1));
        // Only the orange paint (saturated warm pixels) is repainted; outlines, glass and lights stay
        if (d[i + 3] < 10 || s < 0.45 || r < gg || r < b) continue;
        const [h, sat, light] = paint;
        const L = Math.min(1, Math.max(0, light + (l - 0.55) * 0.6));
        const C = (1 - Math.abs(2 * L - 1)) * sat;
        const X = C * (1 - Math.abs(((h / 60) % 2) - 1));
        const m = L - C / 2;
        const [r1, g1, b1] = h < 60 ? [C, X, 0] : h < 120 ? [X, C, 0] : h < 180 ? [0, C, X] : h < 240 ? [0, X, C] : h < 300 ? [X, 0, C] : [C, 0, X];
        d[i] = (r1 + m) * 255;
        d[i + 1] = (g1 + m) * 255;
        d[i + 2] = (b1 + m) * 255;
      }
      g.putImageData(data, 0, 0);
    }
    out.push(c);
  }
  return out;
}

export async function loadStage(id) {
  const [far, mid] = await Promise.all([load(`assets/stages/${id}_far.webp`), load(`assets/stages/${id}_mid.webp`)]);
  return { far, mid };
}

export class GameRenderer {
  constructor(canvas, sfx) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    canvas.width = W;
    canvas.height = H;
    this.ox = 0; // extra view width on each side of the 960-wide stage (wide phones)
    this.sfx = sfx;
    this.fx = new FxLayer();
    this.art = {};
    this.stage = {};
    this.reset();
  }

  reset() {
    this.view = [this.freshView(), this.freshView()];
    this.fx.items = [];
    this.comic = null;
    this.callout = null;
    this.darken = 0;
    this.darkTarget = 0;
    this.darkColor = '#000';
    this.domain = 0;
    this.domainTarget = 0;
    this.domainOwner = 0;
    this.cutin = null;
    this.impact = 0;
    this.cars = [];
    this.blackout = 0;
    this.speedlines = 0;
    this.comboShow = [null, null];
    this.stats = [0, 1].map(() => ({ hits: 0, damage: 0, maxCombo: 0, ults: 0 }));
    this.cam = { x: W / 2, y: H / 2, zoom: 1, tz: 1, hold: 0, fx: W / 2, fy: H / 2 };
    this.frame = 0;
  }

  freshView() {
    return { pose: null, pop: 1, smear: 0, trail: [], rot: 0 };
  }

  // --- events -> visuals/audio ----------------------------------------------------------

  handle(events, engine) {
    for (const ev of events) {
      const F = (slot) => FIGHTERS[engine.fighters[slot]?.id] || FIGHTERS.rendy;
      switch (ev.type) {
        case 'round':
          this.hurried = false;
          this.showComic(ev.final ? 'FINAL ROUND!' : `ROUND ${ev.round}`, 60, 84);
          this.sfx.play(ev.final ? 'ann_final' : `ann_round_${Math.min(3, ev.round)}`);
          break;
        case 'fight':
          this.showComic('FIGHHHT!!', 45, 96);
          this.sfx.play('ann_fight');
          if (engine.round === 1) {
            // Opening taunt from one of the two fighters, once the announcer is done
            const first = Math.random() < 0.5 ? 0 : 1;
            setTimeout(() => this.sfx.voice(engine.fighters[first].id, 'intro', true) || this.sfx.voice(engine.fighters[1 - first].id, 'intro', true), 1100);
          }
          break;
        case 'move': {
          const v = this.view[ev.slot];
          v.smear = ev.smear;
          if (ev.move === 'spF' && engine.fighters[ev.slot]?.id === 'timothy') {
            this.callout = { text: 'McLAREN LU WARNA APA BOS?', t: 0, color: '#f97316' };
            this.sfx.play('rev');
            this.sfx.voice('timothy', 'car');
          }
          if (ev.smear >= 3) this.sfx.play('whoosh');
          if (ev.move === 'sp' || ev.move === 'spF') {
            this.sfx.kit(engine.fighters[ev.slot]?.id, 'sp');
            this.sfx.voice(engine.fighters[ev.slot]?.id, 'sp', true);
          }
          break;
        }
        case 'hit': {
          const T = F(ev.atk).theme;
          this.fx.spawn('spark', ev.x, ev.y, 1, { size: ev.big ? 1.5 : 1, color: ev.combo % 2 ? T.secondary : T.primary, shake: ev.big ? 14 : ev.ult ? 4 : 6 });
          if (ev.big) {
            this.impact = 3;
            this.fx.spawn('burst', ev.x, ev.y, 1, { kind: T.particle, count: 10, colors: [T.primary, T.secondary, T.core] });
          }
          if (ev.fx === 'launch') {
            this.fx.spawn('pillar', ev.x, GROUND, 1, { color: T.primary });
            this.focus(ev.x, 240, 1.12, 26);
          }
          this.comboShow[ev.atk] = { n: ev.combo, t: 90 };
          const st = this.stats[ev.atk];
          st.hits += 1;
          st.damage += ev.damage || 0;
          st.maxCombo = Math.max(st.maxCombo, ev.combo || 0);
          this.sfx.play(ev.big ? 'hit_heavy' : ev.combo > 6 ? 'hit_critical' : 'hit_light');
          // Signature layer: every strong hit sounds like its owner (steel for OWI, coins for Timothy...)
          if (ev.big || ev.fx === 'launch' || (ev.ult && ev.combo % 3 === 0)) this.sfx.kit(ev.id, 'hit', 0.8);
          if (ev.combo === 8) this.sfx.voice(ev.id, 'combo', true);
          else if (ev.big && !ev.ult && Math.random() < 0.4) this.sfx.voice(engine.fighters[ev.slot]?.id, 'hurt', true);
          break;
        }
        case 'block':
          this.fx.spawn('spark', ev.x, ev.y, 1, { size: 0.6, color: '#38bdf8', shake: 3 });
          this.sfx.play('block');
          break;
        case 'armor':
          this.fx.spawn('spark', ev.x, ev.y, 1, { size: 0.8, color: '#facc15', shake: 6 });
          this.sfx.play('stomp');
          break;
        case 'bounce':
          this.fx.spawn('dust', ev.x, GROUND, 1, { big: true });
          this.fx.spawn('shockwave', ev.x, GROUND, 1, { color: '#facc15', shake: 14 });
          this.impact = 2;
          this.sfx.play('slam');
          this.sfx.play('bodyfall');
          break;
        case 'land':
          this.fx.spawn('dust', ev.x, GROUND, 1, { big: ev.heavy });
          if (ev.heavy) this.sfx.play('bodyfall');
          else this.sfx.play('step', 0.6);
          break;
        case 'jump':
        case 'dash':
          this.fx.spawn('dust', ev.x, GROUND, 1, {});
          if (ev.type === 'dash') this.sfx.play('whoosh');
          if (ev.chase) this.speedlines = 10;
          break;
        case 'fx':
          this.handleFx(ev, F(ev.slot), engine);
          break;
        case 'projectile':
          if (!this.sfx.kit(engine.fighters[ev.slot]?.id, 'proj')) this.sfx.play('fireball');
          break;
        case 'projectile_hit': {
          const st = PROJECTILE_STYLE[ev.kind] || PROJECTILE_STYLE.code;
          this.fx.spawn('burst', ev.x, ev.y, 1, { kind: ev.kind === 'bicycle' ? 'confetti' : st.kind, count: 14, colors: [st.color, st.glow, '#ffffff'] });
          break;
        }
        case 'clash':
          this.fx.spawn('spark', ev.x, ev.y, 1, { size: 1.4, color: '#ffffff', shake: 10 });
          break;
        case 'rush':
          this.callout = { text: `ULTI 1 // ${ev.name}`, t: 0, color: F(ev.slot).theme.primary };
          this.stats[ev.slot].ults += 1;
          this.sfx.play('rush');
          this.sfx.kit(ev.id, 'rush');
          this.sfx.voice(ev.id, 'rush');
          break;
        case 'ult':
          this.handleUlt(ev, F(ev.slot), engine);
          break;
        case 'ko':
          this.showComic(ev.double ? 'DOUBLE K.O.!!' : 'K.O.!!', 90, 110);
          this.sfx.play(ev.double ? 'ann_double_ko' : 'ann_ko');
          this.sfx.play('bodyfall');
          setTimeout(() => this.sfx.play('crowd', 0.8), 350);
          if (!ev.double) setTimeout(() => this.sfx.voice(engine.fighters[1 - ev.winner]?.id, 'ko'), 450);
          this.impact = 4;
          this.fx.shake = 20;
          if (ev.perfect) setTimeout(() => this.showComic('PERFECT!!', 70, 90), 900);
          break;
        case 'timeover':
          this.showComic('TIME OVER', 90, 90);
          this.sfx.play('ann_timeover');
          break;
        case 'match':
          setTimeout(() => {
            this.showComic(ev.winner < 0 ? 'DRAW!!' : 'WINNER!!!', 140, 96);
            this.sfx.play(ev.winner < 0 ? 'ann_draw' : 'ann_winner');
            this.sfx.play('applause', 0.7);
          }, 600);
          setTimeout(() => this.sfx.play('jingle_win', 0.8), 1300);
          if (ev.winner >= 0) setTimeout(() => this.sfx.voice(engine.fighters[ev.winner]?.id, 'win'), 1700);
          break;
        default:
          break;
      }
    }
  }

  handleFx(ev, F, engine) {
    const T = F.theme;
    if (ev.fx === 'blink') {
      this.fx.spawn('burst', ev.x, ev.y, 1, { kind: 'code', count: 14, colors: [T.primary, T.secondary] });
      this.sfx.play('whoosh');
      this.sfx.kit(engine.fighters[ev.slot]?.id, 'fx', 0.8);
    } else if (ev.fx === 'bigslash') {
      const angles = [-0.6, 0.5, -0.2, 0.9];
      const ang = ev.style === 'laps' ? 0.05 * (ev.i % 2 ? 1 : -1) : angles[ev.i % 4];
      this.fx.spawn('bigslash', ev.x, ev.y, 1, { ang, color: T.slashColors[ev.i % 2] });
      const kind = ev.style === 'petals' ? (ev.i % 2 ? 'heart' : 'petal') : T.particle;
      this.fx.spawn('burst', ev.x, ev.y, 1, { kind, count: 8, colors: [T.primary, T.secondary, T.core] });
      if (ev.style === 'laps') this.speedlines = 6;
      this.sfx.play(ev.style === 'laps' ? 'whoosh' : 'slash');
      if (ev.i % 2 === 0) this.sfx.kit(engine.fighters[ev.slot]?.id, 'fx', 0.8);
    } else if (ev.fx === 'coinrain') {
      for (let k = 0; k < 3; k++) {
        this.fx.spawn('burst', ev.x - 160 + k * 160, -30, 1, { kind: 'coin', count: 8, speed: 3, g: 0.55, size: 1.6, life: 60, colors: ['#facc15'] });
      }
      this.fx.spawn('burst', ev.x, ev.y - 40, 1, { kind: 'candle', count: 5, up: true, speed: 9, colors: ['#22c55e', '#4ade80'] });
      this.sfx.play('coin');
    } else if (ev.fx === 'carparade') {
      // A supercar crosses the whole screen; each one has a different paint job
      this.cars.push({ x: ev.dir > 0 ? -260 : 1220, y: ev.y, vx: ev.dir * 34, i: ev.i, life: 60 });
      this.showComic(['WARNA APA BOS?', 'YANG HITAM?', 'PUTIH?', 'UNGU?', 'HIJAU?', 'BIRU?'][ev.i % 6], 22, 44);
      this.sfx.play('rev');
    } else if (ev.fx === 'frond') {
      this.fx.spawn('frond', ev.x, ev.y, 1, {});
      this.fx.spawn('burst', ev.x, ev.y - 80, 1, { kind: 'ember', count: 10, colors: ['#f97316', '#facc15', '#ef4444'] });
      if (ev.i % 3 === 0) this.fx.spawn('burst', ev.x, ev.y - 140, 1, { kind: 'note', count: 4, colors: ['#ffffff', '#fde68a'] });
      this.sfx.play(ev.i % 2 ? 'explosion' : 'whoosh');
      this.sfx.kit('owo', 'fx', 0.9);
    } else if (ev.fx === 'spear') {
      this.fx.spawn('spear', ev.x, ev.y, 1, {});
      if (ev.i % 2 === 0) this.fx.spawn('burst', ev.x, ev.y - 60, 1, { kind: 'chat', count: 5, colors: ['#ffffff', '#fde68a'] });
      this.sfx.play(ev.i % 2 ? 'slash' : 'whoosh');
      this.sfx.kit('reza', 'fx', 0.9);
    } else if (ev.fx === 'girder') {
      this.fx.spawn('girder', ev.x, ev.y, 1, {});
      this.fx.spawn('burst', ev.x, GROUND - 20, 1, { kind: 'cone', count: 4, up: true });
      this.sfx.play('stomp');
      this.sfx.kit('owi', 'fx');
    } else if (ev.fx === 'beam') {
      this.fx.spawn('beam', ev.x, ev.y, ev.facing || 1, { color: T.primary, shake: 18, flash: true });
      this.sfx.play('beam');
    }
  }

  handleUlt(ev, F, engine) {
    const T = F.theme;
    const f = engine.fighters[ev.slot];
    if (ev.phase === 'powerup') {
      this.stats[ev.slot].ults += 1;
      this.darkColor = T.dark;
      this.darkTarget = 0.82;
      this.fx.spawn('aura', f.x, GROUND, 1, { color: T.primary, life: 46 });
      this.fx.spawn('shockwave', f.x, GROUND, 1, { color: T.primary, shake: 12 });
      this.fx.spawn('burst', f.x, f.y - 90, 1, { kind: T.particle, count: 24, up: true, colors: [T.primary, T.secondary, T.core] });
      this.showComic('ULTIMATE!!', 46, 76);
      this.focus(f.x, 300, 1.35, 44);
      this.domainOwner = ev.slot;
      this.sfx.play(`ult_${ev.id}`);
      this.sfx.play('charge', 0.8);
      this.sfx.music('boss');
    } else if (ev.phase === 'cutin') {
      this.domainTarget = 1;
      this.darkTarget = 0.2;
      this.cutin = { slot: ev.slot, t: 0, name: ev.name };
      this.sfx.play('lightning', 0.7);
      this.sfx.voice(ev.id, 'ult');
      this.speedlines = 54;
    } else if (ev.phase === 'lunge') {
      this.cutin = null;
      this.sfx.play('whoosh');
    } else if (ev.phase === 'attack') {
      this.focus(W / 2, H / 2, 1, 0);
    } else if (ev.phase === 'strip') {
      this.focus(f.x + f.facing * 150, 300, 1.12, 90);
    } else if (ev.phase === 'explosion') {
      this.impact = 4;
      this.fx.spawn('shockwave', ev.x, GROUND, 1, { size: 1.6, color: '#ffffff', shake: 24, flash: true });
      this.fx.spawn('pillar', ev.x, GROUND, 1, { color: T.primary });
      this.fx.spawn('debris', ev.x, GROUND, 1, { count: 20 });
      this.fx.spawn('burst', ev.x, GROUND - 100, 1, { kind: ev.id === 'ganjar' ? 'confetti' : T.particle, count: 40, speed: 14, colors: [T.primary, T.secondary, T.core, '#facc15'] });
      this.focus(ev.x, 280, 1.2, 50);
      this.sfx.play('explosion');
      this.sfx.kit(ev.id, 'ult');
      setTimeout(() => this.sfx.play('crowd', 0.6), 300);
      if (ev.id === 'timothy') {
        this.fx.spawn('pillar', ev.x, GROUND, 1, { color: '#22c55e' });
        this.fx.spawn('burst', ev.x, GROUND - 60, 1, { kind: 'coin', count: 40, speed: 16, size: 1.4, colors: ['#facc15'] });
        setTimeout(() => this.showComic('TO THE MOON!!', 80, 92), 250);
      }
      if (ev.id === 'reza') {
        // Signature finish: the whole screen is "blackened" by the verdict
        this.blackout = 80;
        setTimeout(() => this.showComic('DIHYTAMKAN!!', 80, 100), 250);
      }
    } else if (ev.phase === 'end') {
      this.domainTarget = 0;
      this.darkTarget = 0;
      this.cutin = null;
      this.sfx.music('battle');
    }
  }

  showComic(text, frames, size) {
    this.comic = { text, t: 0, frames, size };
  }

  focus(x, y, zoom, hold) {
    Object.assign(this.cam, { fx: x, fy: y, tz: zoom, hold });
  }

  // --- per-frame -----------------------------------------------------------------------

  tick(engine) {
    this.frame += 1;
    if (engine.phase === 'fight' && engine.timer <= 10 * TICK && engine.timer > 0 && !this.hurried) {
      this.hurried = true;
      this.sfx.play('ann_hurry');
    }
    engine.fighters.forEach((f, i) => {
      const v = this.view[i];
      const prev = v.meter ?? f.meter;
      if (prev < ULTI1_COST && f.meter >= ULTI1_COST && f.meter < MAX_METER) this.sfx.play('meter_ready', 0.7);
      if (prev < MAX_METER && f.meter >= MAX_METER) {
        this.sfx.play('ult_ready', 0.8);
        this.sfx.play('ann_powerup');
      }
      v.meter = f.meter;
    });
    this.fx.update();
    for (const c of this.cars) {
      c.x += c.vx;
      c.life -= 1;
    }
    this.cars = this.cars.filter((c) => c.life > 0);
    if (this.impact > 0) this.impact -= 1;
    if (this.speedlines > 0) this.speedlines -= 1;
    for (const key of ['comic', 'callout']) {
      const c = this[key];
      if (c) {
        c.t += 1;
        if (c.t > (c.frames || 60)) this[key] = null;
      }
    }
    if (this.cutin) this.cutin.t += 1;
    for (const c of this.comboShow) if (c && c.t > 0) c.t -= 1;
    this.darken += (this.darkTarget - this.darken) * 0.12;
    this.domain += (this.domainTarget - this.domain) * 0.1;

    // View state per fighter: pop on pose change, trails, spin while juggled
    engine.fighters.forEach((f, i) => {
      const v = this.view[i];
      const pose = engine.poseOf(f);
      if (pose !== v.pose) {
        v.pose = pose;
        v.pop = ['idle1', 'idle2', 'walk1', 'walk2'].includes(pose) ? 1.03 : 1.12;
      }
      v.pop += (1 - v.pop) * 0.25;
      if (v.smear > 0) v.smear -= 1;
      if (f.state === 'air') v.rot += 0.17 * (f.vx >= 0 ? 1 : -1);
      else v.rot *= 0.5;
      const fast = Math.abs(f.vx) > 7 || Math.abs(f.vy) > 9 || v.smear > 0 || f.state === 'ult';
      if (fast && !f.hidden) v.trail.push({ x: f.x, y: f.y, pose, facing: f.facing, rot: v.rot, life: 9 });
      v.trail = v.trail.filter((t) => --t.life > 0);
    });

    // Camera: follow the pair, honour event focus while it holds
    const c = this.cam;
    const [a, b] = engine.fighters;
    if (c.hold > 0) c.hold -= 1;
    const mid = (a.x + b.x) / 2;
    const spread = Math.abs(a.x - b.x);
    const tz = c.hold > 0 ? c.tz : Math.max(1, Math.min(1.12, 1.18 - spread / 1600));
    const tx = c.hold > 0 ? c.fx : mid;
    const ty = c.hold > 0 ? c.fy : H / 2 + 10 - Math.max(0, (GROUND - Math.min(a.y, b.y)) * 0.25);
    c.zoom += (tz - c.zoom) * 0.1;
    c.x += (tx - c.x) * 0.1;
    c.y += (ty - c.y) * 0.1;
    const halfW = W / (2 * c.zoom);
    const halfH = H / (2 * c.zoom);
    c.x = Math.max(halfW - 50, Math.min(W + 50 - halfW, c.x));
    c.y = Math.max(halfH - 30, Math.min(H - halfH + 20, c.y));
  }

  drawCell(art, pose, x, y, facing, rot, scale, alpha = 1) {
    const [sheetKey, cell] = POSE[pose] || POSE.idle1;
    const sheet = art[sheetKey] || art.A;
    if (!sheet) return;
    const ctx = this.ctx;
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

  drawFighter(f, i) {
    const ctx = this.ctx;
    const v = this.view[i];
    const art = this.art[f.id];
    if (!art) return;
    for (const t of v.trail) this.drawCell(art, t.pose, t.x, t.y, t.facing, t.rot, 1, (t.life / 9) * 0.3);
    if (f.hidden) return;
    if (v.smear > 0) {
      for (let k = 1; k <= 2; k++) this.drawCell(art, v.pose, f.x - f.facing * k * 18, f.y, f.facing, v.rot, v.pop * (1 + k * 0.05), 0.05 * v.smear);
    }
    const air = Math.max(0.35, 1 - (GROUND - f.y) / 260);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(f.x, GROUND + 6, 58 * air, 13 * air, 0, 0, Math.PI * 2);
    ctx.fill();

    // McLaren dash: the fighter "becomes" the car while it drives
    if (f.state === 'attack' && f.move === 'spF' && art.cars && f.moveFrame >= 8 && f.moveFrame < 28) {
      this.drawCar(art.cars[0], f.x, f.y, f.facing);
      return;
    }
    const intro = this.introFrame >= 0 && art.intro && !f.strip;
    if ((f.strip && art.ult) || intro) {
      const img = intro ? art.intro : art.ult;
      // Entrance: 6 frames over the 84-frame round-1 intro; ultimate strip: 6 ticks per frame
      const idx = intro ? Math.min(5, Math.floor(this.introFrame / 14)) : Math.min(5, Math.floor(f.stripFrame / 6));
      const fw = img.naturalWidth / 6;
      const fh = img.naturalHeight;
      const dh = SPRITE * 1.1;
      const dw = dh * (fw / fh);
      ctx.save();
      ctx.translate(f.x, f.y);
      ctx.scale(f.facing * v.pop, v.pop);
      ctx.drawImage(img, idx * fw, 0, fw, fh, -dw / 2, -dh, dw, dh);
      ctx.restore();
      return;
    }
    // Hit flash on the first frames of hitstun
    const flash = (f.state === 'hitstun' || f.state === 'victim') && f.stateFrame < 3;
    ctx.save();
    ctx.translate(f.x, f.y);
    ctx.scale(v.pop, Math.max(0.85, 2 - v.pop));
    ctx.translate(-f.x, -f.y);
    if (flash) ctx.filter = 'brightness(2.2)';
    else if (f.invuln > 0 && f.state === 'getup' && this.frame % 4 < 2) ctx.globalAlpha = 0.6;
    this.drawCell(art, v.pose, f.x, f.y, f.facing, v.rot, 1);
    ctx.restore();
  }

  drawCar(img, x, y, facing, alpha = 1) {
    const ctx = this.ctx;
    const w = 300;
    const h = w * (img.height / img.width);
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y + 4);
    ctx.scale(facing, 1);
    ctx.drawImage(img, -w / 2, -h, w, h);
    ctx.restore();
  }

  drawProjectile(p) {
    const ctx = this.ctx;
    const st = PROJECTILE_STYLE[p.kind] || PROJECTILE_STYLE.code;
    const dir = p.vx >= 0 ? 1 : -1;
    ctx.save();
    ctx.translate(p.x, p.y);
    const g = ctx.createRadialGradient(0, 0, 4, 0, 0, p.radius * 1.8);
    g.addColorStop(0, '#ffffff');
    g.addColorStop(0.4, st.glow);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, p.radius * 1.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.scale(dir, 1);
    if (p.kind === 'bicycle') {
      ctx.rotate(Math.sin(this.frame * 0.3) * 0.15);
      ctx.font = `${Math.round(p.radius * 2.4)}px "Segoe UI Emoji", "Apple Color Emoji", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.scale(-1, 1);
      ctx.fillText('🚲', 0, 0);
    } else if (p.kind === 'lunch') {
      // Nasi kotak: rice, egg and veggies in a lunch box
      ctx.rotate(Math.sin(this.frame * 0.3) * 0.2);
      const w = p.radius * 1.6;
      const h = p.radius * 1.1;
      ctx.fillStyle = '#92400e';
      ctx.strokeStyle = '#1c0a00';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(-w / 2, -h / 2, w, h, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fffbeb';
      ctx.fillRect(-w / 2 + 5, -h / 2 + 5, w * 0.5, h - 10);
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(w * 0.18, -h * 0.12, h * 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(w * 0.05, h * 0.08, w * 0.35, h * 0.22);
    } else if (p.kind === 'notif') {
      // Glowing phone notification card ("mediashare")
      ctx.scale(dir, 1);
      ctx.rotate(Math.sin(this.frame * 0.25) * 0.12);
      ctx.fillStyle = '#111827';
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(-p.radius * 0.7, -p.radius, p.radius * 1.4, p.radius * 2, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(-p.radius * 0.55, -p.radius * 0.8, p.radius * 1.1, p.radius * 0.5);
      ctx.fillStyle = '#ffffff';
      ctx.font = '900 11px system-ui';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('RAGNAMOK', 0, -p.radius * 0.55);
      ctx.fillStyle = '#facc15';
      ctx.font = '900 13px system-ui';
      ctx.fillText('+999', 0, p.radius * 0.2);
    } else if (p.kind === 'code') {
      ctx.fillStyle = '#0b0f14';
      ctx.strokeStyle = st.color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(-p.radius, -p.radius * 0.7, p.radius * 2, p.radius * 1.4, 8);
      ctx.fill();
      ctx.stroke();
      ctx.scale(dir, 1);
      ctx.fillStyle = st.glow;
      ctx.font = '900 16px ui-monospace, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('>_ claude', 0, 0);
    } else {
      drawThemed(ctx, st.kind, p.radius * 1.1, st.color);
    }
    ctx.restore();
  }

  /** Wide phones see more than the 960-wide stage: `viewW` is the canvas width in game units. */
  setView(viewW) {
    const vw = Math.max(W, Math.round(viewW));
    if (this.canvas.width !== vw) this.canvas.width = vw;
    this.ox = (vw - W) / 2;
  }

  /** Draw a backdrop; on a wide view, mirrored copies on both sides fill the extra margins. */
  drawWide(img, x, y, w, h) {
    const ctx = this.ctx;
    ctx.drawImage(img, x, y, w, h);
    if (this.ox <= 0) return;
    for (const edge of [x, x + 2 * w]) {
      ctx.save();
      ctx.translate(edge, y);
      ctx.scale(-1, 1);
      ctx.drawImage(img, 0, 0, w, h);
      ctx.restore();
    }
  }

  drawBackground(engine) {
    const ctx = this.ctx;
    const { far, mid } = this.stage;
    const px = ((engine.fighters[0].x + engine.fighters[1].x) / 2 - W / 2) * 0.12;
    if (far) this.drawWide(far, -60 - px, -40, W + 120, (W + 120) * (far.naturalHeight / far.naturalWidth));
    else {
      ctx.fillStyle = '#120c24';
      ctx.fillRect(-400, -100, W + 800, H + 200);
    }
    if (mid) this.drawWide(mid, -120 - px * 2.5, GROUND + 10 - 600, 1200, 600);
    ctx.fillStyle = '#1b1830';
    ctx.fillRect(-400, GROUND, W + 800, H);
    ctx.fillStyle = 'rgba(255,61,129,0.55)';
    ctx.fillRect(-400, GROUND, W + 800, 3);
    if (this.darken > 0.01) {
      ctx.fillStyle = this.darkColor;
      ctx.globalAlpha = this.darken;
      ctx.fillRect(-500, -300, W + 1000, H + 600);
      ctx.globalAlpha = 1;
    }
    const owner = engine.fighters[this.domainOwner];
    const dom = owner && this.art[owner.id]?.domain;
    if (dom && this.domain > 0.01) {
      ctx.globalAlpha = this.domain;
      this.drawWide(dom, -60, -40, W + 120, (W + 120) * (dom.naturalHeight / dom.naturalWidth));
      ctx.globalAlpha = 1;
    }
  }

  drawSpeedlines() {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    for (let i = 0; i < 60; i++) {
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

  drawCutin(engine) {
    const ctx = this.ctx;
    const f = engine.fighters[this.cutin.slot];
    const F = FIGHTERS[f.id];
    const img = this.art[f.id]?.cutin;
    const t = Math.min(1, this.cutin.t / 10);
    ctx.save();
    ctx.fillStyle = '#05030a';
    ctx.fillRect(-this.ox, 0, W + this.ox * 2, H);
    if (img) {
      ctx.globalAlpha = t;
      const flip = this.cutin.slot === 1;
      ctx.save();
      if (flip) {
        ctx.translate(W, 0);
        ctx.scale(-1, 1);
      }
      // Cover the whole (possibly wider) view, cropping top/bottom evenly
      const k = 1 + (this.ox * 2) / W;
      ctx.drawImage(img, (1 - t) * -W * k - this.ox, (H - H * k) / 2, W * k, H * k);
      ctx.restore();
    }
    ctx.globalAlpha = 1;
    ctx.translate(0, H - 120);
    ctx.transform(1, 0, -0.25, 1, 0, 0);
    ctx.fillStyle = 'rgba(10,6,20,0.85)';
    ctx.fillRect(140 + (1 - t) * W, 0, W, 84);
    ctx.fillStyle = F.theme.primary;
    ctx.fillRect(140 + (1 - t) * W, 0, W, 5);
    ctx.restore();
    drawComicText(ctx, this.cutin.name, W / 2 + 140, H - 78, 46, Math.min(1, (this.cutin.t - 6) / 40));
  }

  drawHud(engine) {
    const ctx = this.ctx;
    const [a, b] = engine.fighters;
    const barW = 360;
    const drawSide = (f, i) => {
      const left = i === 0;
      const x0 = left ? 24 : W - 24 - barW;
      const art = this.art[f.id];
      // Portrait
      const px = left ? 14 : W - 14 - 58;
      ctx.fillStyle = '#0b0918';
      ctx.fillRect(px - 2, 10, 62, 62);
      if (art?.portrait) ctx.drawImage(art.portrait, px, 12, 58, 58);
      const bx = left ? x0 + 62 : x0 - 4;
      const w = barW - 58;
      // HP: trail + fill, drains toward the centre
      ctx.fillStyle = '#1e1b2e';
      ctx.fillRect(bx, 16, w, 20);
      const trail = Math.max(0, f.trailHp / f.maxHp);
      const hp = Math.max(0, f.hp / f.maxHp);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(left ? bx + w * (1 - trail) : bx, 16, w * trail, 20);
      const g = ctx.createLinearGradient(0, 16, 0, 36);
      g.addColorStop(0, hp < 0.25 ? '#fca5a5' : '#fde047');
      g.addColorStop(1, hp < 0.25 ? '#dc2626' : '#16a34a');
      ctx.fillStyle = g;
      ctx.fillRect(left ? bx + w * (1 - hp) : bx, 16, w * hp, 20);
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, 16, w, 20);
      // Name + round orbs
      ctx.font = 'italic 900 15px "Arial Black", system-ui';
      ctx.fillStyle = '#fff';
      ctx.textAlign = left ? 'left' : 'right';
      ctx.fillText(FIGHTERS[f.id].name, left ? bx : bx + w, 54);
      for (let r = 0; r < 2; r++) {
        ctx.fillStyle = f.roundsWon > r ? '#facc15' : '#334155';
        ctx.beginPath();
        ctx.arc(left ? bx + w - 10 - r * 18 : bx + 10 + r * 18, 50, 6, 0, Math.PI * 2);
        ctx.fill();
      }
      // 2-segment meter at the bottom
      const mw = 250;
      const mx = left ? 24 : W - 24 - mw;
      const my = H - 30;
      ctx.fillStyle = '#0f0d1c';
      ctx.fillRect(mx, my, mw, 14);
      const pct = Math.min(1, f.meter / MAX_METER);
      const T = FIGHTERS[f.id].theme;
      const mg = ctx.createLinearGradient(mx, 0, mx + mw, 0);
      mg.addColorStop(0, T.secondary);
      mg.addColorStop(1, T.primary);
      ctx.fillStyle = mg;
      const full = f.meter >= MAX_METER;
      if (full && this.frame % 20 < 10) ctx.fillStyle = '#ffffff';
      ctx.fillRect(left ? mx : mx + mw * (1 - pct), my, mw * pct, 14);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(mx + mw / 2 - 1, my - 2, 2, 18);
      ctx.strokeStyle = '#e2e8f0';
      ctx.strokeRect(mx, my, mw, 14);
      ctx.font = 'italic 900 13px "Arial Black", system-ui';
      ctx.textAlign = left ? 'left' : 'right';
      ctx.fillStyle = full ? '#facc15' : f.meter >= ULTI1_COST ? '#67e8f9' : '#94a3b8';
      ctx.fillText(full ? 'ULTI 2 MAX!' : f.meter >= ULTI1_COST ? 'ULTI 1 READY' : 'ULTI', left ? mx : mx + mw, my - 6);
      // Combo counter
      const c = this.comboShow[i];
      if (c && c.t > 0 && c.n >= 2) drawComicText(ctx, `${c.n} HITS!`, left ? 130 : W - 130, 120, 46, 1);
    };
    drawSide(a, 0);
    drawSide(b, 1);
    // Timer
    ctx.fillStyle = '#0b0918';
    ctx.fillRect(W / 2 - 36, 8, 72, 50);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2;
    ctx.strokeRect(W / 2 - 36, 8, 72, 50);
    ctx.font = '900 34px "Arial Black", system-ui';
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff';
    ctx.fillText(String(engine.timeSeconds()).padStart(2, '0'), W / 2, 46);
    ctx.textAlign = 'left';
  }

  drawCallout() {
    const ctx = this.ctx;
    const c = this.callout;
    const slide = Math.min(1, c.t / 8);
    ctx.save();
    ctx.translate((1 - slide) * -500, 0);
    ctx.transform(1, 0, -0.25, 1, 0, 0);
    ctx.fillStyle = 'rgba(8,6,18,0.82)';
    ctx.fillRect(60, 150, 540, 52);
    ctx.fillStyle = c.color;
    ctx.fillRect(60, 150, 8, 52);
    ctx.restore();
    ctx.save();
    ctx.translate((1 - slide) * -500, 0);
    ctx.font = 'italic 900 28px "Arial Black", system-ui';
    ctx.fillStyle = '#fff';
    ctx.fillText(c.text, 84, 186);
    ctx.restore();
  }

  render(engine) {
    this.introFrame = engine.phase === 'intro' && engine.round === 1 ? engine.phaseFrame : -1;
    const ctx = this.ctx;
    const c = this.cam;
    ctx.save();
    ctx.translate(this.ox, 0);
    if (this.fx.shake > 0.5) ctx.translate((Math.random() - 0.5) * this.fx.shake * 2, (Math.random() - 0.5) * this.fx.shake * 2);
    ctx.save();
    ctx.translate(W / 2, H / 2);
    ctx.scale(c.zoom, c.zoom);
    ctx.translate(-c.x, -c.y);
    this.drawBackground(engine);
    // Attacker on top
    const order = engine.fighters[0].state === 'attack' || engine.fighters[0].state === 'ult' ? [1, 0] : [0, 1];
    for (const i of order) this.drawFighter(engine.fighters[i], i);
    for (const p of engine.projectiles) this.drawProjectile(p);
    for (const c of this.cars) {
      const owner = engine.fighters.find((f) => f.id === 'timothy');
      const art = owner && this.art.timothy;
      if (art?.cars) this.drawCar(art.cars[c.i % art.cars.length], c.x, c.y, c.vx > 0 ? 1 : -1);
    }
    this.fx.draw(ctx, W, H);
    ctx.restore();

    if (this.cutin) {
      this.drawCutin(engine);
      this.drawSpeedlines();
    } else if (this.speedlines > 0) this.drawSpeedlines();
    if (this.blackout > 0) {
      this.blackout -= 1;
      ctx.fillStyle = `rgba(0,0,0,${Math.min(0.92, this.blackout / 30)})`;
      ctx.fillRect(-this.ox, 0, W + this.ox * 2, H);
    }
    if (this.impact > 0) {
      ctx.globalCompositeOperation = 'difference';
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-this.ox, 0, W + this.ox * 2, H);
      ctx.globalCompositeOperation = 'source-over';
    }
    if (!this.cutin) this.drawHud(engine);
    if (this.callout) this.drawCallout();
    if (this.comic) drawComicText(ctx, this.comic.text, W / 2, H / 2 - 40, this.comic.size, this.comic.t / this.comic.frames);
    ctx.restore();
  }
}
