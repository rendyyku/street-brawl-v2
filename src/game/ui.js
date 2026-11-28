/**
 * Menu-side presentation: boot loader, title lineup, select-screen fighter panels, the VS loading
 * screen, settings and result stats. Pure DOM; the game loop and match flow stay in main.js.
 */
import { FIGHTER_ORDER, FIGHTERS } from '../characters.js';
import { FIGHTER_STATS } from '../engine/data.js';

const $ = (id) => document.getElementById(id);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const TIPS = [
  'Mash L untuk auto-combo sampai launcher, lalu tahan atas untuk mengejar ke udara.',
  'Meter 50% = ULTI 1. Meter penuh = ULTI 2 dengan domain sinematik.',
  'Tahan arah mundur untuk block. Double-tap maju untuk dash.',
  'S + K = launcher. Lawan yang terlempar bisa di-juggle sampai mendarat.',
  'Mode ONLINE: bagikan kode room atau link undangan ke temanmu.',
  'Tiap jagoan punya suara, efek, dan ultimate yang berbeda. Coba semuanya!',
  'Di HP, putar ke landscape untuk arena layar penuh.',
];
const tip = () => TIPS[Math.floor(Math.random() * TIPS.length)];

function loadImg(src) {
  return new Promise((res) => {
    const img = new Image();
    img.onload = img.onerror = () => res(img);
    img.src = src;
  });
}

/**
 * Boot loader: preloads menu art, every fighter's splash and every sound with one progress bar,
 * then waits for a tap (the tap is also the gesture browsers need before audio may play).
 */
export async function boot(sfx, { skip = false, stages = [], stage3d = null } = {}) {
  const el = $('boot');
  if (!el) return;
  if (skip) {
    el.remove();
    document.body.classList.remove('booting');
    return;
  }
  $('boot-tip').textContent = tip();
  const tipTimer = setInterval(() => ($('boot-tip').textContent = tip()), 3500);
  const images = [
    'assets/ui/menu_bg.webp',
    'assets/ui/vs_bg.webp',
    'assets/ui/emblem.webp',
    ...FIGHTER_ORDER.flatMap((id) => [`assets/fighters/${id}/portrait.webp`, `assets/fighters/${id}/splash.webp`]),
    ...stages.map((id) => `assets/stages/${id}_far.webp`),
  ];
  let imgs = 0;
  let audio = [0, 1];
  const fill = $('boot-fill');
  const status = $('boot-status');
  const update = () => {
    const k = (imgs / images.length) * 0.45 + (audio[0] / audio[1]) * 0.55;
    fill.style.width = `${Math.round(k * 100)}%`;
    stage3d?.setProgress(k);
    status.textContent = imgs < images.length ? `MEMUAT PETARUNG... ${Math.round(k * 100)}%` : `MEMUAT SUARA... ${Math.round(k * 100)}%`;
  };
  await Promise.all([
    Promise.all(images.map((src) => loadImg(src).then(() => (imgs++, update())))),
    sfx.preload((done, total) => ((audio = [done, total]), update())),
  ]);
  fill.style.width = '100%';
  stage3d?.setProgress(1);
  stage3d?.ready();
  status.textContent = 'SIAP BERTARUNG!';
  const start = $('boot-start');
  start.classList.remove('hidden');
  await new Promise((r) => start.addEventListener('click', r, { once: true }));
  clearInterval(tipTimer);
  sfx.unlock();
  sfx.play('vs_slam');
  sfx.music('menu');
  stage3d?.toTitle();
  el.classList.add('out');
  await wait(500);
  el.remove();
  // Reveal the title only once the loader has faded, with its own entrance animation
  document.body.classList.remove('booting');
  const title = $('screen-title');
  title.style.animation = 'none';
  void title.offsetWidth;
  title.style.animation = '';
}

/** Title screen: the whole roster stands behind the menu and leans toward the pointer. */
export function buildLineup() {
  const box = $('lineup');
  const n = FIGHTER_ORDER.length;
  const mid = (n - 1) / 2;
  FIGHTER_ORDER.forEach((id, i) => {
    const img = new Image();
    img.src = `assets/fighters/${id}/splash.webp`;
    img.alt = '';
    const d = Math.abs(i - mid) / mid;
    img.style.left = `${1 + (i * 92) / (n - 1) - 6}%`;
    img.style.height = `${96 - d * 26}%`;
    img.style.zIndex = String(10 - Math.round(d * 6));
    img.style.animationDelay = `${-i * 0.45}s`;
    if (i > mid) img.style.transform = 'scaleX(-1)';
    box.appendChild(img);
  });
  $('screen-title').addEventListener('pointermove', (e) => {
    const dx = e.clientX / innerWidth - 0.5;
    box.style.transform = `translateX(${dx * -18}px) rotateY(${dx * 4}deg)`;
  });
}

const statRows = (id) => {
  const s = FIGHTER_STATS[id] || FIGHTER_STATS.rendy;
  const pct = (v, lo, hi) => `${Math.round(18 + Math.max(0, Math.min(1, (v - lo) / (hi - lo))) * 82)}%`;
  return [
    ['DARAH', pct(s.hp, 1320, 1470)],
    ['TENAGA', pct(s.power, 0.96, 1.07)],
    ['KECEPATAN', pct(s.walk + s.dash / 6, 5, 8.9)],
    ['LOMPAT', pct(-s.jump - s.gravity * 2, 15.2, 16.9)],
  ];
};

/** Big fighter panel on the select screen (splash art, name plate, stat bars, ultimate names). */
export function fillPick(i, id) {
  const F = FIGHTERS[id] || FIGHTERS.rendy;
  const img = $(`pick${i}-img`);
  if (img.dataset.id !== id) {
    img.dataset.id = id;
    img.src = `assets/fighters/${id}/splash.webp`;
    img.style.animation = 'none';
    void img.offsetWidth; // restart the pop-in
    img.style.animation = '';
  }
  $(`pick${i}-name`).textContent = F.name;
  $(`pick${i}-title`).textContent = F.title;
  $(`pick${i}-ult`).textContent = `ULTI 1: ${F.rushName} • ULTI 2: ${F.ultName}`;
  $(`pick${i}-stats`).innerHTML = statRows(id)
    .map(([k, v]) => `<div class="pp-stat"><span>${k}</span><i style="--v:${v}"></i></div>`)
    .join('');
}

/**
 * VS loading screen: both fighters crash in, the VS slams down with lightning, then it waits for
 * the match assets (`ready` promises) and at least `minMs` before zooming through to the fight.
 */
export async function playVs({ ids, stageName, ready, sfx, show, minMs = 3200 }) {
  for (const i of [0, 1]) {
    const F = FIGHTERS[ids[i]] || FIGHTERS.rendy;
    $(`vs-art${i}`).src = `assets/fighters/${F.id}/splash.webp`;
    $(`vs-name${i}`).textContent = F.name;
    $(`vs-title${i}`).textContent = F.title;
  }
  $('vs-stage').textContent = `STAGE • ${stageName}`;
  $('vs-tip').textContent = tip();
  const el = $('screen-vs');
  el.classList.remove('out');
  el.classList.add('shake');
  show('screen-vs'); // display:none -> block restarts every CSS animation
  const fill = $('vs-fill');
  fill.style.width = '0%';
  let done = 0;
  ready.forEach((p) => p.then(() => (fill.style.width = `${Math.round((++done / ready.length) * 100)}%`)));

  const timers = [
    setTimeout(() => sfx.play('whoosh'), 0),
    setTimeout(() => sfx.play('whoosh'), 160),
    setTimeout(() => {
      sfx.play('vs_slam');
      sfx.play('lightning', 0.7);
      navigator.vibrate?.(60);
    }, 600),
  ];
  // Each fighter calls out in turn; the second waits for the first line to finish
  let voicesDone = wait(0);
  await wait(950);
  if (sfx.voice(ids[0], 'select')) {
    const left = Math.max(0, (sfx.voiceEnd - sfx.ctx.currentTime) * 1000);
    voicesDone = wait(left + 150).then(() => sfx.voice(ids[1], 'select') && wait(Math.max(0, (sfx.voiceEnd - sfx.ctx.currentTime) * 1000 - 400)));
  } else voicesDone = wait(900).then(() => sfx.voice(ids[1], 'select'));
  await Promise.all([wait(minMs - 950), Promise.all(ready), Promise.race([voicesDone, wait(4200)])]);
  timers.forEach(clearTimeout);
  fill.style.width = '100%';
  el.classList.add('out');
  sfx.play('whoosh');
  await wait(420);
  el.classList.remove('shake', 'out');
}

// --- settings --------------------------------------------------------------------------------

const VIBRATE_KEY = 'street_brawl_vibrate_v1';

export function bindSettings(sfx, input) {
  const modal = $('settings');
  for (const range of modal.querySelectorAll('[data-vol]')) {
    const kind = range.dataset.vol;
    const out = range.nextElementSibling;
    const sync = () => (out.textContent = range.value);
    range.value = Math.round((sfx.volume[kind] ?? 1) * 100);
    sync();
    range.addEventListener('input', () => {
      sfx.setVolume(kind, range.value / 100);
      sync();
    });
    // Let the player hear the level they picked
    range.addEventListener('change', () => (kind === 'voice' ? sfx.voice(FIGHTER_ORDER[Math.floor(Math.random() * FIGHTER_ORDER.length)], 'select') : sfx.play('hit_heavy')));
  }
  const vib = $('opt-vibrate');
  let on = true;
  try {
    on = localStorage.getItem(VIBRATE_KEY) !== '0';
  } catch {}
  vib.checked = on;
  input.vibrate = on;
  vib.addEventListener('change', () => {
    input.vibrate = vib.checked;
    try {
      localStorage.setItem(VIBRATE_KEY, vib.checked ? '1' : '0');
    } catch {}
  });
  $('btn-settings-close').addEventListener('click', () => modal.classList.add('hidden'));
  modal.addEventListener('click', (e) => e.target === modal && modal.classList.add('hidden'));
}

export const openSettings = () => $('settings').classList.remove('hidden');

/** Hover tick for mouse users and a click for every menu button. */
export function bindUiSounds(sfx) {
  let last = null;
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const el = e.target.closest?.('.big, .chip, .tile, .icon-btn');
    if (el && el !== last && !el.disabled) sfx.play('ui_hover', 0.6);
    last = el;
  });
  document.addEventListener('click', (e) => {
    const el = e.target.closest?.('.big, .icon-btn');
    if (el && !['btn-fight', 'btn-rematch', 'boot-start'].includes(el.id)) sfx.play('ui');
  });
}

// --- online lobby ------------------------------------------------------------------------------

const STATUS = { online: 'ONLINE', cari: 'MENCARI LAWAN', main: 'SEDANG BERTANDING' };
const esc = (t) => String(t).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Online players with an invite button each; `inviting` is the id we are waiting on. */
export function renderLobby(players, { inviting, onInvite }) {
  const list = $('lobby-list');
  $('lobby-count').textContent = `${players.length} lainnya`;
  if (!players.length) {
    list.innerHTML = '<div class="lobby-empty">Belum ada pemain lain yang online.<br />Tekan <b>AJAK TEMAN</b> lalu kirim link-nya: begitu temanmu menekan ONLINE, namanya muncul di sini.</div>';
    return;
  }
  list.innerHTML = players
    .map((p) => {
      const busy = p.status === 'main';
      const label = inviting === p.id ? 'MENUNGGU...' : busy ? 'SIBUK' : 'AJAK';
      return `<div class="player"><span class="av">${esc(p.name[0] || '?').toUpperCase()}</span><div><b>${esc(p.name)}</b><small class="${p.status}">${STATUS[p.status] || ''}</small></div><button data-id="${esc(p.id)}" ${busy || inviting ? 'disabled' : ''}>${label}</button></div>`;
    })
    .join('');
  for (const b of list.querySelectorAll('button[data-id]')) b.addEventListener('click', () => onInvite(b.dataset.id));
}

let inviteTimer = 0;

/** Incoming invite popup with a countdown; resolves true (accept) or false (decline / timeout). */
export function askInvite(name, sfx, seconds = 15) {
  const modal = $('invite');
  $('invite-text').textContent = `${name} ngajak kamu mabar!`;
  modal.classList.remove('hidden');
  sfx.play('ult_ready', 0.8);
  navigator.vibrate?.([80, 60, 80]);
  const bar = $('invite-timer');
  const t0 = performance.now();
  return new Promise((resolve) => {
    const done = (v) => {
      clearInterval(inviteTimer);
      modal.classList.add('hidden');
      $('btn-invite-accept').onclick = $('btn-invite-decline').onclick = null;
      resolve(v);
    };
    clearInterval(inviteTimer);
    inviteTimer = setInterval(() => {
      const left = 1 - (performance.now() - t0) / (seconds * 1000);
      bar.style.width = `${Math.max(0, left) * 100}%`;
      if (left <= 0) done(false);
    }, 100);
    $('btn-invite-accept').onclick = () => done(true);
    $('btn-invite-decline').onclick = () => done(false);
    modal.cancel = () => done(null);
  });
}

export function closeInvite() {
  $('invite').cancel?.();
}

// --- result ------------------------------------------------------------------------------------

export function fillResult(stats, ids) {
  const rows = [
    ['hits', 'HIT'],
    ['damage', 'DAMAGE'],
    ['maxCombo', 'COMBO TERBAIK'],
    ['ults', 'ULTI'],
  ];
  const names = ids.map((id) => (FIGHTERS[id] || FIGHTERS.rendy).name);
  $('result-stats').innerHTML =
    `<span>${names[0]}</span><b></b><span>${names[1]}</span>` +
    rows.map(([k, label]) => `<span>${Math.round(stats[0][k])}</span><b>${label}</b><span>${Math.round(stats[1][k])}</span>`).join('');
}
