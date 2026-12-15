export type Phase = "start" | "play" | "paused" | "over";

export type Sfx = "hit" | "wall" | "score" | "die" | "start" | null;

export type Game = {
  /** Logical court width in pixels. */
  width: number;
  /** Logical court height in pixels. */
  height: number;
  paddleW: number;
  paddleH: number;
  ballSize: number;
  playerY: number;
  cpuY: number;
  ballX: number;
  ballY: number;
  ballVX: number;
  ballVY: number;
  ballSpeed: number;
  /** -1 up, 1 down, 0 idle (keyboard / buttons). */
  inputDir: number;
  /** Absolute target for pointer/touch drag; null when unused. */
  pointerTargetY: number | null;
  score: number;
  highScore: number;
  phase: Phase;
  phaseTime: number;
  time: number;
  muted: boolean;
  reducedMotion: boolean;
  /** One-shot SFX flag consumed by the React shell. */
  sfx: Sfx;
  /** Brief flash after a paddle hit (seconds remaining). */
  hitFlash: number;
};

export const HIGH_SCORE_KEY = "inithin-pong-highscore";

const COURT_W = 320;
const COURT_H = 240;
const PADDLE_W = 5;
const PADDLE_H = 36;
const BALL = 5;
const PLAYER_X = 18;
const CPU_X = COURT_W - 18 - PADDLE_W;
const PLAYER_SPEED = 196;
const BASE_BALL_SPEED = 165;
const MAX_BALL_SPEED = 320;
const SPEED_STEP = 9;
const SERVE_DELAY = 0.55;

const canUseStorage =
  typeof window !== "undefined" && typeof window.localStorage !== "undefined";

export function loadHighScore(): number {
  if (!canUseStorage) return 0;
  try {
    const raw = window.localStorage.getItem(HIGH_SCORE_KEY);
    const n = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

function saveHighScore(score: number) {
  if (!canUseStorage) return;
  try {
    window.localStorage.setItem(HIGH_SCORE_KEY, String(score));
  } catch {
    /* ignore quota / private mode */
  }
}

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function paddleMaxY(): number {
  return COURT_H - PADDLE_H;
}

function centerPaddleY(): number {
  return (COURT_H - PADDLE_H) / 2;
}

function serveBall(game: Game, towardPlayer: boolean) {
  const angle = (Math.random() * 0.7 - 0.35) * Math.PI;
  const dir = towardPlayer ? -1 : 1;
  game.ballX = COURT_W / 2 - BALL / 2;
  game.ballY = COURT_H / 2 - BALL / 2;
  game.ballSpeed = BASE_BALL_SPEED;
  game.ballVX = Math.cos(angle) * game.ballSpeed * dir;
  game.ballVY = Math.sin(angle) * game.ballSpeed;
}

export function createGame(reducedMotion = false): Game {
  return {
    width: COURT_W,
    height: COURT_H,
    paddleW: PADDLE_W,
    paddleH: PADDLE_H,
    ballSize: BALL,
    playerY: centerPaddleY(),
    cpuY: centerPaddleY(),
    ballX: COURT_W / 2 - BALL / 2,
    ballY: COURT_H / 2 - BALL / 2,
    ballVX: 0,
    ballVY: 0,
    ballSpeed: BASE_BALL_SPEED,
    inputDir: 0,
    pointerTargetY: null,
    score: 0,
    highScore: loadHighScore(),
    phase: "start",
    phaseTime: 0,
    time: 0,
    muted: true,
    reducedMotion,
    sfx: null,
    hitFlash: 0,
  };
}

export function resetGame(game: Game) {
  const high = Math.max(game.highScore, loadHighScore());
  game.playerY = centerPaddleY();
  game.cpuY = centerPaddleY();
  game.ballX = COURT_W / 2 - BALL / 2;
  game.ballY = COURT_H / 2 - BALL / 2;
  game.ballVX = 0;
  game.ballVY = 0;
  game.ballSpeed = BASE_BALL_SPEED;
  game.inputDir = 0;
  game.pointerTargetY = null;
  game.score = 0;
  game.highScore = high;
  game.phase = "start";
  game.phaseTime = 0;
  game.time = 0;
  game.sfx = null;
  game.hitFlash = 0;
}

export function startPlay(game: Game) {
  if (game.phase !== "start" && game.phase !== "over") return;
  if (game.phase === "over") resetGame(game);
  game.phase = "play";
  game.phaseTime = 0;
  game.sfx = "start";
  serveBall(game, false);
}

export function togglePause(game: Game) {
  if (game.phase === "play") {
    game.phase = "paused";
  } else if (game.phase === "paused") {
    game.phase = "play";
  }
}

export function setPaused(game: Game, paused: boolean) {
  if (paused && game.phase === "play") game.phase = "paused";
  else if (!paused && game.phase === "paused") game.phase = "play";
}

export function setInputDir(game: Game, dir: number) {
  game.inputDir = clamp(dir, -1, 1);
}

export function setPointerTarget(game: Game, y: number | null) {
  game.pointerTargetY = y;
}

function maybeHighScore(game: Game) {
  if (game.score > game.highScore) {
    game.highScore = game.score;
    saveHighScore(game.highScore);
  }
}

function bounceFromPaddle(
  game: Game,
  paddleY: number,
  fromLeft: boolean,
): void {
  const paddleCenter = paddleY + PADDLE_H / 2;
  const ballCenter = game.ballY + BALL / 2;
  const offset = clamp((ballCenter - paddleCenter) / (PADDLE_H / 2), -1, 1);
  const maxAngle = (Math.PI * 5) / 12;
  const angle = offset * maxAngle;
  game.ballSpeed = clamp(game.ballSpeed + SPEED_STEP, BASE_BALL_SPEED, MAX_BALL_SPEED);
  const dir = fromLeft ? 1 : -1;
  game.ballVX = Math.cos(angle) * game.ballSpeed * dir;
  game.ballVY = Math.sin(angle) * game.ballSpeed;
  if (fromLeft) {
    game.ballX = PLAYER_X + PADDLE_W;
  } else {
    game.ballX = CPU_X - BALL;
  }
  game.hitFlash = game.reducedMotion ? 0 : 0.08;
}

function movePlayer(game: Game, dt: number) {
  if (game.pointerTargetY !== null) {
    const target = clamp(game.pointerTargetY - PADDLE_H / 2, 0, paddleMaxY());
    const dy = target - game.playerY;
    const maxStep = PLAYER_SPEED * dt;
    if (Math.abs(dy) <= maxStep) game.playerY = target;
    else game.playerY += Math.sign(dy) * maxStep;
    return;
  }
  if (game.inputDir !== 0) {
    game.playerY = clamp(
      game.playerY + game.inputDir * PLAYER_SPEED * dt,
      0,
      paddleMaxY(),
    );
  }
}

/**
 * CPU tracks the ball with capped speed and intentional error.
 * Error shrinks as ball speed rises so the AI gets sharper but stays beatable.
 */
function moveCpu(game: Game, dt: number) {
  const speedRatio =
    (game.ballSpeed - BASE_BALL_SPEED) / (MAX_BALL_SPEED - BASE_BALL_SPEED);
  const sharpness = clamp(speedRatio, 0, 1);
  const maxCpuSpeed = 96 + sharpness * 52;
  const errorAmp = 28 - sharpness * 16;
  const lag = 0.22 - sharpness * 0.1;

  let aimY = game.ballY + BALL / 2;
  if (game.ballVX < 0) {
    // Ball going away — ease toward center instead of perfect track.
    aimY = COURT_H / 2 + (aimY - COURT_H / 2) * 0.35;
  } else {
    aimY += Math.sin(game.time * 3.1) * errorAmp * (0.55 + lag);
  }

  const target = clamp(aimY - PADDLE_H / 2, 0, paddleMaxY());
  const dy = target - game.cpuY;
  const maxStep = maxCpuSpeed * dt;
  if (Math.abs(dy) <= maxStep) game.cpuY = target;
  else game.cpuY += Math.sign(dy) * maxStep;
}

function collidePaddle(
  ballX: number,
  ballY: number,
  paddleX: number,
  paddleY: number,
): boolean {
  return (
    ballX < paddleX + PADDLE_W &&
    ballX + BALL > paddleX &&
    ballY < paddleY + PADDLE_H &&
    ballY + BALL > paddleY
  );
}

function endGame(game: Game) {
  game.phase = "over";
  game.phaseTime = 0;
  game.ballVX = 0;
  game.ballVY = 0;
  game.sfx = "die";
  maybeHighScore(game);
}

export function update(game: Game, dt: number) {
  game.sfx = null;
  game.phaseTime += dt;
  game.time += dt;
  if (game.hitFlash > 0) {
    game.hitFlash = Math.max(0, game.hitFlash - dt);
  }

  if (game.phase === "start" || game.phase === "paused" || game.phase === "over") {
    return;
  }

  // Brief post-score settle before serving again (CPU miss).
  if (game.ballVX === 0 && game.ballVY === 0) {
    if (game.phaseTime >= SERVE_DELAY) {
      serveBall(game, false);
    }
    movePlayer(game, dt);
    moveCpu(game, dt);
    return;
  }

  movePlayer(game, dt);
  moveCpu(game, dt);

  game.ballX += game.ballVX * dt;
  game.ballY += game.ballVY * dt;

  // Top / bottom walls
  if (game.ballY <= 0) {
    game.ballY = 0;
    game.ballVY = Math.abs(game.ballVY);
    game.sfx = "wall";
  } else if (game.ballY + BALL >= COURT_H) {
    game.ballY = COURT_H - BALL;
    game.ballVY = -Math.abs(game.ballVY);
    game.sfx = "wall";
  }

  // Player paddle (left)
  if (game.ballVX < 0 && collidePaddle(game.ballX, game.ballY, PLAYER_X, game.playerY)) {
    bounceFromPaddle(game, game.playerY, true);
    game.score += 1;
    maybeHighScore(game);
    game.sfx = "hit";
  }

  // CPU paddle (right)
  if (game.ballVX > 0 && collidePaddle(game.ballX, game.ballY, CPU_X, game.cpuY)) {
    bounceFromPaddle(game, game.cpuY, false);
    game.sfx = "hit";
  }

  // Player miss — game over
  if (game.ballX + BALL < 0) {
    endGame(game);
    return;
  }

  // CPU miss — re-serve and keep the endless run going (score is returns only)
  if (game.ballX > COURT_W) {
    game.sfx = "score";
    game.ballVX = 0;
    game.ballVY = 0;
    game.ballX = COURT_W / 2 - BALL / 2;
    game.ballY = COURT_H / 2 - BALL / 2;
    game.phaseTime = 0;
  }
}

function fillRect(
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

function drawCenteredText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  color: string,
  fontFamily: string,
) {
  ctx.fillStyle = color;
  ctx.font = `${size}px ${fontFamily}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, x, y);
}

export function draw(
  ctx: CanvasRenderingContext2D,
  game: Game,
  fontFamily: string,
) {
  // Draw in logical court pixels; CSS + image-rendering handles upscale.
  ctx.save();

  // Court
  fillRect(ctx, 0, 0, COURT_W, COURT_H, "#050805");

  // Soft vignette bands
  fillRect(ctx, 0, 0, COURT_W, 4, "#0c140c");
  fillRect(ctx, 0, COURT_H - 4, COURT_W, 4, "#0c140c");

  // Center dashed line
  const dashH = 8;
  const gap = 6;
  for (let y = 6; y < COURT_H - 6; y += dashH + gap) {
    fillRect(ctx, COURT_W / 2 - 1, y, 2, dashH, "#1f3a1f");
  }

  const paddleColor = game.hitFlash > 0 ? "#e8ffe8" : "#b8f0b8";
  const ballColor = game.hitFlash > 0 ? "#ffffff" : "#d4ffd4";

  // Paddles
  fillRect(ctx, PLAYER_X, game.playerY, PADDLE_W, PADDLE_H, paddleColor);
  fillRect(ctx, CPU_X, game.cpuY, PADDLE_W, PADDLE_H, paddleColor);

  // Ball (hide while waiting to serve after CPU miss, show on start/over as deco)
  if (game.phase === "play" || game.phase === "paused") {
    if (!(game.ballVX === 0 && game.ballVY === 0 && game.phaseTime < SERVE_DELAY)) {
      fillRect(ctx, game.ballX, game.ballY, BALL, BALL, ballColor);
    }
  } else if (game.phase === "start") {
    fillRect(ctx, COURT_W / 2 - BALL / 2, COURT_H / 2 - BALL / 2, BALL, BALL, ballColor);
  }

  // In-court score (subtle, endless — no level/wave)
  if (game.phase === "play" || game.phase === "paused") {
    ctx.globalAlpha = 0.35;
    drawCenteredText(
      ctx,
      String(game.score),
      COURT_W / 2,
      28,
      16,
      "#7dff7d",
      fontFamily,
    );
    ctx.globalAlpha = 1;
  }

  if (game.phase === "start") {
    drawCenteredText(ctx, "PONG", COURT_W / 2, 72, 22, "#7dff7d", fontFamily);
    drawCenteredText(
      ctx,
      "SURVIVAL",
      COURT_W / 2,
      98,
      10,
      "#9ad89a",
      fontFamily,
    );
    drawCenteredText(
      ctx,
      "VS CPU",
      COURT_W / 2,
      118,
      8,
      "#6a9a6a",
      fontFamily,
    );
    const blink = game.reducedMotion || Math.floor(game.time * 2) % 2 === 0;
    if (blink) {
      drawCenteredText(
        ctx,
        "ENTER / TAP",
        COURT_W / 2,
        168,
        8,
        "#c8ffc8",
        fontFamily,
      );
    }
    drawCenteredText(
      ctx,
      "RETURNS UNTIL YOU MISS",
      COURT_W / 2,
      196,
      6,
      "#4a6a4a",
      fontFamily,
    );
  } else if (game.phase === "paused") {
    ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
    ctx.fillRect(0, 0, COURT_W, COURT_H);
    drawCenteredText(ctx, "PAUSED", COURT_W / 2, COURT_H / 2 - 8, 14, "#7dff7d", fontFamily);
    drawCenteredText(
      ctx,
      "P / ESC / TAP",
      COURT_W / 2,
      COURT_H / 2 + 16,
      8,
      "#9ad89a",
      fontFamily,
    );
  } else if (game.phase === "over") {
    ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
    ctx.fillRect(0, 0, COURT_W, COURT_H);
    drawCenteredText(ctx, "GAME OVER", COURT_W / 2, 88, 12, "#ff6b6b", fontFamily);
    drawCenteredText(
      ctx,
      `SCORE ${game.score}`,
      COURT_W / 2,
      118,
      10,
      "#c8ffc8",
      fontFamily,
    );
    drawCenteredText(
      ctx,
      `BEST ${game.highScore}`,
      COURT_W / 2,
      138,
      8,
      "#7dff7d",
      fontFamily,
    );
    const blink = game.reducedMotion || Math.floor(game.time * 2) % 2 === 0;
    if (blink && game.phaseTime >= 0.25) {
      drawCenteredText(
        ctx,
        "ENTER / TAP",
        COURT_W / 2,
        178,
        8,
        "#c8ffc8",
        fontFamily,
      );
    }
  }

  ctx.restore();
}
