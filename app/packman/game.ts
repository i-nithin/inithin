export type Dir = "up" | "down" | "left" | "right";

export type Phase = "ready" | "play" | "dying" | "cleared" | "over";

const WALL = 0;
const EMPTY = 1;
const DOT = 2;
const POWER = 3;
const GATE = 4;

type Cell = 0 | 1 | 2 | 3 | 4;

type Actor = {
  x: number;
  y: number;
  dir: Dir;
  next: Dir;
};

type GhostId = "blinky" | "pinky" | "inky" | "clyde";

type Ghost = Actor & {
  id: GhostId;
  color: string;
  eyes: boolean;
  corner: { x: number; y: number };
  home: { x: number; y: number };
};

export type Game = {
  cols: number;
  rows: number;
  grid: Cell[][];
  template: Cell[][];
  pac: Actor;
  ghosts: Ghost[];
  spawn: { x: number; y: number };
  score: number;
  lives: number;
  level: number;
  dotsLeft: number;
  phase: Phase;
  phaseTime: number;
  time: number;
  frightened: number;
  chain: number;
};

const MAZE = [
  "############################",
  "#............##............#",
  "#.####.#####.##.#####.####.#",
  "#o####.#####.##.#####.####o#",
  "#.####.#####.##.#####.####.#",
  "#..........................#",
  "#.####.##.########.##.####.#",
  "#.####.##.########.##.####.#",
  "#......##....##....##......#",
  "######.##### ## #####.######",
  "     #.##### ## #####.#     ",
  "     #.##          ##.#     ",
  "     #.## ###--### ##.#     ",
  "######.## #      # ##.######",
  "      .   #      #   .      ",
  "######.## #      # ##.######",
  "     #.## ######## ##.#     ",
  "     #.##          ##.#     ",
  "     #.## ######## ##.#     ",
  "######.## ######## ##.######",
  "#............##............#",
  "#.####.#####.##.#####.####.#",
  "#o..##.......P........##..o#",
  "###.##.##.########.##.##.###",
  "#......##....##....##......#",
  "#.##########.##.##########.#",
  "#.##########.##.##########.#",
  "#..........................#",
  "############################",
];

const DIRS: Record<Dir, { x: number; y: number }> = {
  up: { x: 0, y: -1 },
  down: { x: 0, y: 1 },
  left: { x: -1, y: 0 },
  right: { x: 1, y: 0 },
};

const DIR_ORDER: Dir[] = ["up", "left", "down", "right"];

const GHOST_SPECS: Array<{
  id: GhostId;
  color: string;
  x: number;
  y: number;
  dir: Dir;
  corner: { x: number; y: number };
}> = [
  { id: "blinky", color: "#ff2a2a", x: 13, y: 11, dir: "left", corner: { x: 25, y: 1 } },
  { id: "pinky", color: "#ffb8ff", x: 11, y: 11, dir: "right", corner: { x: 2, y: 1 } },
  { id: "inky", color: "#00ffff", x: 15, y: 11, dir: "left", corner: { x: 25, y: 26 } },
  { id: "clyde", color: "#ffb852", x: 13, y: 17, dir: "right", corner: { x: 2, y: 26 } },
];

function mod(n: number, m: number) {
  return ((n % m) + m) % m;
}

function opposite(dir: Dir): Dir {
  if (dir === "up") return "down";
  if (dir === "down") return "up";
  if (dir === "left") return "right";
  return "left";
}

function tileDist(ax: number, ay: number, bx: number, by: number, cols: number) {
  let dx = Math.abs(ax - bx);
  dx = Math.min(dx, cols - dx);
  const dy = ay - by;
  return dx * dx + dy * dy;
}

function countDots(grid: Cell[][]) {
  let n = 0;
  for (const row of grid) {
    for (const cell of row) {
      if (cell === DOT || cell === POWER) n += 1;
    }
  }
  return n;
}

function parseMaze(rows: string[]) {
  const cols = rows[0].length;
  let spawn = { x: 1, y: 1 };
  const grid = rows.map((row, y) => {
    if (row.length !== cols) {
      throw new Error(`Maze row ${y} is ${row.length} wide, expected ${cols}`);
    }
    return [...row].map((ch, x) => {
      if (ch === "P") {
        spawn = { x, y };
        return EMPTY;
      }
      if (ch === "#") return WALL;
      if (ch === ".") return DOT;
      if (ch === "o") return POWER;
      if (ch === "-") return GATE;
      return EMPTY;
    });
  });
  return { grid: grid as Cell[][], spawn, cols, rows: rows.length };
}

function passable(game: Game, tx: number, ty: number) {
  if (ty < 0 || ty >= game.rows) return false;
  const x = mod(Math.round(tx), game.cols);
  const cell = game.grid[ty][x];
  return cell !== WALL && cell !== GATE;
}

function decisionPoint(actor: Actor) {
  const dx = DIRS[actor.dir].x;
  const dy = DIRS[actor.dir].y;
  if (dx > 0) {
    const x = Math.ceil(actor.x - 1e-8);
    return { x, y: Math.round(actor.y), dist: x - actor.x };
  }
  if (dx < 0) {
    const x = Math.floor(actor.x + 1e-8);
    return { x, y: Math.round(actor.y), dist: actor.x - x };
  }
  if (dy > 0) {
    const y = Math.ceil(actor.y - 1e-8);
    return { x: Math.round(actor.x), y, dist: y - actor.y };
  }
  const y = Math.floor(actor.y + 1e-8);
  return { x: Math.round(actor.x), y, dist: actor.y - y };
}

function openDirs(game: Game, actor: Actor, allowReverse: boolean) {
  const x = Math.round(actor.x);
  const y = Math.round(actor.y);
  return DIR_ORDER.filter((dir) => {
    if (!allowReverse && dir === opposite(actor.dir)) return false;
    const step = DIRS[dir];
    return passable(game, x + step.x, y + step.y);
  });
}

function ghostTarget(game: Game, ghost: Ghost) {
  if (ghost.eyes) return ghost.home;
  const px = Math.round(game.pac.x);
  const py = Math.round(game.pac.y);
  if (ghost.id === "blinky") return { x: px, y: py };
  if (ghost.id === "pinky") {
    const step = DIRS[game.pac.dir];
    return { x: px + step.x * 4, y: py + step.y * 4 };
  }
  if (ghost.id === "inky") return { x: px + 2, y: py + 2 };
  const far = tileDist(ghost.x, ghost.y, px, py, game.cols) > 36;
  return far ? { x: px, y: py } : ghost.corner;
}

function chooseGhostDir(game: Game, ghost: Ghost) {
  if (ghost.eyes) {
    const hx = Math.round(ghost.x);
    const hy = Math.round(ghost.y);
    if (hx === ghost.home.x && hy === ghost.home.y) ghost.eyes = false;
  }

  const choices = openDirs(game, ghost, false);
  const dirs = choices.length > 0 ? choices : openDirs(game, ghost, true);
  if (dirs.length === 0) return;

  if (!ghost.eyes && game.frightened > 0) {
    ghost.dir = dirs[Math.floor(Math.random() * dirs.length)];
    return;
  }

  const target = ghostTarget(game, ghost);
  const x = Math.round(ghost.x);
  const y = Math.round(ghost.y);
  let best = dirs[0];
  let bestDist = Infinity;
  for (const dir of dirs) {
    const step = DIRS[dir];
    const dist = tileDist(x + step.x, y + step.y, target.x, target.y, game.cols);
    if (dist < bestDist) {
      bestDist = dist;
      best = dir;
    }
  }
  ghost.dir = best;
}

function steerPac(game: Game) {
  const pac = game.pac;
  const step = DIRS[pac.next];
  const x = Math.round(pac.x);
  const y = Math.round(pac.y);
  if (passable(game, x + step.x, y + step.y)) pac.dir = pac.next;
}

function eatAt(game: Game, tx: number, ty: number) {
  if (ty < 0 || ty >= game.rows) return;
  const x = mod(tx, game.cols);
  const cell = game.grid[ty][x];
  if (cell !== DOT && cell !== POWER) return;
  game.grid[ty][x] = EMPTY;
  game.dotsLeft -= 1;
  if (cell === DOT) {
    game.score += 10;
  } else {
    game.score += 50;
    game.frightened = 6.5;
    game.chain = 0;
    for (const ghost of game.ghosts) {
      if (!ghost.eyes) ghost.dir = opposite(ghost.dir);
    }
  }
  if (game.dotsLeft <= 0) {
    game.phase = "cleared";
    game.phaseTime = 0;
  }
}

function advance(game: Game, actor: Actor, dist: number, onCenter: () => void) {
  let left = dist;
  let guard = 0;
  while (left > 1e-5 && guard++ < 8) {
    if (game.phase !== "play") return;
    const point = decisionPoint(actor);
    const step = DIRS[actor.dir];
    if (point.dist > 1e-4) {
      const move = Math.min(left, point.dist);
      actor.x += step.x * move;
      actor.y += step.y * move;
      actor.x = mod(actor.x, game.cols);
      left -= move;
      continue;
    }
    actor.x = mod(point.x, game.cols);
    actor.y = point.y;
    onCenter();
    if (game.phase !== "play") return;
    const next = DIRS[actor.dir];
    if (!passable(game, Math.round(actor.x) + next.x, Math.round(actor.y) + next.y)) return;
    const move = Math.min(left, 1);
    actor.x += next.x * move;
    actor.y += next.y * move;
    actor.x = mod(actor.x, game.cols);
    left -= move;
  }
}

function speeds(level: number) {
  const n = Math.min(Math.max(level - 1, 0), 8);
  return {
    pac: 5.6 + n * 0.28,
    ghost: 5.1 + n * 0.24,
    fright: 3.15,
    eyes: 10,
  };
}

function touching(game: Game, ghost: Ghost) {
  let dx = Math.abs(game.pac.x - ghost.x);
  dx = Math.min(dx, game.cols - dx);
  const dy = game.pac.y - ghost.y;
  return dx * dx + dy * dy < 0.42;
}

function collide(game: Game) {
  const eaten: Ghost[] = [];
  for (const ghost of game.ghosts) {
    if (ghost.eyes || !touching(game, ghost)) continue;
    if (game.frightened > 0) eaten.push(ghost);
    else {
      game.lives -= 1;
      game.phase = "dying";
      game.phaseTime = 0;
      return;
    }
  }
  for (const ghost of eaten) {
    ghost.eyes = true;
    game.score += 200 * 2 ** Math.min(game.chain, 3);
    game.chain += 1;
  }
}

function placeActors(game: Game, keepNext: boolean) {
  const queued = game.pac.next;
  game.pac.x = game.spawn.x;
  game.pac.y = game.spawn.y;
  game.pac.dir = "left";
  game.pac.next = keepNext ? queued : "left";
  for (const ghost of game.ghosts) {
    const spec = GHOST_SPECS.find((item) => item.id === ghost.id)!;
    ghost.x = spec.x;
    ghost.y = spec.y;
    ghost.dir = spec.dir;
    ghost.next = spec.dir;
    ghost.eyes = false;
  }
  game.frightened = 0;
  game.chain = 0;
}

function makeGhosts(home: { x: number; y: number }): Ghost[] {
  return GHOST_SPECS.map((spec) => ({
    id: spec.id,
    color: spec.color,
    x: spec.x,
    y: spec.y,
    dir: spec.dir,
    next: spec.dir,
    eyes: false,
    corner: spec.corner,
    home,
  }));
}

export function createGame(): Game {
  const parsed = parseMaze(MAZE);
  const template = parsed.grid.map((row) => row.slice());
  const grid = parsed.grid.map((row) => row.slice());
  const game: Game = {
    cols: parsed.cols,
    rows: parsed.rows,
    grid,
    template,
    pac: { x: parsed.spawn.x, y: parsed.spawn.y, dir: "left", next: "left" },
    ghosts: makeGhosts({ x: 13, y: 11 }),
    spawn: parsed.spawn,
    score: 0,
    lives: 3,
    level: 1,
    dotsLeft: countDots(grid),
    phase: "ready",
    phaseTime: 0,
    time: 0,
    frightened: 0,
    chain: 0,
  };
  for (const ghost of game.ghosts) {
    if (!passable(game, ghost.x, ghost.y)) {
      throw new Error(`${ghost.id} starts on a blocked tile`);
    }
  }
  return game;
}

export function setDirection(game: Game, dir: Dir) {
  game.pac.next = dir;
  if (opposite(dir) === game.pac.dir) game.pac.dir = dir;
}

export function resetGame(game: Game) {
  const fresh = createGame();
  Object.assign(game, fresh);
}

export function update(game: Game, dt: number) {
  const step = Math.min(dt, 0.05);
  game.time += step;

  if (game.phase === "ready") {
    game.phaseTime += step;
    if (game.phaseTime >= 1.45) {
      game.phase = "play";
      game.phaseTime = 0;
    }
    return;
  }

  if (game.phase === "dying") {
    game.phaseTime += step;
    if (game.phaseTime >= 0.95) {
      if (game.lives <= 0) game.phase = "over";
      else {
        placeActors(game, true);
        game.phase = "ready";
        game.phaseTime = 0;
      }
    }
    return;
  }

  if (game.phase === "cleared") {
    game.phaseTime += step;
    if (game.phaseTime >= 1.25) {
      game.level += 1;
      game.grid = game.template.map((row) => row.slice());
      game.dotsLeft = countDots(game.grid);
      placeActors(game, true);
      game.phase = "ready";
      game.phaseTime = 0;
    }
    return;
  }

  if (game.phase !== "play") return;

  if (game.frightened > 0) {
    game.frightened = Math.max(0, game.frightened - step);
    if (game.frightened === 0) game.chain = 0;
  }

  const pace = speeds(game.level);
  advance(game, game.pac, pace.pac * step, () => {
    steerPac(game);
    eatAt(game, Math.round(game.pac.x), Math.round(game.pac.y));
  });

  if (game.phase !== "play") return;

  for (const ghost of game.ghosts) {
    const speed = ghost.eyes ? pace.eyes : game.frightened > 0 ? pace.fright : pace.ghost;
    advance(game, ghost, speed * step, () => chooseGhostDir(game, ghost));
  }

  if (game.phase === "play") collide(game);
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

function drawMaze(ctx: CanvasRenderingContext2D, game: Game, tile: number, ox: number, oy: number) {
  const flash = game.phase === "cleared" && Math.floor(game.phaseTime * 10) % 2 === 0;
  ctx.fillStyle = flash ? "#f4f4ff" : "#2121de";
  for (let y = 0; y < game.rows; y++) {
    for (let x = 0; x < game.cols; x++) {
      if (game.grid[y][x] !== WALL) continue;
      ctx.fillRect(ox + x * tile - 0.5, oy + y * tile - 0.5, tile + 1, tile + 1);
    }
  }

  ctx.strokeStyle = flash ? "#9d9dff" : "#8d92ff";
  ctx.lineWidth = Math.max(1, tile * 0.07);
  const edges: Array<[number, number]> = [
    [0, -1],
    [1, 0],
    [0, 1],
    [-1, 0],
  ];
  for (let y = 0; y < game.rows; y++) {
    for (let x = 0; x < game.cols; x++) {
      if (game.grid[y][x] !== WALL) continue;
      for (const [dx, dy] of edges) {
        const nx = x + dx;
        const ny = y + dy;
        const outside = nx < 0 || ny < 0 || nx >= game.cols || ny >= game.rows;
        if (!outside && game.grid[ny][nx] === WALL) continue;
        ctx.beginPath();
        if (dy === -1) {
          ctx.moveTo(ox + x * tile, oy + y * tile);
          ctx.lineTo(ox + (x + 1) * tile, oy + y * tile);
        } else if (dy === 1) {
          ctx.moveTo(ox + x * tile, oy + (y + 1) * tile);
          ctx.lineTo(ox + (x + 1) * tile, oy + (y + 1) * tile);
        } else if (dx === -1) {
          ctx.moveTo(ox + x * tile, oy + y * tile);
          ctx.lineTo(ox + x * tile, oy + (y + 1) * tile);
        } else {
          ctx.moveTo(ox + (x + 1) * tile, oy + y * tile);
          ctx.lineTo(ox + (x + 1) * tile, oy + (y + 1) * tile);
        }
        ctx.stroke();
      }
    }
  }

  ctx.fillStyle = "#ffb8ff";
  for (let y = 0; y < game.rows; y++) {
    for (let x = 0; x < game.cols; x++) {
      if (game.grid[y][x] !== GATE) continue;
      const gx = ox + x * tile;
      const gy = oy + y * tile + tile * 0.42;
      ctx.fillRect(gx + tile * 0.08, gy, tile * 0.84, Math.max(2, tile * 0.16));
    }
  }
}

function drawPellets(ctx: CanvasRenderingContext2D, game: Game, tile: number, ox: number, oy: number) {
  for (let y = 0; y < game.rows; y++) {
    for (let x = 0; x < game.cols; x++) {
      const cell = game.grid[y][x];
      if (cell !== DOT && cell !== POWER) continue;
      const cx = ox + (x + 0.5) * tile;
      const cy = oy + (y + 0.5) * tile;
      if (cell === POWER) {
        if (Math.sin(game.time * 8) < -0.15) continue;
        ctx.fillStyle = "#ffe4c4";
        ctx.beginPath();
        ctx.arc(cx, cy, tile * 0.28, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = "#ffd0ad";
        ctx.beginPath();
        ctx.arc(cx, cy, Math.max(1.4, tile * 0.11), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
}

function tunnelXs(x: number, cols: number) {
  const xs = [x];
  if (x < 1.2) xs.push(x + cols);
  if (x > cols - 2.2) xs.push(x - cols);
  return xs;
}

function drawPac(ctx: CanvasRenderingContext2D, game: Game, tile: number, ox: number, oy: number) {
  const pac = game.pac;
  const facing = DIRS[pac.dir];
  const angle = Math.atan2(facing.y, facing.x);
  let mouth = 0.18 + Math.abs(Math.sin(game.time * 11)) * 0.42;
  let radius = tile * 0.42;
  if (game.phase === "dying") {
    const t = Math.min(1, game.phaseTime / 0.95);
    mouth = 0.2 + t * 2.6;
    radius *= 1 - t * 0.35;
  } else if (game.phase === "ready" || game.phase === "over") {
    mouth = 0.35;
  }
  ctx.fillStyle = "#ffe400";
  for (const x of tunnelXs(pac.x, game.cols)) {
    const cx = ox + (x + 0.5) * tile;
    const cy = oy + (pac.y + 0.5) * tile;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, radius, angle + mouth, angle + Math.PI * 2 - mouth);
    ctx.closePath();
    ctx.fill();
  }
}

function drawGhost(
  ctx: CanvasRenderingContext2D,
  ghost: Ghost,
  game: Game,
  tile: number,
  ox: number,
  oy: number,
) {
  const r = tile * 0.42;
  const fright = !ghost.eyes && game.frightened > 0;
  const blink = fright && game.frightened < 2 && Math.floor(game.time * 8) % 2 === 0;
  const look = DIRS[ghost.dir];

  for (const x of tunnelXs(ghost.x, game.cols)) {
    const cx = ox + (x + 0.5) * tile;
    const cy = oy + (ghost.y + 0.5) * tile;

    if (!ghost.eyes) {
      ctx.fillStyle = fright ? (blink ? "#fff" : "#2121ff") : ghost.color;
      ctx.beginPath();
      ctx.arc(cx, cy - r * 0.08, r, Math.PI, 0);
      ctx.lineTo(cx + r, cy + r * 0.72);
      const waves = 3;
      const span = (r * 2) / waves;
      for (let i = 0; i < waves; i++) {
        const left = cx + r - i * span;
        const right = left - span;
        const mid = (left + right) / 2;
        const dip = Math.sin(game.time * 10 + i + ghost.x) > 0 ? r * 0.28 : r * 0.08;
        ctx.quadraticCurveTo(mid, cy + r * 0.72 + dip, right, cy + r * 0.72);
      }
      ctx.closePath();
      ctx.fill();
    }

    if (fright) {
      ctx.strokeStyle = blink ? "#2121ff" : "#ffb852";
      ctx.lineWidth = Math.max(1, tile * 0.06);
      ctx.beginPath();
      ctx.arc(cx, cy + r * 0.18, r * 0.28, 0.2, Math.PI - 0.2);
      ctx.stroke();
      continue;
    }

    const eyeY = cy - r * 0.12;
    for (const side of [-1, 1]) {
      const ex = cx + side * r * 0.36;
      ctx.fillStyle = "#fff";
      ctx.beginPath();
      ctx.arc(ex, eyeY, r * 0.28, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#1a1a8c";
      ctx.beginPath();
      ctx.arc(ex + look.x * r * 0.1, eyeY + look.y * r * 0.1, r * 0.14, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function drawBanner(
  ctx: CanvasRenderingContext2D,
  text: string,
  sub: string,
  cx: number,
  cy: number,
  width: number,
  fontFamily: string,
) {
  const size = Math.max(14, Math.min(28, width * 0.055));
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = `${size}px ${fontFamily}`;
  const mainW = ctx.measureText(text).width;
  ctx.font = `${Math.max(8, size * 0.42)}px ${fontFamily}`;
  const subW = sub ? ctx.measureText(sub).width : 0;
  const boxW = Math.min(width * 0.86, Math.max(mainW, subW) + size);
  const boxH = sub ? size * 2.15 : size * 1.5;
  ctx.fillStyle = "rgba(0,0,0,0.82)";
  roundRect(ctx, cx - boxW / 2, cy - boxH / 2, boxW, boxH, 6);
  ctx.fill();
  ctx.strokeStyle = "#ffe400";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = "#ffe400";
  ctx.font = `${size}px ${fontFamily}`;
  ctx.fillText(text, cx, sub ? cy - size * 0.38 : cy);
  if (sub) {
    ctx.fillStyle = "#fff";
    ctx.font = `${Math.max(8, size * 0.42)}px ${fontFamily}`;
    ctx.fillText(sub, cx, cy + size * 0.48);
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
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, width, height);

  const tile = Math.min(width / game.cols, height / game.rows);
  const ox = (width - tile * game.cols) / 2;
  const oy = (height - tile * game.rows) / 2;

  drawMaze(ctx, game, tile, ox, oy);
  drawPellets(ctx, game, tile, ox, oy);
  for (const ghost of game.ghosts) drawGhost(ctx, ghost, game, tile, ox, oy);
  if (game.phase !== "over") drawPac(ctx, game, tile, ox, oy);

  const cx = width / 2;
  const cy = oy + (game.rows / 2) * tile;
  if (game.phase === "ready") {
    drawBanner(ctx, "READY!", "", cx, cy, width, fontFamily);
  } else if (game.phase === "over") {
    drawBanner(ctx, "GAME OVER", "TAP OR PRESS KEY", cx, cy, width, fontFamily);
  }
}
