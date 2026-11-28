import assert from 'node:assert/strict';
import test from 'node:test';
import { Engine } from '../src/engine/engine.js';
import { RollbackSession, packInput, unpackInput } from '../src/net/rollback.js';

function rng(seed) {
  return () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
}

/** A mashing "player": holds a random direction + button combo for a few frames at a time. */
function player(seed) {
  const r = rng(seed);
  let bits = 0;
  return (t) => {
    if (t % 7 === 0) bits = Math.floor(r() * 1024) & (r() < 0.5 ? 0b1111110011 : 0b0011111111);
    return bits;
  };
}

/** Runs two sessions over a fake in-order network; returns everything needed to check them. */
function match({ ids = ['rendy', 'nadia'], ticks = 1800, lat = [4, 6], jitter = 3, seed = 1 }) {
  const r = rng(seed + 99);
  const s = [0, 1].map((slot) => new RollbackSession(new Engine(...ids), slot));
  const inputs = [player(seed), player(seed + 7)];
  const log = [new Map(), new Map()];
  const sums = new Map();
  const queue = [[], []]; // messages travelling to session i
  const lastAt = [0, 0];
  const post = (to, at, msg) => {
    lastAt[to] = Math.max(lastAt[to], at); // TCP keeps order
    queue[to].push({ at: lastAt[to], msg });
  };
  for (let t = 0; t < ticks; t++) {
    for (const i of [0, 1]) {
      const me = s[i];
      while (queue[i].length && queue[i][0].at <= t) {
        const { msg } = queue[i].shift();
        if (msg.h) me.addRemoteSum(msg.f, msg.h);
        else me.addRemoteInput(msg.f, msg.b, msg.c, msg.a);
      }
      if (me.shouldWait()) continue;
      const res = me.tick(inputs[i](t));
      if (!res) continue;
      log[i].set(res.send.f, res.send.b);
      post(1 - i, t + lat[i] + Math.floor(r() * jitter), res.send);
      for (const sum of me.takeOutbox()) {
        if (i === 0) sums.set(sum.f, sum.h);
        post(1 - i, t + lat[i], sum);
      }
    }
  }
  return { s, log, sums, ids };
}

function reference({ log, sums, ids }) {
  const eng = new Engine(...ids);
  const last = Math.max(...sums.keys());
  for (let n = 1; n <= last; n++) {
    eng.step(unpackInput(log[0].get(n) ?? 0), unpackInput(log[1].get(n) ?? 0));
    eng.consumeEvents();
    if (sums.has(n)) assert.equal(Engine.checksum(eng.save()), sums.get(n), `checksum at frame ${n}`);
  }
}

test('input bits round-trip', () => {
  const inp = unpackInput(0b1010010110);
  assert.equal(packInput(inp), 0b1010010110);
});

test('save/load restores the exact simulation', () => {
  const [p, q] = [player(3), player(4)];
  const ins = Array.from({ length: 900 }, (_, t) => [p(t), q(t)]);
  const a = new Engine('owo', 'timothy');
  for (let t = 0; t < 400; t++) a.step(unpackInput(ins[t][0]), unpackInput(ins[t][1]));
  const snap = a.save();
  const b = new Engine('owo', 'timothy');
  b.load(snap);
  for (let t = 400; t < 900; t++) {
    a.step(unpackInput(ins[t][0]), unpackInput(ins[t][1]));
    b.step(unpackInput(ins[t][0]), unpackInput(ins[t][1]));
  }
  assert.equal(Engine.checksum(a.save()), Engine.checksum(b.save()));
});

test('two peers over a laggy network stay in sync and match an offline replay', () => {
  const m = match({ ticks: 2400 });
  const [a, b] = m.s;
  assert.equal(a.desyncAt, 0, 'peer A saw a desync');
  assert.equal(b.desyncAt, 0, 'peer B saw a desync');
  assert.ok(a.rollbacks > 20 && b.rollbacks > 20, `rollbacks ${a.rollbacks}/${b.rollbacks}`);
  // Time sync must not throttle both sides: nearly every tick should advance a frame
  assert.ok(a.frame > 2250 && b.frame > 2250, `frames ${a.frame}/${b.frame}`);
  assert.ok(Math.abs(a.frame - b.frame) <= 3, `drift ${a.frame - b.frame}`);
  assert.ok(m.sums.size >= 15, `checksums compared ${m.sums.size}`);
  reference(m);
});

test('asymmetric lag and every fighter pair still agree', () => {
  const ids = ['owi', 'ganjar', 'reza', 'owo', 'timothy', 'rendy', 'nadia'];
  for (let i = 0; i < ids.length; i++) {
    const m = match({ ids: [ids[i], ids[(i + 3) % ids.length]], ticks: 1500, lat: [2, 9], jitter: 5, seed: i + 11 });
    assert.equal(m.s[0].desyncAt + m.s[1].desyncAt, 0, `${m.ids} desync`);
    reference(m);
  }
});
