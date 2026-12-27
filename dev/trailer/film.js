// The trailer, one frame at a time. Real runs by the scripted drivers, redrawn at a fixed 30 frames a second.
// Evaluated in the game page by film.py. FILM.frame(i, true) returns that frame as a JPEG.
(() => {
  const FPS = 30, W = 1920, H = 1080, N = 22 * FPS, PRE = 45, L = LS, v = L.view;
  L.manual = true; L.save.set.motion = 'full'; L.save.set.ghost = '0'; v.auto = false; v.full = true; v.setLevel(3);
  let seed = 1; Math.random = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  // at: second in the film. from: frame of the run (30 a second) the shot starts on. in: how the shot arrives. slow: the frame slow motion starts.
  const C = { g: 11 }, D = { g: 12.5, lean: .7 }, E = { g: 10.5, lean: .65 };
  const SHOTS = [
    { at: 0, road: 'cedar', d: E, from: 697 }, { at: 1, road: 'yard', d: D, from: 107, in: 'push', text: [1.5, 3.95, 'Your flame only burns while you slide'] },
    { at: 4, road: 'terrace', d: E, from: 664, in: 'push', text: [4.3, 6.95, 'Slide past lanterns to light them'] },
    { at: 7, road: 'harbour', d: C, from: 577, in: 'push', mult: true, text: [7.3, 9.95, 'Link slides to multiply your score'] },
    { at: 10, road: 'cedar', d: D, from: 384, in: 'push', slow: 31, text: [11.2, 12.95, 'A crash blows it out'] },
    { at: 13, road: 'rain', d: { g: 9.5, lean: .6 }, from: 391, in: 'flash', text: [13.2, 15.95, 'Ten roads to light'] }, { at: 14, road: 'crown', d: { g: 8.5 }, from: 1063, in: 'flash' }, { at: 15, road: 'dawn', d: E, from: 1627, in: 'flash' },
    { at: 16, road: 'cedar', d: C, end: true, in: 'push', text: [16.4, 18.8, 'Then see the road you lit'] }];
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; const g = cv.getContext('2d'), old = document.createElement('canvas'); old.width = W; old.height = H; const og = old.getContext('2d');
  const gl = document.querySelector('#view'), draw = v.frame, clamp = x => x < 0 ? 0 : x > 1 ? 1 : x, ease = x => 1 - (1 - clamp(x)) ** 3, serif = '"Palatino Linotype","Book Antiqua",Palatino,Georgia,serif';
  const F = { n: N, shots: SHOTS, drive: [], events: [], notes: [] }; let cur = -1, now = -1, bump = 0, lastMult = 1, fade = 0;
  const quiet = f => { v.frame = () => {}; f(); v.frame = draw; v.snap = true; };
  function start(k) {
    const S = SHOTS[k]; seed = 100 + k; L.auto = S.d; L.begin(S.road); const r = L.run; if (!r.hooked) { r.hooked = true; const h = r.onEvent; r.onEvent = (t, d) => { h(t, d); if (now >= 0) { F.events.push([now, t, { ...d }]); if (t === 'link') bump = 1; } }; }
    now = -1; let n = 0;
    if (S.end) { quiet(() => { while (L.run.pos.s < r.course.finish - 32) L.tick(1 / FPS); }); while (L.state === 'play') L.tick(1 / FPS); }
    else { quiet(() => { while (n < S.from - PRE) { L.tick(1 / FPS); n++; } }); while (n < S.from) { L.tick(1 / FPS); n++; } }
    F.notes.push(`${S.road} score ${r.score} pot ${Math.round(r.pot)} lit ${r.lit.filter(Boolean).length}/${r.lit.length}`);
  }
  const words = (lines, y, size, a, dy) => { g.save(); g.globalAlpha = a; g.textAlign = 'center'; g.font = `600 ${size}px ${serif}`; g.fillStyle = '#f7ecd6'; g.shadowColor = '#050a1ae0'; g.shadowBlur = 26; g.shadowOffsetY = 3; lines.forEach((s, i) => { for (let q = 0; q < 2; q++) g.fillText(s, W / 2, y + dy + i * size * 1.12); }); g.restore(); };
  F.frame = (i, shot) => {
    const t = i / FPS; let k = SHOTS.length - 1; while (SHOTS[k].at * FPS > i) k--; const S = SHOTS[k];
    if (k !== cur) { if (cur >= 0) og.drawImage(cv0, 0, 0); start(k); cur = k; bump = 0; }
    now = i; const card = clamp((t - 19) / .5); L.tick(S.end ? (t < 19 ? 1.6 : 1.6 - .9 * card) / FPS : (S.slow <= i - S.at * FPS ? .58 : 1) / FPS); c0.drawImage(gl, 0, 0, W, H);
    const r = L.run, c = r.car; F.drive.push([c.rpm, c.throttle, c.shift, c.slipR, c.slipF, c.speed, r.alive ? 1 : 0, r.heat, r.scrape, r.course.def.wet ? 1 : 0].map(x => +(+x).toFixed(3)));
    if (!shot) return '';
    const age = i - S.at * FPS; g.globalAlpha = 1;
    if (S.in === 'push' && age < 8) { const x = Math.round(W * ease((age + 1) / 8)); g.drawImage(old, -x, 0); g.drawImage(cv0, W - x, 0); g.fillStyle = '#060b1c'; g.fillRect(W - x - 14, 0, 14, H); }   // one slide pushes the last one out, like a lantern-slide projector
    else g.drawImage(cv0, 0, 0);
    if (S.in === 'flash' && age < 6) { g.fillStyle = `rgba(255,190,110,${.28 * (1 - age / 6) ** 2})`; g.fillRect(0, 0, W, H); }
    for (const q of SHOTS) if (q.text) { const [a, b, ...lines] = q.text; if (t < a || t >= b) continue; const o = ease((t - a) / .22) * clamp((b - t) / .15), top = 178; const gr = g.createLinearGradient(0, H * .36, 0, 0); gr.addColorStop(0, '#060b1c00'); gr.addColorStop(1, '#060b1cb0'); g.globalAlpha = o; g.fillStyle = gr; g.fillRect(0, 0, W, H * .36); g.globalAlpha = 1; words(lines, top, 84, o, (1 - ease((t - a) / .3)) * -22); }
    if (S.mult && age > 7) { bump *= .86; g.save(); g.translate(W / 2, 290); g.scale(1 + bump * .45, 1 + bump * .45); g.textAlign = 'center'; g.font = `600 130px ${serif}`; g.fillStyle = bump > .4 ? '#ffe0b0' : '#ff9a3c'; g.shadowColor = '#050a1ae0'; g.shadowBlur = 24; g.fillText('×' + r.mult, 0, 40); g.restore(); }
    if (card > 0) {
      g.fillStyle = `rgba(7,12,30,${.52 * card})`; g.fillRect(0, 0, W, H); const p = ease((t - 19.1) / .4); g.save(); g.globalAlpha = p; g.textBaseline = 'alphabetic'; g.font = `600 190px ${serif}`; g.letterSpacing = '-4px'; const a = g.measureText('Lantern').width, b = g.measureText('slide').width, x = (W - a - b) / 2, y = 500 + (1 - p) * 24; g.shadowColor = '#050a1a'; g.shadowBlur = 30; g.textAlign = 'left'; g.fillStyle = '#f7ecd6'; g.fillText('Lantern', x, y); g.fillStyle = '#ff9a3c'; g.fillText('slide', x + a, y); g.restore();
      const q = ease((t - 19.3) / .4); g.save(); g.globalAlpha = q; g.textAlign = 'center'; g.shadowColor = '#050a1a'; g.shadowBlur = 20; g.fillStyle = '#f7ecd6'; g.font = `600 66px ${serif}`; g.fillText('Free in your browser', W / 2, 632); g.fillStyle = '#ffc98a'; g.font = '600 46px "Segoe UI",sans-serif'; g.fillText('suryasreenivasan.github.io/lanternslide', W / 2, 736); g.restore();
    }
    return cv.toDataURL('image/jpeg', .94).split(',')[1];
  };
  const cv0 = document.createElement('canvas'); cv0.width = W; cv0.height = H; const c0 = cv0.getContext('2d');
  /** The game's own sound code, played into a file: same engine, tyres and chimes, no music. Returns base64 of 16-bit stereo samples. */
  F.sound = async () => {
    const R = 48000, off = new OfflineAudioContext(2, R * 22, R); Object.defineProperty(off, 'state', { get: () => 'running' }); const keep = [window.AudioContext, window.webkitAudioContext]; window.AudioContext = function () { return off; };
    const s = new L.sound.constructor(); s.vol = { sfx: .8, music: 0 }; s.start(); window.AudioContext = keep[0];
    F.drive.forEach((d, i) => off.suspend(i / FPS).then(() => { const [rpm, throttle, shift, slipR, slipF, speed, alive, heat, scrape, wet] = d; s.drive({ car: { rpm, throttle, shift, slipR, slipF, speed }, alive, heat, scrape, course: { def: { wet } } }, false); for (const [n, t, e] of F.events) if (n === i) s.play(t, e); off.resume(); }));
    const b = await off.startRendering(), n = b.length, o = new Int16Array(n * 2), l = b.getChannelData(0), r = b.getChannelData(1); for (let i = 0; i < n; i++) { o[i * 2] = Math.max(-1, Math.min(1, l[i])) * 32767; o[i * 2 + 1] = Math.max(-1, Math.min(1, r[i])) * 32767; }
    const u = new Uint8Array(o.buffer); let q = ''; for (let i = 0; i < u.length; i += 32768) q += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(q);
  };
  window.FILM = F; return 'film ready';
})()
