import { emptyInput } from '../engine/engine.js';

// P1: WASD + J/K/L (light/heavy/kick), I special, U = ULTI 1, O = ULTI 2
const P1_KEYS = {
  KeyA: 'left', KeyD: 'right', KeyW: 'up', KeyS: 'down',
  KeyJ: 'l', KeyK: 'h', KeyL: 'k', KeyI: 'sp', KeyU: 'u1', KeyO: 'u2',
};
// Single-player extras: arrows + Z/X/C/V/B/N
const P1_ALT = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
  KeyZ: 'l', KeyX: 'h', KeyC: 'k', KeyV: 'sp', KeyB: 'u1', KeyN: 'u2', Space: 'up',
};
// Local P2: arrows + numpad
const P2_KEYS = {
  ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down',
  Numpad1: 'l', Numpad2: 'h', Numpad3: 'k', Numpad4: 'sp', Numpad5: 'u1', Numpad6: 'u2',
};

export class Input {
  constructor() {
    this.p1 = emptyInput();
    this.p2 = emptyInput();
    this.touch = emptyInput();
    this.twoPlayer = false;
    const onKey = (e, down) => {
      if (['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target?.tagName)) return;
      let used = false;
      if (P1_KEYS[e.code]) {
        this.p1[P1_KEYS[e.code]] = down;
        used = true;
      }
      if (!this.twoPlayer && P1_ALT[e.code]) {
        this.p1[P1_ALT[e.code]] = down;
        used = true;
      }
      if (this.twoPlayer && P2_KEYS[e.code]) {
        this.p2[P2_KEYS[e.code]] = down;
        used = true;
      }
      if (used) e.preventDefault();
    };
    window.addEventListener('keydown', (e) => onKey(e, true));
    window.addEventListener('keyup', (e) => onKey(e, false));
    window.addEventListener('blur', () => this.clear());
  }

  clear() {
    this.p1 = emptyInput();
    this.p2 = emptyInput();
    this.touch = emptyInput();
  }

  bindTouch(stick, knob, pad) {
    let id = null;
    let cx = 0;
    let cy = 0;
    const set = (dx, dy) => {
      const d = Math.min(46, Math.hypot(dx, dy));
      const a = Math.atan2(dy, dx);
      knob.style.transform = `translate(${Math.cos(a) * d}px, ${Math.sin(a) * d}px)`;
      this.touch.left = dx < -16;
      this.touch.right = dx > 16;
      this.touch.up = dy < -24;
      this.touch.down = dy > 22;
    };
    const reset = () => {
      id = null;
      knob.style.transform = '';
      Object.assign(this.touch, { left: false, right: false, up: false, down: false });
    };
    stick.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      stick.setPointerCapture(e.pointerId);
      id = e.pointerId;
      const r = stick.getBoundingClientRect();
      cx = r.left + r.width / 2;
      cy = r.top + r.height / 2;
      set(e.clientX - cx, e.clientY - cy);
    });
    stick.addEventListener('pointermove', (e) => e.pointerId === id && set(e.clientX - cx, e.clientY - cy));
    stick.addEventListener('pointerup', (e) => e.pointerId === id && reset());
    stick.addEventListener('pointercancel', (e) => e.pointerId === id && reset());

    for (const btn of pad.querySelectorAll('[data-btn]')) {
      const key = btn.dataset.btn;
      const on = (e) => {
        e.preventDefault();
        btn.setPointerCapture?.(e.pointerId);
        this.touch[key] = true;
        btn.classList.add('down');
        if (this.vibrate !== false) navigator.vibrate?.(10);
      };
      const off = (e) => {
        e.preventDefault();
        this.touch[key] = false;
        btn.classList.remove('down');
      };
      btn.addEventListener('pointerdown', on);
      btn.addEventListener('pointerup', off);
      btn.addEventListener('pointercancel', off);
    }
  }

  getP1() {
    const out = emptyInput();
    for (const k of Object.keys(out)) out[k] = Boolean(this.p1[k] || this.touch[k]);
    return out;
  }

  getP2() {
    return { ...this.p2 };
  }
}
