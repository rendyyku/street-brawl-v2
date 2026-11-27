import { Sfx } from '../audio.js';
import { FIGHTER_ORDER, FIGHTERS } from '../characters.js';
import { H, TICK } from '../engine/data.js';
import { Engine } from '../engine/engine.js';
import { FighterAI } from './ai.js';
import { Input } from './input.js';
import { GameRenderer, loadFighterArt, loadStage } from './render.js';

const STAGES = [
  { id: 'neon-alley', name: 'NEON ALLEY' },
  { id: 'sunset-temple', name: 'SUNSET TEMPLE' },
  { id: 'harbor-arena', name: 'HARBOR DOCK' },
  { id: 'pasar-malam', name: 'PASAR MALAM' },
];

const $ = (id) => document.getElementById(id);
const params = new URLSearchParams(location.search);

const sfx = new Sfx();
const input = new Input();
const renderer = new GameRenderer($('game'), sfx);
const ai = [new FighterAI('normal'), new FighterAI('normal')];

const state = {
  mode: 'cpu', // cpu | local | watch
  level: 'normal',
  pick: [FIGHTER_ORDER[0], FIGHTER_ORDER[1]],
  slot: 0,
  stage: STAGES[0].id,
  engine: null,
  raf: 0,
  acc: 0,
  last: 0,
};

function show(id) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
  if (id !== 'screen-battle') sfx.music('menu');
}

// --- select screen ------------------------------------------------------------------

function renderSelect() {
  const grid = $('roster');
  grid.innerHTML = '';
  for (const id of FIGHTER_ORDER) {
    const F = FIGHTERS[id];
    const tile = document.createElement('button');
    tile.className = 'tile';
    if (state.pick[0] === id) tile.classList.add('p1');
    if (state.pick[1] === id) tile.classList.add('p2');
    tile.style.setProperty('--c', F.theme.primary);
    const img = document.createElement('img');
    img.src = `assets/fighters/${id}/portrait.webp`;
    img.alt = F.name;
    const name = document.createElement('b');
    name.textContent = F.name;
    const sub = document.createElement('small');
    sub.textContent = F.title;
    tile.append(img, name, sub);
    tile.addEventListener('click', () => {
      sfx.play('ui');
      state.pick[state.slot] = id;
      if (state.slot === 0) state.slot = 1;
      renderSelect();
    });
    grid.appendChild(tile);
  }
  for (const i of [0, 1]) {
    const F = FIGHTERS[state.pick[i]];
    $(`pick${i}-img`).src = `assets/fighters/${F.id}/portrait.webp`;
    $(`pick${i}-name`).textContent = F.name;
    $(`pick${i}-ult`).textContent = `ULTI 1: ${F.rushName} • ULTI 2: ${F.ultName}`;
  }
  $('slot-hint').textContent = state.slot === 0 ? 'Pilih karakter P1' : state.mode === 'local' ? 'Pilih karakter P2' : 'Pilih lawan (CPU)';
  const stages = $('stages');
  stages.innerHTML = '';
  for (const st of STAGES) {
    const b = document.createElement('button');
    b.className = `chip${st.id === state.stage ? ' on' : ''}`;
    b.textContent = st.name;
    b.addEventListener('click', () => {
      sfx.play('ui');
      state.stage = st.id;
      renderSelect();
    });
    stages.appendChild(b);
  }
}

function openSelect(mode) {
  state.mode = mode;
  state.slot = 0;
  $('select-title').textContent = mode === 'local' ? 'LOCAL 2P' : mode === 'watch' ? 'CPU vs CPU' : 'VS CPU';
  $('level-row').classList.toggle('hidden', mode === 'local');
  renderSelect();
  show('screen-select');
}

// --- battle --------------------------------------------------------------------------

async function startBattle() {
  cancelAnimationFrame(state.raf);
  sfx.unlock();
  sfx.play('confirm');
  const [p1, p2] = state.pick;
  await Promise.all([
    ...[p1, p2].filter((id) => !renderer.art[id]).map(async (id) => (renderer.art[id] = await loadFighterArt(id))),
    loadStage(state.stage).then((s) => (renderer.stage = s)),
  ]);
  state.engine = new Engine(p1, p2);
  renderer.reset();
  input.twoPlayer = state.mode === 'local';
  input.clear();
  ai.forEach((a) => a.setLevel(state.level));
  $('result').classList.add('hidden');
  document.body.classList.toggle('touch-hidden', state.mode === 'watch');
  show('screen-battle');
  sfx.music('battle');
  renderer.handle(state.engine.consumeEvents(), state.engine);
  const ff = Number(params.get('ff') || 0);
  if (ff > 0) {
    // Headless check: simulate N frames synchronously, render once, report in the title
    const eng = state.engine;
    for (let i = 0; i < ff; i++) {
      eng.step(ai[0].compute(eng, 0), ai[1].compute(eng, 1));
      renderer.handle(eng.consumeEvents(), eng);
      renderer.tick(eng);
    }
    renderer.render(eng);
    document.title = `f${eng.frame} ${eng.phase} hp ${eng.fighters[0].hp}/${eng.fighters[1].hp} meter ${Math.round(eng.fighters[0].meter)}/${Math.round(eng.fighters[1].meter)} rounds ${eng.fighters[0].roundsWon}-${eng.fighters[1].roundsWon} winner ${eng.winner}`;
    return;
  }
  state.last = performance.now();
  state.acc = 0;
  state.raf = requestAnimationFrame(loop);
}

function loop(now) {
  const eng = state.engine;
  if (portrait.matches) {
    // Blocked by the rotate screen: freeze the match until the phone is back in landscape
    state.last = now;
    state.raf = requestAnimationFrame(loop);
    return;
  }
  state.acc += Math.min(60, now - state.last);
  state.last = now;
  const step = 1000 / TICK;
  while (state.acc >= step) {
    state.acc -= step;
    const p1 = state.mode === 'watch' ? ai[0].compute(eng, 0) : input.getP1();
    const p2 = state.mode === 'local' ? input.getP2() : ai[1].compute(eng, 1);
    eng.step(p1, p2);
    renderer.handle(eng.consumeEvents(), eng);
    renderer.tick(eng);
  }
  renderer.render(eng);
  if (params.get('auto')) document.title = `f${eng.frame} ${eng.phase} ${eng.fighters[0].hp}/${eng.fighters[1].hp} ${eng.fighters[0].state}/${eng.fighters[1].state}`;
  if (eng.phase === 'over' && eng.phaseFrame > 150 && $('result').classList.contains('hidden')) {
    const w = eng.winner;
    $('result-name').textContent = w < 0 ? 'DRAW!' : `${FIGHTERS[eng.fighters[w].id].name} WINS!`;
    if (w >= 0) $('result-img').src = `assets/fighters/${eng.fighters[w].id}/portrait.webp`;
    $('result').classList.remove('hidden');
  }
  state.raf = requestAnimationFrame(loop);
}

// --- mobile: landscape only, no zoom -------------------------------------------------

const portrait = matchMedia('(hover: none) and (orientation: portrait)');
const isTouch = matchMedia('(hover: none)').matches;

/** Fullscreen + orientation lock need a user gesture (Android); iOS falls back to the rotate screen. */
function lockLandscape() {
  if (!isTouch) return;
  const el = document.documentElement;
  const fs = document.fullscreenElement ? Promise.resolve() : el.requestFullscreen?.({ navigationUI: 'hide' });
  Promise.resolve(fs)
    .then(() => screen.orientation?.lock?.('landscape'))
    .catch(() => {});
}

/** Phone landscape: widen the view beyond 16:9 (up to 2.2:1) so the arena fills the screen. */
const phoneLandscape = matchMedia('(hover: none) and (orientation: landscape) and (max-height: 540px)');
function fitView() {
  const forced = Number(params.get('ar'));
  const ar = forced || (phoneLandscape.matches ? Math.max(16 / 9, Math.min(2.2, innerWidth / innerHeight)) : 16 / 9);
  renderer.setView(H * ar);
  document.documentElement.style.setProperty('--ar', ar.toFixed(4));
  if (state.engine && !state.raf) renderer.render(state.engine);
}

function guardViewport() {
  fitView();
  window.addEventListener('resize', fitView);
  portrait.addEventListener('change', () => {
    input.clear();
    if (portrait.matches) sfx.ctx?.suspend();
    else sfx.ctx?.resume();
  });
  // iOS ignores user-scalable=no: block pinch and double-tap zoom by hand
  const stop = (e) => e.preventDefault();
  for (const t of ['gesturestart', 'gesturechange', 'gestureend', 'dblclick']) document.addEventListener(t, stop, { passive: false });
  const multi = (e) => e.touches.length > 1 && e.preventDefault();
  document.addEventListener('touchstart', multi, { passive: false });
  document.addEventListener('touchmove', multi, { passive: false });
  let lastTap = 0;
  document.addEventListener(
    'touchend',
    (e) => {
      const now = performance.now();
      const fast = now - lastTap < 400;
      lastTap = now;
      if (!fast || !e.cancelable) return;
      // A quick second tap would zoom: cancel it, but still press the button under the finger
      e.preventDefault();
      e.target.closest?.('button, a')?.click();
    },
    { passive: false }
  );
  // Any tap (re)enters fullscreen, e.g. after the player swiped out of it
  document.addEventListener('click', lockLandscape, true);
  window.addEventListener('wheel', (e) => e.ctrlKey && e.preventDefault(), { passive: false });
}

// --- wiring --------------------------------------------------------------------------

function wire() {
  input.bindTouch($('stick'), $('knob'), $('pad'));
  guardViewport();
  $('btn-cpu').addEventListener('click', () => openSelect('cpu'));
  $('btn-local').addEventListener('click', () => openSelect('local'));
  $('btn-watch').addEventListener('click', () => openSelect('watch'));
  $('btn-select-back').addEventListener('click', () => show('screen-title'));
  $('btn-fight').addEventListener('click', startBattle);
  $('btn-swap').addEventListener('click', () => {
    state.slot = 1 - state.slot;
    renderSelect();
  });
  document.querySelectorAll('[data-level]').forEach((b) =>
    b.addEventListener('click', () => {
      state.level = b.dataset.level;
      document.querySelectorAll('[data-level]').forEach((x) => x.classList.toggle('on', x === b));
    })
  );
  $('btn-rematch').addEventListener('click', startBattle);
  $('btn-reselect').addEventListener('click', () => {
    cancelAnimationFrame(state.raf);
    openSelect(state.mode);
  });
  $('btn-quit').addEventListener('click', () => {
    cancelAnimationFrame(state.raf);
    show('screen-title');
  });
  document.addEventListener(
    'pointerdown',
    () => {
      sfx.unlock();
      if (!$('screen-battle').classList.contains('active')) sfx.music('menu');
    },
    { once: true }
  );
}

wire();
renderSelect();

// ?auto=rendy,owi,neon-alley jumps straight into a CPU vs CPU match (used for headless checks)
if (params.get('auto')) {
  const [a, b, st] = params.get('auto').split(',');
  state.pick = [a || 'rendy', b || 'nadia'];
  state.stage = st || 'neon-alley';
  state.mode = 'watch';
  startBattle();
}
