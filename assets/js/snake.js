// Snake: canvas renderer with smooth movement, bonus food, two modes and saved best scores.
// Markup hooks: [data-snake] root containing canvas, overlay and HUD elements (see j-snake.html).
(() => {
  const root = document.querySelector('[data-snake]');
  if (!root) return;

  const N = 20;                       // grid is N x N cells
  const START_MS = 140, MIN_MS = 72;  // tick length at start, and the fastest it gets
  const BONUS_EVERY = 5, BONUS_TICKS = 45;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  const $ = sel => root.querySelector(sel);
  const cv = $('canvas'), ctx = cv.getContext('2d');
  const board = $('.board');
  const hud = { score: $('[data-score]'), best: $('[data-best]'), level: $('[data-level]'), live: $('[data-live]') };
  const ov = { el: $('.overlay'), title: $('.overlay h2'), text: $('.overlay p'), badge: $('.overlay .badge'), btn: $('.overlay button') };
  const pauseBtn = $('[data-pause]'), restartBtn = $('[data-restart]'), soundBtn = $('[data-sound]');
  const modeBtns = root.querySelectorAll('[data-mode]');

  // ---- Persistence (best scores, mode, sound). Storage can be unavailable; the game still works.
  const load = (k, d) => { try { const v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } };
  const save = (k, v) => { try { localStorage.setItem(k, v); } catch (e) {} };
  let mode = load('snake-mode', 'classic');
  let sound = load('snake-sound', 'off') === 'on';
  const best = { classic: +load('snake-best-classic', 0) || 0, wrap: +load('snake-best-wrap', 0) || 0 };

  // ---- Game state
  let snake, from, dir, queue, food, bonus, score, eaten, tickMs, grow, phase, acc, newBest;
  let particles = [], shake = 0, last = 0;

  const same = (a, b) => a.x === b.x && a.y === b.y;
  const onSnake = (p, list = snake) => list.some(s => same(s, p));
  function spawn() {
    const free = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const p = { x, y };
      if (!onSnake(p) && !(food && same(food, p)) && !(bonus && same(bonus, p))) free.push(p);
    }
    return free.length ? free[Math.floor(Math.random() * free.length)] : null;
  }

  function reset() {
    snake = [{ x: 7, y: 10 }, { x: 6, y: 10 }, { x: 5, y: 10 }];
    from = snake.map(p => ({ ...p }));
    dir = { x: 1, y: 0 }; queue = [];
    food = null; bonus = null; food = spawn();
    score = 0; eaten = 0; tickMs = START_MS; grow = 0; acc = 0; newBest = false;
    particles = []; shake = 0;
    setPhase('ready');
    updateHud();
  }

  function setPhase(p) {
    phase = p;
    const show = p !== 'running';
    ov.el.hidden = !show;
    ov.badge.hidden = true;
    if (p === 'ready') {
      ov.title.textContent = 'Ready?';
      ov.text.textContent = matchMedia('(pointer: coarse)').matches ? 'Swipe on the board, or tap Start.' : 'Press an arrow key to start.';
      ov.btn.textContent = 'Start';
    } else if (p === 'paused') {
      ov.title.textContent = 'Paused';
      ov.text.textContent = 'Press Space to carry on.';
      ov.btn.textContent = 'Resume';
    } else if (p === 'over') {
      ov.title.textContent = 'Game over';
      ov.text.textContent = `You scored ${score}. Best in ${mode === 'wrap' ? 'Wrap' : 'Classic'}: ${best[mode]}.`;
      ov.badge.hidden = !newBest;
      ov.btn.textContent = 'Play again';
    }
    pauseBtn.textContent = p === 'paused' ? 'Resume' : 'Pause';
    pauseBtn.disabled = p === 'ready' || p === 'over';
    if (p === 'over') hud.live.textContent = `Game over. Score ${score}.`;
  }

  function updateHud() {
    hud.score.textContent = score;
    hud.best.textContent = best[mode];
    hud.level.textContent = 1 + Math.floor(eaten / BONUS_EVERY);
  }

  function start() { if (phase === 'ready' || phase === 'paused') { setPhase('running'); acc = 0; } }
  function togglePause() {
    if (phase === 'running') setPhase('paused');
    else if (phase === 'paused') start();
    else if (phase === 'ready') start();
    else if (phase === 'over') { reset(); start(); }
  }

  function turn(nd) {
    if (phase === 'over') return;
    const lastDir = queue.length ? queue[queue.length - 1] : dir;
    if ((nd.x === -lastDir.x && nd.y === -lastDir.y) || (nd.x === lastDir.x && nd.y === lastDir.y)) { if (phase === 'ready') start(); return; }
    if (queue.length < 3) queue.push(nd);
    if (phase === 'ready' || phase === 'paused') start();
  }

  // ---- One game tick
  function step() {
    if (queue.length) dir = queue.shift();
    const old = snake;
    let head = { x: old[0].x + dir.x, y: old[0].y + dir.y };
    if (mode === 'wrap') { head.x = (head.x + N) % N; head.y = (head.y + N) % N; }
    else if (head.x < 0 || head.y < 0 || head.x >= N || head.y >= N) return die();
    // The tail moves out of the way this tick unless we're growing
    const body = grow > 0 ? old : old.slice(0, -1);
    if (onSnake(head, body)) return die();

    snake = [head, ...body];
    if (grow > 0) grow--;
    // Where each segment was last tick, for smooth in-between drawing
    from = snake.map((_, i) => ({ ...old[Math.max(0, i - 1)] }));

    if (food && same(head, food)) {
      score += 1; eaten += 1; grow += 1;
      tickMs = Math.max(MIN_MS, START_MS - eaten * 2.6);
      burst(food, '#a7b58a', 10);
      blip(420 + eaten * 12, .07);
      food = spawn();
      if (eaten % BONUS_EVERY === 0 && !bonus) { bonus = spawn(); if (bonus) bonus.ttl = BONUS_TICKS; }
      hud.live.textContent = `Score ${score}.`;
    }
    if (bonus) {
      if (same(head, bonus)) {
        score += 5; grow += 2;
        burst(bonus, '#e6d29b', 18);
        blip(660, .08); setTimeout(() => blip(880, .1), 70);
        bonus = null;
        hud.live.textContent = `Bonus. Score ${score}.`;
      } else if (--bonus.ttl <= 0) bonus = null;
    }
    if (!food) return win();
    updateHud();
  }

  function finish() {
    if (score > best[mode]) { best[mode] = score; newBest = score > 0; save(`snake-best-${mode}`, score); }
    updateHud();
  }
  function die() {
    finish();
    shake = reduce ? 0 : 12;
    blip(140, .25, 'sawtooth');
    setPhase('over');
  }
  function win() {
    finish();
    setPhase('over');
    ov.title.textContent = 'You filled the board';
  }

  // ---- Effects
  function burst(p, color, n) {
    if (reduce) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = .04 + Math.random() * .12;
      particles.push({ x: p.x + .5, y: p.y + .5, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 1, color });
    }
  }
  let audio;
  function blip(freq, dur, type = 'square') {
    if (!sound) return;
    try {
      audio = audio || new AudioContext();
      const o = audio.createOscillator(), g = audio.createGain();
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(.05, audio.currentTime);
      g.gain.exponentialRampToValueAtTime(.0001, audio.currentTime + dur);
      o.connect(g).connect(audio.destination); o.start(); o.stop(audio.currentTime + dur);
    } catch (e) {}
  }

  // ---- Drawing
  let W = 0, cell = 0, dpr = 1;
  function resize() {
    dpr = Math.min(2, devicePixelRatio || 1);
    W = cv.clientWidth; cell = W / N;
    cv.width = Math.round(W * dpr); cv.height = Math.round(W * dpr);
  }
  new ResizeObserver(resize).observe(cv);

  function draw(frac, now) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, W);
    if (shake > .3) { ctx.translate((Math.random() - .5) * shake, (Math.random() - .5) * shake); shake *= .86; }

    // Board: soft checker
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      ctx.fillStyle = (x + y) % 2 ? '#20231d' : '#1d2019';
      ctx.fillRect(x * cell, y * cell, cell, cell);
    }

    // Food: pulsing orange dot with a glow
    if (food) {
      const r = cell * (.3 + .04 * Math.sin(now / 180));
      const cx = (food.x + .5) * cell, cy = (food.y + .5) * cell;
      ctx.fillStyle = 'rgba(201,164,92,.2)'; ctx.beginPath(); ctx.arc(cx, cy, r * 2, 0, 7); ctx.fill();
      ctx.fillStyle = '#c9a45c'; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
    }
    // Bonus: gold diamond with a countdown ring
    if (bonus) {
      const cx = (bonus.x + .5) * cell, cy = (bonus.y + .5) * cell, s = cell * .3;
      const left = bonus.ttl / BONUS_TICKS;
      ctx.strokeStyle = 'rgba(230,210,155,.55)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(cx, cy, cell * .48, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * left); ctx.stroke();
      if (left > .3 || Math.floor(now / 120) % 2) {
        ctx.fillStyle = '#e6d29b';
        ctx.beginPath(); ctx.moveTo(cx, cy - s); ctx.lineTo(cx + s, cy); ctx.lineTo(cx, cy + s); ctx.lineTo(cx - s, cy); ctx.closePath(); ctx.fill();
      }
    }

    // Snake: interpolate each segment between last tick and this one
    const pts = snake.map((p, i) => {
      const f = from[i] || p;
      if (Math.abs(f.x - p.x) > 1 || Math.abs(f.y - p.y) > 1) return { x: p.x, y: p.y }; // wrapped edge: don't slide across the board
      return { x: f.x + (p.x - f.x) * frac, y: f.y + (p.y - f.y) * frac };
    });
    const px = p => (p.x + .5) * cell, py = p => (p.y + .5) * cell;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    for (const [color, width] of [['#5f6b47', .8], ['#a7b58a', .62]]) {
      ctx.strokeStyle = color; ctx.lineWidth = cell * width;
      ctx.beginPath();
      pts.forEach((p, i) => {
        const prev = pts[i - 1];
        if (!prev || Math.abs(prev.x - p.x) > 1.5 || Math.abs(prev.y - p.y) > 1.5) ctx.moveTo(px(p), py(p));
        else ctx.lineTo(px(p), py(p));
      });
      if (pts.length === 1) ctx.lineTo(px(pts[0]) + .01, py(pts[0]));
      ctx.stroke();
    }
    // Head and eyes, looking where it's going
    const h = pts[0], hx = px(h), hy = py(h);
    ctx.fillStyle = '#cdd6b0'; ctx.beginPath(); ctx.arc(hx, hy, cell * .38, 0, 7); ctx.fill();
    const d = phase === 'running' && queue.length ? queue[0] : dir;
    for (const side of [-1, 1]) {
      const ex = hx + d.x * cell * .12 + -d.y * side * cell * .16, ey = hy + d.y * cell * .12 + d.x * side * cell * .16;
      ctx.fillStyle = '#141613'; ctx.beginPath(); ctx.arc(ex, ey, cell * .07, 0, 7); ctx.fill();
    }

    // Particles
    particles = particles.filter(p => (p.life -= .035) > 0);
    for (const p of particles) {
      p.x += p.vx; p.y += p.vy; p.vx *= .94; p.vy *= .94;
      ctx.globalAlpha = p.life; ctx.fillStyle = p.color;
      ctx.fillRect(p.x * cell - 2, p.y * cell - 2, 4, 4);
    }
    ctx.globalAlpha = 1;
  }

  function loop(now) {
    const dt = Math.max(0, Math.min(100, now - last)); last = now; // one clock (rAF time), never negative
    if (phase === 'running') {
      acc += dt;
      while (acc >= tickMs && phase === 'running') { acc -= tickMs; step(); }
    }
    const frac = phase === 'running' ? Math.min(1, acc / tickMs) : 1;
    draw(frac, now);
    requestAnimationFrame(loop);
  }

  // ---- Input
  const KEYS = { ArrowUp: [0, -1], KeyW: [0, -1], ArrowDown: [0, 1], KeyS: [0, 1], ArrowLeft: [-1, 0], KeyA: [-1, 0], ArrowRight: [1, 0], KeyD: [1, 0] };
  addEventListener('keydown', e => {
    if (e.target.closest && e.target.closest('input,textarea,select')) return;
    const k = KEYS[e.code];
    if (k) { e.preventDefault(); turn({ x: k[0], y: k[1] }); return; }
    if (e.code === 'Space') { e.preventDefault(); togglePause(); }
    if (e.code === 'KeyR' || (e.code === 'Enter' && phase === 'over')) { e.preventDefault(); reset(); }
  });
  let touch = null;
  board.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; touch = { x: e.clientX, y: e.clientY }; });
  board.addEventListener('pointerup', e => {
    if (!touch) return;
    const dx = e.clientX - touch.x, dy = e.clientY - touch.y; touch = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 24) return;
    turn(Math.abs(dx) > Math.abs(dy) ? { x: Math.sign(dx), y: 0 } : { x: 0, y: Math.sign(dy) });
  });
  root.querySelectorAll('[data-dir]').forEach(b => b.addEventListener('click', () => {
    const [x, y] = b.dataset.dir.split(',').map(Number); turn({ x, y });
  }));
  ov.btn.addEventListener('click', () => { if (phase === 'over') reset(); start(); });
  pauseBtn.addEventListener('click', togglePause);
  restartBtn.addEventListener('click', () => { reset(); });
  modeBtns.forEach(b => b.addEventListener('click', () => {
    mode = b.dataset.mode; save('snake-mode', mode);
    modeBtns.forEach(x => x.setAttribute('aria-pressed', x === b));
    reset();
  }));
  modeBtns.forEach(x => x.setAttribute('aria-pressed', x.dataset.mode === mode));
  function syncSound() { soundBtn.textContent = sound ? 'Sound on' : 'Sound off'; soundBtn.setAttribute('aria-pressed', sound); }
  soundBtn.addEventListener('click', () => { sound = !sound; save('snake-sound', sound ? 'on' : 'off'); syncSound(); if (sound) blip(520, .06); });
  syncSound();
  document.addEventListener('visibilitychange', () => { if (document.hidden && phase === 'running') setPhase('paused'); });

  resize(); reset();
  requestAnimationFrame(t => { last = t; requestAnimationFrame(loop); });
})();
