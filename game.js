// ============ SETTINGS (edit these) ============
const CONFIG = {
  goalPerLevel: 10,      // catches needed to finish a level
  baseSpeed: 260,        // bug speed (px/sec) on level 1
  speedPerLevel: 0.22,   // +22% speed each level
  hitRadius: 90,         // how forgiving a nose-tap is (px)
  holdToOpenMenuMs: 1200,
  levels: ['grass', 'stone', 'water'] // backgrounds, repeats after the last
};
// ===============================================

const cv = document.getElementById('game'), ctx = cv.getContext('2d');
const $ = id => document.getElementById(id);
let W, H, DPR, bg;
let level = 1, goal = 0, state = 'play', paused = false, soundOn = true;
try { level = parseInt(localStorage.getItem('dogbug_level')) || 1; } catch (e) {}

const rnd = (a, b) => a + Math.random() * (b - a);

// ---------- Backgrounds (generated, no image files needed) ----------
function makeBg(kind) {
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  if (kind === 'grass') {
    const gr = g.createLinearGradient(0, 0, 0, H);
    gr.addColorStop(0, '#1b2f8f'); gr.addColorStop(1, '#2a3fb0');
    g.fillStyle = gr; g.fillRect(0, 0, W, H);
    g.lineCap = 'round';
    for (let i = 0; i < W * H / 120; i++) {
      const x = rnd(0, W), y = rnd(0, H), a = rnd(0, Math.PI * 2), l = rnd(10, 38);
      g.strokeStyle = Math.random() < .7 ? 'rgba(205,215,255,' + rnd(.12, .4) + ')' : 'rgba(10,15,70,' + rnd(.2, .45) + ')';
      g.lineWidth = rnd(.7, 1.8);
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l); g.stroke();
    }
  } else if (kind === 'stone') {
    const s = 4, w = Math.ceil(W / s), h = Math.ceil(H / s), N = 70;
    const pts = Array.from({ length: N }, () => ({ x: rnd(0, w), y: rnd(0, h), t: rnd(.55, 1) }));
    const lo = document.createElement('canvas'); lo.width = w; lo.height = h;
    const lg = lo.getContext('2d'), img = lg.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let d1 = 1e9, d2 = 1e9, k = 0;
      for (let i = 0; i < N; i++) {
        const dx = x - pts[i].x, dy = y - pts[i].y, d = Math.sqrt(dx * dx + dy * dy);
        if (d < d1) { d2 = d1; d1 = d; k = i; } else if (d < d2) d2 = d;
      }
      const e = d2 - d1, t = pts[k].t, o = (y * w + x) * 4;
      const crack = e < 1.6 ? .25 : e < 3 ? .6 : 1;
      img.data[o] = (70 + 70 * t) * crack; img.data[o + 1] = (60 + 50 * t) * crack;
      img.data[o + 2] = (150 + 90 * t) * crack; img.data[o + 3] = 255;
    }
    lg.putImageData(img, 0, 0);
    g.imageSmoothingEnabled = true; g.drawImage(lo, 0, 0, W, H);
  } else { // water
    g.fillStyle = '#0a3a6b'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 40; i++) {
      const x = rnd(0, W), y = rnd(0, H), r = rnd(40, 160);
      const rg = g.createRadialGradient(x, y, r * .6, x, y, r);
      rg.addColorStop(0, 'rgba(90,200,255,0)'); rg.addColorStop(.85, 'rgba(120,220,255,.18)'); rg.addColorStop(1, 'rgba(120,220,255,0)');
      g.fillStyle = rg; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
    }
  }
  return c;
}

function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = innerWidth; H = innerHeight;
  cv.width = W * DPR; cv.height = H * DPR;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  bg = makeBg(CONFIG.levels[(level - 1) % CONFIG.levels.length]);
}
addEventListener('resize', resize);

// ---------- Sound ----------
let ac;
function tone(f, d, type = 'sine', v = .15, delay = 0) {
  if (!soundOn || !ac) return;
  const t = ac.currentTime + delay, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.0001, t + d);
  o.connect(g).connect(ac.destination); o.start(t); o.stop(t + d);
}
const sCatch = () => [660, 880, 1320].forEach((f, i) => tone(f, .25, 'triangle', .18, i * .06));
const sMiss = () => tone(220, .1, 'sine', .08);
const sLevel = () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, .35, 'triangle', .18, i * .1));

// ---------- Bug ----------
const bug = { x: 0, y: 0, tx: 0, ty: 0, r: 26, pause: 0, nextPause: 1, boost: 0, hidden: 0, wing: 0, trailT: 0 };
function speed() { return CONFIG.baseSpeed * (1 + CONFIG.speedPerLevel * (level - 1)) * (bug.boost > 0 ? 2.2 : 1); }
function newTarget() { bug.tx = rnd(60, W - 60); bug.ty = rnd(110, H - 130); }
function spawnBug() {
  const edge = Math.floor(rnd(0, 4));
  bug.x = edge === 0 ? -40 : edge === 1 ? W + 40 : rnd(0, W);
  bug.y = edge === 2 ? -40 : edge === 3 ? H + 40 : rnd(0, H);
  newTarget(); bug.pause = 0; bug.nextPause = rnd(.6, 1.6);
}

// ---------- Particles ----------
const parts = [];
function burst(x, y, n, big) {
  const cols = ['#ffd54a', '#ffb300', '#fff3b0', '#6ec6ff', '#ff8a65'];
  for (let i = 0; i < n; i++) {
    const a = rnd(0, 6.28), s = rnd(80, big ? 520 : 340);
    parts.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: rnd(.6, 1.3), max: 1.3, size: rnd(4, big ? 13 : 10), c: cols[Math.floor(rnd(0, cols.length))], spin: rnd(-6, 6), rot: rnd(0, 6) });
  }
}
function star(x, y, r, rot) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const rr = i % 2 ? r * .45 : r, a = rot + i * Math.PI / 5 - Math.PI / 2;
    ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * rr, y + Math.sin(a) * rr);
  }
  ctx.closePath(); ctx.fill();
}

// ---------- Input ----------
cv.addEventListener('pointerdown', e => {
  if (!ac) { try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (_) {} }
  if (ac && ac.state === 'suspended') ac.resume();
  if (paused || state !== 'play' || bug.hidden > 0) { burst(e.clientX, e.clientY, 6); return; }
  const d = Math.hypot(e.clientX - bug.x, e.clientY - bug.y);
  if (d < CONFIG.hitRadius) catchBug(); 
  else { burst(e.clientX, e.clientY, 8); sMiss(); if (d < 260) bug.boost = .7; } // near miss: bug darts away
});
function catchBug() {
  burst(bug.x, bug.y, 40, true); sCatch();
  goal++; $('goal').textContent = goal;
  if (goal >= CONFIG.goalPerLevel) return levelUp();
  bug.hidden = .7; // short pause, then a new bug appears
}
function levelUp() {
  state = 'levelup'; sLevel();
  for (let i = 0; i < 6; i++) setTimeout(() => burst(rnd(60, W - 60), rnd(100, H - 100), 40, true), i * 250);
  $('msg').textContent = 'Level ' + (level + 1) + '!'; $('msg').classList.add('show');
  setTimeout(() => { $('msg').classList.remove('show'); setLevel(level + 1); }, 2200);
}
function setLevel(n) {
  level = n; goal = 0; state = 'play';
  try { localStorage.setItem('dogbug_level', level); } catch (_) {}
  $('goal').textContent = 0; $('goalMax').textContent = CONFIG.goalPerLevel; $('badge').textContent = level;
  bg = makeBg(CONFIG.levels[(level - 1) % CONFIG.levels.length]);
  bug.hidden = .4; spawnBug();
}

// ---------- Parent menu (hold the door button) ----------
let holdT;
const door = $('door');
door.addEventListener('pointerdown', e => { e.stopPropagation(); holdT = setTimeout(() => { paused = true; $('menu').classList.remove('hidden'); }, CONFIG.holdToOpenMenuMs); });
['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => door.addEventListener(ev, () => clearTimeout(holdT)));
$('resume').onclick = () => { paused = false; $('menu').classList.add('hidden'); };
$('restart').onclick = () => { $('resume').onclick(); setLevel(level); };
$('reset').onclick = () => { $('resume').onclick(); setLevel(1); };
$('sound').onclick = () => { soundOn = !soundOn; $('sound').textContent = 'Sound: ' + (soundOn ? 'on' : 'off'); };

// ---------- Drawing ----------
function drawBug(t) {
  if (bug.hidden > 0) return;
  const { x, y } = bug, flap = Math.sin(bug.wing) * .5 + .7;
  const g = ctx.createRadialGradient(x, y, 4, x, y, 90);
  g.addColorStop(0, 'rgba(255,200,60,.65)'); g.addColorStop(1, 'rgba(255,140,0,0)');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, 90, 0, 7); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,.55)';
  [-1, 1].forEach(s => { ctx.beginPath(); ctx.ellipse(x + s * 22, y - 10, 20 * flap, 30, s * .5, 0, 7); ctx.fill(); });
  ctx.fillStyle = '#ffc928'; ctx.beginPath(); ctx.ellipse(x, y, 20, 28, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#ff9d00'; ctx.beginPath(); ctx.ellipse(x, y + 8, 18, 12, 0, 0, 7); ctx.fill();
  ctx.fillStyle = '#4a2c00'; ctx.beginPath(); ctx.arc(x - 7, y - 12, 3, 0, 7); ctx.arc(x + 7, y - 12, 3, 0, 7); ctx.fill();
}

// ---------- Main loop ----------
let last = performance.now();
function frame(now) {
  const dt = Math.min((now - last) / 1000, .05); last = now;
  if (!paused) update(dt);
  ctx.drawImage(bg, 0, 0, W, H);
  for (const p of parts) {
    ctx.globalAlpha = Math.max(0, p.life / p.max); ctx.fillStyle = p.c;
    star(p.x, p.y, p.size, p.rot);
  }
  ctx.globalAlpha = 1;
  drawBug(now);
  requestAnimationFrame(frame);
}
function update(dt) {
  bug.wing += dt * 40;
  if (bug.boost > 0) bug.boost -= dt;
  if (bug.hidden > 0) { bug.hidden -= dt; if (bug.hidden <= 0 && state === 'play') spawnBug(); }
  else if (state === 'play') {
    if (bug.pause > 0) bug.pause -= dt; // stop-and-go movement keeps dogs interested
    else {
      const dx = bug.tx - bug.x, dy = bug.ty - bug.y, d = Math.hypot(dx, dy), s = speed() * dt;
      if (d < s) newTarget(); else { bug.x += dx / d * s; bug.y += dy / d * s; }
      bug.nextPause -= dt;
      if (bug.nextPause <= 0) { bug.pause = rnd(.2, .5); bug.nextPause = rnd(.8, 2); }
      bug.trailT -= dt;
      if (bug.trailT <= 0) { bug.trailT = .04; parts.push({ x: bug.x + rnd(-8, 8), y: bug.y + rnd(-8, 8), vx: 0, vy: 0, life: 1, max: 1, size: rnd(3, 6), c: '#ffd54a', spin: 3, rot: 0 }); }
    }
  }
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]; p.life -= dt;
    if (p.life <= 0) { parts.splice(i, 1); continue; }
    p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= .97; p.vy *= .97; p.rot += p.spin * dt;
  }
}

// ---------- Start ----------
resize();
$('goalMax').textContent = CONFIG.goalPerLevel; $('badge').textContent = level;
spawnBug();
requestAnimationFrame(frame);
