// Two headless browsers play a 25 s online match against each other through a local server, then
// report frames, rollbacks and desyncs for both sides and check that a quitting peer is noticed.
//
//   node tools/e2e-online.mjs                 # SB_LAG=70,40 adds 70-110 ms lag per direction
//
// Needs Playwright with Chromium: `npm i --no-save playwright && npx playwright install chromium`,
// or point PLAYWRIGHT_DIR at an existing install (a folder whose node_modules has playwright).
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { createGameServer } from '../server/server.mjs';

const require = createRequire(join(process.env.PLAYWRIGHT_DIR || process.cwd(), 'package.json'));
const { chromium } = require('playwright');

const [ms, jitter] = (process.env.SB_LAG || '').split(',').map(Number);
const srv = createGameServer({ log: () => {}, lag: ms ? { ms, jitter: jitter || 0 } : null });
const { port } = await srv.listen(8091, '127.0.0.1');
const base = `http://127.0.0.1:${port}/`;
const browser = await chromium.launch();
const errors = [];
const page = async (name) => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 760 } });
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  p.on('console', (m) => m.type() === 'error' && !/decode|audio|Failed to load resource/i.test(m.text()) && errors.push(`${name} console: ${m.text()}`));
  return p;
};

const a = await page('A');
await a.goto(`${base}?debug`);
await a.click('#boot-start', { timeout: 60000, force: true });
await a.click('#btn-online');
await a.fill('#player-name', 'Rendy');
await a.press('#player-name', 'Enter');
await a.waitForFunction(() => !document.querySelector('#lobby-box').classList.contains('hidden'));

// B comes online; A sees B in the lobby, invites, B accepts the popup
const b = await page('B');
await b.goto(`${base}?debug`);
await b.click('#boot-start', { timeout: 60000, force: true });
await b.click('#btn-online');
await b.fill('#player-name', 'Nadia');
await b.press('#player-name', 'Enter');
await a.waitForSelector('#lobby-list .player:has-text("Nadia") button:not([disabled])');
await a.screenshot({ path: '.work/e2e_lobby.png' });
await a.click('#lobby-list .player:has-text("Nadia") button');
await b.waitForSelector('#invite:not(.hidden)');
await b.screenshot({ path: '.work/e2e_invite.png' });
console.log('invite:', await b.textContent('#invite-text'));
await b.click('#btn-invite-accept');
await Promise.all([a, b].map((p) => p.waitForSelector('#screen-select.active')));
console.log('select title A:', await a.textContent('#select-title'));
await a.click('#roster .tile:nth-child(3)'); // OWI
await b.click('#roster .tile:nth-child(7)'); // TIMOTHY
await a.click('#stages .chip:nth-child(4)'); // PASAR MALAM
await a.waitForTimeout(300);
await b.screenshot({ path: '.work/e2e_select_b.png' });
await a.click('#btn-fight');
await b.click('#btn-fight');
await Promise.all([a, b].map((p) => p.waitForSelector('#screen-battle.active')));
console.log('battle started');

// Random mashing on both sides for ~25 s
const keys = ['KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyJ', 'KeyK', 'KeyL', 'KeyI', 'KeyU', 'KeyO'];
let seed = 7;
const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
const end = Date.now() + 25000;
let shot = 0;
while (Date.now() < end) {
  for (const p of [a, b]) {
    const k = keys[Math.floor(rnd() * keys.length)];
    await p.keyboard.down(k);
    setTimeout(() => p.keyboard.up(k).catch(() => {}), 60 + rnd() * 200);
  }
  await a.waitForTimeout(90);
  if (!shot && Date.now() > end - 15000) {
    shot = 1;
    await a.screenshot({ path: '.work/e2e_fight_a.png' });
    await b.screenshot({ path: '.work/e2e_fight_b.png' });
  }
}
const info = async (p) =>
  p.evaluate(() => { const s = window.sb.session; return { net: document.querySelector('#net-info').textContent, frame: s.frame, rollbacks: s.rollbacks, desyncAt: s.desyncAt, sumsChecked: s.nextSum / 120 - 1, hp: window.sb.engine.fighters.map((f) => f.hp), phase: window.sb.engine.phase }; });
console.log('A', await info(a));
console.log('B', await info(b));
console.log('errors', errors.length ? errors : 'none');

// Peer quits: the other side must be told
await b.click('#btn-quit'); // opens the pause menu
await b.click('#btn-pause-quit');
await a.waitForFunction(() => document.querySelector('#result-name').textContent === 'LAWAN KELUAR', null, { timeout: 5000 });
console.log('A after B quit:', await a.textContent('#result-name'));
await browser.close();
await srv.close();
