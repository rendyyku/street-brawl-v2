/**
 * v2 audio: CC0 samples (assets/audio, see CREDITS.md) through WebAudio, looping BGM,
 * and a synthesized signature stinger per fighter's ultimate.
 */
const BASE = 'assets/audio/';
// Same ?v= stamp as this module (tools/stamp.mjs), so replaced audio files are never served stale
const VERSION = new URL(import.meta.url).search;

const SAMPLES = {
  hit_light: ['sfx/hit_light.mp3'],
  hit_heavy: ['sfx/hit_heavy.mp3'],
  hit_critical: ['sfx/hit_critical.mp3'],
  whoosh: ['sfx/whoosh_1.mp3', 'sfx/whoosh_2.mp3', 'sfx/whoosh_3.mp3'],
  slash: ['sfx/slash_1.mp3', 'sfx/slash_2.mp3'],
  stomp: ['sfx/stomp.mp3'],
  slam: ['sfx/ko_impact.mp3'],
  fireball: ['sfx/fireball.mp3'],
  beam: ['sfx/beam.mp3'],
  explosion: ['sfx/explosion.mp3'],
  rush: ['sfx/whoosh_2.mp3'],
  block: ['sfx/block.mp3'],
  ui: ['sfx/ui_select.mp3'],
  confirm: ['sfx/ui_confirm.mp3'],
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
 * Meme voice lines per fighter (assets/audio/voice, see CREDITS.md). Kinds: intro (round 1 taunt),
 * sp (special), rush (ULTI 1), ult (ULTI 2 cut-in), win (match won), ko (round lost).
 * The number is how many variants exist: `<id>_<kind>.mp3`, `<id>_<kind>2.mp3`, ...
 */
const VOICES = {
  owi: { intro: 1, sp: 1, rush: 1, ult: 1, win: 1, ko: 1 },
  ganjar: { intro: 1, ult: 1, ko: 1 },
  owo: { intro: 1, sp: 1, rush: 1, ult: 1, win: 1, ko: 1 },
  reza: { sp: 1, rush: 1, ult: 1, win: 1 },
  timothy: { intro: 1, sp: 1, rush: 2, ult: 1, win: 2, ko: 1 },
};
const voiceFile = (id, kind, n) => `voice/${id}_${kind}${n > 1 ? n : ''}.mp3`;

export const MUSIC = {
  battle: 'bgm/battle_rock.mp3',
  boss: 'bgm/battle_epic.mp3',
  menu: 'bgm/menu.mp3',
};

export class Sfx {
  constructor() {
    this.ctx = null;
    this.buffers = new Map();
    this.musicSrc = null;
    this.musicKey = null;
    this.volume = { master: 0.85, sfx: 0.9, music: 0.4 };
  }

  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume.master;
      this.master.connect(this.ctx.destination);
      this.sfxBus = this.ctx.createGain();
      this.sfxBus.gain.value = this.volume.sfx;
      this.sfxBus.connect(this.master);
      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = this.volume.music;
      this.musicBus.connect(this.master);
      for (const files of Object.values(SAMPLES)) for (const f of files) this.load(f);
      for (const [id, kinds] of Object.entries(VOICES)) {
        for (const [k, n] of Object.entries(kinds)) for (let i = 1; i <= n; i++) this.load(voiceFile(id, k, i));
      }
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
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

  play(name) {
    if (!this.ctx) return;
    if (name === 'rev') {
      this.revSynth(0);
      return;
    }
    if (name === 'coin') {
      this.tone(1975, 1975, 0.05, 'square', 0.08, 0);
      this.tone(2637, 2637, 0.12, 'square', 0.08, 0.05);
      return;
    }
    if (name.startsWith('ult_')) {
      this.stinger(name.slice(4));
      this.play('explosion');
      return;
    }
    const files = SAMPLES[name];
    if (!files) return;
    const buf = this.buffers.get(files[Math.floor(Math.random() * files.length)]);
    if (!(buf instanceof AudioBuffer)) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = 0.95 + Math.random() * 0.1;
    src.connect(this.sfxBus);
    src.start();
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
    const g = this.ctx.createGain();
    g.gain.value = 1.3;
    src.buffer = buf;
    src.connect(g);
    g.connect(this.sfxBus);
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
