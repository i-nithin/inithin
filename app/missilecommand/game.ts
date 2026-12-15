export type Phase = "start" | "play" | "paused" | "over";

export type Vec = { x: number; y: number };

export type City = {
  x: number;
  alive: boolean;
};

export type EnemyMissile = {
  x: number;
  y: number;
  ox: number;
  oy: number;
  tx: number;
  ty: number;
  speed: number;
};

export type PlayerMissile = {
  x: number;
  y: number;
  tx: number;
  ty: number;
  speed: number;
};

export type Explosion = {
  x: number;
  y: number;
  r: number;
  maxR: number;
  life: number;
  maxLife: number;
  fromPlayer: boolean;
};

export type Game = {
  width: number;
  height: number;
  phase: Phase;
  phaseTime: number;
  time: number;
  score: number;
  highScore: number;
  ammo: number;
  maxAmmo: number;
  ammoRegen: number;
  cities: City[];
  baseX: number;
  baseY: number;
  enemies: EnemyMissile[];
  players: PlayerMissile[];
  explosions: Explosion[];
  spawnIn: number;
  survivalAcc: number;
  aimX: number;
  aimY: number;
  shake: number;
  muted: boolean;
  reducedMotion: boolean;
  /** Events consumed by the React shell for SFX. */
  sfx: SfxEvent[];
};

export type SfxEvent = "launch" | "boom" | "city" | "over" | "start" | "pause";

export const WORLD_W = 320;
export const WORLD_H = 200;
const GROUND_Y = 186;
const CITY_Y = 176;
const BASE_Y = 178;
const MAX_AMMO = 10;
const AMMO_REGEN = 1.15;
const STORAGE_KEY = "missilecommand-highscore";

const CITY_XS = [36, 68, 100, 220, 252, 284];

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function dist(ax: number, ay: number, bx: number, by: number) {
  const dx = ax - bx;
  const dy = ay - by;
  return Math.hypot(dx, dy);
}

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

function pushSfx(game: Game, event: SfxEvent) {
  game.sfx.push(event);
}

function makeCities(): City[] {
  return CITY_XS.map((x) => ({ x, alive: true }));
}

export function createGame(reducedMotion = false): Game {
  return {
    width: WORLD_W,
    height: WORLD_H,
    phase: "start",
    phaseTime: 0,
    time: 0,
    score: 0,
    highScore: loadHighScore(),
    ammo: MAX_AMMO,
    maxAmmo: MAX_AMMO,
    ammoRegen: 0,
    cities: makeCities(),
    baseX: WORLD_W / 2,
    baseY: BASE_Y,
    enemies: [],
    players: [],
    explosions: [],
    spawnIn: 1.2,
    survivalAcc: 0,
    aimX: WORLD_W / 2,
    aimY: WORLD_H / 2,
    shake: 0,
    muted: true,
    reducedMotion,
    sfx: [],
  };
}

export function syncHighScore(game: Game) {
  game.highScore = Math.max(game.highScore, loadHighScore());
}

export function resetGame(game: Game) {
  const high = Math.max(game.highScore, loadHighScore());
  const muted = game.muted;
  const reduced = game.reducedMotion;
  const fresh = createGame(reduced);
  Object.assign(game, fresh);
  game.highScore = high;
  game.muted = muted;
}

export function startPlay(game: Game) {
  if (game.phase === "over") {
    if (game.phaseTime < 0.35) return;
    resetGame(game);
  }
  if (game.phase === "start" || game.phase === "over") {
    game.phase = "play";
    game.phaseTime = 0;
    pushSfx(game, "start");
  }
}

export function togglePause(game: Game) {
  if (game.phase === "play") {
    game.phase = "paused";
    game.phaseTime = 0;
    pushSfx(game, "pause");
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

export function setAim(game: Game, x: number, y: number) {
  game.aimX = clamp(x, 4, WORLD_W - 4);
  game.aimY = clamp(y, 8, GROUND_Y - 8);
}

export function nudgeAim(game: Game, dx: number, dy: number) {
  setAim(game, game.aimX + dx, game.aimY + dy);
}

function difficulty(game: Game) {
  // Smooth ramp from play time + score — never discrete waves.
  const t = game.time;
  const s = game.score;
  const spawn = clamp(1.35 - t * 0.012 - s * 0.00035, 0.28, 1.35);
  const speed = 18 + Math.min(42, t * 0.55 + s * 0.012);
  const multi = t > 40 ? (t > 90 ? 3 : 2) : 1;
  return { spawn, speed, multi };
}

function livingCities(game: Game) {
  return game.cities.filter((c) => c.alive);
}

function pickTarget(game: Game): Vec {
  const cities = livingCities(game);
  if (cities.length === 0) {
    return { x: game.baseX, y: game.baseY };
  }
  const city = cities[Math.floor(Math.random() * cities.length)];
  return { x: city.x, y: CITY_Y };
}

function spawnEnemy(game: Game) {
  const { speed, multi } = difficulty(game);
  const count = 1 + (Math.random() < 0.22 && multi > 1 ? 1 : 0) + (Math.random() < 0.12 && multi > 2 ? 1 : 0);
  for (let i = 0; i < count; i++) {
    const target = pickTarget(game);
    const x = 10 + Math.random() * (WORLD_W - 20);
    const y = -4 - Math.random() * 18;
    game.enemies.push({
      x,
      y,
      ox: x,
      oy: y,
      tx: target.x + (Math.random() - 0.5) * 6,
      ty: target.y,
      speed: speed * (0.85 + Math.random() * 0.35),
    });
  }
}

export function fireAt(game: Game, x: number, y: number) {
  if (game.phase === "start") {
    startPlay(game);
    return;
  }
  if (game.phase === "over") {
    startPlay(game);
    return;
  }
  if (game.phase === "paused") {
    setPaused(game, false);
    return;
  }
  if (game.phase !== "play") return;
  if (game.ammo < 1) return;

  setAim(game, x, y);
  const tx = game.aimX;
  const ty = game.aimY;
  game.ammo -= 1;
  game.players.push({
    x: game.baseX,
    y: game.baseY - 4,
    tx,
    ty,
    speed: 140,
  });
  pushSfx(game, "launch");
}

export function fireAtAim(game: Game) {
  fireAt(game, game.aimX, game.aimY);
}

function addExplosion(game: Game, x: number, y: number, fromPlayer: boolean) {
  const maxR = fromPlayer ? 22 : 14;
  game.explosions.push({
    x,
    y,
    r: 2,
    maxR: game.reducedMotion ? maxR * 0.85 : maxR,
    life: 0,
    maxLife: fromPlayer ? 0.85 : 0.55,
    fromPlayer,
  });
  pushSfx(game, "boom");
}

function bumpScore(game: Game, amount: number) {
  game.score += amount;
  if (game.score > game.highScore) {
    game.highScore = game.score;
    saveHighScore(game.highScore);
  }
}

function destroyCity(game: Game, city: City) {
  if (!city.alive) return;
  city.alive = false;
  addExplosion(game, city.x, CITY_Y, false);
  game.shake = game.reducedMotion ? 0 : 6;
  pushSfx(game, "city");
  if (livingCities(game).length === 0) {
    game.phase = "over";
    game.phaseTime = 0;
    pushSfx(game, "over");
  }
}

function moveToward(
  x: number,
  y: number,
  tx: number,
  ty: number,
  speed: number,
  dt: number,
): { x: number; y: number; arrived: boolean } {
  const d = dist(x, y, tx, ty);
  if (d <= speed * dt || d < 0.5) {
    return { x: tx, y: ty, arrived: true };
  }
  const nx = x + ((tx - x) / d) * speed * dt;
  const ny = y + ((ty - y) / d) * speed * dt;
  return { x: nx, y: ny, arrived: false };
}

export function update(game: Game, dt: number) {
  const step = Math.min(dt, 0.05);
  game.phaseTime += step;
  if (game.shake > 0) {
    game.shake = Math.max(0, game.shake - step * 18);
  }

  if (game.phase !== "play") return;

  game.time += step;

  // Ammo regenerates over time.
  if (game.ammo < game.maxAmmo) {
    game.ammoRegen += step;
    if (game.ammoRegen >= AMMO_REGEN) {
      game.ammoRegen -= AMMO_REGEN;
      game.ammo += 1;
    }
  } else {
    game.ammoRegen = 0;
  }

  // Soft survival score so the counter keeps rising while defending.
  game.survivalAcc += step;
  if (game.survivalAcc >= 1) {
    game.survivalAcc -= 1;
    bumpScore(game, livingCities(game).length);
  }

  const { spawn } = difficulty(game);
  game.spawnIn -= step;
  if (game.spawnIn <= 0) {
    spawnEnemy(game);
    game.spawnIn = spawn * (0.75 + Math.random() * 0.5);
  }

  // Player missiles
  const nextPlayers: PlayerMissile[] = [];
  for (const m of game.players) {
    const moved = moveToward(m.x, m.y, m.tx, m.ty, m.speed, step);
    m.x = moved.x;
    m.y = moved.y;
    if (moved.arrived) {
      addExplosion(game, m.x, m.y, true);
    } else {
      nextPlayers.push(m);
    }
  }
  game.players = nextPlayers;

  // Explosions expand then fade
  for (const ex of game.explosions) {
    ex.life += step;
    const t = clamp(ex.life / ex.maxLife, 0, 1);
    const grow = t < 0.55 ? t / 0.55 : 1;
    const shrink = t < 0.55 ? 1 : 1 - (t - 0.55) / 0.45;
    ex.r = ex.maxR * grow * Math.max(0.15, shrink);
  }
  game.explosions = game.explosions.filter((ex) => ex.life < ex.maxLife);

  // Enemy missiles
  const nextEnemies: EnemyMissile[] = [];
  for (const m of game.enemies) {
    let hit = false;
    for (const ex of game.explosions) {
      if (dist(m.x, m.y, ex.x, ex.y) <= ex.r + 1.5) {
        hit = true;
        bumpScore(game, 25);
        break;
      }
    }
    if (hit) continue;

    const moved = moveToward(m.x, m.y, m.tx, m.ty, m.speed, step);
    m.x = moved.x;
    m.y = moved.y;

    if (moved.arrived || m.y >= GROUND_Y - 2) {
      // Impact: destroy nearest living city within blast, else ground boom.
      let closest: City | null = null;
      let best = 28;
      for (const city of game.cities) {
        if (!city.alive) continue;
        const d = Math.abs(city.x - m.x);
        if (d < best) {
          best = d;
          closest = city;
        }
      }
      if (closest) {
        destroyCity(game, closest);
      } else {
        addExplosion(game, m.x, Math.min(m.y, GROUND_Y), false);
        game.shake = game.reducedMotion ? 0 : 3;
      }
      continue;
    }
    nextEnemies.push(m);
  }
  game.enemies = nextEnemies;
}

/* ---------- Drawing ---------- */

const PAL = {
  skyTop: "#050814",
  skyBot: "#0b1a2e",
  ground: "#1a120c",
  groundHi: "#3a2818",
  city: "#38b764",
  cityLit: "#92dc7e",
  cityDead: "#3a3040",
  base: "#94b0c2",
  baseCore: "#ffe66d",
  enemy: "#e43b44",
  player: "#ffe66d",
  boom: "#ffcd75",
  boomHot: "#ffffff",
  boomCool: "#41a6f6",
  ui: "#ffe400",
  white: "#f4f4f4",
  mute: "#8b90a0",
  danger: "#e43b44",
  aim: "#a0e0ff",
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
  ctx.fillText(text, Math.round(x), Math.round(y));
}

function drawCity(ctx: CanvasRenderingContext2D, x: number, alive: boolean, scale: number) {
  const s = scale;
  const cx = x * s;
  const cy = CITY_Y * s;
  if (!alive) {
    fillRect(ctx, cx - 7 * s, cy + 2 * s, 14 * s, 4 * s, PAL.cityDead);
    fillRect(ctx, cx - 4 * s, cy - 2 * s, 3 * s, 4 * s, PAL.cityDead);
    fillRect(ctx, cx + 1 * s, cy - 1 * s, 4 * s, 3 * s, PAL.cityDead);
    return;
  }
  fillRect(ctx, cx - 8 * s, cy, 16 * s, 6 * s, PAL.city);
  fillRect(ctx, cx - 6 * s, cy - 6 * s, 5 * s, 6 * s, PAL.city);
  fillRect(ctx, cx + 1 * s, cy - 10 * s, 5 * s, 10 * s, PAL.city);
  fillRect(ctx, cx - 5 * s, cy - 4 * s, 2 * s, 2 * s, PAL.cityLit);
  fillRect(ctx, cx + 2 * s, cy - 8 * s, 2 * s, 2 * s, PAL.cityLit);
}

function drawBase(ctx: CanvasRenderingContext2D, game: Game, scale: number) {
  const s = scale;
  const cx = game.baseX * s;
  const cy = game.baseY * s;
  fillRect(ctx, cx - 10 * s, cy, 20 * s, 8 * s, PAL.base);
  fillRect(ctx, cx - 4 * s, cy - 8 * s, 8 * s, 8 * s, PAL.base);
  fillRect(ctx, cx - 2 * s, cy - 12 * s, 4 * s, 4 * s, PAL.baseCore);
}

function drawAim(ctx: CanvasRenderingContext2D, game: Game, scale: number) {
  if (game.phase !== "play" && game.phase !== "paused") return;
  const s = scale;
  const x = Math.round(game.aimX * s);
  const y = Math.round(game.aimY * s);
  const arm = Math.max(4, Math.round(4 * s));
  ctx.strokeStyle = PAL.aim;
  ctx.lineWidth = Math.max(1, Math.round(s));
  ctx.beginPath();
  ctx.moveTo(x - arm, y);
  ctx.lineTo(x + arm, y);
  ctx.moveTo(x, y - arm);
  ctx.lineTo(x, y + arm);
  ctx.stroke();
  fillRect(ctx, x - 1, y - 1, 2, 2, PAL.white);
}

function drawMissileTrail(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: string,
  scale: number,
) {
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1, Math.round(scale));
  ctx.beginPath();
  ctx.moveTo(Math.round(x0 * scale), Math.round(y0 * scale));
  ctx.lineTo(Math.round(x1 * scale), Math.round(y1 * scale));
  ctx.stroke();
}

function drawExplosion(ctx: CanvasRenderingContext2D, ex: Explosion, scale: number) {
  const s = scale;
  const x = Math.round(ex.x * s);
  const y = Math.round(ex.y * s);
  const r = Math.max(1, Math.round(ex.r * s));
  const t = ex.life / ex.maxLife;
  const color = t < 0.35 ? PAL.boomHot : t < 0.7 ? PAL.boom : PAL.boomCool;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  if (!ex.fromPlayer) return;
  ctx.fillStyle = PAL.boomHot;
  ctx.beginPath();
  ctx.arc(x, y, Math.max(1, Math.round(r * 0.45)), 0, Math.PI * 2);
  ctx.fill();
}

export function draw(
  ctx: CanvasRenderingContext2D,
  game: Game,
  width: number,
  height: number,
  fontFamily: string,
) {
  ctx.imageSmoothingEnabled = false;

  const scale = Math.min(width / WORLD_W, height / WORLD_H);
  const boardW = Math.floor(WORLD_W * scale);
  const boardH = Math.floor(WORLD_H * scale);
  const ox = Math.floor((width - boardW) / 2);
  const oy = Math.floor((height - boardH) / 2);

  fillRect(ctx, 0, 0, width, height, "#000000");

  ctx.save();
  const shakeX =
    game.shake > 0 && !game.reducedMotion ? (Math.random() - 0.5) * game.shake * scale : 0;
  const shakeY =
    game.shake > 0 && !game.reducedMotion ? (Math.random() - 0.5) * game.shake * scale : 0;
  ctx.translate(ox + shakeX, oy + shakeY);

  // Sky gradient as bands for a retro feel
  const bands = 8;
  for (let i = 0; i < bands; i++) {
    const t = i / (bands - 1);
    const y0 = Math.floor((GROUND_Y * scale * i) / bands);
    const y1 = Math.floor((GROUND_Y * scale * (i + 1)) / bands);
    const r = Math.round(5 + t * 6);
    const g = Math.round(8 + t * 18);
    const b = Math.round(20 + t * 26);
    fillRect(ctx, 0, y0, boardW, y1 - y0, `rgb(${r},${g},${b})`);
  }

  // Sparse stars
  ctx.fillStyle = "#c0d0e8";
  for (let i = 0; i < 28; i++) {
    const sx = ((i * 47) % WORLD_W) * scale;
    const sy = ((i * 29) % (GROUND_Y - 20)) * scale;
    if (!game.reducedMotion || i % 3 === 0) {
      fillRect(ctx, sx, sy, Math.max(1, Math.round(scale)), Math.max(1, Math.round(scale)), "#c0d0e8");
    }
  }

  // Ground
  fillRect(ctx, 0, GROUND_Y * scale, boardW, boardH - GROUND_Y * scale, PAL.ground);
  fillRect(ctx, 0, GROUND_Y * scale, boardW, 3 * scale, PAL.groundHi);

  for (const city of game.cities) {
    drawCity(ctx, city.x, city.alive, scale);
  }
  drawBase(ctx, game, scale);

  for (const m of game.enemies) {
    drawMissileTrail(ctx, m.ox, m.oy, m.x, m.y, "rgba(228,59,68,0.45)", scale);
    fillRect(ctx, m.x * scale - scale, m.y * scale - scale, 2 * scale, 2 * scale, PAL.enemy);
  }

  for (const m of game.players) {
    drawMissileTrail(ctx, game.baseX, game.baseY - 4, m.x, m.y, "rgba(255,230,109,0.45)", scale);
    fillRect(ctx, m.x * scale - scale, m.y * scale - scale, 2 * scale, 2 * scale, PAL.player);
  }

  for (const ex of game.explosions) {
    drawExplosion(ctx, ex, scale);
  }

  drawAim(ctx, game, scale);

  // In-world HUD strip: ammo pips
  const pipW = 4 * scale;
  const pipH = 4 * scale;
  const pipGap = 2 * scale;
  const ammoLabel = "AMMO";
  ctx.fillStyle = PAL.ui;
  ctx.font = `${Math.max(7, Math.floor(7 * scale))}px ${fontFamily}`;
  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillText(ammoLabel, 6 * scale, 6 * scale);
  for (let i = 0; i < game.maxAmmo; i++) {
    const filled = i < game.ammo;
    fillRect(
      ctx,
      6 * scale + i * (pipW + pipGap),
      16 * scale,
      pipW,
      pipH,
      filled ? PAL.player : "#2a3040",
    );
  }

  const citiesLeft = livingCities(game).length;
  ctx.textAlign = "right";
  ctx.fillStyle = PAL.ui;
  ctx.fillText(`CITIES ${citiesLeft}`, boardW - 6 * scale, 6 * scale);

  ctx.restore();

  const cx = width / 2;
  const titleSize = Math.max(14, Math.floor(boardW * 0.055));
  const bodySize = Math.max(9, Math.floor(boardW * 0.028));

  if (game.phase === "start") {
    fillRect(ctx, 0, 0, width, height, "rgba(0,0,0,0.5)");
    drawCenteredText(ctx, "MISSILE COMMAND", cx, height * 0.3, titleSize, PAL.ui, fontFamily);
    drawCenteredText(
      ctx,
      "DEFEND THE CITIES",
      cx,
      height * 0.3 + titleSize + 14,
      bodySize,
      PAL.white,
      fontFamily,
    );
    drawCenteredText(
      ctx,
      "CLICK / TAP TO FIRE",
      cx,
      height * 0.55,
      bodySize,
      PAL.white,
      fontFamily,
    );
    drawCenteredText(
      ctx,
      "ARROWS AIM · SPACE FIRE",
      cx,
      height * 0.55 + bodySize + 14,
      bodySize,
      PAL.mute,
      fontFamily,
    );
    drawCenteredText(
      ctx,
      "ENTER OR TAP TO START",
      cx,
      height * 0.55 + bodySize * 2 + 30,
      bodySize,
      PAL.ui,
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
    drawCenteredText(ctx, "GAME OVER", cx, height * 0.34, titleSize, PAL.danger, fontFamily);
    drawCenteredText(
      ctx,
      `SCORE ${game.score}`,
      cx,
      height * 0.34 + titleSize + 18,
      bodySize + 2,
      PAL.ui,
      fontFamily,
    );
    drawCenteredText(
      ctx,
      `HI ${game.highScore}`,
      cx,
      height * 0.34 + titleSize + bodySize + 34,
      bodySize,
      PAL.white,
      fontFamily,
    );
    drawCenteredText(
      ctx,
      "ENTER / TAP TO RETRY",
      cx,
      height * 0.68,
      bodySize,
      PAL.white,
      fontFamily,
    );
  }
}
