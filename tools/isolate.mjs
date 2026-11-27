/**
 * Find WHY a fighter is too weak/strong: swap one part of it for Rendy's and re-measure its win rate.
 *   node tools/isolate.mjs <id> baseline
 *   node tools/isolate.mjs <id> moves        # all moves -> Rendy's
 *   node tools/isolate.mjs <id> stats        # all stats -> Rendy's
 *   node tools/isolate.mjs <id> sp|spF|u1    # one move -> Rendy's
 *   node tools/isolate.mjs <id> st:gravity:0.95   # one stat override
 * A big jump vs baseline points at the culprit. Past findings: high gravity or a -19 jump breaks
 * the launcher jump-cancel air chase.
 */
import { FIGHTER_ORDER } from '../src/characters.js';
import { FIGHTER_MOVES, FIGHTER_STATS } from '../src/engine/data.js';
import { Engine } from '../src/engine/engine.js';
import { FighterAI } from '../src/game/ai.js';

const [id, mode = 'baseline'] = process.argv.slice(2);
if (!FIGHTER_STATS[id]) throw new Error(`unknown fighter ${id}`);
if (mode === 'moves') FIGHTER_MOVES[id] = FIGHTER_MOVES.rendy;
if (mode === 'stats') FIGHTER_STATS[id] = { ...FIGHTER_STATS.rendy };
if (['sp', 'spF', 'u1'].includes(mode)) FIGHTER_MOVES[id] = { ...FIGHTER_MOVES[id], [mode]: FIGHTER_MOVES.rendy[mode] };
if (mode.startsWith('st:')) {
  const [, k, v] = mode.split(':');
  FIGHTER_STATS[id] = { ...FIGHTER_STATS[id], [k]: Number(v) };
}

let w = 0;
let n = 0;
for (let rep = 0; rep < 8; rep++) {
  for (const b of FIGHTER_ORDER) {
    if (b === id) continue;
    for (const swap of [0, 1]) {
      const e = new Engine(...(swap ? [b, id] : [id, b]));
      const ai = [new FighterAI('hard'), new FighterAI('hard')];
      for (let f = 0; f < 60 * 60 * 6 && e.phase !== 'over'; f++) {
        e.step(ai[0].compute(e, 0), ai[1].compute(e, 1));
        e.consumeEvents();
      }
      if (e.winner === (swap ? 1 : 0)) w++;
      n++;
    }
  }
}
console.log(`${id} ${mode}: ${Math.round((w / n) * 100)}% (${w}/${n})`);
