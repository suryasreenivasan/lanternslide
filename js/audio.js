// All sound is made here from oscillators and noise. The engine follows the revs, the squeal follows the slip, the music follows the flame.
const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export class Sound {
  constructor() { this.vol = { sfx: .8, music: .6 }; }
  start() {
    if (this.ac) { if (this.ac.state === 'suspended' && !this.held) this.ac.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; const a = this.ac = new AC(), G = (v, to) => { const g = a.createGain(); g.gain.value = v; g.connect(to); return g; };
    const lim = a.createDynamicsCompressor(); lim.threshold.value = -14; lim.ratio.value = 6; lim.connect(a.destination); this.sfx = G(this.vol.sfx, lim); this.mus = G(this.vol.music * 2.6, lim);
    const len = a.sampleRate * 2, nb = this.nb = a.createBuffer(1, len, a.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const loop = to => { const s = a.createBufferSource(); s.buffer = nb; s.loop = true; s.connect(to); s.start(0, Math.random() * 2); return s; }, F = (type, f, q, to) => { const b = a.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };
    // engine: four-cylinder firing note and its halves, roughened, then filtered by load
    const eg = this.eg = G(0, this.sfx), lp = this.elp = F('lowpass', 500, 1.1, eg), sh = a.createWaveShaper(), cv = new Float32Array(257); for (let i = 0; i < 257; i++) { const x = i / 128 - 1; cv[i] = Math.tanh(x * 2.6 + .25 * x * x); } sh.curve = cv; sh.connect(lp); const body = F('peaking', 180, 1, sh); body.gain.value = 7;
    this.eo = [[.5, 'sawtooth', .34], [1, 'sawtooth', .42], [1.503, 'square', .10], [2, 'triangle', .3], [.25, 'sine', .28]].map(([m, ty, v]) => { const o = a.createOscillator(); o.type = ty; o.connect(G(v, body)); o.start(); return { o, m }; }); this.er = G(.05, body); loop(this.er);
    // tyres: a hoarse band of noise with two unsteady tones in it
    this.sg = G(0, this.sfx); this.sb = F('bandpass', 1000, 3.2, this.sg); loop(this.sb); this.st = G(.0, F('bandpass', 1300, 1.4, this.sg)); this.so = [1, 1.27].map((m, i) => { const o = a.createOscillator(); o.type = 'sawtooth'; o.connect(this.st); o.start(); const l = a.createOscillator(), lg = G(28, o.frequency); l.frequency.value = 23 + i * 9; l.connect(lg); l.start(); return { o, m }; });
    this.wg = G(0, this.sfx); loop(this.wf = F('bandpass', 500, .6, this.wg)); this.fg = G(0, this.sfx); loop(F('lowpass', 260, .8, this.fg)); this.gg = G(0, this.sfx); loop(F('highpass', 2400, .6, this.gg));
    this.next = a.currentTime + .1; this.beat = 0; this.lvl = 0;
    const del = a.createDelay(1), fb = G(.34, del); del.delayTime.value = .34; const dl = F('lowpass', 2200, .5, fb); del.connect(dl); this.echo = G(.35, del); del.connect(G(.5, this.mus));
  }
  setVol(k, v) { this.vol[k] = v; if (this.ac) (k === 'sfx' ? this.sfx : this.mus).gain.setTargetAtTime(k === 'sfx' ? v : v * 2.6, this.ac.currentTime, .05); }
  hold(on) { this.held = on; if (this.ac) on ? this.ac.suspend() : this.ac.resume(); }
  drive(run, quiet) {
    const a = this.ac; if (!a) return; const t = a.currentTime, c = run.car, S = (p, v, k = .04) => p.setTargetAtTime(v, t, k), base = c.rpm / 60 * 2 * .5, th = c.throttle * (c.shift > 0 ? .25 : 1);
    for (const { o, m } of this.eo) S(o.frequency, base * m * 2, .025); S(this.elp.frequency, 260 + c.rpm * .16 + th * 1500); S(this.eg.gain, quiet ? 0 : .05 + .075 * th + c.rpm / 7600 * .03);
    const slip = quiet ? 0 : clamp((Math.max(c.slipR, c.slipF * .8) - 2) / 9, 0, 1); S(this.sg.gain, Math.pow(slip, .8) * .95); S(this.st.gain, .06 + .10 * slip); const f = 640 + 260 * slip + clamp(c.speed, 0, 30) * 9; S(this.sb.frequency, f * 1.3); for (const { o, m } of this.so) S(o.frequency, f * m, .08);
    S(this.wg.gain, quiet ? 0 : clamp(c.speed / 40, 0, 1) ** 2 * .3); S(this.wf.frequency, 300 + c.speed * 22); S(this.fg.gain, run.alive && !quiet ? .10 + run.heat * .35 : 0, .15); S(this.gg.gain, run.scrape > 0 && !quiet ? .22 : 0, .02);
  }
  tone(f, t, len, v, type = 'triangle', to = this.mus, bend = 0) { const a = this.ac, o = a.createOscillator(), g = a.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (bend) o.frequency.exponentialRampToValueAtTime(Math.max(20, f * bend), t + len); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .006); g.gain.exponentialRampToValueAtTime(.0005, t + len); o.connect(g); g.connect(to); o.start(t); o.stop(t + len + .02); return g; }
  hiss(t, len, v, f, type = 'bandpass', q = 1, to = this.sfx, f2) { const a = this.ac, s = a.createBufferSource(), b = a.createBiquadFilter(), g = a.createGain(); s.buffer = this.nb; b.type = type; b.frequency.setValueAtTime(f, t); if (f2) b.frequency.exponentialRampToValueAtTime(f2, t + len); b.Q.value = q; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0005, t + len); s.connect(b); b.connect(g); g.connect(to); s.start(t, Math.random()); s.stop(t + len); }
  pluck(f, t, v) { this.tone(f, t, .9, v, 'triangle').connect(this.echo); this.tone(f * 2.01, t, .3, v * .35, 'sine'); this.hiss(t, .02, v * .5, f * 4, 'bandpass', 1, this.mus); }
  drum(t, v, f = 92) { this.tone(f, t, .34, v, 'sine', this.mus, .45); this.hiss(t, .06, v * .3, 700, 'lowpass', .7, this.mus); }
  /** Called every frame. Layers join as the flame grows: plucks, then low drum, then the full pattern. */
  music(level, menu) {
    const a = this.ac; if (!a || a.state !== 'running') return; this.lvl += (level - this.lvl) * .02; if (this.next < a.currentTime - .5) this.next = a.currentTime + .05;
    while (this.next < a.currentTime + .12) {
      const t = this.next, b = this.beat++, s = b % 16, bar = (b >> 4) % 8, L = menu ? .15 : this.lvl, root = [0, 0, -4, -4, 3, 3, -2, -2][bar], N = n => 220 * 2 ** ((n + root) / 12), sc = [0, 3, 5, 7, 10, 12, 15, 17];
      if (s === 0) for (const n of [-12, -5, 3]) { const g = this.tone(N(n), t, 2.6, .05 + .02 * L, 'sawtooth', this.pad ??= (() => { const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 520; f.connect(this.mus); return f; })()); }
      const pat = [0, 3, 6, 8, 11, 14]; if (pat.includes(s) || L > .55 && s % 2 === 0) { const i = (b * 5 + bar * 3 + (s > 7 ? 2 : 0)) % sc.length; this.pluck(N(sc[i]) * (L > .7 && s % 4 === 2 ? 2 : 1), t, .10 + .07 * L); }
      if (L > .12 && (s === 0 || s === 8 || s === 10)) this.tone(N(-24) * (s === 10 ? 1.5 : 1), t, .42, .24, 'triangle');
      if (L > .28 && (s % 8 === 0 || L > .6 && (s === 6 || s === 11))) this.drum(t, .42 + .2 * L); if (L > .42 && s % 8 === 4) { this.hiss(t, .13, .16 * L + .05, 1900, 'bandpass', .8, this.mus); this.drum(t, .2, 180); } if (L > .5 && s % 2 === 1) this.hiss(t, .035, .07 * L, 7500, 'highpass', .7, this.mus);
      this.next += 60 / 104 / 4 * 1;
    }
  }
  play(type, d = {}) {
    const a = this.ac; if (!a || a.state !== 'running') return; const t = a.currentTime + .005, sc = [0, 3, 5, 7, 10], N = n => 440 * 2 ** ((sc[n % 5] + 12 * Math.floor(n / 5)) / 12);
    if (type === 'light') { const n = Math.min(d.n || 0, 16), f = N(n); this.tone(f, t, .9, .22, 'sine', this.sfx).connect(this.echo); this.tone(f * 2.76, t, .25, .07, 'sine', this.sfx); this.hiss(t, .18, .16, 900, 'bandpass', .8, this.sfx, 3000); }
    if (type === 'spark') this.hiss(t, .4, .3, 400, 'bandpass', .8, this.sfx, 2600); if (type === 'link') { this.tone(330, t, .22, .2, 'triangle', this.sfx, 1.5); this.drum(t, .5, 120); }
    if (type === 'keep') [0, 2, 4].forEach((n, i) => this.tone(N(n + (d.how === 'settle' ? 0 : 2)), t + i * .07, .7, .13, 'triangle', this.sfx)); if (type === 'gate') this.hiss(t, .8, .4, 300, 'lowpass', .7, this.sfx, 1600);
    if (type === 'out') { this.hiss(t, .9, .5, 2600, 'bandpass', .7, this.sfx, 200); this.tone(196, t, .8, .2, 'sine', this.sfx, .5); } if (type === 'hit') { const v = clamp(d.hit / 9, .08, 1); this.tone(90, t, .2, v * .7, 'square', this.sfx, .4); this.hiss(t, .22, v * .7, 1200, 'lowpass', .8, this.sfx, 200); }
    if (type === 'finish') [0, 2, 4, 5, 7].forEach((n, i) => this.tone(N(n), t + i * .12, 1.4, .16, 'triangle', this.sfx).connect(this.echo)); if (type === 'ui') this.tone(660, t, .07, .08, 'sine', this.sfx);
  }
}
