export type Phase = "start" | "play" | "paused" | "over";

export type Rect = {
  x: number;
  y: number;
  w: number;
  h: number;
};

export type Bullet = Rect & {
  vy: number;
  friendly: boolean;
};

export type EnemyKind = "scout" | "raider" | "boss";

export type Enemy = Rect & {
  kind: EnemyKind;
  hp: number;
  score: number;
  col: number;
  row: number;
  flash: number;
};

export type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
};

export type Star = {
  x: number;
  y: number;
  speed: number;
  shade: number;
};

export type Game = {
  width: number;
  height: number;
  phase: Phase;
  score: number;
  highScore: number;
  lives: number;
  playTime: number;
  spawnIn: number;
  player: Rect & { fireWait: number; iframes: number };
  bullets: Bullet[];
  enemies: Enemy[];
  particles: Particle[];
  stars: Star[];
  formation: {
    x: number;
    y: number;
    dir: 1 | -1;
    speed: number;
    drop: number;
    beat: number;
  };
  keys: { left: boolean; right: boolean; fire: boolean };
  touch: { left: boolean; right: boolean; fire: boolean };
  spawnGate: boolean;
  shake: number;
  flash: number;
  reducedMotion: boolean;
  muted: boolean;
  time: number;
};

export const VIEW_W = 224;
export const VIEW_H = 288;
export const STEP = 1 / 60;
export const HIGH_SCORE_KEY = "spaceshooter-highscore";

const PLAYER_W = 14;
const PLAYER_H = 12;
const BULLET_W = 2;
const BULLET_H = 6;
const FORM_COLS = 8;
const FORM_GAP_X = 22;
const FORM_GAP_Y = 18;
const MAX_ENEMIES = 28;

const ENEMY: Record<
  EnemyKind,
  { w: number; h: number; hp: number; score: number; color: string }
> = {
  scout: { w: 12, h: 10, hp: 1, score: 10, color: "#7cff6b" },
  raider: { w: 14, h: 11, hp: 1, score: 20, color: "#ff6b9a" },
  boss: { w: 16, h: 12, hp: 3, score: 50, color: "#ffd24a" },
};

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function overlaps(a: Rect, b: Rect) {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

function loadHighScore(): number {
  if (typeof window === "undefined") return 0;
  try {
    const raw = window.localStorage.getItem(HIGH_SCORE_KEY);
    const value = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

export function persistHighScore(score: number) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(HIGH_SCORE_KEY, String(score));
  } catch {
    // Ignore quota / private-mode failures.
  }
}

function seedStars(game: Game) {
  game.stars = Array.from({ length: 48 }, (_, index) => ({
    x: Math.random() * game.width,
    y: Math.random() * game.height,
    speed: 8 + (index % 3) * 12 + Math.random() * 10,
    shade: 0.35 + (index % 3) * 0.2,
  }));
}

export function createGame(reducedMotion = false): Game {
  const game: Game = {
    width: VIEW_W,
    height: VIEW_H,
    phase: "start",
    score: 0,
    highScore: loadHighScore(),
    lives: 3,
    playTime: 0,
    spawnIn: 0.6,
    player: {
      x: (VIEW_W - PLAYER_W) / 2,
      y: VIEW_H - 28,
      w: PLAYER_W,
      h: PLAYER_H,
      fireWait: 0,
      iframes: 0,
    },
    bullets: [],
    enemies: [],
    particles: [],
    stars: [],
    formation: {
      x: 0,
      y: 28,
      dir: 1,
      speed: 14,
      drop: 0,
      beat: 0,
    },
    keys: { left: false, right: false, fire: false },
    touch: { left: false, right: false, fire: false },
    spawnGate: true,
    shake: 0,
    flash: 0,
    reducedMotion,
    muted: true,
    time: 0,
  };
  seedStars(game);
  return game;
}

function burst(game: Game, x: number, y: number, color: string, count: number) {
  if (game.reducedMotion) {
    game.particles.push({
      x,
      y,
      vx: 0,
      vy: 0,
      life: 0.18,
      color,
    });
    return;
  }
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 20 + Math.random() * 60;
    game.particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 0.25 + Math.random() * 0.35,
      color,
    });
  }
}

function playTone(
  game: Game,
  frequency: number,
  duration: number,
  type: OscillatorType = "square",
  gain = 0.04,
) {
  if (game.muted || typeof window === "undefined") return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;
  try {
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.value = frequency;
    amp.gain.value = gain;
    amp.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
    osc.connect(amp);
    amp.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration);
    window.setTimeout(() => {
      void ctx.close();
    }, duration * 1000 + 40);
  } catch {
    // Audio may be blocked; ignore.
  }
}

/** Smooth 0→∞ ramp from endless play time (seconds). */
function ramp(game: Game) {
  return game.playTime;
}

function pickKind(playTime: number, row: number): EnemyKind {
  const roll = Math.random();
  if (playTime > 55 && row === 0 && roll < 0.28) return "boss";
  if (playTime > 25 && row <= 1 && roll < 0.45) return "raider";
  if (playTime > 12 && roll < 0.28) return "raider";
  return "scout";
}

function formOriginX(game: Game) {
  const totalW = FORM_COLS * FORM_GAP_X;
  return Math.floor((game.width - totalW) / 2) + 4;
}

function makeEnemy(game: Game, col: number, row: number, x: number, y: number): Enemy {
  const kind = pickKind(game.playTime, row);
  const spec = ENEMY[kind];
  const bonus = Math.floor(ramp(game) / 20);
  return {
    kind,
    hp: spec.hp + Math.floor(ramp(game) / 50),
    score: spec.score + bonus * 5,
    col,
    row,
    flash: 0,
    x,
    y,
    w: spec.w,
    h: spec.h,
  };
}

function seedFormation(game: Game) {
  const startX = formOriginX(game);
  game.enemies = [];
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < FORM_COLS; col += 1) {
      game.enemies.push(
        makeEnemy(game, col, row, startX + col * FORM_GAP_X, 36 + row * FORM_GAP_Y),
      );
    }
  }
  game.formation = {
    x: 0,
    y: 0,
    dir: 1,
    speed: 14,
    drop: 0,
    beat: 0,
  };
  game.spawnIn = 0.8;
}

function syncFormationSpeed(game: Game) {
  game.formation.speed = 14 + Math.min(36, ramp(game) * 0.32);
}

function spawnDelay(game: Game) {
  return Math.max(0.28, 1.15 - ramp(game) * 0.018);
}

function maybeSpawn(game: Game, dt: number) {
  game.spawnIn -= dt;
  if (game.spawnIn > 0) return;

  if (game.enemies.length === 0) {
    seedFormation(game);
    syncFormationSpeed(game);
    game.spawnIn = spawnDelay(game);
    return;
  }

  if (game.enemies.length >= MAX_ENEMIES) {
    game.spawnIn = spawnDelay(game);
    return;
  }

  const startX = formOriginX(game);
  const occupied = new Set(game.enemies.map((enemy) => `${enemy.col}:${enemy.row}`));
  const slots: Array<{ col: number; row: number }> = [];
  for (let row = 0; row < 4; row += 1) {
    for (let col = 0; col < FORM_COLS; col += 1) {
      if (!occupied.has(`${col}:${row}`)) slots.push({ col, row });
    }
  }

  if (slots.length === 0) {
    game.spawnIn = spawnDelay(game);
    return;
  }

  const sample = game.enemies[0];
  const drift = sample.x - (startX + sample.col * FORM_GAP_X);

  const batch = Math.min(2 + Math.floor(ramp(game) / 40), slots.length, 4);
  for (let i = 0; i < batch; i += 1) {
    const index = Math.floor(Math.random() * slots.length);
    const slot = slots.splice(index, 1)[0];
    const peer = game.enemies.find((enemy) => enemy.col === slot.col);
    const x = peer ? peer.x : startX + slot.col * FORM_GAP_X + drift;
    const y = 24 + slot.row * FORM_GAP_Y;
    const blocked = game.enemies.some((enemy) =>
      overlaps(
        { x, y, w: 14, h: 12 },
        { x: enemy.x, y: enemy.y, w: enemy.w, h: enemy.h },
      ),
    );
    if (blocked) continue;
    game.enemies.push(makeEnemy(game, slot.col, slot.row, x, y));
  }

  game.spawnIn = spawnDelay(game);
}

export function beginGame(game: Game) {
  game.phase = "play";
  game.score = 0;
  game.lives = 3;
  game.playTime = 0;
  game.bullets = [];
  game.particles = [];
  game.shake = 0;
  game.flash = 0;
  game.player.x = (game.width - PLAYER_W) / 2;
  game.player.y = game.height - 28;
  game.player.fireWait = 0;
  game.player.iframes = 0;
  game.spawnGate = true;
  seedFormation(game);
  playTone(game, 220, 0.08, "square", 0.03);
  playTone(game, 330, 0.1, "square", 0.03);
}

export function togglePause(game: Game) {
  if (game.phase === "play") {
    game.phase = "paused";
    return;
  }
  if (game.phase === "paused") game.phase = "play";
}

function firePlayer(game: Game) {
  if (game.player.fireWait > 0) return;
  const already = game.bullets.some((bullet) => bullet.friendly);
  if (already && ramp(game) < 40) return;
  game.bullets.push({
    x: game.player.x + game.player.w / 2 - BULLET_W / 2,
    y: game.player.y - BULLET_H,
    w: BULLET_W,
    h: BULLET_H,
    vy: -220,
    friendly: true,
  });
  game.player.fireWait = 0.22;
  playTone(game, 660, 0.05, "square", 0.025);
}

function hurtPlayer(game: Game) {
  if (game.player.iframes > 0 || game.phase !== "play") return;
  game.lives -= 1;
  game.player.iframes = 1.4;
  game.shake = game.reducedMotion ? 0 : 0.35;
  game.flash = 0.18;
  burst(
    game,
    game.player.x + game.player.w / 2,
    game.player.y + game.player.h / 2,
    "#7ad7ff",
    14,
  );
  playTone(game, 120, 0.16, "sawtooth", 0.05);
  if (game.lives <= 0) {
    game.phase = "over";
    game.spawnGate = false;
    if (game.score > game.highScore) {
      game.highScore = game.score;
      persistHighScore(game.highScore);
    }
    playTone(game, 90, 0.35, "triangle", 0.05);
    return;
  }
  game.bullets = game.bullets.filter((bullet) => bullet.friendly);
}

function enemyFireChance(game: Game) {
  return Math.min(1.15, 0.18 + ramp(game) * 0.01);
}

function maybeEnemyFire(game: Game, dt: number) {
  if (game.enemies.length === 0) return;
  const chance = enemyFireChance(game) * dt;
  if (Math.random() > chance) return;
  const shooters = game.enemies.filter((enemy) => {
    const blocked = game.enemies.some(
      (other) => other.col === enemy.col && other.row > enemy.row,
    );
    return !blocked;
  });
  if (shooters.length === 0) return;
  const shooter = shooters[Math.floor(Math.random() * shooters.length)];
  game.bullets.push({
    x: shooter.x + shooter.w / 2 - BULLET_W / 2,
    y: shooter.y + shooter.h,
    w: BULLET_W,
    h: BULLET_H,
    vy: 90 + Math.min(90, ramp(game) * 1.1),
    friendly: false,
  });
}

function advanceFormation(game: Game, dt: number) {
  const form = game.formation;
  syncFormationSpeed(game);
  if (form.drop > 0) {
    const stepY = Math.min(form.drop, 48 * dt);
    for (const enemy of game.enemies) enemy.y += stepY;
    form.drop -= stepY;
    return;
  }

  if (game.enemies.length === 0) return;

  form.beat += dt;
  const march = form.speed * (0.85 + Math.sin(form.beat * 6) * 0.08);
  let minX = Infinity;
  let maxX = -Infinity;
  let maxY = 0;
  for (const enemy of game.enemies) {
    enemy.x += form.dir * march * dt;
    minX = Math.min(minX, enemy.x);
    maxX = Math.max(maxX, enemy.x + enemy.w);
    maxY = Math.max(maxY, enemy.y + enemy.h);
  }

  if (minX < 6 || maxX > game.width - 6) {
    form.dir = form.dir === 1 ? -1 : 1;
    form.drop = 8 + Math.min(10, ramp(game) * 0.08);
    for (const enemy of game.enemies) {
      enemy.x = clamp(enemy.x, 6, game.width - enemy.w - 6);
    }
  }

  if (maxY >= game.player.y) {
    game.lives = 0;
    game.phase = "over";
    game.spawnGate = false;
    if (game.score > game.highScore) {
      game.highScore = game.score;
      persistHighScore(game.highScore);
    }
  }
}

export function update(game: Game, dt: number) {
  game.time += dt;
  if (game.shake > 0) game.shake = Math.max(0, game.shake - dt);
  if (game.flash > 0) game.flash = Math.max(0, game.flash - dt);

  if (!game.reducedMotion) {
    for (const star of game.stars) {
      star.y += star.speed * dt;
      if (star.y > game.height) {
        star.y = 0;
        star.x = Math.random() * game.width;
      }
    }
  }

  for (const particle of game.particles) {
    particle.life -= dt;
    particle.x += particle.vx * dt;
    particle.y += particle.vy * dt;
    particle.vy += 40 * dt;
  }
  game.particles = game.particles.filter((particle) => particle.life > 0);

  if (game.phase !== "play") return;

  game.playTime += dt;

  const left = game.keys.left || game.touch.left;
  const right = game.keys.right || game.touch.right;
  const fire = game.keys.fire || game.touch.fire;
  const speed = 128;
  if (left !== right) {
    game.player.x += (left ? -1 : 1) * speed * dt;
  }
  game.player.x = clamp(game.player.x, 4, game.width - game.player.w - 4);

  if (game.player.fireWait > 0) game.player.fireWait -= dt;
  if (game.player.iframes > 0) game.player.iframes -= dt;
  if (fire) firePlayer(game);

  maybeSpawn(game, dt);
  advanceFormation(game, dt);
  if (game.phase !== "play") return;
  maybeEnemyFire(game, dt);

  for (const bullet of game.bullets) {
    bullet.y += bullet.vy * dt;
  }

  for (const bullet of game.bullets) {
    if (!bullet.friendly) continue;
    for (const enemy of game.enemies) {
      if (!overlaps(bullet, enemy)) continue;
      bullet.y = -999;
      enemy.hp -= 1;
      enemy.flash = 0.08;
      if (enemy.hp <= 0) {
        game.score += enemy.score;
        if (game.score > game.highScore) {
          game.highScore = game.score;
          persistHighScore(game.highScore);
        }
        burst(game, enemy.x + enemy.w / 2, enemy.y + enemy.h / 2, ENEMY[enemy.kind].color, 10);
        enemy.y = -999;
        playTone(game, 440 + enemy.row * 40, 0.07, "square", 0.03);
      } else {
        playTone(game, 280, 0.04, "triangle", 0.02);
      }
      break;
    }
  }

  game.enemies = game.enemies.filter((enemy) => enemy.y > -100);
  for (const enemy of game.enemies) {
    if (enemy.flash > 0) enemy.flash -= dt;
  }

  if (game.player.iframes <= 0) {
    for (const bullet of game.bullets) {
      if (bullet.friendly) continue;
      if (overlaps(bullet, game.player)) {
        bullet.y = 9999;
        hurtPlayer(game);
        break;
      }
    }
  }

  if (game.phase === "play" && game.player.iframes <= 0) {
    for (const enemy of game.enemies) {
      if (overlaps(enemy, game.player)) {
        hurtPlayer(game);
        break;
      }
    }
  }

  game.bullets = game.bullets.filter(
    (bullet) => bullet.y + bullet.h > -8 && bullet.y < game.height + 8,
  );
}

function drawShip(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
) {
  ctx.fillStyle = color;
  ctx.fillRect(x + w * 0.45, y, w * 0.1, h * 0.35);
  ctx.fillRect(x + w * 0.2, y + h * 0.3, w * 0.6, h * 0.35);
  ctx.fillRect(x, y + h * 0.55, w, h * 0.3);
  ctx.fillRect(x + w * 0.1, y + h * 0.85, w * 0.2, h * 0.15);
  ctx.fillRect(x + w * 0.7, y + h * 0.85, w * 0.2, h * 0.15);
}

function drawEnemy(
  ctx: CanvasRenderingContext2D,
  enemy: Enemy,
  tick: number,
) {
  const spec = ENEMY[enemy.kind];
  const color = enemy.flash > 0 ? "#ffffff" : spec.color;
  ctx.fillStyle = color;
  const flap = Math.floor(tick * 8) % 2 === 0;
  if (enemy.kind === "scout") {
    ctx.fillRect(enemy.x + 2, enemy.y + 2, enemy.w - 4, enemy.h - 4);
    ctx.fillRect(enemy.x, enemy.y + 4, 2, 3);
    ctx.fillRect(enemy.x + enemy.w - 2, enemy.y + 4, 2, 3);
    ctx.fillRect(enemy.x + 3, enemy.y + enemy.h - 2, 2, flap ? 2 : 0);
    ctx.fillRect(enemy.x + enemy.w - 5, enemy.y + enemy.h - 2, 2, flap ? 2 : 0);
  } else if (enemy.kind === "raider") {
    ctx.fillRect(enemy.x + 1, enemy.y + 1, enemy.w - 2, enemy.h - 3);
    ctx.fillRect(enemy.x, enemy.y + 3, 2, 4);
    ctx.fillRect(enemy.x + enemy.w - 2, enemy.y + 3, 2, 4);
    ctx.fillRect(enemy.x + 4, enemy.y + enemy.h - 2, enemy.w - 8, 2);
  } else {
    ctx.fillRect(enemy.x + 2, enemy.y, enemy.w - 4, 3);
    ctx.fillRect(enemy.x, enemy.y + 3, enemy.w, enemy.h - 5);
    ctx.fillRect(enemy.x + 1, enemy.y + enemy.h - 2, 3, 2);
    ctx.fillRect(enemy.x + enemy.w - 4, enemy.y + enemy.h - 2, 3, 2);
    ctx.fillStyle = "#1a1200";
    ctx.fillRect(enemy.x + 4, enemy.y + 5, 3, 3);
    ctx.fillRect(enemy.x + enemy.w - 7, enemy.y + 5, 3, 3);
  }
}

function fillText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size: number,
  color: string,
  fontFamily: string,
  align: CanvasTextAlign = "center",
) {
  ctx.fillStyle = color;
  ctx.font = `${size}px ${fontFamily}, "Press Start 2P", monospace`;
  ctx.textAlign = align;
  ctx.textBaseline = "top";
  ctx.fillText(text, x, y);
}

export function draw(
  ctx: CanvasRenderingContext2D,
  game: Game,
  fontFamily: string,
) {
  const shakeX =
    game.shake > 0 && !game.reducedMotion ? (Math.random() - 0.5) * 4 : 0;
  const shakeY =
    game.shake > 0 && !game.reducedMotion ? (Math.random() - 0.5) * 4 : 0;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.translate(shakeX, shakeY);

  ctx.fillStyle = "#05070d";
  ctx.fillRect(-4, -4, game.width + 8, game.height + 8);

  for (const star of game.stars) {
    ctx.fillStyle = `rgba(220, 230, 255, ${star.shade})`;
    ctx.fillRect(Math.floor(star.x), Math.floor(star.y), 1, 1);
  }

  ctx.fillStyle = "#0b1220";
  ctx.fillRect(0, 0, game.width, 18);
  fillText(
    ctx,
    String(game.score).padStart(6, "0"),
    6,
    5,
    8,
    "#7ad7ff",
    fontFamily,
    "left",
  );
  fillText(
    ctx,
    `HI ${String(game.highScore).padStart(6, "0")}`,
    game.width - 6,
    5,
    8,
    "#ffd24a",
    fontFamily,
    "right",
  );

  if (game.phase === "play" || game.phase === "paused" || game.phase === "over") {
    for (const enemy of game.enemies) drawEnemy(ctx, enemy, game.time);
    for (const bullet of game.bullets) {
      ctx.fillStyle = bullet.friendly ? "#ffffff" : "#ff6b6b";
      ctx.fillRect(Math.floor(bullet.x), Math.floor(bullet.y), bullet.w, bullet.h);
    }
    for (const particle of game.particles) {
      ctx.globalAlpha = clamp(particle.life * 3, 0, 1);
      ctx.fillStyle = particle.color;
      ctx.fillRect(Math.floor(particle.x), Math.floor(particle.y), 2, 2);
      ctx.globalAlpha = 1;
    }

    const hidePlayer =
      game.phase === "play" && game.player.iframes > 0 && Math.floor(game.time * 12) % 2 === 0;
    if (!hidePlayer) {
      drawShip(ctx, game.player.x, game.player.y, game.player.w, game.player.h, "#7ad7ff");
    }

    for (let i = 0; i < game.lives; i += 1) {
      drawShip(ctx, 8 + i * 16, game.height - 14, 10, 8, "#7ad7ff");
    }
  }

  if (game.phase === "start") {
    fillText(ctx, "SPACE", game.width / 2, 70, 16, "#7ad7ff", fontFamily);
    fillText(ctx, "SHOOTER", game.width / 2, 94, 16, "#ffd24a", fontFamily);
    drawShip(ctx, game.width / 2 - 10, 128, 20, 16, "#7ad7ff");
    fillText(ctx, "PRESS ENTER", game.width / 2, 170, 8, "#ffffff", fontFamily);
    fillText(ctx, "OR TAP FIRE", game.width / 2, 186, 8, "#9aa4b8", fontFamily);
    fillText(ctx, "ARROWS / A D MOVE", game.width / 2, 214, 7, "#7ad7ff", fontFamily);
    fillText(ctx, "SPACE / Z FIRE", game.width / 2, 228, 7, "#7ad7ff", fontFamily);
    fillText(ctx, "P / ESC PAUSE", game.width / 2, 242, 7, "#7ad7ff", fontFamily);
  }

  if (game.phase === "paused") {
    ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
    ctx.fillRect(0, 0, game.width, game.height);
    fillText(ctx, "PAUSED", game.width / 2, game.height / 2 - 12, 14, "#ffd24a", fontFamily);
    fillText(
      ctx,
      "P / ESC TO RESUME",
      game.width / 2,
      game.height / 2 + 12,
      7,
      "#ffffff",
      fontFamily,
    );
  }

  if (game.phase === "over") {
    ctx.fillStyle = "rgba(0, 0, 0, 0.55)";
    ctx.fillRect(0, 80, game.width, 100);
    fillText(ctx, "GAME OVER", game.width / 2, 100, 12, "#ff6b6b", fontFamily);
    fillText(
      ctx,
      `SCORE ${String(game.score).padStart(6, "0")}`,
      game.width / 2,
      128,
      8,
      "#ffffff",
      fontFamily,
    );
    fillText(ctx, "PRESS ENTER", game.width / 2, 152, 8, "#ffd24a", fontFamily);
  }

  if (game.flash > 0) {
    ctx.fillStyle = `rgba(255, 255, 255, ${game.flash * 0.45})`;
    ctx.fillRect(0, 0, game.width, game.height);
  }

  ctx.restore();
}
