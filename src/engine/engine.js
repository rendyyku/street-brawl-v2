import {
  FIGHTER_STATS,
  GROUND,
  MAX_JUGGLE,
  MAX_METER,
  ROUND_TIME,
  ROUNDS_TO_WIN,
  STAGE_LEFT,
  STAGE_RIGHT,
  TICK,
  ULTI1_COST,
  moveLength,
  movesFor,
  poseAt,
} from './data.js';

export const BUTTONS = ['l', 'h', 'k', 'sp', 'u1', 'u2'];

export function emptyInput() {
  return { left: false, right: false, up: false, down: false, l: false, h: false, k: false, sp: false, u1: false, u2: false };
}

const BUFFER_FRAMES = 6;
const DASH_WINDOW = 12;

function overlap(a, b) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function makeFighter(slot, id) {
  const stats = FIGHTER_STATS[id] || FIGHTER_STATS.rendy;
  return {
    slot,
    id,
    stats,
    moves: movesFor(id),
    x: slot === 0 ? 300 : 660,
    y: GROUND,
    vx: 0,
    vy: 0,
    facing: slot === 0 ? 1 : -1,
    hp: stats.hp,
    maxHp: stats.hp,
    trailHp: stats.hp,
    meter: 0,
    roundsWon: 0,
    state: 'idle',
    stateFrame: 0,
    move: null,
    moveFrame: 0,
    connected: false,
    hitsDone: 0,
    lastHitFrame: -99,
    stun: 0,
    juggle: 0,
    bounce: false,
    combo: 0,
    invuln: 0,
    armor: 0,
    prev: emptyInput(),
    buffer: {},
    lastForwardTap: -99,
    lastBackTap: -99,
    hidden: false,
    strip: false,
    stripFrame: 0,
    ult: null,
  };
}

export class Engine {
  constructor(p1Id, p2Id) {
    this.ids = [p1Id, p2Id];
    this.fighters = [makeFighter(0, p1Id), makeFighter(1, p2Id)];
    this.projectiles = [];
    this.events = [];
    this.frame = 0;
    this.round = 1;
    this.timer = ROUND_TIME * TICK;
    this.phase = 'intro';
    this.phaseFrame = 0;
    this.hitstop = 0;
    this.slowmo = 0;
    this.freezeFor = -1; // slot whose ultimate freezes the other fighter
    this.winner = -1;
    this.nextProjectileId = 1;
    this.emit('round', { round: 1 });
  }

  emit(type, data = {}) {
    this.events.push({ type, frame: this.frame, ...data });
  }

  consumeEvents() {
    const e = this.events;
    this.events = [];
    return e;
  }

  // --- rollback netcode: snapshots ---------------------------------------------------------

  /** Deep copy of the whole simulation (minus shared frame data), for rollback. */
  save() {
    const { fighters, events, ...rest } = this;
    return structuredClone({ ...rest, fighters: fighters.map(({ stats, moves, ...f }) => f) });
  }

  load(snapshot) {
    const s = structuredClone(snapshot);
    // Fields created later in a match (e.g. roundWinner) must not leak back from the future
    for (const k of Object.keys(this)) if (!(k in s)) delete this[k];
    Object.assign(this, s);
    this.events = [];
    this.fighters = s.fighters.map((f) => ({ ...f, stats: FIGHTER_STATS[f.id] || FIGHTER_STATS.rendy, moves: movesFor(f.id) }));
  }

  /** Short hash of a snapshot; both peers compare these to detect desyncs. */
  static checksum(snapshot) {
    const str = JSON.stringify(snapshot);
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) h = Math.imul(h ^ str.charCodeAt(i), 16777619);
    return (h >>> 0).toString(36);
  }

  // --- main loop -------------------------------------------------------------------

  step(in1 = emptyInput(), in2 = emptyInput()) {
    this.frame += 1;
    const inputs = [in1, in2];
    for (const f of this.fighters) {
      if (f.trailHp > f.hp) f.trailHp = Math.max(f.hp, f.trailHp - 5);
      else f.trailHp = f.hp;
    }

    if (this.slowmo > 0) {
      this.slowmo -= 1;
      if (this.slowmo % 2 === 1) return;
    }

    if (this.hitstop > 0) {
      this.hitstop -= 1;
      for (let i = 0; i < 2; i++) this.readButtons(this.fighters[i], inputs[i]);
      return;
    }

    if (this.phase === 'intro') {
      this.phaseFrame += 1;
      if (this.phaseFrame === 60) this.emit('fight');
      if (this.phaseFrame >= 90) {
        this.phase = 'fight';
        this.phaseFrame = 0;
      }
      for (const f of this.fighters) f.stateFrame += 1;
      return;
    }

    if (this.phase === 'ko' || this.phase === 'over') {
      this.phaseFrame += 1;
      for (const f of this.fighters) this.physics(f);
      if (this.phase === 'ko' && this.phaseFrame >= 170) this.endRound();
      return;
    }

    // fight
    if (this.freezeFor < 0 && this.timer > 0) {
      this.timer -= 1;
      if (this.timer === 0) return this.timeOver();
    }

    for (let i = 0; i < 2; i++) {
      const f = this.fighters[i];
      if (this.freezeFor >= 0 && this.freezeFor !== i) continue;
      this.updateFighter(f, this.fighters[1 - i], inputs[i]);
    }
    if (this.freezeFor < 0) {
      this.separate();
      this.updateProjectiles();
      this.resolveHits(inputs);
    }
    this.checkKO();
  }

  // --- input -----------------------------------------------------------------------

  readButtons(f, input) {
    for (const b of BUTTONS) {
      if (input[b] && !f.prev[b]) f.buffer[b] = BUFFER_FRAMES;
    }
    const fwd = f.facing === 1 ? 'right' : 'left';
    const back = f.facing === 1 ? 'left' : 'right';
    if (input[fwd] && !f.prev[fwd]) {
      f.dashTap = this.frame - f.lastForwardTap <= DASH_WINDOW ? 'f' : null;
      f.lastForwardTap = this.frame;
    }
    if (input[back] && !f.prev[back]) {
      f.dashTap = this.frame - f.lastBackTap <= DASH_WINDOW ? 'b' : f.dashTap;
      f.lastBackTap = this.frame;
    }
    f.prev = { ...input };
  }

  takePress(f) {
    for (const b of ['u2', 'u1', 'sp', 'h', 'k', 'l']) {
      if (f.buffer[b] > 0) {
        f.buffer[b] = 0;
        return b;
      }
    }
    return null;
  }

  tickBuffer(f) {
    for (const b of BUTTONS) if (f.buffer[b] > 0) f.buffer[b] -= 1;
  }

  dirs(f, input) {
    return {
      forward: (f.facing === 1 && input.right) || (f.facing === -1 && input.left),
      back: (f.facing === 1 && input.left) || (f.facing === -1 && input.right),
      up: input.up,
      down: input.down,
    };
  }

  /** Button + direction -> move name for the fighter's current situation. */
  resolveMove(f, btn, d, air) {
    if (air) return { l: 'airP', k: 'airK', h: 'smash' }[btn] || null;
    if (btn === 'u2') return f.meter >= MAX_METER ? 'u2' : f.meter >= ULTI1_COST ? 'u1' : null;
    if (btn === 'u1') return f.meter >= ULTI1_COST ? 'u1' : null;
    if (btn === 'sp') return d.forward ? 'spF' : 'sp';
    if (btn === 'l') return d.down ? 'crLP' : 'lp';
    if (btn === 'h') return d.down ? 'launcher' : 'hp';
    if (btn === 'k') return d.down ? 'sweep' : d.forward ? 'hk' : 'lk';
    return null;
  }

  // --- fighter update --------------------------------------------------------------

  setState(f, state) {
    f.state = state;
    f.stateFrame = 0;
  }

  updateFighter(f, opp, input) {
    this.readButtons(f, input);
    f.stateFrame += 1;
    if (f.invuln > 0) f.invuln -= 1;
    const d = this.dirs(f, input);
    const grounded = f.y >= GROUND - 0.5 && f.vy >= 0;

    switch (f.state) {
      case 'ult':
        this.updateUltimate(f, opp);
        break;
      case 'attack':
        this.updateAttack(f, opp, input, d);
        break;
      case 'hitstun':
      case 'block':
        f.stun -= 1;
        if (f.stun <= 0) this.setState(f, 'idle');
        break;
      case 'air':
        // juggle state: landing handled in physics()
        break;
      case 'knockdown':
        if (f.stateFrame > 40) {
          this.setState(f, 'getup');
          f.invuln = 18;
        }
        break;
      case 'getup':
        if (f.stateFrame > 14) this.setState(f, 'idle');
        break;
      case 'dash':
        f.vx = f.facing * f.stats.dash * (f.stateFrame < 10 ? 1 : 0.5);
        if (f.stateFrame > 16) this.setState(f, 'idle');
        else this.tryAttack(f, opp, input, d, false);
        break;
      case 'backdash':
        if (f.stateFrame === 1) {
          f.vx = -f.facing * f.stats.dash * 0.75;
          f.vy = -6;
          f.invuln = 8;
        }
        if (f.stateFrame > 6 && f.y >= GROUND) this.setState(f, 'idle');
        break;
      case 'jump':
        this.tryAttack(f, opp, input, d, true);
        break;
      case 'victim':
      case 'ko':
      case 'win':
        break;
      default:
        this.updateNeutral(f, opp, input, d, grounded);
    }
    this.tickBuffer(f);
    this.physics(f);
  }

  updateNeutral(f, opp, input, d, grounded) {
    if (grounded) f.facing = opp.x >= f.x ? 1 : -1;
    const dd = this.dirs(f, input);
    if (this.tryAttack(f, opp, input, dd, !grounded)) return;
    if (!grounded) return;
    if (f.dashTap === 'f') {
      f.dashTap = null;
      this.setState(f, 'dash');
      this.emit('dash', { slot: f.slot, x: f.x });
      return;
    }
    if (f.dashTap === 'b') {
      f.dashTap = null;
      this.setState(f, 'backdash');
      return;
    }
    if (dd.up) {
      f.vy = f.stats.jump;
      f.vx = dd.forward ? f.facing * 4.6 : dd.back ? -f.facing * 3.8 : 0;
      this.setState(f, 'jump');
      this.emit('jump', { slot: f.slot, x: f.x });
      return;
    }
    if (dd.down) {
      if (f.state !== 'crouch') this.setState(f, 'crouch');
      f.vx *= 0.6;
      return;
    }
    if (dd.forward) {
      if (f.state !== 'walk') this.setState(f, 'walk');
      f.vx = f.facing * f.stats.walk;
      return;
    }
    if (dd.back) {
      if (f.state !== 'back') this.setState(f, 'back');
      f.vx = -f.facing * f.stats.back;
      return;
    }
    if (f.state !== 'idle') this.setState(f, 'idle');
  }

  tryAttack(f, opp, input, d, air) {
    const btn = this.takePress(f);
    if (!btn) return false;
    const name = this.resolveMove(f, btn, d, air);
    if (!name || !f.moves[name]) return false;
    this.startMove(f, name, opp);
    return true;
  }

  startMove(f, name, opp) {
    const m = f.moves[name];
    if (name === 'u2') return this.startUltimate(f, opp);
    if (m.cost) {
      if (f.meter < m.cost) return;
      f.meter -= m.cost;
      this.emit('rush', { slot: f.slot, name: m.name, id: f.id });
    }
    f.move = name;
    f.moveFrame = 0;
    f.connected = false;
    f.hitsDone = 0;
    f.lastHitFrame = -99;
    f.armor = m.armor || 0;
    if (m.invuln) f.invuln = Math.max(f.invuln, m.invuln);
    if (!m.air) f.vx *= 0.3;
    this.setState(f, 'attack');
    if (m.teleport && opp) {
      // Blink: vanish now, reappear in front of the opponent when the hitbox comes out
      f.hidden = true;
      this.emit('fx', { fx: 'blink', x: f.x, y: f.y - 100, slot: f.slot });
    }
    this.emit('move', { slot: f.slot, move: name, smear: m.smear || 0, special: Boolean(m.name), label: m.name || null });
  }

  updateAttack(f, opp, input, d) {
    const m = f.moves[f.move];
    f.moveFrame += 1;
    const t = f.moveFrame;

    if (m.lunge && t >= m.lunge.from && t <= m.lunge.to) {
      f.vx = f.facing * m.lunge.vx * (m.multi && f.hitsDone > 0 ? 0.2 : 1);
    }
    if (m.teleport && t === m.startup - 2) {
      f.hidden = false;
      f.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, opp.x - f.facing * 95));
      this.emit('fx', { fx: 'blink', x: f.x, y: f.y - 100, slot: f.slot });
    }
    if (m.projectile && t === m.startup) this.spawnProjectile(f, m);

    // Auto-combo chain / cancels once the move connected (hit or block)
    if (f.connected) {
      const btn = this.peekPress(f);
      if (btn) {
        // Auto-combo: L (or the move's own button) always continues the chain, MUGEN-style
        const sameChain = m.chain && (btn === 'l' || this.buttonFor(f.move) === btn);
        const next = sameChain ? m.chain : this.resolveMove(f, btn, d, Boolean(m.air));
        if (next && (sameChain || (m.cancel || []).includes(next)) && f.moves[next]) {
          f.buffer[btn] = 0;
          if (next === 'u2' && f.meter >= MAX_METER) return this.startUltimate(f, opp);
          if (next !== 'u2') return this.startMove(f, next, opp);
        }
      }
      if (m.jumpCancel && d.up && f.hitOnHit) {
        f.vy = f.stats.jump * 1.08;
        f.vx = f.facing * 4;
        this.setState(f, 'jump');
        f.move = null;
        this.emit('jump', { slot: f.slot, x: f.x, chase: true });
        return;
      }
    }

    if (t >= moveLength(m)) {
      f.move = null;
      f.hidden = false;
      if (m.air) this.setState(f, f.y < GROUND ? 'jump' : 'idle');
      else this.setState(f, 'idle');
    }
  }

  peekPress(f) {
    for (const b of ['u2', 'u1', 'sp', 'h', 'k', 'l']) if (f.buffer[b] > 0) return b;
    return null;
  }

  buttonFor(move) {
    return { lp: 'l', crLP: 'l', airP: 'l', hp: 'h', launcher: 'h', smash: 'h', lk: 'k', hk: 'k', sweep: 'k', airK: 'k' }[move] || null;
  }

  physics(f) {
    const airborne = f.y < GROUND - 0.5 || f.vy < 0;
    if (airborne) {
      f.vy += f.state === 'air' ? 0.82 : f.stats.gravity;
      f.y += f.vy;
      f.x += f.vx;
      if (f.y >= GROUND) {
        f.y = GROUND;
        this.land(f);
      }
    } else {
      f.x += f.vx;
      if (!['walk', 'back', 'dash'].includes(f.state) && !(f.state === 'attack' && f.moves[f.move]?.lunge)) f.vx *= 0.78;
    }
    f.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, f.x));
  }

  land(f) {
    const wasVy = f.vy;
    f.vy = 0;
    if (f.state === 'air') {
      if (f.bounce) {
        f.bounce = false;
        f.vy = -11;
        f.y = GROUND - 1;
        this.emit('bounce', { slot: f.slot, x: f.x, y: GROUND });
        return;
      }
      f.vx = 0;
      this.setState(f, f.hp <= 0 ? 'ko' : 'knockdown');
      this.emit('land', { slot: f.slot, x: f.x, heavy: true });
      return;
    }
    if (f.state === 'jump' || (f.state === 'attack' && f.moves[f.move]?.air)) {
      f.move = null;
      f.vx *= 0.3;
      this.setState(f, 'idle');
      this.emit('land', { slot: f.slot, x: f.x, heavy: wasVy > 14 });
    }
  }

  separate() {
    const [a, b] = this.fighters;
    if (a.hidden || b.hidden || a.state === 'knockdown' || b.state === 'knockdown') return;
    const dx = b.x - a.x;
    const min = 60;
    if (Math.abs(dx) < min && Math.abs(a.y - b.y) < 100) {
      const push = (min - Math.abs(dx)) / 2;
      const dir = dx >= 0 ? 1 : -1;
      a.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, a.x - dir * push));
      b.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, b.x + dir * push));
    }
  }

  // --- hits ------------------------------------------------------------------------

  hurtbox(f) {
    if (f.hidden || f.state === 'knockdown' || f.state === 'getup' || f.state === 'ko') return null;
    const crouch = f.state === 'crouch' || (f.state === 'attack' && f.moves[f.move]?.crouch);
    const h = crouch ? 100 : f.state === 'air' ? 110 : 150;
    return { x: f.x - 36, y: f.y - h, w: 72, h };
  }

  hitbox(f) {
    if (f.state !== 'attack' || f.hidden) return null;
    const m = f.moves[f.move];
    if (!m.hitbox) return null;
    if (f.moveFrame < m.startup || f.moveFrame >= m.startup + m.active) return null;
    const hb = m.hitbox;
    return { x: f.facing === 1 ? f.x + hb.x : f.x - hb.x - hb.w, y: f.y + hb.y, w: hb.w, h: hb.h };
  }

  canBlock(def, inp, level) {
    if (def.state === 'attack' || def.state === 'hitstun' || def.state === 'air' || def.y < GROUND - 1) {
      return def.state === 'block';
    }
    if (!['idle', 'walk', 'back', 'crouch', 'block'].includes(def.state)) return false;
    const back = (def.facing === 1 && inp.left) || (def.facing === -1 && inp.right);
    if (!back) return false;
    if (level === 'low' && !inp.down) return false;
    if (level === 'high' && inp.down) return false;
    return true;
  }

  resolveHits(inputs) {
    const pending = [];
    for (let i = 0; i < 2; i++) {
      const atk = this.fighters[i];
      const def = this.fighters[1 - i];
      const hb = this.hitbox(atk);
      if (!hb) continue;
      const m = atk.moves[atk.move];
      const multi = m.multi;
      const again = multi && atk.hitsDone < multi.count && atk.moveFrame - atk.lastHitFrame >= multi.interval;
      if (atk.connected && !again) continue;
      const hurt = this.hurtbox(def);
      if (!hurt || def.invuln > 0 || !overlap(hb, hurt)) continue;
      const finisher = multi && atk.hitsDone === multi.count - 1;
      pending.push({ atk, def, m, finisher, inp: inputs[1 - i], x: (Math.max(hb.x, hurt.x) + Math.min(hb.x + hb.w, hurt.x + hurt.w)) / 2, y: (Math.max(hb.y, hurt.y) + Math.min(hb.y + hb.h, hurt.y + hurt.h)) / 2 });
    }
    for (const p of pending) {
      const spec = { ...p.m };
      if (p.finisher && p.m.finisher) Object.assign(spec, p.m.finisher, { knockdown: true, hitstop: 10, damage: p.m.damage * 2 });
      this.applyHit(p.atk, p.def, p.inp, spec, p.x, p.y);
      p.atk.connected = true;
      p.atk.hitsDone += 1;
      p.atk.lastHitFrame = p.atk.moveFrame;
    }
  }

  applyHit(atk, def, inp, m, x, y, { projectile = false } = {}) {
    if (this.canBlock(def, inp, m.level || 'mid')) {
      const chip = Math.round((m.damage || 0) * 0.12);
      def.hp = Math.max(1, def.hp - chip);
      this.setState(def, 'block');
      def.stun = m.blockstun || 10;
      def.vx = -def.facing * (m.pushback || 6) * 0.6;
      atk.meter = Math.min(MAX_METER, atk.meter + (m.meter || 4) * 0.5);
      def.meter = Math.min(MAX_METER, def.meter + 3);
      atk.hitOnHit = false;
      this.hitstop = Math.max(this.hitstop, Math.max(3, Math.floor((m.hitstop || 5) * 0.7)));
      this.emit('block', { x, y, slot: def.slot });
      return 'block';
    }
    if (def.armor > 0 && !projectile) {
      def.armor -= 1;
      def.hp = Math.max(0, def.hp - Math.round((m.damage || 0) * 0.5));
      this.emit('armor', { x, y, slot: def.slot });
      this.hitstop = Math.max(this.hitstop, 5);
      return 'armor';
    }

    const comboing = ['hitstun', 'air', 'victim'].includes(def.state);
    atk.combo = comboing ? atk.combo + 1 : 1;
    def.combo = 0;
    const scale = Math.max(0.35, 1 - (atk.combo - 1) * 0.07);
    const dmg = Math.max(6, Math.round((m.damage || 0) * scale * atk.stats.power));
    def.hp = Math.max(0, def.hp - dmg);
    atk.meter = Math.min(MAX_METER, atk.meter + (m.meter || 5));
    def.meter = Math.min(MAX_METER, def.meter + dmg * 0.06);
    atk.hitOnHit = true;
    this.hitstop = Math.max(this.hitstop, m.hitstop || 5);
    const dir = atk.x <= def.x ? 1 : -1;
    def.move = null;
    def.hidden = false;

    const airborne = def.y < GROUND - 1 || def.state === 'air';
    if (m.launch || airborne || m.knockdown || def.hp <= 0) {
      def.juggle += 1;
      let [lvx, lvy] = m.launch || [2.5, -6];
      if (m.knockdown && !m.launch) [lvx, lvy] = [3.5, -8];
      if (def.juggle > MAX_JUGGLE && lvy < 0) lvy = 2; // juggle limit: drop them
      def.vx = dir * lvx;
      def.vy = lvy;
      if (def.y >= GROUND - 0.5 && lvy >= 0) def.y = GROUND - 2;
      def.bounce = Boolean(m.groundBounce) && !def.bounced;
      if (m.groundBounce) def.bounced = true;
      this.setState(def, 'air');
    } else {
      this.setState(def, 'hitstun');
      def.stun = m.hitstun || 15;
      def.vx = dir * (m.pushback || 6) * 0.7;
    }
    this.emit('hit', { x, y, slot: def.slot, atk: atk.slot, damage: dmg, combo: atk.combo, big: (m.hitstop || 0) >= 8 || dmg >= 70, fx: m.fx || null, id: atk.id });
    return 'hit';
  }

  spawnProjectile(f, m) {
    const p = m.projectile;
    this.projectiles.push({
      id: this.nextProjectileId++,
      owner: f.slot,
      kind: p.kind,
      x: f.x + f.facing * 70,
      y: f.y + p.y,
      vx: f.facing * p.speed,
      radius: p.radius,
      spec: { damage: p.damage, hitstun: p.hitstun, blockstun: p.blockstun, pushback: p.pushback, hitstop: 6, level: 'mid', meter: 6 },
      life: 120,
    });
    this.emit('projectile', { slot: f.slot, kind: p.kind });
  }

  updateProjectiles() {
    for (const p of this.projectiles) {
      p.x += p.vx;
      p.life -= 1;
    }
    for (let i = 0; i < this.projectiles.length; i++) {
      for (let j = i + 1; j < this.projectiles.length; j++) {
        const a = this.projectiles[i];
        const b = this.projectiles[j];
        if (a.owner !== b.owner && Math.abs(a.x - b.x) < a.radius + b.radius && Math.abs(a.y - b.y) < a.radius + b.radius) {
          a.life = 0;
          b.life = 0;
          this.emit('clash', { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
        }
      }
    }
    for (const p of this.projectiles) {
      if (p.life <= 0) continue;
      const def = this.fighters[1 - p.owner];
      const hurt = this.hurtbox(def);
      if (!hurt || def.invuln > 0) continue;
      if (overlap({ x: p.x - p.radius, y: p.y - p.radius, w: p.radius * 2, h: p.radius * 2 }, hurt)) {
        this.applyHit(this.fighters[p.owner], def, def.prev, p.spec, p.x, p.y, { projectile: true });
        this.emit('projectile_hit', { x: p.x, y: p.y, kind: p.kind });
        p.life = 0;
      }
    }
    this.projectiles = this.projectiles.filter((p) => p.life > 0 && p.x > -100 && p.x < 1060);
  }

  // --- ULTI 2: cinematic ultimate ----------------------------------------------------

  startUltimate(f, opp) {
    if (f.meter < MAX_METER) return;
    f.meter -= MAX_METER;
    f.move = null;
    f.vx = 0;
    f.invuln = 999;
    f.ult = { phase: 'powerup', frame: 0, style: f.moves.u2.style, name: f.moves.u2.name };
    this.setState(f, 'ult');
    this.freezeFor = f.slot;
    this.emit('ult', { phase: 'powerup', slot: f.slot, id: f.id, name: f.ult.name });
  }

  updateUltimate(f, opp) {
    const u = f.ult;
    u.frame += 1;
    if (u.phase === 'powerup' && u.frame >= 44) {
      u.phase = 'cutin';
      u.frame = 0;
      this.emit('ult', { phase: 'cutin', slot: f.slot, id: f.id, name: u.name });
    } else if (u.phase === 'cutin' && u.frame >= 54) {
      u.phase = 'lunge';
      u.frame = 0;
      this.freezeFor = -1;
      this.emit('ult', { phase: 'lunge', slot: f.slot, id: f.id });
    } else if (u.phase === 'lunge') {
      // Full-screen dash: connects unless blocked or the opponent is invulnerable
      const reach = Math.abs(opp.x - f.x) < 140;
      f.vx = f.facing * 24;
      if (reach || u.frame >= 30) {
        f.vx = 0;
        const blocked = this.canBlock(opp, opp.prev, 'mid');
        if (reach && opp.invuln <= 0 && !blocked && this.hurtbox(opp)) {
          u.phase = 'attack';
          u.frame = 0;
          this.freezeFor = f.slot;
          opp.move = null;
          opp.hidden = false;
          this.setState(opp, 'victim');
          opp.vx = 0;
          opp.vy = 0;
          opp.y = GROUND;
          f.combo = 0;
          this.emit('ult', { phase: 'attack', slot: f.slot, id: f.id, style: u.style });
        } else {
          if (reach && blocked) {
            opp.hp = Math.max(1, opp.hp - 60);
            this.emit('block', { x: opp.x, y: opp.y - 100, slot: opp.slot });
          }
          this.endUltimate(f);
        }
      }
    } else if (u.phase === 'attack') {
      this.ultimateScript(f, opp, u);
    }
  }

  ultHit(f, opp, n, damage, opts = {}) {
    f.combo += n;
    const dmg = Math.round(damage * f.stats.power);
    opp.hp = Math.max(0, opp.hp - dmg);
    this.hitstop = Math.max(this.hitstop, opts.stop ?? 2);
    this.emit('hit', { x: opp.x + (opts.dx || 0), y: opp.y - 100 + (opts.dy || 0), slot: opp.slot, atk: f.slot, damage: dmg, combo: f.combo, big: Boolean(opts.big), id: f.id, ult: true });
  }

  /** Deterministic per-style choreography; positions/damage here, visuals via events. */
  ultimateScript(f, opp, u) {
    const t = u.frame;
    const style = u.style;
    const SL = 52; // slashes/attacks phase length
    if (t < SL) {
      if (style === 'kripto') {
        // Phase A: crypto coin rain; phase B: a parade of supercars in every colour
        if (t < 24) {
          if (t % 6 === 0) {
            this.emit('fx', { fx: 'coinrain', i: t / 6, x: opp.x, y: GROUND, slot: f.slot });
            f.ultPose = (t / 6) % 2 ? 'powerup' : 'taunt';
          }
          if (t % 6 === 5) this.ultHit(f, opp, 2, 12, { stop: 2 });
        } else if ((t - 24) % 7 === 0) {
          const i = (t - 24) / 7;
          this.emit('fx', { fx: 'carparade', i, dir: i % 2 ? -1 : 1, x: opp.x, y: GROUND, slot: f.slot });
          f.ultPose = 'taunt';
          this.ultHit(f, opp, 2, 16, { stop: 2 });
        }
      } else if (style === 'inferno') {
        // Burning palm fronds rain down on the opponent
        if (t % 6 === 0) {
          this.emit('fx', { fx: 'frond', i: t / 6, x: opp.x + (((t / 6) % 3) - 1) * 45, y: GROUND - 60, slot: f.slot });
          f.ultPose = (t / 6) % 2 ? 'powerup' : 'taunt';
        }
        if (t % 6 === 5) this.ultHit(f, opp, 2, 15, { stop: 2 });
      } else if (style === 'legion') {
        // Rain of legion spears: one volley every 6 frames
        if (t % 6 === 0) {
          this.emit('fx', { fx: 'spear', i: t / 6, x: opp.x + (((t / 6) % 3) - 1) * 40, y: GROUND - 70, slot: f.slot });
          f.ultPose = (t / 6) % 2 ? 'powerup' : 'charge';
        }
        if (t % 6 === 5) this.ultHit(f, opp, 2, 15, { stop: 2 });
      } else if (style === 'girders') {
        if (t % 8 === 0) this.emit('fx', { fx: 'girder', x: opp.x + ((t / 8) % 2 ? -50 : 50), y: GROUND - 60, slot: f.slot });
        if (t % 8 === 7) this.ultHit(f, opp, 3, 22, { stop: 3 });
        if (t % 8 === 0) f.ultPose = (t / 8) % 2 ? 'launcher' : 'powerup';
      } else if (t % 6 === 0) {
        const i = t / 6;
        if (style === 'laps') {
          f.x = i % 2 ? STAGE_LEFT + 20 : STAGE_RIGHT - 20;
          f.facing = i % 2 ? 1 : -1;
          f.vx = f.facing * 40;
          f.ultPose = 'dash';
        } else {
          f.hidden = style === 'teleport' || style === 'petals' ? i % 2 === 0 : false;
          f.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, opp.x + (i % 2 ? -110 : 110)));
          f.facing = i % 2 ? 1 : -1;
          f.ultPose = i % 2 ? 'hp' : 'hk';
        }
        this.emit('fx', { fx: 'bigslash', i, x: opp.x, y: opp.y - 100, slot: f.slot, style });
        this.ultHit(f, opp, 2, 14);
      }
      return;
    }
    const s = t - SL;
    if (s === 0) {
      f.hidden = false;
      f.vx = 0;
      f.facing = opp.x >= STAGE_LEFT + 280 ? 1 : -1;
      f.x = Math.max(STAGE_LEFT, Math.min(STAGE_RIGHT, opp.x - f.facing * 260));
      f.strip = true;
      f.stripFrame = 0;
      f.ultPose = null;
      this.emit('ult', { phase: 'strip', slot: f.slot, id: f.id });
    }
    if (f.strip) f.stripFrame += 1;
    if (s === 26) this.emit('fx', { fx: 'beam', x: f.x + f.facing * 70, y: GROUND - 105, slot: f.slot, facing: f.facing });
    if (s >= 30 && s < 60 && (s - 30) % 3 === 0) this.ultHit(f, opp, 2, 8, { stop: 1, dy: ((s * 37) % 60) - 30 });
    if (s === 64) {
      f.strip = false;
      f.ultPose = 'blast';
      this.ultHit(f, opp, 6, 70, { big: true, stop: 10 });
      this.emit('ult', { phase: 'explosion', slot: f.slot, id: f.id, x: opp.x });
      opp.vx = f.facing * 9;
      opp.vy = -16;
      opp.juggle = MAX_JUGGLE;
      this.setState(opp, 'air');
      this.freezeFor = -1;
      this.slowmo = 50;
    }
    if (s >= 90) this.endUltimate(f);
  }

  endUltimate(f) {
    f.ult = null;
    f.ultPose = null;
    f.strip = false;
    f.hidden = false;
    f.invuln = 0;
    f.vx = 0;
    this.freezeFor = -1;
    this.setState(f, 'idle');
    this.emit('ult', { phase: 'end', slot: f.slot, id: f.id });
  }

  // --- rounds ----------------------------------------------------------------------

  checkKO() {
    if (this.phase !== 'fight') return;
    const [a, b] = this.fighters;
    if (a.hp > 0 && b.hp > 0) return;
    if (this.freezeFor >= 0) return; // let the ultimate finish its show
    for (const f of this.fighters) if (f.ult) this.endUltimate(f);
    this.phase = 'ko';
    this.phaseFrame = 0;
    this.slowmo = Math.max(this.slowmo, 40);
    let winner = -1;
    if (a.hp <= 0 && b.hp <= 0) {
      a.roundsWon += 1;
      b.roundsWon += 1;
    } else {
      winner = a.hp > 0 ? 0 : 1;
      this.fighters[winner].roundsWon += 1;
      const loser = this.fighters[1 - winner];
      if (loser.state !== 'air') {
        loser.vx = -loser.facing * 6;
        loser.vy = -10;
        this.setState(loser, 'air');
      }
    }
    this.roundWinner = winner;
    this.emit('ko', { winner, perfect: winner >= 0 && this.fighters[winner].hp === this.fighters[winner].maxHp, double: winner < 0 });
  }

  timeOver() {
    const [a, b] = this.fighters;
    const pa = a.hp / a.maxHp;
    const pb = b.hp / b.maxHp;
    let winner = -1;
    if (pa > pb) winner = 0;
    else if (pb > pa) winner = 1;
    if (winner < 0) {
      a.roundsWon += 1;
      b.roundsWon += 1;
    } else this.fighters[winner].roundsWon += 1;
    this.roundWinner = winner;
    this.phase = 'ko';
    this.phaseFrame = 0;
    this.emit('timeover', { winner });
  }

  endRound() {
    const [a, b] = this.fighters;
    const aw = a.roundsWon >= ROUNDS_TO_WIN;
    const bw = b.roundsWon >= ROUNDS_TO_WIN;
    if (aw || bw) {
      this.phase = 'over';
      this.phaseFrame = 0;
      this.winner = aw && bw ? -1 : aw ? 0 : 1;
      if (this.winner >= 0) this.setState(this.fighters[this.winner], 'win');
      this.emit('match', { winner: this.winner });
      return;
    }
    this.round += 1;
    for (let i = 0; i < 2; i++) {
      const old = this.fighters[i];
      const nf = makeFighter(i, old.id);
      nf.roundsWon = old.roundsWon;
      nf.meter = old.meter;
      this.fighters[i] = nf;
    }
    this.projectiles = [];
    this.timer = ROUND_TIME * TICK;
    this.phase = 'intro';
    this.phaseFrame = 0;
    this.freezeFor = -1;
    this.emit('round', { round: this.round, final: a.roundsWon === 1 && b.roundsWon === 1 });
  }

  // --- view helpers ----------------------------------------------------------------

  /** Pose the renderer should draw for a fighter right now. */
  poseOf(f) {
    if (this.phase === 'intro') return f.stateFrame < 50 ? 'taunt' : 'idle1';
    switch (f.state) {
      case 'attack':
        return poseAt(f.moves[f.move], f.moveFrame);
      case 'ult':
        if (f.ult.phase === 'powerup') return 'powerup';
        if (f.ult.phase === 'lunge') return 'dash';
        return f.ultPose || 'powerup';
      case 'walk':
        return Math.floor(f.stateFrame / 9) % 2 ? 'walk2' : 'walk1';
      case 'back':
        return Math.floor(f.stateFrame / 11) % 2 ? 'walk1' : 'walk2';
      case 'crouch':
        return 'crouch';
      case 'jump':
        return 'jump';
      case 'dash':
        return 'dash';
      case 'backdash':
        return 'backdash';
      case 'block':
        return 'block';
      case 'hitstun':
        return 'hurt';
      case 'air':
        return f.vy < 0 ? 'airHurt' : 'tumble';
      case 'victim':
        return f.stateFrame % 12 < 6 ? 'hurt' : 'airHurt';
      case 'knockdown':
      case 'ko':
        return 'ko';
      case 'getup':
        return 'getup';
      case 'win':
        return 'win';
      default:
        return Math.floor(f.stateFrame / 20) % 2 ? 'idle2' : 'idle1';
    }
  }

  timeSeconds() {
    return Math.ceil(this.timer / TICK);
  }
}
