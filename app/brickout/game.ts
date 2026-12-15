export type Phase = "start" | "play" | "paused" | "over";

export type Brick = {
  x: number;
  y: number;
  w: number;
  h: number;
  color: string;
  points: number;
  alive: boolean;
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
  paddleX: number;
  paddleW: number;
  paddleH: number;
  paddleSpeed: number;
  ballX: number;
  ballY: number;
  ballVX: number;
  ballVY: number;
  ballR: number;
  ballStuck: boolean;
  bricks: Brick[];
  particles: Particle[];
  score: number;
  highScore: number;
  lives: number;
  phase: Phase;
  phaseBeforePause: Phase;
  time: number;
  spawnAccum: number;
  spawnInterval: number;
  pushAmount: number;
  inputLeft: boolean;
  inputRight: boolean;
  pointerTarget: number | null;
  flash: number;
  reducedMotion: boolean;
  bricksCleared: number;
};

export const HIGH_SCORE_KEY = "brickout-high-score";

export const FIELD_W = 320;
export const FIELD_H = 420;

const PADDLE_Y = FIELD_H - 28;
const PADDLE_LINE = PADDLE_Y - 4;
const BRICK_COLS = 10;
const BRICK_ROWS_START = 4;
const BRICK_GAP = 2;
const BRICK_TOP = 28;
const BRICK_H = 12;
const WALL = 8;

const PALETTE = ["#ff4d6d", "#ff9f1c", "#ffe66d", "#2ec4b6", "#5c7cfa", "#c77dff"] as const;
const POINTS = [50, 40, 30, 20, 15, 10] as const;

function readHighScore() {
  if (typeof window === "undefined") return 0;
  try {
    const raw = window.localStorage.getItem(HIGH_SCORE_KEY);
    const value = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

function writeHighScore(score: number) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(HIGH_SCORE_KEY, String(score));
  } catch {
    // Ignore quota / private-mode failures.
  }
}

function brickWidth() {
  const inner = FIELD_W - WALL * 2;
  return (inner - BRICK_GAP * (BRICK_COLS - 1)) / BRICK_COLS;
}

function makeRow(y: number, colorIndex: number): Brick[] {
  const w = brickWidth();
  const color = PALETTE[colorIndex % PALETTE.length];
  const points = POINTS[colorIndex % POINTS.length];
  const row: Brick[] = [];
  for (let c = 0; c < BRICK_COLS; c++) {
    row.push({
      x: WALL + c * (w + BRICK_GAP),
      y,
      w,
      h: BRICK_H,
      color,
      points,
      alive: true,
    });
  }
  return row;
}

function spawnInitialBricks(): Brick[] {
  const bricks: Brick[] = [];
  for (let r = 0; r < BRICK_ROWS_START; r++) {
    bricks.push(...makeRow(BRICK_TOP + r * (BRICK_H + BRICK_GAP), r));
  }
  return bricks;
}

function resetBall(game: Game) {
  game.ballX = game.paddleX + game.paddleW / 2;
  game.ballY = PADDLE_Y - game.ballR - 1;
  game.ballVX = 0;
  game.ballVY = 0;
  game.ballStuck = true;
}

function launchBall(game: Game) {
  if (!game.ballStuck) return;
  const angle = (-Math.PI / 2) + (Math.random() * 0.7 - 0.35);
  const speed = ballSpeed(game);
  game.ballVX = Math.cos(angle) * speed;
  game.ballVY = Math.sin(angle) * speed;
  if (game.ballVY > -40) game.ballVY = -speed * 0.85;
  game.ballStuck = false;
}

function ballSpeed(game: Game) {
  const ramp = Math.min(90, game.bricksCleared * 1.15 + game.time * 1.8);
  return 165 + ramp;
}

function spawnIntervalFor(game: Game) {
  const ramp = Math.min(3.2, game.bricksCleared * 0.035 + game.time * 0.02);
  return Math.max(2.4, 5.5 - ramp);
}

function pushSpeed(game: Game) {
  return Math.min(22, 10 + game.bricksCleared * 0.08 + game.time * 0.12);
}

function bustBrick(game: Game, brick: Brick) {
  brick.alive = false;
  game.score += brick.points;
  game.bricksCleared += 1;
  if (game.score > game.highScore) {
    game.highScore = game.score;
    writeHighScore(game.highScore);
  }
  if (!game.reducedMotion) {
    for (let i = 0; i < 6; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 40 + Math.random() * 80;
      game.particles.push({
        x: brick.x + brick.w / 2,
        y: brick.y + brick.h / 2,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        life: 0.25 + Math.random() * 0.25,
        color: brick.color,
      });
    }
  }
}

function bricksReachPaddle(game: Game) {
  for (const brick of game.bricks) {
    if (brick.alive && brick.y + brick.h >= PADDLE_LINE) return true;
  }
  return false;
}

function endGame(game: Game) {
  game.phase = "over";
  game.flash = game.reducedMotion ? 0 : 0.5;
  if (game.score > game.highScore) {
    game.highScore = game.score;
    writeHighScore(game.highScore);
  }
}

function loseLife(game: Game) {
  game.lives -= 1;
  game.flash = game.reducedMotion ? 0 : 0.28;
  if (game.lives <= 0) {
    endGame(game);
    return;
  }
  resetBall(game);
}

function collideBallBrick(game: Game, brick: Brick) {
  const closestX = Math.max(brick.x, Math.min(game.ballX, brick.x + brick.w));
  const closestY = Math.max(brick.y, Math.min(game.ballY, brick.y + brick.h));
  const dx = game.ballX - closestX;
  const dy = game.ballY - closestY;
  if (dx * dx + dy * dy > game.ballR * game.ballR) return false;

  const overlapL = game.ballX + game.ballR - brick.x;
  const overlapR = brick.x + brick.w - (game.ballX - game.ballR);
  const overlapT = game.ballY + game.ballR - brick.y;
  const overlapB = brick.y + brick.h - (game.ballY - game.ballR);
  const minX = Math.min(overlapL, overlapR);
  const minY = Math.min(overlapT, overlapB);

  if (minX < minY) {
    game.ballVX *= -1;
    if (overlapL < overlapR) game.ballX = brick.x - game.ballR - 0.01;
    else game.ballX = brick.x + brick.w + game.ballR + 0.01;
  } else {
    game.ballVY *= -1;
    if (overlapT < overlapB) game.ballY = brick.y - game.ballR - 0.01;
    else game.ballY = brick.y + brick.h + game.ballR + 0.01;
  }
  return true;
}

function pushRows(game: Game) {
  const amount = game.pushAmount;
  for (const brick of game.bricks) {
    if (brick.alive) brick.y += amount;
  }
  const colorIndex = Math.floor(game.time * 0.35 + game.bricksCleared * 0.1);
  game.bricks.push(...makeRow(BRICK_TOP - BRICK_H, colorIndex));
  game.bricks = game.bricks.filter((b) => b.alive && b.y < FIELD_H);
  if (bricksReachPaddle(game)) endGame(game);
}

export function createGame(reducedMotion = false): Game {
  const paddleW = 56;
  const game: Game = {
    width: FIELD_W,
    height: FIELD_H,
    paddleX: (FIELD_W - paddleW) / 2,
    paddleW,
    paddleH: 8,
    paddleSpeed: 260,
    ballX: FIELD_W / 2,
    ballY: PADDLE_Y - 10,
    ballVX: 0,
    ballVY: 0,
    ballR: 4,
    ballStuck: true,
    bricks: spawnInitialBricks(),
    particles: [],
    score: 0,
    highScore: readHighScore(),
    lives: 3,
    phase: "start",
    phaseBeforePause: "start",
    time: 0,
    spawnAccum: 0,
    spawnInterval: 5.5,
    pushAmount: 14,
    inputLeft: false,
    inputRight: false,
    pointerTarget: null,
    flash: 0,
    reducedMotion,
    bricksCleared: 0,
  };
  resetBall(game);
  return game;
}

export function syncHighScore(game: Game) {
  game.highScore = Math.max(game.highScore, readHighScore());
}

export function setReducedMotion(game: Game, value: boolean) {
  game.reducedMotion = value;
}

export function beginGame(game: Game) {
  if (game.phase !== "start" && game.phase !== "over") return;
  const next = createGame(game.reducedMotion);
  next.highScore = Math.max(game.highScore, readHighScore());
  next.phase = "play";
  Object.assign(game, next);
}

export function togglePause(game: Game) {
  if (game.phase === "play") {
    game.phaseBeforePause = "play";
    game.phase = "paused";
    return;
  }
  if (game.phase === "paused") {
    game.phase = "play";
  }
}

export function pauseForVisibility(game: Game) {
  if (game.phase === "play") {
    game.phaseBeforePause = "play";
    game.phase = "paused";
  }
}

export function setMove(game: Game, dir: "left" | "right", pressed: boolean) {
  if (dir === "left") game.inputLeft = pressed;
  else game.inputRight = pressed;
}

export function setPointerTarget(game: Game, x: number | null) {
  game.pointerTarget = x;
}

export function tryLaunch(game: Game) {
  if (game.phase === "play" && game.ballStuck) launchBall(game);
}

function movePaddle(game: Game, dt: number) {
  let vx = 0;
  if (game.inputLeft) vx -= 1;
  if (game.inputRight) vx += 1;
  if (vx !== 0) {
    game.paddleX += vx * game.paddleSpeed * dt;
    game.pointerTarget = null;
  } else if (game.pointerTarget !== null) {
    const target = game.pointerTarget - game.paddleW / 2;
    const dx = target - game.paddleX;
    const maxStep = game.paddleSpeed * 1.35 * dt;
    if (Math.abs(dx) <= maxStep) game.paddleX = target;
    else game.paddleX += Math.sign(dx) * maxStep;
  }
  game.paddleX = Math.max(WALL, Math.min(FIELD_W - WALL - game.paddleW, game.paddleX));
  if (game.ballStuck) {
    game.ballX = game.paddleX + game.paddleW / 2;
    game.ballY = PADDLE_Y - game.ballR - 1;
  }
}

function updateParticles(game: Game, dt: number) {
  for (const p of game.particles) {
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 180 * dt;
  }
  game.particles = game.particles.filter((p) => p.life > 0);
}

function updateBall(game: Game, dt: number) {
  if (game.ballStuck) return;

  game.ballX += game.ballVX * dt;
  game.ballY += game.ballVY * dt;

  if (game.ballX - game.ballR <= WALL) {
    game.ballX = WALL + game.ballR;
    game.ballVX = Math.abs(game.ballVX);
  } else if (game.ballX + game.ballR >= FIELD_W - WALL) {
    game.ballX = FIELD_W - WALL - game.ballR;
    game.ballVX = -Math.abs(game.ballVX);
  }

  if (game.ballY - game.ballR <= WALL) {
    game.ballY = WALL + game.ballR;
    game.ballVY = Math.abs(game.ballVY);
  }

  // Paddle
  const paddleTop = PADDLE_Y;
  if (
    game.ballVY > 0 &&
    game.ballY + game.ballR >= paddleTop &&
    game.ballY + game.ballR <= paddleTop + game.paddleH + 6 &&
    game.ballX >= game.paddleX - 2 &&
    game.ballX <= game.paddleX + game.paddleW + 2
  ) {
    const hit = (game.ballX - (game.paddleX + game.paddleW / 2)) / (game.paddleW / 2);
    const clamped = Math.max(-1, Math.min(1, hit));
    const angle = (-Math.PI / 2) + clamped * 1.05;
    const speed = Math.max(ballSpeed(game), Math.hypot(game.ballVX, game.ballVY) * 1.01);
    game.ballVX = Math.cos(angle) * speed;
    game.ballVY = Math.sin(angle) * speed;
    if (game.ballVY > -50) game.ballVY = -speed * 0.8;
    game.ballY = paddleTop - game.ballR - 0.01;
  }

  // Bricks (iterate reverse so newly spawned rows aren't missed oddly)
  for (let i = game.bricks.length - 1; i >= 0; i--) {
    const brick = game.bricks[i];
    if (!brick.alive) continue;
    if (collideBallBrick(game, brick)) {
      bustBrick(game, brick);
      break;
    }
  }

  if (game.ballY - game.ballR > FIELD_H) {
    loseLife(game);
  }

  // Keep speed roughly on curve
  const target = ballSpeed(game);
  const current = Math.hypot(game.ballVX, game.ballVY);
  if (current > 1) {
    const scale = target / current;
    game.ballVX *= scale;
    game.ballVY *= scale;
  }
}

export function update(game: Game, dt: number) {
  const step = Math.min(dt, 0.05);
  if (game.flash > 0) game.flash = Math.max(0, game.flash - step);
  updateParticles(game, step);

  if (game.phase !== "play") return;

  game.time += step;
  game.spawnInterval = spawnIntervalFor(game);
  game.pushAmount = pushSpeed(game);

  movePaddle(game, step);
  updateBall(game, step);

  game.spawnAccum += step;
  if (game.spawnAccum >= game.spawnInterval) {
    game.spawnAccum -= game.spawnInterval;
    pushRows(game);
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

function drawBanner(
  ctx: CanvasRenderingContext2D,
  title: string,
  subtitle: string,
  cx: number,
  cy: number,
  width: number,
  fontFamily: string,
  accent: string,
) {
  const size = Math.max(11, Math.min(22, width * 0.055));
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `${size}px ${fontFamily}`;
  const titleW = ctx.measureText(title).width;
  ctx.font = `${Math.max(7, size * 0.4)}px ${fontFamily}`;
  const subW = subtitle ? ctx.measureText(subtitle).width : 0;
  const boxW = Math.min(width * 0.92, Math.max(titleW, subW) + size * 1.5);
  const boxH = subtitle ? size * 2.5 : size * 1.55;
  ctx.fillStyle = "rgba(0, 0, 0, 0.86)";
  roundRect(ctx, cx - boxW / 2, cy - boxH / 2, boxW, boxH, 3);
  ctx.fill();
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = accent;
  ctx.font = `${size}px ${fontFamily}`;
  ctx.fillText(title, cx, subtitle ? cy - size * 0.42 : cy);
  if (subtitle) {
    ctx.fillStyle = "#f4efe6";
    ctx.font = `${Math.max(7, size * 0.4)}px ${fontFamily}`;
    ctx.fillText(subtitle, cx, cy + size * 0.55);
  }
}

export function draw(
  ctx: CanvasRenderingContext2D,
  game: Game,
  width: number,
  height: number,
  fontFamily: string,
) {
  const accent = "#ff9f1c";
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#0a0a12";
  ctx.fillRect(0, 0, width, height);

  const scale = Math.min(width / FIELD_W, height / FIELD_H);
  const ox = (width - FIELD_W * scale) / 2;
  const oy = (height - FIELD_H * scale) / 2;

  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(scale, scale);

  // Playfield
  ctx.fillStyle = "#12121c";
  ctx.fillRect(0, 0, FIELD_W, FIELD_H);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, FIELD_W - 2, FIELD_H - 2);

  // Side walls hint
  ctx.fillStyle = "#1c1c2a";
  ctx.fillRect(0, 0, WALL, FIELD_H);
  ctx.fillRect(FIELD_W - WALL, 0, WALL, FIELD_H);
  ctx.fillRect(0, 0, FIELD_W, WALL);

  // Danger line above paddle
  ctx.strokeStyle = "rgba(255, 77, 109, 0.35)";
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.moveTo(WALL, PADDLE_LINE);
  ctx.lineTo(FIELD_W - WALL, PADDLE_LINE);
  ctx.stroke();
  ctx.setLineDash([]);

  for (const brick of game.bricks) {
    if (!brick.alive) continue;
    ctx.fillStyle = brick.color;
    ctx.fillRect(brick.x, brick.y, brick.w, brick.h);
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    ctx.fillRect(brick.x, brick.y, brick.w, 2);
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    ctx.fillRect(brick.x, brick.y + brick.h - 2, brick.w, 2);
  }

  // Paddle
  ctx.fillStyle = accent;
  ctx.fillRect(game.paddleX, PADDLE_Y, game.paddleW, game.paddleH);
  ctx.fillStyle = "#ffe0a8";
  ctx.fillRect(game.paddleX, PADDLE_Y, game.paddleW, 2);

  // Ball
  ctx.fillStyle = "#f4efe6";
  ctx.beginPath();
  ctx.arc(game.ballX, game.ballY, game.ballR, 0, Math.PI * 2);
  ctx.fill();
  if (game.ballStuck && game.phase === "play") {
    ctx.fillStyle = "rgba(244, 239, 230, 0.45)";
    ctx.fillRect(game.ballX - 1, game.ballY - game.ballR - 10, 2, 8);
  }

  for (const p of game.particles) {
    ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 3));
    ctx.fillStyle = p.color;
    ctx.fillRect(p.x - 1.5, p.y - 1.5, 3, 3);
  }
  ctx.globalAlpha = 1;

  // Lives icons (small balls)
  for (let i = 0; i < game.lives; i++) {
    ctx.fillStyle = "#f4efe6";
    ctx.beginPath();
    ctx.arc(WALL + 10 + i * 12, FIELD_H - 10, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();

  if (game.flash > 0) {
    ctx.fillStyle = `rgba(255, 60, 90, ${game.flash * 0.35})`;
    ctx.fillRect(0, 0, width, height);
  }

  if (game.phase === "paused") {
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
    ctx.fillRect(0, 0, width, height);
  }

  const cx = width / 2;
  const cy = height / 2;
  if (game.phase === "start") {
    drawBanner(ctx, "BRICKOUT", "ENTER / TAP TO START", cx, cy, width, fontFamily, accent);
  } else if (game.phase === "paused") {
    drawBanner(ctx, "PAUSED", "P OR ESC TO RESUME", cx, cy, width, fontFamily, accent);
  } else if (game.phase === "over") {
    drawBanner(ctx, "GAME OVER", "ENTER / TAP TO RETRY", cx, cy, width, fontFamily, accent);
  }
}
