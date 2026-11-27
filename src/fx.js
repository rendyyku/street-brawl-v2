const CODE_TOKENS = ['</>', 'claude>', '{ }', '0xFF', 'git push', '>>>', '&&', '=>', 'npm', '200 OK'];

/** Small themed particle shapes shared by bursts and auras. */
export function drawThemed(ctx, kind, r, color, token) {
  ctx.fillStyle = color;
  if (kind === 'petal') {
    ctx.beginPath();
    ctx.ellipse(0, 0, r, r * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'heart') {
    ctx.beginPath();
    ctx.moveTo(0, r * 0.35);
    ctx.bezierCurveTo(-r, -r * 0.35, -r * 0.6, -r * 1.15, 0, -r * 0.45);
    ctx.bezierCurveTo(r * 0.6, -r * 1.15, r, -r * 0.35, 0, r * 0.35);
    ctx.fill();
  } else if (kind === 'code') {
    ctx.font = `900 ${Math.round(r * 1.6)}px ui-monospace, Menlo, monospace`;
    ctx.textAlign = 'center';
    ctx.fillText(token || '</>', 0, 0);
  } else if (kind === 'cone') {
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r * 0.6, r * 0.6);
    ctx.lineTo(-r * 0.6, r * 0.6);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-r * 0.3, -r * 0.1, r * 0.6, r * 0.2);
  } else if (kind === 'coin') {
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#a16207';
    ctx.lineWidth = Math.max(1.5, r * 0.12);
    ctx.stroke();
    ctx.fillStyle = '#fef9c3';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const rr = i % 2 ? r * 0.16 : r * 0.38;
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
    }
    ctx.fill();
  } else if (kind === 'candle') {
    // Green price candle with wick
    ctx.fillStyle = color;
    ctx.fillRect(-r * 0.05, -r * 1.3, r * 0.1, r * 2.6);
    ctx.fillRect(-r * 0.35, -r * 0.8, r * 0.7, r * 1.6);
  } else if (kind === 'note') {
    // Music note (joget / "Oke Gas")
    ctx.beginPath();
    ctx.ellipse(-r * 0.3, r * 0.5, r * 0.45, r * 0.32, -0.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillRect(r * 0.08, -r * 0.9, r * 0.16, r * 1.4);
    ctx.fillRect(r * 0.08, -r * 0.9, r * 0.6, r * 0.18);
  } else if (kind === 'ember') {
    ctx.globalCompositeOperation = 'lighter';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.45, 0, Math.PI * 2);
    ctx.fill();
  } else if (kind === 'chat') {
    // Speech bubble (the "Ragnamok" chat army)
    ctx.beginPath();
    ctx.roundRect(-r, -r * 0.7, r * 2, r * 1.3, r * 0.4);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-r * 0.4, r * 0.55);
    ctx.lineTo(-r * 0.9, r * 1.1);
    ctx.lineTo(0, r * 0.55);
    ctx.fill();
    ctx.fillStyle = '#111';
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.arc(i * r * 0.5, -r * 0.05, r * 0.14, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (kind === 'medal') {
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(-r * 0.35, -r * 1.4, r * 0.7, r);
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#a16207';
    ctx.lineWidth = 2;
    ctx.stroke();
  } else {
    // confetti
    ctx.fillRect(-r * 0.5, -r * 0.25, r, r * 0.5);
  }
}

/**
 * Lightweight VFX layer for the prototype: hit sparks, slash arcs, beams, energy pillars,
 * dust, charge orbs, screen flash and shake. World coordinates, 60 fps ticks.
 */
export class FxLayer {
  constructor() {
    this.items = [];
    this.shake = 0;
    this.flash = 0;
    this.flashColor = '#ffffff';
  }

  spawn(type, x, y, dir, opts = {}) {
    const color = opts.color || '#facc15';
    if (opts.shake) this.shake = Math.max(this.shake, opts.shake);
    if (opts.flash) {
      this.flash = 6;
      this.flashColor = color;
    }
    switch (type) {
      case 'spark': {
        const size = opts.size || 1;
        this.items.push({ type: 'ring', x, y, life: 12, max: 12, r: 14 * size, color: '#ffffff' });
        this.items.push({ type: 'star', x, y, life: 8, max: 8, r: 42 * size, color, rot: Math.random() * Math.PI });
        for (let i = 0; i < 10 * size; i++) {
          const a = (Math.random() - 0.5) * 2.2 + (dir > 0 ? 0 : Math.PI);
          const v = 6 + Math.random() * 9 * size;
          this.items.push({ type: 'streak', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: 14, max: 14, color: i % 2 ? color : '#ffffff' });
        }
        break;
      }
      case 'slash':
        this.items.push({ type: 'slash', x, y, dir, life: 14, max: 14, r: 110 * (opts.size || 1), color });
        break;
      case 'beam':
        this.items.push({ type: 'beam', x, y, dir, life: 32, max: 32, color });
        break;
      case 'pillar':
        this.items.push({ type: 'pillar', x, y, life: 26, max: 26, color });
        break;
      case 'charge':
        this.items.push({ type: 'charge', x, y, life: 14, max: 14, color: opts.color || '#22d3ee' });
        break;
      case 'dust': {
        const n = opts.big ? 14 : 7;
        for (let i = 0; i < n; i++) {
          this.items.push({ type: 'dust', x: x + (Math.random() - 0.5) * 50, y, vx: (Math.random() - 0.5) * (opts.big ? 7 : 4), vy: -1 - Math.random() * 3, life: 26, max: 26, r: 8 + Math.random() * 12 });
        }
        break;
      }
      case 'shockwave':
        this.items.push({ type: 'shockwave', x, y, life: 24, max: 24, r: (opts.size || 1) * 260, color: opts.color || '#ffffff' });
        break;
      case 'debris':
        for (let i = 0; i < (opts.count || 18); i++) {
          const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
          const v = 8 + Math.random() * 16;
          this.items.push({
            type: 'rock', x: x + (Math.random() - 0.5) * 80, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v,
            g: 0.7, life: 70, max: 70, r: 10 + Math.random() * 26, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3,
          });
        }
        break;
      case 'bigslash':
        this.items.push({ type: 'bigslash', x, y, life: 12, max: 12, ang: opts.ang ?? -0.5, color });
        break;
      case 'burst': {
        // Themed particle burst: petal | heart | code | cone | medal | confetti
        const kind = opts.kind || 'petal';
        const n = opts.count || 14;
        const colors = opts.colors || [color];
        for (let i = 0; i < n; i++) {
          const a = opts.up ? -Math.PI / 2 + (Math.random() - 0.5) * 1.6 : Math.random() * Math.PI * 2;
          const v = (opts.speed || 7) * (0.5 + Math.random());
          this.items.push({
            type: 'themed', kind, x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: opts.g ?? 0.12,
            life: opts.life || 50, max: opts.life || 50, r: (opts.size || 1) * (8 + Math.random() * 8),
            rot: Math.random() * 6, vr: (Math.random() - 0.5) * 0.3,
            color: colors[i % colors.length], token: CODE_TOKENS[i % CODE_TOKENS.length],
          });
        }
        break;
      }
      case 'frond':
        this.items.push({ type: 'frond', x: x - 140 + Math.random() * 60, y: y - 560, vx: 4, vy: 18, ty: y, life: 46, max: 46, landed: false, rot: Math.random() * 6 });
        break;
      case 'spear':
        this.items.push({ type: 'spear', x: x + 160, y: y - 560, vx: -6, vy: 22, ty: y, life: 40, max: 40, landed: false });
        break;
      case 'girder':
        this.items.push({ type: 'girder', x, y: y - 520, vy: 0, ty: y, life: 60, max: 60, rot: (Math.random() - 0.5) * 0.5, landed: false });
        break;
      case 'aura':
        this.items.push({ type: 'aura', x, y, life: opts.life || 40, max: opts.life || 40, color });
        break;
      default:
        break;
    }
  }

  update() {
    for (const it of this.items) {
      it.life -= 1;
      if (it.type === 'frond') {
        if (!it.landed) {
          it.x += it.vx;
          it.y += it.vy;
          it.rot += 0.12;
          if (it.y >= it.ty) {
            it.y = it.ty;
            it.landed = true;
            this.shake = Math.max(this.shake, 7);
            this.spawn('burst', it.x, it.ty, 1, { kind: 'ember', count: 12, up: true, colors: ['#f97316', '#facc15', '#ef4444'] });
          }
        }
      } else if (it.type === 'spear') {
        if (!it.landed) {
          it.x += it.vx;
          it.y += it.vy;
          if (it.y >= it.ty) {
            it.y = it.ty;
            it.landed = true;
            this.shake = Math.max(this.shake, 6);
          }
        }
      } else if (it.type === 'girder') {
        if (!it.landed) {
          it.vy += 2.2;
          it.y += it.vy;
          if (it.y >= it.ty) {
            it.y = it.ty;
            it.landed = true;
            this.shake = Math.max(this.shake, 12);
            this.onLand?.(it.x, it.ty);
          }
        }
      } else if (it.type === 'themed') {
        it.x += it.vx;
        it.y += it.vy;
        it.vy += it.g;
        it.vx *= 0.97;
        it.rot += it.vr;
      } else if (it.type === 'rock') {
        it.x += it.vx;
        it.y += it.vy;
        it.vy += it.g;
        it.rot += it.vr;
      } else if (it.vx !== undefined) {
        it.x += it.vx;
        it.y += it.vy;
        it.vx *= 0.88;
        it.vy *= 0.88;
      }
    }
    this.items = this.items.filter((it) => it.life > 0);
    this.shake *= 0.85;
    if (this.flash > 0) this.flash -= 1;
  }

  draw(ctx, W, H) {
    for (const it of this.items) {
      const t = it.life / it.max; // 1 -> 0
      ctx.save();
      ctx.globalAlpha = Math.min(1, t * 1.4);
      switch (it.type) {
        case 'ring':
          ctx.strokeStyle = it.color;
          ctx.lineWidth = 5 * t;
          ctx.beginPath();
          ctx.arc(it.x, it.y, it.r + (1 - t) * 50, 0, Math.PI * 2);
          ctx.stroke();
          break;
        case 'star': {
          ctx.translate(it.x, it.y);
          ctx.rotate(it.rot);
          ctx.fillStyle = it.color;
          const r = it.r * (0.6 + (1 - t) * 0.6);
          ctx.beginPath();
          for (let i = 0; i < 16; i++) {
            const rr = i % 2 ? r * 0.22 : r;
            const a = (i / 16) * Math.PI * 2;
            ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
          }
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(0, 0, r * 0.28, 0, Math.PI * 2);
          ctx.fill();
          break;
        }
        case 'streak':
          ctx.strokeStyle = it.color;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(it.x, it.y);
          ctx.lineTo(it.x - it.vx * 2.2, it.y - it.vy * 2.2);
          ctx.stroke();
          break;
        case 'slash': {
          ctx.translate(it.x, it.y);
          ctx.scale(it.dir, 1);
          const sweep = (1 - t) * 1.2;
          ctx.strokeStyle = it.color;
          ctx.shadowBlur = 18;
          ctx.shadowColor = it.color;
          for (const [w, a] of [[16, 0.5], [7, 1]]) {
            ctx.lineWidth = w * t;
            ctx.globalAlpha = a * t;
            ctx.beginPath();
            ctx.arc(-it.r * 0.4, 0, it.r, -1.3 + sweep, 0.9 + sweep);
            ctx.stroke();
          }
          break;
        }
        case 'beam': {
          const grow = Math.min(1, (it.max - it.life) / 5);
          const len = 900 * grow;
          const h = 70 * (t < 0.3 ? t / 0.3 : 1);
          ctx.translate(it.x, it.y);
          ctx.scale(it.dir, 1);
          const g = ctx.createLinearGradient(0, -h, 0, h);
          g.addColorStop(0, 'rgba(255,255,255,0)');
          g.addColorStop(0.3, it.color);
          g.addColorStop(0.5, '#ffffff');
          g.addColorStop(0.7, it.color);
          g.addColorStop(1, 'rgba(255,255,255,0)');
          ctx.fillStyle = g;
          ctx.fillRect(0, -h, len, h * 2);
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.arc(0, 0, h * 0.9, 0, Math.PI * 2);
          ctx.fill();
          break;
        }
        case 'pillar': {
          const w = 90 * Math.sin(t * Math.PI);
          const g = ctx.createLinearGradient(it.x - w, 0, it.x + w, 0);
          g.addColorStop(0, 'rgba(0,0,0,0)');
          g.addColorStop(0.5, it.color);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.fillRect(it.x - w, 0, w * 2, it.y + 20);
          ctx.fillStyle = 'rgba(255,255,255,0.8)';
          ctx.fillRect(it.x - w * 0.18, 0, w * 0.36, it.y + 20);
          break;
        }
        case 'charge': {
          ctx.fillStyle = it.color;
          ctx.shadowBlur = 30;
          ctx.shadowColor = it.color;
          ctx.beginPath();
          ctx.arc(it.x, it.y, 10 + (1 - t) * 26, 0, Math.PI * 2);
          ctx.fill();
          break;
        }
        case 'themed': {
          ctx.translate(it.x, it.y);
          ctx.rotate(it.rot);
          drawThemed(ctx, it.kind, it.r, it.color, it.token);
          break;
        }
        case 'frond': {
          // Burning palm frond: leaf shape trailing flames
          ctx.globalAlpha = Math.min(1, t * 3);
          ctx.translate(it.x, it.y);
          ctx.rotate(it.rot);
          const fl = ctx.createRadialGradient(0, 0, 4, 0, 0, 70);
          fl.addColorStop(0, 'rgba(254,240,138,0.9)');
          fl.addColorStop(0.4, 'rgba(249,115,22,0.7)');
          fl.addColorStop(1, 'rgba(239,68,68,0)');
          ctx.fillStyle = fl;
          ctx.beginPath();
          ctx.arc(0, 0, 70, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#3f2a14';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.moveTo(-60, 0);
          ctx.lineTo(60, 0);
          ctx.stroke();
          ctx.fillStyle = '#365314';
          for (let k = -50; k <= 50; k += 14) {
            ctx.beginPath();
            ctx.ellipse(k, -12, 6, 16, 0.5, 0, Math.PI * 2);
            ctx.ellipse(k, 12, 6, 16, -0.5, 0, Math.PI * 2);
            ctx.fill();
          }
          break;
        }
        case 'spear': {
          ctx.globalAlpha = Math.min(1, t * 3);
          ctx.translate(it.x, it.y);
          ctx.rotate(Math.atan2(it.vy, it.vx) - Math.PI / 2);
          ctx.fillStyle = '#7c2d12';
          ctx.fillRect(-3, -150, 6, 150);
          ctx.fillStyle = '#facc15';
          ctx.beginPath();
          ctx.moveTo(0, 22);
          ctx.lineTo(-9, 0);
          ctx.lineTo(9, 0);
          ctx.fill();
          ctx.fillStyle = '#dc2626';
          ctx.fillRect(-8, -150, 16, 14);
          break;
        }
        case 'girder': {
          ctx.globalAlpha = Math.min(1, t * 3);
          ctx.translate(it.x, it.y);
          ctx.rotate(it.rot);
          ctx.fillStyle = '#64748b';
          ctx.strokeStyle = '#0f172a';
          ctx.lineWidth = 4;
          ctx.fillRect(-150, -18, 300, 36);
          ctx.strokeRect(-150, -18, 300, 36);
          ctx.strokeStyle = '#fde68a';
          ctx.lineWidth = 3;
          ctx.beginPath();
          for (let i = -150; i < 150; i += 30) {
            ctx.moveTo(i, -18);
            ctx.lineTo(i + 30, 18);
          }
          ctx.stroke();
          break;
        }
        case 'shockwave': {
          const k = 1 - t;
          ctx.strokeStyle = it.color;
          ctx.lineWidth = 28 * t;
          ctx.beginPath();
          ctx.ellipse(it.x, it.y, it.r * k + 20, (it.r * k + 20) * 0.32, 0, 0, Math.PI * 2);
          ctx.stroke();
          break;
        }
        case 'rock': {
          ctx.globalAlpha = Math.min(1, t * 3);
          ctx.translate(it.x, it.y);
          ctx.rotate(it.rot);
          ctx.fillStyle = '#e7d8c9';
          ctx.strokeStyle = '#2b1a12';
          ctx.lineWidth = 3;
          ctx.beginPath();
          const r = it.r;
          ctx.moveTo(-r, -r * 0.3);
          ctx.lineTo(-r * 0.3, -r * 0.8);
          ctx.lineTo(r * 0.7, -r * 0.5);
          ctx.lineTo(r, r * 0.3);
          ctx.lineTo(r * 0.2, r * 0.8);
          ctx.lineTo(-r * 0.8, r * 0.5);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          break;
        }
        case 'bigslash': {
          ctx.translate(it.x, it.y);
          ctx.rotate(it.ang);
          const len = 1400;
          const w = 34 * t;
          ctx.shadowBlur = 30;
          ctx.shadowColor = it.color;
          ctx.fillStyle = it.color;
          ctx.beginPath();
          ctx.moveTo(-len / 2, 0);
          ctx.quadraticCurveTo(0, -w, len / 2, 0);
          ctx.quadraticCurveTo(0, w, -len / 2, 0);
          ctx.fill();
          ctx.fillStyle = '#ffffff';
          ctx.beginPath();
          ctx.moveTo(-len / 2, 0);
          ctx.quadraticCurveTo(0, -w * 0.35, len / 2, 0);
          ctx.quadraticCurveTo(0, w * 0.35, -len / 2, 0);
          ctx.fill();
          break;
        }
        case 'aura': {
          const flick = 0.75 + Math.sin(it.life * 0.9) * 0.25;
          const g = ctx.createRadialGradient(it.x, it.y - 90, 10, it.x, it.y - 90, 170 * flick);
          g.addColorStop(0, '#ffffff');
          g.addColorStop(0.25, it.color);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.globalAlpha = Math.min(1, t * 2) * 0.85;
          ctx.fillStyle = g;
          ctx.fillRect(it.x - 200, it.y - 300, 400, 340);
          // Rising flame tongues
          ctx.fillStyle = it.color;
          for (let i = 0; i < 7; i++) {
            const fx = it.x - 70 + i * 23;
            const fh = 90 + Math.sin(it.life * 0.6 + i * 1.7) * 50;
            ctx.beginPath();
            ctx.moveTo(fx - 12, it.y);
            ctx.quadraticCurveTo(fx, it.y - fh * 1.3, fx + 12, it.y);
            ctx.fill();
          }
          break;
        }
        case 'dust':
          ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
          ctx.beginPath();
          ctx.arc(it.x, it.y, it.r * (1.4 - t * 0.5), 0, Math.PI * 2);
          ctx.fill();
          break;
        default:
          break;
      }
      ctx.restore();
    }
    if (this.flash > 0) {
      ctx.save();
      ctx.globalAlpha = (this.flash / 6) * 0.55;
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(-400, -200, W + 800, H + 400);
      ctx.restore();
    }
  }
}

/** Comic-style shout text ("FIGHHHT!!") used for round calls and big moments. */
export function drawComicText(ctx, text, x, y, size, progress) {
  const pop = progress < 0.15 ? 0.6 + (progress / 0.15) * 0.55 : progress < 0.25 ? 1.15 - ((progress - 0.15) / 0.1) * 0.15 : 1;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.08);
  ctx.scale(pop, pop);
  ctx.font = `italic 900 ${size}px "Arial Black", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = size * 0.22;
  ctx.strokeStyle = '#1c0a00';
  ctx.strokeText(text, 0, 0);
  const g = ctx.createLinearGradient(0, -size / 2, 0, size / 2);
  g.addColorStop(0, '#fde047');
  g.addColorStop(0.55, '#f97316');
  g.addColorStop(1, '#dc2626');
  ctx.fillStyle = g;
  ctx.fillText(text, 0, 0);
  ctx.restore();
}
