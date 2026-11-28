import { Sfx } from '../audio.js';
import { FIGHTER_ORDER, FIGHTERS } from '../characters.js';
import { H, TICK } from '../engine/data.js';
import { Engine } from '../engine/engine.js';
import { FighterAI } from './ai.js';
import { Input } from './input.js';
import { GameRenderer, loadFighterArt, loadStage } from './render.js';
import * as ui from './ui.js';
import { createStage3D } from './stage3d.js';
import { NetClient } from '../net/client.js';
import { RollbackSession, packInput } from '../net/rollback.js';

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
  mode: 'cpu', // cpu | local | watch | online
  level: 'normal',
  pick: [FIGHTER_ORDER[0], FIGHTER_ORDER[1]],
  slot: 0,
  stage: STAGES[0].id,
  engine: null,
  raf: 0,
  acc: 0,
  last: 0,
  net: null, // NetClient while in online mode
  session: null, // RollbackSession during an online match
  room: null, // { code, slot, peer, ready: [bool, bool] }
  paused: false,
};

// WebGL arena behind the boot / title / lobby screens (null without WebGL: flat CSS backdrop instead)
const headless = Boolean(params.get('auto') || params.get('ff'));
let stage3d = null;
if (!headless && !params.has('flat')) {
  try {
    stage3d = createStage3D($('stage3d'));
  } catch (err) {
    console.warn('3D menu disabled:', err);
  }
}
document.body.classList.toggle('has3d', Boolean(stage3d));

function show(id) {
  stage3d?.setActive(id === 'screen-title' || id === 'screen-online');
  if (id !== 'screen-battle') document.body.classList.remove('overlay-open');
  document.querySelectorAll('.screen').forEach((s) => s.classList.toggle('active', s.id === id));
  if (id !== 'screen-battle' && id !== 'screen-vs') sfx.music('menu');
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
      sfx.voice(id, 'select');
      if (state.mode === 'online') state.net.send({ t: 'pick', id });
      else if (state.slot === 0) state.slot = 1;
      renderSelect();
    });
    grid.appendChild(tile);
  }
  for (const i of [0, 1]) ui.fillPick(i, state.pick[i]);
  $('slot-hint').textContent = state.mode === 'online' ? onlineHint() : state.slot === 0 ? 'Pilih karakter P1' : state.mode === 'local' ? 'Pilih karakter P2' : 'Pilih lawan (CPU)';
  const stages = $('stages');
  stages.innerHTML = '';
  for (const st of STAGES) {
    const b = document.createElement('button');
    b.className = `chip${st.id === state.stage ? ' on' : ''}`;
    b.textContent = st.name;
    b.style.backgroundImage = `linear-gradient(180deg, transparent 40%, rgba(0,0,0,0.75)), url(assets/stages/${st.id}_far.webp)`;
    b.disabled = state.mode === 'online' && state.room?.slot !== 0;
    b.addEventListener('click', () => {
      sfx.play('ui');
      state.stage = st.id;
      if (state.mode === 'online') state.net.send({ t: 'stage', id: st.id });
      renderSelect();
    });
    stages.appendChild(b);
  }
}

function openSelect(mode) {
  state.mode = mode;
  state.slot = mode === 'online' ? state.room.slot : 0;
  $('select-title').textContent = mode === 'local' ? 'LOCAL 2P' : mode === 'watch' ? 'CPU vs CPU' : mode === 'online' ? `ONLINE • VS ${state.room.peerName || 'LAWAN'}` : 'VS CPU';
  $('level-row').classList.toggle('hidden', mode === 'local' || mode === 'online');
  $('btn-swap').classList.toggle('hidden', mode === 'online');
  $('btn-fight').textContent = mode === 'online' ? 'SIAP!' : 'FIGHT!';
  if (mode === 'online') {
    state.room.ready = [false, false];
    state.net.send({ t: 'pick', id: state.pick[state.slot] });
    if (state.room.slot === 0) state.net.send({ t: 'stage', id: state.stage });
  }
  renderSelect();
  show('screen-select');
}

// --- battle --------------------------------------------------------------------------

async function startBattle() {
  cancelAnimationFrame(state.raf);
  sfx.unlock();
  sfx.play('confirm');
  const [p1, p2] = state.pick;
  const loads = [
    ...[p1, p2].filter((id) => !renderer.art[id]).map(async (id) => (renderer.art[id] = await loadFighterArt(id))),
    loadStage(state.stage).then((s) => (renderer.stage = s)),
  ];
  if (params.get('ff') || params.get('auto')) await Promise.all(loads);
  else {
    const stageName = STAGES.find((s) => s.id === state.stage)?.name || '';
    await ui.playVs({ ids: [p1, p2], stageName, ready: loads, sfx, show });
  }
  state.engine = new Engine(p1, p2);
  renderer.reset();
  $('net-info').classList.toggle('hidden', state.mode !== 'online');
  input.twoPlayer = state.mode === 'local';
  input.clear();
  ai.forEach((a) => a.setLevel(state.level));
  $('result').classList.add('hidden');
  $('pause').classList.add('hidden');
  state.paused = false;
  document.body.classList.remove('overlay-open');
  document.body.classList.toggle('touch-hidden', state.mode === 'watch');
  show('screen-battle');
  sfx.music('battle');
  renderer.handle(state.engine.consumeEvents(), state.engine);
  state.session = state.mode === 'online' ? new RollbackSession(state.engine, state.room.slot, { delay: state.room.delay }) : null;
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
  if ((portrait.matches || state.paused) && state.mode !== 'online') {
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
    if (state.session) {
      onlineStep(eng);
      continue;
    }
    const p1 = state.mode === 'watch' ? ai[0].compute(eng, 0) : input.getP1();
    const p2 = state.mode === 'local' ? input.getP2() : ai[1].compute(eng, 1);
    eng.step(p1, p2);
    renderer.handle(eng.consumeEvents(), eng);
    renderer.tick(eng);
  }
  // Fell behind the peer (tab was hidden, slow phone): run one extra frame to catch up
  if (state.session && state.session.advantage() <= -2) onlineStep(eng);
  if (state.session) showNetInfo();
  renderer.render(eng);
  if (params.get('auto')) document.title = `f${eng.frame} ${eng.phase} ${eng.fighters[0].hp}/${eng.fighters[1].hp} ${eng.fighters[0].state}/${eng.fighters[1].state}`;
  if (eng.phase === 'over' && eng.phaseFrame > 150 && $('result').classList.contains('hidden')) {
    const w = eng.winner;
    $('result-name').textContent = w < 0 ? 'DRAW!' : `${FIGHTERS[eng.fighters[w].id].name} WINS!`;
    if (w >= 0) $('result-img').src = `assets/fighters/${eng.fighters[w].id}/portrait.webp`;
    $('btn-rematch').textContent = 'REMATCH';
    $('btn-rematch').disabled = false;
    ui.fillResult(renderer.stats, eng.fighters.map((f) => f.id));
    $('result').classList.remove('hidden');
    document.body.classList.add('overlay-open');
    // The announcer speaks to you in single-player and online matches
    const me = state.mode === 'online' ? state.room?.slot : state.mode === 'cpu' ? 0 : -1;
    if (me >= 0 && w >= 0) setTimeout(() => sfx.play(w === me ? 'ann_youwin' : 'ann_youlose'), 400);
    if (me >= 0 && w >= 0 && w !== me) setTimeout(() => sfx.play('jingle_lose', 0.8), 900);
  }
  state.raf = requestAnimationFrame(loop);
}

// --- online -------------------------------------------------------------------------------

/** One online frame: send our input, roll back if the peer's inputs proved a prediction wrong. */
function onlineStep(eng) {
  const s = state.session;
  if (s.shouldWait()) return;
  const res = s.tick(packInput(input.getP1()));
  if (!res) return; // waiting for the peer
  state.net.send({ t: 'in', ...res.send });
  for (const sum of s.takeOutbox()) state.net.send({ t: 'sum', ...sum });
  renderer.handle(res.events, eng);
  renderer.tick(eng);
}

function showNetInfo() {
  const s = state.session;
  const el = $('net-info');
  const ping = Math.round(state.net.rtt);
  const stalled = s.frame + 1 - s.remoteConfirmed > s.maxRollback;
  el.textContent = s.desyncAt ? `DESYNC @${s.desyncAt}` : stalled ? `MENUNGGU LAWAN... ${ping}ms` : `PING ${ping}ms`;
  el.classList.toggle('warn', Boolean(s.desyncAt) || stalled || ping > 150);
}

function onlineHint() {
  const r = state.room;
  if (!r?.peer) return 'Menunggu lawan masuk room...';
  if (r.ready[r.slot]) return 'Kamu siap! Menunggu lawan...';
  if (r.ready[1 - r.slot]) return 'Lawan sudah siap. Pilih karakter lalu tekan SIAP!';
  return `Kamu ${r.slot === 0 ? 'P1 (kiri)' : 'P2 (kanan)'} • pilih karakter lalu tekan SIAP!` + (r.slot === 0 ? ' • kamu yang pilih stage' : '');
}

function onlineStatus(text, showLobby = true) {
  $('online-status').textContent = text;
  $('lobby-box').classList.toggle('hidden', !showLobby);
}

const NAME_KEY = 'street_brawl_name_v1';
function playerName() {
  try {
    const saved = localStorage.getItem(NAME_KEY);
    if (saved) return saved;
  } catch {}
  return `Petarung-${Math.floor(100 + Math.random() * 900)}`;
}

const lobby = { players: [], inviting: null, searching: false };

function drawLobby() {
  ui.renderLobby(lobby.players, {
    inviting: lobby.inviting,
    onInvite: (id) => {
      lobby.inviting = id;
      state.net?.send({ t: 'invite', to: id });
      drawLobby();
    },
  });
  $('btn-quick').textContent = lobby.searching ? 'BATAL CARI' : 'CARI LAWAN ACAK';
}

const LOBBY_TEXT = 'Pilih pemain yang online lalu tekan AJAK, atau cari lawan acak.';

/** Back to the online lobby after the room ended (peer left, connection lost). */
function backToLobby(text) {
  cancelAnimationFrame(state.raf);
  state.raf = 0;
  state.session = null;
  state.room = null;
  state.mode = 'online';
  show('screen-online');
  lobby.inviting = null;
  lobby.searching = false;
  drawLobby();
  onlineStatus(text);
}

async function openOnline(joinCode) {
  state.mode = 'online';
  state.room = null;
  show('screen-online');
  lobby.inviting = null;
  lobby.searching = false;
  $('player-name').value = playerName();
  drawLobby();
  onlineStatus('Menghubungkan ke server...', false);
  if (!state.net) {
    state.net = new NetClient();
    wireNet(state.net);
  }
  try {
    await state.net.connect();
  } catch {
    onlineStatus('Server online tidak bisa dihubungi. Coba lagi nanti.', false);
    return;
  }
  state.net.send({ t: 'hello', name: $('player-name').value });
  onlineStatus(LOBBY_TEXT);
  if (joinCode) state.net.send({ t: 'join', code: joinCode });
}

function leaveOnline() {
  state.net?.send({ t: 'leave' });
  state.net?.close();
  state.net = null;
  state.room = null;
  state.session = null;
}

function wireNet(net) {
  net.on('queue', () => {
    lobby.searching = true;
    drawLobby();
    onlineStatus('Mencari lawan acak... pemain lain juga bisa langsung mengajakmu.');
  });
  net.on('error', (m) => onlineStatus(m.msg));
  net.on('hello', (m) => {
    $('player-name').value = m.name;
    try {
      localStorage.setItem(NAME_KEY, m.name);
    } catch {}
  });
  net.on('lobby', (m) => {
    lobby.players = m.players;
    if (lobby.inviting && !m.players.some((p) => p.id === lobby.inviting && p.status !== 'main')) lobby.inviting = null;
    if ($('screen-online').classList.contains('active')) drawLobby();
  });
  net.on('invite_sent', (m) => onlineStatus(`Ajakan terkirim ke ${m.name}. Menunggu jawaban...`));
  net.on('invite_declined', (m) => {
    lobby.inviting = null;
    drawLobby();
    onlineStatus(m.name ? `${m.name} belum mau mabar. Coba ajak yang lain.` : LOBBY_TEXT);
  });
  net.on('invite_failed', (m) => {
    lobby.inviting = null;
    drawLobby();
    onlineStatus(m.msg);
  });
  net.on('invite_cancelled', () => ui.closeInvite());
  net.on('invite', async (m) => {
    // Busy fighting or already in a room: politely decline on the player's behalf
    if (state.room || !$('screen-online').classList.contains('active')) return net.send({ t: 'invite_reply', from: m.from, accept: false });
    const ok = await ui.askInvite(m.name, sfx);
    if (ok === null) return;
    net.send({ t: 'invite_reply', from: m.from, accept: ok });
    if (ok) onlineStatus(`Masuk ke pertandingan dengan ${m.name}...`);
  });
  net.on('room', (m) => {
    state.room = { code: m.code, slot: m.slot, peer: false, ready: [false, false], delay: 2 };
    lobby.searching = false;
    lobby.inviting = null;
  });
  net.on('peer', (m) => {
    state.room.peer = true;
    state.room.peerName = m.name || '';
    ui.closeInvite();
    sfx.play('confirm');
    openSelect('online');
  });
  net.on('pick', (m) => {
    if (!state.room) return;
    state.pick[m.slot] = m.id;
    state.room.ready = [false, false];
    if ($('screen-select').classList.contains('active')) renderSelect();
  });
  net.on('stage', (m) => {
    state.stage = m.id;
    if ($('screen-select').classList.contains('active')) renderSelect();
  });
  net.on('ready', (m) => {
    if (!state.room) return;
    state.room.ready[m.slot] = true;
    if ($('screen-select').classList.contains('active')) renderSelect();
  });
  net.on('start', (m) => {
    state.pick = [...m.picks];
    state.stage = m.stage || STAGES[0].id;
    state.room.delay = m.delay;
    state.room.ready = [false, false];
    startBattle();
  });
  net.on('in', (m) => state.session?.addRemoteInput(m.f, m.b, m.c, m.a));
  net.on('sum', (m) => state.session?.addRemoteSum(m.f, m.h));
  net.on('left', () => {
    if (state.mode !== 'online') return;
    if ($('screen-battle').classList.contains('active')) return endOnlineMatch('LAWAN KELUAR');
    backToLobby('Lawan keluar dari room.');
  });
  net.on('closed', () => {
    if (state.mode !== 'online' || state.net !== net) return;
    state.net = null;
    if ($('screen-battle').classList.contains('active')) return endOnlineMatch('KONEKSI TERPUTUS');
    backToLobby('Koneksi ke server terputus.');
  });
}

/** The match cannot continue: freeze it and offer the way back to the lobby. */
function endOnlineMatch(text) {
  cancelAnimationFrame(state.raf);
  state.raf = 0;
  state.session = null;
  state.room = null;
  $('result-name').textContent = text;
  $('result-img').removeAttribute('src');
  $('btn-rematch').disabled = true;
  $('result').classList.remove('hidden');
  document.body.classList.add('overlay-open');
}

/** Offline matches freeze while paused; an online match keeps running (the peer can't wait). */
function setPaused(on) {
  state.paused = on;
  input.clear();
  $('pause-note').textContent = state.mode === 'online' ? 'Mode online tidak bisa dijeda, pertandingan tetap berjalan.' : '';
  $('pause').classList.toggle('hidden', !on);
  document.body.classList.toggle('overlay-open', on || !$('result').classList.contains('hidden'));
  if (!on) state.last = performance.now();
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
  $('btn-online').addEventListener('click', () => openOnline());
  $('btn-quick').addEventListener('click', () => {
    if (lobby.searching) {
      state.net?.send({ t: 'cancel' });
      lobby.searching = false;
      drawLobby();
      onlineStatus(LOBBY_TEXT);
    } else state.net?.send({ t: 'quick' });
  });
  $('player-name').addEventListener('change', () => state.net?.send({ t: 'hello', name: $('player-name').value }));
  $('player-name').addEventListener('keydown', (e) => e.key === 'Enter' && e.target.blur());
  $('btn-share').addEventListener('click', async () => {
    const url = `${location.origin}${location.pathname}`;
    try {
      if (navigator.share) await navigator.share({ title: 'Street Brawl', text: 'Ayo mabar Street Brawl! Buka link ini lalu tekan ONLINE.', url });
      else {
        await navigator.clipboard.writeText(url);
        $('btn-share').textContent = 'LINK DISALIN!';
        setTimeout(() => ($('btn-share').textContent = 'AJAK TEMAN'), 2000);
      }
    } catch {}
  });
  $('btn-online-back').addEventListener('click', () => {
    if (lobby.inviting) state.net?.send({ t: 'invite_cancel' });
    leaveOnline();
    show('screen-title');
  });
  $('btn-local').addEventListener('click', () => openSelect('local'));
  $('btn-watch').addEventListener('click', () => openSelect('watch'));
  $('btn-select-back').addEventListener('click', () => {
    if (state.mode !== 'online') return show('screen-title');
    state.net?.send({ t: 'leave' });
    backToLobby('Kamu keluar dari room.');
  });
  $('btn-fight').addEventListener('click', () => {
    if (state.mode !== 'online') return startBattle();
    sfx.play('confirm');
    state.net.send({ t: 'ready' });
  });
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
  $('btn-rematch').addEventListener('click', () => {
    if (state.mode !== 'online') return startBattle();
    // Same fighters again: the match starts once the opponent also accepts
    state.net?.send({ t: 'ready' });
    $('btn-rematch').textContent = 'MENUNGGU LAWAN...';
    $('btn-rematch').disabled = true;
  });
  $('btn-reselect').addEventListener('click', () => {
    cancelAnimationFrame(state.raf);
    state.raf = 0;
    if (state.mode === 'online') {
      state.session = null;
      if (!state.room) return backToLobby('Cari lawan baru atau buat room.');
    }
    openSelect(state.mode);
  });
  $('btn-quit').addEventListener('click', () => setPaused(true));
  $('btn-resume').addEventListener('click', () => setPaused(false));
  $('btn-pause-settings').addEventListener('click', () => ui.openSettings());
  $('btn-pause-quit').addEventListener('click', () => {
    setPaused(false);
    cancelAnimationFrame(state.raf);
    state.raf = 0;
    if (state.mode === 'online') leaveOnline();
    show('screen-title');
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && $('screen-battle').classList.contains('active') && $('result').classList.contains('hidden')) setPaused(!state.paused);
  });
  $('btn-settings').addEventListener('click', () => ui.openSettings());
  ui.bindSettings(sfx, input);
  ui.bindUiSounds(sfx);
  if (!stage3d) ui.buildLineup();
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

// ?debug exposes the game state for automated checks (e.g. two-browser netcode tests)
if (params.has('debug')) window.sb = state;

// Loading screen first (skipped by the headless ?auto / ?ff checks); then ?room=ABCD joins an invite
ui.boot(sfx, { skip: headless, stages: STAGES.map((s) => s.id), stage3d }).then(() => {
  if (params.get('room')) openOnline(params.get('room').toUpperCase());
});

// ?auto=rendy,owi,neon-alley jumps straight into a CPU vs CPU match (used for headless checks)
if (params.get('auto')) {
  const [a, b, st] = params.get('auto').split(',');
  state.pick = [a || 'rendy', b || 'nadia'];
  state.stage = st || 'neon-alley';
  state.mode = 'watch';
  startBattle();
}
