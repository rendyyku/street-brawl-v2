/**
 * AI-vs-AI smoke test: plays every matchup once on 'hard' AI and prints what happened.
 *   node tools/sim.mjs            # all matchups
 *   node tools/sim.mjs timothy    # only matchups involving one fighter
 * Throws if any fighter state becomes NaN; a healthy row ends with phase "over".
 */
import { FIGHTER_ORDER } from '../src/characters.js';
import { Engine } from '../src/engine/engine.js';
import { FighterAI } from '../src/game/ai.js';

const only = process.argv[2];
const rows = [];
for (const a of FIGHTER_ORDER) {
  for (const b of FIGHTER_ORDER) {
    if (only && a !== only && b !== only) continue;
    const e = new Engine(a, b);
    const ai = [new FighterAI('hard'), new FighterAI('hard')];
    const st = { hits: 0, maxCombo: 0, u1: 0, u2: 0, ultHit: 0, proj: 0, bounce: 0, block: 0, moves: new Set() };
    let f = 0;
    for (; f < 60 * 60 * 6 && e.phase !== 'over'; f++) {
      e.step(ai[0].compute(e, 0), ai[1].compute(e, 1));
      for (const ev of e.consumeEvents()) {
        if (ev.type === 'hit') {
          st.hits++;
          st.maxCombo = Math.max(st.maxCombo, ev.combo);
        }
        if (ev.type === 'rush') st.u1++;
        if (ev.type === 'ult' && ev.phase === 'powerup') st.u2++;
        if (ev.type === 'ult' && ev.phase === 'attack') st.ultHit++;
        if (ev.type === 'projectile') st.proj++;
        if (ev.type === 'bounce') st.bounce++;
        if (ev.type === 'block') st.block++;
        if (ev.type === 'move') st.moves.add(ev.move);
      }
      for (const x of e.fighters) if (Number.isNaN(x.x) || Number.isNaN(x.hp)) throw new Error(`NaN state in ${a} vs ${b}`);
    }
    rows.push(
      `${a.padEnd(8)} vs ${b.padEnd(8)} | ${e.phase.padEnd(5)} win=${e.winner} ${String(Math.round(f / 60)).padStart(3)}s | ` +
        `hits=${String(st.hits).padStart(3)} maxCombo=${String(st.maxCombo).padStart(2)} U1=${st.u1} U2=${st.u2}(${st.ultHit} hit) ` +
        `proj=${st.proj} bounce=${st.bounce} block=${st.block} moves=${st.moves.size}`
    );
  }
}
console.log(rows.join('\n'));
