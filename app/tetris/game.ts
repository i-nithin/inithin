export type Phase = "start" | "play" | "paused" | "over";

export type PieceId = "I" | "O" | "T" | "S" | "Z" | "J" | "L";

export type Cell = PieceId | null;

export type Piece = {
  id: PieceId;
  x: number;
  y: number;
  rot: number;
};

export type Game = {
  cols: number;
  rows: number;
  board: Cell[][];
  active: Piece | null;
  next: PieceId;
  bag: PieceId[];
  score: number;
  lines: number;
  level: number;
  highScore: number;
  phase: Phase;
  fallMs: number;
  softDrop: boolean;
  lockMs: number;
  flashRows: number[];
  flashMs: number;
  time: number;
  reducedMotion: boolean;
  soundOn: boolean;
};

const COLS = 10;
const ROWS = 20;
const LOCK_DELAY_MS = 500;
const CLEAR_FLASH_MS = 220;
const HIGH_SCORE_KEY = "inithin-tetris-high";

/** Each rotation is a list of [x, y] offsets in a 4x4 box. */
const SHAPES: Record<PieceId, ReadonlyArray<ReadonlyArray<readonly [number, number]>>> = {
  I: [
    [
      [0, 1],
      [1, 1],
      [2, 1],
      [3, 1],
    ],
    [
      [2, 0],
      [2, 1],
      [2, 2],
      [2, 3],
    ],
    [
      [0, 2],
      [1, 2],
      [2, 2],
      [3, 2],
    ],
    [
      [1, 0],
      [1, 1],
      [1, 2],
      [1, 3],
    ],
  ],
  O: [
    [
      [1, 0],
      [2, 0],
      [1, 1],
      [2, 1],
    ],
    [
      [1, 0],
      [2, 0],
      [1, 1],
      [2, 1],
    ],
    [
      [1, 0],
      [2, 0],
      [1, 1],
      [2, 1],
    ],
    [
      [1, 0],
      [2, 0],
      [1, 1],
      [2, 1],
    ],
  ],
  T: [
    [
      [1, 0],
      [0, 1],
      [1, 1],
      [2, 1],
    ],
    [
      [1, 0],
      [1, 1],
      [2, 1],
      [1, 2],
    ],
    [
      [0, 1],
      [1, 1],
      [2, 1],
      [1, 2],
    ],
    [
      [1, 0],
      [0, 1],
      [1, 1],
      [1, 2],
    ],
  ],
  S: [
    [
      [1, 0],
      [2, 0],
      [0, 1],
      [1, 1],
    ],
    [
      [1, 0],
      [1, 1],
      [2, 1],
      [2, 2],
    ],
    [
      [1, 1],
      [2, 1],
      [0, 2],
      [1, 2],
    ],
    [
      [0, 0],
      [0, 1],
      [1, 1],
      [1, 2],
    ],
  ],
  Z: [
    [
      [0, 0],
      [1, 0],
      [1, 1],
      [2, 1],
    ],
    [
      [2, 0],
      [1, 1],
      [2, 1],
      [1, 2],
    ],
    [
      [0, 1],
      [1, 1],
      [1, 2],
      [2, 2],
    ],
    [
      [1, 0],
      [0, 1],
      [1, 1],
      [0, 2],
    ],
  ],
  J: [
    [
      [0, 0],
      [0, 1],
      [1, 1],
      [2, 1],
    ],
    [
      [1, 0],
      [2, 0],
      [1, 1],
      [1, 2],
    ],
    [
      [0, 1],
      [1, 1],
      [2, 1],
      [2, 2],
    ],
    [
      [1, 0],
      [1, 1],
      [0, 2],
      [1, 2],
    ],
  ],
  L: [
    [
      [2, 0],
      [0, 1],
      [1, 1],
      [2, 1],
    ],
    [
      [1, 0],
      [1, 1],
      [1, 2],
      [2, 2],
    ],
    [
      [0, 1],
      [1, 1],
      [2, 1],
      [0, 2],
    ],
    [
      [0, 0],
      [1, 0],
      [1, 1],
      [1, 2],
    ],
  ],
};

export const PIECE_COLORS: Record<PieceId, string> = {
  I: "#00e5e5",
  O: "#f0e050",
  T: "#c060ff",
  S: "#50e050",
  Z: "#ff5050",
  J: "#4060ff",
  L: "#ff9020",
};

const PIECE_IDS: PieceId[] = ["I", "O", "T", "S", "Z", "J", "L"];

const LINE_SCORES = [0, 100, 300, 500, 800];

type Sfx = "move" | "rotate" | "drop" | "lock" | "clear" | "over" | "level";

let audioCtx: AudioContext | null = null;

function ensureAudio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) audioCtx = new Ctx();
  return audioCtx;
}

export function playSfx(game: Game, kind: Sfx) {
  if (!game.soundOn) return;
  const ctx = ensureAudio();
  if (!ctx) return;
  if (ctx.state === "suspended") void ctx.resume();

  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.connect(gain);
  gain.connect(ctx.destination);

  const tones: Record<Sfx, { freq: number; dur: number; type: OscillatorType; vol: number }> = {
    move: { freq: 220, dur: 0.04, type: "square", vol: 0.04 },
    rotate: { freq: 330, dur: 0.05, type: "square", vol: 0.05 },
    drop: { freq: 120, dur: 0.08, type: "triangle", vol: 0.06 },
    lock: { freq: 180, dur: 0.06, type: "square", vol: 0.05 },
    clear: { freq: 440, dur: 0.14, type: "square", vol: 0.07 },
    over: { freq: 110, dur: 0.35, type: "sawtooth", vol: 0.06 },
    level: { freq: 523, dur: 0.12, type: "square", vol: 0.06 },
  };

  const tone = tones[kind];
  osc.type = tone.type;
  osc.frequency.setValueAtTime(tone.freq, now);
  if (kind === "clear") {
    osc.frequency.linearRampToValueAtTime(tone.freq * 1.5, now + tone.dur);
  } else if (kind === "over") {
    osc.frequency.linearRampToValueAtTime(60, now + tone.dur);
  } else if (kind === "level") {
    osc.frequency.linearRampToValueAtTime(tone.freq * 1.25, now + tone.dur);
  }

  gain.gain.setValueAtTime(tone.vol, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + tone.dur);
  osc.start(now);
  osc.stop(now + tone.dur + 0.02);
}

function emptyBoard(): Cell[][] {
  return Array.from({ length: ROWS }, () => Array.from({ length: COLS }, () => null));
}

function shuffleBag(): PieceId[] {
  const bag = [...PIECE_IDS];
  for (let i = bag.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = bag[i];
    bag[i] = bag[j];
    bag[j] = tmp;
  }
  return bag;
}

function takeFromBag(game: Game): PieceId {
  if (game.bag.length === 0) game.bag = shuffleBag();
  const next = game.bag.pop();
  if (!next) throw new Error("Empty bag");
  return next;
}

function loadHighScore(): number {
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
    window.localStorage.setItem(HIGH_SCORE_KEY, String(score));
  } catch {
    // ignore quota / private mode
  }
}

function spawnX(id: PieceId): number {
  return id === "O" || id === "I" ? 3 : 3;
}

function makePiece(id: PieceId): Piece {
  return { id, x: spawnX(id), y: 0, rot: 0 };
}

export function cellsOf(piece: Piece): Array<{ x: number; y: number }> {
  const shape = SHAPES[piece.id][piece.rot % 4];
  return shape.map(([dx, dy]) => ({ x: piece.x + dx, y: piece.y + dy }));
}

function fits(board: Cell[][], piece: Piece): boolean {
  for (const { x, y } of cellsOf(piece)) {
    if (x < 0 || x >= COLS || y >= ROWS) return false;
    if (y < 0) continue;
    if (board[y][x] !== null) return false;
  }
  return true;
}

function lockPiece(game: Game) {
  if (!game.active) return;
  for (const { x, y } of cellsOf(game.active)) {
    if (y < 0) {
      endGame(game);
      return;
    }
    game.board[y][x] = game.active.id;
  }
  playSfx(game, "lock");
  game.active = null;

  const full: number[] = [];
  for (let y = 0; y < ROWS; y += 1) {
    if (game.board[y].every((cell) => cell !== null)) full.push(y);
  }

  if (full.length > 0) {
    game.flashRows = full;
    game.flashMs = game.reducedMotion ? 0 : CLEAR_FLASH_MS;
    playSfx(game, "clear");
    if (game.flashMs === 0) applyClears(game, full);
  } else {
    spawnNext(game);
  }
}

function applyClears(game: Game, rows: number[]) {
  const keep = game.board.filter((_, y) => !rows.includes(y));
  const missing = rows.length;
  const filler = Array.from({ length: missing }, () => Array.from({ length: COLS }, () => null as Cell));
  game.board = [...filler, ...keep];
  game.flashRows = [];
  game.flashMs = 0;

  const prevLevel = game.level;
  game.lines += missing;
  game.score += LINE_SCORES[missing] * game.level;
  game.level = Math.floor(game.lines / 10) + 1;
  if (game.score > game.highScore) {
    game.highScore = game.score;
    saveHighScore(game.highScore);
  }
  if (game.level > prevLevel) playSfx(game, "level");

  spawnNext(game);
}

function spawnNext(game: Game) {
  const id = game.next;
  game.next = takeFromBag(game);
  const piece = makePiece(id);
  game.active = piece;
  game.fallMs = 0;
  game.lockMs = 0;
  if (!fits(game.board, piece)) endGame(game);
}

function endGame(game: Game) {
  game.phase = "over";
  game.active = null;
  if (game.score > game.highScore) {
    game.highScore = game.score;
    saveHighScore(game.highScore);
  }
  playSfx(game, "over");
}

function gravityMs(level: number): number {
  const table = [800, 720, 630, 550, 470, 380, 300, 220, 160, 120, 100, 80, 70, 60, 50];
  const idx = Math.min(level - 1, table.length - 1);
  return table[Math.max(0, idx)];
}

export function createGame(reducedMotion = false): Game {
  const bag = shuffleBag();
  const next = bag.pop() ?? "T";
  return {
    cols: COLS,
    rows: ROWS,
    board: emptyBoard(),
    active: null,
    next,
    bag,
    score: 0,
    lines: 0,
    level: 1,
    highScore: loadHighScore(),
    phase: "start",
    fallMs: 0,
    softDrop: false,
    lockMs: 0,
    flashRows: [],
    flashMs: 0,
    time: 0,
    reducedMotion,
    soundOn: false,
  };
}

export function startGame(game: Game) {
  const bag = shuffleBag();
  const next = bag.pop() ?? "T";
  game.board = emptyBoard();
  game.active = null;
  game.next = next;
  game.bag = bag;
  game.score = 0;
  game.lines = 0;
  game.level = 1;
  game.highScore = Math.max(game.highScore, loadHighScore());
  game.phase = "play";
  game.fallMs = 0;
  game.softDrop = false;
  game.lockMs = 0;
  game.flashRows = [];
  game.flashMs = 0;
  spawnNext(game);
}

export function togglePause(game: Game) {
  if (game.phase === "play") {
    game.phase = "paused";
    game.softDrop = false;
  } else if (game.phase === "paused") {
    game.phase = "play";
  }
}

export function setPaused(game: Game, paused: boolean) {
  if (paused && game.phase === "play") {
    game.phase = "paused";
    game.softDrop = false;
  } else if (!paused && game.phase === "paused") {
    game.phase = "play";
  }
}

export function move(game: Game, dx: number): boolean {
  if (game.phase !== "play" || !game.active || game.flashMs > 0) return false;
  const next: Piece = { ...game.active, x: game.active.x + dx };
  if (!fits(game.board, next)) return false;
  game.active = next;
  game.lockMs = 0;
  playSfx(game, "move");
  return true;
}

export function rotate(game: Game, dir: 1 | -1): boolean {
  if (game.phase !== "play" || !game.active || game.flashMs > 0) return false;
  if (game.active.id === "O") {
    playSfx(game, "rotate");
    return true;
  }
  const rot = (game.active.rot + dir + 4) % 4;
  const kicks = [0, -1, 1, -2, 2];
  for (const kick of kicks) {
    const next: Piece = { ...game.active, rot, x: game.active.x + kick };
    if (fits(game.board, next)) {
      game.active = next;
      game.lockMs = 0;
      playSfx(game, "rotate");
      return true;
    }
  }
  return false;
}

export function softDrop(game: Game, on: boolean) {
  if (game.phase !== "play") return;
  game.softDrop = on;
}

function dropOne(game: Game): boolean {
  if (!game.active) return false;
  const next: Piece = { ...game.active, y: game.active.y + 1 };
  if (fits(game.board, next)) {
    game.active = next;
    game.lockMs = 0;
    if (game.softDrop) game.score += 1;
    return true;
  }
  return false;
}

export function hardDrop(game: Game) {
  if (game.phase !== "play" || !game.active || game.flashMs > 0) return;
  let dropped = 0;
  while (dropOne(game)) dropped += 1;
  game.score += dropped * 2;
  if (game.score > game.highScore) {
    game.highScore = game.score;
    saveHighScore(game.highScore);
  }
  playSfx(game, "drop");
  lockPiece(game);
}

export function update(game: Game, dtMs: number) {
  game.time += dtMs;
  if (game.phase !== "play") return;

  if (game.flashMs > 0) {
    game.flashMs -= dtMs;
    if (game.flashMs <= 0) {
      applyClears(game, game.flashRows);
    }
    return;
  }

  if (!game.active) return;

  const interval = game.softDrop ? Math.min(50, gravityMs(game.level) / 12) : gravityMs(game.level);
  game.fallMs += dtMs;
  while (game.fallMs >= interval) {
    game.fallMs -= interval;
    if (!dropOne(game)) {
      game.lockMs += interval;
      if (game.lockMs >= LOCK_DELAY_MS) {
        lockPiece(game);
        break;
      }
    }
  }
}

function drawBlock(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  color: string,
  ghost = false,
) {
  const pad = Math.max(1, Math.floor(size * 0.08));
  const inner = size - pad * 2;
  if (ghost) {
    ctx.globalAlpha = 0.28;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1, size * 0.08);
    ctx.strokeRect(x + pad + 0.5, y + pad + 0.5, inner - 1, inner - 1);
    ctx.globalAlpha = 1;
    return;
  }
  ctx.fillStyle = color;
  ctx.fillRect(x + pad, y + pad, inner, inner);
  ctx.fillStyle = "rgba(255,255,255,0.28)";
  ctx.fillRect(x + pad, y + pad, inner, Math.max(1, Math.floor(inner * 0.22)));
  ctx.fillStyle = "rgba(0,0,0,0.28)";
  ctx.fillRect(x + pad, y + pad + inner - Math.max(1, Math.floor(inner * 0.18)), inner, Math.max(1, Math.floor(inner * 0.18)));
}

function ghostPiece(game: Game): Piece | null {
  if (!game.active) return null;
  let ghost: Piece = { ...game.active };
  while (fits(game.board, { ...ghost, y: ghost.y + 1 })) {
    ghost = { ...ghost, y: ghost.y + 1 };
  }
  return ghost;
}

function drawPiecePreview(
  ctx: CanvasRenderingContext2D,
  id: PieceId,
  ox: number,
  oy: number,
  cell: number,
) {
  const shape = SHAPES[id][0];
  let minX = 4;
  let maxX = 0;
  let minY = 4;
  let maxY = 0;
  for (const [x, y] of shape) {
    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
  }
  const w = maxX - minX + 1;
  const h = maxY - minY + 1;
  const offsetX = ox + ((4 - w) * cell) / 2 - minX * cell;
  const offsetY = oy + ((4 - h) * cell) / 2 - minY * cell;
  for (const [x, y] of shape) {
    drawBlock(ctx, offsetX + x * cell, offsetY + y * cell, cell, PIECE_COLORS[id]);
  }
}

function banner(
  ctx: CanvasRenderingContext2D,
  title: string,
  sub: string,
  cx: number,
  cy: number,
  fontFamily: string,
  width: number,
) {
  const size = Math.max(12, Math.min(28, width * 0.055));
  ctx.fillStyle = "rgba(0,0,0,0.72)";
  ctx.fillRect(cx - width * 0.42, cy - size * 1.6, width * 0.84, size * 3.2);
  ctx.fillStyle = "#ffe400";
  ctx.font = `${size}px ${fontFamily}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(title, cx, cy - size * 0.35);
  if (sub) {
    ctx.fillStyle = "#fff";
    ctx.font = `${Math.max(8, size * 0.42)}px ${fontFamily}`;
    ctx.fillText(sub, cx, cy + size * 0.7);
  }
}

export function draw(
  ctx: CanvasRenderingContext2D,
  game: Game,
  width: number,
  height: number,
  fontFamily: string,
) {
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = "#050508";
  ctx.fillRect(0, 0, width, height);

  const panelGap = Math.max(8, width * 0.02);
  const sideW = Math.min(width * 0.28, height * 0.28);
  const boardMaxW = width - sideW - panelGap * 3;
  const boardMaxH = height - panelGap * 2;
  const cell = Math.floor(Math.min(boardMaxW / COLS, boardMaxH / ROWS));
  const boardW = cell * COLS;
  const boardH = cell * ROWS;
  const boardX = Math.floor(panelGap * 1.2);
  const boardY = Math.floor((height - boardH) / 2);
  const panelX = boardX + boardW + panelGap;

  // playfield frame
  ctx.fillStyle = "#0a0a12";
  ctx.fillRect(boardX - 3, boardY - 3, boardW + 6, boardH + 6);
  ctx.strokeStyle = "#ffe400";
  ctx.lineWidth = 2;
  ctx.strokeRect(boardX - 3.5, boardY - 3.5, boardW + 7, boardH + 7);

  // grid
  ctx.strokeStyle = "rgba(255,255,255,0.05)";
  ctx.lineWidth = 1;
  for (let x = 1; x < COLS; x += 1) {
    ctx.beginPath();
    ctx.moveTo(boardX + x * cell + 0.5, boardY);
    ctx.lineTo(boardX + x * cell + 0.5, boardY + boardH);
    ctx.stroke();
  }
  for (let y = 1; y < ROWS; y += 1) {
    ctx.beginPath();
    ctx.moveTo(boardX, boardY + y * cell + 0.5);
    ctx.lineTo(boardX + boardW, boardY + y * cell + 0.5);
    ctx.stroke();
  }

  const flash = game.flashMs > 0 && !game.reducedMotion && Math.floor(game.time / 60) % 2 === 0;

  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      const id = game.board[y][x];
      if (!id) continue;
      if (flash && game.flashRows.includes(y)) {
        ctx.fillStyle = "#fff";
        ctx.fillRect(boardX + x * cell, boardY + y * cell, cell, cell);
      } else {
        drawBlock(ctx, boardX + x * cell, boardY + y * cell, cell, PIECE_COLORS[id]);
      }
    }
  }

  if (game.phase === "play" || game.phase === "paused") {
    const ghost = ghostPiece(game);
    if (ghost && game.active && ghost.y !== game.active.y) {
      for (const { x, y } of cellsOf(ghost)) {
        if (y < 0) continue;
        drawBlock(ctx, boardX + x * cell, boardY + y * cell, cell, PIECE_COLORS[ghost.id], true);
      }
    }
    if (game.active) {
      for (const { x, y } of cellsOf(game.active)) {
        if (y < 0) continue;
        drawBlock(ctx, boardX + x * cell, boardY + y * cell, cell, PIECE_COLORS[game.active.id]);
      }
    }
  }

  // side panel
  const labelSize = Math.max(8, Math.min(12, cell * 0.55));
  const valueSize = Math.max(10, Math.min(16, cell * 0.7));
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#ffe400";
  ctx.font = `${labelSize}px ${fontFamily}`;

  let py = boardY;
  const rows: Array<[string, string]> = [
    ["SCORE", String(game.score)],
    ["HIGH", String(game.highScore)],
    ["LINES", String(game.lines)],
    ["LEVEL", String(game.level)],
  ];
  for (const [label, value] of rows) {
    ctx.fillStyle = "#ffe400";
    ctx.font = `${labelSize}px ${fontFamily}`;
    ctx.fillText(label, panelX, py);
    ctx.fillStyle = "#fff";
    ctx.font = `${valueSize}px ${fontFamily}`;
    ctx.fillText(value, panelX, py + labelSize + 4);
    py += labelSize + valueSize + 18;
  }

  ctx.fillStyle = "#ffe400";
  ctx.font = `${labelSize}px ${fontFamily}`;
  ctx.fillText("NEXT", panelX, py);
  py += labelSize + 8;
  const previewCell = Math.max(8, Math.floor(cell * 0.75));
  ctx.fillStyle = "#0a0a12";
  ctx.fillRect(panelX, py, previewCell * 4 + 8, previewCell * 4 + 8);
  ctx.strokeStyle = "#445";
  ctx.strokeRect(panelX + 0.5, py + 0.5, previewCell * 4 + 7, previewCell * 4 + 7);
  drawPiecePreview(ctx, game.next, panelX + 4, py + 4, previewCell);

  const cx = boardX + boardW / 2;
  const cy = boardY + boardH / 2;

  if (game.phase === "start") {
    banner(ctx, "TETRIS", "PRESS ENTER / TAP", cx, cy, fontFamily, boardW);
  } else if (game.phase === "paused") {
    banner(ctx, "PAUSED", "P OR ESC TO RESUME", cx, cy, fontFamily, boardW);
  } else if (game.phase === "over") {
    banner(ctx, "GAME OVER", "ENTER / TAP RESTART", cx, cy, fontFamily, boardW);
  }
}
