// Keyboard, gamepad and touch, all turned into the same four controls.
const KEYS = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'g', KeyW: 'g', ArrowDown: 'b', KeyS: 'b', Space: 'h', ShiftLeft: 'h', KeyC: 'c' };
export class Input {
  constructor(on) {
    this.on = on; this.k = {}; this.t = {}; this.out = { steer: 0, throttle: 0, brake: 0, hand: 0, back: 0 }; this.kind = 'key'; this.pad = [];
    addEventListener('keydown', e => { if (e.ctrlKey || e.metaKey || e.altKey) return; const typing = e.target.matches?.('input,select'); const a = KEYS[e.code]; if (a && !typing) { this.k[a] = 1; if (on.playing()) e.preventDefault(); } this.kind = 'key'; if (!e.repeat) on.key(e.code, e); });
    addEventListener('keyup', e => { const a = KEYS[e.code]; if (a) this.k[a] = 0; }); addEventListener('blur', () => { this.k = {}; this.t = {}; on.blur(); });
  }
  /** On a phone the car drives itself, but only once the player has touched something. */
  rest() { this.armed = false; this.t = {}; }
  touch(el) {
    el.addEventListener('pointerdown', () => { this.armed = true; });                                                // the left half steers by dragging, the right half has the pedals
    const steer = el.querySelector('#tsteer'), knob = steer.querySelector('i'); let id = null, x0 = 0;
    steer.addEventListener('pointerdown', e => { id = e.pointerId; x0 = e.clientX; steer.setPointerCapture(id); this.kind = 'touch'; e.preventDefault(); });
    steer.addEventListener('pointermove', e => { if (e.pointerId !== id) return; const v = Math.max(-1, Math.min(1, (e.clientX - x0) / 62)); this.t.s = -v; knob.style.transform = `translateX(${v * 44}px)`; });
    const up = e => { if (e.pointerId !== id) return; id = null; this.t.s = 0; knob.style.transform = ''; }; steer.addEventListener('pointerup', up); steer.addEventListener('pointercancel', up);
    for (const b of el.querySelectorAll('[data-pedal]')) { const p = b.dataset.pedal; b.addEventListener('pointerdown', e => { this.t[p] = 1; this.kind = 'touch'; b.classList.add('on'); b.setPointerCapture(e.pointerId); e.preventDefault(); }); const u = () => { this.t[p] = 0; b.classList.remove('on'); }; b.addEventListener('pointerup', u); b.addEventListener('pointercancel', u); }
    el.addEventListener('contextmenu', e => e.preventDefault());
  }
  read() {
    const o = this.out, k = this.k, t = this.t; let s = (k.l ? 1 : 0) - (k.r ? 1 : 0), g = k.g ? 1 : 0, b = k.b ? 1 : 0, h = k.h ? 1 : 0, c = k.c || t.c ? 1 : 0;
    if (this.kind === 'touch') { s = s || t.s || 0; b = b || t.b || 0; h = h || t.h || 0; g = g || (this.armed && !b ? 1 : 0); }
    const p = [...(navigator.getGamepads?.() || [])].find(q => q && q.connected);
    if (p) { const x = p.axes[0] || 0, dz = Math.abs(x) < .1 ? 0 : (x - Math.sign(x) * .1) / .9, B = i => p.buttons[i]?.value || 0; const pg = Math.max(B(7), 0), pb = B(6); if (dz || pg || pb || p.buttons.some(q => q.pressed)) this.kind = 'pad';
      s = s || -Math.sign(dz) * Math.abs(dz) ** 1.3 || (B(15) ? -1 : B(14) ? 1 : 0); g = Math.max(g, pg); b = Math.max(b, pb); h = Math.max(h, B(0), B(5)); c = c || B(1) || B(4) ? 1 : 0;
      p.buttons.forEach((q, i) => { if (q.pressed && !this.pad[i]) this.on.pad(i); this.pad[i] = q.pressed; }); }
    o.steer = s; o.throttle = g; o.brake = b; o.hand = h; o.back = c; return o;
  }
}
