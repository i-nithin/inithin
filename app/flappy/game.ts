export type Phase = "start" | "play" | "paused" | "over";

export type Pipe = {
  x: number;
  gapY: number;
  scored: boolean;
};

export type Cloud = {
  x: number;
  y: number;
  w: number;
  speed: number;
};

export type Game = {
  width: number;
  height: number;
  phase: Phase;
  score: number;
  highScore: number;
  birdY: number;
  birdVy: number;
  birdAngle: number;
  wing: number;
  pipes: Pipe[];
  clouds: Cloud[];
  groundX: number;
  spawnIn: number;
  time: number;
  flash: number;
  reducedMotion: boolean;
  soundEnabled: boolean;
};

export const WORLD_W = 288;
export const WORLD_H = 512;
export const BIRD_X = 72;
export const BIRD_SIZE = 17;
export const PIPE_W = 52;
export const PIPE_GAP = 118;
export const GROUND_H = 96;
export const GRAVITY = 980;
export const FLAP_V = -290;
export const SCROLL = 118;
export const PIPE_SPACING = 168;
export const HIGH_SCORE_KEY = "inithin-flappy-high";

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

function seedClouds(width: number, height: number): Cloud[] {
  return [
    { x: 20, y: 56, w: 48, speed: 12 },
    { x: 140, y: 92, w: 36, speed: 8 },
    { x: 220, y: 40, w: 42, speed: 16 },
    { x: 80, y: height * 0.28, w: 30, speed: 10 },
  ];
}

export function createGame(reducedMotion = false): Game {
  const highScore = readHighScore();
  return {
    width: WORLD_W,
    height: WORLD_H,
    phase: "start",
    score: 0,
    highScore,
    birdY: WORLD_H * 0.22,
    birdVy: 0,
    birdAngle: 0,
    wing: 0,
    pipes: [],
    clouds: seedClouds(WORLD_W, WORLD_H),
    groundX: 0,
    spawnIn: 0,
    time: 0,
    flash: 0,
    reducedMotion,
    soundEnabled: false,
  };
}

export function resetRun(game: Game): void {
  game.score = 0;
  game.birdY = game.height * 0.42;
  game.birdVy = 0;
  game.birdAngle = 0;
  game.wing = 0;
  game.pipes = [];
  game.groundX = 0;
  game.spawnIn = 0.9;
  game.flash = 0;
  game.phase = "play";
  flap(game, false);
}

export function returnToStart(game: Game): void {
  game.score = 0;
  game.birdY = game.height * 0.22;
  game.birdVy = 0;
  game.birdAngle = 0;
  game.wing = 0;
  game.pipes = [];
  game.groundX = 0;
  game.spawnIn = 0;
  game.flash = 0;
  game.phase = "start";
}

function makePipe(game: Game, x: number): Pipe {
  const playable = game.height - GROUND_H;
  const margin = 56;
  const gapSpan = playable - PIPE_GAP - margin * 2;
  const gapY = margin + Math.random() * Math.max(8, gapSpan);
  return { x, gapY, scored: false };
}

export function flap(game: Game, playSound = true): void {
  if (game.phase === "paused") return;
  if (game.phase === "over") {
    resetRun(game);
    if (playSound) beep(game, "restart");
    return;
  }
  if (game.phase === "start") {
    resetRun(game);
    if (playSound) beep(game, "flap");
    return;
  }
  game.birdVy = FLAP_V;
  game.wing = 0.12;
  if (playSound) beep(game, "flap");
}

export function togglePause(game: Game): void {
  if (game.phase === "play") game.phase = "paused";
  else if (game.phase === "paused") game.phase = "play";
}

export function setPaused(game: Game, paused: boolean): void {
  if (paused && game.phase === "play") game.phase = "paused";
  if (!paused && game.phase === "paused") game.phase = "play";
}

type BeepKind = "flap" | "score" | "hit" | "restart";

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
    flap: { f: 620, t: 0.05, type: "square" },
    score: { f: 880, t: 0.08, type: "square" },
    hit: { f: 140, t: 0.18, type: "sawtooth" },
    restart: { f: 440, t: 0.06, type: "triangle" },
  };
  const tone = tones[kind];
  osc.type = tone.type;
  osc.frequency.setValueAtTime(tone.f, now);
  gain.gain.setValueAtTime(0.045, now);
  gain.gain.exponentialRampToValueAtTime(0.001, now + tone.t);
  osc.start(now);
  osc.stop(now + tone.t + 0.02);
}

function birdRect(game: Game): { x: number; y: number; w: number; h: number } {
  const pad = 2;
  return {
    x: BIRD_X + pad,
    y: game.birdY + pad,
    w: BIRD_SIZE - pad * 2,
    h: BIRD_SIZE - pad * 2,
  };
}

function hitsPipe(game: Game, pipe: Pipe): boolean {
  const bird = birdRect(game);
  if (bird.x + bird.w < pipe.x || bird.x > pipe.x + PIPE_W) return false;
  const topH = pipe.gapY;
  const bottomY = pipe.gapY + PIPE_GAP;
  if (bird.y < topH) return true;
  if (bird.y + bird.h > bottomY) return true;
  return false;
}

function endGame(game: Game): void {
  if (game.phase === "over") return;
  game.phase = "over";
  game.flash = 0.18;
  if (game.score > game.highScore) {
    game.highScore = game.score;
    writeHighScore(game.highScore);
  }
  beep(game, "hit");
}

export function update(game: Game, dt: number): void {
  const step = Math.min(dt, 0.05);
  game.time += step;
  if (game.flash > 0) game.flash = Math.max(0, game.flash - step);

  if (game.phase === "start") {
    // Keep the bird above the title panel so it stays visible.
    game.birdY = game.height * 0.22 + (game.reducedMotion ? 0 : Math.sin(game.time * 4.2) * 6);
    if (!game.reducedMotion) {
      game.wing = (Math.sin(game.time * 14) + 1) * 0.5;
      game.groundX = (game.groundX - SCROLL * 0.35 * step) % 24;
      for (const cloud of game.clouds) {
        cloud.x -= cloud.speed * step;
        if (cloud.x + cloud.w < -10) cloud.x = game.width + 10;
      }
    }
    return;
  }

  if (game.phase === "paused" || game.phase === "over") {
    if (game.phase === "over") {
      game.birdVy += GRAVITY * step;
      game.birdY += game.birdVy * step;
      const floor = game.height - GROUND_H - BIRD_SIZE;
      if (game.birdY > floor) {
        game.birdY = floor;
        game.birdVy = 0;
      }
      game.birdAngle = Math.min(1.4, game.birdAngle + step * 4);
    }
    return;
  }

  // play
  game.birdVy += GRAVITY * step;
  game.birdY += game.birdVy * step;
  game.birdAngle = Math.max(-0.55, Math.min(1.35, game.birdVy / 420));
  if (game.wing > 0) game.wing = Math.max(0, game.wing - step);
  else if (!game.reducedMotion) game.wing = (Math.sin(game.time * 18) + 1) * 0.35;

  game.groundX = (game.groundX - SCROLL * step) % 24;
  if (!game.reducedMotion) {
    for (const cloud of game.clouds) {
      cloud.x -= cloud.speed * step;
      if (cloud.x + cloud.w < -10) cloud.x = game.width + 10;
    }
  }

  game.spawnIn -= step;
  if (game.spawnIn <= 0) {
    const last = game.pipes[game.pipes.length - 1];
    const x = last ? last.x + PIPE_SPACING : game.width + 20;
    game.pipes.push(makePipe(game, x));
    game.spawnIn = PIPE_SPACING / SCROLL;
  }

  for (const pipe of game.pipes) {
    pipe.x -= SCROLL * step;
    if (!pipe.scored && pipe.x + PIPE_W < BIRD_X) {
      pipe.scored = true;
      game.score += 1;
      beep(game, "score");
    }
  }
  game.pipes = game.pipes.filter((pipe) => pipe.x + PIPE_W > -40);

  const floor = game.height - GROUND_H - BIRD_SIZE;
  if (game.birdY < -4 || game.birdY > floor) {
    endGame(game);
    return;
  }
  for (const pipe of game.pipes) {
    if (hitsPipe(game, pipe)) {
      endGame(game);
      return;
    }
  }
}

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawSky(ctx: CanvasRenderingContext2D, game: Game): void {
  const g = ctx.createLinearGradient(0, 0, 0, game.height - GROUND_H);
  g.addColorStop(0, "#6ad1da");
  g.addColorStop(1, "#9ee0e6");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, game.width, game.height - GROUND_H);

  ctx.fillStyle = "rgba(255,255,255,0.85)";
  for (const cloud of game.clouds) {
    ctx.fillRect(cloud.x, cloud.y, cloud.w, 10);
    ctx.fillRect(cloud.x + 8, cloud.y - 8, cloud.w * 0.55, 10);
    ctx.fillRect(cloud.x + cloud.w * 0.35, cloud.y + 4, cloud.w * 0.45, 8);
  }
}

function drawPipe(ctx: CanvasRenderingContext2D, pipe: Pipe, height: number): void {
  const topH = pipe.gapY;
  const bottomY = pipe.gapY + PIPE_GAP;
  const bottomH = height - GROUND_H - bottomY;

  const body = "#5aa318";
  const lip = "#73bf2e";
  const edge = "#2f5d0c";

  // top body
  ctx.fillStyle = body;
  ctx.fillRect(pipe.x + 4, 0, PIPE_W - 8, topH - 18);
  ctx.fillStyle = lip;
  ctx.fillRect(pipe.x, topH - 22, PIPE_W, 22);
  ctx.fillStyle = edge;
  ctx.fillRect(pipe.x, topH - 22, 3, 22);
  ctx.fillRect(pipe.x + PIPE_W - 3, topH - 22, 3, 22);
  ctx.fillRect(pipe.x + 4, 0, 3, topH - 18);

  // bottom body
  ctx.fillStyle = body;
  ctx.fillRect(pipe.x + 4, bottomY + 18, PIPE_W - 8, Math.max(0, bottomH - 18));
  ctx.fillStyle = lip;
  ctx.fillRect(pipe.x, bottomY, PIPE_W, 22);
  ctx.fillStyle = edge;
  ctx.fillRect(pipe.x, bottomY, 3, 22);
  ctx.fillRect(pipe.x + PIPE_W - 3, bottomY, 3, 22);
  ctx.fillRect(pipe.x + 4, bottomY + 18, 3, Math.max(0, bottomH - 18));
}

function drawGround(ctx: CanvasRenderingContext2D, game: Game): void {
  const y = game.height - GROUND_H;
  ctx.fillStyle = "#ded895";
  ctx.fillRect(0, y, game.width, GROUND_H);
  ctx.fillStyle = "#73bf2e";
  ctx.fillRect(0, y, game.width, 14);
  ctx.fillStyle = "#558022";
  ctx.fillRect(0, y + 14, game.width, 4);

  ctx.fillStyle = "#c9a85a";
  for (let x = game.groundX; x < game.width + 24; x += 24) {
    ctx.fillRect(x, y + 28, 12, 6);
    ctx.fillRect(x + 8, y + 48, 10, 5);
    ctx.fillRect(x + 2, y + 68, 14, 5);
  }
  ctx.fillStyle = "#b8893f";
  ctx.fillRect(0, game.height - 8, game.width, 8);
}

function drawBird(ctx: CanvasRenderingContext2D, game: Game): void {
  const x = BIRD_X;
  const y = game.birdY;
  const wingUp = game.wing > 0.4;

  ctx.save();
  ctx.translate(x + BIRD_SIZE / 2, y + BIRD_SIZE / 2);
  ctx.rotate(game.birdAngle);

  // body
  ctx.fillStyle = "#f7d038";
  ctx.fillRect(-8, -6, 16, 12);
  // belly
  ctx.fillStyle = "#fff3b0";
  ctx.fillRect(-6, 0, 10, 6);
  // wing
  ctx.fillStyle = "#f0b429";
  if (wingUp) ctx.fillRect(-4, -10, 10, 6);
  else ctx.fillRect(-4, 0, 10, 6);
  // beak
  ctx.fillStyle = "#ef7d1b";
  ctx.fillRect(6, -2, 7, 5);
  // eye
  ctx.fillStyle = "#fff";
  ctx.fillRect(2, -6, 5, 5);
  ctx.fillStyle = "#1a1a1a";
  ctx.fillRect(5, -4, 2, 2);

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
  ctx.strokeStyle = "#1a1208";
  ctx.lineWidth = Math.max(3, size * 0.22);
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
  ctx.fillStyle = "rgba(20, 14, 8, 0.72)";
  roundRect(ctx, x, y, w, h, 8);
  ctx.fill();
  ctx.strokeStyle = "#ffe28a";
  ctx.lineWidth = 2;
  ctx.stroke();
}

export function draw(
  ctx: CanvasRenderingContext2D,
  game: Game,
  fontFamily: string,
): void {
  ctx.imageSmoothingEnabled = false;
  drawSky(ctx, game);
  for (const pipe of game.pipes) drawPipe(ctx, pipe, game.height);
  drawGround(ctx, game);
  drawBird(ctx, game);

  if (game.flash > 0) {
    ctx.fillStyle = `rgba(255,255,255,${Math.min(0.7, game.flash * 3)})`;
    ctx.fillRect(0, 0, game.width, game.height);
  }

  // score
  if (game.phase === "play" || game.phase === "paused" || game.phase === "over") {
    drawCenteredText(
      ctx,
      String(game.score),
      game.width / 2,
      48,
      28,
      "#ffffff",
      fontFamily,
    );
  }

  if (game.phase === "start") {
    drawPanel(ctx, 28, 200, game.width - 56, 168);
    drawCenteredText(ctx, "FLAPPY", game.width / 2, 238, 22, "#ffe28a", fontFamily);
    drawCenteredText(ctx, "BIRD", game.width / 2, 270, 22, "#ffe28a", fontFamily);
    drawCenteredText(
      ctx,
      "TAP / SPACE",
      game.width / 2,
      312,
      10,
      "#ffffff",
      fontFamily,
    );
    drawCenteredText(
      ctx,
      "TO FLAP",
      game.width / 2,
      334,
      10,
      "#ffffff",
      fontFamily,
    );
  }

  if (game.phase === "paused") {
    drawPanel(ctx, 48, 200, game.width - 96, 88);
    drawCenteredText(ctx, "PAUSED", game.width / 2, 244, 16, "#ffe28a", fontFamily);
  }

  if (game.phase === "over") {
    drawPanel(ctx, 28, 150, game.width - 56, 190);
    drawCenteredText(ctx, "GAME OVER", game.width / 2, 186, 14, "#ffb4a2", fontFamily);
    drawCenteredText(
      ctx,
      `SCORE ${game.score}`,
      game.width / 2,
      222,
      11,
      "#ffffff",
      fontFamily,
    );
    drawCenteredText(
      ctx,
      `BEST ${game.highScore}`,
      game.width / 2,
      250,
      11,
      "#ffe28a",
      fontFamily,
    );
    drawCenteredText(
      ctx,
      "TAP TO RETRY",
      game.width / 2,
      292,
      9,
      "#ffffff",
      fontFamily,
    );
  }
}
