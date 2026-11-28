/**
 * Adventure renderer: scrolling world (the boss's domain art, mirrored-tiled with parallax),
 * hero with the hybrid sprite look, minions from the world's minion sheet, pickups, VFX and HUD.
 */
import { FIGHTERS } from '../characters.js';
import { GROUND, H, MAX_METER, ULTI1_COST, W } from '../engine/data.js';
import { drawComicText, drawThemed, FxLayer } from '../fx.js';
import { POSE } from '../game/render.js';

const SPRITE = 216;
const MINION_SIZE = 190;

export class AdventureRenderer {
  constructor(canvas, sfx) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    canvas.width = W;
    canvas.height = H;
    this.sfx = sfx;
    this.fx = new FxLayer();
    this.reset();
  }

  reset() {
    this.fx.items = [];
    this.view = { pose: null, pop: 1, smear: 0, trail: [] };
    this.minionPop = new Map();
    this.comic = null;
    this.banner = null;
    this.ultFlash = 0;
    this.impact = 0;
    this.frame = 0;
  }

  showComic(text, frames = 60, size = 84) {
    this.comic = { text, t: 0, frames, size };
  }

  handle(events, game, art) {
    const F = FIGHTERS[game.hero.id];
    const T = F.theme;
    for (const ev of events) {
      switch (ev.type) {
        case 'move':
          this.view.smear = ev.smear;
          if (ev.smear >= 3) this.sfx.play('whoosh');
          break;
        case 'hit':
          this.fx.spawn('spark', ev.x, ev.y, 1, { size: ev.big ? 1.4 : 1, color: ev.combo % 2 ? T.secondary : T.primary, shake: ev.big ? 12 : 5 });
          if (ev.big) this.impact = 2;
          this.sfx.play(ev.big ? 'hit_heavy' : ev.combo > 6 ? 'hit_critical' : 'hit_light');
          break;
        case 'hurt':
          this.fx.spawn('spark', ev.x, ev.y, 1, { size: 0.9, color: '#ef4444', shake: 8 });
          this.sfx.play('hit_heavy');
          break;
        case 'block':
          this.fx.spawn('spark', ev.x, ev.y, 1, { size: 0.6, color: '#38bdf8', shake: 3 });
          this.sfx.play('block');
          break;
        case 'kill':
          this.fx.spawn('burst', ev.x, ev.y, 1, { kind: 'confetti', count: 10, colors: ['#ffffff', '#fde68a', T.primary] });
          break;
        case 'pickup':
          this.fx.spawn('burst', ev.x, ev.y - 20, 1, { kind: ev.kind === 'coin' ? 'coin' : 'heart', count: 6, up: true, colors: ev.kind === 'coin' ? ['#facc15'] : ['#f43f5e'] });
          this.sfx.play(ev.kind === 'coin' ? 'coin' : 'confirm');
          break;
        case 'land':
        case 'dash':
        case 'jump':
          this.fx.spawn('dust', ev.x, GROUND, 1, {});
          break;
        case 'projectile':
          this.sfx.play('fireball');
          break;
        case 'fx':
          if (ev.fx === 'blink') this.fx.spawn('burst', ev.x, ev.y, 1, { kind: T.particle, count: 12, colors: [T.primary, T.secondary] });
          break;
        case 'rush':
          this.banner = { text: `ULTI 1 // ${ev.name}`, t: 0, color: T.primary };
          this.sfx.play('rush');
          break;
        case 'ult':
          this.ultFlash = 70;
          this.banner = { text: `ULTI 2 // ${ev.name}`, t: 0, color: T.primary };
          this.fx.spawn('aura', game.hero.x, GROUND, 1, { color: T.primary, life: 40 });
          this.sfx.play(`ult_${ev.id}`);
          break;
        case 'screenclear':
          this.impact = 4;
          this.fx.spawn('shockwave', game.hero.x, GROUND, 1, { size: 2.2, color: '#ffffff', shake: 22, flash: true });
          this.fx.spawn('burst', game.hero.x, GROUND - 120, 1, { kind: T.particle, count: 40, speed: 16, colors: [T.primary, T.secondary, T.core] });
          this.showComic(ev.count > 0 ? `${ev.count} K.O.!!` : 'ULTIMATE!!', 60, 96);
          this.sfx.play('explosion');
          break;
        case 'wave':
          this.showComic(ev.index === 0 ? 'FIGHHHT!!' : `WAVE ${ev.index + 1}`, 45, 80);
          break;
        case 'go':
          this.showComic('GO! →', 60, 90);
          this.sfx.play('confirm');
          break;
        case 'stageclear':
          this.showComic('AREA CLEAR!', 70, 84);
          break;
        case 'dead':
          this.showComic('K.O.', 120, 110);
          this.sfx.play('ann_ko');
          break;
        default:
          break;
      }
    }
  }

  tick(game) {
    this.frame += 1;
    this.fx.update();
    if (this.impact > 0) this.impact -= 1;
    if (this.ultFlash > 0) this.ultFlash -= 1;
    for (const key of ['comic', 'banner']) {
      const c = this[key];
      if (c && ++c.t > (c.frames || 60)) this[key] = null;
    }
    const h = game.hero;
    const v = this.view;
    const pose = game.heroPose();
    if (pose !== v.pose) {
      v.pose = pose;
      v.pop = pose.startsWith('idle') || pose.startsWith('walk') ? 1.03 : 1.12;
    }
    v.pop += (1 - v.pop) * 0.25;
    if (v.smear > 0) v.smear -= 1;
    if (Math.abs(h.vx) > 7 || v.smear > 0) v.trail.push({ x: h.x, y: h.y, pose, facing: h.facing, life: 9 });
    v.trail = v.trail.filter((t) => --t.life > 0);
  }

  drawCell(sheet, cell, x, y, facing, size, alpha = 1, rot = 0) {
    if (!sheet) return;
    const ctx = this.ctx;
    const cw = sheet.naturalWidth / 4;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(x, y);
    if (rot) {
      ctx.translate(0, -size / 2);
      ctx.rotate(rot);
      ctx.translate(0, size / 2);
    }
    ctx.scale(facing, 1);
    ctx.drawImage(sheet, (cell % 4) * cw, Math.floor(cell / 4) * cw, cw, cw, -size / 2, -size, size, size);
    ctx.restore();
  }

  heroCell(art, pose) {
    const [k, cell] = POSE[pose] || POSE.idle1;
    return [art[k] || art.A, cell];
  }

  drawBackground(game, world) {
    const ctx = this.ctx;
    const img = world.domain;
    const cam = game.camX;
    if (img) {
      // Mirrored tiling so the seam never shows; far layer scrolls at 40% speed
      const tw = W + 120;
      const th = tw * (img.naturalHeight / img.naturalWidth);
      const off = (cam * 0.4) % (tw * 2);
      for (let i = -1; i < 3; i++) {
        const x = i * tw - off;
        ctx.save();
        if (((i % 2) + 2) % 2 === 1) {
          ctx.translate(x + tw, 0);
          ctx.scale(-1, 1);
          ctx.drawImage(img, 0, -40, tw, th);
        } else ctx.drawImage(img, x, -40, tw, th);
        ctx.restore();
      }
    }
    ctx.fillStyle = 'rgba(10,8,20,0.55)';
    ctx.fillRect(0, GROUND, W, H - GROUND);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    for (let x = -((cam * 1) % 120); x < W; x += 120) ctx.fillRect(x, GROUND + 18, 60, 3);
  }

  render(game, art, world) {
    const ctx = this.ctx;
    const cam = game.camX;
    ctx.save();
    if (this.fx.shake > 0.5) ctx.translate((Math.random() - 0.5) * this.fx.shake * 2, (Math.random() - 0.5) * this.fx.shake * 2);
    this.drawBackground(game, world);
    if (this.ultFlash > 30) {
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillRect(0, 0, W, H);
    }
    ctx.save();
    ctx.translate(-cam, 0);

    // Pickups
    for (const p of game.pickups) {
      ctx.save();
      ctx.translate(p.x, p.y - 8 + Math.sin(this.frame * 0.15 + p.x) * 4);
      if (p.kind === 'coin') drawThemed(ctx, 'coin', 18, '#facc15');
      else {
        ctx.fillStyle = '#16a34a';
        ctx.fillRect(-16, -10, 32, 20);
        ctx.fillStyle = '#fef3c7';
        ctx.fillRect(-12, -6, 24, 12);
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(6, 0, 4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Minions (back to front by x is fine for a single lane)
    for (const mn of game.minions) {
      if (mn.state === 'dead') continue;
      const cell = game.minionCell(mn);
      const air = Math.max(0.35, 1 - (GROUND - mn.y) / 260);
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath();
      ctx.ellipse(mn.x, GROUND + 6, 44 * air, 10 * air, 0, 0, Math.PI * 2);
      ctx.fill();
      const fade = mn.hp <= 0 && mn.state === 'down' ? Math.max(0, 1 - mn.stateFrame / 20) : 1;
      const rot = mn.state === 'air' ? mn.stateFrame * 0.18 * (mn.vx >= 0 ? 1 : -1) : 0;
      const flash = mn.state === 'hurt' && mn.stateFrame < 3;
      if (flash) ctx.filter = 'brightness(2.2)';
      this.drawCell(world.minions, cell, mn.x, mn.y, mn.facing, MINION_SIZE, fade, rot);
      ctx.filter = 'none';
      if (mn.state === 'windup' && mn.stateFrame % 6 < 3) {
        ctx.fillStyle = '#ef4444';
        ctx.font = '900 30px "Arial Black", system-ui';
        ctx.textAlign = 'center';
        ctx.fillText('!', mn.x, mn.y - MINION_SIZE * 0.78);
      }
    }

    // Hero
    const h = game.hero;
    const v = this.view;
    for (const t of v.trail) {
      const [sheet, cell] = this.heroCell(art, t.pose);
      this.drawCell(sheet, cell, t.x, t.y, t.facing, SPRITE, (t.life / 9) * 0.3);
    }
    const airH = Math.max(0.35, 1 - (GROUND - h.y) / 260);
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath();
    ctx.ellipse(h.x, GROUND + 6, 58 * airH, 13 * airH, 0, 0, Math.PI * 2);
    ctx.fill();
    const [sheet, cell] = this.heroCell(art, v.pose || 'idle1');
    ctx.save();
    ctx.translate(h.x, h.y);
    ctx.scale(v.pop, Math.max(0.85, 2 - v.pop));
    ctx.translate(-h.x, -h.y);
    if (h.invuln > 0 && h.state === 'getup' && this.frame % 4 < 2) ctx.globalAlpha = 0.6;
    const rot = h.state === 'air' ? h.stateFrame * 0.16 * (h.vx >= 0 ? 1 : -1) : 0;
    this.drawCell(sheet, cell, h.x, h.y, h.facing, SPRITE, ctx.globalAlpha, rot);
    ctx.restore();

    // Projectiles
    for (const p of game.projectiles) {
      ctx.save();
      ctx.translate(p.x, p.y);
      const g = ctx.createRadialGradient(0, 0, 4, 0, 0, p.radius * 1.6);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.4, FIGHTERS[h.id].theme.primary);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, 0, p.radius * 1.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(0, 0);
    this.fx.draw(ctx, W + cam * 2, H);
    ctx.restore();
    ctx.restore();

    if (this.impact > 0) {
      ctx.globalCompositeOperation = 'difference';
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, W, H);
      ctx.globalCompositeOperation = 'source-over';
    }
    this.drawHud(game, world);
    if (this.banner) {
      const s = Math.min(1, this.banner.t / 8);
      ctx.save();
      ctx.translate((1 - s) * -500, 0);
      ctx.transform(1, 0, -0.25, 1, 0, 0);
      ctx.fillStyle = 'rgba(8,6,18,0.82)';
      ctx.fillRect(60, 150, 560, 52);
      ctx.fillStyle = this.banner.color;
      ctx.fillRect(60, 150, 8, 52);
      ctx.restore();
      ctx.save();
      ctx.translate((1 - s) * -500, 0);
      ctx.font = 'italic 900 26px "Arial Black", system-ui';
      ctx.fillStyle = '#fff';
      ctx.fillText(this.banner.text, 84, 186);
      ctx.restore();
    }
    if (game.hero.combo >= 2 && game.hero.comboTimer > 0) drawComicText(ctx, `${game.hero.combo} HITS!`, 140, 130, 44, 1);
    if (this.comic) drawComicText(ctx, this.comic.text, W / 2, H / 2 - 40, this.comic.size, this.comic.t / this.comic.frames);
    ctx.restore();
  }

  drawHud(game, world) {
    const ctx = this.ctx;
    const h = game.hero;
    const F = FIGHTERS[h.id];
    ctx.fillStyle = '#0b0918';
    ctx.fillRect(12, 10, 64, 64);
    if (world.portrait) ctx.drawImage(world.portrait, 15, 13, 58, 58);
    const w = 300;
    ctx.fillStyle = '#1e1b2e';
    ctx.fillRect(86, 16, w, 18);
    const hp = Math.max(0, h.hp / h.maxHp);
    ctx.fillStyle = hp < 0.25 ? '#ef4444' : '#22c55e';
    ctx.fillRect(86, 16, w * hp, 18);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2;
    ctx.strokeRect(86, 16, w, 18);
    const mp = Math.min(1, h.meter / MAX_METER);
    ctx.fillStyle = '#0f0d1c';
    ctx.fillRect(86, 40, w * 0.7, 10);
    ctx.fillStyle = h.meter >= MAX_METER && this.frame % 20 < 10 ? '#ffffff' : F.theme.primary;
    ctx.fillRect(86, 40, w * 0.7 * mp, 10);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(86 + w * 0.35, 38, 2, 14);
    ctx.font = 'italic 900 14px "Arial Black", system-ui';
    ctx.fillStyle = h.meter >= MAX_METER ? '#facc15' : h.meter >= ULTI1_COST ? '#67e8f9' : '#94a3b8';
    ctx.fillText(h.meter >= MAX_METER ? 'ULTI 2!' : h.meter >= ULTI1_COST ? 'ULTI 1' : 'ULTI', 86 + w * 0.72, 50);
    ctx.fillStyle = '#facc15';
    ctx.textAlign = 'right';
    ctx.font = 'italic 900 20px "Arial Black", system-ui';
    ctx.fillText(`🪙 ${game.coins}`, W - 20, 36);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '800 14px system-ui';
    ctx.fillText(`${world.name} • AREA ${Math.min(game.waveIndex + 1, game.level.waves.length)}/${game.level.waves.length}`, W - 20, 58);
    ctx.textAlign = 'left';
    // Progress bar along the level
    ctx.fillStyle = 'rgba(255,255,255,0.2)';
    ctx.fillRect(W / 2 - 150, H - 14, 300, 4);
    ctx.fillStyle = F.theme.primary;
    ctx.fillRect(W / 2 - 150, H - 14, 300 * Math.min(1, h.x / game.level.length), 4);
  }
}
