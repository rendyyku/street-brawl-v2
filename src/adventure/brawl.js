/**
 * Side-scrolling beat 'em up engine for Adventure mode (60 fps, deterministic: seeded RNG, no DOM).
 * The hero reuses the fighting-game move data (auto-combo, launcher, air combo, specials, ULTI 1);
 * ULTI 2 becomes a screen-clear that hits every minion on screen. Minions use a small state machine.
 */
import { FIGHTER_STATS, GROUND, MAX_METER, ULTI1_COST, moveLength, movesFor, poseAt } from '../engine/data.js';

export const VIEW_W = 960;
const BUFFER = 6;

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return ((s >>> 0) % 100000) / 100000;
  };
}

function overlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

/** Minion archetypes: A = basic brawler, B = faster charger. Per-world tweaks come from the level. */
const MINION = {
  a: { hp: 110, speed: 2.2, reach: 78, windup: 22, active: 6, recover: 26, damage: 38, w: 60, h: 120 },
  b: { hp: 85, speed: 3.4, reach: 90, windup: 16, active: 8, recover: 30, damage: 30, w: 60, h: 110, lunge: 7 },
};

export class Brawl {
  /**
   * @param heroId fighter id
   * @param level  { length, waves: [{ at, spawns: [{ type, count }] }], minionPower }
   */
  constructor(heroId, level, seed = 7) {
    this.rand = rng(seed);
    this.level = level;
    this.events = [];
    this.frame = 0;
    this.camX = 0;
    this.lock = null; // { left, wave index, pending spawns }
    this.waveIndex = 0;
    this.minions = [];
    this.projectiles = [];
    this.pickups = [];
    this.hitstop = 0;
    this.coins = 0;
    this.kills = 0;
    this.state = 'play'; // play | cleared | dead
    this.nextId = 1;
    const stats = FIGHTER_STATS[heroId];
    this.hero = {
      id: heroId,
      stats,
      moves: movesFor(heroId),
      x: 160,
      y: GROUND,
      vx: 0,
      vy: 0,
      facing: 1,
      hp: stats.hp,
      maxHp: stats.hp,
      meter: 40,
      state: 'idle',
      stateFrame: 0,
      move: null,
      moveFrame: 0,
      hitList: new Set(),
      connected: false,
      stun: 0,
      invuln: 0,
      combo: 0,
      comboTimer: 0,
      buffer: {},
      prev: {},
      lastFwdTap: -99,
      dashTap: false,
      hidden: false,
    };
  }

  emit(type, data = {}) {
    this.events.push({ type, ...data });
  }

  consumeEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }

  // --- loop --------------------------------------------------------------------------

  step(input) {
    this.frame += 1;
    if (this.state !== 'play') return;
    const h = this.hero;
    this.readInput(h, input);
    if (this.hitstop > 0) {
      this.hitstop -= 1;
      return;
    }
    this.updateHero(h, input);
    for (const m of this.minions) this.updateMinion(m);
    this.updateProjectiles();
    this.resolveHeroHits();
    this.collectPickups();
    this.updateWaves();
    this.updateCamera();
    if (h.comboTimer > 0 && --h.comboTimer === 0) h.combo = 0;
    if (h.hp <= 0 && h.state !== 'ko') {
      h.state = 'ko';
      this.state = 'dead';
      this.emit('dead');
    }
  }

  readInput(h, input) {
    for (const b of ['l', 'h', 'k', 'sp', 'u1', 'u2']) if (input[b] && !h.prev[b]) h.buffer[b] = BUFFER;
    const fwd = h.facing === 1 ? 'right' : 'left';
    if (input[fwd] && !h.prev[fwd]) {
      h.dashTap = this.frame - h.lastFwdTap <= 12;
      h.lastFwdTap = this.frame;
    }
    h.prev = { ...input };
  }

  takePress(h) {
    for (const b of ['u2', 'u1', 'sp', 'h', 'k', 'l']) {
      if (h.buffer[b] > 0) {
        h.buffer[b] = 0;
        return b;
      }
    }
    return null;
  }

  resolveMove(h, btn, input, air) {
    const fwd = (h.facing === 1 && input.right) || (h.facing === -1 && input.left);
    if (air) return { l: 'airP', k: 'airK', h: 'smash' }[btn] || null;
    if (btn === 'u2') return h.meter >= MAX_METER ? 'u2' : h.meter >= ULTI1_COST ? 'u1' : null;
    if (btn === 'u1') return h.meter >= ULTI1_COST ? 'u1' : null;
    if (btn === 'sp') return fwd ? 'spF' : 'sp';
    if (btn === 'l') return input.down ? 'crLP' : 'lp';
    if (btn === 'h') return input.down ? 'launcher' : 'hp';
    if (btn === 'k') return input.down ? 'sweep' : fwd ? 'hk' : 'lk';
    return null;
  }

  // --- hero --------------------------------------------------------------------------

  setState(h, s) {
    h.state = s;
    h.stateFrame = 0;
  }

  updateHero(h, input) {
    h.stateFrame += 1;
    if (h.invuln > 0) h.invuln -= 1;
    for (const b in h.buffer) if (h.buffer[b] > 0) h.buffer[b] -= 1;
    const grounded = h.y >= GROUND - 0.5 && h.vy >= 0;
    const s = h.stats;

    if (h.state === 'attack') this.updateHeroAttack(h, input);
    else if (h.state === 'hitstun' || h.state === 'block') {
      if (--h.stun <= 0) this.setState(h, 'idle');
    } else if (h.state === 'knockdown') {
      if (h.stateFrame > 36) {
        this.setState(h, 'getup');
        h.invuln = 30;
      }
    } else if (h.state === 'getup') {
      if (h.stateFrame > 14) this.setState(h, 'idle');
    } else if (h.state === 'ult') {
      if (h.stateFrame === 40) this.screenClear(h);
      if (h.stateFrame > 70) {
        h.invuln = 20;
        this.setState(h, 'idle');
      }
    } else if (h.state === 'dash') {
      h.vx = h.facing * s.dash * (h.stateFrame < 10 ? 1 : 0.5);
      if (h.stateFrame > 16) this.setState(h, 'idle');
      else this.tryAttack(h, input, false);
    } else if (h.state === 'jump') {
      this.tryAttack(h, input, true);
    } else if (h.state !== 'air' && h.state !== 'ko') {
      // neutral
      if (input.left !== input.right && grounded) h.facing = input.right ? 1 : -1;
      if (!this.tryAttack(h, input, !grounded) && grounded) {
        if (h.dashTap) {
          h.dashTap = false;
          this.setState(h, 'dash');
          this.emit('dash', { x: h.x });
        } else if (input.up) {
          h.vy = s.jump;
          h.vx = input.right ? 4.6 : input.left ? -4.6 : 0;
          this.setState(h, 'jump');
          this.emit('jump', { x: h.x });
        } else if (input.down) {
          if (h.state !== 'crouch') this.setState(h, 'crouch');
          h.vx = 0;
        } else if (input.left || input.right) {
          if (h.state !== 'walk') this.setState(h, 'walk');
          h.vx = h.facing * s.walk * 1.15;
        } else if (h.state !== 'idle') this.setState(h, 'idle');
      }
    }

    // physics
    if (h.y < GROUND - 0.5 || h.vy < 0) {
      h.vy += h.state === 'air' ? 0.82 : s.gravity;
      h.y += h.vy;
      h.x += h.vx;
      if (h.y >= GROUND) {
        h.y = GROUND;
        h.vy = 0;
        if (h.state === 'air') this.setState(h, h.hp > 0 ? 'knockdown' : 'ko');
        else if (h.state === 'jump' || (h.state === 'attack' && h.moves[h.move]?.air)) {
          h.move = null;
          this.setState(h, 'idle');
        }
        this.emit('land', { x: h.x });
      }
    } else {
      h.x += h.vx;
      if (!['walk', 'dash'].includes(h.state) && !(h.state === 'attack' && h.moves[h.move]?.lunge)) h.vx *= 0.78;
    }
    const left = this.lock ? this.lock.left + 30 : this.camX + 30;
    const right = this.lock ? this.lock.left + VIEW_W - 30 : Math.min(this.level.length, this.camX + VIEW_W - 30);
    h.x = Math.max(left, Math.min(right, h.x));
  }

  tryAttack(h, input, air) {
    const btn = this.takePress(h);
    if (!btn) return false;
    const name = this.resolveMove(h, btn, input, air);
    if (!name) return false;
    if (name === 'u2') {
      h.meter -= MAX_METER;
      h.invuln = 999;
      h.vx = 0;
      this.setState(h, 'ult');
      this.emit('ult', { id: h.id, name: h.moves.u2.name });
      return true;
    }
    if (!h.moves[name]) return false;
    this.startMove(h, name);
    return true;
  }

  startMove(h, name) {
    const m = h.moves[name];
    if (m.cost) {
      if (h.meter < m.cost) return;
      h.meter -= m.cost;
      this.emit('rush', { name: m.name, id: h.id });
    }
    h.move = name;
    h.moveFrame = 0;
    h.hitList = new Set();
    h.connected = false;
    h.lastMulti = -99;
    h.multiCount = 0;
    if (m.invuln) h.invuln = Math.max(h.invuln, m.invuln);
    if (!m.air) h.vx *= 0.3;
    this.setState(h, 'attack');
    this.emit('move', { move: name, smear: m.smear || 0, id: h.id });
  }

  updateHeroAttack(h, input) {
    const m = h.moves[h.move];
    const t = ++h.moveFrame;
    if (m.lunge && t >= m.lunge.from && t <= m.lunge.to) h.vx = h.facing * m.lunge.vx;
    if (m.teleport && t === m.startup - 2) {
      // Blink to the nearest minion in front
      const target = this.minions.filter((x) => x.state !== 'dead').sort((a, b) => Math.abs(a.x - h.x) - Math.abs(b.x - h.x))[0];
      if (target) h.x = target.x - h.facing * 90;
      this.emit('fx', { fx: 'blink', x: h.x, y: h.y - 100 });
    }
    if (m.projectile && t === m.startup) {
      const p = m.projectile;
      this.projectiles.push({ kind: p.kind, x: h.x + h.facing * 70, y: h.y + p.y, vx: h.facing * p.speed, radius: p.radius, damage: p.damage, life: 90, hit: new Set() });
      this.emit('projectile', { kind: p.kind });
    }
    if (h.connected) {
      const btn = ['u2', 'u1', 'sp', 'h', 'k', 'l'].find((b) => h.buffer[b] > 0);
      if (btn) {
        const air = Boolean(m.air);
        const next = m.chain && btn === 'l' ? m.chain : this.resolveMove(h, btn, input, air);
        if (next && (next === m.chain || (m.cancel || []).includes(next))) {
          h.buffer[btn] = 0;
          if (next === 'u2' && h.meter >= MAX_METER) {
            h.meter -= MAX_METER;
            h.invuln = 999;
            this.setState(h, 'ult');
            this.emit('ult', { id: h.id, name: h.moves.u2.name });
            return;
          }
          if (next !== 'u2' && h.moves[next]) return this.startMove(h, next);
        }
      }
      if (m.jumpCancel && input.up) {
        h.vy = h.stats.jump * 1.05;
        h.vx = h.facing * 4;
        h.move = null;
        this.setState(h, 'jump');
        return;
      }
    }
    if (t >= moveLength(m)) {
      h.move = null;
      this.setState(h, m.air && h.y < GROUND ? 'jump' : 'idle');
    }
  }

  heroHitbox(h) {
    if (h.state !== 'attack') return null;
    const m = h.moves[h.move];
    if (!m.hitbox || h.moveFrame < m.startup || h.moveFrame >= m.startup + m.active) return null;
    const hb = m.hitbox;
    return { x: h.facing === 1 ? h.x + hb.x : h.x - hb.x - hb.w, y: h.y + hb.y, w: hb.w, h: hb.h };
  }

  minionBox(m) {
    const t = MINION[m.type];
    return { x: m.x - t.w / 2, y: m.y - t.h, w: t.w, h: t.h };
  }

  resolveHeroHits() {
    const h = this.hero;
    const hb = this.heroHitbox(h);
    if (!hb) return;
    const m = h.moves[h.move];
    const multi = m.multi && h.multiCount < m.multi.count && h.moveFrame - h.lastMulti >= m.multi.interval;
    let any = false;
    for (const mn of this.minions) {
      if (mn.state === 'dead' || mn.state === 'down') continue;
      if (h.hitList.has(mn.id) && !multi) continue;
      if (!overlap(hb, this.minionBox(mn))) continue;
      h.hitList.add(mn.id);
      const finisher = m.multi && h.multiCount === m.multi.count - 1;
      this.damageMinion(mn, Math.round(m.damage * h.stats.power * (finisher ? 2 : 1)), {
        launch: finisher ? m.finisher?.launch || [5, -12] : m.launch,
        knockdown: m.knockdown || finisher,
        dir: h.facing,
        big: (m.hitstop || 0) >= 8,
      });
      any = true;
    }
    if (any) {
      h.connected = true;
      if (m.multi) {
        h.multiCount += 1;
        h.lastMulti = h.moveFrame;
      }
      h.meter = Math.min(MAX_METER, h.meter + (m.meter || 5) * 0.6);
      this.hitstop = Math.max(this.hitstop, Math.min(6, m.hitstop || 4));
    }
  }

  damageMinion(mn, dmg, { launch, knockdown, dir, big }) {
    const h = this.hero;
    mn.hp -= dmg;
    h.combo = h.comboTimer > 0 ? h.combo + 1 : 1;
    h.comboTimer = 70;
    this.emit('hit', { x: mn.x, y: mn.y - 70, combo: h.combo, big, id: h.id });
    if (mn.hp <= 0 || launch || knockdown || mn.y < GROUND - 1) {
      const [lvx, lvy] = launch || [3.5, -8];
      mn.vx = dir * lvx;
      mn.vy = mn.y < GROUND - 1 && !launch ? -5 : lvy;
      mn.state = 'air';
    } else {
      mn.state = 'hurt';
      mn.stun = 18;
      mn.vx = dir * 3;
    }
    mn.stateFrame = 0;
  }

  screenClear(h) {
    let n = 0;
    for (const mn of this.minions) {
      if (mn.state === 'dead') continue;
      if (Math.abs(mn.x - (this.camX + VIEW_W / 2)) > VIEW_W / 2 + 40) continue;
      this.damageMinion(mn, 999, { launch: [mn.x >= h.x ? 9 : -9, -15], dir: 1, big: true });
      n += 1;
    }
    this.emit('screenclear', { id: h.id, count: n });
    this.hitstop = 10;
  }

  // --- minions -----------------------------------------------------------------------

  spawn(type, side) {
    const left = this.lock ? this.lock.left : this.camX;
    const x = side < 0 ? left - 40 : left + VIEW_W + 40;
    const t = MINION[type];
    const p = this.level.minionPower || 1;
    this.minions.push({ id: this.nextId++, type, x, y: GROUND, vx: 0, vy: 0, facing: side < 0 ? 1 : -1, hp: Math.round(t.hp * p), state: 'walk', stateFrame: 0, stun: 0, cd: 30 + Math.floor(this.rand() * 40) });
  }

  updateMinion(mn) {
    const t = MINION[mn.type];
    const h = this.hero;
    mn.stateFrame += 1;
    const dx = h.x - mn.x;
    const dist = Math.abs(dx);
    switch (mn.state) {
      case 'walk':
      case 'idle':
        mn.facing = dx >= 0 ? 1 : -1;
        if (mn.cd > 0) mn.cd -= 1;
        if (dist > t.reach) {
          mn.state = 'walk';
          mn.vx = mn.facing * t.speed;
        } else {
          mn.vx = 0;
          mn.state = 'idle';
          // Only a couple of minions attack at once so crowds stay fair
          const attacking = this.minions.filter((x) => x.state === 'windup' || x.state === 'attack').length;
          if (mn.cd <= 0 && attacking < 2 && h.state !== 'knockdown' && h.state !== 'getup') {
            mn.state = 'windup';
            mn.stateFrame = 0;
          }
        }
        break;
      case 'windup':
        mn.vx = 0;
        if (mn.stateFrame >= t.windup) {
          mn.state = 'attack';
          mn.stateFrame = 0;
          if (t.lunge) mn.vx = mn.facing * t.lunge;
        }
        break;
      case 'attack': {
        if (mn.stateFrame <= t.active) {
          const box = { x: mn.facing === 1 ? mn.x + 10 : mn.x - 10 - t.reach, y: mn.y - 100, w: t.reach, h: 80 };
          const hurt = { x: h.x - 34, y: h.y - 140, w: 68, h: 140 };
          if (!mn.connected && h.invuln <= 0 && !['knockdown', 'getup', 'ult', 'ko'].includes(h.state) && overlap(box, hurt)) {
            mn.connected = true;
            this.hitHero(mn, Math.round(t.damage * (this.level.minionPower || 1)));
          }
        } else {
          mn.vx *= 0.7;
          if (mn.stateFrame >= t.active + t.recover) {
            mn.state = 'idle';
            mn.connected = false;
            mn.cd = 50 + Math.floor(this.rand() * 50);
          }
        }
        break;
      }
      case 'hurt':
        mn.vx *= 0.8;
        if (--mn.stun <= 0) mn.state = mn.hp > 0 ? 'idle' : 'down';
        break;
      case 'down':
        if (mn.hp <= 0) {
          if (mn.stateFrame > 20) this.killMinion(mn);
        } else if (mn.stateFrame > 40) {
          mn.state = 'idle';
          mn.cd = 40;
        }
        break;
      default:
        break;
    }
    if (mn.state === 'air' || mn.y < GROUND - 0.5) {
      mn.vy += 0.85;
      mn.y += mn.vy;
      mn.x += mn.vx;
      if (mn.y >= GROUND) {
        mn.y = GROUND;
        mn.vy = 0;
        mn.vx = 0;
        mn.state = 'down';
        mn.stateFrame = 0;
        this.emit('land', { x: mn.x });
      }
    } else if (mn.state !== 'dead') {
      mn.x += mn.vx;
    }
  }

  hitHero(mn, dmg) {
    const h = this.hero;
    const back = (h.facing === 1 && h.prev.left) || (h.facing === -1 && h.prev.right);
    const facingMinion = (mn.x - h.x) * h.facing > 0;
    if (back && facingMinion && ['idle', 'walk', 'crouch', 'block'].includes(h.state)) {
      h.hp = Math.max(1, h.hp - Math.round(dmg * 0.1));
      this.setState(h, 'block');
      h.stun = 12;
      h.vx = -h.facing * 3;
      this.emit('block', { x: h.x + h.facing * 30, y: h.y - 100 });
      return;
    }
    h.hp = Math.max(0, h.hp - dmg);
    h.meter = Math.min(MAX_METER, h.meter + 6);
    h.move = null;
    h.combo = 0;
    this.emit('hurt', { x: h.x, y: h.y - 100 });
    if (dmg >= 45 || h.hp <= 0) {
      h.vx = mn.facing * 5;
      h.vy = -9;
      this.setState(h, 'air');
    } else {
      this.setState(h, 'hitstun');
      h.stun = 16;
      h.vx = mn.facing * 4;
    }
  }

  killMinion(mn) {
    mn.state = 'dead';
    this.kills += 1;
    this.emit('kill', { x: mn.x, y: mn.y - 60, type: mn.type });
    // Every kill drops coins; every 4th drops food (heal)
    this.pickups.push({ kind: 'coin', x: mn.x, y: GROUND - 20, value: 10 });
    if (this.kills % 4 === 0) this.pickups.push({ kind: 'food', x: mn.x + 30, y: GROUND - 20, value: 180 });
  }

  updateProjectiles() {
    for (const p of this.projectiles) {
      p.x += p.vx;
      p.life -= 1;
      for (const mn of this.minions) {
        if (mn.state === 'dead' || mn.state === 'down' || p.hit.has(mn.id)) continue;
        if (overlap({ x: p.x - p.radius, y: p.y - p.radius, w: p.radius * 2, h: p.radius * 2 }, this.minionBox(mn))) {
          p.hit.add(mn.id);
          this.damageMinion(mn, Math.round(p.damage * this.hero.stats.power), { dir: Math.sign(p.vx), big: false });
          this.emit('projectile_hit', { x: p.x, y: p.y, kind: p.kind });
          if (p.hit.size >= 2) p.life = 0; // pierces one minion
        }
      }
    }
    this.projectiles = this.projectiles.filter((p) => p.life > 0);
  }

  collectPickups() {
    const h = this.hero;
    for (const p of this.pickups) {
      if (p.taken || Math.abs(p.x - h.x) > 46 || h.y < GROUND - 60) continue;
      p.taken = true;
      if (p.kind === 'coin') this.coins += p.value;
      else h.hp = Math.min(h.maxHp, h.hp + p.value);
      this.emit('pickup', { kind: p.kind, x: p.x, y: p.y });
    }
    this.pickups = this.pickups.filter((p) => !p.taken);
  }

  // --- waves / camera ----------------------------------------------------------------

  updateWaves() {
    const h = this.hero;
    const waves = this.level.waves;
    if (!this.lock && this.waveIndex < waves.length && h.x >= waves[this.waveIndex].at) {
      const w = waves[this.waveIndex];
      const queue = [];
      for (const s of w.spawns) for (let i = 0; i < s.count; i++) queue.push(s.type);
      this.lock = { left: Math.max(0, w.at - VIEW_W / 2), queue, timer: 0 };
      this.emit('wave', { index: this.waveIndex, total: waves.length });
    }
    if (this.lock) {
      const L = this.lock;
      const alive = this.minions.filter((m) => m.state !== 'dead').length;
      if (L.queue.length && --L.timer <= 0 && alive < 4) {
        this.spawn(L.queue.shift(), this.rand() < 0.5 ? -1 : 1);
        L.timer = 40 + Math.floor(this.rand() * 30);
      }
      if (!L.queue.length && alive === 0) {
        this.lock = null;
        this.waveIndex += 1;
        this.minions = [];
        this.emit(this.waveIndex >= waves.length ? 'stageclear' : 'go');
      }
    }
    if (!this.lock && this.waveIndex >= waves.length && h.x >= this.level.length - 120) {
      this.state = 'cleared';
      this.emit('cleared', { coins: this.coins, kills: this.kills });
    }
  }

  updateCamera() {
    if (this.lock) {
      this.camX += (this.lock.left - this.camX) * 0.15;
      return;
    }
    const target = Math.max(0, Math.min(this.level.length - VIEW_W, this.hero.x - VIEW_W * 0.4));
    if (target > this.camX) this.camX += (target - this.camX) * 0.12; // the screen never scrolls back
  }

  heroPose() {
    const h = this.hero;
    switch (h.state) {
      case 'attack':
        return poseAt(h.moves[h.move], h.moveFrame);
      case 'ult':
        return h.stateFrame < 40 ? 'powerup' : 'blast';
      case 'walk':
        return Math.floor(h.stateFrame / 9) % 2 ? 'walk2' : 'walk1';
      case 'crouch':
        return 'crouch';
      case 'jump':
        return 'jump';
      case 'dash':
        return 'dash';
      case 'block':
        return 'block';
      case 'hitstun':
        return 'hurt';
      case 'air':
        return h.vy < 0 ? 'airHurt' : 'tumble';
      case 'knockdown':
      case 'ko':
        return 'ko';
      case 'getup':
        return 'getup';
      default:
        return Math.floor(h.stateFrame / 20) % 2 ? 'idle2' : 'idle1';
    }
  }

  /** Minion sheet cell: rows 0-1 = type A, rows 2-3 = type B. */
  minionCell(mn) {
    const base = mn.type === 'a' ? 0 : 8;
    switch (mn.state) {
      case 'walk':
        return base + (Math.floor(mn.stateFrame / 10) % 2 ? 1 : 2);
      case 'windup':
        return base + 3;
      case 'attack':
        return base + 4;
      case 'hurt':
        return base + 5;
      case 'air':
      case 'down':
        return mn.hp <= 0 && mn.state === 'down' ? base + 7 : base + 6;
      default:
        return base;
    }
  }
}
