// Ties it together: screens, saved progress, the cars, the chase, the fixed-step loop, and the first lesson.
import { DT, wrap } from './physics.js';
import { COURSES, buildCourse, locate, placeAt } from './course.js';
import { CARS, GRADES, LOOKS, checked, openTo, specOf, statsOf } from './garage.js';
import { makeRun, resetRun, stepRun } from './run.js';
import { makeDriver, drive } from './driver.js';
import { View } from './gfx/view.js';
import { loadBeast } from './gfx/beast.js';
import { Sound } from './audio.js';
import { Input } from './input.js';
import { Intro } from './intro.js';
const $ = s => document.querySelector(s), body = document.body, clamp = (x, a, b) => x < a ? a : x > b ? b : x, fmt = n => Math.round(n).toLocaleString('en-US'), clock = t => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

// ---- saved things ----
const KEY = 'lanternslide1', save = { best: {}, set: { sfx: .8, music: .6, assist: '1', motion: 'auto', gfx: 'auto', ghost: '1', beast: '1' }, at: null, car: 0, looks: null };
try { const s = JSON.parse(localStorage.getItem(KEY)); if (s) { Object.assign(save.best, s.best); Object.assign(save.set, s.set); save.at = s.at; save.car = s.car; save.looks = s.looks; } } catch { }
save.looks = checked(save.looks); for (const c of COURSES) if (!c.intro && save.best[c.id]) delete save.best[c.id].ghost;   // the see-through car is only for the first road
const finished = () => COURSES.filter(c => save.best[c.id]).length, open = () => openTo(finished()); save.car = Number.isInteger(save.car) ? clamp(save.car, 0, open()) : 0;
const store = () => { try { localStorage.setItem(KEY, JSON.stringify(save)); } catch { } };

let view; try { view = new View($('#view')); } catch (e) { loadFailed('Lanternslide needs WebGL, and this browser would not start it. Try turning on hardware acceleration, or use another browser.'); throw e; }
const sound = new Sound(); sound.vol = { sfx: save.set.sfx, music: save.set.music };
let state = 'load', run, course, def, demo = makeDriver({ g: 8.5 }), acc = 0, last = 0, prev = { x: 0, z: 0, h: 0 }, rec = [], ghost = null, since = 0, tipStep = 0, tipT = 0, autopilot = null, picked, manual = false;
const drivers = n => { save.car = n; view.setCar(save.looks[n], n); };
const calm = () => save.set.motion === 'calm' || save.set.motion === 'auto' && matchMedia('(prefers-reduced-motion: reduce)').matches;
const input = new Input({ playing: () => state === 'play', blur: () => { if (state === 'play' && run.going && !manual) pause(); },
  key(code) { sound.start(); if (state === 'intro') return enter(); if (state === 'play') { if (code === 'KeyR' || code === 'Backspace') restart(); if (code === 'Escape' || code === 'KeyP') pause(); } else if (state === 'pause') { if (code === 'Escape' || code === 'KeyP') resume(); if (code === 'KeyR') restart(); } else if (state === 'result' && since > .4) { if (code === 'KeyR') restart(); if (code === 'Escape') menu(); } else if (state === 'dead' && since > 1) { if (code === 'KeyR') restart(); if (code === 'Escape') menu(); } else if (screen === 'garage' && code === 'Escape') leaveGarage(); else if (state === 'menu' && screen === 'title') { const i = COURSES.findIndex(c => c.id === picked); if (code === 'ArrowDown' || code === 'ArrowUp') { const n = COURSES[(i + (code === 'ArrowDown' ? 1 : COURSES.length - 1)) % COURSES.length]; pick(n.id); $(`[data-id=${n.id}]`).focus(); } if (code === 'Enter' && document.activeElement === body) begin(picked); } },
  pad(i) { sound.start(); if (state === 'intro') return enter(); if (state === 'play') { if (i === 3) restart(); if (i === 9) pause(); } else if (state === 'pause') { if (i === 9 || i === 0) resume(); if (i === 3) restart(); if (i === 1) menu(); } else if (state === 'result') { if (i === 3) restart(); if (i === 0) nextRoad(); if (i === 1) menu(); } else if (state === 'dead') { if (since > 1 && (i === 0 || i === 3)) restart(); if (since > 1 && i === 1) menu(); } else if (screen === 'garage') { const b = [...document.querySelectorAll('#garage button:not(:disabled)')], n = b.indexOf(document.activeElement); if (i === 1) leaveGarage(); else if (i === 0) document.activeElement?.click(); else if (i > 11) b[(n + (i === 12 || i === 14 ? -1 : 1) + b.length) % b.length]?.focus(); } else if (screen === 'title') { if (i === 2) return garage(); const n = COURSES.findIndex(c => c.id === picked); if (i === 12) pick(COURSES[(n + COURSES.length - 1) % COURSES.length].id); if (i === 13) pick(COURSES[(n + 1) % COURSES.length].id); if (i === 0 || i === 9) begin(picked); } } });
input.touch($('#touch')); const touchy = matchMedia('(pointer: coarse)').matches; body.classList.toggle('touchy', touchy); if (touchy) input.kind = 'touch';
let screen = 'title', from = 'title';
const show = id => { screen = id; document.querySelectorAll('#ui section').forEach(s => s.classList.toggle('on', s.id === id)); if (id && !touchy && input.kind === 'key') $(`#${id} .main`)?.focus({ preventScroll: true }); };

// ---- roads ----
const same = id => def?.id === id && !view.world?.stale, plan = id => { def = COURSES.find(c => c.id === id); course = buildCourse(def); run = makeRun(course, { assist: +save.set.assist }); run.onEvent = event; };
function load(id) { if (same(id)) return; plan(id); view.setCourse(course); drawMapBase(); }
// The same thing behind the loading screen, a few milliseconds at a time so the page keeps painting.
const chan = new MessageChannel(), waiting = []; chan.port1.onmessage = () => waiting.shift()(); const breathe = () => new Promise(r => { waiting.push(r); chan.port2.postMessage(0); });
let sliced = 0; const slice = async now => { if (now || performance.now() - sliced > 10) { await breathe(); sliced = performance.now(); } };
const loader = $('#load'), tell = f => { loader.style.setProperty('--done', f.toFixed(3)); }, live = t => { $('#live').textContent = t; };
async function loadSlowly(id) { if (same(id)) return; tell(0); await slice(true); plan(id); await view.prepare(course, slice, tell); drawMapBase(); }
function loaded(t) { loader.classList.add('off'); $('#ui').removeAttribute('aria-busy'); $('#go').disabled = false; live(t); }
function reset() { run.car.K = specOf(save.car); run.hunt = state === 'play' && save.set.beast === '1' && !!view.beast; hunted(false); stopFilm(); resetRun(run); run.assist = +save.set.assist; view.reset(); acc = 0; rec = []; since = 0; tipStep = tipT = 0; $('#tip').classList.remove('on'); $('#say').classList.remove('on'); Object.assign(prev, { x: run.car.x, z: run.car.z, h: run.car.h }); hud(true); }
function begin(id) { sound.start(); load(id); save.at = id; store(); show(null); state = 'play'; input.rest(); body.className = 'play' + (touchy ? ' touchy' : ''); reset(); const b = save.best[id]; ghost = def.intro && b?.ghost ? { d: b.ghost, at: { i: course.start }, o: {} } : null; $('#litof').textContent = course.lanterns.length; if (!def.intro) say(def.name, input.kind === 'touch' ? 'Touch to start' : def.place); }
function restart() { begin(def.id); }
function pause() { if (state !== 'play' || run.done) return; state = 'pause'; show('pause'); body.classList.remove('play'); sound.hold(true); }
function resume() { state = 'play'; show(null); body.classList.add('play'); sound.hold(false); acc = 0; sound.start(); }
function menu() { sound.hold(false); state = 'menu'; body.className = 'menu' + (touchy ? ' touchy' : ''); list(); show('title'); reset(); demo = makeDriver({ g: 8.5 }); }
function pick(id) { picked = id; list(); if (state === 'menu') { load(id); reset(); demo = makeDriver({ g: 8.5 }); } }
// ---- the opening picture ----
let intro = null, leaving = false;
async function opening() { view.setBeast(await loadBeast()); drivers(save.car); await loadSlowly('cedar'); body.className = 'intro' + (touchy ? ' touchy' : ''); intro = new Intro(course, view, $('#intro h1'), calm()); const hint = $('#enter').textContent = touchy ? 'Tap to start' : 'Press any key'; for (const _ of intro.warm()) await slice(); tell(1); state = 'intro'; show('intro'); loaded('Ready. ' + hint + '.'); }
function enter() { if (leaving) return; leaving = true; sound.play('spark'); sound.play('link'); if (manual) { leaving = false; load(picked); return menu(); } loader.classList.remove('off'); live('Lighting the road'); setTimeout(async () => { try { state = 'load'; show(null); await loadSlowly(picked); leaving = false; menu(); tick(0); loaded('Choose a road'); } catch (e) { loadFailed(); throw e; } }, 320); }
$('#intro').addEventListener('click', () => { sound.start(); enter(); });
const nextRoad = () => { const i = COURSES.indexOf(def); i + 1 < COURSES.length ? begin(COURSES[i + 1].id) : menu(); if (state === 'play') picked = def.id; };
function list() { $('#courses').innerHTML = COURSES.map(c => { const b = save.best[c.id]; return `<button role="listitem" data-id="${c.id}" aria-pressed="${c.id === picked}"><i class="md md${b?.medal || 0}" title="${['No medal yet', 'Bronze', 'Silver', 'Gold'][b?.medal || 0]}"></i><span><strong>${c.name} <em class="rk" title="Suits a rank ${GRADES[c.rank || 0]} car">${GRADES[c.rank || 0]}</em></strong><small>${c.place}</small></span><span class="best">${b ? `${fmt(b.score)}<br><small>${b.lit} of ${b.of} lit</small>` : c.intro ? '<small>start here</small>' : ''}</span></button>`; }).join(''); $('#car').innerHTML = `Garage <em class="rk">${GRADES[save.car]}</em>`; }
$('#courses').addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; sound.start(); if (b.dataset.id === picked && input.kind !== 'key' && !touchy) return begin(picked); pick(b.dataset.id); });
$('#courses').addEventListener('dblclick', () => begin(picked));

// ---- the garage: pick any car you have opened, and paint it ----
function garage() { if (state !== 'menu') menu(); reset(); show('garage'); body.classList.add('garage'); fill(); }
function leaveGarage() { store(); body.classList.remove('garage'); list(); show('title'); reset(); demo = makeDriver({ g: 8.5 }); }
function fill(keep) {
  const n = save.car, top = open(), L = save.looks[n];
  $('#gname').innerHTML = `<b class="big">${GRADES[n]}</b><span>${CARS[n].name}<small>${n === top && top < 5 ? `Finish ${finished() + 1 === 1 ? 'any road' : 'another road'} to open rank ${GRADES[top + 1]}` : n < top ? 'You have a faster car' : 'The fastest car there is'}</small></span>`;
  $('#cars').innerHTML = CARS.map((c, i) => `<button data-car="${i}" aria-pressed="${i === n}" ${i > top ? 'disabled' : ''} aria-label="Rank ${GRADES[i]}, ${c.name}${i > top ? `, opens after ${i} finished road${i > 1 ? 's' : ''}` : ''}"><b>${GRADES[i]}</b><small>${i > top ? `${i} road${i > 1 ? 's' : ''}` : c.name}</small></button>`).join('');
  $('#stats').innerHTML = statsOf(n).map(([a, v, f]) => `<div><dt>${a}</dt><i style="--f:${f.toFixed(2)}"></i><dd>${v}</dd></div>`).join('');
  $('#looks').innerHTML = LOOKS.map(([k, name, opts]) => `<div role="group" aria-label="${name}"><span>${name}</span><p>${opts.map((o, i) => o.c === undefined ? `<button data-k="${k}" data-i="${i}" aria-pressed="${L[k] === i}">${o.name}</button>` : `<button class="sw" data-k="${k}" data-i="${i}" aria-pressed="${L[k] === i}" aria-label="${o.name}" title="${o.name}" style="background:#${o.c.toString(16).padStart(6, '0')}"></button>`).join('')}</p></div>`).join('');
  if (keep) $(keep)?.focus({ preventScroll: true });
}
$('#garage').addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled) return; sound.start(); if (b.dataset.car) { drivers(+b.dataset.car); run.car.K = specOf(save.car); sound.play('ui'); fill(`[data-car="${save.car}"]`); } else if (b.dataset.k) { save.looks[save.car][b.dataset.k] = +b.dataset.i; drivers(save.car); sound.play('ui'); fill(`[data-k=${b.dataset.k}][data-i="${b.dataset.i}"]`); } else return; store(); });

// ---- Rattlejaw ----
const film = $('#film'), frame = $('#mirror'); let box = null, deadAt = 0;
function hunted(on) { body.classList.toggle('hunted', on); measure(); }
function measure() { if (!body.classList.contains('hunted')) { box = null; return; } const r = frame.getBoundingClientRect(); box = [r.x, r.y, r.width, r.height]; }
addEventListener('resize', measure);
function stopFilm() { film.classList.remove('on'); film.pause(); }
film.addEventListener('ended', () => { if (state === 'dead') show('dead'); stopFilm(); });
function die() {
  state = 'dead'; since = 0; ghost = null; body.classList.remove('play'); hunted(false); deadAt = run.beast.walked; $('#dnote').textContent = `You lasted ${clock(run.time)}. The finish was ${Math.round(course.finish - run.pos.s)} metres away.`;
  if (!calm() && film.readyState > 2 && !manual) { film.currentTime = 0; film.play().then(() => { if (state === 'dead') film.classList.add('on'); }, () => { }); }
}

// ---- what the rules report ----
const chainEl = $('#chain'), multEl = $('#mult'), msg = $('#chainmsg'); let msgT = 0, keptT = 0; const note = (t, s = 1.4) => { msg.textContent = t; msgT = s; };
function say(a, b = '') { const e = $('#say'); e.innerHTML = ''; e.append(a); if (b) { const s = document.createElement('small'); s.textContent = b; e.append(s); } e.classList.remove('on'); void e.offsetWidth; e.classList.add('on'); }
const floats = Array.from({ length: 8 }, () => $('#floats').appendChild(document.createElement('span'))); let fi = 0;
function event(type, d) {
  if (type === 'rescue') { Object.assign(prev, { x: run.car.x, z: run.car.z, h: run.car.h }); view.snap = true; if (state === 'play') say('Back on the road'); return; }
  if (state !== 'play' && state !== 'result') { if (type === 'light') burst(d.i); return; } sound.play(type, d);
  if (type === 'light') { burst(d.i); const l = course.lanterns[d.i], p = view.project(l.lx, l.ly, l.lz); if (p) { const f = floats[fi++ % 8]; f.textContent = '+' + fmt(d.pts); f.getAnimations?.().forEach(a => a.cancel()); f.animate([{ opacity: 1, transform: `translate(${clamp(p[0], 30, innerWidth - 90)}px,${clamp(p[1], 90, innerHeight - 60)}px)` }, { opacity: 0, transform: `translate(${clamp(p[0], 30, innerWidth - 90)}px,${clamp(p[1], 90, innerHeight - 60) - 46}px)` }], { duration: 850, easing: 'ease-out' }); } if (d.close > 1.75) note('Close!'); }
  if (type === 'link') { multEl.classList.remove('bump'); void multEl.offsetWidth; multEl.classList.add('bump'); note(d.links > 1 ? `${d.links} links` : 'Linked'); view.punch = .5; }
  if (type === 'keep' && d.pot) { keptT = 1.3; $('#pot').textContent = '+' + fmt(d.pot); multEl.textContent = ''; note(d.how === 'settle' ? 'Kept' : d.how === 'gate' ? 'Kept at the brazier' : 'Kept at the finish', 1.3); }
  if (type === 'gate') { const g = course.gates[d.i]; g.bowls.forEach(b => view.sparks.burst(b.x, b.y + .4, b.z, 26, 3, { g: 1.5, life: 1.1 })); }
  if (type === 'out') { view.sparks.burst(run.car.x, run.pos.y + 1.6, run.car.z, 34, 5, { vx: run.car.u * Math.sin(run.car.h) * .6, vz: run.car.u * Math.cos(run.car.h) * .6, life: .9 }); keptT = 0; if (d.pot > 20 || d.n) say(d.why === 'wall' ? 'Blown out' : d.why === 'spin' ? 'Spun out' : 'Flame lost', `${fmt(d.pot)} points gone${d.n ? `, ${d.n} lantern${d.n > 1 ? 's' : ''} dark again` : ''}`); }
  if (type === 'hit') { view.shake = Math.min(.5, view.shake + d.hit * .05); view.sparks.burst(d.x, run.pos.y + .45, d.z, Math.min(30, 5 + d.hit * 4), 2 + d.hit * .5, { vx: run.car.u * Math.sin(run.car.h) * .5, vz: run.car.u * Math.cos(run.car.h) * .5, g: 11, floor: run.pos.y + .03 }); }
  if (type === 'gutter') note('Gutter hook!');
  if (type === 'wake') { hunted(true); say('Something is behind you', 'Do not stop'); }
  if (type === 'caught' && state === 'play') die();
  if (type === 'finish' && state === 'play') finish();
}
const burst = i => { const l = course.lanterns[i]; view.sparks.burst(l.lx, l.ly, l.lz, 16, 2.4, { g: 2.5, life: .8, size: .028 }); };
function finish() {
  state = 'result'; since = 0; body.classList.remove('play'); hunted(false); const had = open(), b = save.best[def.id], first = !b, better = first || run.score > b.score, medal = Math.max(run.medal, b?.medal || 0);
  if (better && !autopilot) save.best[def.id] = { score: run.score, lit: run.litCount, of: course.lanterns.length, time: run.time, medal, ...(def.intro && { ghost: rec }) }; else if (b) b.medal = medal; store();
  $('#rname').textContent = def.name; $('#rscore').textContent = fmt(run.score); const nx = def.medals[run.medal];
  $('#medal').innerHTML = `<i class="md md${run.medal}"></i> ${['No medal', 'Bronze', 'Silver', 'Gold'][run.medal]}`; $('#rnote').textContent = (first ? '' : better ? `New best, up ${fmt(run.score - b.score)}. ` : `Your best is ${fmt(b.score)}. `) + (run.litCount === course.lanterns.length ? 'Every lantern is lit!' : nx ? `${['Bronze', 'Silver', 'Gold'][run.medal]} is ${fmt(nx)}.` : '');
  $('#rstats').innerHTML = [['Lanterns', `${run.litCount} of ${course.lanterns.length}`], ['Best chain', fmt(run.bestChain)], ['Longest slide', run.bestChainT.toFixed(1) + ' s'], ['Best multiplier', '×' + run.bestMult], ['Lost to the wind', fmt(run.lost)], ['Time', clock(run.time) + '.' + Math.floor(run.time * 10 % 10)]].map(([a, c]) => `<div><dt>${a}</dt><dd>${c}</dd></div>`).join('');
  // a road finished for the first time opens the next car
  const now = open(), won = now > had; $('#take').hidden = !won; if (won) { $('#take').dataset.car = now; $('#take').textContent = `Take the rank ${GRADES[now]} car`; $('#rnote').textContent = `New car: ${CARS[now].name}, rank ${GRADES[now]}. ` + $('#rnote').textContent; setTimeout(() => sound.play('rank'), 900); } $('#take').classList.toggle('main', won); $('#next').classList.toggle('main', !won);
  $('#next').textContent = COURSES.at(-1) === def ? 'All roads' : 'Next road'; setTimeout(() => { if (state === 'result') show('result'); }, manual ? 0 : 900);
}

// ---- the first lesson: each tip waits for you to do the thing ----
const K = a => a.map(k => `<kbd>${k}</kbd>`).join(''), key = () => input.kind;
const TIPS = [
  { when: r => r.car.speed < 1 && !r.going, text: () => key() === 'touch' ? 'Drag the left side to steer. The car drives itself forward.<br>Tap <b>Handbrake</b> to start.' : key() === 'pad' ? `Hold ${K(['RT'])} to go` : `Hold ${K(['↑'])} to go`, done: r => r.car.speed > 9 },
  { when: r => r.pos.s > 52, text: () => key() === 'touch' ? 'Steer left and tap <b>Handbrake</b> to slide' : key() === 'pad' ? `Steer left and tap ${K(['A'])} to slide` : `Hold ${K(['←'])} and tap ${K(['Space'])} to slide`, done: r => r.alive },
  { when: r => r.alive, text: () => 'You lit the flame. Keep steering left with the power on.<br>More steering, more angle.', done: r => r.chainT > 2.2 },
  { when: r => r.alive, text: () => 'Slide close to a lantern to light it', done: r => r.lit.some(v => v) },
  { when: r => r.pos.s > 150 && r.alive, text: () => 'Now swing right. Each change of side raises the multiplier.', done: r => r.links > 0 || r.pos.s > 200 },
  { when: r => r.pos.s > 200, text: () => 'Hit a wall hard and the flame blows out, with every point and lantern you have not kept.', done: (r, t) => t > 4 },
  { when: r => r.pos.s > 262, text: () => 'Pass the braziers, or let the flame settle, to keep what you have.', done: (r, t) => t > 4 },
  { when: r => r.pos.s > 330, text: () => 'A bigger flame reaches further. Tall and high lanterns need one.', done: (r, t) => t > 4 },
];
function lesson(dt) {
  const T = TIPS[tipStep], e = $('#tip'); if (!def.intro || !T) return; const on = e.classList.contains('on');
  if (!on) { if (T.done(run, tipT) && !T.shown) { tipStep++; tipT = 0; return; } if (T.when(run)) { e.innerHTML = T.text(); e.classList.add('on'); tipT = 0; } }
  else { tipT += dt; if (T.done(run, tipT) && tipT > .5) { e.classList.remove('on'); tipStep++; tipT = 0; } }
}

// ---- numbers on screen ----
const map = $('#map'), mc = map.getContext('2d'); let mapBase, mapT = 0, mp = p => p;
function drawMapBase() { const B = course.box, s = 190 / Math.max(B.x1 - B.x0, B.z1 - B.z0), ox = 110 + (B.x0 + B.x1) / 2 * s, oy = 110 + (B.z0 + B.z1) / 2 * s; mp = (x, z) => [ox - x * s, oy - z * s]; mapBase = document.createElement('canvas'); mapBase.width = mapBase.height = 220; const c = mapBase.getContext('2d'); c.lineCap = c.lineJoin = 'round'; for (const [w, k] of [[11, '#0a1130a0'], [6, '#7f92bfd0']]) { c.beginPath(); for (let i = course.start; i <= course.finish; i += 3) c.lineTo(...mp(course.x[i], course.z[i])); c.lineWidth = w; c.strokeStyle = k; c.stroke(); } }
function drawMap() { mc.clearRect(0, 0, 220, 220); mc.drawImage(mapBase, 0, 0); for (const l of course.lanterns) { const v = run.lit[l.i]; if (!v) continue; const [a, b] = mp(l.x, l.z); mc.fillStyle = v === 2 ? '#ffb14e' : '#ff7a3c'; mc.beginPath(); mc.arc(a, b, 4.6, 0, 7); mc.fill(); } const [a, b] = mp(run.car.x, run.car.z); mc.fillStyle = '#fff'; mc.beginPath(); mc.arc(a, b, 6.5, 0, 7); mc.fill(); }
const T = {}; const text = (id, v) => { if (T[id] !== v) { T[id] = v; $(id).textContent = v; } }, tf = (id, v) => { if (T[id] !== v) { T[id] = v; $(id).style.transform = v; } };
function hud(dt) {
  text('#sc', fmt(run.score)); text('#time', clock(run.t)); text('#speed b', Math.round(run.car.speed * 3.6)); let n = 0; for (const v of run.lit) if (v) n++; text('#litn', String(n));
  if (dt === true) { keptT = msgT = 0; msg.textContent = ''; } else { if (msgT > 0 && (msgT -= dt) <= 0) msg.textContent = ''; keptT = Math.max(0, keptT - dt); }
  chainEl.classList.toggle('on', run.alive || keptT > 0); if (run.alive && !keptT) { text('#pot', fmt(run.pot)); $('#pot').textContent = fmt(run.pot); multEl.textContent = '×' + run.mult; if (msgT <= 0) { const h = run.heat; msg.textContent = !run.sliding ? 'Slide, or let it settle' : run.near > 1.25 ? 'Hugging the wall' : ''; } }
  $('#flame').classList.toggle('on', run.alive); tf('#heat', `scaleX(${(run.alive ? run.heat : 0).toFixed(3)})`); tf('#flame svg', `scale(${(.7 + run.heat * .8).toFixed(2)})`); $('#breath').classList.toggle('on', run.alive && !run.sliding); tf('#breath i', `scaleX(${clamp(run.breath / 2.2, 0, 1).toFixed(2)})`);
  if (dt === true || (mapT -= dt) < 0) { mapT = .12; drawMap(); }
}

// ---- loop ----
function tick(dt) {
  if (state === 'load') return; const held = input.read(); if (state === 'intro') { view.calm = calm(); intro.frame(dt); sound.music(0, true); return; }   // read every frame, so a gamepad works in the menus too
  if (screen === 'garage') { view.calm = calm(); run.alive = true; run.heat = .7; run.breath = 2.2; view.frame(run, { x: run.car.x, z: run.car.z, h: run.car.h }, dt, { mode: 'orbit', low: true }); sound.drive(run, true); sound.beast(null); sound.music(0, true); return; }
  if (state === 'dead') { dying(dt); return; }
  const playing = state === 'play', inp = playing && !autopilot ? held : null; let brake = false;
  if (state !== 'pause') { acc = Math.min(acc + dt, .12);
    while (acc >= DT) { acc -= DT; prev.x = run.car.x; prev.z = run.car.z; prev.h = run.car.h; const p = playing && !autopilot ? inp : drive(playing ? autopilot : demo, run, DT); brake = p.brake > .1; stepRun(run, p); if (playing && def.intro && run.going && run.step % 12 === 0) rec.push(Math.round(run.car.x * 50), Math.round(run.car.z * 50), Math.round(run.car.h * 500)); }
    if (state === 'menu' && run.done && (since += dt) > 5) { reset(); demo = makeDriver({ g: 8.5 }); } if (state === 'result') since += dt; }
  const k = acc / DT, pose = { x: prev.x + (run.car.x - prev.x) * k, z: prev.z + (run.car.z - prev.z) * k, h: prev.h + wrap(run.car.h - prev.h) * k }; let g = null;
  if (ghost && playing && save.set.ghost === '1') { const f = run.t * 20, i = Math.floor(f) * 3, d = ghost.d; if (i + 5 < d.length) { const u = f % 1, L = q => d[i + q] + (d[i + 3 + q] - d[i + q]) * u; g = { x: L(0) / 50, z: L(1) / 50, h: d[i + 2] / 500 + wrap((d[i + 5] - d[i + 2]) / 500) * u }; locate(course, g.x, g.z, ghost.at.i, ghost.at, 14); if (Math.hypot(course.x[ghost.at.i] - g.x, course.z[ghost.at.i] - g.z) > 14) locate(course, g.x, g.z, 0, ghost.at, course.n); g.y = ghost.at.y; } }
  view.calm = calm(); view.frame(run, pose, state === 'pause' ? 0 : dt, { mode: state === 'result' ? (since > .7 ? 'finale' : 'chase') : 'chase', since: since - .7, ghost: g, brake, frozen: state === 'pause', beast: behind(), mirror: playing && box });
  sound.beast(playing && run.beast ? closeness() : null, run.beast?.walked);
  const heat = run.alive ? run.heat : 0; sound.drive(run, state === 'menu' || state === 'pause'); sound.music(state === 'result' ? .9 : heat, state === 'menu'); if (playing) { hud(dt); lesson(dt); }
}
const closeness = () => clamp(1 - (run.beast.gap - 4) / 40, 0, 1);
function behind() { const b = run.beast; if (!b || state !== 'play' && state !== 'pause') return null; return { ...placeAt(course, b.s, b.d), at: b.walked / view.beast.info.stride, near: closeness() }; }
/** Caught, without the film: turn round and watch it come. */
function dying(dt) {
  since += dt; const t = Math.min(1, since / 1.35), c = run.car, b = placeAt(course, Math.max(0, run.beast.s - 2.2), run.beast.d), Y = run.pos.y, quiet = calm(); view.calm = quiet; const V = view.look.constructor;
  view.frame(run, { x: c.x, z: c.z, h: c.h }, dt, { mode: 'poster', frozen: true, inside: true, eye: new V(c.x, Y + 1.5, c.z), aim: new V(b.x, Y + 2.1, b.z), fov: 62, beast: { ...b, clip: 'kill', at: quiet ? .3 : t, near: 1 }, fade: quiet ? Math.max(.15, 1 - since * 1.4) : t < 1 ? 1 : Math.max(.12, 1 - (since - 1.35) * 5) });
  sound.drive(run, true); sound.beast(null); sound.music(0, true); if (since > 1.6 && screen !== 'dead' && !film.classList.contains('on')) show('dead');
}
function loop(now) { requestAnimationFrame(loop); const ms = now - last; last = now; if (manual) return; tick(Math.min(ms / 1000, .1)); view.adapt(ms); }

// ---- buttons and settings ----
const click = (id, f) => $(id).addEventListener('click', () => { sound.start(); sound.play('ui'); f(); });
click('#go', () => begin(picked)); click('#resume', resume); click('#again', restart); click('#quit', menu); click('#next', nextRoad); click('#retry', restart); click('#roads', menu); click('#car', garage); click('#gback', leaveGarage); click('#dretry', restart); click('#droads', menu); click('#take', () => { drivers(+$('#take').dataset.car); store(); $('#take').hidden = true; $('#next').classList.add('main'); $('#next').focus(); say(`${CARS[save.car].name} is yours`); $('#rnote').textContent = `You are driving the rank ${GRADES[save.car]} car.`; }); click('#back', () => show(from)); click('#tpause', pause); click('#tretry', restart);
document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => { from = screen; show(b.dataset.go); }));
for (const k of ['sfx', 'music', 'assist', 'motion', 'gfx', 'ghost', 'beast']) { const e = $('#' + k); e.value = save.set[k]; e.addEventListener('input', () => { save.set[k] = e.type === 'range' ? +e.value : e.value; store(); if (e.type === 'range') sound.setVol(k, +e.value); if (k === 'gfx') gfx(); if (k === 'assist' && run) run.assist = +e.value; }); }
const gfx = () => { view.auto = save.set.gfx === 'auto'; view.setLevel(view.auto ? 2 : +save.set.gfx); };
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') pause(); });

gfx(); picked = COURSES.some(c => c.id === save.at) ? save.at : COURSES[0].id; // Handles for the test scripts. `manual` stops the clock so a script can step it.
window.LS = { view, sound, input, save, get run() { return run; }, get state() { return state; }, begin, enter, garage, get intro() { return intro; }, restart, pause, resume, menu, pick, COURSES, tick, set manual(v) { manual = v; }, set auto(v) { autopilot = v ? makeDriver(v === true ? { g: 8.5 } : v) : null; }, go(sec, fps = 60) { for (let i = 0; i < sec * fps; i++) tick(1 / fps); }, ready: false };
opening().then(() => { LS.ready = true; requestAnimationFrame(t => { last = t; loop(t); }); }, e => { loadFailed(); throw e; });
