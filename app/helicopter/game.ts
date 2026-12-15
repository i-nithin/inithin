export type Phase = "start" | "play" | "paused" | "over";

export type Obstacle = {
  x: number;
  y: number;
  w: number;
  h: number;
};

export type CaveSlice = {
  top: number;
  bottom: number;
};

export type Game = {
  width: number;
  height: number;
  phase: Phase;
  score: number;
  highScore: number;
  distance: number;
  heliY: number;
  heliVy: number;
  thrusting: boolean;
  rotor: number;
  slices: CaveSlice[];
  obstacles: Obstacle[];
  spawnDist: number;
  scrollAcc: number;
  time: number;
  flash: number;
  reducedMotion: boolean;
  soundEnabled: boolean;
};

export const WORLD_W = 320;
export const WORLD_H = 200;
export const HELI_X = 56;
export const HELI_W = 18;
export const HELI_H = 10;
export const SLICE_W = 4;
export const GRAVITY = 340;
export const THRUST = -480;
export const MAX_FALL = 200;
export const MAX_RISE = -150;
export const BASE_SPEED = 82;
export const HIGH_SCORE_KEY = "inithin-helicopter-high";

const SLICE_COUNT = Math.ceil(WORLD_W / SLICE_W) + 4;
const START_GAP = 118;
const MIN_GAP = 52;
const WALL_MARGIN = 8;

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

function clamp(n: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, n));
}

function targetGap(distance: number): number {
  const t = Math.min(1, distance / 4200);
  return START_GAP + (MIN_GAP - START_GAP) * t;
}

function scrollSpeed(distance: number): number {
  return BASE_SPEED + Math.min(95, distance * 0.018);
}

function makeSlice(prev: CaveSlice, distance: number): CaveSlice {
  const gap = targetGap(distance);
  const wander = 10 + Math.min(18, distance * 0.004);
  let center = prev.top + (WORLD_H - prev.bottom - prev.top) / 2;
  center += (Math.random() - 0.5) * wander;
  center = clamp(center, WALL_MARGIN + gap / 2, WORLD_H - WALL_MARGIN - gap / 2);
  const top = Math.floor(center - gap / 2);
  const bottom = Math.floor(WORLD_H - (center + gap / 2));
  return { top, bottom };
}

function seedSlices(): CaveSlice[] {
  const mid = WORLD_H / 2;
  const half = START_GAP / 2;
  let prev: CaveSlice = {
    top: Math.floor(mid - half),
    bottom: Math.floor(WORLD_H - (mid + half)),
  };
  const slices: CaveSlice[] = [];
  for (let i = 0; i < SLICE_COUNT; i += 1) {
    if (i > 8) prev = makeSlice(prev, 0);
    slices.push({ ...prev });
  }
  return slices;
}

export function createGame(reducedMotion = false): Game {
  return {
    width: WORLD_W,
    height: WORLD_H,
    phase: "start",
    score: 0,
    highScore: readHighScore(),
    distance: 0,
    heliY: WORLD_H * 0.45,
    heliVy: 0,
    thrusting: false,
    rotor: 0,
    slices: seedSlices(),
    obstacles: [],
    spawnDist: 180,
    scrollAcc: 0,
    time: 0,
    flash: 0,
    reducedMotion,
    soundEnabled: false,
  };
}

export function resetRun(game: Game): void {
  game.score = 0;
  game.distance = 0;
  game.heliY = game.height * 0.45;
  game.heliVy = 0;
  game.thrusting = false;
  game.rotor = 0;
  game.slices = seedSlices();
  game.obstacles = [];
  game.spawnDist = 160;
  game.scrollAcc = 0;
  game.flash = 0;
  game.phase = "play";
}

export function setThrust(game: Game, on: boolean): void {
  if (on && !game.thrusting && game.phase === "play") {
    beep(game, "thrust");
  }
  game.thrusting = on;
}

export function beginOrRestart(game: Game, playSound = true): void {
  if (game.phase === "paused") return;
  if (game.phase === "over" || game.phase === "start") {
    resetRun(game);
    if (playSound) beep(game, "start");
  }
}

export function togglePause(game: Game): void {
  if (game.phase === "play") {
    game.phase = "paused";
    beep(game, "pause");
  } else if (game.phase === "paused") {
    game.phase = "play";
  }
}

export function setPaused(game: Game, paused: boolean): void {
  if (paused && game.phase === "play") game.phase = "paused";
  if (!paused && game.phase === "paused") game.phase = "play";
}

type BeepKind = "thrust" | "crash" | "start" | "pause" | "best";

let audioCtx: AudioContext | null = null;

function ensureAudio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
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

  const tones: Record<BeepKind, { f: number; t: number; type: OscillatorType }> = {
    thrust: { f: 180, t: 0.04, type: "square" },
    crash: { f: 90, t: 0.22, type: "sawtooth" },
    start: { f: 440, t: 0.08, type: "triangle" },
    pause: { f: 330, t: 0.07, type: "triangle" },
    best: { f: 720, t: 0.12, type: "square" },
  };
  const tone = tones[kind];
  osc.type = tone.type;
  osc.frequency.setValueAtTime(tone.f, now);
  if (kind === "crash") {
    osc.frequency.exponentialRampToValueAtTime(40, now + tone.t);
  }
  gain.gain.setValueAtTime(0.04, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + tone.t);
  osc.start(now);
  osc.stop(now + tone.t + 0.02);
}

function heliRect(game: Game): { x: number; y: number; w: number; h: number } {
  return {
    x: HELI_X + 2,
    y: game.heliY + 2,
    w: HELI_W - 4,
    h: HELI_H - 3,
  };
}

function sliceAt(game: Game, worldX: number): CaveSlice {
  const index = clamp(Math.floor(worldX / SLICE_W), 0, game.slices.length - 1);
  return game.slices[index] ?? { top: 40, bottom: 40 };
}

function hitsCave(game: Game): boolean {
  const heli = heliRect(game);
  const left = sliceAt(game, heli.x);
  const right = sliceAt(game, heli.x + heli.w);
  const top = Math.min(left.top, right.top);
  const bottomClear = Math.min(
    game.height - left.bottom,
    game.height - right.bottom,
  );
  if (heli.y < top) return true;
  if (heli.y + heli.h > bottomClear) return true;
  return false;
}

function hitsObstacle(game: Game): boolean {
  const heli = heliRect(game);
  for (const ob of game.obstacles) {
    if (
      heli.x < ob.x + ob.w &&
      heli.x + heli.w > ob.x &&
      heli.y < ob.y + ob.h &&
      heli.y + heli.h > ob.y
    ) {
      return true;
    }
  }
  return false;
}

function endGame(game: Game): void {
  if (game.phase === "over") return;
  game.phase = "over";
  game.thrusting = false;
  game.flash = 0.2;
  const distanceScore = Math.floor(game.distance);
  game.score = distanceScore;
  if (distanceScore > game.highScore) {
    game.highScore = distanceScore;
    writeHighScore(game.highScore);
    beep(game, "best");
  } else {
    beep(game, "crash");
  }
}

function maybeSpawnObstacle(game: Game): void {
  const last = game.slices[game.slices.length - 1];
  if (!last) return;
  const gapTop = last.top;
  const gapBottom = game.height - last.bottom;
  const gap = gapBottom - gapTop;
  if (gap < 70) return;

  const h = 10 + Math.floor(Math.random() * 16);
  const pad = 10;
  const y = gapTop + pad + Math.random() * Math.max(4, gap - h - pad * 2);
  game.obstacles.push({
    x: game.width + 8,
    y: Math.floor(y),
    w: 8 + Math.floor(Math.random() * 6),
    h,
  });
}

export function update(game: Game, dt: number): void {
  const step = Math.min(dt, 0.05);
  game.time += step;
  if (game.flash > 0) game.flash = Math.max(0, game.flash - step);

  if (game.phase === "start") {
    if (!game.reducedMotion) {
      game.heliY = game.height * 0.45 + Math.sin(game.time * 3.4) * 5;
      game.rotor += step * 18;
    }
    return;
  }

  if (game.phase === "paused") return;

  if (game.phase === "over") {
    game.heliVy += GRAVITY * step;
    game.heliY += game.heliVy * step;
    const floor = game.height - 12;
    if (game.heliY > floor) {
      game.heliY = floor;
      game.heliVy = 0;
    }
    return;
  }

  // play
  if (game.thrusting) {
    game.heliVy += THRUST * step;
  } else {
    game.heliVy += GRAVITY * step;
  }
  game.heliVy = clamp(game.heliVy, MAX_RISE, MAX_FALL);
  game.heliY += game.heliVy * step;
  game.rotor += step * (game.thrusting ? 28 : 14);

  const speed = scrollSpeed(game.distance);
  const travel = speed * step;
  game.distance += travel;
  game.score = Math.floor(game.distance);

  game.scrollAcc += travel;
  while (game.scrollAcc >= SLICE_W) {
    game.scrollAcc -= SLICE_W;
    game.slices.shift();
    const prev = game.slices[game.slices.length - 1] ?? {
      top: 40,
      bottom: 40,
    };
    game.slices.push(makeSlice(prev, game.distance));
  }

  for (const ob of game.obstacles) {
    ob.x -= travel;
  }
  game.obstacles = game.obstacles.filter((ob) => ob.x + ob.w > -12);

  game.spawnDist -= travel;
  if (game.spawnDist <= 0) {
    maybeSpawnObstacle(game);
    const denser = Math.max(70, 200 - game.distance * 0.02);
    game.spawnDist = denser + Math.random() * 40;
  }

  if (hitsCave(game) || hitsObstacle(game)) {
    endGame(game);
  }
}

function drawCave(ctx: CanvasRenderingContext2D, game: Game): void {
  ctx.fillStyle = "#07110e";
  ctx.fillRect(0, 0, game.width, game.height);

  // dim atmosphere
  ctx.fillStyle = "#0d1c18";
  ctx.fillRect(0, 0, game.width, game.height);

  ctx.fillStyle = "#1f3d32";
  for (let i = 0; i < game.slices.length; i += 1) {
    const slice = game.slices[i];
    if (!slice) continue;
    const x = i * SLICE_W;
    ctx.fillRect(x, 0, SLICE_W + 1, slice.top);
    ctx.fillRect(x, game.height - slice.bottom, SLICE_W + 1, slice.bottom);
  }

  // rock edge highlight
  ctx.fillStyle = "#3f6b55";
  for (let i = 0; i < game.slices.length; i += 1) {
    const slice = game.slices[i];
    if (!slice) continue;
    const x = i * SLICE_W;
    ctx.fillRect(x, Math.max(0, slice.top - 2), SLICE_W + 1, 2);
    ctx.fillRect(x, game.height - slice.bottom, SLICE_W + 1, 2);
  }

  // speckles for depth
  if (!game.reducedMotion) {
    ctx.fillStyle = "rgba(255,255,255,0.05)";
    for (let i = 0; i < 18; i += 1) {
      const sx = ((i * 47 + Math.floor(game.distance * 0.3)) % game.width);
      const sy = (i * 37) % game.height;
      ctx.fillRect(sx, sy, 1, 1);
    }
  }
}

function drawObstacles(ctx: CanvasRenderingContext2D, game: Game): void {
  for (const ob of game.obstacles) {
    ctx.fillStyle = "#c44b3a";
    ctx.fillRect(ob.x, ob.y, ob.w, ob.h);
    ctx.fillStyle = "#e87968";
    ctx.fillRect(ob.x, ob.y, ob.w, 2);
    ctx.fillStyle = "#7a2418";
    ctx.fillRect(ob.x, ob.y + ob.h - 2, ob.w, 2);
  }
}

function drawHeli(ctx: CanvasRenderingContext2D, game: Game): void {
  const x = HELI_X;
  const y = game.heliY;
  const blade = Math.floor(game.rotor) % 2 === 0;

  ctx.save();
  // rotor
  ctx.fillStyle = "#ffe66d";
  if (blade) ctx.fillRect(x - 2, y, HELI_W + 4, 2);
  else ctx.fillRect(x + 4, y, HELI_W - 4, 2);
  // mast
  ctx.fillStyle = "#d4c24a";
  ctx.fillRect(x + HELI_W / 2 - 1, y + 2, 2, 3);
  // body
  ctx.fillStyle = "#ffe400";
  ctx.fillRect(x + 2, y + 4, HELI_W - 4, 5);
  // cabin
  ctx.fillStyle = "#9ad9ff";
  ctx.fillRect(x + HELI_W - 8, y + 5, 5, 3);
  // skids
  ctx.fillStyle = "#c9b53a";
  ctx.fillRect(x + 1, y + HELI_H - 1, HELI_W - 2, 1);
  // tail
  ctx.fillStyle = "#ffe400";
  ctx.fillRect(x - 4, y + 5, 6, 2);
  ctx.fillRect(x - 5, y + 3, 2, 5);
  // thrust puff
  if (game.thrusting && !game.reducedMotion) {
    ctx.fillStyle = "rgba(255, 228, 138, 0.55)";
    ctx.fillRect(x + 4, y + HELI_H, 3, 3);
    ctx.fillRect(x + 10, y + HELI_H + 1, 2, 2);
  }
  ctx.restore();
}

function drawCenteredText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  color: string,
  fontFamily: string,
): void {
  ctx.font = `${size}px ${fontFamily}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.lineJoin = "round";
  ctx.strokeStyle = "#04100c";
  ctx.lineWidth = Math.max(2, size * 0.22);
  ctx.strokeText(text, x, y);
  ctx.fillStyle = color;
  ctx.fillText(text, x, y);
}

function drawPanel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  ctx.fillStyle = "rgba(4, 16, 12, 0.82)";
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = "#ffe66d";
  ctx.lineWidth = 2;
  ctx.strokeRect(x + 1, y + 1, w - 2, h - 2);
}

export function draw(
  ctx: CanvasRenderingContext2D,
  game: Game,
  fontFamily: string,
): void {
  ctx.imageSmoothingEnabled = false;
  drawCave(ctx, game);
  drawObstacles(ctx, game);
  drawHeli(ctx, game);

  if (game.flash > 0) {
    ctx.fillStyle = `rgba(255,120,90,${Math.min(0.55, game.flash * 2.4)})`;
    ctx.fillRect(0, 0, game.width, game.height);
  }

  if (game.phase === "play" || game.phase === "paused") {
    drawCenteredText(
      ctx,
      String(game.score),
      game.width / 2,
      18,
      12,
      "#ffffff",
      fontFamily,
    );
  }

  if (game.phase === "start") {
    drawPanel(ctx, 36, 48, game.width - 72, 104);
    drawCenteredText(ctx, "HELICOPTER", game.width / 2, 72, 12, "#ffe66d", fontFamily);
    drawCenteredText(ctx, "CAVE", game.width / 2, 92, 12, "#ffe66d", fontFamily);
    drawCenteredText(
      ctx,
      "HOLD TO RISE",
      game.width / 2,
      118,
      8,
      "#ffffff",
      fontFamily,
    );
    drawCenteredText(
      ctx,
      "RELEASE TO FALL",
      game.width / 2,
      134,
      8,
      "#ffffff",
      fontFamily,
    );
  }

  if (game.phase === "paused") {
    drawPanel(ctx, 70, 78, game.width - 140, 44);
    drawCenteredText(ctx, "PAUSED", game.width / 2, 100, 12, "#ffe66d", fontFamily);
  }

  if (game.phase === "over") {
    drawPanel(ctx, 36, 42, game.width - 72, 116);
    drawCenteredText(ctx, "GAME OVER", game.width / 2, 64, 11, "#ffb4a2", fontFamily);
    drawCenteredText(
      ctx,
      `SCORE ${game.score}`,
      game.width / 2,
      88,
      9,
      "#ffffff",
      fontFamily,
    );
    drawCenteredText(
      ctx,
      `BEST ${game.highScore}`,
      game.width / 2,
      108,
      9,
      "#ffe66d",
      fontFamily,
    );
    drawCenteredText(
      ctx,
      "HOLD TO RETRY",
      game.width / 2,
      134,
      8,
      "#ffffff",
      fontFamily,
    );
  }
}
