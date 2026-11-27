/**
 * Balance check: win rate per fighter over many AI-vs-AI matches (both sides, all pairs).
 *   node tools/winrate.mjs        # 6 reps per ordered pair
 *   node tools/winrate.mjs 12     # more reps = less noise (slower)
 * Target: every fighter roughly 40-60%. With ~70 matches per fighter, +-7% is noise.
 */
import { FIGHTER_ORDER } from '../src/characters.js';
import { Engine } from '../src/engine/engine.js';
import { FighterAI } from '../src/game/ai.js';

const reps = Number(process.argv[2] || 6);
const wins = Object.fromEntries(FIGHTER_ORDER.map((i) => [i, [0, 0]]));
for (let r = 0; r < reps; r++) {
  for (const a of FIGHTER_ORDER) {
    for (const b of FIGHTER_ORDER) {
      if (a === b) continue;
      const e = new Engine(a, b);
      const ai = [new FighterAI('hard'), new FighterAI('hard')];
      for (let f = 0; f < 60 * 60 * 6 && e.phase !== 'over'; f++) {
        e.step(ai[0].compute(e, 0), ai[1].compute(e, 1));
        e.consumeEvents();
      }
      if (e.winner >= 0) wins[[a, b][e.winner]][0]++;
      wins[a][1]++;
      wins[b][1]++;
    }
  }
}
for (const id of FIGHTER_ORDER) {
  const [w, n] = wins[id];
  console.log(id.padEnd(8), `${String(Math.round((w / n) * 100)).padStart(3)}% win (${w}/${n})`);
}
