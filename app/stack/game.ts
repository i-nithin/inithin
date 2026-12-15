export type Phase = "start" | "play" | "paused" | "over";

export type PlacedBlock = {
  x: number;
  y: number;
  w: number;
  color: number;
};

export type MovingBlock = {
  x: number;
  y: number;
  w: number;
  dir: 1 | -1;
  color: number;
};

export type Debris = {
  x: number;
  y: number;
  w: number;
  color: number;
  vx: number;
  vy: number;
  life: number;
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
  width: number;
  height: number;
  phase: Phase;
  score: number;
  highScore: number;
  combo: number;
  blocks: PlacedBlock[];
  moving: MovingBlock | null;
  debris: Debris[];
  particles: Particle[];
  cameraY: number;
  targetCameraY: number;
  time: number;
  flash: number;
  perfectFlash: number;
  banner: string;
  bannerLife: number;
  reducedMotion: boolean;
  soundEnabled: boolean;
};

export const WORLD_W = 240;
export const WORLD_H = 400;
export const BLOCK_H = 16;
export const BASE_W = 120;
export const MARGIN = 8;
export const PERFECT_TOLERANCE = 2.5;
export const HIGH_SCORE_KEY = "inithin-stack-high";

const PALETTE = [
  "#ff6b4a",
  "#ffb347",
  "#ffe66d",
  "#4ecdc4",
  "#45b7d1",
  "#7bdff2",
  "#96e6a1",
  "#f7aef8",
] as const;

const STORAGE_OK =
  typeof window !== "undefined" && typeof window.localStorage !== "undefined";

export function readHighScore(): number {
  if (!STORAGE_OK) return 0;
  try {
    const raw = window.localStorage.getItem(HIGH_SCORE_KEY);
    if (!raw) return 0;
    const value = Number.parseInt(raw, 10);
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

export function writeHighScore(score: number): void {
  if (!STORAGE_OK) return;
  try {
    window.localStorage.setItem(HIGH_SCORE_KEY, String(score));
  } catch {
    // Ignore quota / private-mode failures.
  }
}

export function blockColor(index: number): string {
  return PALETTE[((index % PALETTE.length) + PALETTE.length) % PALETTE.length];
}

function baseBlock(): PlacedBlock {
  return {
    x: (WORLD_W - BASE_W) / 2,
    y: WORLD_H - 72,
    w: BASE_W,
    color: 0,
  };
}

function spawnMoving(game: Game, top: PlacedBlock): void {
  const fromLeft = Math.random() < 0.5;
  const color = top.color + 1;
  game.moving = {
    x: fromLeft ? MARGIN - top.w : WORLD_W - MARGIN,
    y: top.y - BLOCK_H,
    w: top.w,
    dir: fromLeft ? 1 : -1,
    color,
  };
}

export function createGame(reducedMotion = false): Game {
  const base = baseBlock();
  const game: Game = {
    width: WORLD_W,
    height: WORLD_H,
    phase: "start",
    score: 0,
    highScore: readHighScore(),
    combo: 0,
    blocks: [base],
    moving: null,
    debris: [],
    particles: [],
    cameraY: 0,
    targetCameraY: 0,
    time: 0,
    flash: 0,
    perfectFlash: 0,
    banner: "",
    bannerLife: 0,
    reducedMotion,
    soundEnabled: false,
  };
  spawnMoving(game, base);
  return game;
}

export function resetRun(game: Game): void {
  const base = baseBlock();
  game.score = 0;
  game.combo = 0;
  game.blocks = [base];
  game.debris = [];
  game.particles = [];
  game.cameraY = 0;
  game.targetCameraY = 0;
  game.flash = 0;
  game.perfectFlash = 0;
  game.banner = "";
  game.bannerLife = 0;
  game.phase = "play";
  spawnMoving(game, base);
  beep(game, "start");
}

export function togglePause(game: Game): void {
  if (game.phase === "play") {
    game.phase = "paused";
    beep(game, "pause");
  } else if (game.phase === "paused") {
    game.phase = "play";
    beep(game, "pause");
  }
}

export function setPaused(game: Game, paused: boolean): void {
  if (paused && game.phase === "play") game.phase = "paused";
  if (!paused && game.phase === "paused") game.phase = "play";
}

type BeepKind = "drop" | "perfect" | "miss" | "start" | "pause" | "slice";

let audioCtx: AudioContext | null = null;

function ensureAudio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  return audioCtx;
}

export function beep(game: Game, kind: BeepKind): void {
  if (!game.soundEnabled || game.reducedMotion) return;
  const ctx = ensureAudio();
  if (!ctx) return;
  void ctx.resume();

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.connect(gain);
  gain.connect(ctx.destination);

  if (kind === "perfect") {
    osc.type = "square";
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.setValueAtTime(780, now + 0.06);
    osc.frequency.setValueAtTime(1040, now + 0.12);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.05, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
    osc.start(now);
    osc.stop(now + 0.22);
    return;
  }

  if (kind === "miss") {
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(70, now + 0.28);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.05, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
    osc.start(now);
    osc.stop(now + 0.32);
    return;
  }

  if (kind === "slice") {
    osc.type = "triangle";
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(120, now + 0.1);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.035, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);
    osc.start(now);
    osc.stop(now + 0.14);
    return;
  }

  if (kind === "start") {
    osc.type = "square";
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.setValueAtTime(420, now + 0.07);
    osc.frequency.setValueAtTime(560, now + 0.14);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.04, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    osc.start(now);
    osc.stop(now + 0.24);
    return;
  }

  if (kind === "pause") {
    osc.type = "triangle";
    osc.frequency.setValueAtTime(330, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.03, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
    osc.start(now);
    osc.stop(now + 0.09);
    return;
  }

  osc.type = "square";
  osc.frequency.setValueAtTime(360, now);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.04, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
  osc.start(now);
  osc.stop(now + 0.08);
}

function moveSpeed(score: number): number {
  return Math.min(220, 78 + score * 3.4);
}

function burstPerfect(game: Game, x: number, y: number, w: number): void {
  if (game.reducedMotion) return;
  const cx = x + w / 2;
  for (let i = 0; i < 14; i++) {
    const angle = (Math.PI * 2 * i) / 14;
    game.particles.push({
      x: cx,
      y: y + BLOCK_H / 2,
      vx: Math.cos(angle) * (40 + Math.random() * 50),
      vy: Math.sin(angle) * (30 + Math.random() * 40) - 20,
      life: 0.35 + Math.random() * 0.25,
      color: "#fff4a8",
    });
  }
}

function endGame(game: Game): void {
  game.phase = "over";
  game.moving = null;
  game.flash = game.reducedMotion ? 0 : 0.28;
  game.combo = 0;
  if (game.score > game.highScore) {
    game.highScore = game.score;
    writeHighScore(game.highScore);
  }
  beep(game, "miss");
}

export function drop(game: Game): void {
  if (game.phase === "paused") return;
  if (game.phase === "start" || game.phase === "over") {
    resetRun(game);
    return;
  }
  if (game.phase !== "play" || !game.moving) return;

  const moving = game.moving;
  const top = game.blocks[game.blocks.length - 1];
  const left = Math.max(moving.x, top.x);
  const right = Math.min(moving.x + moving.w, top.x + top.w);
  const overlap = right - left;

  if (overlap <= 0.5) {
    game.debris.push({
      x: moving.x,
      y: moving.y,
      w: moving.w,
      color: moving.color,
      vx: moving.dir * 40,
      vy: 40,
      life: 1.2,
    });
    endGame(game);
    return;
  }

  const offset = Math.abs(moving.x - top.x);
  const perfect = offset <= PERFECT_TOLERANCE;

  let placedX = left;
  let placedW = overlap;

  if (perfect) {
    placedX = top.x;
    placedW = top.w;
    game.combo += 1;
    game.perfectFlash = game.reducedMotion ? 0 : 0.45;
    game.banner = game.combo > 1 ? `PERFECT x${game.combo}` : "PERFECT";
    game.bannerLife = 0.9;
    burstPerfect(game, placedX, moving.y, placedW);
    beep(game, "perfect");
  } else {
    game.combo = 0;
    const leftTrim = left - moving.x;
    const rightTrim = moving.x + moving.w - right;
    if (leftTrim > 0.5) {
      game.debris.push({
        x: moving.x,
        y: moving.y,
        w: leftTrim,
        color: moving.color,
        vx: -55,
        vy: 30,
        life: 0.9,
      });
    }
    if (rightTrim > 0.5) {
      game.debris.push({
        x: right,
        y: moving.y,
        w: rightTrim,
        color: moving.color,
        vx: 55,
        vy: 30,
        life: 0.9,
      });
    }
    beep(game, "slice");
    beep(game, "drop");
  }

  const placed: PlacedBlock = {
    x: placedX,
    y: moving.y,
    w: placedW,
    color: moving.color,
  };
  game.blocks.push(placed);
  game.score += 1;
  if (game.score > game.highScore) {
    game.highScore = game.score;
    writeHighScore(game.highScore);
  }

  // Keep only recent blocks for drawing; tower is endless.
  if (game.blocks.length > 40) {
    game.blocks.splice(0, game.blocks.length - 40);
  }

  game.targetCameraY = Math.max(0, baseBlock().y - placed.y - 140);
  spawnMoving(game, placed);
}

export function update(game: Game, dt: number): void {
  const step = Math.min(dt, 0.05);
  game.time += step;
  if (game.flash > 0) game.flash = Math.max(0, game.flash - step);
  if (game.perfectFlash > 0) game.perfectFlash = Math.max(0, game.perfectFlash - step);
  if (game.bannerLife > 0) game.bannerLife = Math.max(0, game.bannerLife - step);

  const camLerp = game.reducedMotion ? 1 : Math.min(1, step * 5.5);
  game.cameraY += (game.targetCameraY - game.cameraY) * camLerp;

  for (const piece of game.debris) {
    piece.vy += 420 * step;
    piece.x += piece.vx * step;
    piece.y += piece.vy * step;
    piece.life -= step;
  }
  game.debris = game.debris.filter((piece) => piece.life > 0);

  for (const particle of game.particles) {
    particle.x += particle.vx * step;
    particle.y += particle.vy * step;
    particle.vy += 180 * step;
    particle.life -= step;
  }
  game.particles = game.particles.filter((particle) => particle.life > 0);

  if (game.phase === "start" && game.moving) {
    const span = WORLD_W - MARGIN * 2 - game.moving.w;
    game.moving.x = MARGIN + ((Math.sin(game.time * 1.4) + 1) * 0.5) * Math.max(0, span);
    return;
  }

  if (game.phase !== "play" || !game.moving) return;

  const speed = moveSpeed(game.score);
  game.moving.x += game.moving.dir * speed * step;
  const minX = MARGIN - game.moving.w + 4;
  const maxX = WORLD_W - MARGIN - 4;
  if (game.moving.x <= minX) {
    game.moving.x = minX;
    game.moving.dir = 1;
  } else if (game.moving.x >= maxX) {
    game.moving.x = maxX;
    game.moving.dir = -1;
  }
}

function drawBlock(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  lit: boolean,
): void {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
  if (lit) {
    ctx.fillStyle = "rgba(255,255,255,0.28)";
    ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), 3);
    ctx.fillStyle = "rgba(0,0,0,0.22)";
    ctx.fillRect(Math.round(x), Math.round(y + h - 3), Math.round(w), 3);
    ctx.fillStyle = "rgba(0,0,0,0.18)";
    ctx.fillRect(Math.round(x + w - 3), Math.round(y), 3, Math.round(h));
  }
}

function drawBanner(
  ctx: CanvasRenderingContext2D,
  title: string,
  subtitle: string,
  fontFamily: string,
): void {
  const cx = WORLD_W / 2;
  const cy = WORLD_H * 0.38;
  const size = 14;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `${size}px ${fontFamily}`;
  const titleW = ctx.measureText(title).width;
  ctx.font = `8px ${fontFamily}`;
  const subW = subtitle ? ctx.measureText(subtitle).width : 0;
  const boxW = Math.min(WORLD_W - 16, Math.max(titleW, subW) + 28);
  const boxH = subtitle ? 52 : 34;
  ctx.fillStyle = "rgba(8, 10, 18, 0.88)";
  ctx.fillRect(Math.round(cx - boxW / 2), Math.round(cy - boxH / 2), Math.round(boxW), boxH);
  ctx.strokeStyle = "#ffe66d";
  ctx.lineWidth = 2;
  ctx.strokeRect(
    Math.round(cx - boxW / 2) + 0.5,
    Math.round(cy - boxH / 2) + 0.5,
    Math.round(boxW) - 1,
    boxH - 1,
  );
  ctx.fillStyle = "#ffe66d";
  ctx.font = `${size}px ${fontFamily}`;
  ctx.fillText(title, cx, subtitle ? cy - 10 : cy);
  if (subtitle) {
    ctx.fillStyle = "#d7e0ff";
    ctx.font = `8px ${fontFamily}`;
    ctx.fillText(subtitle, cx, cy + 12);
  }
}

export function draw(ctx: CanvasRenderingContext2D, game: Game, fontFamily: string): void {
  ctx.clearRect(0, 0, WORLD_W, WORLD_H);

  // Night sky
  const sky = ctx.createLinearGradient(0, 0, 0, WORLD_H);
  sky.addColorStop(0, "#0b1020");
  sky.addColorStop(0.55, "#141a32");
  sky.addColorStop(1, "#1c1630");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WORLD_W, WORLD_H);

  // Stars
  ctx.fillStyle = "rgba(255,255,255,0.55)";
  for (let i = 0; i < 28; i++) {
    const sx = (i * 47 + 13) % WORLD_W;
    const sy = (i * 73 + 19) % Math.floor(WORLD_H * 0.55);
    const twinkle =
      game.reducedMotion || game.phase === "paused"
        ? 1
        : 0.45 + ((Math.sin(game.time * 3 + i) + 1) * 0.5) * 0.55;
    ctx.globalAlpha = twinkle;
    ctx.fillRect(sx, sy, 1, 1);
  }
  ctx.globalAlpha = 1;

  const cam = game.cameraY;

  // Soft ground glow under tower
  ctx.fillStyle = "rgba(78, 205, 196, 0.08)";
  ctx.fillRect(0, WORLD_H - 48 + cam * 0.15, WORLD_W, 48);

  for (const block of game.blocks) {
    drawBlock(
      ctx,
      block.x,
      block.y + cam,
      block.w,
      BLOCK_H,
      blockColor(block.color),
      true,
    );
  }

  if (game.moving) {
    const bob =
      game.phase === "start" || game.reducedMotion
        ? 0
        : Math.sin(game.time * 10) * 0.6;
    drawBlock(
      ctx,
      game.moving.x,
      game.moving.y + cam + bob,
      game.moving.w,
      BLOCK_H,
      blockColor(game.moving.color),
      true,
    );
    // Shadow guide on previous top
    const top = game.blocks[game.blocks.length - 1];
    if (top && game.phase === "play") {
      ctx.fillStyle = "rgba(255,255,255,0.08)";
      ctx.fillRect(
        Math.round(game.moving.x),
        Math.round(top.y + cam),
        Math.round(game.moving.w),
        2,
      );
    }
  }

  for (const piece of game.debris) {
    ctx.globalAlpha = Math.max(0, Math.min(1, piece.life));
    drawBlock(
      ctx,
      piece.x,
      piece.y + cam,
      piece.w,
      BLOCK_H,
      blockColor(piece.color),
      false,
    );
  }
  ctx.globalAlpha = 1;

  for (const particle of game.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, particle.life * 2));
    ctx.fillStyle = particle.color;
    ctx.fillRect(Math.round(particle.x), Math.round(particle.y + cam), 2, 2);
  }
  ctx.globalAlpha = 1;

  if (game.perfectFlash > 0) {
    ctx.fillStyle = `rgba(255, 230, 109, ${game.perfectFlash * 0.25})`;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  }

  if (game.flash > 0) {
    ctx.fillStyle = `rgba(255, 70, 70, ${game.flash * 0.4})`;
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  }

  if (game.bannerLife > 0 && game.banner) {
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `10px ${fontFamily}`;
    ctx.fillStyle = `rgba(255, 230, 109, ${Math.min(1, game.bannerLife * 2)})`;
    ctx.fillText(game.banner, WORLD_W / 2, 56);
  }

  if (game.phase === "paused") {
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
    ctx.fillRect(0, 0, WORLD_W, WORLD_H);
  }

  if (game.phase === "start") {
    drawBanner(ctx, "STACK", "SPACE / TAP TO DROP", fontFamily);
  } else if (game.phase === "paused") {
    drawBanner(ctx, "PAUSED", "P OR ESC TO RESUME", fontFamily);
  } else if (game.phase === "over") {
    drawBanner(
      ctx,
      "GAME OVER",
      `HEIGHT ${game.score} · TAP TO RETRY`,
      fontFamily,
    );
  }
}
