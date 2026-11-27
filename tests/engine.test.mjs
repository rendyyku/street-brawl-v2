import assert from 'node:assert/strict';
import test from 'node:test';
import { GROUND, MAX_METER, ULTI1_COST } from '../src/engine/data.js';
import { emptyInput, Engine } from '../src/engine/engine.js';

const I = (keys = {}) => ({ ...emptyInput(), ...keys });

function fight(p1 = 'rendy', p2 = 'nadia') {
  const e = new Engine(p1, p2);
  for (let i = 0; i < 95; i++) e.step();
  assert.equal(e.phase, 'fight');
  return e;
}

function close(e, gap = 90) {
  e.fighters[0].x = 400;
  e.fighters[1].x = 400 + gap;
}

/** Holds `keys` for one frame, then releases for `rest` frames. */
function tap(e, keys, rest = 0, p2 = {}) {
  e.step(I(keys), I(p2));
  for (let i = 0; i < rest; i++) e.step(I(), I(p2));
}

function collect(e, frames, p1 = {}) {
  const events = [];
  for (let i = 0; i < frames; i++) {
    e.step(I(p1), I());
    events.push(...e.consumeEvents());
  }
  return events;
}

test('auto-combo: mashing L chains jab -> hook -> kick -> launcher', () => {
  const e = fight();
  close(e);
  const seen = new Set();
  for (let i = 0; i < 70; i++) {
    e.step(I({ l: i % 4 === 0 }), I());
    if (e.fighters[0].move) seen.add(e.fighters[0].move);
  }
  for (const m of ['lp', 'hp', 'hk', 'launcher']) assert.ok(seen.has(m), `missing ${m} in ${[...seen]}`);
  assert.ok(e.fighters[0].combo >= 4, `combo ${e.fighters[0].combo}`);
});

test('launcher juggles and up-cancel chases into an air combo with ground bounce smash', () => {
  const e = fight();
  close(e);
  tap(e, { down: true, h: true }, 0);
  let jumped = false;
  let bounced = false;
  for (let i = 0; i < 120; i++) {
    const f = e.fighters[0];
    const keys = {};
    if (f.state === 'attack' && f.move === 'launcher' && f.connected && !jumped) keys.up = true;
    if (f.state === 'jump' || (f.state === 'attack' && f.moves[f.move]?.air)) keys[['l', 'k', 'h'][Math.floor(i / 5) % 3]] = i % 5 === 0;
    e.step(I(keys), I());
    if (e.fighters[0].state === 'jump') jumped = true;
    if (e.consumeEvents().some((ev) => ev.type === 'bounce')) bounced = true;
  }
  assert.ok(jumped, 'jump-cancel chase');
  assert.ok(bounced, 'smash should ground-bounce the defender');
});

test('holding back blocks a mid, crouch-block is needed for lows', () => {
  const e = fight();
  close(e);
  // P2 faces left, so "back" is right
  e.step(I({ l: true }), I({ right: true }));
  const ev = collect(e, 12, {});
  // P2 released block after the first frame -> make it hold for the whole move instead
  const e2 = fight();
  close(e2);
  e2.step(I({ k: true }), I({ right: true }));
  let blocked = false;
  for (let i = 0; i < 14; i++) {
    e2.step(I(), I({ right: true }));
    if (e2.consumeEvents().some((x) => x.type === 'block')) blocked = true;
  }
  assert.ok(blocked || ev.some((x) => x.type === 'block'), 'mid should be blocked standing');

  const e3 = fight();
  close(e3);
  e3.step(I({ down: true, k: true }), I({ right: true }));
  let lowHit = false;
  for (let i = 0; i < 16; i++) {
    e3.step(I({ down: true }), I({ right: true }));
    if (e3.consumeEvents().some((x) => x.type === 'hit')) lowHit = true;
  }
  assert.ok(lowHit, 'sweep must beat a standing block');
});

test('ULTI 1 needs 50 meter and lands a multi-hit rush ending in a launch', () => {
  const e = fight('ganjar', 'owi');
  close(e, 160);
  e.fighters[0].meter = ULTI1_COST - 1;
  tap(e, { u1: true }, 2);
  assert.notEqual(e.fighters[0].move, 'u1');
  e.fighters[0].meter = ULTI1_COST;
  tap(e, {}, 1);
  tap(e, { u1: true });
  assert.equal(e.fighters[0].move, 'u1');
  assert.equal(e.fighters[0].meter, 0);
  const ev = collect(e, 70);
  const hits = ev.filter((x) => x.type === 'hit').length;
  assert.ok(hits >= 8, `ganjar rush hits ${hits}`);
});

test('ULTI 2 freezes the opponent, plays the cinematic and deals heavy damage', () => {
  for (const id of ['rendy', 'nadia', 'owi', 'ganjar', 'reza', 'owo', 'timothy']) {
    const e = fight(id, 'nadia');
    close(e, 200);
    e.fighters[0].meter = MAX_METER;
    const hp0 = e.fighters[1].hp;
    tap(e, { u2: true });
    assert.equal(e.fighters[0].state, 'ult', id);
    const p2x = e.fighters[1].x;
    const ev = collect(e, 40);
    assert.equal(e.fighters[1].x, p2x, `${id}: opponent frozen during power-up`);
    ev.push(...collect(e, 420));
    const phases = ev.filter((x) => x.type === 'ult').map((x) => x.phase);
    for (const ph of ['cutin', 'lunge', 'attack', 'strip', 'explosion', 'end']) assert.ok(phases.includes(ph), `${id}: missing ${ph} in ${phases}`);
    assert.ok(hp0 - e.fighters[1].hp > 220, `${id}: ultimate damage ${hp0 - e.fighters[1].hp}`);
  }
});

test('specials: projectiles hit, OWI girder swing launches with armor', () => {
  const e = fight('nadia', 'rendy');
  close(e, 300);
  tap(e, { sp: true });
  const ev = collect(e, 60);
  assert.ok(ev.some((x) => x.type === 'projectile_hit'), 'heart kiss should hit');

  const o = fight('owi', 'rendy');
  close(o, 120);
  o.step(I({ right: true, sp: true }), I());
  assert.equal(o.fighters[0].move, 'spF');
  assert.equal(o.fighters[0].armor, 1);
});

test('double-tap forward dashes; juggle limit drops the defender', () => {
  const e = fight();
  e.fighters[0].x = 200;
  e.step(I({ right: true }));
  e.step(I());
  e.step(I({ right: true }));
  assert.equal(e.fighters[0].state, 'dash');

  const j = fight();
  close(j);
  const d = j.fighters[1];
  d.juggle = 20;
  d.y = GROUND - 120;
  d.state = 'air';
  j.fighters[0].state = 'idle';
  j.applyHit(j.fighters[0], d, I(), { damage: 10, launch: [1, -10], hitstop: 1 }, d.x, d.y);
  assert.ok(d.vy > 0, 'past the juggle limit hits no longer relaunch');
});

test('a full match ends after two round wins', () => {
  const e = fight();
  for (let r = 0; r < 2; r++) {
    e.fighters[1].hp = 1;
    close(e);
    tap(e, { l: true }, 200);
    for (let i = 0; i < 120 && e.phase !== 'fight' && e.phase !== 'over'; i++) e.step();
  }
  assert.equal(e.phase, 'over');
  assert.equal(e.winner, 0);
});
