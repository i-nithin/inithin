export type Phase = "start" | "play" | "paused" | "over";

export type BalloonColor = "red" | "cyan" | "lime" | "amber" | "violet";

export type Balloon = {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: BalloonColor;
  points: number;
  sway: number;
  swaySpeed: number;
  popped: boolean;
  popAge: number;
};

export type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
};

export type PopFx = {
  x: number;
  y: number;
  age: number;
  points: number;
};

export type Game = {
  width: number;
  height: number;
  phase: Phase;
  previousPhase: Phase;
  score: number;
  highScore: number;
  lives: number;
  combo: number;
  comboTimer: number;
  timeLeft: number;
  spawnTimer: number;
  nextId: number;
  balloons: Balloon[];
  particles: Particle[];
  pops: PopFx[];
  aimX: number;
  aimY: number;
  aimVisible: boolean;
  flash: number;
  reducedMotion: boolean;
  soundEnabled: boolean;
  time: number;
};

const STORAGE_KEY = "inithin-balloon-high";
export const ROUND_SECONDS = 60;
export const MAX_LIVES = 3;
export const LOGICAL_W = 160;
export const LOGICAL_H = 240;

const PALETTE: Record<BalloonColor, { body: string; shine: string; string: string }> = {
  red: { body: "#e8344a", shine: "#ff9aa8", string: "#c4a574" },
  cyan: { body: "#2ec4b6", shine: "#b8fff6", string: "#c4a574" },
  lime: { body: "#8fce3a", shine: "#d8ff9a", string: "#c4a574" },
  amber: { body: "#f0a202", shine: "#ffe08a", string: "#c4a574" },
  violet: { body: "#7b5ea7", shine: "#d4c2ff", string: "#c4a574" },
};

const COLORS: BalloonColor[] = ["red", "cyan", "lime", "amber", "violet"];

const POINTS: Record<BalloonColor, number> = {
  red: 10,
  cyan: 15,
  lime: 20,
  amber: 25,
  violet: 40,
};

export function loadHighScore(): number {
  if (typeof window === "undefined") return 0;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    const value = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

export function saveHighScore(score: number): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, String(score));
  } catch {
    // Ignore quota / private mode failures.
  }
}

export function createGame(reducedMotion = false): Game {
  return {
    width: LOGICAL_W,
    height: LOGICAL_H,
    phase: "start",
    previousPhase: "start",
    score: 0,
    highScore: loadHighScore(),
    lives: MAX_LIVES,
    combo: 0,
    comboTimer: 0,
    timeLeft: ROUND_SECONDS,
    spawnTimer: 0.4,
    nextId: 1,
    balloons: [],
    particles: [],
    pops: [],
    aimX: LOGICAL_W / 2,
    aimY: LOGICAL_H / 2,
    aimVisible: true,
    flash: 0,
    reducedMotion,
    soundEnabled: false,
    time: 0,
  };
}

export function resetRound(game: Game): void {
  game.phase = "play";
  game.previousPhase = "play";
  game.score = 0;
  game.lives = MAX_LIVES;
  game.combo = 0;
  game.comboTimer = 0;
  game.timeLeft = ROUND_SECONDS;
  game.spawnTimer = 0.35;
  game.balloons = [];
  game.particles = [];
  game.pops = [];
  game.aimX = game.width / 2;
  game.aimY = game.height / 2;
  game.flash = 0;
  game.time = 0;
}

export function togglePause(game: Game): void {
  if (game.phase === "play") {
    game.previousPhase = "play";
    game.phase = "paused";
    return;
  }
  if (game.phase === "paused") {
    game.phase = "play";
  }
}

export function setPausedForVisibility(game: Game, hidden: boolean): void {
  if (hidden) {
    if (game.phase === "play") {
      game.previousPhase = "play";
      game.phase = "paused";
    }
    return;
  }
  // Stay paused until the player unpauses — auto-resume would be jarring.
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function pickColor(score: number): BalloonColor {
  const roll = Math.random();
  if (score < 80) {
    if (roll < 0.4) return "red";
    if (roll < 0.7) return "cyan";
    if (roll < 0.9) return "lime";
    return "amber";
  }
  if (score < 250) {
    if (roll < 0.25) return "red";
    if (roll < 0.5) return "cyan";
    if (roll < 0.72) return "lime";
    if (roll < 0.9) return "amber";
    return "violet";
  }
  return COLORS[Math.floor(Math.random() * COLORS.length)] ?? "red";
}

function spawnBalloon(game: Game): void {
  const color = pickColor(game.score);
  const radius = 7 + Math.random() * 5 + (color === "violet" ? -1.5 : 0);
  const margin = radius + 4;
  const x = margin + Math.random() * (game.width - margin * 2);
  const speedBoost = Math.min(1.8, 1 + game.score / 400);
  game.balloons.push({
    id: game.nextId++,
    x,
    y: game.height + radius + 2,
    vx: (Math.random() - 0.5) * 12,
    vy: -(18 + Math.random() * 14) * speedBoost,
    radius,
    color,
    points: POINTS[color],
    sway: Math.random() * Math.PI * 2,
    swaySpeed: 1.2 + Math.random() * 1.8,
    popped: false,
    popAge: 0,
  });
}

function burstParticles(game: Game, balloon: Balloon): void {
  if (game.reducedMotion) {
    game.particles.push({
      x: balloon.x,
      y: balloon.y,
      vx: 0,
      vy: 0,
      life: 0.2,
      maxLife: 0.2,
      color: PALETTE[balloon.color].shine,
      size: balloon.radius * 0.6,
    });
    return;
  }
  const count = 10 + Math.floor(Math.random() * 6);
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + Math.random() * 0.4;
    const speed = 20 + Math.random() * 40;
    game.particles.push({
      x: balloon.x,
      y: balloon.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.35 + Math.random() * 0.35,
      maxLife: 0.7,
      color: i % 2 === 0 ? PALETTE[balloon.color].body : PALETTE[balloon.color].shine,
      size: 1 + Math.random() * 2,
    });
  }
}

export type SfxKind = "pop" | "miss" | "start" | "over" | "pause";

type AudioSink = (kind: SfxKind) => void;

export function tryPopAt(game: Game, x: number, y: number, playSfx?: AudioSink): boolean {
  if (game.phase !== "play") return false;

  let best: Balloon | null = null;
  let bestDist = Infinity;
  for (const balloon of game.balloons) {
    if (balloon.popped) continue;
    const dx = balloon.x - x;
    const dy = balloon.y - y;
    const dist = Math.hypot(dx, dy);
    const hitRadius = balloon.radius + 3;
    if (dist <= hitRadius && dist < bestDist) {
      best = balloon;
      bestDist = dist;
    }
  }

  if (!best) return false;

  best.popped = true;
  best.popAge = 0;
  game.combo = Math.min(9, game.combo + 1);
  game.comboTimer = 1.6;
  const awarded = best.points * Math.max(1, game.combo);
  game.score += awarded;
  if (game.score > game.highScore) {
    game.highScore = game.score;
    saveHighScore(game.highScore);
  }
  game.pops.push({ x: best.x, y: best.y - best.radius - 6, age: 0, points: awarded });
  burstParticles(game, best);
  playSfx?.("pop");
  return true;
}

function missLife(game: Game, playSfx?: AudioSink): void {
  game.lives -= 1;
  game.combo = 0;
  game.comboTimer = 0;
  game.flash = 0.25;
  playSfx?.("miss");
  if (game.lives <= 0) {
    endGame(game, playSfx);
  }
}

function endGame(game: Game, playSfx?: AudioSink): void {
  game.phase = "over";
  game.previousPhase = "over";
  if (game.score > game.highScore) {
    game.highScore = game.score;
    saveHighScore(game.highScore);
  }
  playSfx?.("over");
}

export function moveAim(game: Game, dx: number, dy: number): void {
  game.aimVisible = true;
  game.aimX = clamp(game.aimX + dx, 4, game.width - 4);
  game.aimY = clamp(game.aimY + dy, 4, game.height - 4);
}

export function setAim(game: Game, x: number, y: number): void {
  game.aimVisible = true;
  game.aimX = clamp(x, 4, game.width - 4);
  game.aimY = clamp(y, 4, game.height - 4);
}

export function update(game: Game, dt: number, playSfx?: AudioSink): void {
  const step = Math.min(0.05, Math.max(0, dt));
  game.time += step;
  if (game.flash > 0) game.flash = Math.max(0, game.flash - step);

  for (const pop of game.pops) pop.age += step;
  game.pops = game.pops.filter((pop) => pop.age < 0.7);

  for (const particle of game.particles) {
    particle.life -= step;
    particle.x += particle.vx * step;
    particle.y += particle.vy * step;
    particle.vy += 40 * step;
  }
  game.particles = game.particles.filter((particle) => particle.life > 0);

  for (const balloon of game.balloons) {
    if (!balloon.popped) continue;
    balloon.popAge += step;
  }
  game.balloons = game.balloons.filter((balloon) => !(balloon.popped && balloon.popAge > 0.18));

  if (game.phase !== "play") return;

  game.timeLeft -= step;
  if (game.timeLeft <= 0) {
    game.timeLeft = 0;
    endGame(game, playSfx);
    return;
  }

  if (game.comboTimer > 0) {
    game.comboTimer -= step;
    if (game.comboTimer <= 0) game.combo = 0;
  }

  game.spawnTimer -= step;
  const spawnInterval = Math.max(0.35, 1.15 - game.score / 350);
  if (game.spawnTimer <= 0 && game.balloons.filter((b) => !b.popped).length < 10) {
    spawnBalloon(game);
    game.spawnTimer = spawnInterval * (0.7 + Math.random() * 0.6);
  }

  const swayScale = game.reducedMotion ? 0.25 : 1;
  for (const balloon of game.balloons) {
    if (balloon.popped) continue;
    balloon.sway += balloon.swaySpeed * step;
    balloon.x += balloon.vx * step + Math.sin(balloon.sway) * 10 * swayScale * step;
    balloon.y += balloon.vy * step;
    balloon.vx += Math.sin(balloon.sway * 0.5) * 4 * step;

    if (balloon.x < balloon.radius + 2) {
      balloon.x = balloon.radius + 2;
      balloon.vx = Math.abs(balloon.vx) * 0.6;
    } else if (balloon.x > game.width - balloon.radius - 2) {
      balloon.x = game.width - balloon.radius - 2;
      balloon.vx = -Math.abs(balloon.vx) * 0.6;
    }
  }

  const escaped = game.balloons.filter((balloon) => !balloon.popped && balloon.y + balloon.radius < -2);
  if (escaped.length > 0) {
    game.balloons = game.balloons.filter((balloon) => !escaped.includes(balloon));
    for (let i = 0; i < escaped.length; i++) {
      missLife(game, playSfx);
      if (game.phase !== "play") break;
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

function drawBalloon(ctx: CanvasRenderingContext2D, balloon: Balloon, time: number): void {
  const palette = PALETTE[balloon.color];
  const scale = balloon.popped ? Math.max(0, 1 - balloon.popAge / 0.18) : 1;
  if (scale <= 0) return;

  ctx.save();
  ctx.translate(balloon.x, balloon.y);
  ctx.scale(scale, scale);

  const knotY = balloon.radius * 0.92;
  ctx.strokeStyle = palette.string;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, knotY);
  const wobble = Math.sin(time * 3 + balloon.sway) * 2;
  ctx.quadraticCurveTo(wobble, knotY + 10, -wobble * 0.5, knotY + 18);
  ctx.stroke();

  ctx.fillStyle = palette.body;
  ctx.beginPath();
  ctx.ellipse(0, 0, balloon.radius * 0.86, balloon.radius, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = palette.shine;
  ctx.beginPath();
  ctx.ellipse(
    -balloon.radius * 0.28,
    -balloon.radius * 0.32,
    balloon.radius * 0.22,
    balloon.radius * 0.3,
    -0.4,
    0,
    Math.PI * 2,
  );
  ctx.fill();

  ctx.fillStyle = palette.body;
  ctx.beginPath();
  ctx.moveTo(-2, knotY - 1);
  ctx.lineTo(2, knotY - 1);
  ctx.lineTo(0, knotY + 3);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawCloud(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  alpha: number,
): void {
  ctx.fillStyle = `rgba(230, 240, 255, ${alpha})`;
  ctx.beginPath();
  ctx.arc(x, y, 6 * scale, 0, Math.PI * 2);
  ctx.arc(x + 7 * scale, y + 1 * scale, 5 * scale, 0, Math.PI * 2);
  ctx.arc(x - 6 * scale, y + 2 * scale, 4.5 * scale, 0, Math.PI * 2);
  ctx.arc(x + 2 * scale, y - 3 * scale, 4 * scale, 0, Math.PI * 2);
  ctx.fill();
}

function drawOverlay(
  ctx: CanvasRenderingContext2D,
  game: Game,
  title: string,
  lines: string[],
  fontFamily: string,
): void {
  ctx.fillStyle = "rgba(8, 12, 28, 0.78)";
  ctx.fillRect(0, 0, game.width, game.height);

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#ffe56a";
  ctx.font = `8px ${fontFamily}`;
  ctx.fillText(title, game.width / 2, game.height * 0.34);

  ctx.fillStyle = "#f4f7ff";
  ctx.font = `5px ${fontFamily}`;
  lines.forEach((line, index) => {
    ctx.fillText(line, game.width / 2, game.height * 0.46 + index * 10);
  });
}

export function draw(ctx: CanvasRenderingContext2D, game: Game, fontFamily: string): void {
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, game.width, game.height);

  const sky = ctx.createLinearGradient(0, 0, 0, game.height);
  sky.addColorStop(0, "#1a2744");
  sky.addColorStop(0.45, "#3d5a80");
  sky.addColorStop(1, "#98c1d9");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, game.width, game.height);

  const drift = game.reducedMotion ? 0 : game.time * 4;
  drawCloud(ctx, 24 + ((drift * 0.2) % 40), 36, 1, 0.35);
  drawCloud(ctx, 110 - ((drift * 0.15) % 30), 58, 0.8, 0.28);
  drawCloud(ctx, 70 + ((drift * 0.1) % 20), 22, 0.6, 0.22);

  // Soft ground strip
  ctx.fillStyle = "#2f6b4f";
  ctx.fillRect(0, game.height - 10, game.width, 10);
  ctx.fillStyle = "#3f8a62";
  for (let i = 0; i < game.width; i += 4) {
    ctx.fillRect(i, game.height - 12, 2, 3);
  }

  for (const balloon of game.balloons) {
    drawBalloon(ctx, balloon, game.time);
  }

  for (const particle of game.particles) {
    const alpha = clamp(particle.life / particle.maxLife, 0, 1);
    ctx.fillStyle = particle.color;
    ctx.globalAlpha = alpha;
    ctx.fillRect(
      Math.round(particle.x),
      Math.round(particle.y),
      Math.max(1, Math.round(particle.size)),
      Math.max(1, Math.round(particle.size)),
    );
    ctx.globalAlpha = 1;
  }

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `5px ${fontFamily}`;
  for (const pop of game.pops) {
    const rise = pop.age * 18;
    ctx.globalAlpha = clamp(1 - pop.age / 0.7, 0, 1);
    ctx.fillStyle = "#fff6a8";
    ctx.fillText(`+${pop.points}`, pop.x, pop.y - rise);
    ctx.globalAlpha = 1;
  }

  if (game.phase === "play" && game.aimVisible) {
    ctx.strokeStyle = "#ffe56a";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(game.aimX - 5, game.aimY);
    ctx.lineTo(game.aimX - 1, game.aimY);
    ctx.moveTo(game.aimX + 1, game.aimY);
    ctx.lineTo(game.aimX + 5, game.aimY);
    ctx.moveTo(game.aimX, game.aimY - 5);
    ctx.lineTo(game.aimX, game.aimY - 1);
    ctx.moveTo(game.aimX, game.aimY + 1);
    ctx.lineTo(game.aimX, game.aimY + 5);
    ctx.stroke();
  }

  if (game.flash > 0) {
    ctx.fillStyle = `rgba(232, 52, 74, ${game.flash * 0.45})`;
    ctx.fillRect(0, 0, game.width, game.height);
  }

  // Cabinet bezel
  ctx.strokeStyle = "#0b1020";
  ctx.lineWidth = 2;
  roundRect(ctx, 1, 1, game.width - 2, game.height - 2, 4);
  ctx.stroke();

  if (game.phase === "start") {
    drawOverlay(ctx, game, "BALLOON POP", ["ENTER OR TAP", "POP TO SCORE"], fontFamily);
  } else if (game.phase === "paused") {
    drawOverlay(ctx, game, "PAUSED", ["P / ESC RESUME"], fontFamily);
  } else if (game.phase === "over") {
    drawOverlay(
      ctx,
      game,
      "GAME OVER",
      [`SCORE ${game.score}`, `BEST ${game.highScore}`, "ENTER / TAP"],
      fontFamily,
    );
  }
}
