/**
 * Frame data for the playable v2 engine (60 fps).
 *
 * Move fields
 *  pose        [[frame, poseName], ...] pose timeline from frame 0
 *  startup / active / recovery   frame windows
 *  hitbox      { x, y, w, h } relative to the feet, x mirrored by facing
 *  damage, hitstun, blockstun, pushback, hitstop, level ('high' | 'mid' | 'low')
 *  launch      [vx, vy] puts the defender into a juggle state
 *  knockdown / groundBounce
 *  chain       move used when the SAME button is pressed again after a hit (auto-combo)
 *  cancel      moves that may interrupt this one after it connects
 *  jumpCancel  pressing up after a hit jumps (air combo chase)
 *  lunge       { vx, from, to } self movement while the move runs
 *  multi       { count, interval } extra hits from the same hitbox
 *  projectile  { kind, speed, y, damage, hitstun, ... }
 *  teleport    'front' | 'behind'
 *  cost        meter cost (ULTI 1 = 50, ULTI 2 = 100)
 */

export const W = 960;
export const H = 540;
export const GROUND = 468;
export const STAGE_LEFT = 60;
export const STAGE_RIGHT = W - 60;
export const TICK = 60;
export const ROUND_TIME = 99;
export const ROUNDS_TO_WIN = 2;
export const MAX_METER = 100;
export const ULTI1_COST = 50;
export const MAX_JUGGLE = 14;

const NORMALS_CANCEL = ['sp', 'spF', 'u1', 'u2'];

export const BASE_MOVES = {
  lp: {
    pose: [[0, 'idle2'], [2, 'lp']], startup: 4, active: 3, recovery: 8,
    hitbox: { x: 20, y: -130, w: 78, h: 34 }, damage: 34, hitstun: 15, blockstun: 9, pushback: 5, hitstop: 4,
    level: 'high', chain: 'hp', cancel: ['hp', 'lk', 'crLP', 'launcher', ...NORMALS_CANCEL], meter: 4, smear: 3,
  },
  hp: {
    pose: [[0, 'lp'], [4, 'hp']], startup: 7, active: 4, recovery: 13,
    hitbox: { x: 22, y: -128, w: 92, h: 40 }, damage: 62, hitstun: 19, blockstun: 13, pushback: 8, hitstop: 6,
    level: 'mid', chain: 'hk', cancel: ['hk', 'launcher', ...NORMALS_CANCEL], meter: 7, smear: 4, lunge: { vx: 3, from: 3, to: 9 },
  },
  lk: {
    pose: [[0, 'idle1'], [2, 'lk']], startup: 5, active: 4, recovery: 10,
    hitbox: { x: 24, y: -60, w: 90, h: 36 }, damage: 40, hitstun: 15, blockstun: 10, pushback: 6, hitstop: 4,
    level: 'mid', chain: 'hk', cancel: ['hk', 'launcher', 'sweep', ...NORMALS_CANCEL], meter: 4, smear: 3,
  },
  hk: {
    pose: [[0, 'lk'], [5, 'hk']], startup: 9, active: 5, recovery: 16,
    hitbox: { x: 26, y: -118, w: 104, h: 50 }, damage: 74, hitstun: 21, blockstun: 14, pushback: 10, hitstop: 7,
    level: 'mid', chain: 'launcher', cancel: ['launcher', ...NORMALS_CANCEL], meter: 8, smear: 5, lunge: { vx: 2.5, from: 4, to: 10 },
  },
  crLP: {
    pose: [[0, 'crouch'], [2, 'crLP']], startup: 4, active: 3, recovery: 8, crouch: true,
    hitbox: { x: 20, y: -80, w: 84, h: 34 }, damage: 30, hitstun: 14, blockstun: 9, pushback: 5, hitstop: 4,
    level: 'low', chain: 'sweep', cancel: ['crLP', 'sweep', 'launcher', ...NORMALS_CANCEL], meter: 4, smear: 3,
  },
  sweep: {
    pose: [[0, 'crouch'], [4, 'sweep']], startup: 8, active: 5, recovery: 18, crouch: true,
    hitbox: { x: 20, y: -36, w: 118, h: 30 }, damage: 60, hitstun: 20, blockstun: 12, pushback: 6, hitstop: 6,
    level: 'low', knockdown: true, cancel: NORMALS_CANCEL, meter: 7, smear: 5,
  },
  launcher: {
    pose: [[0, 'crouch'], [4, 'launcher']], startup: 8, active: 5, recovery: 20,
    hitbox: { x: 14, y: -170, w: 84, h: 150 }, damage: 58, hitstun: 26, blockstun: 14, pushback: 4, hitstop: 8,
    level: 'mid', launch: [1.6, -19.5], jumpCancel: true, cancel: NORMALS_CANCEL, meter: 8, smear: 5, fx: 'launch',
  },
  airP: {
    pose: [[0, 'jump'], [2, 'airP']], startup: 4, active: 5, recovery: 8, air: true,
    hitbox: { x: 16, y: -130, w: 92, h: 60 }, damage: 32, hitstun: 16, blockstun: 9, pushback: 3, hitstop: 4,
    level: 'high', launch: [1.4, -7.5], chain: 'airK', cancel: ['airK', 'smash'], meter: 4, smear: 3,
  },
  airK: {
    pose: [[0, 'jump'], [3, 'airK']], startup: 5, active: 6, recovery: 9, air: true,
    hitbox: { x: 14, y: -100, w: 104, h: 70 }, damage: 40, hitstun: 16, blockstun: 10, pushback: 4, hitstop: 5,
    level: 'high', launch: [1.4, -7.5], chain: 'smash', cancel: ['airP', 'smash'], meter: 5, smear: 4,
  },
  smash: {
    pose: [[0, 'jump'], [4, 'smash']], startup: 7, active: 6, recovery: 12, air: true,
    hitbox: { x: 0, y: -150, w: 110, h: 110 }, damage: 70, hitstun: 30, blockstun: 14, pushback: 4, hitstop: 9,
    level: 'high', launch: [0.5, 24], groundBounce: true, meter: 8, smear: 6, fx: 'slam',
  },
};

/** Per-fighter specials, ULTI 1 rush and ULTI 2 ultimate. */
export const FIGHTER_MOVES = {
  rendy: {
    sp: {
      name: 'PROMPT BLAST', pose: [[0, 'charge'], [12, 'blast']], startup: 14, active: 2, recovery: 18,
      projectile: { kind: 'code', speed: 11, y: -110, damage: 70, hitstun: 20, blockstun: 12, pushback: 10, radius: 34 }, meter: 8,
    },
    spF: {
      name: 'CHECKOUT BLINK', pose: [[0, 'taunt'], [10, 'dash']], startup: 12, active: 6, recovery: 12, teleport: 'front',
      hitbox: { x: 10, y: -140, w: 100, h: 120 }, damage: 60, hitstun: 22, blockstun: 12, pushback: 8, hitstop: 7,
      level: 'mid', cancel: ['u1', 'u2'], meter: 8, smear: 6, fx: 'blink',
    },
    u1: {
      name: 'GIT PUSH RUSH', pose: [[0, 'dash'], [6, 'rush'], [10, 'hp'], [14, 'rush'], [18, 'hp'], [22, 'rush'], [26, 'hk']],
      startup: 6, active: 26, recovery: 16, cost: ULTI1_COST, invuln: 8,
      hitbox: { x: 10, y: -140, w: 110, h: 120 }, damage: 26, hitstun: 22, blockstun: 10, pushback: 2, hitstop: 3,
      level: 'mid', multi: { count: 6, interval: 4 }, lunge: { vx: 11, from: 0, to: 8 }, finisher: { launch: [5, -12] }, smear: 4,
    },
    u2: { name: 'CLAUDE CODE OVERDRIVE', style: 'teleport' },
  },
  nadia: {
    sp: {
      name: 'LOVE KISS', pose: [[0, 'taunt'], [10, 'grab']], startup: 13, active: 2, recovery: 18,
      projectile: { kind: 'heart', speed: 9, y: -115, damage: 64, hitstun: 22, blockstun: 12, pushback: 9, radius: 32 }, meter: 8,
    },
    spF: {
      name: 'PETAL GLIDE', pose: [[0, 'dash'], [12, 'sweep']], startup: 10, active: 10, recovery: 14,
      hitbox: { x: 10, y: -90, w: 110, h: 80 }, damage: 58, hitstun: 20, blockstun: 11, pushback: 8, hitstop: 6,
      level: 'low', knockdown: true, lunge: { vx: 12, from: 0, to: 16 }, cancel: ['u1', 'u2'], meter: 8, smear: 6, fx: 'petals',
    },
    u1: {
      name: 'ROSE DASH BARRAGE', pose: [[0, 'dash'], [6, 'rush'], [12, 'crLP'], [16, 'rush'], [22, 'launcher']],
      startup: 6, active: 26, recovery: 16, cost: ULTI1_COST, invuln: 8,
      hitbox: { x: 10, y: -150, w: 110, h: 130 }, damage: 26, hitstun: 22, blockstun: 10, pushback: 2, hitstop: 3,
      level: 'mid', multi: { count: 6, interval: 4 }, lunge: { vx: 12, from: 0, to: 8 }, finisher: { launch: [3, -16] }, smear: 4,
    },
    u2: { name: 'HEARTSTORM BLOOM', style: 'petals' },
  },
  owi: {
    sp: {
      name: 'BAGI-BAGI SEPEDA', pose: [[0, 'charge'], [14, 'blast']], startup: 16, active: 2, recovery: 18,
      projectile: { kind: 'bicycle', speed: 8, y: -100, damage: 82, hitstun: 22, blockstun: 14, pushback: 12, radius: 40 }, meter: 8,
    },
    spF: {
      name: 'GIRDER SWING', pose: [[0, 'dash'], [10, 'launcher']], startup: 14, active: 6, recovery: 20,
      hitbox: { x: 10, y: -170, w: 140, h: 160 }, damage: 88, hitstun: 26, blockstun: 16, pushback: 12, hitstop: 9,
      level: 'mid', launch: [3, -17], jumpCancel: true, lunge: { vx: 7, from: 0, to: 12 }, cancel: ['u1', 'u2'], meter: 10, smear: 6, armor: 1, fx: 'girder',
    },
    u1: {
      name: 'BLUSUKAN ROLLER', pose: [[0, 'powerup'], [8, 'rush']], startup: 10, active: 30, recovery: 18,
      cost: ULTI1_COST, invuln: 10, armor: 3,
      hitbox: { x: 0, y: -130, w: 140, h: 130 }, damage: 30, hitstun: 22, blockstun: 10, pushback: 2, hitstop: 4,
      level: 'mid', multi: { count: 5, interval: 6 }, lunge: { vx: 8, from: 8, to: 34 }, finisher: { launch: [7, -10] }, smear: 2,
    },
    u2: { name: 'INFRASTRUKTUR FINALE', style: 'girders' },
  },
  ganjar: {
    sp: {
      name: 'SLIDING SPRINT', pose: [[0, 'dash'], [6, 'sweep']], startup: 8, active: 12, recovery: 14,
      hitbox: { x: 10, y: -50, w: 120, h: 44 }, damage: 56, hitstun: 20, blockstun: 10, pushback: 8, hitstop: 6,
      level: 'low', knockdown: true, lunge: { vx: 15, from: 0, to: 18 }, cancel: ['u1', 'u2'], meter: 8, smear: 6, fx: 'speed',
    },
    spF: {
      name: 'MARATHON KNEE', pose: [[0, 'dash'], [10, 'launcher']], startup: 12, active: 6, recovery: 18,
      hitbox: { x: 10, y: -170, w: 100, h: 150 }, damage: 66, hitstun: 26, blockstun: 12, pushback: 6, hitstop: 8,
      level: 'mid', launch: [2, -19], jumpCancel: true, lunge: { vx: 16, from: 0, to: 12 }, cancel: ['u1', 'u2'], meter: 8, smear: 7, fx: 'speed',
    },
    u1: {
      name: 'MORNING RUN RUSH', pose: [[0, 'dash'], [6, 'rush'], [10, 'airK'], [14, 'rush'], [18, 'airK'], [24, 'hk']],
      startup: 5, active: 30, recovery: 14, cost: ULTI1_COST, invuln: 8,
      hitbox: { x: 10, y: -140, w: 110, h: 130 }, damage: 18, hitstun: 22, blockstun: 8, pushback: 2, hitstop: 2,
      level: 'mid', multi: { count: 10, interval: 3 }, lunge: { vx: 16, from: 0, to: 6 }, finisher: { launch: [6, -13] }, smear: 6,
    },
    u2: { name: 'MARATHON FINALE', style: 'laps' },
  },
  reza: {
    sp: {
      name: 'TITAH MEDIASHARE', pose: [[0, 'charge'], [12, 'blast']], startup: 14, active: 2, recovery: 18,
      projectile: { kind: 'notif', speed: 10, y: -112, damage: 72, hitstun: 20, blockstun: 12, pushback: 10, radius: 34 }, meter: 8,
    },
    spF: {
      name: 'SHIELD CHARGE', pose: [[0, 'block'], [6, 'dash']], startup: 10, active: 12, recovery: 16,
      hitbox: { x: 10, y: -150, w: 110, h: 140 }, damage: 60, hitstun: 22, blockstun: 14, pushback: 14, hitstop: 8,
      level: 'mid', knockdown: true, lunge: { vx: 13, from: 4, to: 20 }, armor: 1, cancel: ['u1', 'u2'], meter: 9, smear: 6, fx: 'shield',
    },
    u1: {
      name: 'RAGNAMOK RAID', pose: [[0, 'powerup'], [8, 'rush'], [14, 'hp'], [18, 'rush'], [24, 'launcher']],
      startup: 8, active: 28, recovery: 16, cost: ULTI1_COST, invuln: 10,
      hitbox: { x: 10, y: -150, w: 120, h: 130 }, damage: 24, hitstun: 22, blockstun: 10, pushback: 2, hitstop: 3,
      level: 'mid', multi: { count: 7, interval: 4 }, lunge: { vx: 10, from: 6, to: 14 }, finisher: { launch: [4, -15] }, smear: 4,
    },
    u2: { name: 'PUTUSAN RONGAWI', style: 'legion' },
  },
  owo: {
    sp: {
      name: 'MAKAN SIANG GRATIS', pose: [[0, 'charge'], [12, 'blast']], startup: 14, active: 2, recovery: 18,
      projectile: { kind: 'lunch', speed: 9, y: -105, damage: 70, hitstun: 22, blockstun: 12, pushback: 10, radius: 34 }, meter: 8,
    },
    spF: {
      name: 'JOGET GEMOY', pose: [[0, 'grab'], [12, 'throw']], startup: 14, active: 6, recovery: 14, invuln: 12,
      hitbox: { x: 0, y: -140, w: 110, h: 130 }, damage: 64, hitstun: 24, blockstun: 12, pushback: 10, hitstop: 8,
      level: 'mid', launch: [4, -13], lunge: { vx: 6, from: 10, to: 16 }, cancel: ['u1', 'u2'], meter: 9, smear: 5, fx: 'joget',
    },
    u1: {
      name: 'OKE GAS RUSH', pose: [[0, 'dash'], [6, 'rush'], [10, 'hp'], [14, 'rush'], [18, 'hp'], [24, 'launcher']],
      startup: 6, active: 28, recovery: 16, cost: ULTI1_COST, invuln: 8,
      hitbox: { x: 10, y: -140, w: 115, h: 125 }, damage: 20, hitstun: 22, blockstun: 9, pushback: 2, hitstop: 3,
      level: 'mid', multi: { count: 8, interval: 3 }, lunge: { vx: 13, from: 0, to: 8 }, finisher: { launch: [5, -14] }, smear: 5,
    },
    u2: { name: 'SAWIT INFERNO', style: 'inferno' },
  },
  timothy: {
    sp: {
      name: 'TO THE MOON COIN', pose: [[0, 'charge'], [10, 'blast']], startup: 12, active: 2, recovery: 16,
      projectile: { kind: 'coin', speed: 12, y: -110, damage: 68, hitstun: 20, blockstun: 11, pushback: 9, radius: 32 }, meter: 8,
    },
    spF: {
      name: 'McLAREN DASH', car: true, pose: [[0, 'taunt'], [8, 'dash']], startup: 10, active: 16, recovery: 12,
      hitbox: { x: -40, y: -120, w: 190, h: 112 }, damage: 80, hitstun: 22, blockstun: 12, pushback: 14, hitstop: 8,
      level: 'mid', knockdown: true, lunge: { vx: 18, from: 8, to: 24 }, cancel: ['u1', 'u2'], meter: 9, smear: 0, fx: 'car',
    },
    u1: {
      name: 'BULL RUN RUSH', pose: [[0, 'dash'], [6, 'rush'], [12, 'hp'], [16, 'rush'], [22, 'launcher']],
      startup: 6, active: 28, recovery: 16, cost: ULTI1_COST, invuln: 8,
      hitbox: { x: 10, y: -145, w: 115, h: 130 }, damage: 22, hitstun: 22, blockstun: 9, pushback: 2, hitstop: 3,
      level: 'mid', multi: { count: 7, interval: 4 }, lunge: { vx: 12, from: 0, to: 8 }, finisher: { launch: [4, -16] }, smear: 4,
    },
    u2: { name: 'KING KRIPTO', style: 'kripto' },
  },
};

/** Movement feel per fighter. */
export const FIGHTER_STATS = {
  rendy: { hp: 1400, walk: 4.6, back: 3.8, dash: 13, gravity: 0.95, jump: -18.5, power: 1.05 },
  nadia: { hp: 1370, walk: 4.9, back: 4.2, dash: 12, gravity: 0.82, jump: -18, power: 1.06 },
  owi: { hp: 1460, walk: 3.6, back: 3.0, dash: 9, gravity: 1.12, jump: -17.5, power: 1.0 },
  ganjar: { hp: 1340, walk: 5.8, back: 4.6, dash: 18, gravity: 1.0, jump: -18.5, power: 1.0 },
  owo: { hp: 1460, walk: 4.0, back: 3.3, dash: 12, gravity: 0.98, jump: -17.5, power: 1.02 },
  timothy: { hp: 1400, walk: 4.6, back: 4.0, dash: 14, gravity: 0.95, jump: -18.5, power: 1.05 },
  reza: { hp: 1400, walk: 4.2, back: 3.4, dash: 11, gravity: 1.05, jump: -18, power: 0.98 },
};

export function movesFor(id) {
  return { ...BASE_MOVES, ...(FIGHTER_MOVES[id] || FIGHTER_MOVES.rendy) };
}

/** Pose shown for a move at a given frame of its timeline. */
export function poseAt(move, frame) {
  let pose = move.pose?.[0]?.[1] || 'idle1';
  for (const [f, p] of move.pose || []) if (frame >= f) pose = p;
  return pose;
}

export function moveLength(m) {
  return (m.startup || 0) + (m.active || 0) + (m.recovery || 0);
}
