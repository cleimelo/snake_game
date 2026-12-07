/* Cobra Rolante — jogo de plataforma 2D em HTML5 Canvas (sem dependências) */
'use strict';

(() => {
  // ============================================================
  //  Constantes
  // ============================================================
  const TILE = 32;
  const BASE_H = 540;          // altura lógica mínima da visão
  const MIN_VIEW_W = 600;      // largura lógica mínima da visão
  const STEP = 1 / 120;        // passo fixo da física
  const GRAVITY = 1800;
  const MAX_FALL = 900;
  const WEB_RANGE = 13 * TILE;
  const WEB_MIN_LEN = 56;
  const WEB_REEL = 110;        // px/s que a teia encurta enquanto segura

  const EMPTY = 0, SOLID = 1, SPIKE = 2;

  const SNAKE = { w: 28, h: 36, accel: 1700, airAccel: 1100, max: 230, friction: 2000, jump: 640 };
  const BALL  = { w: 26, h: 26, accel: 1100, airAccel: 650,  max: 420, friction: 280,  jump: 560 };

  // ============================================================
  //  Fase
  // ============================================================
  const LEVELS = [
    { name: 'Fase 1: Campo', build: buildLevel1 },
    { name: 'Fase 2: Caverna', build: buildLevel2 },
  ];
  let levelIndex = 0;
  let level = null;            // carregada em loadLevel()

  function makeGrid(W, H) {
    const grid = Array.from({ length: H }, () => new Uint8Array(W));
    const rect = (x1, y1, x2, y2, t) => {
      for (let y = y1; y <= y2; y++)
        for (let x = x1; x <= x2; x++)
          if (x >= 0 && x < W && y >= 0 && y < H) grid[y][x] = t;
    };
    return { grid, rect };
  }

  const tc = v => v * TILE + TILE / 2;  // centro de um tile em pixels
  const mkEggs = list => list.map(([x, y]) => ({ x: tc(x), y: tc(y), taken: false }));
  const mkSigns = list => list.map(([x, text, row = 15]) => ({ x: tc(x), text, base: row * TILE }));
  const mkCheckpoints = list => list.map(x => ({ x: tc(x), y: 15 * TILE, active: false }));

  function buildLevel1() {
    const W = 160, H = 18;
    const { grid, rect } = makeGrid(W, H);

    // chão e paredes
    rect(0, 15, W - 1, 17, SOLID);
    rect(0, 0, 0, 17, SOLID);
    rect(W - 1, 0, W - 1, 17, SOLID);

    // A — início: um degrau
    rect(13, 13, 14, 14, SOLID);

    // B — buraco com espinhos, plataforma e espinhos no chão
    rect(20, 15, 22, 16, EMPTY);
    rect(20, 16, 22, 16, SPIKE);
    rect(25, 13, 28, 14, SOLID);
    rect(30, 14, 32, 14, SPIKE);

    // C — túnel baixo (só passa como bola)
    rect(37, 4, 47, 13, SOLID);

    // E — buraco grande: teia no gancho
    rect(65, 15, 74, 17, EMPTY);
    rect(65, 17, 74, 17, SPIKE);

    // F — escalada sobre espinhos
    rect(82, 13, 84, 14, SOLID);
    rect(87, 11, 89, 11, SOLID);
    rect(92, 9, 94, 9, SOLID);
    rect(97, 11, 99, 11, SOLID);
    rect(85, 14, 100, 14, SPIKE);

    // G — teias encadeadas
    rect(104, 15, 123, 17, EMPTY);
    rect(104, 17, 123, 17, SPIKE);

    // H — túnel final com besouro e espinhos
    rect(130, 6, 139, 13, SOLID);
    rect(143, 14, 144, 14, SPIKE);
    rect(147, 13, 148, 14, SOLID);
    rect(151, 14, 151, 14, SPIKE);

    const hooks = [[70, 4], [108, 5], [114, 4], [120, 5]].map(([x, y]) => ({ x: tc(x), y: tc(y) }));

    const eggs = mkEggs([
      [14, 11], [21, 12], [27, 11], [41, 14], [45, 14], [55, 13], [70, 12],
      [88, 9], [93, 7], [98, 9], [111, 12], [117, 12], [137, 14], [145, 12], [148, 11],
    ]);

    const enemies = [
      { type: 'beetle', x: 52, a: 49, b: 57 },
      { type: 'beetle', x: 60, a: 56, b: 63 },
      { type: 'beetle', x: 135, a: 131, b: 138 },
    ];

    const signs = mkSigns([
      [3, '← → para andar'],
      [9, 'PULAR: ▲ ou Espaço'],
      [34, 'Túnel baixo!\nVire BOLA (● ou S)'],
      [49, 'Besouros! Pule em cima\nou role rápido como bola'],
      [62, 'TEIA (🕸 ou X): segure\npara balançar no gancho'],
      [101, 'Encadeie as teias!\nSolte e atire de novo'],
      [127, 'Role rápido pelo túnel!'],
    ]);

    const checkpoints = mkCheckpoints([2, 78]);
    const goal = { x: 155 * TILE, y: 15 * TILE };

    return { theme: 'campo', W, H, grid, hooks, eggs, enemyDefs: enemies, platformDefs: [], signs, checkpoints, goal };
  }

  // Fase 2 — Caverna: teto onde a teia gruda, plataformas móveis, elevador,
  // plataformas que caem e morcegos.
  function buildLevel2() {
    const W = 160, H = 18;
    const { grid, rect } = makeGrid(W, H);

    rect(0, 15, W - 1, 17, SOLID);     // chão
    rect(0, 0, W - 1, 4, SOLID);       // teto da caverna
    rect(0, 0, 0, 17, SOLID);
    rect(W - 1, 0, W - 1, 17, SOLID);
    // pequenas pedras penduradas no teto (decoração)
    for (const x of [8, 22, 45, 58, 100, 112, 130, 146]) rect(x, 5, x, 5, SOLID);

    // B — primeiro buraco: teia no teto
    rect(15, 15, 23, 17, EMPTY);
    rect(15, 17, 23, 17, SPIKE);
    // C — buraco com plataforma móvel
    rect(28, 15, 39, 17, EMPTY);
    rect(28, 17, 39, 17, SPIKE);
    // D — morcegos e um espinho
    rect(48, 14, 48, 14, SPIKE);
    // E — paredão com elevador
    rect(64, 8, 71, 14, SOLID);
    // F — túnel baixo com besouro
    rect(75, 5, 86, 13, SOLID);
    // H — abismo longo: teia + plataforma móvel
    rect(92, 15, 119, 17, EMPTY);
    rect(92, 17, 119, 17, SPIKE);
    // I — plataformas que caem
    rect(123, 15, 138, 17, EMPTY);
    rect(123, 17, 138, 17, SPIKE);
    // J — final
    rect(142, 14, 142, 14, SPIKE);

    const platformDefs = [
      { kind: 'move', x1: 29, y1: 13, x2: 36, y2: 13, w: 3, speed: 80 },
      { kind: 'move', x1: 61, y1: 14, x2: 61, y2: 8, w: 3, speed: 60 },   // elevador
      { kind: 'move', x1: 100, y1: 12, x2: 108, y2: 12, w: 3, speed: 70 },
      { kind: 'fall', x1: 124, y1: 13, w: 2 },
      { kind: 'fall', x1: 128, y1: 13, w: 2 },
      { kind: 'fall', x1: 132, y1: 13, w: 2 },
      { kind: 'fall', x1: 136, y1: 13, w: 2 },
    ];

    const enemies = [
      { type: 'bat', x: 46, a: 43, b: 51, row: 11 },
      { type: 'bat', x: 54, a: 50, b: 57, row: 11 },
      { type: 'beetle', x: 80, a: 76, b: 85 },
      { type: 'beetle', x: 146, a: 144, b: 149 },
      { type: 'bat', x: 151, a: 147, b: 155, row: 11 },
    ];

    const eggs = mkEggs([
      [8, 12], [19, 11], [33, 10], [44, 13], [52, 13], [66, 7], [70, 7], [73, 13],
      [80, 14], [84, 14], [97, 11], [104, 9], [113, 11], [126, 11], [134, 11], [152, 13],
    ]);

    const signs = mkSigns([
      [3, 'Fase 2: Caverna!\nA teia gruda no teto'],
      [11, 'Segure TEIA na beirada\ne balance até o outro lado'],
      [25, 'Plataforma móvel!'],
      [41, 'Morcegos! Pule em cima\nou passe por baixo'],
      [57, 'Suba no elevador'],
      [90, 'Teia + plataforma\npara atravessar'],
      [121, 'Plataformas que caem!\nNão pare'],
    ]);

    const checkpoints = mkCheckpoints([2, 88]);
    const goal = { x: 156 * TILE, y: 15 * TILE };

    return { theme: 'caverna', W, H, grid, hooks: [], eggs, enemyDefs: enemies, platformDefs, signs, checkpoints, goal };
  }

  const tileAt = (tx, ty) => {
    if (tx < 0 || tx >= level.W) return SOLID;
    if (ty < 0 || ty >= level.H) return EMPTY;
    return level.grid[ty][tx];
  };
  const isSolid = (tx, ty) => tileAt(tx, ty) === SOLID;

  function rectFree(x, y, w, h) {
    const x1 = Math.floor(x / TILE), x2 = Math.floor((x + w - 0.01) / TILE);
    const y1 = Math.floor(y / TILE), y2 = Math.floor((y + h - 0.01) / TILE);
    for (let ty = y1; ty <= y2; ty++)
      for (let tx = x1; tx <= x2; tx++)
        if (isSolid(tx, ty)) return false;
    return true;
  }

  // ============================================================
  //  Canvas e tamanho da tela
  // ============================================================
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  let dpr = 1, scale = 1, viewW = 960, viewH = BASE_H;

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cw = window.innerWidth, ch = window.innerHeight;
    canvas.width = Math.round(cw * dpr);
    canvas.height = Math.round(ch * dpr);
    const s = Math.min(ch / BASE_H, cw / MIN_VIEW_W);
    scale = s * dpr;
    viewW = canvas.width / scale;
    viewH = canvas.height / scale;
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', () => setTimeout(resize, 200));
  resize();

  // ============================================================
  //  Entrada: teclado + toque
  // ============================================================
  const ACTIONS = ['left', 'right', 'jump', 'ball', 'web'];
  const keyHeld = {}, touchHeld = {}, latch = {};
  const KEYMAP = {
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    Space: 'jump', ArrowUp: 'jump', KeyW: 'jump',
    ArrowDown: 'ball', KeyS: 'ball', ShiftLeft: 'ball', ShiftRight: 'ball',
    KeyX: 'web', KeyJ: 'web', KeyK: 'web',
  };
  const held = a => !!(keyHeld[a] || touchHeld[a]);
  const consume = a => { const v = !!latch[a]; latch[a] = false; return v; };

  window.addEventListener('keydown', e => {
    if (e.code === 'Escape' || e.code === 'KeyP') { togglePause(); return; }
    const a = KEYMAP[e.code];
    if (!a) return;
    e.preventDefault();
    if (!keyHeld[a]) latch[a] = true;
    keyHeld[a] = true;
    audio.unlock();
  });
  window.addEventListener('keyup', e => {
    const a = KEYMAP[e.code];
    if (a) keyHeld[a] = false;
  });
  window.addEventListener('blur', () => { for (const a of ACTIONS) keyHeld[a] = touchHeld[a] = false; });

  // Toque: cada dedo ativa o botão sob ele (dá para deslizar o dedo entre ◀ e ▶)
  const touchEl = document.getElementById('touch');
  const tbtns = [...document.querySelectorAll('.tbtn')];
  const pointers = new Map();

  function refreshTouch() {
    const now = {};
    for (const p of pointers.values()) {
      for (const b of tbtns) {
        const r = b.getBoundingClientRect();
        const pad = 10;
        if (p.x >= r.left - pad && p.x <= r.right + pad && p.y >= r.top - pad && p.y <= r.bottom + pad) {
          now[b.dataset.act] = true;
          break;
        }
      }
    }
    for (const a of ACTIONS) {
      if (now[a] && !touchHeld[a]) latch[a] = true;
      touchHeld[a] = !!now[a];
    }
    for (const b of tbtns) b.classList.toggle('active', !!now[b.dataset.act]);
  }

  function enableTouchUI() { document.body.classList.add('touch'); }
  if ('ontouchstart' in window || (window.matchMedia && matchMedia('(pointer: coarse)').matches)) enableTouchUI();

  touchEl.addEventListener('pointerdown', e => {
    e.preventDefault();
    audio.unlock();
    try { touchEl.setPointerCapture(e.pointerId); } catch (_) { /* ignorado */ }
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    refreshTouch();
  });
  touchEl.addEventListener('pointermove', e => {
    if (!pointers.has(e.pointerId)) return;
    e.preventDefault();
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    refreshTouch();
  });
  const endPointer = e => { pointers.delete(e.pointerId); refreshTouch(); };
  touchEl.addEventListener('pointerup', endPointer);
  touchEl.addEventListener('pointercancel', endPointer);
  touchEl.addEventListener('lostpointercapture', endPointer);
  window.addEventListener('touchstart', enableTouchUI, { passive: true });
  document.addEventListener('contextmenu', e => e.preventDefault());

  // ============================================================
  //  Áudio (sintetizado com WebAudio)
  // ============================================================
  const audio = (() => {
    let ac = null;
    function unlock() {
      if (!ac) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        ac = new AC();
      }
      if (ac.state === 'suspended') ac.resume();
    }
    function tone(freq, dur, type = 'square', vol = 0.12, slide = 0) {
      if (!ac) return;
      const t = ac.currentTime;
      const o = ac.createOscillator(), g = ac.createGain();
      o.type = type;
      o.frequency.setValueAtTime(freq, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
      g.gain.setValueAtTime(vol, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g).connect(ac.destination);
      o.start(t);
      o.stop(t + dur + 0.02);
    }
    return {
      unlock,
      jump: () => tone(380, 0.15, 'square', 0.08, 300),
      ball: () => tone(220, 0.1, 'triangle', 0.15, -80),
      unball: () => tone(180, 0.1, 'triangle', 0.15, 120),
      web: () => tone(900, 0.12, 'sawtooth', 0.05, -600),
      miss: () => tone(200, 0.08, 'sawtooth', 0.04, -100),
      egg: () => { tone(880, 0.08, 'square', 0.07); setTimeout(() => tone(1320, 0.12, 'square', 0.07), 70); },
      stomp: () => tone(160, 0.15, 'square', 0.12, -100),
      die: () => tone(300, 0.5, 'sawtooth', 0.1, -260),
      checkpoint: () => [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.12, 'triangle', 0.12), i * 90)),
      win: () => [523, 659, 784, 1046, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.18, 'triangle', 0.13), i * 120)),
    };
  })();

  // ============================================================
  //  Estado do jogo
  // ============================================================
  const player = {};
  let enemies = [];
  let platforms = [];
  let particles = [];
  let respawn = { x: 0, y: 0 };
  let state = 'start';   // start | play | pause | win
  let time = 0, deaths = 0, animT = 0;
  const cam = { x: 0, y: 0 };
  let webFlash = null;   // feedback de teia sem alvo

  function resetPlayer(x, bottom) {
    Object.assign(player, {
      w: SNAKE.w, h: SNAKE.h, x: x - SNAKE.w / 2, y: bottom - SNAKE.h,
      vx: 0, vy: 0, ball: false, onGround: false, facing: 1,
      coyote: 0, jumpBuf: 0, web: null, dead: 0, roll: 0, tongue: 0, platform: null,
    });
  }

  function loadLevel(i) {
    levelIndex = i;
    level = LEVELS[i].build();
    level.checkpoints[0].active = true;
    enemies = level.enemyDefs.map(d => d.type === 'bat'
      ? { type: 'bat', x: d.x * TILE, y: 0, w: 26, h: 18, baseY: d.row * TILE + TILE / 2 - 9, phase: d.x,
          vx: -70, minX: d.a * TILE, maxX: (d.b + 1) * TILE, alive: true, squash: 0 }
      : { type: 'beetle', x: d.x * TILE + 2, y: 15 * TILE - 20, w: 28, h: 20,
          vx: -55, minX: d.a * TILE, maxX: (d.b + 1) * TILE, alive: true, squash: 0 });
    platforms = level.platformDefs.map(d => {
      const pl = {
        kind: d.kind, w: d.w * TILE, h: 12,
        ax: d.x1 * TILE, ay: d.y1 * TILE, bx: (d.x2 ?? d.x1) * TILE, by: (d.y2 ?? d.y1) * TILE,
        speed: d.speed || 0, s: 0, dirS: 1, dx: 0, dy: 0,
      };
      resetPlatform(pl);
      return pl;
    });
    particles = [];
    respawn = { x: level.checkpoints[0].x, y: level.checkpoints[0].y };
    resetPlayer(respawn.x, respawn.y);
    time = 0; deaths = 0;
    cam.x = 0; cam.y = level.H * TILE - viewH;
    updateHUD();
  }

  // ============================================================
  //  Plataformas (móveis e que caem) — só colidem por cima
  // ============================================================
  function resetPlatform(pl) {
    pl.x = pl.ax; pl.y = pl.ay; pl.s = 0; pl.dirS = 1;
    pl.state = 'idle'; pl.timer = 0; pl.vy = 0; pl.dx = 0; pl.dy = 0;
  }

  function updatePlatforms(dt) {
    for (const pl of platforms) {
      const ox = pl.x, oy = pl.y;
      if (pl.kind === 'move') {
        const len = Math.hypot(pl.bx - pl.ax, pl.by - pl.ay);
        pl.s += pl.dirS * pl.speed * dt / len;
        if (pl.s >= 1) { pl.s = 1; pl.dirS = -1; }
        if (pl.s <= 0) { pl.s = 0; pl.dirS = 1; }
        // suaviza as pontas do trajeto
        const k = 0.5 - Math.cos(pl.s * Math.PI) / 2;
        pl.x = pl.ax + (pl.bx - pl.ax) * k;
        pl.y = pl.ay + (pl.by - pl.ay) * k;
      } else if (pl.kind === 'fall') {
        if (pl.state === 'shake' && (pl.timer -= dt) <= 0) { pl.state = 'fall'; pl.vy = 0; }
        else if (pl.state === 'fall') {
          pl.vy = Math.min(pl.vy + GRAVITY * dt, MAX_FALL);
          pl.y += pl.vy * dt;
          if (pl.y > level.H * TILE + 40) { pl.state = 'gone'; pl.timer = 2.5; }
        } else if (pl.state === 'gone' && (pl.timer -= dt) <= 0) resetPlatform(pl);
      }
      pl.dx = pl.x - ox; pl.dy = pl.y - oy;
    }
  }

  const platformSolid = pl => pl.state !== 'gone';

  function landOnPlatform(e, dy) {
    if (dy <= 0) return false;
    const bottom = e.y + e.h, prevBottom = bottom - dy;
    for (const pl of platforms) {
      if (!platformSolid(pl)) continue;
      if (e.x + e.w > pl.x + 2 && e.x < pl.x + pl.w - 2 && prevBottom <= pl.y + 4 && bottom >= pl.y) {
        e.y = pl.y - e.h; e.vy = Math.max(0, pl.dy / STEP); e.onGround = true; e.platform = pl;
        if (pl.kind === 'fall' && pl.state === 'idle') { pl.state = 'shake'; pl.timer = 0.45; }
        return true;
      }
    }
    return false;
  }

  // ============================================================
  //  Física do jogador
  // ============================================================
  function moveX(e, dx) {
    e.x += dx;
    const y1 = Math.floor(e.y / TILE), y2 = Math.floor((e.y + e.h - 0.01) / TILE);
    if (dx > 0) {
      const tx = Math.floor((e.x + e.w - 0.01) / TILE);
      for (let ty = y1; ty <= y2; ty++) if (isSolid(tx, ty)) { e.x = tx * TILE - e.w; e.vx = 0; return true; }
    } else if (dx < 0) {
      const tx = Math.floor(e.x / TILE);
      for (let ty = y1; ty <= y2; ty++) if (isSolid(tx, ty)) { e.x = (tx + 1) * TILE; e.vx = 0; return true; }
    }
    return false;
  }

  function moveY(e, dy) {
    e.y += dy;
    const x1 = Math.floor(e.x / TILE), x2 = Math.floor((e.x + e.w - 0.01) / TILE);
    if (dy > 0) {
      const ty = Math.floor((e.y + e.h - 0.01) / TILE);
      for (let tx = x1; tx <= x2; tx++) if (isSolid(tx, ty)) { e.y = ty * TILE - e.h; e.vy = 0; e.onGround = true; return true; }
      if (e === player) return landOnPlatform(e, dy);
    } else if (dy < 0) {
      const ty = Math.floor(e.y / TILE);
      for (let tx = x1; tx <= x2; tx++) if (isSolid(tx, ty)) { e.y = (ty + 1) * TILE; e.vy = 0; return true; }
    }
    return false;
  }

  const center = p => ({ x: p.x + p.w / 2, y: p.y + p.h / 2 });

  function setBall(on) {
    const p = player;
    if (on === p.ball) return;
    const cfg = on ? BALL : SNAKE;
    const nx = p.x + (p.w - cfg.w) / 2, ny = p.y + p.h - cfg.h;
    if (!rectFree(nx, ny, cfg.w, cfg.h)) { audio.miss(); return; } // sem espaço para desenrolar
    p.x = nx; p.y = ny; p.w = cfg.w; p.h = cfg.h; p.ball = on;
    on ? audio.ball() : audio.unball();
    burst(nx + cfg.w / 2, ny + cfg.h, 6, '#b79bf2');
  }

  function findWebTarget() {
    const p = player, c = center(p);
    let best = null, bestScore = Infinity;
    for (const h of level.hooks) {
      const dx = h.x - c.x, dy = h.y - c.y, d = Math.hypot(dx, dy);
      if (dy > -20 || d > WEB_RANGE) continue;
      const score = d + (dx * p.facing < -TILE ? 500 : 0);
      if (score < bestScore) { bestScore = score; best = { x: h.x, y: h.y }; }
    }
    if (best) return best;
    // sem gancho: tenta grudar em qualquer bloco num cone para cima/frente
    for (const deg of [55, 45, 65, 35, 75, 85, 25]) {
      const a = deg * Math.PI / 180;
      const ux = Math.cos(a) * p.facing, uy = -Math.sin(a);
      for (let s = 16; s <= WEB_RANGE; s += 6) {
        const x = c.x + ux * s, y = c.y + uy * s;
        if (isSolid(Math.floor(x / TILE), Math.floor(y / TILE))) return { x, y };
      }
    }
    return null;
  }

  function updatePlayer(dt) {
    const p = player;
    if (p.dead > 0) {
      p.dead -= dt;
      if (p.dead <= 0) {
        resetPlayer(respawn.x, respawn.y);
        for (const pl of platforms) if (pl.kind === 'fall') resetPlatform(pl);
      }
      return;
    }
    if (p.platform) {
      const pl = p.platform;
      p.platform = null;
      if (platformSolid(pl)) { moveX(p, pl.dx); moveY(p, pl.dy); }
    }
    const cfg = p.ball ? BALL : SNAKE;
    const dir = (held('right') ? 1 : 0) - (held('left') ? 1 : 0);

    // ações
    if (consume('ball')) setBall(!p.ball);
    if (consume('jump')) p.jumpBuf = 0.13;
    if (consume('web') && !p.web) {
      const t = findWebTarget();
      if (t) {
        const c = center(p);
        p.web = { x: t.x, y: t.y, len: Math.max(WEB_MIN_LEN, Math.hypot(t.x - c.x, t.y - c.y)) };
        audio.web();
      } else {
        const c = center(p);
        webFlash = { x1: c.x, y1: c.y, x2: c.x + p.facing * 150, y2: c.y - 150, t: 0.15 };
        audio.miss();
      }
    }
    if (p.web && !held('web')) p.web = null;

    if (dir) p.facing = dir;

    // horizontal
    if (p.web && !p.onGround) {
      p.vx += dir * 520 * dt;            // "bombear" o balanço
    } else if (dir) {
      const acc = p.onGround ? cfg.accel : cfg.airAccel;
      // vira mais rápido quando inverte a direção
      const boost = Math.sign(p.vx) === -dir ? 1.8 : 1;
      if (p.vx * dir < cfg.max) p.vx = Math.min(cfg.max, p.vx * dir + acc * boost * dt) * dir;
      else if (p.onGround) p.vx -= Math.sign(p.vx) * Math.min(Math.abs(p.vx) - cfg.max, 600 * dt);
    } else if (p.onGround) {
      const f = cfg.friction * dt;
      p.vx = Math.abs(p.vx) <= f ? 0 : p.vx - Math.sign(p.vx) * f;
    } else {
      p.vx *= 1 - 0.4 * dt;
    }

    // pulo (com coyote time e buffer)
    p.coyote = p.onGround ? 0.1 : p.coyote - dt;
    p.jumpBuf -= dt;
    if (p.jumpBuf > 0 && p.web) {
      p.web = null;
      p.vy = Math.min(p.vy - 260, -420);
      p.jumpBuf = 0;
      audio.jump();
    } else if (p.jumpBuf > 0 && p.coyote > 0) {
      p.vy = -cfg.jump;
      p.jumpBuf = 0; p.coyote = 0;
      audio.jump();
      burst(p.x + p.w / 2, p.y + p.h, 5, '#d9c7a1');
    }

    // gravidade (pulo mais baixo se soltar o botão)
    let g = GRAVITY;
    if (p.vy < 0 && !held('jump') && !p.web) g *= 2.2;
    p.vy = Math.min(p.vy + g * dt, MAX_FALL);
    p.vx = Math.max(-900, Math.min(900, p.vx));

    p.onGround = false;
    p.platform = null;
    moveX(p, p.vx * dt);
    moveY(p, p.vy * dt);

    // restrição da teia (pêndulo)
    if (p.web) {
      p.web.len = Math.max(WEB_MIN_LEN, p.web.len - WEB_REEL * dt);
      const c = center(p);
      let dx = c.x - p.web.x, dy = c.y - p.web.y;
      const d = Math.hypot(dx, dy);
      if (d > p.web.len && d > 0) {
        const nx = dx / d, ny = dy / d;
        const corr = d - p.web.len;
        moveX(p, -nx * corr);
        moveY(p, -ny * corr);
        const vr = p.vx * nx + p.vy * ny;
        if (vr > 0) { p.vx -= vr * nx; p.vy -= vr * ny; }
      }
    }

    if (p.ball) p.roll += (p.vx * dt) / (p.w / 2);

    // perigos
    if (p.y > level.H * TILE + 60) return kill();
    if (touchesSpike(p)) return kill();
  }

  function touchesSpike(p) {
    const x1 = Math.floor(p.x / TILE), x2 = Math.floor((p.x + p.w - 0.01) / TILE);
    const y1 = Math.floor(p.y / TILE), y2 = Math.floor((p.y + p.h - 0.01) / TILE);
    for (let ty = y1; ty <= y2; ty++)
      for (let tx = x1; tx <= x2; tx++)
        if (tileAt(tx, ty) === SPIKE &&
            overlap(p.x + 3, p.y + 3, p.w - 6, p.h - 3, tx * TILE + 4, ty * TILE + 14, TILE - 8, TILE - 14)) return true;
    return false;
  }

  const overlap = (ax, ay, aw, ah, bx, by, bw, bh) => ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;

  function kill() {
    const p = player;
    if (p.dead > 0) return;
    p.dead = 0.9; p.web = null;
    deaths++;
    audio.die();
    const c = center(p);
    burst(c.x, c.y, 24, '#7c4ddb', 260);
    updateHUD();
  }

  // ============================================================
  //  Inimigos, coletáveis, checkpoints
  // ============================================================
  function updateWorld(dt) {
    const p = player;
    const alive = p.dead <= 0;

    for (const e of enemies) {
      if (!e.alive) { e.squash -= dt; continue; }
      e.x += e.vx * dt;
      if (e.type === 'bat') e.y = e.baseY + Math.sin(animT * 2.2 + e.phase) * 40;
      if (e.x < e.minX) { e.x = e.minX; e.vx = Math.abs(e.vx); }
      if (e.x + e.w > e.maxX) { e.x = e.maxX - e.w; e.vx = -Math.abs(e.vx); }
      if (!alive || !overlap(p.x, p.y, p.w, p.h, e.x + 2, e.y + 2, e.w - 4, e.h - 2)) continue;

      const stomp = p.vy > 40 && (p.y + p.h) - e.y < 14;
      const rollKill = p.ball && Math.abs(p.vx) > 170;
      if (stomp || rollKill) {
        e.alive = false; e.squash = 0.5;
        audio.stomp();
        burst(e.x + e.w / 2, e.y + e.h / 2, 14, '#c0672b', 220);
        if (stomp) p.vy = held('jump') ? -560 : -400;
      } else {
        kill();
      }
    }

    if (!alive) return;
    const c = center(p);
    for (const egg of level.eggs) {
      if (!egg.taken && Math.hypot(egg.x - c.x, egg.y - c.y) < 26) {
        egg.taken = true;
        audio.egg();
        burst(egg.x, egg.y, 10, '#fff6cf', 160);
        updateHUD();
      }
    }
    for (const cp of level.checkpoints) {
      if (!cp.active && Math.abs(cp.x - c.x) < 20 && c.y > cp.y - 120) {
        for (const o of level.checkpoints) o.active = false;
        cp.active = true;
        respawn = { x: cp.x, y: cp.y };
        audio.checkpoint();
        burst(cp.x, cp.y - 70, 16, '#ffe066', 200);
      }
    }
    if (Math.abs(level.goal.x - c.x) < 34 && Math.abs(level.goal.y - 20 - c.y) < 50) win();
  }

  function burst(x, y, n, color, speed = 120) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = speed * (0.3 + Math.random() * 0.7);
      particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - speed * 0.3, life: 0.5 + Math.random() * 0.4, color, r: 2 + Math.random() * 3 });
    }
  }

  function updateParticles(dt) {
    for (const q of particles) { q.vy += 900 * dt; q.x += q.vx * dt; q.y += q.vy * dt; q.life -= dt; }
    particles = particles.filter(q => q.life > 0);
  }

  // ============================================================
  //  Câmera
  // ============================================================
  function updateCamera(dt, snap) {
    const p = player, c = center(p);
    const levelPxW = level.W * TILE, levelPxH = level.H * TILE;
    let tx = c.x - viewW * 0.4 + p.facing * 40;
    let ty = c.y - viewH * 0.55;
    tx = Math.max(0, Math.min(levelPxW - viewW, tx));
    // no celular, deixa uma margem embaixo para os botões não cobrirem o chão
    const extra = document.body.classList.contains('touch') ? Math.min(85, viewH * 0.16) : 0;
    const maxY = levelPxH - viewH + extra;
    ty = Math.max(Math.min(0, maxY), Math.min(maxY, ty));
    const k = snap ? 1 : 1 - Math.exp(-dt * 6);
    cam.x += (tx - cam.x) * k;
    cam.y += (ty - cam.y) * k;
  }

  // ============================================================
  //  HUD e telas
  // ============================================================
  const $ = id => document.getElementById(id);
  const hudLevel = $('hud-level');
  const hudEggs = $('hud-eggs'), hudTime = $('hud-time'), hudDeaths = $('hud-deaths');
  let lastHudTime = -1;

  function updateHUD() {
    const got = level.eggs.filter(e => e.taken).length;
    hudLevel.textContent = `Fase ${levelIndex + 1}`;
    hudEggs.textContent = `🥚 ${got}/${level.eggs.length}`;
    hudDeaths.textContent = `💀 ${deaths}`;
  }

  function showScreen(id) {
    for (const s of document.querySelectorAll('.screen')) s.classList.toggle('visible', s.id === id);
  }

  function startGame(i = levelIndex) {
    audio.unlock();
    loadLevel(i);
    updateCamera(0, true);
    state = 'play';
    showScreen(null);
    // em celular, tenta tela cheia + paisagem (ignora se não suportado)
    if (document.body.classList.contains('touch')) {
      const el = document.documentElement;
      const req = el.requestFullscreen || el.webkitRequestFullscreen;
      if (req && !document.fullscreenElement) {
        Promise.resolve(req.call(el)).then(() => {
          if (screen.orientation && screen.orientation.lock) screen.orientation.lock('landscape').catch(() => {});
        }).catch(() => {});
      }
    }
  }

  function togglePause() {
    if (state === 'play') { state = 'pause'; showScreen('screen-pause'); }
    else if (state === 'pause') { state = 'play'; showScreen(null); }
  }

  function win() {
    state = 'win';
    audio.win();
    const got = level.eggs.filter(e => e.taken).length;
    const hasNext = levelIndex < LEVELS.length - 1;
    try { localStorage.setItem('cobra-fase', String(Math.max(levelIndex + 2, +localStorage.getItem('cobra-fase') || 1))); } catch (_) { /* sem storage */ }
    $('win-title').textContent = hasNext ? `🏆 ${LEVELS[levelIndex].name} concluída!` : '🏆 Você pegou o Ovo Dourado e zerou o jogo!';
    $('btn-next').style.display = hasNext ? '' : 'none';
    $('btn-again').classList.toggle('big', !hasNext);
    buildLevelButtons();
    $('win-stats').innerHTML =
      `Tempo: <b>${time.toFixed(1)}s</b><br>Ovos: <b>${got}/${level.eggs.length}</b><br>Quedas: <b>${deaths}</b>` +
      (got === level.eggs.length ? '<br>⭐ Todos os ovos! Perfeito!' : '');
    showScreen('screen-win');
  }

  function buildLevelButtons() {
    let unlocked = 1;
    try { unlocked = +localStorage.getItem('cobra-fase') || 1; } catch (_) { /* sem storage */ }
    const box = $('level-buttons');
    box.innerHTML = '';
    LEVELS.forEach((lv, i) => {
      const b = document.createElement('button');
      b.textContent = lv.name;
      if (i === 0) b.className = 'big';
      if (i < unlocked - 1) b.textContent += ' ✓';
      b.addEventListener('click', () => startGame(i));
      box.appendChild(b);
    });
  }
  buildLevelButtons();

  function showMenu() { state = 'start'; buildLevelButtons(); showScreen('screen-start'); }

  $('btn-next').addEventListener('click', () => startGame(levelIndex + 1));
  $('btn-again').addEventListener('click', () => startGame());
  $('btn-resume').addEventListener('click', togglePause);
  $('btn-restart').addEventListener('click', () => startGame());
  $('btn-menu').addEventListener('click', showMenu);
  $('btn-menu2').addEventListener('click', showMenu);
  $('btn-pause').addEventListener('click', togglePause);
  document.addEventListener('visibilitychange', () => { if (document.hidden && state === 'play') togglePause(); });

  // ============================================================
  //  Desenho
  // ============================================================
  function drawBackground() {
    if (level.theme === 'caverna') return drawCaveBackground();
    const g = ctx.createLinearGradient(0, 0, 0, viewH);
    g.addColorStop(0, '#5ab3f0');
    g.addColorStop(1, '#cdeffd');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, viewW, viewH);

    // sol
    ctx.fillStyle = '#fff6c2';
    ctx.beginPath(); ctx.arc(viewW - 120, 90, 40, 0, Math.PI * 2); ctx.fill();

    // nuvens e morros com parallax
    const groundY = level.H * TILE - cam.y;
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 12; i++) {
      const x = ((i * 380 - cam.x * 0.15) % 4560 + 4560) % 4560 - 200;
      const y = 60 + (i * 53) % 120 - cam.y * 0.1;
      cloud(x, y, 1 + (i % 3) * 0.25);
    }
    hills(0.25, '#8fd18a', 170, 0.004, groundY - 90);
    hills(0.5, '#62b462', 120, 0.007, groundY - 60);
  }

  function drawCaveBackground() {
    const g = ctx.createLinearGradient(0, 0, 0, viewH);
    g.addColorStop(0, '#10161d');
    g.addColorStop(1, '#2a3a44');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, viewW, viewH);
    // colunas de pedra ao fundo (parallax)
    for (const [par, color, gap] of [[0.2, '#1b252e', 260], [0.45, '#22303a', 190]]) {
      ctx.fillStyle = color;
      const off = cam.x * par;
      for (let i = Math.floor(off / gap) - 1; i < (off + viewW) / gap + 1; i++) {
        const x = i * gap - off, w = 40 + ((i * 37) % 50 + 50) % 50;
        ctx.fillRect(x, 0, w, viewH);
      }
    }
    // cristais brilhando
    for (let i = 0; i < 18; i++) {
      const x = ((i * 293 - cam.x * 0.35) % 3000 + 3000) % 3000 - 100;
      const y = 120 + (i * 97) % 300 - cam.y * 0.2;
      ctx.fillStyle = `rgba(${i % 2 ? '120,220,255' : '200,140,255'},${0.35 + Math.sin(animT * 2 + i) * 0.2})`;
      ctx.beginPath();
      ctx.moveTo(x, y - 9); ctx.lineTo(x + 5, y); ctx.lineTo(x, y + 9); ctx.lineTo(x - 5, y);
      ctx.fill();
    }
  }

  function cloud(x, y, s) {
    ctx.beginPath();
    ctx.arc(x, y, 22 * s, 0, Math.PI * 2);
    ctx.arc(x + 25 * s, y - 10 * s, 28 * s, 0, Math.PI * 2);
    ctx.arc(x + 55 * s, y, 22 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  function hills(par, color, amp, freq, base) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, viewH);
    for (let x = 0; x <= viewW + 20; x += 20) {
      const wx = x + cam.x * par;
      ctx.lineTo(x, base - amp * 0.5 - Math.sin(wx * freq) * amp * 0.35 - Math.sin(wx * freq * 2.3) * amp * 0.15);
    }
    ctx.lineTo(viewW, viewH);
    ctx.fill();
  }

  function drawTiles() {
    // terra abaixo do fim da fase (visível quando a câmera desce no celular)
    const cave = level.theme === 'caverna';
    const pal = cave
      ? { base: '#5b5560', spot: '#4b4652', top: '#8a8494', top2: '#6f8f5c', under: '#3c3842' }
      : { base: '#8a5a35', spot: '#74492a', top: '#4fbf3a', top2: '#3c9a2c', under: '#5e3c22' };
    ctx.fillStyle = pal.under;
    ctx.fillRect(cam.x, level.H * TILE, viewW, viewH);
    const x1 = Math.max(0, Math.floor(cam.x / TILE)), x2 = Math.min(level.W - 1, Math.floor((cam.x + viewW) / TILE));
    const y1 = Math.max(0, Math.floor(cam.y / TILE)), y2 = Math.min(level.H - 1, Math.floor((cam.y + viewH) / TILE));
    for (let ty = y1; ty <= y2; ty++) {
      for (let tx = x1; tx <= x2; tx++) {
        const t = level.grid[ty][tx];
        const x = tx * TILE, y = ty * TILE;
        if (t === SOLID) {
          ctx.fillStyle = pal.base;
          ctx.fillRect(x, y, TILE, TILE);
          ctx.fillStyle = pal.spot;
          const h = (tx * 7 + ty * 13) % 5;
          ctx.fillRect(x + 4 + h * 3, y + 8 + h, 5, 4);
          ctx.fillRect(x + 18 - h, y + 20 - h, 6, 4);
          if (!isSolid(tx, ty - 1)) {
            ctx.fillStyle = pal.top;
            ctx.fillRect(x, y, TILE, 9);
            ctx.fillStyle = pal.top2;
            for (let i = 0; i < 4; i++) ctx.fillRect(x + i * 8 + 2, y + 9, 4, 3);
          }
          if (!isSolid(tx, ty + 1) && ty + 1 < level.H) {
            ctx.fillStyle = pal.under;
            ctx.fillRect(x, y + TILE - 4, TILE, 4);
            if (cave) { // estalactites
              const k = (tx * 5) % 3;
              ctx.beginPath();
              ctx.moveTo(x + 4 + k * 4, y + TILE);
              ctx.lineTo(x + 9 + k * 4, y + TILE + 10 + k * 4);
              ctx.lineTo(x + 14 + k * 4, y + TILE);
              ctx.fill();
            }
          }
        } else if (t === SPIKE) {
          ctx.fillStyle = '#c9ced6';
          ctx.strokeStyle = '#6b7380';
          ctx.lineWidth = 1.5;
          for (let i = 0; i < 3; i++) {
            const sx = x + 2 + i * 9.4;
            ctx.beginPath();
            ctx.moveTo(sx, y + TILE);
            ctx.lineTo(sx + 4.7, y + 12);
            ctx.lineTo(sx + 9.4, y + TILE);
            ctx.closePath();
            ctx.fill(); ctx.stroke();
          }
        }
      }
    }
  }

  function drawHooks() {
    for (const h of level.hooks) {
      ctx.strokeStyle = '#555c66';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(h.x, h.y - 13); ctx.lineTo(h.x, cam.y - 10); ctx.stroke();
      ctx.lineWidth = 5;
      ctx.strokeStyle = '#ffd23f';
      ctx.beginPath(); ctx.arc(h.x, h.y, 11, 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#a8801a';
      ctx.beginPath(); ctx.arc(h.x, h.y, 11, 0, Math.PI * 2); ctx.stroke();
    }
    // destaque do gancho que será usado
    if (state === 'play' && !player.web && player.dead <= 0) {
      const t = findWebTarget();
      if (t) {
        ctx.strokeStyle = `rgba(255,255,255,${0.5 + Math.sin(animT * 8) * 0.3})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        if (level.hooks.some(h => h.x === t.x && h.y === t.y)) ctx.arc(t.x, t.y, 18, 0, Math.PI * 2);
        else { ctx.moveTo(t.x - 6, t.y - 6); ctx.lineTo(t.x + 6, t.y + 6); ctx.moveTo(t.x + 6, t.y - 6); ctx.lineTo(t.x - 6, t.y + 6); }
        ctx.stroke();
      }
    }
  }

  function drawSigns() {
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const s of level.signs) {
      const lines = s.text.split('\n');
      const w = Math.max(...lines.map(l => ctx.measureText(l).width)) + 18;
      const h = lines.length * 16 + 10;
      const base = s.base;
      ctx.fillStyle = '#6b4423';
      ctx.fillRect(s.x - 3, base - 40, 6, 40);
      const bx = s.x - w / 2, by = base - 40 - h;
      ctx.fillStyle = '#e8c48a';
      ctx.strokeStyle = '#6b4423';
      ctx.lineWidth = 3;
      roundRect(bx, by, w, h, 6);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#3b2412';
      lines.forEach((l, i) => ctx.fillText(l, s.x, by + 13 + i * 16));
    }
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawEgg(x, y, s, gold) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s, s);
    ctx.fillStyle = gold ? '#ffd23f' : '#fffaf0';
    ctx.strokeStyle = gold ? '#b8860b' : '#c8b99a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 8, 10.5, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.fillStyle = gold ? '#fff3b0' : '#9fd88f';
    ctx.beginPath(); ctx.arc(-2.5, -3, 2.2, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(3, 3, 1.6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawItems() {
    for (const e of level.eggs) if (!e.taken) drawEgg(e.x, e.y + Math.sin(animT * 3 + e.x) * 3, 1, false);

    for (const cp of level.checkpoints) {
      ctx.fillStyle = '#ddd';
      ctx.fillRect(cp.x - 2, cp.y - 80, 4, 80);
      ctx.fillStyle = cp.active ? '#4caf50' : '#d9534f';
      const fy = cp.active ? cp.y - 80 : cp.y - 30;
      ctx.beginPath();
      ctx.moveTo(cp.x + 2, fy);
      ctx.lineTo(cp.x + 30 + Math.sin(animT * 6) * 3, fy + 10);
      ctx.lineTo(cp.x + 2, fy + 20);
      ctx.fill();
    }

    // objetivo: ninho com o Ovo Dourado
    const g = level.goal;
    const glow = ctx.createRadialGradient(g.x, g.y - 24, 4, g.x, g.y - 24, 70);
    glow.addColorStop(0, 'rgba(255,230,100,0.8)');
    glow.addColorStop(1, 'rgba(255,230,100,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(g.x - 70, g.y - 94, 140, 140);
    drawEgg(g.x, g.y - 22 + Math.sin(animT * 2) * 2, 1.9, true);
    ctx.fillStyle = '#8b5a2b';
    ctx.beginPath();
    ctx.ellipse(g.x, g.y - 6, 30, 10, 0, 0, Math.PI);
    ctx.fill();
    ctx.strokeStyle = '#6b4423';
    ctx.lineWidth = 2;
    for (let i = -24; i <= 24; i += 8) {
      ctx.beginPath(); ctx.moveTo(g.x + i - 6, g.y - 8); ctx.lineTo(g.x + i + 6, g.y - 2); ctx.stroke();
    }
  }

  function drawPlatforms() {
    for (const pl of platforms) {
      if (!platformSolid(pl)) continue;
      const shake = pl.state === 'shake' ? Math.sin(animT * 60) * 2 : 0;
      const x = pl.x + shake, y = pl.y;
      if (pl.kind === 'move') {
        ctx.fillStyle = '#b07a3c';
        ctx.fillRect(x, y, pl.w, pl.h);
        ctx.fillStyle = '#7d5226';
        for (let i = 0; i < pl.w; i += 16) ctx.fillRect(x + i, y, 2, pl.h);
        ctx.fillRect(x, y + pl.h - 3, pl.w, 3);
        // correntes até o teto
        ctx.strokeStyle = '#777';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 4]);
        ctx.beginPath();
        ctx.moveTo(x + 6, y); ctx.lineTo(x + 6, y - 2000);
        ctx.moveTo(x + pl.w - 6, y); ctx.lineTo(x + pl.w - 6, y - 2000);
        ctx.stroke();
        ctx.setLineDash([]);
      } else {
        ctx.fillStyle = '#a08a70';
        ctx.fillRect(x, y, pl.w, pl.h);
        ctx.strokeStyle = '#5a4a38';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(x + pl.w * 0.3, y); ctx.lineTo(x + pl.w * 0.4, y + 6); ctx.lineTo(x + pl.w * 0.35, y + pl.h);
        ctx.moveTo(x + pl.w * 0.7, y); ctx.lineTo(x + pl.w * 0.62, y + pl.h);
        ctx.stroke();
      }
    }
  }

  function drawBat(e) {
    const x = e.x + e.w / 2, y = e.y + e.h / 2;
    ctx.save();
    ctx.translate(x, y);
    if (!e.alive) { ctx.globalAlpha = Math.max(0, e.squash * 2); ctx.rotate(e.squash * 8); }
    const flap = Math.sin(animT * 20) * 8;
    ctx.fillStyle = '#3d2b52';
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, -2);
      ctx.lineTo(sgn * 16, -6 - flap);
      ctx.lineTo(sgn * 12, 2);
      ctx.lineTo(sgn * 6, 0);
      ctx.fill();
    }
    ctx.beginPath(); ctx.arc(0, 0, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffde59';
    ctx.beginPath(); ctx.arc(-3, -1, 1.8, 0, Math.PI * 2); ctx.arc(3, -1, 1.8, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  function drawEnemies() {
    for (const e of enemies) {
      if (!e.alive && e.squash <= 0) continue;
      if (e.type === 'bat') { drawBat(e); continue; }
      const x = e.x + e.w / 2, y = e.y + e.h;
      ctx.save();
      ctx.translate(x, y);
      if (!e.alive) ctx.scale(1.3, Math.max(0.1, e.squash));
      const f = e.vx > 0 ? 1 : -1;
      // pernas
      ctx.strokeStyle = '#3a2010';
      ctx.lineWidth = 2;
      for (let i = -1; i <= 1; i++) {
        const k = Math.sin(animT * 18 + i) * 3;
        ctx.beginPath(); ctx.moveTo(i * 7, -6); ctx.lineTo(i * 7 + k, 0); ctx.stroke();
      }
      // casco
      ctx.fillStyle = '#c0672b';
      ctx.beginPath(); ctx.ellipse(0, -10, 14, 10, 0, Math.PI, 0); ctx.fill();
      ctx.fillRect(-14, -10, 28, 4);
      ctx.strokeStyle = '#7a3d15';
      ctx.beginPath(); ctx.moveTo(0, -20); ctx.lineTo(0, -6); ctx.stroke();
      // cabeça
      ctx.fillStyle = '#3a2010';
      ctx.beginPath(); ctx.arc(f * 14, -9, 6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff4d4d';
      ctx.beginPath(); ctx.arc(f * 16, -10, 2, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  function headPos(p) {
    if (p.ball) return center(p);
    return { x: p.x + p.w / 2 + p.facing * 12, y: p.y + 6 };
  }

  function drawPlayer() {
    const p = player;
    if (p.dead > 0) return;

    // teia
    if (p.web) {
      const h = headPos(p);
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(h.x, h.y); ctx.lineTo(p.web.x, p.web.y); ctx.stroke();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(p.web.x, p.web.y, 4, 0, Math.PI * 2); ctx.fill();
    }

    if (p.ball) {
      const c = center(p), r = p.w / 2 + 1;
      ctx.save();
      ctx.translate(c.x, c.y);
      ctx.rotate(p.roll);
      ctx.fillStyle = '#7c4ddb';
      ctx.strokeStyle = '#4b2a99';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      // espiral do corpo enrolado
      ctx.strokeStyle = '#b79bf2';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let a = 0; a < Math.PI * 4; a += 0.3) {
        const rr = (a / (Math.PI * 4)) * (r - 3);
        const x = Math.cos(a) * rr, y = Math.sin(a) * rr;
        a === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
      }
      ctx.stroke();
      // olhinho
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(r - 6, -3, 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#111';
      ctx.beginPath(); ctx.arc(r - 5, -3, 1.8, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
      return;
    }

    // corpo da cobra (curva do rabo até a cabeça levantada)
    const f = p.facing;
    const cx = p.x + p.w / 2, bottom = p.y + p.h;
    const moving = Math.min(1, Math.abs(p.vx) / 120);
    const inAir = !p.onGround;
    const pts = [];
    const N = 12;
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const x = cx - f * (20 - t * 32);
      const rise = t > 0.5 ? Math.pow((t - 0.5) / 0.5, 1.3) * 24 : 0;
      const wave = Math.sin(animT * 14 - i * 0.9) * 3 * moving * (1 - t);
      const sag = inAir ? Math.sin(t * Math.PI) * 4 : 0;
      pts.push({ x, y: bottom - 6 - rise + wave + sag });
    }
    const path = () => {
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length - 1; i++) {
        const mx = (pts[i].x + pts[i + 1].x) / 2, my = (pts[i].y + pts[i + 1].y) / 2;
        ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my);
      }
      ctx.lineTo(pts[N].x, pts[N].y);
    };
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = '#4b2a99'; ctx.lineWidth = 14; path(); ctx.stroke();
    ctx.strokeStyle = '#7c4ddb'; ctx.lineWidth = 10; path(); ctx.stroke();
    ctx.strokeStyle = '#b79bf2'; ctx.lineWidth = 3; ctx.setLineDash([4, 6]); path(); ctx.stroke();
    ctx.setLineDash([]);
    ctx.lineCap = 'butt';

    // cabeça
    const h = pts[N];
    ctx.save();
    ctx.translate(h.x, h.y);
    ctx.scale(f, 1);
    ctx.fillStyle = '#7c4ddb';
    ctx.strokeStyle = '#4b2a99';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(4, -2, 11, 8, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(6, -5, 3.6, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#111';
    ctx.beginPath(); ctx.arc(7, -5, 1.9, 0, Math.PI * 2); ctx.fill();
    // língua
    {
      // língua vermelha sempre para fora, balançando de leve
      const len = 9 + Math.sin(animT * 6) * 2;
      ctx.strokeStyle = '#e53935';
      ctx.lineCap = 'round';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(13, 2); ctx.lineTo(13 + len, 3);
      ctx.stroke();
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(13 + len, 3); ctx.lineTo(16 + len, 0);
      ctx.moveTo(13 + len, 3); ctx.lineTo(16 + len, 6);
      ctx.stroke();
      ctx.lineCap = 'butt';
    }
    ctx.restore();
  }

  function drawParticles() {
    for (const q of particles) {
      ctx.globalAlpha = Math.max(0, Math.min(1, q.life * 2));
      ctx.fillStyle = q.color;
      ctx.fillRect(q.x - q.r / 2, q.y - q.r / 2, q.r, q.r);
    }
    ctx.globalAlpha = 1;
    if (webFlash) {
      ctx.strokeStyle = `rgba(255,255,255,${webFlash.t * 5})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath(); ctx.moveTo(webFlash.x1, webFlash.y1); ctx.lineTo(webFlash.x2, webFlash.y2); ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  function draw() {
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    drawBackground();
    ctx.save();
    ctx.translate(-Math.round(cam.x * scale) / scale, -Math.round(cam.y * scale) / scale);
    drawSigns();
    drawTiles();
    drawHooks();
    drawPlatforms();
    drawItems();
    drawEnemies();
    drawPlayer();
    drawParticles();
    ctx.restore();
  }

  // ============================================================
  //  Loop principal
  // ============================================================
  let last = performance.now(), acc = 0;

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    animT += dt;

    if (state === 'play') {
      acc += dt;
      while (acc >= STEP) {
        updatePlatforms(STEP);
        updatePlayer(STEP);
        updateWorld(STEP);
        updateParticles(STEP);
        if (state !== 'play') break;
        acc -= STEP;
      }
      time += dt;
      if (webFlash && (webFlash.t -= dt) <= 0) webFlash = null;
      updateCamera(dt);
      const shown = Math.floor(time * 10);
      if (shown !== lastHudTime) { lastHudTime = shown; hudTime.textContent = `⏱ ${(shown / 10).toFixed(1)}s`; }
    } else {
      acc = 0;
      // na tela inicial, limpa toques "presos" (latch) para não disparar ações
      for (const a of ACTIONS) latch[a] = false;
    }

    draw();
    requestAnimationFrame(frame);
  }

  loadLevel(0);
  updateCamera(0, true);
  requestAnimationFrame(frame);

  // Ganchos para testes automatizados / depuração
  window.__game = { player, get level() { return level; }, get platforms() { return platforms; }, loadLevel, get state() { return state; }, startGame, setBall, kill };
})();
