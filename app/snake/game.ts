export type Dir = "up" | "down" | "left" | "right";

export type Phase = "start" | "play" | "paused" | "over";

export type Point = { x: number; y: number };

export type Game = {
  cols: number;
  rows: number;
  snake: Point[];
  dir: Dir;
  queued: Dir;
  food: Point;
  score: number;
  highScore: number;
  phase: Phase;
  phaseBeforePause: Phase;
  tickAccum: number;
  stepMs: number;
  flash: number;
  time: number;
  eatPulse: number;
  reducedMotion: boolean;
};

export const HIGH_SCORE_KEY = "snake-high-score";

const DIRS: Record<Dir, Point> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

const BASE_STEP_MS = 160;
const MIN_STEP_MS = 55;
const SPEED_PER_FOOD = 4.5;

function opposite(dir: Dir): Dir {
  if (dir === "up") return "down";
  if (dir === "down") return "up";
  if (dir === "left") return "right";
  return "left";
}

function samePoint(a: Point, b: Point) {
  return a.x === b.x && a.y === b.y;
}

function occupies(snake: Point[], point: Point, skipTail = false) {
  const end = skipTail ? snake.length - 1 : snake.length;
  for (let i = 0; i < end; i++) {
    if (samePoint(snake[i], point)) return true;
  }
  return false;
}

function randomEmpty(cols: number, rows: number, snake: Point[]): Point {
  const free: Point[] = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const point = { x, y };
      if (!occupies(snake, point)) free.push(point);
    }
  }
  if (free.length === 0) return { x: 0, y: 0 };
  return free[Math.floor(Math.random() * free.length)];
}

function stepInterval(score: number) {
  return Math.max(MIN_STEP_MS, BASE_STEP_MS - score * SPEED_PER_FOOD);
}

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

export function createGame(cols = 16, rows = 16): Game {
  const midX = Math.floor(cols / 2);
  const midY = Math.floor(rows / 2);
  const snake: Point[] = [
    { x: midX, y: midY },
    { x: midX - 1, y: midY },
    { x: midX - 2, y: midY },
  ];
  return {
    cols,
    rows,
    snake,
    dir: "right",
    queued: "right",
    food: randomEmpty(cols, rows, snake),
    score: 0,
    highScore: readHighScore(),
    phase: "start",
    phaseBeforePause: "start",
    tickAccum: 0,
    stepMs: BASE_STEP_MS,
    flash: 0,
    time: 0,
    eatPulse: 0,
    reducedMotion: false,
  };
}

export function syncHighScore(game: Game) {
  game.highScore = Math.max(game.highScore, readHighScore());
}

export function setReducedMotion(game: Game, value: boolean) {
  game.reducedMotion = value;
}

export function setDirection(game: Game, dir: Dir) {
  if (game.phase !== "play") return;
  if (opposite(dir) === game.dir) return;
  game.queued = dir;
}

export function beginGame(game: Game) {
  if (game.phase !== "start" && game.phase !== "over") return;
  const next = createGame(game.cols, game.rows);
  next.highScore = Math.max(game.highScore, readHighScore());
  next.reducedMotion = game.reducedMotion;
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
    game.tickAccum = 0;
  }
}

export function pauseForVisibility(game: Game) {
  if (game.phase === "play") {
    game.phaseBeforePause = "play";
    game.phase = "paused";
  }
}

function advance(game: Game) {
  game.dir = game.queued;
  const step = DIRS[game.dir];
  const head = game.snake[0];
  const next: Point = { x: head.x + step.x, y: head.y + step.y };

  if (next.x < 0 || next.y < 0 || next.x >= game.cols || next.y >= game.rows) {
    endGame(game);
    return;
  }

  const growing = samePoint(next, game.food);
  if (occupies(game.snake, next, growing)) {
    endGame(game);
    return;
  }

  game.snake.unshift(next);
  if (growing) {
    game.score += 10;
    game.stepMs = stepInterval(game.score);
    game.eatPulse = 0.22;
    if (game.score > game.highScore) {
      game.highScore = game.score;
      writeHighScore(game.highScore);
    }
    if (game.snake.length >= game.cols * game.rows) {
      endGame(game);
      return;
    }
    game.food = randomEmpty(game.cols, game.rows, game.snake);
  } else {
    game.snake.pop();
  }
}

function endGame(game: Game) {
  game.phase = "over";
  game.flash = game.reducedMotion ? 0 : 0.45;
  if (game.score > game.highScore) {
    game.highScore = game.score;
    writeHighScore(game.highScore);
  }
}

export function update(game: Game, dt: number) {
  const step = Math.min(dt, 0.05);
  game.time += step;
  if (game.flash > 0) game.flash = Math.max(0, game.flash - step);
  if (game.eatPulse > 0) game.eatPulse = Math.max(0, game.eatPulse - step);

  if (game.phase !== "play") return;

  game.tickAccum += step * 1000;
  let guard = 0;
  while (game.tickAccum >= game.stepMs && guard < 5) {
    game.tickAccum -= game.stepMs;
    advance(game);
    guard += 1;
    if (game.phase !== "play") break;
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
) {
  const size = Math.max(12, Math.min(26, width * 0.06));
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `${size}px ${fontFamily}`;
  const titleW = ctx.measureText(title).width;
  ctx.font = `${Math.max(8, size * 0.42)}px ${fontFamily}`;
  const subW = subtitle ? ctx.measureText(subtitle).width : 0;
  const boxW = Math.min(width * 0.9, Math.max(titleW, subW) + size * 1.4);
  const boxH = subtitle ? size * 2.4 : size * 1.55;
  ctx.fillStyle = "rgba(0, 0, 0, 0.84)";
  roundRect(ctx, cx - boxW / 2, cy - boxH / 2, boxW, boxH, 4);
  ctx.fill();
  ctx.strokeStyle = "#39ff14";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#39ff14";
  ctx.font = `${size}px ${fontFamily}`;
  ctx.fillText(title, cx, subtitle ? cy - size * 0.42 : cy);
  if (subtitle) {
    ctx.fillStyle = "#d7ffd0";
    ctx.font = `${Math.max(8, size * 0.42)}px ${fontFamily}`;
    ctx.fillText(subtitle, cx, cy + size * 0.52);
  }
}

export function draw(
  ctx: CanvasRenderingContext2D,
  game: Game,
  width: number,
  height: number,
  fontFamily: string,
) {
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#050805";
  ctx.fillRect(0, 0, width, height);

  const pad = Math.max(4, Math.min(width, height) * 0.03);
  const board = Math.min(width - pad * 2, height - pad * 2);
  const ox = (width - board) / 2;
  const oy = (height - board) / 2;
  const cell = board / game.cols;

  ctx.fillStyle = "#0c140c";
  ctx.fillRect(ox, oy, board, board);

  ctx.strokeStyle = "rgba(57, 255, 20, 0.12)";
  ctx.lineWidth = 1;
  for (let i = 0; i <= game.cols; i++) {
    const p = ox + i * cell;
    ctx.beginPath();
    ctx.moveTo(p, oy);
    ctx.lineTo(p, oy + board);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(ox, oy + i * cell);
    ctx.lineTo(ox + board, oy + i * cell);
    ctx.stroke();
  }

  ctx.strokeStyle = "#1f3d1f";
  ctx.lineWidth = Math.max(2, cell * 0.08);
  ctx.strokeRect(ox + 1, oy + 1, board - 2, board - 2);

  const foodPulse =
    game.reducedMotion || game.phase === "paused"
      ? 1
      : 0.72 + Math.sin(game.time * 8) * 0.28;
  const fx = ox + (game.food.x + 0.5) * cell;
  const fy = oy + (game.food.y + 0.5) * cell;
  const foodR = cell * 0.28 * foodPulse;
  ctx.fillStyle = "#ff3b3b";
  ctx.beginPath();
  ctx.arc(fx, fy, foodR, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ffe28a";
  ctx.fillRect(fx - cell * 0.04, fy - foodR - cell * 0.12, cell * 0.08, cell * 0.14);

  const grow = game.eatPulse > 0 && !game.reducedMotion ? 1 + game.eatPulse * 0.35 : 1;
  for (let i = game.snake.length - 1; i >= 0; i--) {
    const segment = game.snake[i];
    const isHead = i === 0;
    const inset = cell * (isHead ? 0.08 : 0.14);
    const size = (cell - inset * 2) * (isHead ? grow : 1);
    const x = ox + segment.x * cell + (cell - size) / 2;
    const y = oy + segment.y * cell + (cell - size) / 2;
    ctx.fillStyle = isHead ? "#a8ff7a" : i % 2 === 0 ? "#39ff14" : "#2ad60f";
    ctx.fillRect(x, y, size, size);
    if (isHead) {
      const eye = Math.max(1.5, cell * 0.09);
      const look = DIRS[game.dir];
      const cx = x + size / 2 + look.x * size * 0.16;
      const cy = y + size / 2 + look.y * size * 0.16;
      const oxEye = look.x === 0 ? eye * 1.15 : 0;
      const oyEye = look.y === 0 ? eye * 1.15 : 0;
      ctx.fillStyle = "#041004";
      ctx.fillRect(cx - oxEye - eye / 2, cy - oyEye - eye / 2, eye, eye);
      ctx.fillRect(cx + oxEye - eye / 2, cy + oyEye - eye / 2, eye, eye);
    }
  }

  if (game.flash > 0) {
    ctx.fillStyle = `rgba(255, 60, 60, ${game.flash * 0.35})`;
    ctx.fillRect(0, 0, width, height);
  }

  if (game.phase === "paused") {
    ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
    ctx.fillRect(0, 0, width, height);
  }

  const cx = width / 2;
  const cy = height / 2;
  if (game.phase === "start") {
    drawBanner(ctx, "SNAKE", "PRESS ENTER / TAP", cx, cy, width, fontFamily);
  } else if (game.phase === "paused") {
    drawBanner(ctx, "PAUSED", "P OR ESC TO RESUME", cx, cy, width, fontFamily);
  } else if (game.phase === "over") {
    drawBanner(ctx, "GAME OVER", "ENTER / TAP TO RETRY", cx, cy, width, fontFamily);
  }
}
