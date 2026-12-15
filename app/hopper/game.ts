export type Dir = "up" | "down" | "left" | "right";

export type Phase = "start" | "play" | "paused" | "dying" | "over";

export type LaneKind = "grass" | "road" | "water";

export type Vehicle = {
  x: number;
  w: number;
  color: string;
};

export type Lane = {
  kind: LaneKind;
  dir: 1 | -1;
  speed: number;
  vehicles: Vehicle[];
  trees: boolean[];
};

export type Game = {
  cols: number;
  viewRows: number;
  lanes: Lane[];
  /** World row of the bottom-most generated lane (index 0). */
  baseRow: number;
  playerCol: number;
  playerRow: number;
  /** Visual offsets during hop (0..1 completed). */
  hopFromCol: number;
  hopFromRow: number;
  hopT: number;
  hopping: boolean;
  facing: Dir;
  score: number;
  highScore: number;
  phase: Phase;
  phaseTime: number;
  time: number;
  cameraRow: number;
  deathReason: "hit" | "drown" | "lag" | null;
  muted: boolean;
  reducedMotion: boolean;
  /** Seeded-ish RNG state for lane generation. */
  rng: number;
};

const COLS = 9;
const VIEW_ROWS = 12;
const HOP_DURATION = 0.14;
const STORAGE_KEY = "hopper-highscore";

const CAR_COLORS = ["#e74c3c", "#f39c12", "#3498db", "#9b59b6", "#1abc9c", "#ecf0f1"];
const LOG_COLOR = "#8b5a2b";

function loadHighScore(): number {
  if (typeof window === "undefined") return 0;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const n = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

function saveHighScore(score: number) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, String(score));
  } catch {
    /* ignore quota / private mode */
  }
}

function nextRng(game: Game): number {
  game.rng = (game.rng * 1664525 + 1013904223) >>> 0;
  return game.rng / 0xffffffff;
}

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function emptyTrees(): boolean[] {
  return Array.from({ length: COLS }, () => false);
}

function makeGrass(game: Game, safe = false): Lane {
  const trees = emptyTrees();
  if (!safe) {
    for (let c = 0; c < COLS; c++) {
      if (c === Math.floor(COLS / 2)) continue;
      if (nextRng(game) < 0.22) trees[c] = true;
    }
  }
  return { kind: "grass", dir: 1, speed: 0, vehicles: [], trees };
}

function trafficDensity(score: number): number {
  return clamp(0.35 + score * 0.012, 0.35, 0.72);
}

function trafficSpeed(score: number, base: number): number {
  return base * (1 + Math.min(1.6, score * 0.018));
}

function makeRoad(game: Game): Lane {
  const dir: 1 | -1 = nextRng(game) < 0.5 ? 1 : -1;
  const speed = trafficSpeed(game.score, 1.6 + nextRng(game) * 1.4);
  const density = trafficDensity(game.score);
  const vehicles: Vehicle[] = [];
  let x = nextRng(game) * 3;
  while (x < COLS + 6) {
    const w = nextRng(game) < 0.55 ? 1.2 : nextRng(game) < 0.8 ? 1.6 : 2.1;
    if (nextRng(game) < density) {
      vehicles.push({
        x: dir === 1 ? x : COLS - x - w,
        w,
        color: CAR_COLORS[Math.floor(nextRng(game) * CAR_COLORS.length)],
      });
    }
    x += w + 1.1 + nextRng(game) * 2.2;
  }
  return { kind: "road", dir, speed, vehicles, trees: emptyTrees() };
}

function makeWater(game: Game): Lane {
  const dir: 1 | -1 = nextRng(game) < 0.5 ? 1 : -1;
  const speed = trafficSpeed(game.score, 1.1 + nextRng(game) * 1.0);
  const vehicles: Vehicle[] = [];
  let x = nextRng(game) * 2;
  while (x < COLS + 8) {
    const w = 1.6 + nextRng(game) * 1.8;
    vehicles.push({
      x: dir === 1 ? x : COLS - x - w,
      w,
      color: LOG_COLOR,
    });
    x += w + 0.9 + nextRng(game) * 1.6;
  }
  return { kind: "water", dir, speed, vehicles, trees: emptyTrees() };
}

function pickLane(game: Game, prev: LaneKind | null): Lane {
  const roll = nextRng(game);
  let kind: LaneKind;
  if (prev === "water") {
    kind = roll < 0.55 ? "grass" : roll < 0.85 ? "road" : "water";
  } else if (prev === "road") {
    kind = roll < 0.4 ? "grass" : roll < 0.75 ? "road" : "water";
  } else {
    kind = roll < 0.28 ? "grass" : roll < 0.68 ? "road" : "water";
  }
  if (kind === "grass") return makeGrass(game);
  if (kind === "road") return makeRoad(game);
  return makeWater(game);
}

function ensureLanes(game: Game) {
  const needTop = game.playerRow + VIEW_ROWS + 4;
  while (game.baseRow + game.lanes.length - 1 < needTop) {
    const last = game.lanes[game.lanes.length - 1];
    game.lanes.push(pickLane(game, last ? last.kind : null));
  }
  const trimBelow = game.cameraRow - 4;
  while (game.lanes.length > VIEW_ROWS + 16 && game.baseRow < trimBelow) {
    game.lanes.shift();
    game.baseRow += 1;
  }
}

function laneAt(game: Game, worldRow: number): Lane | null {
  const i = worldRow - game.baseRow;
  if (i < 0 || i >= game.lanes.length) return null;
  return game.lanes[i];
}

export function createGame(reducedMotion = false): Game {
  const game: Game = {
    cols: COLS,
    viewRows: VIEW_ROWS,
    lanes: [],
    baseRow: 0,
    playerCol: Math.floor(COLS / 2),
    playerRow: 0,
    hopFromCol: Math.floor(COLS / 2),
    hopFromRow: 0,
    hopT: 1,
    hopping: false,
    facing: "up",
    score: 0,
    highScore: loadHighScore(),
    phase: "start",
    phaseTime: 0,
    time: 0,
    cameraRow: -3,
    deathReason: null,
    muted: true,
    reducedMotion,
    rng: (Date.now() ^ 0x9e3779b9) >>> 0,
  };
  game.lanes.push(makeGrass(game, true));
  game.lanes.push(makeGrass(game, true));
  for (let i = 0; i < VIEW_ROWS + 6; i++) {
    const prev = game.lanes[game.lanes.length - 1].kind;
    game.lanes.push(pickLane(game, prev));
  }
  return game;
}

export function resetGame(game: Game) {
  const high = Math.max(game.highScore, loadHighScore());
  const muted = game.muted;
  const reduced = game.reducedMotion;
  const fresh = createGame(reduced);
  Object.assign(game, fresh);
  game.highScore = high;
  game.muted = muted;
  game.phase = "start";
}

export function startPlay(game: Game) {
  if (game.phase === "over" || game.phase === "dying") {
    resetGame(game);
  }
  if (game.phase === "start" || game.phase === "over") {
    game.phase = "play";
    game.phaseTime = 0;
    game.deathReason = null;
  }
}

export function togglePause(game: Game) {
  if (game.phase === "play") {
    game.phase = "paused";
    game.phaseTime = 0;
  } else if (game.phase === "paused") {
    game.phase = "play";
    game.phaseTime = 0;
  }
}

export function setPaused(game: Game, paused: boolean) {
  if (paused && game.phase === "play") {
    game.phase = "paused";
    game.phaseTime = 0;
  } else if (!paused && game.phase === "paused") {
    game.phase = "play";
    game.phaseTime = 0;
  }
}

function canStand(game: Game, col: number, row: number): boolean {
  const tile = Math.round(col);
  if (tile < 0 || tile >= COLS) return false;
  const lane = laneAt(game, row);
  if (!lane) return false;
  if (lane.kind === "grass" && lane.trees[tile]) return false;
  return true;
}

export function tryHop(game: Game, dir: Dir) {
  if (game.phase === "start") {
    startPlay(game);
    return;
  }
  if (game.phase === "over") {
    // Brief lock so mashing keys at death does not skip the game-over read.
    if (game.phaseTime < 0.45) return;
    resetGame(game);
    startPlay(game);
    return;
  }
  if (game.phase !== "play" || game.hopping) return;

  const dcol = dir === "left" ? -1 : dir === "right" ? 1 : 0;
  const drow = dir === "up" ? 1 : dir === "down" ? -1 : 0;
  const snapped = Math.round(game.playerCol);
  const nextCol = dcol !== 0 ? snapped + dcol : game.playerCol;
  const nextRow = game.playerRow + drow;
  if (nextRow < 0) return;
  if (!canStand(game, nextCol, nextRow)) return;

  game.facing = dir;
  game.hopFromCol = game.playerCol;
  game.hopFromRow = game.playerRow;
  game.playerCol = nextCol;
  game.playerRow = nextRow;
  game.hopping = true;
  game.hopT = 0;

  if (nextRow > game.score) {
    game.score = nextRow;
    if (game.score > game.highScore) {
      game.highScore = game.score;
      saveHighScore(game.highScore);
    }
  }
  ensureLanes(game);
}

function playerVisual(game: Game): { col: number; row: number } {
  if (!game.hopping) return { col: game.playerCol, row: game.playerRow };
  const t = easeOut(game.hopT);
  return {
    col: game.hopFromCol + (game.playerCol - game.hopFromCol) * t,
    row: game.hopFromRow + (game.playerRow - game.hopFromRow) * t,
  };
}

function easeOut(t: number) {
  return 1 - (1 - t) * (1 - t);
}

function vehicleHitsPlayer(lane: Lane, playerX: number, playerW: number): boolean {
  for (const v of lane.vehicles) {
    if (playerX < v.x + v.w && playerX + playerW > v.x) return true;
  }
  return false;
}

function onLog(lane: Lane, playerX: number, playerW: number): boolean {
  const pad = 0.08;
  for (const v of lane.vehicles) {
    if (playerX + pad >= v.x && playerX + playerW - pad <= v.x + v.w) return true;
  }
  return false;
}

function kill(game: Game, reason: "hit" | "drown" | "lag") {
  if (game.phase !== "play") return;
  game.phase = "dying";
  game.phaseTime = 0;
  game.deathReason = reason;
  game.hopping = false;
  game.hopT = 1;
}

function moveVehicles(game: Game, dt: number) {
  for (const lane of game.lanes) {
    if (lane.kind === "grass" || lane.speed === 0) continue;
    for (const v of lane.vehicles) {
      v.x += lane.dir * lane.speed * dt;
    }
    const span = COLS + 8;
    for (const v of lane.vehicles) {
      if (lane.dir === 1 && v.x > COLS + 3) v.x -= span;
      if (lane.dir === -1 && v.x + v.w < -3) v.x += span;
    }
  }
}

function carryOnLog(game: Game, dt: number) {
  if (game.hopping) return;
  const lane = laneAt(game, game.playerRow);
  if (!lane || lane.kind !== "water") return;
  game.playerCol += lane.dir * lane.speed * dt;
  if (game.playerCol < -0.35 || game.playerCol > COLS - 0.65) {
    kill(game, "drown");
  }
}

function checkHazards(game: Game) {
  if (game.hopping || game.phase !== "play") return;
  const lane = laneAt(game, game.playerRow);
  if (!lane) return;

  const px = game.playerCol + 0.15;
  const pw = 0.7;

  if (lane.kind === "road") {
    if (vehicleHitsPlayer(lane, px, pw)) kill(game, "hit");
    return;
  }
  if (lane.kind === "water") {
    if (!onLog(lane, px, pw)) kill(game, "drown");
  }
}

function updateCamera(game: Game, dt: number) {
  const target = game.playerRow - 3;
  const follow = game.reducedMotion ? 1 : Math.min(1, 6 * dt);
  game.cameraRow += (target - game.cameraRow) * follow;
  const bottom = game.cameraRow - 0.5;
  if (game.playerRow < bottom && game.phase === "play") {
    kill(game, "lag");
  }
}

export function update(game: Game, dt: number) {
  const step = Math.min(dt, 0.05);
  game.time += step;
  game.phaseTime += step;

  if (game.phase === "dying") {
    if (game.phaseTime >= 0.55) {
      game.phase = "over";
      game.phaseTime = 0;
    }
    return;
  }

  if (game.phase !== "play") return;

  if (game.hopping) {
    game.hopT += step / HOP_DURATION;
    if (game.hopT >= 1) {
      game.hopT = 1;
      game.hopping = false;
      game.playerCol = Math.round(game.playerCol);
    }
  }

  moveVehicles(game, step);
  carryOnLog(game, step);
  checkHazards(game);
  updateCamera(game, step);
  ensureLanes(game);
}

/* ---------- Drawing (pixel art) ---------- */

const PAL = {
  bg: "#1a1c2c",
  grassA: "#3e8948",
  grassB: "#265c42",
  road: "#333c57",
  roadLine: "#566c86",
  waterA: "#1d6b9f",
  waterB: "#1480b8",
  tree: "#1b6b3a",
  treeTop: "#38b764",
  chicken: "#f4f4f4",
  beak: "#f2a65a",
  eye: "#1a1c2c",
  ui: "#ffe400",
  white: "#ffffff",
  danger: "#e43b44",
};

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

function drawChicken(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  tile: number,
  facing: Dir,
  squash: number,
) {
  const s = tile;
  const cx = x + s * 0.5;
  const cy = y + s * 0.55 - squash * s * 0.08;
  const bodyW = s * 0.55;
  const bodyH = s * 0.48;
  fillRect(ctx, cx - bodyW / 2, cy - bodyH / 2, bodyW, bodyH, PAL.chicken);
  fillRect(ctx, cx - bodyW * 0.2, cy - bodyH * 0.85, bodyW * 0.4, bodyH * 0.35, PAL.chicken);

  const beakOff =
    facing === "left" ? -bodyW * 0.55 : facing === "right" ? bodyW * 0.25 : -bodyW * 0.12;
  const beakY = facing === "up" ? cy - bodyH * 0.55 : facing === "down" ? cy + bodyH * 0.15 : cy - bodyH * 0.15;
  fillRect(ctx, cx + beakOff, beakY, s * 0.18, s * 0.12, PAL.beak);

  const eyeX =
    facing === "left" ? cx - bodyW * 0.18 : facing === "right" ? cx + bodyW * 0.08 : cx + bodyW * 0.08;
  const eyeY = cy - bodyH * 0.22;
  fillRect(ctx, eyeX, eyeY, s * 0.1, s * 0.1, PAL.eye);

  fillRect(ctx, cx - bodyW * 0.35, cy + bodyH * 0.35, s * 0.12, s * 0.14, PAL.beak);
  fillRect(ctx, cx + bodyW * 0.15, cy + bodyH * 0.35, s * 0.12, s * 0.14, PAL.beak);
}

function drawCar(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
  dir: 1 | -1,
) {
  fillRect(ctx, x, y + h * 0.25, w, h * 0.55, color);
  fillRect(ctx, x + w * 0.15, y + h * 0.12, w * 0.7, h * 0.28, "#2a2a3a");
  const lightX = dir === 1 ? x + w - h * 0.18 : x + h * 0.05;
  fillRect(ctx, lightX, y + h * 0.4, h * 0.14, h * 0.14, "#ffe66d");
  fillRect(ctx, x + w * 0.12, y + h * 0.72, h * 0.2, h * 0.16, "#1a1c2c");
  fillRect(ctx, x + w - h * 0.32, y + h * 0.72, h * 0.2, h * 0.16, "#1a1c2c");
}

function drawLog(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number) {
  fillRect(ctx, x, y + h * 0.22, w, h * 0.56, LOG_COLOR);
  fillRect(ctx, x + 2, y + h * 0.3, w - 4, h * 0.12, "#a67c52");
  fillRect(ctx, x, y + h * 0.22, h * 0.2, h * 0.56, "#6e4220");
  fillRect(ctx, x + w - h * 0.2, y + h * 0.22, h * 0.2, h * 0.56, "#6e4220");
}

function drawTree(ctx: CanvasRenderingContext2D, x: number, y: number, tile: number) {
  fillRect(ctx, x + tile * 0.38, y + tile * 0.55, tile * 0.24, tile * 0.35, "#5d3a1a");
  fillRect(ctx, x + tile * 0.18, y + tile * 0.18, tile * 0.64, tile * 0.48, PAL.treeTop);
  fillRect(ctx, x + tile * 0.28, y + tile * 0.08, tile * 0.44, tile * 0.28, PAL.tree);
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
  width: number,
  height: number,
  fontFamily: string,
) {
  ctx.imageSmoothingEnabled = false;
  fillRect(ctx, 0, 0, width, height, PAL.bg);

  const tile = Math.floor(Math.min(width / COLS, height / VIEW_ROWS));
  const boardW = tile * COLS;
  const boardH = tile * VIEW_ROWS;
  const ox = Math.floor((width - boardW) / 2);
  const oy = Math.floor((height - boardH) / 2);

  const cam = game.cameraRow;
  const vis = playerVisual(game);

  for (let vr = 0; vr < VIEW_ROWS; vr++) {
    const worldRow = Math.floor(cam) + vr;
    const lane = laneAt(game, worldRow);
    const y = oy + (VIEW_ROWS - 1 - (worldRow - cam)) * tile;

    if (!lane) {
      const fill = worldRow < game.baseRow ? ((worldRow & 1) === 0 ? PAL.grassA : PAL.grassB) : PAL.bg;
      fillRect(ctx, ox, y, boardW, tile, fill);
      continue;
    }

    if (lane.kind === "grass") {
      const a = (worldRow & 1) === 0 ? PAL.grassA : PAL.grassB;
      fillRect(ctx, ox, y, boardW, tile, a);
      for (let c = 0; c < COLS; c++) {
        if (lane.trees[c]) drawTree(ctx, ox + c * tile, y, tile);
      }
    } else if (lane.kind === "road") {
      fillRect(ctx, ox, y, boardW, tile, PAL.road);
      if ((worldRow & 1) === 0) {
        for (let c = 0; c < COLS; c++) {
          fillRect(ctx, ox + c * tile + tile * 0.35, y + tile * 0.45, tile * 0.3, tile * 0.1, PAL.roadLine);
        }
      }
      for (const v of lane.vehicles) {
        drawCar(ctx, ox + v.x * tile, y + tile * 0.08, v.w * tile, tile * 0.84, v.color, lane.dir);
      }
    } else {
      const wa = (worldRow & 1) === 0 ? PAL.waterA : PAL.waterB;
      fillRect(ctx, ox, y, boardW, tile, wa);
      if (!game.reducedMotion) {
        const wave = Math.sin(game.time * 3 + worldRow) * 0.5 + 0.5;
        fillRect(ctx, ox, y + tile * (0.15 + wave * 0.1), boardW, 2, "rgba(255,255,255,0.18)");
      }
      for (const v of lane.vehicles) {
        drawLog(ctx, ox + v.x * tile, y + tile * 0.1, v.w * tile, tile * 0.8);
      }
    }
  }

  {
    const px = ox + vis.col * tile;
    const py = oy + (VIEW_ROWS - 1 - (vis.row - cam)) * tile;
    const squash = game.hopping ? Math.sin(game.hopT * Math.PI) : 0;
    if (game.phase === "dying" || game.phase === "over") {
      if (Math.floor(game.phaseTime * 8) % 2 === 0) {
        drawChicken(ctx, px, py, tile, game.facing, 0);
      }
    } else if (game.phase !== "paused" || !game.reducedMotion) {
      drawChicken(ctx, px, py, tile, game.facing, squash);
    } else {
      drawChicken(ctx, px, py, tile, game.facing, 0);
    }
  }

  const cx = width / 2;
  const titleSize = Math.max(14, Math.floor(tile * 0.42));
  const bodySize = Math.max(9, Math.floor(tile * 0.22));

  if (game.phase === "start") {
    fillRect(ctx, 0, 0, width, height, "rgba(0,0,0,0.45)");
    drawCenteredText(ctx, "HOPPER", cx, height * 0.34, titleSize, PAL.ui, fontFamily);
    drawCenteredText(
      ctx,
      "ENDLESS LANE HOP",
      cx,
      height * 0.34 + titleSize + 12,
      bodySize,
      PAL.white,
      fontFamily,
    );
    drawCenteredText(
      ctx,
      "ARROWS / WASD TO HOP",
      cx,
      height * 0.58,
      bodySize,
      PAL.white,
      fontFamily,
    );
    drawCenteredText(
      ctx,
      "ENTER OR TAP TO START",
      cx,
      height * 0.58 + bodySize + 14,
      bodySize,
      PAL.ui,
      fontFamily,
    );
    drawCenteredText(
      ctx,
      "P / ESC PAUSE",
      cx,
      height * 0.58 + bodySize * 2 + 28,
      Math.max(8, bodySize - 1),
      "#a0a0b0",
      fontFamily,
    );
  }

  if (game.phase === "paused") {
    fillRect(ctx, 0, 0, width, height, "rgba(0,0,0,0.55)");
    drawCenteredText(ctx, "PAUSED", cx, height * 0.45, titleSize, PAL.ui, fontFamily);
    drawCenteredText(
      ctx,
      "P / ESC TO RESUME",
      cx,
      height * 0.45 + titleSize + 16,
      bodySize,
      PAL.white,
      fontFamily,
    );
  }

  if (game.phase === "over") {
    fillRect(ctx, 0, 0, width, height, "rgba(0,0,0,0.55)");
    drawCenteredText(ctx, "GAME OVER", cx, height * 0.36, titleSize, PAL.danger, fontFamily);
    const reason =
      game.deathReason === "hit"
        ? "HIT BY TRAFFIC"
        : game.deathReason === "drown"
          ? "SPLASH"
          : game.deathReason === "lag"
            ? "LEFT BEHIND"
            : "";
    if (reason) {
      drawCenteredText(ctx, reason, cx, height * 0.36 + titleSize + 12, bodySize, PAL.white, fontFamily);
    }
    drawCenteredText(
      ctx,
      `SCORE ${game.score}`,
      cx,
      height * 0.55,
      bodySize + 2,
      PAL.ui,
      fontFamily,
    );
    drawCenteredText(
      ctx,
      "ENTER / TAP TO RETRY",
      cx,
      height * 0.55 + bodySize + 20,
      bodySize,
      PAL.white,
      fontFamily,
    );
  }
}
