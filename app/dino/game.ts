export type Phase = "start" | "play" | "paused" | "over";

export type ObstacleKind = "cactus-s" | "cactus-m" | "cactus-l" | "cactus-cluster" | "bird";

export type Obstacle = {
  kind: ObstacleKind;
  x: number;
  y: number;
  w: number;
  h: number;
  wing: number;
};

export type Cloud = {
  x: number;
  y: number;
  scale: number;
};

export type Game = {
  width: number;
  height: number;
  groundY: number;
  phase: Phase;
  score: number;
  highScore: number;
  distance: number;
  speed: number;
  time: number;
  blink: number;
  dinoX: number;
  dinoY: number;
  dinoVy: number;
  dinoW: number;
  dinoH: number;
  ducking: boolean;
  grounded: boolean;
  jumpQueued: boolean;
  duckHeld: boolean;
  runFrame: number;
  frameTimer: number;
  spawnIn: number;
  obstacles: Obstacle[];
  clouds: Cloud[];
  groundOffset: number;
  night: boolean;
  reducedMotion: boolean;
  flash: number;
};

export const HIGH_SCORE_KEY = "inithin-dino-highscore";

const BASE_SPEED = 280;
const MAX_SPEED = 720;
const GRAVITY = 2400;
const JUMP_V = -780;
const WORLD_W = 800;
const WORLD_H = 240;

const DINO_STAND_W = 44;
const DINO_STAND_H = 47;
const DINO_DUCK_W = 59;
const DINO_DUCK_H = 28;

type ObstacleSpec = {
  kind: ObstacleKind;
  w: number;
  h: number;
  yFromGround: number;
};

const SPECS: Record<ObstacleKind, ObstacleSpec> = {
  "cactus-s": { kind: "cactus-s", w: 17, h: 35, yFromGround: 0 },
  "cactus-m": { kind: "cactus-m", w: 25, h: 50, yFromGround: 0 },
  "cactus-l": { kind: "cactus-l", w: 35, h: 55, yFromGround: 0 },
  "cactus-cluster": { kind: "cactus-cluster", w: 55, h: 48, yFromGround: 0 },
  bird: { kind: "bird", w: 46, h: 34, yFromGround: 0 },
};

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

export function loadHighScore(): number {
  if (typeof window === "undefined") return 0;
  try {
    const raw = window.localStorage.getItem(HIGH_SCORE_KEY);
    const n = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

export function saveHighScore(score: number) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(HIGH_SCORE_KEY, String(Math.floor(score)));
  } catch {
    // ignore quota / private mode
  }
}

export function createGame(highScore = 0): Game {
  const groundY = WORLD_H - 28;
  return {
    width: WORLD_W,
    height: WORLD_H,
    groundY,
    phase: "start",
    score: 0,
    highScore,
    distance: 0,
    speed: BASE_SPEED,
    time: 0,
    blink: 0,
    dinoX: 56,
    dinoY: groundY - DINO_STAND_H,
    dinoVy: 0,
    dinoW: DINO_STAND_W,
    dinoH: DINO_STAND_H,
    ducking: false,
    grounded: true,
    jumpQueued: false,
    duckHeld: false,
    runFrame: 0,
    frameTimer: 0,
    spawnIn: 1.2,
    obstacles: [],
    clouds: [
      { x: 180, y: 42, scale: 1 },
      { x: 420, y: 28, scale: 0.8 },
      { x: 680, y: 56, scale: 1.1 },
    ],
    groundOffset: 0,
    night: false,
    reducedMotion: false,
    flash: 0,
  };
}

export function resetRun(game: Game) {
  game.phase = "play";
  game.score = 0;
  game.distance = 0;
  game.speed = BASE_SPEED;
  game.time = 0;
  game.blink = 0;
  game.dinoX = 56;
  game.dinoY = game.groundY - DINO_STAND_H;
  game.dinoVy = 0;
  game.dinoW = DINO_STAND_W;
  game.dinoH = DINO_STAND_H;
  game.ducking = false;
  game.grounded = true;
  game.jumpQueued = false;
  game.runFrame = 0;
  game.frameTimer = 0;
  game.spawnIn = 1.1;
  game.obstacles = [];
  game.groundOffset = 0;
  game.night = false;
  game.flash = 0;
  applyDuck(game, game.duckHeld);
}

export function setJump(game: Game) {
  if (game.phase === "start" || game.phase === "over") {
    resetRun(game);
    game.jumpQueued = true;
    return;
  }
  if (game.phase === "paused") return;
  if (game.phase !== "play") return;
  game.jumpQueued = true;
  game.ducking = false;
  applyDuck(game, false);
}

export function setDuck(game: Game, held: boolean) {
  game.duckHeld = held;
  if (game.phase !== "play") return;
  if (held && game.grounded) {
    game.jumpQueued = false;
    applyDuck(game, true);
  } else if (!held) {
    applyDuck(game, false);
  }
}

export function togglePause(game: Game) {
  if (game.phase === "play") {
    game.phase = "paused";
    return;
  }
  if (game.phase === "paused") game.phase = "play";
}

export function pauseForHidden(game: Game) {
  if (game.phase === "play") game.phase = "paused";
}

function applyDuck(game: Game, ducking: boolean) {
  if (!game.grounded) {
    game.ducking = false;
    game.dinoW = DINO_STAND_W;
    game.dinoH = DINO_STAND_H;
    return;
  }
  const wasDuck = game.ducking;
  game.ducking = ducking;
  if (ducking) {
    game.dinoW = DINO_DUCK_W;
    game.dinoH = DINO_DUCK_H;
    game.dinoY = game.groundY - DINO_DUCK_H;
  } else {
    game.dinoW = DINO_STAND_W;
    game.dinoH = DINO_STAND_H;
    if (wasDuck) game.dinoY = game.groundY - DINO_STAND_H;
  }
}

function pickObstacle(score: number): ObstacleKind {
  const birds = score > 120;
  const roll = Math.random();
  if (birds && roll < 0.24) return "bird";
  if (roll < 0.32) return "cactus-s";
  if (roll < 0.58) return "cactus-m";
  if (roll < 0.8) return "cactus-l";
  return "cactus-cluster";
}

function birdAltitude(groundY: number): number {
  const roll = Math.random();
  if (roll < 0.34) return groundY - 42;
  if (roll < 0.67) return groundY - 72;
  return groundY - 108;
}

function spawnObstacle(game: Game) {
  const kind = pickObstacle(game.score);
  const spec = SPECS[kind];
  const h = spec.h;
  const w = spec.w;
  const y =
    kind === "bird" ? birdAltitude(game.groundY) - h : game.groundY - h;
  game.obstacles.push({
    kind,
    x: game.width + 8,
    y,
    w,
    h,
    wing: 0,
  });
  const gap = clamp(1.35 - game.speed / 900, 0.55, 1.45);
  game.spawnIn = gap + Math.random() * 0.55;
}

function hitboxes(game: Game) {
  const padX = 8;
  const padY = game.ducking ? 2 : 6;
  return {
    x: game.dinoX + padX,
    y: game.dinoY + padY,
    w: game.dinoW - padX * 2,
    h: game.dinoH - padY - 2,
  };
}

function overlaps(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number,
) {
  return ax < bx + bw && ax + aw > bx && ay < by + bh && ay + ah > by;
}

function collide(game: Game) {
  const a = hitboxes(game);
  for (const o of game.obstacles) {
    const pad = o.kind === "bird" ? 6 : 4;
    if (
      overlaps(
        a.x,
        a.y,
        a.w,
        a.h,
        o.x + pad,
        o.y + pad,
        o.w - pad * 2,
        o.h - pad,
      )
    ) {
      game.phase = "over";
      game.flash = 0.35;
      if (game.score > game.highScore) {
        game.highScore = Math.floor(game.score);
        saveHighScore(game.highScore);
      }
      return;
    }
  }
}

export function update(game: Game, dt: number) {
  const step = Math.min(dt, 0.05);
  game.time += step;
  game.blink += step;
  if (game.flash > 0) game.flash = Math.max(0, game.flash - step);

  if (game.phase === "start" || game.phase === "over" || game.phase === "paused") {
    if (!game.reducedMotion) {
      game.frameTimer += step;
      if (game.frameTimer > 0.14) {
        game.frameTimer = 0;
        game.runFrame = (game.runFrame + 1) % 2;
      }
    }
    return;
  }

  if (game.jumpQueued && game.grounded) {
    game.dinoVy = JUMP_V;
    game.grounded = false;
    game.ducking = false;
    game.dinoW = DINO_STAND_W;
    game.dinoH = DINO_STAND_H;
    game.jumpQueued = false;
  } else {
    game.jumpQueued = false;
  }

  if (!game.grounded) {
    game.dinoVy += GRAVITY * step;
    game.dinoY += game.dinoVy * step;
    const floor = game.groundY - game.dinoH;
    if (game.dinoY >= floor) {
      game.dinoY = floor;
      game.dinoVy = 0;
      game.grounded = true;
      applyDuck(game, game.duckHeld);
    }
  } else if (game.duckHeld) {
    applyDuck(game, true);
  }

  game.speed = clamp(BASE_SPEED + game.distance * 0.045, BASE_SPEED, MAX_SPEED);
  const move = game.speed * step;
  game.distance += move * 0.08;
  game.score = Math.floor(game.distance);
  game.groundOffset = (game.groundOffset + move) % 24;
  game.night = Math.floor(game.score / 700) % 2 === 1;

  for (const cloud of game.clouds) {
    cloud.x -= move * 0.22;
    if (cloud.x < -80) {
      cloud.x = game.width + 40 + Math.random() * 120;
      cloud.y = 20 + Math.random() * 50;
      cloud.scale = 0.7 + Math.random() * 0.5;
    }
  }

  game.spawnIn -= step;
  if (game.spawnIn <= 0) spawnObstacle(game);

  for (const o of game.obstacles) {
    o.x -= move;
    if (o.kind === "bird") {
      o.wing += step * 8;
    }
  }
  game.obstacles = game.obstacles.filter((o) => o.x + o.w > -40);

  if (!game.reducedMotion) {
    game.frameTimer += step;
    const cadence = clamp(0.12 - (game.speed - BASE_SPEED) / 5000, 0.06, 0.12);
    if (game.grounded && game.frameTimer > cadence) {
      game.frameTimer = 0;
      game.runFrame = (game.runFrame + 1) % 2;
    }
  }

  collide(game);
}

function ink(night: boolean) {
  return night ? "#f1f1f1" : "#535353";
}

function paper(night: boolean) {
  return night ? "#1c1c1c" : "#f7f7f7";
}

function fillPixel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function drawCloud(
  ctx: CanvasRenderingContext2D,
  cloud: Cloud,
  color: string,
) {
  const s = cloud.scale;
  const x = cloud.x;
  const y = cloud.y;
  fillPixel(ctx, x, y + 8 * s, 46 * s, 10 * s, color);
  fillPixel(ctx, x + 10 * s, y, 28 * s, 12 * s, color);
  fillPixel(ctx, x + 30 * s, y + 4 * s, 18 * s, 10 * s, color);
}

function drawGround(
  ctx: CanvasRenderingContext2D,
  game: Game,
  color: string,
) {
  const y = game.groundY;
  fillPixel(ctx, 0, y, game.width, 2, color);
  for (let x = -game.groundOffset; x < game.width; x += 24) {
    const bump = ((Math.floor(x / 24) * 7) % 5) - 2;
    fillPixel(ctx, x + 4, y + 6 + bump, 3, 2, color);
    fillPixel(ctx, x + 14, y + 9 - bump, 2, 2, color);
  }
}

function drawDino(ctx: CanvasRenderingContext2D, game: Game, color: string) {
  const x = game.dinoX;
  const y = game.dinoY;
  const blink = Math.floor(game.blink * 4) % 16 === 0;

  if (game.ducking && game.grounded) {
    fillPixel(ctx, x + 10, y + 8, 42, 14, color);
    fillPixel(ctx, x + 44, y + 2, 14, 14, color);
    fillPixel(ctx, x + 50, y + 6, 8, 4, paper(game.night));
    if (!blink) fillPixel(ctx, x + 54, y + 6, 3, 3, color);
    fillPixel(ctx, x + 2, y + 14, 12, 8, color);
    const leg = game.runFrame === 0;
    fillPixel(ctx, x + 18, y + 22, 8, 6, color);
    fillPixel(ctx, x + (leg ? 34 : 30), y + 22, 8, 6, color);
    return;
  }

  // body
  fillPixel(ctx, x + 8, y + 14, 22, 22, color);
  // tail
  fillPixel(ctx, x, y + 20, 10, 8, color);
  fillPixel(ctx, x - 2, y + 16, 6, 6, color);
  // head
  fillPixel(ctx, x + 22, y + 2, 20, 18, color);
  fillPixel(ctx, x + 30, y, 12, 4, color);
  fillPixel(ctx, x + 34, y + 8, 8, 4, paper(game.night));
  if (!blink) fillPixel(ctx, x + 36, y + 8, 3, 3, color);
  fillPixel(ctx, x + 28, y + 16, 10, 4, color);
  // arm
  fillPixel(ctx, x + 18, y + 24, 8, 3, color);
  fillPixel(ctx, x + 24, y + 26, 4, 4, color);

  if (!game.grounded) {
    fillPixel(ctx, x + 12, y + 36, 8, 10, color);
    fillPixel(ctx, x + 24, y + 36, 8, 10, color);
  } else if (game.phase === "over") {
    fillPixel(ctx, x + 12, y + 36, 8, 11, color);
    fillPixel(ctx, x + 24, y + 36, 8, 11, color);
  } else if (game.runFrame === 0) {
    fillPixel(ctx, x + 12, y + 36, 8, 11, color);
    fillPixel(ctx, x + 26, y + 36, 8, 6, color);
  } else {
    fillPixel(ctx, x + 10, y + 36, 8, 6, color);
    fillPixel(ctx, x + 24, y + 36, 8, 11, color);
  }
}

function drawCactus(
  ctx: CanvasRenderingContext2D,
  o: Obstacle,
  color: string,
) {
  const x = o.x;
  const y = o.y;
  if (o.kind === "cactus-s") {
    fillPixel(ctx, x + 6, y, 6, o.h, color);
    fillPixel(ctx, x, y + 10, 6, 6, color);
    fillPixel(ctx, x, y + 10, 4, 14, color);
    fillPixel(ctx, x + 12, y + 16, 5, 5, color);
    fillPixel(ctx, x + 13, y + 8, 4, 12, color);
    return;
  }
  if (o.kind === "cactus-m") {
    fillPixel(ctx, x + 10, y, 8, o.h, color);
    fillPixel(ctx, x, y + 14, 10, 7, color);
    fillPixel(ctx, x, y + 6, 6, 18, color);
    fillPixel(ctx, x + 18, y + 20, 7, 6, color);
    fillPixel(ctx, x + 19, y + 10, 6, 16, color);
    return;
  }
  if (o.kind === "cactus-l") {
    fillPixel(ctx, x + 14, y, 10, o.h, color);
    fillPixel(ctx, x, y + 18, 14, 8, color);
    fillPixel(ctx, x, y + 8, 8, 22, color);
    fillPixel(ctx, x + 24, y + 24, 10, 8, color);
    fillPixel(ctx, x + 26, y + 12, 8, 20, color);
    return;
  }
  // cluster
  fillPixel(ctx, x + 8, y + 8, 8, o.h - 8, color);
  fillPixel(ctx, x + 2, y + 18, 6, 6, color);
  fillPixel(ctx, x + 2, y + 12, 5, 14, color);
  fillPixel(ctx, x + 24, y, 10, o.h, color);
  fillPixel(ctx, x + 18, y + 14, 8, 7, color);
  fillPixel(ctx, x + 16, y + 8, 6, 16, color);
  fillPixel(ctx, x + 34, y + 16, 8, 6, color);
  fillPixel(ctx, x + 36, y + 8, 6, 16, color);
  fillPixel(ctx, x + 42, y + 12, 8, o.h - 12, color);
}

function drawBird(ctx: CanvasRenderingContext2D, o: Obstacle, color: string) {
  const flap = Math.floor(o.wing) % 2 === 0;
  const x = o.x;
  const y = o.y;
  fillPixel(ctx, x + 14, y + 14, 22, 10, color);
  fillPixel(ctx, x + 32, y + 16, 12, 6, color);
  fillPixel(ctx, x + 40, y + 18, 6, 4, color);
  if (flap) {
    fillPixel(ctx, x + 18, y + 2, 8, 14, color);
    fillPixel(ctx, x + 10, y + 8, 10, 6, color);
  } else {
    fillPixel(ctx, x + 18, y + 18, 8, 14, color);
    fillPixel(ctx, x + 10, y + 20, 10, 6, color);
  }
}

function drawHud(
  ctx: CanvasRenderingContext2D,
  game: Game,
  fontFamily: string,
  color: string,
) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.textAlign = "right";
  ctx.textBaseline = "top";
  ctx.font = `10px ${fontFamily}`;
  const score = String(Math.floor(game.score)).padStart(5, "0");
  const hi = String(Math.floor(game.highScore)).padStart(5, "0");
  ctx.fillText(`HI ${hi}  ${score}`, game.width - 16, 12);
  ctx.restore();
}

function drawBanner(
  ctx: CanvasRenderingContext2D,
  game: Game,
  title: string,
  sub: string,
  fontFamily: string,
  color: string,
) {
  ctx.save();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = color;
  ctx.font = `16px ${fontFamily}`;
  ctx.fillText(title, game.width / 2, game.height / 2 - 18);
  ctx.font = `8px ${fontFamily}`;
  ctx.fillText(sub, game.width / 2, game.height / 2 + 10);
  if (game.phase === "over") {
    ctx.fillText(
      `SCORE ${String(Math.floor(game.score)).padStart(5, "0")}`,
      game.width / 2,
      game.height / 2 + 28,
    );
  }
  ctx.restore();
}

export function draw(
  ctx: CanvasRenderingContext2D,
  game: Game,
  viewW: number,
  viewH: number,
  fontFamily: string,
) {
  const scale = Math.min(viewW / game.width, viewH / game.height);
  const drawW = game.width * scale;
  const drawH = game.height * scale;
  const ox = (viewW - drawW) / 2;
  const oy = (viewH - drawH) / 2;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, viewW, viewH);
  ctx.fillStyle = "#0a0a0a";
  ctx.fillRect(0, 0, viewW, viewH);

  ctx.translate(ox, oy);
  ctx.scale(scale, scale);

  const night = game.night;
  const fg = ink(night);
  const bg = paper(night);

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, game.width, game.height);

  if (game.flash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${game.flash})`;
    ctx.fillRect(0, 0, game.width, game.height);
  }

  for (const cloud of game.clouds) drawCloud(ctx, cloud, fg);
  drawGround(ctx, game, fg);

  for (const o of game.obstacles) {
    if (o.kind === "bird") drawBird(ctx, o, fg);
    else drawCactus(ctx, o, fg);
  }

  drawDino(ctx, game, fg);
  drawHud(ctx, game, fontFamily, fg);

  if (game.phase === "start") {
    drawBanner(ctx, game, "CHROME DINO", "PRESS SPACE OR TAP", fontFamily, fg);
  } else if (game.phase === "paused") {
    drawBanner(ctx, game, "PAUSED", "PRESS P OR ESC", fontFamily, fg);
  } else if (game.phase === "over") {
    drawBanner(ctx, game, "GAME OVER", "PRESS SPACE OR TAP", fontFamily, fg);
  }

  ctx.restore();
}
