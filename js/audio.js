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
    this.wg = G(0, this.sfx); loop(this.wf = F('bandpass', 500, .6, this.wg)); this.fg = G(0, this.sfx); loop(F('lowpass', 260, .8, this.fg)); this.rg = G(0, this.sfx); loop(F('highpass', 1500, .4, this.rg)); this.gg = G(0, this.sfx); loop(F('highpass', 2400, .6, this.gg));
    this.next = a.currentTime + .1; this.beat = 0; this.lvl = 0;
    const del = a.createDelay(1), fb = G(.34, del); del.delayTime.value = .34; const dl = F('lowpass', 2200, .5, fb); del.connect(dl); this.echo = G(.35, del); del.connect(G(.5, this.mus));
  }
  setVol(k, v) { this.vol[k] = v; if (this.ac) (k === 'sfx' ? this.sfx : this.mus).gain.setTargetAtTime(k === 'sfx' ? v : v * 2.6, this.ac.currentTime, .05); }
  /** Rattlejaw. near: 0 far away to 1 right behind you, null when it is not there. Growl, claws on the road, and your own heart. */
  beast(near, walked = 0) {
    const a = this.ac; if (!a) return; const t = a.currentTime;
    if (!this.bg) { if (near === null) return; const g = this.bg = a.createGain(); g.gain.value = 0; g.connect(this.sfx); const f = this.bf = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 220; f.Q.value = 3; f.connect(g);
      const trem = a.createGain(); trem.gain.value = .6; trem.connect(f); const l = a.createOscillator(), lg = a.createGain(); l.type = 'sawtooth'; l.frequency.value = 17; lg.gain.value = .45; l.connect(lg); lg.connect(trem.gain); l.start();
      for (const [q, ty, v] of [[41, 'sawtooth', .7], [43.7, 'sawtooth', .6], [29, 'square', .4]]) { const o = a.createOscillator(), og = a.createGain(); o.type = ty; o.frequency.value = q; og.gain.value = v; o.connect(og); og.connect(trem); o.start(); } this.bs = 0; this.bh = 0; this.br = t + 5; }
    this.bg.gain.setTargetAtTime(near === null ? 0 : .10 + .55 * near * near, t, .15); this.bf.frequency.setTargetAtTime(150 + 520 * (near || 0), t, .15); if (near === null || a.state !== 'running') return;
    const s = Math.floor(walked / .75); if (s !== this.bs) { this.bs = s; const v = .05 + .42 * near ** 1.5; this.hiss(t, .035, v, 1700 + s * 733 % 1900, 'bandpass', 5); this.tone(95 + s * 37 % 40, t, .06, v * .7, 'square', this.sfx, .5); }
    // heavy feet: four thumps to a stride, felt before they are seen
    const st = Math.floor(walked / 3); if (st !== this.bt) { this.bt = st; if (near > .25) { const v = .35 + 1.15 * near; this.tone(st % 2 ? 62 : 54, t, .34, v, 'sine', this.sfx, .45); this.tone(110, t, .09, v * .5, 'square', this.sfx, .4); this.hiss(t, .16, v * .45, 260, 'lowpass', 1, this.sfx, 70); } }
    if (near > .45 && t > this.bh) { this.bh = t + 1.05 - .6 * near; for (const d of [0, .16]) this.tone(58, t + d, .15, .55 * near, 'sine', this.sfx, .6); }
    if (t > this.br) { this.br = t + 6 + Math.random() * 7 - 3 * near; this.roar(.14 + .4 * near, near > .6 ? 1.5 : 1); }
  }
  /** The whole catch, timed to the animation. cue: frames at 30 a second. Goes through its own gain so a restart can cut it off. */
  eat(cue) {
    const a = this.ac; this.uneat(); if (!a || a.state !== 'running') return; const g = this.jaw = a.createGain(); g.connect(this.sfx); const t = a.currentTime + .02, at = f => t + f / 30, thud = (q, v) => { this.tone(74, q, .3, v, 'square', g, .4); this.hiss(q, .22, v, 700, 'lowpass', 1, g, 120); };
    this.roar(1.1, 1.5, .7, 0, g); thud(at(cue.slam), 1); this.hiss(at(cue.slam), .3, .6, 3200, 'bandpass', 3, g, 900);
    for (let i = 0; i < 5; i++) this.tone(210 + i * 47, at(23 + i * 1.6), .28, .16, 'sawtooth', g, 1.7); this.hiss(at(24), .35, .5, 900, 'bandpass', 6, g, 4200); this.hiss(at(cue.rip), .5, 1.1, 3000, 'bandpass', 1.2, g, 500); thud(at(cue.rip), .8); thud(at(52), .35); this.hiss(at(52), .5, .3, 1500, 'bandpass', 8, g, 700);
    // the driver
    const yell = (q, len, v, f) => { for (const [m, w] of [[1, 1], [2.02, .5], [3.01, .22]]) { this.tone(f * m, at(q), len, v * w, 'triangle', g, .72); } this.hiss(at(q), len, v * .5, f * 3, 'bandpass', 5, g, f * 2); }; yell(36, .4, .3, 520); yell(cue.grab + 2, .7, .4, 640); yell(66, .45, .36, 700); yell(cue.throw + 1, .32, .45, 820);
    this.roar(.7, .7, 1.1, 62 / 30, g); for (const [f, v] of [[cue.bite, 1.2], [cue.chew, .8], [cue.gulp, .55]]) { thud(at(f), v); for (let i = 0; i < 3; i++) this.hiss(at(f) + .02 + i * .025, .05, v * .7, 1500 + i * 600, 'bandpass', 3, g); } this.tone(150, at(cue.gulp + 1), .3, .5, 'sine', g, .4);
    this.roar(1.9, 1.8, .6, cue.lunge / 30, g); thud(at(cue.end), 1.6);
  }
  uneat() { if (this.jaw) { this.jaw.gain.setTargetAtTime(0, this.ac.currentTime, .02); const g = this.jaw; this.jaw = null; setTimeout(() => g.disconnect(), 200); } }
  /** A car horn and torn metal, dragged down in pitch. */
  roar(v, high = 1, len = 1.3, wait = 0, to = this.sfx) { const a = this.ac; if (!a || a.state !== 'running') return; const t = a.currentTime + .01 + wait, d = Math.random() * .15 + .95; for (const f of [311, 330, 466, 98]) this.tone(f * high * d, t + Math.random() * .04, len, v * .34, 'sawtooth', to, .32); this.hiss(t, len, v * .9, 2400 * high, 'bandpass', 4, to, 260); this.hiss(t + .1, len * .7, v * .5, 700, 'bandpass', 7, to, 1900); }
  hold(on) { this.held = on; if (this.ac) on ? this.ac.suspend() : this.ac.resume(); }
  drive(run, quiet) {
    const a = this.ac; if (!a) return; const t = a.currentTime, c = run.car, S = (p, v, k = .04) => p.setTargetAtTime(v, t, k), base = c.rpm / 60 * 2 * .5, th = c.throttle * (c.shift > 0 ? .25 : 1);
    for (const { o, m } of this.eo) S(o.frequency, base * m * 2, .025); S(this.elp.frequency, 260 + c.rpm * .16 + th * 1500); S(this.eg.gain, quiet ? 0 : .05 + .075 * th + c.rpm / 7600 * .03);
    const slip = quiet ? 0 : clamp((Math.max(c.slipR, c.slipF * .8) - 2) / 9, 0, 1); S(this.sg.gain, Math.pow(slip, .8) * .95); S(this.st.gain, .06 + .10 * slip); const f = 640 + 260 * slip + clamp(c.speed, 0, 30) * 9; S(this.sb.frequency, f * 1.3); for (const { o, m } of this.so) S(o.frequency, f * m, .08);
    S(this.wg.gain, quiet ? 0 : clamp(c.speed / 40, 0, 1) ** 2 * .3); S(this.wf.frequency, 300 + c.speed * 22); S(this.fg.gain, run.alive && !quiet ? .10 + run.heat * .35 : 0, .15); S(this.rg.gain, run.course.def.wet ? .05 : 0, .3); S(this.gg.gain, run.scrape > 0 && !quiet ? .22 : 0, .02);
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
      // on the road: an off-beat octave bass, then a bright lead once the flame is big
      if (!menu && L > .22 && s % 4 === 2) this.tone(N(-12), t, .16, .12 + .06 * L, 'sawtooth', this.low ??= (() => { const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; f.connect(this.mus); return f; })());
      if (!menu && L > .6) { const n = [12, -1, 15, -1, 19, 17, 15, -1, 12, -1, 10, 12, -1, 15, 17, -1][(s + (bar % 2) * 3) % 16]; if (n >= 0) this.tone(N(n), t, .2, .05 * L, 'sawtooth', this.lead ??= (() => { const f = a.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2600; f.connect(this.mus); f.connect(this.echo); return f; })()); }
      this.next += 60 / (menu ? 104 : 124 + 28 * L) / 4;
    }
  }
  play(type, d = {}) {
    const a = this.ac; if (!a || a.state !== 'running') return; const t = a.currentTime + .005, sc = [0, 3, 5, 7, 10], N = n => 440 * 2 ** ((sc[n % 5] + 12 * Math.floor(n / 5)) / 12);
    if (type === 'light') { const n = Math.min(d.n || 0, 16), f = N(n); this.tone(f, t, .9, .22, 'sine', this.sfx).connect(this.echo); this.tone(f * 2.76, t, .25, .07, 'sine', this.sfx); this.hiss(t, .18, .16, 900, 'bandpass', .8, this.sfx, 3000); }
    if (type === 'wake') this.roar(.5, .8, 2.2); if (type === 'scare') this.roar(1.1, 1.15, 1.6); if (type === 'toss') { this.hiss(t, 1.1, .5, 500, 'bandpass', 2, this.sfx, 2600); this.tone(130, t, .3, .3, 'sawtooth', this.sfx, 1.8); this.tone(80, t + 1.15, .25, .7, 'square', this.sfx, .5); this.hiss(t + 1.15, .2, .5, 900, 'lowpass', 1, this.sfx, 200); } if (type === 'smash') { this.tone(70, t, .35, .9, 'square', this.sfx, .4); for (let i = 0; i < 5; i++) this.hiss(t + i * .035, .16, .6, 700 + i * 420, 'bandpass', 2.5, this.sfx, 300); this.tone(330, t + .1, .9, .16, 'sawtooth', this.sfx, .4); }
    if (type === 'slain') { this.roar(1.2, 1.3, 2.4); this.hiss(t, 2.4, .9, 3000, 'bandpass', .8, this.sfx, 160); [0, 2, 4, 7, 9].forEach((n, i) => this.tone(N(n), t + .5 + i * .1, 1.2, .16, 'triangle', this.sfx).connect(this.echo)); }
    if (type === 'spark') this.hiss(t, .4, .3, 400, 'bandpass', .8, this.sfx, 2600); if (type === 'link') { this.tone(330, t, .22, .2, 'triangle', this.sfx, 1.5); this.drum(t, .5, 120); }
    if (type === 'gutter') { this.tone(110, t, .3, .3, 'square', this.sfx, 1.6); this.hiss(t, .25, .3, 1500, 'bandpass', 1.5, this.sfx, 500); } if (type === 'rank') [0, 3, 5, 7, 9].forEach((n, i) => this.tone(N(n), t + i * .09, 1, .16, 'triangle', this.sfx).connect(this.echo)); if (type === 'keep') [0, 2, 4].forEach((n, i) => this.tone(N(n + (d.how === 'settle' ? 0 : 2)), t + i * .07, .7, .13, 'triangle', this.sfx)); if (type === 'gate') this.hiss(t, .8, .4, 300, 'lowpass', .7, this.sfx, 1600);
    if (type === 'out') { this.hiss(t, .9, .5, 2600, 'bandpass', .7, this.sfx, 200); this.tone(196, t, .8, .2, 'sine', this.sfx, .5); } if (type === 'hit') { const v = clamp(d.hit / 9, .08, 1); this.tone(90, t, .2, v * .7, 'square', this.sfx, .4); this.hiss(t, .22, v * .7, 1200, 'lowpass', .8, this.sfx, 200); }
    if (type === 'finish') [0, 2, 4, 5, 7].forEach((n, i) => this.tone(N(n), t + i * .12, 1.4, .16, 'triangle', this.sfx).connect(this.echo)); if (type === 'ui') this.tone(660, t, .07, .08, 'sine', this.sfx);
  }
}
