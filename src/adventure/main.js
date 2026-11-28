import { Sfx } from '../audio.js';
import { FIGHTER_ORDER, FIGHTERS } from '../characters.js';
import { TICK } from '../engine/data.js';
import { Engine, emptyInput } from '../engine/engine.js';
import { FighterAI } from '../game/ai.js';
import { Input } from '../game/input.js';
import { GameRenderer, loadFighterArt, loadStage } from '../game/render.js';
import { Brawl } from './brawl.js';
import { AdventureRenderer } from './render.js';
import { fillLine, levelFor, WORLDS } from './worlds.js';

const $ = (id) => document.getElementById(id);
const SAVE_KEY = 'street_brawl_adventure_v1';
const params = new URLSearchParams(location.search);

const sfx = new Sfx();
const input = new Input();
const canvas = $('game');
const advRenderer = new AdventureRenderer(canvas, sfx);
const fightRenderer = new GameRenderer(canvas, sfx);
const bossAI = new FighterAI('hard');

const state = { hero: null, worldIndex: -1, mode: null, game: null, engine: null, raf: 0, acc: 0, last: 0, art: {}, world: null };

function load(src) {
  return new Promise((res) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = () => res(null);
    img.src = src;
  });
}

function loadSave() {
  try {
    return JSON.parse(localStorage.getItem(SAVE_KEY)) || {};
  } catch {
    return {};
  }
}

function save(data) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    // Progress just won't persist (private mode)
  }
}

/** Worlds the chosen hero must clear: every world except their own. */
function routeFor(heroId) {
  return WORLDS.map((w, i) => ({ ...w, index: i })).filter((w) => w.boss !== heroId);
}

function show(id) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
}

// --- hero select -----------------------------------------------------------------------

function renderHeroSelect() {
  const grid = $('heroes');
  grid.innerHTML = '';
  const progress = loadSave();
  for (const id of FIGHTER_ORDER) {
    const F = FIGHTERS[id];
    const b = document.createElement('button');
    b.className = 'tile';
    const img = document.createElement('img');
    img.src = `assets/fighters/${id}/portrait.webp`;
    img.alt = F.name;
    const name = document.createElement('b');
    name.textContent = F.name;
    const sub = document.createElement('small');
    const done = (progress[id] || []).length;
    sub.textContent = done ? `${done}/${routeFor(id).length} dunia` : F.title;
    b.append(img, name, sub);
    b.addEventListener('click', () => {
      sfx.unlock();
      sfx.play('confirm');
      state.hero = id;
      openMap();
    });
    grid.appendChild(b);
  }
}

// --- world map -------------------------------------------------------------------------

function openMap() {
  const route = routeFor(state.hero);
  const cleared = new Set(loadSave()[state.hero] || []);
  $('map-hero').textContent = FIGHTERS[state.hero].name;
  const list = $('worlds');
  list.innerHTML = '';
  route.forEach((w, i) => {
    const unlocked = i === 0 || cleared.has(route[i - 1].boss);
    const b = document.createElement('button');
    b.className = `world${cleared.has(w.boss) ? ' done' : ''}`;
    b.disabled = !unlocked;
    b.style.backgroundImage = `linear-gradient(90deg, rgba(7,6,15,0.92), rgba(7,6,15,0.35)), url(assets/fighters/${w.boss}/domain.webp)`;
    const title = document.createElement('b');
    title.textContent = `${i + 1}. ${w.name}`;
    const sub = document.createElement('small');
    sub.textContent = unlocked ? `${w.tagline} • Bos: ${FIGHTERS[w.boss].name}${cleared.has(w.boss) ? ' ✓' : ''}` : '🔒 Kalahkan bos sebelumnya';
    b.append(title, sub);
    b.addEventListener('click', () => {
      sfx.play('confirm');
      startWorld(w.index);
    });
    list.appendChild(b);
  });
  const allDone = route.every((w) => cleared.has(w.boss));
  $('map-ending').classList.toggle('hidden', !allDone);
  show('screen-map');
  sfx.music('menu');
}

// --- dialogue --------------------------------------------------------------------------

function dialogue(lines, done) {
  const world = WORLDS[state.worldIndex];
  const heroName = FIGHTERS[state.hero].name;
  const bossName = FIGHTERS[world.boss].name;
  let i = 0;
  let typing = null;
  const box = $('dialog');
  box.classList.remove('hidden');
  const showLine = () => {
    const [who, raw] = lines[i];
    const text = fillLine(raw, heroName, bossName);
    const speaker = who === 'boss' ? world.boss : who === 'hero' ? state.hero : null;
    $('dlg-portrait').classList.toggle('hidden', !speaker);
    if (speaker) $('dlg-portrait').src = `assets/fighters/${speaker}/portrait.webp`;
    $('dlg-name').textContent = speaker ? FIGHTERS[speaker].name : 'NARATOR';
    $('dlg-name').style.color = speaker ? FIGHTERS[speaker].theme.primary : '#94a3b8';
    box.classList.toggle('right', who === 'hero');
    let n = 0;
    clearInterval(typing);
    typing = setInterval(() => {
      n += 2;
      $('dlg-text').textContent = text.slice(0, n);
      if (n >= text.length) {
        clearInterval(typing);
        typing = null;
      }
    }, 16);
  };
  const next = () => {
    if (typing) {
      clearInterval(typing);
      typing = null;
      $('dlg-text').textContent = fillLine(lines[i][1], heroName, bossName);
      return;
    }
    i += 1;
    sfx.play('ui');
    if (i >= lines.length) {
      box.classList.add('hidden');
      box.onclick = null;
      window.onkeydown = null;
      done();
      return;
    }
    showLine();
  };
  box.onclick = next;
  window.onkeydown = (e) => {
    if (['Enter', 'Space', 'KeyJ'].includes(e.code)) next();
  };
  showLine();
}

// --- world flow ------------------------------------------------------------------------

async function startWorld(index) {
  state.worldIndex = index;
  const w = WORLDS[index];
  cancelAnimationFrame(state.raf);
  if (!state.art[state.hero]) state.art[state.hero] = await loadFighterArt(state.hero);
  if (!state.art[w.boss]) state.art[w.boss] = await loadFighterArt(w.boss);
  const minions = await load(`assets/minions/${w.boss}.webp`);
  state.world = { ...w, domain: state.art[w.boss].domain, minions, portrait: state.art[state.hero].portrait };
  show('screen-play');
  // Draw the world behind the intro dialogue
  startBrawl(true);
  dialogue(w.intro, () => startBrawl(false));
}

function startBrawl(previewOnly) {
  cancelAnimationFrame(state.raf);
  state.mode = 'brawl';
  state.game = new Brawl(state.hero, levelFor(state.worldIndex), 7 + state.worldIndex);
  advRenderer.reset();
  input.clear();
  advRenderer.render(state.game, state.art[state.hero], state.world);
  if (previewOnly) return;
  sfx.music('battle');
  runLoop();
}

async function startBoss() {
  const w = WORLDS[state.worldIndex];
  state.mode = 'boss';
  fightRenderer.art[state.hero] = state.art[state.hero];
  fightRenderer.art[w.boss] = state.art[w.boss];
  fightRenderer.stage = await loadStage(['neon-alley', 'sunset-temple', 'harbor-arena', 'pasar-malam'][state.worldIndex % 4]);
  const e = new Engine(state.hero, w.boss);
  // Boss buffs scale with the world: more HP, a little more power
  const boss = e.fighters[1];
  boss.stats = { ...boss.stats, power: boss.stats.power * (1 + state.worldIndex * 0.03) };
  boss.maxHp = Math.round(boss.maxHp * (1.25 + state.worldIndex * 0.08));
  boss.hp = boss.maxHp;
  boss.trailHp = boss.hp;
  e.bossRage = false;
  state.engine = e;
  fightRenderer.reset();
  fightRenderer.handle(e.consumeEvents(), e);
  sfx.music('boss');
  runLoop();
}

function runLoop() {
  state.last = performance.now();
  state.acc = 0;
  state.raf = requestAnimationFrame(loop);
}

function loop(now) {
  state.acc += Math.min(60, now - state.last);
  state.last = now;
  const step = 1000 / TICK;
  while (state.acc >= step) {
    state.acc -= step;
    if (state.mode === 'brawl') tickBrawl();
    else if (state.mode === 'boss') tickBoss();
  }
  if (state.mode === 'brawl') advRenderer.render(state.game, state.art[state.hero], state.world);
  else if (state.mode === 'boss') fightRenderer.render(state.engine);
  if (state.mode) state.raf = requestAnimationFrame(loop);
}

function tickBrawl() {
  const g = state.game;
  g.step(input.getP1());
  advRenderer.handle(g.consumeEvents(), g, state.art[state.hero]);
  advRenderer.tick(g);
  if (g.state === 'cleared' && state.mode === 'brawl') {
    state.mode = null;
    dialogue(WORLDS[state.worldIndex].preBoss, startBoss);
  } else if (g.state === 'dead' && g.frame % 1 === 0 && !state.pendingRetry) {
    state.pendingRetry = true;
    setTimeout(() => {
      state.pendingRetry = false;
      retry('Kamu tumbang di tengah jalan...', () => startBrawl(false));
    }, 2000);
  }
}

function tickBoss() {
  const e = state.engine;
  e.step(input.getP1(), bossAI.compute(e, 1));
  const boss = e.fighters[1];
  // Rage phase at half HP: full meter and a callout
  if (!e.bossRage && boss.hp <= boss.maxHp / 2 && e.phase === 'fight') {
    e.bossRage = true;
    boss.meter = 100;
    fightRenderer.showComic(`${FIGHTERS[boss.id].name} MARAH!!`, 70, 80);
    fightRenderer.fx.spawn('aura', boss.x, boss.y, 1, { color: '#ef4444', life: 60 });
  }
  fightRenderer.handle(e.consumeEvents(), e);
  fightRenderer.tick(e);
  if (e.phase === 'over' && e.phaseFrame === 150) {
    state.mode = null;
    if (e.winner === 0) {
      const data = loadSave();
      const list = new Set(data[state.hero] || []);
      list.add(WORLDS[state.worldIndex].boss);
      data[state.hero] = [...list];
      save(data);
      dialogue(WORLDS[state.worldIndex].win, openMap);
    } else {
      retry(`${FIGHTERS[boss.id].name} terlalu kuat... coba lagi?`, startBoss);
    }
  }
}

function retry(text, again) {
  $('retry-text').textContent = text;
  $('retry').classList.remove('hidden');
  $('btn-retry').onclick = () => {
    $('retry').classList.add('hidden');
    again();
  };
  $('btn-retry-map').onclick = () => {
    $('retry').classList.add('hidden');
    cancelAnimationFrame(state.raf);
    state.mode = null;
    openMap();
  };
}

// --- wiring ----------------------------------------------------------------------------

input.bindTouch($('stick'), $('knob'), $('pad'));
$('btn-map-back').addEventListener('click', () => {
  renderHeroSelect();
  show('screen-heroes');
});
$('btn-quit').addEventListener('click', () => {
  cancelAnimationFrame(state.raf);
  state.mode = null;
  $('dialog').classList.add('hidden');
  openMap();
});
// Phones: fullscreen + landscape lock on the first tap, and no pinch / double-tap zoom (iOS ignores user-scalable=no)
document.addEventListener(
  'pointerdown',
  () => {
    sfx.unlock();
    if (matchMedia('(hover: none)').matches) {
      const el = document.documentElement;
      Promise.resolve(document.fullscreenElement ? null : el.requestFullscreen?.({ navigationUI: 'hide' }))
        .then(() => screen.orientation?.lock?.('landscape'))
        .catch(() => {});
    }
  },
  { once: true }
);
for (const t of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(t, (e) => e.preventDefault(), { passive: false });
document.addEventListener('touchmove', (e) => e.touches.length > 1 && e.preventDefault(), { passive: false });
renderHeroSelect();

// Headless check: ?check=hero,worldIndex,frames plays the brawl stage with a scripted mash and reports
if (params.get('check')) {
  const [hero, wi, frames] = params.get('check').split(',');
  state.hero = hero;
  (async () => {
    await startWorld(Number(wi));
    $('dialog').classList.add('hidden');
    startBrawl(true);
    const g = state.game;
    g.hero.x = g.level.waves[0].at + 5; // start inside the first wave
    for (let i = 0; i < Number(frames); i++) {
      const inp = { ...emptyInput(), right: i % 90 < 50, l: i % 6 === 0, sp: i % 120 === 60, up: i % 200 === 100 };
      g.step(inp);
      advRenderer.handle(g.consumeEvents(), g, state.art[state.hero]);
      advRenderer.tick(g);
    }
    advRenderer.render(g, state.art[state.hero], state.world);
    document.title = `f${g.frame} ${g.state} hp ${g.hero.hp} wave ${g.waveIndex} kills ${g.kills} x ${Math.round(g.hero.x)}`;
  })();
}
