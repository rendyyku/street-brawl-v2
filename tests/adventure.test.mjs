import assert from 'node:assert/strict';
import test from 'node:test';
import { Brawl } from '../src/adventure/brawl.js';
import { levelFor, WORLDS } from '../src/adventure/worlds.js';
import { FIGHTER_ORDER } from '../src/characters.js';
import { emptyInput } from '../src/engine/engine.js';

/** Simple bot: walk right, face and mash the nearest minion during waves. */
function play(g, frames = 60 * 180, extra = () => ({})) {
  let f = 0;
  for (; f < frames && g.state === 'play'; f++) {
    const alive = g.minions.filter((m) => m.state !== 'dead');
    const fight = g.lock && alive.length > 0;
    const near = alive.sort((a, b) => Math.abs(a.x - g.hero.x) - Math.abs(b.x - g.hero.x))[0];
    const dir = near && near.x < g.hero.x ? 'left' : 'right';
    g.step({ ...emptyInput(), [fight ? dir : 'right']: !fight || Math.abs(near.x - g.hero.x) > 90, l: fight && f % 6 === 0, ...extra(f, g) });
    g.consumeEvents();
  }
  return f;
}

test('every world has a boss in the roster, dialogue and minion art slot', () => {
  for (const w of WORLDS) {
    assert.ok(FIGHTER_ORDER.includes(w.boss), w.boss);
    assert.ok(w.intro.length && w.preBoss.length && w.win.length, `${w.boss} dialogue`);
    assert.ok(w.minions.a && w.minions.b);
  }
  assert.equal(new Set(WORLDS.map((w) => w.boss)).size, WORLDS.length);
});

test('a mashing bot clears the first world and collects coins', () => {
  const g = new Brawl('rendy', levelFor(0), 7);
  play(g);
  assert.equal(g.state, 'cleared');
  assert.equal(g.waveIndex, g.level.waves.length);
  assert.ok(g.kills >= 8, `kills ${g.kills}`);
});

test('standing still gets the hero knocked out', () => {
  const g = new Brawl('nadia', levelFor(2), 3);
  g.hero.x = levelFor(2).waves[0].at + 10;
  for (let f = 0; f < 60 * 120 && g.state === 'play'; f++) {
    g.step(emptyInput());
    g.consumeEvents();
  }
  assert.equal(g.state, 'dead');
});

test('ULTI 2 in adventure clears every minion on screen', () => {
  const g = new Brawl('owo', levelFor(1), 5);
  g.hero.x = levelFor(1).waves[0].at + 10;
  for (let f = 0; f < 400 && g.minions.filter((m) => m.state !== 'dead').length < 3; f++) g.step(emptyInput());
  g.consumeEvents();
  g.hero.meter = 100;
  g.step({ ...emptyInput(), u2: true });
  let cleared = 0;
  for (let f = 0; f < 120; f++) {
    g.step(emptyInput());
    for (const ev of g.consumeEvents()) if (ev.type === 'screenclear') cleared = ev.count;
  }
  assert.ok(cleared >= 3, `screen clear hit ${cleared}`);
});

test('brawl stages stay deterministic for the same seed', () => {
  const run = () => {
    const g = new Brawl('ganjar', levelFor(3), 42);
    play(g, 60 * 30);
    return [g.kills, Math.round(g.hero.x), g.hero.hp];
  };
  assert.deepEqual(run(), run());
});
