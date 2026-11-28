import { Engine, emptyInput } from '../engine/engine.js';

const KEYS = ['left', 'right', 'up', 'down', 'l', 'h', 'k', 'sp', 'u1', 'u2'];

export function packInput(input) {
  let bits = 0;
  KEYS.forEach((k, n) => {
    if (input[k]) bits |= 1 << n;
  });
  return bits;
}

export function unpackInput(bits) {
  const out = emptyInput();
  KEYS.forEach((k, n) => (out[k] = Boolean(bits & (1 << n))));
  return out;
}

const SUM_EVERY = 120;

/**
 * Rollback netcode over the deterministic Engine (GGPO style).
 *
 * Frame n = the n-th engine.step(). Local inputs are scheduled `delay` frames ahead and sent to
 * the peer; a missing remote input is predicted as "same as the last one we know". When the real
 * input arrives and differs, the engine is restored to the snapshot before that frame and the
 * frames are simulated again. Events from re-simulated frames reach the renderer only once.
 */
export class RollbackSession {
  constructor(engine, localSlot, { delay = 2, maxRollback = 8 } = {}) {
    this.engine = engine;
    this.local = localSlot;
    this.delay = delay;
    this.maxRollback = maxRollback;
    this.frame = 0;
    this.localInputs = new Map();
    this.remoteInputs = new Map();
    this.predicted = new Map();
    this.snapshots = new Map([[0, engine.save()]]);
    for (let f = 1; f <= delay; f++) {
      this.localInputs.set(f, 0);
      this.remoteInputs.set(f, 0);
    }
    this.remoteConfirmed = delay;
    this.remoteFrame = 0; // latest frame the peer said it had simulated
    this.remoteAdvantage = 0; // how far ahead the peer thinks it is of us
    this.rollbackTo = Infinity;
    this.shown = new Map(); // event key -> frame, so replays don't repeat sparks and sounds
    this.ticks = 0;
    this.rollbacks = 0;
    this.nextSum = SUM_EVERY;
    this.sums = new Map(); // frame -> local checksum
    this.remoteSums = new Map();
    this.outbox = [];
    this.desyncAt = 0;
  }

  /**
   * Frames we run ahead of the peer (negative = behind). Each side only sees the other's frame
   * as of when it was sent, so both report their view and the difference cancels the latency.
   */
  advantage() {
    return (this.frame - this.remoteFrame - this.remoteAdvantage) / 2;
  }

  /** Time sync: the side that runs ahead skips a tick now and then so both stay level. */
  shouldWait() {
    this.ticks += 1;
    return this.advantage() >= 1 && this.ticks % 4 === 0;
  }

  /**
   * Advance one frame with this tick's local input. Returns null when stalled (the peer is too
   * far behind to keep predicting), else { send, events }: the packet for the peer and new events.
   */
  tick(localBits) {
    if (this.frame + 1 - this.remoteConfirmed > this.maxRollback) return null;
    const target = this.frame + 1 + this.delay;
    this.localInputs.set(target, localBits);
    const events = [];
    if (this.rollbackTo <= this.frame) this.resimulate(events);
    this.simulate(this.frame + 1, events);
    this.collectSums();
    return { send: { f: target, b: localBits, c: this.frame, a: this.frame - this.remoteFrame }, events };
  }

  addRemoteInput(frame, bits, remoteFrame = 0, remoteAdvantage = 0) {
    if (remoteFrame >= this.remoteFrame) {
      this.remoteFrame = remoteFrame;
      this.remoteAdvantage = remoteAdvantage;
    }
    if (this.remoteInputs.has(frame)) return;
    this.remoteInputs.set(frame, bits);
    while (this.remoteInputs.has(this.remoteConfirmed + 1)) this.remoteConfirmed += 1;
    if (frame <= this.frame && this.predicted.get(frame) !== bits) this.rollbackTo = Math.min(this.rollbackTo, frame);
  }

  addRemoteSum(frame, hash) {
    this.remoteSums.set(frame, hash);
    this.compareSum(frame);
  }

  /** Checksums to send to the peer since the last call. */
  takeOutbox() {
    const out = this.outbox;
    this.outbox = [];
    return out;
  }

  // --- internals ------------------------------------------------------------------------

  inputsFor(n) {
    const local = this.localInputs.get(n) ?? 0;
    const remote = this.remoteInputs.has(n) ? this.remoteInputs.get(n) : this.remoteInputs.get(this.remoteConfirmed) ?? 0;
    this.predicted.set(n, remote);
    return this.local === 0 ? [local, remote] : [remote, local];
  }

  simulate(n, events) {
    const [a, b] = this.inputsFor(n);
    this.engine.step(unpackInput(a), unpackInput(b));
    this.frame = n;
    for (const ev of this.engine.consumeEvents()) {
      const key = JSON.stringify(ev);
      if (this.shown.has(key)) continue;
      this.shown.set(key, n);
      events.push(ev);
    }
    this.snapshots.set(n, this.engine.save());
    this.prune(n);
  }

  resimulate(events) {
    const from = this.rollbackTo;
    this.rollbackTo = Infinity;
    const end = this.frame;
    this.engine.load(this.snapshots.get(from - 1));
    for (let n = from; n <= end; n++) this.simulate(n, events);
    this.rollbacks += 1;
  }

  prune(n) {
    const keep = this.maxRollback + 4;
    this.snapshots.delete(n - keep);
    this.predicted.delete(n - keep);
    this.localInputs.delete(n - keep);
    this.remoteInputs.delete(n - keep - this.delay - 2);
    if (n % 60 === 0) for (const [k, f] of this.shown) if (f < n - 120) this.shown.delete(k);
  }

  collectSums() {
    const confirmed = Math.min(this.frame, this.remoteConfirmed);
    while (this.nextSum <= confirmed && this.rollbackTo > this.nextSum) {
      const snap = this.snapshots.get(this.nextSum);
      if (snap) {
        const h = Engine.checksum(snap);
        this.sums.set(this.nextSum, h);
        this.outbox.push({ f: this.nextSum, h });
        this.compareSum(this.nextSum);
      }
      this.nextSum += SUM_EVERY;
    }
  }

  compareSum(frame) {
    const a = this.sums.get(frame);
    const b = this.remoteSums.get(frame);
    if (a === undefined || b === undefined) return;
    if (a !== b && !this.desyncAt) this.desyncAt = frame;
    this.sums.delete(frame);
    this.remoteSums.delete(frame);
  }
}
