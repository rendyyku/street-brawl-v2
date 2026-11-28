/**
 * v2 audio: CC0 samples (assets/audio, see CREDITS.md) through WebAudio, looping BGM,
 * and a synthesized signature stinger per fighter's ultimate.
 */
const BASE = 'assets/audio/';
// Same ?v= stamp as this module (tools/stamp.mjs), so replaced audio files are never served stale
const VERSION = new URL(import.meta.url).search;

const range = (name, n, from = 0) => Array.from({ length: n }, (_, i) => `sfx/${name}${i + from}.mp3`);

const SAMPLES = {
  hit_light: ['sfx/hit_light.mp3', ...range('punch_m', 5)],
  hit_heavy: ['sfx/hit_heavy.mp3', ...range('punch_h', 5)],
  hit_critical: ['sfx/hit_critical.mp3', ...range('blast', 3, 1)],
  whoosh: ['sfx/whoosh_1.mp3', 'sfx/whoosh_2.mp3', 'sfx/whoosh_3.mp3'],
  slash: ['sfx/slash_1.mp3', 'sfx/slash_2.mp3'],
  stomp: ['sfx/stomp.mp3'],
  slam: ['sfx/ko_impact.mp3'],
  fireball: ['sfx/fireball.mp3'],
  beam: ['sfx/beam.mp3'],
  explosion: ['sfx/explosion.mp3'],
  rush: ['sfx/whoosh_2.mp3'],
  block: ['sfx/block.mp3', ...range('guard', 3)],
  step: range('step', 4),
  bodyfall: range('bodyfall', 3),
  crowd: ['sfx/crowd_roar.mp3'],
  applause: ['sfx/applause.mp3'],
  ult_ready: ['sfx/ult_ready.mp3'],
  meter_ready: ['sfx/meter_ready.mp3'],
  charge: ['sfx/charge.mp3'],
  lightning: ['sfx/lightning.mp3'],
  vs_slam: ['sfx/vs_slam.mp3'],
  jingle_win: ['sfx/jingle_win.mp3'],
  jingle_lose: ['sfx/jingle_lose.mp3'],
  ui: ['sfx/ui_click.mp3'],
  ui_hover: ['sfx/ui_hover.mp3'],
  ui_back: ['sfx/ui_back.mp3'],
  confirm: ['sfx/ui_confirm.mp3', 'sfx/ui_ok.mp3'],
  coin: [1, 3, 5, 7].map((i) => `sfx/tim_coin${i}.mp3`),
  rev: ['sfx/tim_engine.mp3'],
  ann_go: ['sfx/ann_go.mp3'],
  ann_hurry: ['sfx/ann_hurry.mp3'],
  ann_timeover: ['sfx/ann_timeover.mp3'],
  ann_powerup: ['sfx/ann_powerup.mp3'],
  ann_youwin: ['sfx/ann_youwin.mp3'],
  ann_youlose: ['sfx/ann_youlose.mp3'],
  ann_ready: ['announcer/ready.mp3'],
  ann_round_1: ['announcer/round_1.mp3'],
  ann_round_2: ['announcer/round_2.mp3'],
  ann_round_3: ['announcer/round_3.mp3'],
  ann_final: ['announcer/final_round.mp3'],
  ann_double_ko: ['announcer/double_ko.mp3'],
  ann_draw: ['announcer/draw.mp3'],
  ann_perfect: ['announcer/perfect.mp3'],
  ann_fight: ['announcer/fight.mp3'],
  ann_ko: ['announcer/ko.mp3'],
  ann_winner: ['announcer/winner.mp3'],
};

/**
 * Per-fighter sound kits (CC0, built by .work/build_sfx.py). Played as `<id>_<kind>` keys:
 * sp = special move, proj = projectile, hit = extra layer on their strong hits, rush = ULTI 1,
 * ult = ULTI 2 signature, fx = sound for their ultimate's repeated effect.
 */
const KITS = {
  rendy: { sp: ['rendy_type1', 'rendy_type2'], proj: ['rendy_shot'], hit: ['rendy_zap1', 'rendy_zap2'], rush: ['rendy_type2'], ult: ['rendy_ult'], fx: ['rendy_zap1'] },
  nadia: { sp: ['nadia_bell1', 'nadia_bell2'], proj: ['nadia_magic'], hit: ['nadia_petal1', 'nadia_petal2'], rush: ['nadia_sparkle'], ult: ['nadia_bloom'], fx: ['nadia_petal1', 'nadia_petal2'] },
  owi: { sp: ['owi_hammer', 'owi_metal1'], proj: ['owi_clang'], hit: ['owi_metal1', 'owi_metal2', 'owi_clang'], rush: ['owi_roller'], ult: ['owi_break'], fx: ['owi_slam'] },
  ganjar: { sp: ['ganjar_bell'], proj: ['ganjar_horn', 'ganjar_bell'], hit: ['ganjar_tap'], rush: ['ganjar_spokes'], ult: ['ganjar_bell'], fx: ['ganjar_spokes'] },
  reza: { sp: ['reza_draw', 'reza_blade1'], proj: ['reza_blade2'], hit: ['reza_clash', 'reza_blade1'], rush: ['reza_horn'], ult: ['reza_horn'], fx: ['reza_blade1', 'reza_blade2'] },
  owo: { sp: ['owo_fire1', 'owo_burst'], proj: ['owo_fire2'], hit: ['owo_fire1', 'owo_fire2'], rush: ['owo_flame'], ult: ['owo_flame'], fx: ['owo_fire1', 'owo_fire2', 'owo_burst'] },
  timothy: { sp: ['tim_chips'], proj: ['tim_coin1', 'tim_coin5'], hit: ['tim_collide', 'tim_coin3'], rush: ['tim_engine'], ult: ['tim_coin7'], fx: ['tim_coin1', 'tim_coin3'] },
};
for (const [id, kit] of Object.entries(KITS)) {
  for (const [kind, names] of Object.entries(kit)) SAMPLES[`${id}_${kind}`] = names.map((n) => `sfx/${n}.mp3`);
}

/**
 * Meme voice lines per fighter (assets/audio/voice, see CREDITS.md). Kinds: select (picked / VS screen),
 * intro (round 1 taunt), sp (special), rush (ULTI 1), ult (ULTI 2 cut-in), combo (8-hit combo),
 * hurt (took a big hit), car (Timothy's supercar dash), win (match won), ko (round lost).
 * The number is how many variants exist: `<id>_<kind>.mp3`, `<id>_<kind>2.mp3`, ...
 */
const VOICES = {
  rendy: { select: 1, combo: 1, win: 1 },
  nadia: { select: 2, intro: 1, sp: 3, rush: 2, ult: 2, combo: 2, hurt: 3, win: 2, ko: 2 }, // CC0 female voice packs
  owi: { select: 1, intro: 1, sp: 1, rush: 2, ult: 1, combo: 2, hurt: 1, win: 3, ko: 2 },
  ganjar: { select: 1, intro: 1, rush: 1, ult: 1, win: 1, ko: 1 },
  owo: { select: 1, intro: 1, sp: 1, rush: 1, ult: 2, combo: 1, win: 1, ko: 1 },
  reza: { select: 1, intro: 1, sp: 1, rush: 1, ult: 1, combo: 1, hurt: 1, win: 2, ko: 1 },
  timothy: { select: 1, intro: 1, sp: 1, car: 1, rush: 2, ult: 1, win: 2, ko: 1 },
};
const voiceFile = (id, kind, n) => `voice/${id}_${kind}${n > 1 ? n : ''}.mp3`;

export const MUSIC = {
  battle: 'bgm/battle_rock.mp3',
  boss: 'bgm/battle_epic.mp3',
  menu: 'bgm/menu.mp3',
};

const VOLUME_KEY = 'street_brawl_volume_v1';

export class Sfx {
  constructor() {
    this.ctx = null;
    this.buffers = new Map();
    this.musicSrc = null;
    this.musicKey = null;
    this.volume = { master: 0.85, sfx: 0.9, music: 0.4, voice: 1 };
    try {
      Object.assign(this.volume, JSON.parse(localStorage.getItem(VOLUME_KEY) || '{}'));
    } catch {
      // private mode / blocked storage: keep defaults
    }
  }

  /** Creates the audio graph (suspended until a user gesture) so files can decode while the game loads. */
  init() {
    if (this.ctx) return true;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.connect(this.ctx.destination);
    this.sfxBus = this.ctx.createGain();
    this.sfxBus.connect(this.master);
    this.musicBus = this.ctx.createGain();
    this.musicBus.connect(this.master);
    this.voiceBus = this.ctx.createGain();
    this.voiceBus.connect(this.sfxBus);
    this.applyVolume();
    return true;
  }

  /** Every sample and voice line; `onProgress(done, total)` drives the loading screen. */
  preload(onProgress = () => {}) {
    if (!this.init()) return Promise.resolve();
    const files = [...new Set(Object.values(SAMPLES).flat())];
    for (const [id, kinds] of Object.entries(VOICES)) {
      for (const [k, n] of Object.entries(kinds)) for (let i = 1; i <= n; i++) files.push(voiceFile(id, k, i));
    }
    let done = 0;
    return Promise.all(files.map((f) => this.load(f).then(() => onProgress(++done, files.length))));
  }

  unlock() {
    if (!this.ctx) {
      this.init();
      this.preload();
    }
    if (this.ctx?.state === 'suspended') this.ctx.resume().catch(() => {});
  }

  setVolume(kind, value) {
    this.volume[kind] = Math.max(0, Math.min(1, value));
    this.applyVolume();
    try {
      localStorage.setItem(VOLUME_KEY, JSON.stringify(this.volume));
    } catch {
      // not persisted, still applied
    }
  }

  applyVolume() {
    if (!this.ctx) return;
    this.master.gain.value = this.volume.master;
    this.sfxBus.gain.value = this.volume.sfx;
    this.musicBus.gain.value = this.volume.music;
    this.voiceBus.gain.value = this.volume.voice * 1.3;
  }

  has(name) {
    return Boolean(SAMPLES[name]);
  }

  /** Kit sound of a fighter (`kit('owi', 'sp')`), silently nothing when the fighter has none. */
  kit(id, kind, gain = 1) {
    return this.play(`${id}_${kind}`, gain);
  }

  load(path) {
    if (!this.ctx) return Promise.resolve(null);
    if (this.buffers.has(path)) return Promise.resolve(this.buffers.get(path));
    const p = fetch(BASE + path + VERSION)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(r.status))))
      .then((d) => this.ctx.decodeAudioData(d))
      .catch((err) => {
        console.warn(`audio: could not load ${path}`, err?.message || err);
        return null;
      })
      .then((buf) => {
        this.buffers.set(path, buf);
        return buf;
      });
    this.buffers.set(path, p);
    return p;
  }

  play(name, gain = 1) {
    if (!this.ctx) return false;
    if (name.startsWith('ult_') && !SAMPLES[name]) {
      this.stinger(name.slice(4));
      this.play('explosion');
      return true;
    }
    const files = SAMPLES[name];
    if (!files) return false;
    const buf = this.buffers.get(files[Math.floor(Math.random() * files.length)]);
    if (!(buf instanceof AudioBuffer)) {
      // Synth fallbacks while the real samples are still decoding
      if (name === 'rev') this.revSynth(0);
      return false;
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = 0.95 + Math.random() * 0.1;
    if (gain !== 1) {
      const g = this.ctx.createGain();
      g.gain.value = gain;
      src.connect(g);
      g.connect(this.sfxBus);
    } else src.connect(this.sfxBus);
    src.start();
    return true;
  }

  /**
   * Fighter voice line. One at a time: a new line cuts the previous one off, except `soft`
   * lines (specials, taunts), which are skipped while another line is still playing.
   */
  voice(id, kind, soft = false) {
    const n = VOICES[id]?.[kind];
    if (!this.ctx || !n) return false;
    if (soft && this.ctx.currentTime < (this.voiceEnd || 0) + 1.5) return false;
    const buf = this.buffers.get(voiceFile(id, kind, 1 + Math.floor(Math.random() * n)));
    if (!(buf instanceof AudioBuffer)) return false;
    try {
      this.voiceSrc?.stop();
    } catch {
      // already stopped
    }
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.connect(this.voiceBus);
    src.start();
    this.voiceSrc = src;
    this.voiceEnd = this.ctx.currentTime + buf.duration;
    return true;
  }

  tone(freq, endFreq, dur, type = 'square', gain = 0.12, delay = 0) {
    const t0 = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (endFreq !== freq) o.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), t0 + dur);
    g.gain.setValueAtTime(gain, t0);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
    o.connect(g);
    g.connect(this.sfxBus);
    o.start(t0);
    o.stop(t0 + dur);
  }

  /** Signature ultimate jingles: each fighter gets a motif that matches their theme. */
  stinger(id) {
    if (id === 'nadia') {
      // Harp-like blooming arpeggio
      [523.25, 659.25, 783.99, 1046.5, 1318.5, 1568].forEach((f, i) => this.tone(f, f * 1.01, 0.5, 'triangle', 0.12, i * 0.07));
      this.tone(261.6, 523.25, 0.9, 'sine', 0.1, 0.1);
    } else if (id === 'owi') {
      // Hammer clangs + brass-like rise
      [0, 0.14, 0.28].forEach((d) => this.tone(1240, 900, 0.1, 'square', 0.12, d));
      this.tone(98, 196, 0.8, 'sawtooth', 0.16, 0.42);
      this.tone(147, 294, 0.8, 'sawtooth', 0.1, 0.42);
    } else if (id === 'timothy') {
      // Cash register "ka-ching" into a supercar engine rev
      this.tone(2637, 2637, 0.06, 'square', 0.12, 0);
      this.tone(3520, 3520, 0.25, 'triangle', 0.12, 0.07);
      this.revSynth(0.35);
    } else if (id === 'owo') {
      // Upbeat "joget" dance riff over a fire roar
      [392, 523, 659, 523, 784, 659, 880].forEach((f, i) => this.tone(f, f, 0.1, 'square', 0.1, i * 0.08));
      [0, 0.16, 0.32, 0.48].forEach((d) => this.tone(90, 50, 0.12, 'sine', 0.2, d));
      this.tone(60, 30, 0.9, 'sawtooth', 0.12, 0.6);
    } else if (id === 'reza') {
      // War horn + legion drums
      this.tone(110, 110, 0.9, 'sawtooth', 0.14, 0);
      this.tone(165, 165, 0.9, 'sawtooth', 0.08, 0);
      [0.15, 0.35, 0.55, 0.65, 0.75].forEach((d) => this.tone(70, 40, 0.18, 'square', 0.18, d));
    } else if (id === 'ganjar') {
      // Starting pistol + fast rising runner motif
      this.tone(2000, 200, 0.08, 'square', 0.2, 0);
      [392, 494, 587, 784, 988].forEach((f, i) => this.tone(f, f, 0.09, 'square', 0.1, 0.12 + i * 0.06));
    } else {
      // Terminal key chirps + bass drop
      [880, 1174, 987, 1318, 1760, 1568].forEach((f, i) => this.tone(f, f, 0.045, 'square', 0.1, i * 0.04));
      this.tone(140, 45, 0.6, 'sawtooth', 0.2, 0.26);
    }
  }

  /** Supercar engine rev: rising sawtooth through a low-pass sweep. */
  revSynth(delay = 0) {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + delay;
    const o = this.ctx.createOscillator();
    const f = this.ctx.createBiquadFilter();
    const g = this.ctx.createGain();
    o.type = 'sawtooth';
    o.frequency.setValueAtTime(70, t0);
    o.frequency.exponentialRampToValueAtTime(260, t0 + 0.45);
    o.frequency.exponentialRampToValueAtTime(120, t0 + 0.7);
    f.type = 'lowpass';
    f.frequency.setValueAtTime(600, t0);
    f.frequency.exponentialRampToValueAtTime(2400, t0 + 0.45);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.16, t0 + 0.08);
    g.gain.exponentialRampToValueAtTime(0.001, t0 + 0.75);
    o.connect(f);
    f.connect(g);
    g.connect(this.sfxBus);
    o.start(t0);
    o.stop(t0 + 0.8);
  }

  async music(key) {
    if (!this.ctx || this.musicKey === key) return;
    this.musicKey = key;
    if (this.musicSrc) {
      try {
        this.musicSrc.stop();
      } catch {
        // already stopped
      }
      this.musicSrc = null;
    }
    const buf = await this.load(MUSIC[key] || MUSIC.battle);
    if (!(buf instanceof AudioBuffer) || this.musicKey !== key) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    src.connect(this.musicBus);
    src.start();
    this.musicSrc = src;
  }
}
