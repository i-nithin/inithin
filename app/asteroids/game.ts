import { playBoom, playDie, playFire, playThrust } from "./sound";

export type Phase = "start" | "play" | "paused" | "dying" | "over";

export type RockSize = "large" | "medium" | "small";

export type Vec = { x: number; y: number };

export type Ship = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  thrusting: boolean;
  invuln: number;
};

export type Bullet = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
};

export type Rock = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  spin: number;
  size: RockSize;
  radius: number;
  points: number[];
};

export type Spark = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
};

export type Game = {
  w: number;
  h: number;
  phase: Phase;
  score: number;
  high: number;
  lives: number;
  time: number;
  ship: Ship;
  rocks: Rock[];
  bullets: Bullet[];
  sparks: Spark[];
  spawnIn: number;
  fireCool: number;
  fireQueued: boolean;
  dieTime: number;
  keys: {
    left: boolean;
    right: boolean;
    thrust: boolean;
    fire: boolean;
  };
  touch: {
    left: boolean;
    right: boolean;
    thrust: boolean;
    fire: boolean;
  };
  reducedMotion: boolean;
  soundOn: boolean;
};

const STEP = 1 / 60;
const MAX_BULLETS = 6;
const BULLET_LIFE = 0.9;
const FIRE_COOLDOWN = 0.18;
const SHIP_RADIUS = 10;
const ROTATE_SPEED = 4.2;
const THRUST = 220;
const DRAG = 0.992;
const MAX_SPEED = 340;
const INVULN = 2.2;
const START_LIVES = 3;
const HIGH_KEY = "asteroids-highscore";

const ROCK_RADIUS: Record<RockSize, number> = {
  large: 42,
  medium: 24,
  small: 13,
};

const ROCK_SCORE: Record<RockSize, number> = {
  large: 20,
  medium: 50,
  small: 100,
};

const ROCK_SPEED: Record<RockSize, number> = {
  large: 38,
  medium: 62,
  small: 95,
};

export { STEP, HIGH_KEY };

function clamp(n: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, n));
}

function wrap(v: number, max: number) {
  if (max <= 0) return 0;
  return ((v % max) + max) % max;
}

function rand(min: number, max: number) {
  return min + Math.random() * (max - min);
}

function rockVerts(radius: number) {
  const count = 8 + Math.floor(Math.random() * 4);
  const pts: number[] = [];
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const r = radius * rand(0.72, 1.08);
    pts.push(Math.cos(a) * r, Math.sin(a) * r);
  }
  return pts;
}

function makeRock(x: number, y: number, size: RockSize, speedScale = 1): Rock {
  const radius = ROCK_RADIUS[size];
  const speed = ROCK_SPEED[size] * speedScale * rand(0.75, 1.25);
  const dir = rand(0, Math.PI * 2);
  return {
    x,
    y,
    vx: Math.cos(dir) * speed,
    vy: Math.sin(dir) * speed,
    angle: rand(0, Math.PI * 2),
    spin: rand(-1.6, 1.6),
    size,
    radius,
    points: rockVerts(radius),
  };
}

function readHigh(): number {
  if (typeof window === "undefined") return 0;
  try {
    const raw = window.localStorage.getItem(HIGH_KEY);
    const n = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(n) && n > 0 ? n : 0;
  } catch {
    return 0;
  }
}

export function writeHigh(score: number) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(HIGH_KEY, String(score));
  } catch {
    /* ignore quota / private mode */
  }
}

function placeShip(game: Game) {
  game.ship.x = game.w / 2;
  game.ship.y = game.h / 2;
  game.ship.vx = 0;
  game.ship.vy = 0;
  game.ship.angle = -Math.PI / 2;
  game.ship.thrusting = false;
  game.ship.invuln = INVULN;
}

function clearField(game: Game) {
  game.rocks = [];
  game.bullets = [];
  game.sparks = [];
  game.fireCool = 0;
}

function densityFor(score: number, time: number) {
  const fromScore = score / 900;
  const fromTime = time / 90;
  return clamp(1 + fromScore + fromTime, 1, 6);
}

function spawnInterval(game: Game) {
  const d = densityFor(game.score, game.time);
  return clamp(2.8 / d, 0.55, 2.8);
}

function maxRocks(game: Game) {
  const d = densityFor(game.score, game.time);
  return Math.floor(clamp(4 + d * 2.2, 4, 16));
}

function spawnEdgeRock(game: Game) {
  if (game.w < 40 || game.h < 40) return;
  if (game.rocks.length >= maxRocks(game)) return;
  const edge = Math.floor(Math.random() * 4);
  let x = 0;
  let y = 0;
  if (edge === 0) {
    x = rand(0, game.w);
    y = -ROCK_RADIUS.large;
  } else if (edge === 1) {
    x = game.w + ROCK_RADIUS.large;
    y = rand(0, game.h);
  } else if (edge === 2) {
    x = rand(0, game.w);
    y = game.h + ROCK_RADIUS.large;
  } else {
    x = -ROCK_RADIUS.large;
    y = rand(0, game.h);
  }
  const speedScale = 0.85 + densityFor(game.score, game.time) * 0.08;
  game.rocks.push(makeRock(x, y, "large", speedScale));
}

function seedStartRocks(game: Game) {
  const n = 3;
  for (let i = 0; i < n; i++) {
    let x = 0;
    let y = 0;
    let guard = 0;
    do {
      x = rand(0, game.w);
      y = rand(0, game.h);
      guard += 1;
    } while (
      guard < 20 &&
      Math.hypot(x - game.w / 2, y - game.h / 2) < 120
    );
    game.rocks.push(makeRock(x, y, "large", 0.9));
  }
  game.spawnIn = spawnInterval(game);
}

export function createGame(w = 800, h = 600): Game {
  const game: Game = {
    w,
    h,
    phase: "start",
    score: 0,
    high: readHigh(),
    lives: START_LIVES,
    time: 0,
    ship: {
      x: w / 2,
      y: h / 2,
      vx: 0,
      vy: 0,
      angle: -Math.PI / 2,
      thrusting: false,
      invuln: 0,
    },
    rocks: [],
    bullets: [],
    sparks: [],
    spawnIn: 1.2,
    fireCool: 0,
    fireQueued: false,
    dieTime: 0,
    keys: { left: false, right: false, thrust: false, fire: false },
    touch: { left: false, right: false, thrust: false, fire: false },
    reducedMotion: false,
    soundOn: false,
  };
  seedStartRocks(game);
  return game;
}

export function resizeGame(game: Game, w: number, h: number) {
  const pw = Math.max(1, game.w);
  const ph = Math.max(1, game.h);
  const sx = w / pw;
  const sy = h / ph;
  game.w = w;
  game.h = h;
  game.ship.x *= sx;
  game.ship.y *= sy;
  for (const rock of game.rocks) {
    rock.x *= sx;
    rock.y *= sy;
  }
  for (const bullet of game.bullets) {
    bullet.x *= sx;
    bullet.y *= sy;
  }
  for (const spark of game.sparks) {
    spark.x *= sx;
    spark.y *= sy;
  }
}

export function beginGame(game: Game) {
  if (game.phase === "play") return;
  game.phase = "play";
  game.score = 0;
  game.lives = START_LIVES;
  game.time = 0;
  game.dieTime = 0;
  clearField(game);
  game.fireQueued = false;
  placeShip(game);
  seedStartRocks(game);
}

export function togglePause(game: Game) {
  if (game.phase === "play") game.phase = "paused";
  else if (game.phase === "paused") game.phase = "play";
}

function burst(game: Game, x: number, y: number, n: number, speed: number) {
  if (game.reducedMotion) {
    n = Math.min(n, 4);
  }
  for (let i = 0; i < n; i++) {
    const a = rand(0, Math.PI * 2);
    const s = rand(speed * 0.35, speed);
    const life = rand(0.25, 0.7);
    game.sparks.push({
      x,
      y,
      vx: Math.cos(a) * s,
      vy: Math.sin(a) * s,
      life,
      max: life,
    });
  }
}

function fire(game: Game) {
  if (game.fireCool > 0 || game.bullets.length >= MAX_BULLETS) return false;
  const c = Math.cos(game.ship.angle);
  const s = Math.sin(game.ship.angle);
  const nose = SHIP_RADIUS + 2;
  game.bullets.push({
    x: game.ship.x + c * nose,
    y: game.ship.y + s * nose,
    vx: game.ship.vx + c * 420,
    vy: game.ship.vy + s * 420,
    life: BULLET_LIFE,
  });
  game.fireCool = FIRE_COOLDOWN;
  playFire(game.soundOn);
  return true;
}

/** Queue a single shot from a key/pointer down edge (survives brief taps). */
export function queueFire(game: Game) {
  if (game.phase !== "play") return;
  game.fireQueued = true;
}

function hitTest(ax: number, ay: number, ar: number, bx: number, by: number, br: number) {
  const dx = ax - bx;
  const dy = ay - by;
  const r = ar + br;
  return dx * dx + dy * dy <= r * r;
}

function splitRock(game: Game, rock: Rock) {
  game.score += ROCK_SCORE[rock.size];
  if (game.score > game.high) {
    game.high = game.score;
    writeHigh(game.high);
  }
  burst(game, rock.x, rock.y, rock.size === "small" ? 8 : 14, 160);
  playBoom(game.soundOn, rock.size === "large");
  if (rock.size === "large") {
    game.rocks.push(makeRock(rock.x, rock.y, "medium", 1.05));
    game.rocks.push(makeRock(rock.x, rock.y, "medium", 1.05));
  } else if (rock.size === "medium") {
    game.rocks.push(makeRock(rock.x, rock.y, "small", 1.1));
    game.rocks.push(makeRock(rock.x, rock.y, "small", 1.1));
  }
}

function killShip(game: Game) {
  if (game.ship.invuln > 0 || game.phase !== "play") return;
  burst(game, game.ship.x, game.ship.y, 22, 210);
  playDie(game.soundOn);
  game.lives -= 1;
  game.bullets = [];
  if (game.lives <= 0) {
    game.phase = "over";
    if (game.score > game.high) {
      game.high = game.score;
      writeHigh(game.high);
    }
    return;
  }
  game.phase = "dying";
  game.dieTime = 1.1;
}

function respawn(game: Game) {
  placeShip(game);
  game.phase = "play";
  game.dieTime = 0;
}

function wantLeft(game: Game) {
  return game.keys.left || game.touch.left;
}

function wantRight(game: Game) {
  return game.keys.right || game.touch.right;
}

function wantThrust(game: Game) {
  return game.keys.thrust || game.touch.thrust;
}

function wantFire(game: Game) {
  return game.keys.fire || game.touch.fire;
}

export function update(game: Game, dt: number) {
  const capped = Math.min(dt, 0.05);
  let acc = capped;
  let guard = 0;
  while (acc >= STEP && guard < 5) {
    step(game);
    acc -= STEP;
    guard += 1;
  }
}

function step(game: Game) {
  if (game.phase === "start" || game.phase === "paused" || game.phase === "over") {
    for (const rock of game.rocks) {
      rock.x = wrap(rock.x + rock.vx * STEP, game.w);
      rock.y = wrap(rock.y + rock.vy * STEP, game.h);
      rock.angle += rock.spin * STEP;
    }
    for (const spark of game.sparks) {
      spark.x += spark.vx * STEP;
      spark.y += spark.vy * STEP;
      spark.life -= STEP;
    }
    game.sparks = game.sparks.filter((s) => s.life > 0);
    return;
  }

  if (game.phase === "dying") {
    game.dieTime -= STEP;
    for (const rock of game.rocks) {
      rock.x = wrap(rock.x + rock.vx * STEP, game.w);
      rock.y = wrap(rock.y + rock.vy * STEP, game.h);
      rock.angle += rock.spin * STEP;
    }
    for (const spark of game.sparks) {
      spark.x += spark.vx * STEP;
      spark.y += spark.vy * STEP;
      spark.life -= STEP;
    }
    game.sparks = game.sparks.filter((s) => s.life > 0);
    if (game.dieTime <= 0) respawn(game);
    return;
  }

  game.time += STEP;
  const ship = game.ship;

  if (wantLeft(game)) ship.angle -= ROTATE_SPEED * STEP;
  if (wantRight(game)) ship.angle += ROTATE_SPEED * STEP;

  ship.thrusting = wantThrust(game);
  if (ship.thrusting) {
    if (Math.floor(game.time * 20) !== Math.floor((game.time - STEP) * 20)) {
      playThrust(game.soundOn);
    }
    ship.vx += Math.cos(ship.angle) * THRUST * STEP;
    ship.vy += Math.sin(ship.angle) * THRUST * STEP;
    const sp = Math.hypot(ship.vx, ship.vy);
    if (sp > MAX_SPEED) {
      ship.vx = (ship.vx / sp) * MAX_SPEED;
      ship.vy = (ship.vy / sp) * MAX_SPEED;
    }
    if (!game.reducedMotion && Math.random() < 0.55) {
      const back = ship.angle + Math.PI;
      game.sparks.push({
        x: ship.x + Math.cos(back) * 10,
        y: ship.y + Math.sin(back) * 10,
        vx: Math.cos(back) * rand(40, 110) + ship.vx * 0.2,
        vy: Math.sin(back) * rand(40, 110) + ship.vy * 0.2,
        life: 0.18,
        max: 0.18,
      });
    }
  }

  ship.vx *= DRAG;
  ship.vy *= DRAG;
  ship.x = wrap(ship.x + ship.vx * STEP, game.w);
  ship.y = wrap(ship.y + ship.vy * STEP, game.h);
  if (ship.invuln > 0) ship.invuln -= STEP;

  if (game.fireCool > 0) game.fireCool -= STEP;
  if (game.fireQueued || wantFire(game)) {
    if (fire(game)) game.fireQueued = false;
    else if (!wantFire(game)) game.fireQueued = true;
  }

  for (const bullet of game.bullets) {
    bullet.x = wrap(bullet.x + bullet.vx * STEP, game.w);
    bullet.y = wrap(bullet.y + bullet.vy * STEP, game.h);
    bullet.life -= STEP;
  }
  game.bullets = game.bullets.filter((b) => b.life > 0);

  for (const rock of game.rocks) {
    rock.x = wrap(rock.x + rock.vx * STEP, game.w);
    rock.y = wrap(rock.y + rock.vy * STEP, game.h);
    rock.angle += rock.spin * STEP;
  }

  const hit: Rock[] = [];
  for (const bullet of game.bullets) {
    for (const rock of game.rocks) {
      if (hit.includes(rock)) continue;
      if (hitTest(bullet.x, bullet.y, 2, rock.x, rock.y, rock.radius * 0.92)) {
        bullet.life = 0;
        hit.push(rock);
        break;
      }
    }
  }
  if (hit.length > 0) {
    game.rocks = game.rocks.filter((r) => !hit.includes(r));
    for (const rock of hit) splitRock(game, rock);
  }

  if (ship.invuln <= 0) {
    for (const rock of game.rocks) {
      if (hitTest(ship.x, ship.y, SHIP_RADIUS * 0.7, rock.x, rock.y, rock.radius * 0.9)) {
        killShip(game);
        break;
      }
    }
  }

  game.spawnIn -= STEP;
  if (game.spawnIn <= 0) {
    spawnEdgeRock(game);
    game.spawnIn = spawnInterval(game);
  }

  for (const spark of game.sparks) {
    spark.x += spark.vx * STEP;
    spark.y += spark.vy * STEP;
    spark.life -= STEP;
  }
  game.sparks = game.sparks.filter((s) => s.life > 0);
}

export function draw(
  ctx: CanvasRenderingContext2D,
  game: Game,
  fontFamily: string,
) {
  const { w, h } = game;
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, w, h);

  // faint starfield
  ctx.fillStyle = "#1a2433";
  const seed = Math.floor(w * h) % 97;
  for (let i = 0; i < 48; i++) {
    const sx = ((i * 73 + seed * 13) % 1000) / 1000 * w;
    const sy = ((i * 41 + seed * 7) % 1000) / 1000 * h;
    const a = 0.25 + ((i * 17) % 5) * 0.08;
    ctx.globalAlpha = a;
    ctx.fillRect(Math.floor(sx), Math.floor(sy), 2, 2);
  }
  ctx.globalAlpha = 1;

  ctx.lineJoin = "round";
  ctx.lineCap = "round";

  for (const rock of game.rocks) {
    drawRock(ctx, rock);
  }

  for (const bullet of game.bullets) {
    ctx.fillStyle = "#ffe566";
    ctx.beginPath();
    ctx.arc(bullet.x, bullet.y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  for (const spark of game.sparks) {
    const a = clamp(spark.life / spark.max, 0, 1);
    ctx.globalAlpha = a;
    ctx.fillStyle = "#9ad4ff";
    ctx.fillRect(spark.x - 1, spark.y - 1, 2, 2);
  }
  ctx.globalAlpha = 1;

  if (game.phase === "play" || game.phase === "paused") {
    const blink = game.ship.invuln > 0 && Math.floor(game.ship.invuln * 12) % 2 === 0;
    if (!blink) drawShip(ctx, game.ship);
  }

  if (game.phase === "start") drawBanner(ctx, game, fontFamily, "ASTEROIDS", "PRESS ENTER / TAP FIRE", true);
  if (game.phase === "paused") drawBanner(ctx, game, fontFamily, "PAUSED", "P / ESC / TAP TO RESUME", false);
  if (game.phase === "over") {
    drawBanner(
      ctx,
      game,
      fontFamily,
      "GAME OVER",
      `SCORE ${pad(game.score)}`,
      false,
    );
  }
}

function pad(n: number) {
  return String(Math.max(0, Math.floor(n))).padStart(6, "0");
}

function drawRock(ctx: CanvasRenderingContext2D, rock: Rock) {
  ctx.save();
  ctx.translate(rock.x, rock.y);
  ctx.rotate(rock.angle);
  ctx.strokeStyle = "#c8d6e5";
  ctx.lineWidth = 2;
  ctx.beginPath();
  const pts = rock.points;
  for (let i = 0; i < pts.length; i += 2) {
    if (i === 0) ctx.moveTo(pts[i], pts[i + 1]);
    else ctx.lineTo(pts[i], pts[i + 1]);
  }
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

function drawShip(ctx: CanvasRenderingContext2D, ship: Ship) {
  ctx.save();
  ctx.translate(ship.x, ship.y);
  ctx.rotate(ship.angle);
  ctx.strokeStyle = "#7ee0ff";
  ctx.fillStyle = "rgba(126, 224, 255, 0.08)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(14, 0);
  ctx.lineTo(-10, 9);
  ctx.lineTo(-6, 0);
  ctx.lineTo(-10, -9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  if (ship.thrusting) {
    ctx.strokeStyle = "#ffb347";
    ctx.beginPath();
    ctx.moveTo(-6, 0);
    ctx.lineTo(-16 - Math.random() * 4, 0);
    ctx.stroke();
  }
  ctx.restore();
}

function drawBanner(
  ctx: CanvasRenderingContext2D,
  game: Game,
  fontFamily: string,
  title: string,
  subtitle: string,
  showShip: boolean,
) {
  ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
  ctx.fillRect(0, 0, game.w, game.h);

  const titleSize = game.w < 420 ? 16 : 22;
  const subSize = game.w < 420 ? 8 : 10;
  const hintSize = game.w < 420 ? 7 : 8;

  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#7ee0ff";
  ctx.font = `${titleSize}px ${fontFamily}`;
  ctx.fillText(title, game.w / 2, game.h * 0.34);

  if (showShip) {
    const ghost: Ship = {
      x: game.w / 2,
      y: game.h * 0.48,
      vx: 0,
      vy: 0,
      angle: -Math.PI / 2,
      thrusting: Math.floor(performance.now() / 180) % 2 === 0,
      invuln: 0,
    };
    drawShip(ctx, ghost);
  }

  ctx.fillStyle = "#ffe400";
  ctx.font = `${subSize}px ${fontFamily}`;
  ctx.fillText(subtitle, game.w / 2, game.h * 0.62);

  if (game.phase === "start" || game.phase === "over") {
    ctx.fillStyle = "#8a9bb0";
    ctx.font = `${hintSize}px ${fontFamily}`;
    const hint =
      game.w < 420
        ? "A/D TURN  W THRUST  SPACE FIRE"
        : "A/D ROTATE   W THRUST   SPACE FIRE   P PAUSE";
    ctx.fillText(hint, game.w / 2, game.h * 0.74);
    if (game.phase === "over") {
      ctx.fillStyle = "#ffe400";
      ctx.fillText(game.w < 420 ? "TAP FIRE / ENTER" : "ENTER OR TAP FIRE TO RETRY", game.w / 2, game.h * 0.82);
    }
  }
}
