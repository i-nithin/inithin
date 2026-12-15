export type Phase = "ready" | "play" | "paused" | "over";

export type PlatformKind = "static" | "moving" | "breakable";

export type Platform = {
  id: number;
  x: number;
  y: number;
  w: number;
  kind: PlatformKind;
  vx: number;
  broken: boolean;
  breakT: number;
};

export type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
};

export type Game = {
  worldW: number;
  viewH: number;
  phase: Phase;
  resumePhase: Phase;
  score: number;
  highScore: number;
  cameraY: number;
  maxHeight: number;
  player: {
    x: number;
    y: number;
    vx: number;
    vy: number;
    w: number;
    h: number;
    facing: 1 | -1;
  };
  platforms: Platform[];
  particles: Particle[];
  keys: { left: boolean; right: boolean };
  touchX: number | null;
  tiltX: number;
  nextId: number;
  time: number;
  flash: number;
  reducedMotion: boolean;
  soundEnabled: boolean;
};

const WORLD_W = 180;
const VIEW_H = 320;
const PLAYER_W = 16;
const PLAYER_H = 20;
const PLATFORM_W = 34;
const PLATFORM_H = 7;
const GRAVITY = 920;
const JUMP_V = -390;
const MOVE_ACCEL = 1400;
const MOVE_MAX = 155;
const AIR_DRAG = 0.92;
const HS_KEY = "inithin-doodle-high";

let audioCtx: AudioContext | null = null;

function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n));
}

function wrapX(x: number, w: number, worldW: number) {
  let nx = x;
  if (nx + w < 0) nx += worldW;
  if (nx > worldW) nx -= worldW;
  return nx;
}

function readHighScore() {
  if (typeof window === "undefined") return 0;
  try {
    const raw = window.localStorage.getItem(HS_KEY);
    const n = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

function writeHighScore(score: number) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(HS_KEY, String(score));
  } catch {
    /* ignore quota / private mode */
  }
}

function ensureAudio() {
  if (typeof window === "undefined") return null;
  const AC =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  if (!audioCtx) audioCtx = new AC();
  return audioCtx;
}

export function resumeAudio() {
  const ctx = ensureAudio();
  if (ctx && ctx.state === "suspended") void ctx.resume();
}

function beep(
  game: Game,
  freq: number,
  dur: number,
  type: OscillatorType,
  gain = 0.04,
) {
  if (!game.soundEnabled || game.reducedMotion) return;
  const ctx = ensureAudio();
  if (!ctx) return;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  g.gain.value = gain;
  g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
  osc.connect(g);
  g.connect(ctx.destination);
  osc.start();
  osc.stop(ctx.currentTime + dur);
}

function playBounce(game: Game, spring: boolean) {
  beep(game, spring ? 520 : 280, spring ? 0.09 : 0.07, "square", 0.035);
}

function playBreak(game: Game) {
  beep(game, 120, 0.12, "sawtooth", 0.03);
}

function playOver(game: Game) {
  beep(game, 180, 0.18, "triangle", 0.04);
  window.setTimeout(() => beep(game, 110, 0.22, "triangle", 0.035), 90);
}

function platformChance(score: number): PlatformKind {
  const moving = clamp(0.08 + score / 4500, 0.08, 0.42);
  const breakable = clamp(0.04 + score / 6000, 0.04, 0.28);
  const roll = Math.random();
  if (roll < moving) return "moving";
  if (roll < moving + breakable) return "breakable";
  return "static";
}

function gapForScore(score: number) {
  return clamp(42 + score / 180, 42, 78);
}

function movingSpeed(score: number) {
  return clamp(28 + score / 80, 28, 78);
}

function spawnPlatform(game: Game, y: number, forceStatic = false): Platform {
  const kind = forceStatic ? "static" : platformChance(game.score);
  const w = kind === "breakable" ? PLATFORM_W - 4 : PLATFORM_W;
  const x = Math.random() * (game.worldW - w);
  const dir = Math.random() < 0.5 ? -1 : 1;
  const plat: Platform = {
    id: game.nextId++,
    x,
    y,
    w,
    kind,
    vx: kind === "moving" ? dir * movingSpeed(game.score) : 0,
    broken: false,
    breakT: 0,
  };
  game.platforms.push(plat);
  return plat;
}

function seedPlatforms(game: Game) {
  game.platforms = [];
  const startY = game.player.y + game.player.h + 4;
  spawnPlatform(game, startY, true).x = game.player.x + game.player.w / 2 - PLATFORM_W / 2;

  let y = startY - 36;
  while (y > game.cameraY - game.viewH) {
    spawnPlatform(game, y, y > startY - 120);
    y -= gapForScore(0) * (0.75 + Math.random() * 0.45);
  }
}

export function createGame(reducedMotion = false): Game {
  const player = {
    x: WORLD_W / 2 - PLAYER_W / 2,
    y: VIEW_H * 0.62,
    vx: 0,
    vy: 0,
    w: PLAYER_W,
    h: PLAYER_H,
    facing: 1 as const,
  };
  const game: Game = {
    worldW: WORLD_W,
    viewH: VIEW_H,
    phase: "ready",
    resumePhase: "ready",
    score: 0,
    highScore: readHighScore(),
    cameraY: 0,
    maxHeight: 0,
    player,
    platforms: [],
    particles: [],
    keys: { left: false, right: false },
    touchX: null,
    tiltX: 0,
    nextId: 1,
    time: 0,
    flash: 0,
    reducedMotion,
    soundEnabled: false,
  };
  seedPlatforms(game);
  return game;
}

export function resetGame(game: Game) {
  game.phase = "ready";
  game.resumePhase = "ready";
  game.score = 0;
  game.cameraY = 0;
  game.maxHeight = 0;
  game.player.x = game.worldW / 2 - PLAYER_W / 2;
  game.player.y = VIEW_H * 0.62;
  game.player.vx = 0;
  game.player.vy = 0;
  game.player.facing = 1;
  game.particles = [];
  game.touchX = null;
  game.tiltX = 0;
  game.flash = 0;
  game.time = 0;
  game.nextId = 1;
  game.highScore = Math.max(game.highScore, readHighScore());
  seedPlatforms(game);
}

export function startGame(game: Game) {
  if (game.phase === "over") resetGame(game);
  game.phase = "play";
  game.player.vy = JUMP_V * 0.55;
  resumeAudio();
}

export function togglePause(game: Game) {
  if (game.phase === "play") {
    game.resumePhase = "play";
    game.phase = "paused";
    return;
  }
  if (game.phase === "paused") {
    game.phase = game.resumePhase === "play" ? "play" : game.resumePhase;
  }
}

export function setPaused(game: Game, paused: boolean) {
  if (paused) {
    if (game.phase === "play") {
      game.resumePhase = "play";
      game.phase = "paused";
    }
    return;
  }
  if (game.phase === "paused" && game.resumePhase === "play") {
    game.phase = "play";
  }
}

function burst(game: Game, x: number, y: number, color: string, count: number) {
  if (game.reducedMotion) return;
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const s = 40 + Math.random() * 90;
    game.particles.push({
      x,
      y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s - 40,
      life: 0.28 + Math.random() * 0.35,
      color,
    });
  }
}

function refillPlatforms(game: Game) {
  const top = game.platforms.reduce((min, p) => Math.min(min, p.y), game.player.y);
  const target = game.cameraY - 40;
  let y = top;
  while (y > target) {
    y -= gapForScore(game.score) * (0.7 + Math.random() * 0.55);
    spawnPlatform(game, y);
  }
  const bottom = game.cameraY + game.viewH + 80;
  game.platforms = game.platforms.filter((p) => p.y < bottom && !p.broken);
}

function bounce(game: Game) {
  game.player.vy = JUMP_V;
  playBounce(game, false);
  if (!game.reducedMotion) game.flash = 0.08;
}

function landOnPlatform(game: Game, plat: Platform) {
  if (plat.broken) return;
  if (plat.kind === "breakable") {
    plat.broken = true;
    plat.breakT = 0.28;
    playBreak(game);
    burst(game, plat.x + plat.w / 2, plat.y, "#c47a3a", 8);
    bounce(game);
    return;
  }
  bounce(game);
}

function collidePlatforms(game: Game, prevY: number) {
  const p = game.player;
  if (p.vy <= 0) return;
  const feet = p.y + p.h;
  const prevFeet = prevY + p.h;

  for (const plat of game.platforms) {
    if (plat.broken && plat.breakT <= 0) continue;
    const top = plat.y;
    if (prevFeet <= top + 2 && feet >= top && feet <= top + PLATFORM_H + 6) {
      const left = p.x;
      const right = p.x + p.w;
      const overlaps =
        right > plat.x + 2 && left < plat.x + plat.w - 2;
      // also check wrap ghost
      const overlapsWrap =
        right + game.worldW > plat.x + 2 &&
        left + game.worldW < plat.x + plat.w - 2;
      const overlapsWrapL =
        right - game.worldW > plat.x + 2 &&
        left - game.worldW < plat.x + plat.w - 2;
      if (overlaps || overlapsWrap || overlapsWrapL) {
        p.y = top - p.h;
        landOnPlatform(game, plat);
        return;
      }
    }
  }
}

export function update(game: Game, dt: number) {
  const step = Math.min(dt, 0.05);
  game.time += step;
  if (game.flash > 0) game.flash = Math.max(0, game.flash - step);

  for (const part of game.particles) {
    part.life -= step;
    part.x += part.vx * step;
    part.y += part.vy * step;
    part.vy += GRAVITY * 0.35 * step;
  }
  game.particles = game.particles.filter((p) => p.life > 0);

  for (const plat of game.platforms) {
    if (plat.broken) {
      plat.breakT -= step;
      plat.y += 80 * step;
    }
  }

  if (game.phase !== "play") return;

  const p = game.player;
  let dir = 0;
  if (game.keys.left) dir -= 1;
  if (game.keys.right) dir += 1;
  if (game.touchX !== null) {
    const target = game.touchX - p.w / 2;
    const dx = target - p.x;
    if (Math.abs(dx) > 2) dir = dx > 0 ? 1 : -1;
  } else if (Math.abs(game.tiltX) > 0.12) {
    dir = game.tiltX > 0 ? 1 : -1;
  }

  if (dir !== 0) {
    p.vx += dir * MOVE_ACCEL * step;
    p.facing = dir > 0 ? 1 : -1;
  } else {
    p.vx *= Math.pow(AIR_DRAG, step * 60);
  }
  p.vx = clamp(p.vx, -MOVE_MAX, MOVE_MAX);

  for (const plat of game.platforms) {
    if (plat.kind !== "moving" || plat.broken) continue;
    plat.x += plat.vx * step;
    if (plat.x < 0) {
      plat.x = 0;
      plat.vx = Math.abs(plat.vx);
    } else if (plat.x + plat.w > game.worldW) {
      plat.x = game.worldW - plat.w;
      plat.vx = -Math.abs(plat.vx);
    }
  }

  const prevY = p.y;
  p.vy += GRAVITY * step;
  p.x += p.vx * step;
  p.y += p.vy * step;
  p.x = wrapX(p.x, p.w, game.worldW);

  collidePlatforms(game, prevY);

  const follow = game.cameraY + game.viewH * 0.42;
  if (p.y < follow) {
    game.cameraY -= follow - p.y;
  }

  const height = Math.max(0, Math.floor(-game.cameraY));
  if (height > game.maxHeight) {
    game.maxHeight = height;
    game.score = height;
    if (game.score > game.highScore) {
      game.highScore = game.score;
      writeHighScore(game.highScore);
    }
  }

  refillPlatforms(game);

  if (p.y > game.cameraY + game.viewH + 10) {
    game.phase = "over";
    playOver(game);
    writeHighScore(game.highScore);
  }
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawPlayer(ctx: CanvasRenderingContext2D, game: Game, sx: number, sy: number) {
  const p = game.player;
  const bounce = p.vy < -40 ? -1 : p.vy > 80 ? 1 : 0;
  const bodyY = sy + bounce;

  // legs
  ctx.fillStyle = "#1a1a2e";
  ctx.fillRect(sx + 3, bodyY + p.h - 5, 4, 5);
  ctx.fillRect(sx + p.w - 7, bodyY + p.h - 5, 4, 5);

  // body
  ctx.fillStyle = "#7cff6b";
  ctx.fillRect(sx + 2, bodyY + 6, p.w - 4, p.h - 10);

  // head
  ctx.fillStyle = "#b6ff7a";
  ctx.fillRect(sx + 1, bodyY, p.w - 2, 9);

  // snout / beak
  ctx.fillStyle = "#ffe45c";
  if (p.facing > 0) ctx.fillRect(sx + p.w - 3, bodyY + 4, 5, 3);
  else ctx.fillRect(sx - 2, bodyY + 4, 5, 3);

  // eye
  ctx.fillStyle = "#111";
  if (p.facing > 0) ctx.fillRect(sx + p.w - 7, bodyY + 3, 2, 2);
  else ctx.fillRect(sx + 5, bodyY + 3, 2, 2);

  // antenna
  ctx.fillStyle = "#ff5c8a";
  ctx.fillRect(sx + p.w / 2 - 1, bodyY - 4, 2, 4);
  ctx.fillRect(sx + p.w / 2 - 2, bodyY - 6, 4, 3);
}

function drawPlatform(
  ctx: CanvasRenderingContext2D,
  plat: Platform,
  sx: number,
  sy: number,
) {
  if (plat.broken && plat.breakT <= 0) return;
  const alpha = plat.broken ? clamp(plat.breakT / 0.28, 0, 1) : 1;
  ctx.globalAlpha = alpha;

  let top = "#5dff7a";
  let body = "#1f9e45";
  if (plat.kind === "moving") {
    top = "#5cc8ff";
    body = "#1f6f9e";
  } else if (plat.kind === "breakable") {
    top = "#ffb06b";
    body = "#c45a1f";
  }

  ctx.fillStyle = body;
  roundRect(ctx, sx, sy + 2, plat.w, PLATFORM_H, 2);
  ctx.fill();
  ctx.fillStyle = top;
  roundRect(ctx, sx, sy, plat.w, PLATFORM_H - 1, 2);
  ctx.fill();

  if (plat.kind === "moving") {
    ctx.fillStyle = "#dff6ff";
    ctx.fillRect(sx + 4, sy + 2, 3, 2);
    ctx.fillRect(sx + plat.w - 7, sy + 2, 3, 2);
  }
  if (plat.kind === "breakable") {
    ctx.fillStyle = "#6b2e0f";
    ctx.fillRect(sx + plat.w * 0.35, sy + 1, 2, PLATFORM_H - 2);
    ctx.fillRect(sx + plat.w * 0.65, sy + 1, 2, PLATFORM_H - 2);
  }
  ctx.globalAlpha = 1;
}

function fillCentered(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  font: string,
  color: string,
  maxWidth = WORLD_W - 16,
) {
  ctx.font = font;
  ctx.fillStyle = color;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const width = ctx.measureText(text).width;
  if (width > maxWidth && width > 0) {
    const match = /^400 (\d+)px (.+)$/.exec(font);
    if (match) {
      const size = Math.max(5, Math.floor(Number(match[1]) * (maxWidth / width)));
      ctx.font = `400 ${size}px ${match[2]}`;
    }
  }
  ctx.fillText(text, x, y);
}

export function draw(
  ctx: CanvasRenderingContext2D,
  game: Game,
  cssW: number,
  cssH: number,
  fontFamily: string,
) {
  const scale = Math.min(cssW / game.worldW, cssH / game.viewH);
  const drawW = game.worldW * scale;
  const drawH = game.viewH * scale;
  const ox = (cssW - drawW) / 2;
  const oy = (cssH - drawH) / 2;

  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = "#05050a";
  ctx.fillRect(0, 0, cssW, cssH);

  ctx.save();
  ctx.beginPath();
  ctx.rect(ox, oy, drawW, drawH);
  ctx.clip();
  ctx.translate(ox, oy);
  ctx.scale(scale, scale);

  // sky bands
  const g = ctx.createLinearGradient(0, 0, 0, game.viewH);
  g.addColorStop(0, "#1a1140");
  g.addColorStop(0.55, "#0c1a38");
  g.addColorStop(1, "#071018");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, game.worldW, game.viewH);

  // stars / dust
  ctx.fillStyle = "rgba(255,255,255,0.35)";
  for (let i = 0; i < 28; i++) {
    const seed = i * 97.13;
    const sx = (seed * 13) % game.worldW;
    const sy =
      ((seed * 7 + game.cameraY * (0.15 + (i % 3) * 0.05)) % game.viewH + game.viewH) %
      game.viewH;
    if (!game.reducedMotion || i % 3 === 0) {
      ctx.fillRect(sx, sy, i % 5 === 0 ? 2 : 1, i % 5 === 0 ? 2 : 1);
    }
  }

  const toScreenY = (wy: number) => wy - game.cameraY;

  for (const plat of game.platforms) {
    const sy = toScreenY(plat.y);
    if (sy < -20 || sy > game.viewH + 20) continue;
    drawPlatform(ctx, plat, plat.x, sy);
    // wrap ghosts near edges
    if (plat.x < 8) drawPlatform(ctx, plat, plat.x + game.worldW, sy);
    if (plat.x + plat.w > game.worldW - 8) drawPlatform(ctx, plat, plat.x - game.worldW, sy);
  }

  for (const part of game.particles) {
    const sy = toScreenY(part.y);
    ctx.globalAlpha = clamp(part.life * 2, 0, 1);
    ctx.fillStyle = part.color;
    ctx.fillRect(part.x, sy, 2, 2);
  }
  ctx.globalAlpha = 1;

  const psx = game.player.x;
  const psy = toScreenY(game.player.y);
  if (game.phase !== "over" || game.time % 0.2 < 0.12) {
    drawPlayer(ctx, game, psx, psy);
    if (psx < 8) drawPlayer(ctx, game, psx + game.worldW, psy);
    if (psx + game.player.w > game.worldW - 8) {
      drawPlayer(ctx, game, psx - game.worldW, psy);
    }
  }

  if (game.flash > 0 && !game.reducedMotion) {
    ctx.fillStyle = `rgba(255,255,255,${game.flash * 0.35})`;
    ctx.fillRect(0, 0, game.worldW, game.viewH);
  }

  const pixelFont = `400 7px ${fontFamily}, monospace`;
  const titleFont = `400 10px ${fontFamily}, monospace`;
  const bigFont = `400 14px ${fontFamily}, monospace`;
  const touchUI =
    typeof window !== "undefined" &&
    (window.matchMedia("(pointer: coarse)").matches || window.innerWidth <= 900);

  if (game.phase === "ready") {
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.fillRect(0, 0, game.worldW, game.viewH);
    fillCentered(ctx, "DOODLE", game.worldW / 2, game.viewH * 0.28, bigFont, "#ffe45c");
    fillCentered(ctx, "JUMPER", game.worldW / 2, game.viewH * 0.28 + 18, bigFont, "#7cff6b");
    fillCentered(
      ctx,
      "ENDLESS RUN",
      game.worldW / 2,
      game.viewH * 0.42,
      pixelFont,
      "#c8d2ff",
    );
    fillCentered(
      ctx,
      touchUI ? "TAP TO START" : "ENTER / TAP",
      game.worldW / 2,
      game.viewH * 0.58,
      titleFont,
      "#fff",
    );
    fillCentered(
      ctx,
      touchUI ? "LEFT / RIGHT" : "ARROWS OR A D",
      game.worldW / 2,
      game.viewH * 0.68,
      pixelFont,
      "#9aa4c7",
    );
    if (game.highScore > 0) {
      fillCentered(
        ctx,
        `HI ${game.highScore}`,
        game.worldW / 2,
        game.viewH * 0.8,
        pixelFont,
        "#ffe45c",
      );
    }
  }

  if (game.phase === "paused") {
    ctx.fillStyle = "rgba(0,0,0,0.55)";
    ctx.fillRect(0, 0, game.worldW, game.viewH);
    fillCentered(ctx, "PAUSED", game.worldW / 2, game.viewH * 0.45, bigFont, "#ffe45c");
    fillCentered(
      ctx,
      touchUI ? "TAP TO RESUME" : "P / ESC RESUME",
      game.worldW / 2,
      game.viewH * 0.55,
      pixelFont,
      "#c8d2ff",
    );
  }

  if (game.phase === "over") {
    ctx.fillStyle = "rgba(0,0,0,0.6)";
    ctx.fillRect(0, 0, game.worldW, game.viewH);
    fillCentered(ctx, "GAME OVER", game.worldW / 2, game.viewH * 0.36, bigFont, "#ff5c8a");
    fillCentered(
      ctx,
      `SCORE ${game.score}`,
      game.worldW / 2,
      game.viewH * 0.48,
      titleFont,
      "#fff",
    );
    fillCentered(
      ctx,
      `HI ${game.highScore}`,
      game.worldW / 2,
      game.viewH * 0.56,
      pixelFont,
      "#ffe45c",
    );
    fillCentered(
      ctx,
      touchUI ? "TAP RESTART" : "ENTER / TAP",
      game.worldW / 2,
      game.viewH * 0.7,
      pixelFont,
      "#c8d2ff",
    );
  }

  ctx.restore();

  // outer bezel
  ctx.strokeStyle = "#ffe45c";
  ctx.lineWidth = Math.max(2, scale * 1.5);
  ctx.strokeRect(ox + 1, oy + 1, drawW - 2, drawH - 2);
}
