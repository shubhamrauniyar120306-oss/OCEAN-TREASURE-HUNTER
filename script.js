'use strict';
const $ = id => document.getElementById(id);
const cv = $('sea'), c = cv.getContext('2d');
const rnd = (a, b) => a + Math.random() * (b - a);

/* ---------- Data ---------- */
const MODES = { adventure: 'Adventure', time: 'Time Challenge', hunt: 'Treasure Hunt', endless: 'Endless Ocean' };
const ZONES = [ // name, shallow water, deep water, sand, coral
  ['Coral Reef', '#1fb6c9', '#075a86', '#d9b56c', '#ff6f7d'],
  ['Kelp Forest', '#2a9d78', '#06423f', '#a89a5b', '#8bd64a'],
  ['Sunken Ruins', '#4a78b5', '#1b2760', '#9b8f86', '#f2a65a'],
  ['Midnight Trench', '#182a5c', '#03061a', '#4b4762', '#b06cff']];
const SUBS = [ // name, lifetime coins needed, colour, speed, hull
  ['Guppy', 0, '#ffd23f', 210, 3], ['Barracuda', 150, '#ff6f61', 260, 3], ['Leviathan', 500, '#9d7bff', 230, 5]];
const UPGRADES = { tank: 'Oxygen tank', engine: 'Engine', magnet: 'Magnet' };
const AWARDS = [['First chest', s => s.chests >= 1], ['Chest master (15)', s => s.chests >= 15],
  ['Rich diver (500 coins)', s => s.total >= 500], ['Deep explorer (level 4)', s => s.level >= 4]];

/* ---------- Saved progress ---------- */
let save = { total: 0, wallet: 0, chests: 0, level: 1, sub: 0, tank: 0, engine: 0, magnet: 0, best: {}, muted: false };
try { Object.assign(save, JSON.parse(localStorage.getItem('oth')) || {}); } catch (e) { /* storage blocked */ }
const persist = () => { try { localStorage.setItem('oth', JSON.stringify(save)); } catch (e) { /* ignore */ } };

/* ---------- Synthesised sound and music ---------- */
let audio, note = 0;
function initAudio() {
  const A = window.AudioContext || window.webkitAudioContext;
  if (!audio && A) audio = new A();
  if (audio && audio.state === 'suspended') audio.resume();
}
function tone(f, dur, type = 'sine', vol = .1, end = f) {
  if (!audio || save.muted) return;
  const o = audio.createOscillator(), v = audio.createGain(), t = audio.currentTime;
  o.type = type;
  o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(end, t + dur);
  v.gain.setValueAtTime(vol, t); v.gain.exponentialRampToValueAtTime(.001, t + dur);
  o.connect(v); v.connect(audio.destination); o.start(t); o.stop(t + dur);
}
setInterval(() => {
  if (state !== 'play') return;
  const tune = [262, 330, 392, 494, 440, 392, 330, 294];
  tone(tune[note % 8], .6, 'sine', .04);
  if (note % 4 === 0) tone(tune[note % 8] / 4, 1.4, 'triangle', .09);
  note++;
}, 420);

/* ---------- State ---------- */
let W, H, state = 'menu', mode = 'adventure', g, last = 0, clock = 0, keys = {}, joy = { x: 0, y: 0 };
const bubbles = Array.from({ length: 35 }, () => ({ x: Math.random(), y: Math.random(), r: rnd(2, 6) }));

function newGame() {
  const s = SUBS[save.sub] || SUBS[0];
  g = { x: W * .2, y: H * .5, face: 1, hull: s[4], o2: 100 + save.tank * 25, score: 0, coins: 0, level: 1,
    goal: 300, time: 90, items: [], spawn: 0, station: 8, chest: 5, shield: 0, boost: 0, safe: 2,
    mission: 0, progress: 0, msg: '', msgTime: 0 };
  say(mode === 'hunt' ? missionText() : ZONES[0][0]);
}
const say = t => { g.msg = t; g.msgTime = 2.2; };

/* Missions rotate between three targets and grow each round */
function mission() {
  const [type, label, base] = [['chest', 'Uncover hidden chests', 1], ['diamond', 'Collect diamonds', 3], ['coin', 'Collect gold coins', 8]][g.mission % 3];
  return { type, label, need: base + Math.floor(g.mission / 3) };
}
const missionText = () => `${mission().label}: ${g.progress}/${mission().need}`;

function add(type, x, y, extra = {}) { g.items.push({ type, x, y, t: rnd(0, 6), ...extra }); }

function spawn() {
  const r = Math.random(), x = W + 60, y = rnd(90, H - 110);
  if (r < .34) for (let i = 0; i < 4; i++) add('coin', x + i * 34, y);
  else if (r < .46) add('diamond', x, y);
  else if (r < .50) add(Math.random() < .5 ? 'shield' : 'boost', x, y);
  else if (r < .68) add('shark', x, y, { vx: 60 + g.level * 12 });
  else if (r < .86) add('jelly', x, y);
  else add('rock', x, H - 50, { size: rnd(35, 60 + Math.min(g.level, 6) * 8) });
}

/* ---------- Update ---------- */
function update(dt) {
  const sub = SUBS[save.sub] || SUBS[0], max = 100 + save.tank * 25;
  const speed = (sub[3] + save.engine * 25) * (g.boost > 0 ? 1.6 : 1);
  let dx = joy.x + (keys.arrowright || keys.d ? 1 : 0) - (keys.arrowleft || keys.a ? 1 : 0);
  let dy = joy.y + (keys.arrowdown || keys.s ? 1 : 0) - (keys.arrowup || keys.w ? 1 : 0);
  const len = Math.max(1, Math.hypot(dx, dy));
  g.x = Math.max(30, Math.min(W - 30, g.x + dx / len * speed * dt));
  g.y = Math.max(75, Math.min(H - 60, g.y + dy / len * speed * dt));
  if (dx) g.face = Math.sign(dx);
  for (const k of ['shield', 'boost', 'safe', 'msgTime']) g[k] = Math.max(0, g[k] - dt);

  const flow = 90 + Math.min(g.level, 10) * 12;
  if ((g.spawn -= dt) <= 0) { spawn(); g.spawn = Math.max(.45, 1.15 - g.level * .07); }
  if ((g.station -= dt) <= 0) { add('station', W + 60, H - 60); g.station = 16; }
  if ((g.chest -= dt) <= 0) { add('hidden', W + 60, H - 62); g.chest = mode === 'hunt' ? 7 : 14; }

  g.o2 -= (2.4 + Math.min(g.level, 8) * .25) * dt;
  if (mode === 'time' && (g.time -= dt) <= 0) return end('Time is up!');

  for (const o of g.items) {
    o.t += dt;
    o.x -= (flow + (o.vx || 0)) * dt;
    if (o.type === 'jelly') o.y += Math.sin(o.t * 2) * 55 * dt;
    if (o.type === 'shark') o.y += Math.sign(g.y - o.y) * Math.min(g.level * 7, 50) * dt;
    const d = Math.hypot(o.x - g.x, o.y - g.y);
    if (o.type === 'station') { // hover inside the column of bubbles to refill
      if (Math.abs(o.x - g.x) < 50 && g.y > H - 220) {
        g.o2 = Math.min(max, g.o2 + 45 * dt);
        if (Math.random() < dt * 8) tone(rnd(500, 900), .1, 'sine', .05);
      }
    } else if (o.type === 'hidden') { // sonar reveals a buried chest when close
      if (d < 130) { o.type = 'chest'; say('Hidden chest found!'); tone(300, .5, 'triangle', .15, 900); }
    } else if (['coin', 'diamond', 'chest', 'shield', 'boost'].includes(o.type)) {
      if (save.magnet && o.type === 'coin' && d < 40 + save.magnet * 45) {
        o.x += (g.x - o.x) * dt * 8; o.y += (g.y - o.y) * dt * 8;
      }
      if (d < 36) collect(o);
    } else if (d < (o.type === 'rock' ? o.size * .75 : 26) + 18 && !g.safe && !g.shield) {
      g.hull--; g.safe = 1.5; tone(180, .5, 'sawtooth', .2, 40);
    }
  }
  g.items = g.items.filter(o => !o.done && o.x > -90);
  if (mode === 'adventure' && g.score >= g.goal) { g.goal += 300 + g.level * 100; levelUp(); }
  if (mode === 'endless' || mode === 'time') { while (g.score >= g.level * g.level * 250) levelUp(); }
  if (g.hull <= 0) end('Your submarine broke apart');
  else if (g.o2 <= 0) end('Out of oxygen');
}

function levelUp() {
  g.level++; g.o2 = 100 + save.tank * 25;
  save.level = Math.max(save.level, g.level);
  say(`Level ${g.level}: ${ZONES[(g.level - 1) % 4][0]}`); tone(400, .7, 'square', .08, 1200);
}

function collect(o) {
  o.done = true;
  if (o.type === 'shield' || o.type === 'boost') {
    g[o.type] = 6; say(o.type === 'shield' ? 'Shield!' : 'Speed boost!'); tone(300, .4, 'square', .08, 900); return;
  }
  const [points, coins] = { coin: [10, 1], diamond: [50, 5], chest: [150, 20] }[o.type];
  g.score += points; g.coins += coins; save.wallet += coins; save.total += coins;
  if (o.type === 'chest') save.chests++;
  tone(o.type === 'coin' ? 900 : 600, .18, 'triangle', .12, 1600);
  if (mode === 'hunt' && o.type === mission().type && ++g.progress >= mission().need) {
    g.mission++; g.progress = 0; g.score += 200; levelUp();
    say('Mission complete! ' + missionText());
  }
}

/* ---------- Drawing ---------- */
function oval(x, y, rx, ry, color) {
  c.fillStyle = color; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); c.fill();
}
function poly(color, ...p) {
  c.fillStyle = color; c.beginPath(); c.moveTo(p[0], p[1]);
  for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
  c.fill();
}
function line(color, width, x1, y1, cx, cy, x2, y2) {
  c.strokeStyle = color; c.lineWidth = width; c.lineCap = 'round';
  c.beginPath(); c.moveTo(x1, y1); c.quadraticCurveTo(cx, cy, x2, y2); c.stroke();
}

function scene() {
  const [, top, deep, sand, coral] = ZONES[(g.level - 1) % 4];
  const water = c.createLinearGradient(0, 0, 0, H);
  water.addColorStop(0, top); water.addColorStop(1, deep);
  c.fillStyle = water; c.fillRect(0, 0, W, H);
  for (let i = 0; i < 4; i++) // light rays
    poly('#ffffff0c', i * W / 3, 0, i * W / 3 + 40, 0, i * W / 3 - 80 + Math.sin(clock + i) * 30, H, i * W / 3 - 180, H);
  for (let x = 0; x < W + 40; x += 40) oval(x - clock * 20 % 40, 8 + Math.sin(clock * 2 + x) * 4, 30, 10, '#bff8ff55');
  c.fillStyle = sand; c.fillRect(0, H - 40, W, 40);
  for (let i = -1; i < W / 90 + 2; i++) { // scrolling coral and weeds
    const x = i * 90 - clock * 60 % 90, n = Math.abs(i + Math.floor(clock * 60 / 90)) % 3;
    const sway = Math.sin(clock * 2 + i) * 9;
    for (let k = -1; k < 2; k++) {
      line(n ? coral : '#2fbf71', n ? 9 : 5, x, H - 35, x + k * 10, H - 60, x + k * 22 + sway, H - 70 - n * 14);
      if (n === 2) oval(x + k * 22 + sway, H - 98, 8, 8, '#ffd1dc');
    }
  }
  for (const b of bubbles) {
    const y = ((b.y * H - clock * b.r * 9) % H + H) % H;
    oval(b.x * W + Math.sin(clock + b.r) * 8, y, b.r, b.r, '#ffffff44');
  }
}

function draw(o) {
  c.save(); c.translate(o.x, o.y);
  if (o.type === 'coin') { const w = Math.abs(Math.cos(o.t * 3)) * 10 + 3; oval(0, 0, w, 13, '#ffd23f'); oval(0, 0, w / 2, 7, '#e89a1c'); }
  if (o.type === 'diamond') { poly('#8ff7ff', -16, -5, -8, -14, 8, -14, 16, -5, 0, 16); poly('#fff', -6, -5, 0, -14, 6, -5, 0, 12); }
  if (o.type === 'chest') { c.fillStyle = '#8a4b23'; c.fillRect(-22, -14, 44, 30); oval(0, -14, 22, 10, '#a9602c'); c.fillStyle = '#ffd23f'; c.fillRect(-22, -5, 44, 5); c.fillRect(-5, -8, 10, 13); }
  if (o.type === 'hidden') { oval(0, 14, 26, 8, '#0003'); oval(Math.sin(o.t * 3) * 12, 6, 3, 3, '#fff6a0'); }
  if (o.type === 'shield' || o.type === 'boost') { oval(0, 0, 18, 18, '#ffffff55'); c.font = '22px sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(o.type === 'shield' ? '🛡️' : '⚡', 0, 1); }
  if (o.type === 'shark') { const tail = Math.sin(o.t * 9) * 7; poly('#7d93a8', 24, 0, 52, -20 + tail, 46, tail / 2, 52, 18 + tail); oval(0, 0, 38, 15, '#8fa6bb'); poly('#7d93a8', -5, -12, 14, -34, 18, -10); oval(-6, 7, 27, 7, '#e8eef2'); oval(-23, -4, 3, 3, '#000'); line('#400', 2, -35, 4, -25, 10, -14, 5); }
  if (o.type === 'jelly') { for (let i = -2; i < 3; i++) line('#ff9ee5', 3, i * 7, 0, i * 7 + Math.sin(o.t * 5 + i) * 10, 16, i * 7, 32); oval(0, -4, 22, 17, '#e86cd0cc'); oval(-7, -6, 3, 3, '#000'); oval(7, -6, 3, 3, '#000'); }
  if (o.type === 'rock') { const s = o.size; poly('#4a5568', -s, 20, -s * .6, -s * .6, 0, -s, s * .7, -s * .5, s, 20); oval(-s * .2, -s * .5, s * .25, s * .15, '#718096'); }
  if (o.type === 'station') { c.fillStyle = '#cbd5e0'; c.fillRect(-28, -6, 56, 26); oval(0, -6, 28, 10, '#4fd1c5'); for (let i = 0; i < 9; i++) { const y = (o.t * 70 + i * 18) % 160; oval(Math.sin(y / 14 + i) * 16, -y, 5, 5, '#dffbffaa'); } c.fillStyle = '#033'; c.font = 'bold 16px sans-serif'; c.textAlign = 'center'; c.fillText('O₂', 0, 12); }
  c.restore();
}

function drawSub() {
  const color = (SUBS[save.sub] || SUBS[0])[2];
  c.save(); c.translate(g.x, g.y); c.scale(g.face, 1);
  if (g.safe && Math.sin(clock * 30) > 0) c.globalAlpha = .4;
  oval(-36, Math.sin(clock * 30) * 2, 4, 14, '#cbd5e0');
  c.fillStyle = color; c.fillRect(-8, -30, 20, 18); c.fillRect(4, -40, 5, 12);
  oval(0, 0, 34, 19, color); oval(12, -2, 10, 10, '#fff'); oval(12, -2, 7, 7, '#3bc9f0'); oval(-10, -2, 6, 6, '#2d3748');
  poly('#ffffff18', 32, 0, 130, -30, 130, 30);
  if (g.shield) oval(0, -4, 48, 38, '#7ff6e855');
  c.restore();
}

function frame(now) {
  const dt = Math.min(.033, (now - last) / 1000 || 0); last = now;
  if (state !== 'pause') clock += dt;
  if (state === 'play') update(dt);
  scene(); g.items.forEach(draw); drawSub();
  if (state === 'play') {
    const max = 100 + save.tank * 25, bars = Math.max(0, Math.ceil(g.o2 / max * 10));
    $('stats').textContent = `O₂ ${'▮'.repeat(bars)}${'▯'.repeat(10 - bars)}\nHull ${'❤'.repeat(Math.max(0, g.hull))}\nScore ${g.score}  🪙 ${g.coins}\n` +
      (mode === 'time' ? `⏱ ${Math.ceil(g.time)}s` : mode === 'hunt' ? missionText() : mode === 'adventure' ? `Level ${g.level}, goal ${g.goal}` : `Level ${g.level}`);
    if (g.msgTime) { c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = 'bold 20px sans-serif'; c.fillText(g.msg, W / 2, H * .24, W - 20); }
    if (g.o2 < 25 && Math.sin(clock * 8) > 0) { c.fillStyle = '#ff000022'; c.fillRect(0, 0, W, H); }
  }
  requestAnimationFrame(frame);
}

/* ---------- Screens ---------- */
function show(next) {
  state = next; keys = {}; resetStick();
  $('panel').classList.toggle('off', next === 'play');
  document.body.classList.toggle('playing', next === 'play');
  $('stats').hidden = next === 'menu';
  $('pause').hidden = $('restart').hidden = next === 'menu';
  if (document.activeElement) document.activeElement.blur();
}
function screen(title, text, buttons) {
  $('title').textContent = title; $('text').textContent = text; $('buttons').textContent = '';
  for (const [label, action, main] of buttons) {
    const b = document.createElement('button');
    b.textContent = label; b.onclick = action; if (main) b.className = 'main';
    $('buttons').append(b);
  }
}
function start(m) { mode = m; initAudio(); newGame(); show('play'); }

function menu() {
  newGame(); show('menu');
  const awards = AWARDS.map(([name, done]) => `${done(save) ? '🏆' : '🔒'} ${name}`).join('\n');
  const buttons = Object.entries(MODES).map(([key, name]) => [`${name}\nBest ${save.best[key] || 0}`, () => start(key), true]);
  SUBS.forEach(([name, need], i) => buttons.push([
    save.total < need ? `🔒 ${name} at ${need} coins` : `${save.sub === i ? '✔ ' : ''}${name}`,
    () => { if (save.total >= need) { save.sub = i; persist(); menu(); } }]));
  for (const [key, name] of Object.entries(UPGRADES)) {
    const lvl = save[key], cost = 40 * (lvl + 1);
    buttons.push([lvl >= 3 ? `${name}: max` : `${name} ${lvl}/3, buy for ${cost} 🪙`, () => {
      if (lvl < 3 && save.wallet >= cost) { save.wallet -= cost; save[key]++; persist(); menu(); }
    }]);
  }
  screen('Ocean Treasure Hunter', `Move with arrows, WASD or the joystick. Hover in O₂ bubbles to breathe. Sparkles in the sand hide chests.\nSpending coins: ${save.wallet}\n${awards}`, buttons);
}

function end(reason) {
  const record = g.score > (save.best[mode] || 0);
  if (record) save.best[mode] = g.score;
  persist(); show('over');
  screen('Game Over', `${reason}\n${record ? 'New high score!\n' : ''}Score ${g.score}\nCoins ${g.coins}\nBest ${save.best[mode] || 0}`,
    [['Restart', () => start(mode), true], ['Main menu', menu, true]]);
}

function pause() {
  if (state === 'pause') { initAudio(); show('play'); }
  else if (state === 'play') {
    persist(); show('pause');
    screen('Paused', 'The sea is waiting.', [['Resume', pause, true], ['Main menu', menu, true]]);
  }
}
const muteIcon = () => $('mute').textContent = save.muted ? '🔇' : '🔊';

/* ---------- Input ---------- */
$('pause').onclick = pause;
$('restart').onclick = () => start(mode);
$('mute').onclick = () => { initAudio(); save.muted = !save.muted; persist(); muteIcon(); $('mute').blur(); };
addEventListener('keydown', e => {
  const k = e.key.toLowerCase();
  if (k === 'p' || k === 'escape') pause();
  else if (state === 'play') { keys[k] = true; if (k.startsWith('arrow')) e.preventDefault(); }
});
addEventListener('keyup', e => keys[e.key.toLowerCase()] = false);

const stick = $('stick'), knob = stick.firstElementChild;
function resetStick() { joy = { x: 0, y: 0 }; const k = document.querySelector('#stick i'); k.style.transform = ''; }
function steer(e) {
  const r = stick.getBoundingClientRect();
  let x = (e.clientX - r.left - 60) / 45, y = (e.clientY - r.top - 60) / 45;
  const len = Math.max(1, Math.hypot(x, y));
  joy = { x: x / len, y: y / len };
  knob.style.transform = `translate(${joy.x * 36}px, ${joy.y * 36}px)`;
}
stick.addEventListener('pointerdown', e => { e.preventDefault(); stick.setPointerCapture(e.pointerId); steer(e); });
stick.addEventListener('pointermove', e => { if (stick.hasPointerCapture(e.pointerId)) steer(e); });
['pointerup', 'pointercancel', 'lostpointercapture'].forEach(n => stick.addEventListener(n, resetStick));
document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') pause(); });

/* The world is scaled so phones and desktops see a fair play area */
function resize() {
  const k = Math.min(innerHeight / 600, innerWidth / 450), ratio = devicePixelRatio || 1;
  W = innerWidth / k; H = innerHeight / k;
  cv.width = innerWidth * ratio; cv.height = innerHeight * ratio;
  c.setTransform(ratio * k, 0, 0, ratio * k, 0, 0);
}
addEventListener('resize', resize);
resize(); muteIcon(); menu(); requestAnimationFrame(frame);
