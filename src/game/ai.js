import { MAX_METER, ULTI1_COST } from '../engine/data.js';
import { emptyInput } from '../engine/engine.js';

const LEVELS = {
  easy: { react: 0.05, block: 0.25, aggro: 0.45, combo: 0.5 },
  normal: { react: 0.11, block: 0.5, aggro: 0.65, combo: 0.8 },
  hard: { react: 0.2, block: 0.78, aggro: 0.85, combo: 1 },
};

/**
 * Simple arcade AI: walks in, mashes the auto-combo (which ends in a launcher), chases with an
 * air combo, uses each fighter's specials at range and spends meter on ULTI 1 / ULTI 2.
 * Button presses alternate on/off frames so the engine sees fresh presses.
 */
export class FighterAI {
  constructor(level = 'normal') {
    this.setLevel(level);
    this.plan = 'neutral';
    this.timer = 0;
    this.flip = false;
    this.blockFor = 0;
  }

  setLevel(level) {
    this.cfg = LEVELS[level] || LEVELS.normal;
  }

  compute(engine, slot) {
    const inp = emptyInput();
    if (engine.phase !== 'fight' || engine.freezeFor >= 0) return inp;
    const me = engine.fighters[slot];
    const op = engine.fighters[1 - slot];
    const dist = Math.abs(op.x - me.x);
    const toward = op.x >= me.x ? 'right' : 'left';
    const away = toward === 'right' ? 'left' : 'right';
    this.flip = !this.flip;
    const press = (k) => {
      if (this.flip) inp[k] = true;
    };

    // Air combo chase
    if (me.state === 'jump' || (me.state === 'attack' && me.moves[me.move]?.air)) {
      if (op.state === 'air' && Math.abs(op.y - me.y) < 140) press(['l', 'k', 'h'][Math.floor(engine.frame / 6) % 3]);
      return inp;
    }
    // Keep a successful combo going
    if (me.state === 'attack') {
      if (me.connected && Math.random() < this.cfg.combo) press('l');
      if (me.move === 'launcher' && me.connected && op.state === 'air') inp.up = true;
      return inp;
    }
    // Defend
    if (this.blockFor > 0) {
      this.blockFor -= 1;
      inp[away] = true;
      if (op.state === 'attack' && op.moves[op.move]?.level === 'low') inp.down = true;
      return inp;
    }
    const threat = (op.state === 'attack' && dist < 190) || engine.projectiles.some((p) => p.owner !== slot && Math.abs(p.x - me.x) < 200);
    if (threat && Math.random() < this.cfg.block * 0.3) {
      this.blockFor = 16;
      inp[away] = true;
      return inp;
    }
    if (!['idle', 'walk', 'back', 'crouch', 'dash'].includes(me.state)) return inp;

    // Meter
    if (me.meter >= MAX_METER && dist < 420 && Math.random() < this.cfg.react * 0.6) {
      press('u2');
      return inp;
    }
    if (me.meter >= ULTI1_COST && me.meter < MAX_METER - 10 && dist < 200 && Math.random() < this.cfg.react * 0.4) {
      press('u1');
      return inp;
    }
    // Close range: start the auto-combo (or a low / launcher mix-up)
    if (dist < 120 && Math.random() < this.cfg.react) {
      const r = Math.random();
      if (r < 0.6) press('l');
      else if (r < 0.8) {
        inp.down = true;
        press('k');
      } else {
        inp.down = true;
        press('h');
      }
      return inp;
    }
    // Mid / long range specials
    if (dist > 220 && Math.random() < this.cfg.react * 0.25) {
      press('sp');
      return inp;
    }
    if (dist > 160 && dist < 320 && Math.random() < this.cfg.react * 0.15) {
      inp[toward] = true;
      press('sp');
      return inp;
    }
    // Movement
    this.timer -= 1;
    if (this.timer <= 0) {
      this.timer = 14 + Math.floor(Math.random() * 26);
      const r = Math.random();
      this.plan = dist > 140 ? (r < this.cfg.aggro ? 'in' : r < 0.85 ? 'wait' : 'jump') : r < 0.25 ? 'out' : 'in';
      if (this.plan === 'in' && dist > 300 && Math.random() < 0.35) this.plan = 'dash';
    }
    if (this.plan === 'in') inp[toward] = true;
    else if (this.plan === 'out') inp[away] = true;
    else if (this.plan === 'jump') {
      inp.up = true;
      inp[toward] = true;
      this.plan = 'in';
    } else if (this.plan === 'dash') {
      // Double tap: release on even frames, press on odd ones
      inp[toward] = engine.frame % 4 < 2;
      if (engine.frame % 8 === 7) this.plan = 'in';
    }
    return inp;
  }
}
