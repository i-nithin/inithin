"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./spaceex.module.css";
import {
  ASTEROID,
  BOLT,
  CRUISER,
  EXPLOSIONS,
  FLAMES_A,
  GAME_OVER,
  HINT,
  MISSILE,
  PLAYER,
  RAIDER,
  RESTART_HINT,
  SCOUT,
  TITLE,
  playerRows,
  withDamage,
  type Sprite,
} from "./sprites";

const STEP = 1 / 12;
const MAX_CRAFTS = 6;

type Kind = "scout" | "raider" | "cruiser" | "asteroid";
type Phase = "start" | "play" | "over";

type CraftSpec = {
  hp: number;
  score: number;
  speed: number;
  shot: number;
  sprite: Sprite;
  marks: readonly (readonly [number, number])[];
};

const CRAFT: Record<Kind, CraftSpec> = {
  scout: { hp: 1, score: 10, speed: 7, shot: 0, sprite: SCOUT, marks: [] },
  raider: {
    hp: 2,
    score: 25,
    speed: 4,
    shot: 1.35,
    sprite: RAIDER,
    marks: [
      [2, 4],
      [2, 6],
    ],
  },
  cruiser: {
    hp: 3,
    score: 50,
    speed: 2.2,
    shot: 0.7,
    sprite: CRUISER,
    marks: [
      [3, 5],
      [3, 9],
    ],
  },
  asteroid: {
    hp: 2,
    score: 15,
    speed: 3,
    shot: 0,
    sprite: ASTEROID,
    marks: [
      [2, 3],
      [2, 4],
    ],
  },
};

type Craft = {
  kind: Kind;
  x: number;
  y: number;
  hp: number;
  vx: number;
  cooldown: number;
};

type Shot = {
  friendly: boolean;
  x: number;
  y: number;
  hit: boolean;
};

type Boom = {
  x: number;
  y: number;
  frame: number;
  age: number;
};

type Star = {
  x: number;
  y: number;
  speed: number;
  ch: string;
};

type Game = {
  cols: number;
  rows: number;
  charW: number;
  fontSize: number;
  phase: Phase;
  ready: boolean;
  score: number;
  lives: number;
  playerX: number;
  playerY: number;
  iframes: number;
  fireWait: number;
  spawnIn: number;
  tick: number;
  stars: Star[];
  crafts: Craft[];
  shots: Shot[];
  booms: Boom[];
  keys: { left: boolean; right: boolean; fire: boolean };
  pointer: boolean;
  pointerX: number | null;
};

const PLAYER_BLOCK = PLAYER.height + FLAMES_A.height;

function createGame(): Game {
  return {
    cols: 0,
    rows: 0,
    charW: 0,
    fontSize: 16,
    phase: "start",
    ready: true,
    score: 0,
    lives: 3,
    playerX: 0,
    playerY: 0,
    iframes: 0,
    fireWait: 0,
    spawnIn: 0.3,
    tick: 0,
    stars: [],
    crafts: [],
    shots: [],
    booms: [],
    keys: { left: false, right: false, fire: false },
    pointer: false,
    pointerX: null,
  };
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function overlaps(
  ax: number,
  ay: number,
  aw: number,
  ah: number,
  bx: number,
  by: number,
  bw: number,
  bh: number,
) {
  const arx = Math.round(ax);
  const ary = Math.round(ay);
  const brx = Math.round(bx);
  const bry = Math.round(by);
  return arx < brx + bw && arx + aw > brx && ary < bry + bh && ary + ah > bry;
}

function placePlayer(game: Game, recenter: boolean) {
  game.playerY = Math.max(1, game.rows - PLAYER_BLOCK);
  const maxX = Math.max(0, game.cols - PLAYER.width);
  game.playerX = recenter ? Math.floor(maxX / 2) : clamp(game.playerX, 0, maxX);
}

function seedStars(game: Game) {
  const glyphs = [".", ".", "*", "+", "o"];
  const speeds = [8, 8, 4.5, 4.5, 2];
  const count = Math.max(16, Math.floor((game.cols * game.rows) / 32));
  game.stars = Array.from({ length: count }, (_, index) => {
    const layer = index % glyphs.length;
    return {
      x: Math.random() * game.cols,
      y: 1 + Math.random() * Math.max(1, game.rows - 1),
      speed: speeds[layer],
      ch: glyphs[layer],
    };
  });
}

function pickKind(score: number): Kind {
  const roll = Math.random();
  if (score < 50) {
    if (roll < 0.55) return "scout";
    if (roll < 0.85) return "asteroid";
    return "raider";
  }
  if (score < 150) {
    if (roll < 0.3) return "scout";
    if (roll < 0.5) return "asteroid";
    if (roll < 0.82) return "raider";
    return "cruiser";
  }
  if (roll < 0.18) return "scout";
  if (roll < 0.32) return "asteroid";
  if (roll < 0.68) return "raider";
  return "cruiser";
}

function spawnDelay(score: number) {
  return Math.max(0.55, 2.2 - score / 200);
}

function asteroidDrift() {
  const roll = Math.random();
  if (roll < 0.34) return -2.2;
  if (roll < 0.67) return 2.2;
  return 0;
}

function spawnCraft(game: Game) {
  if (game.crafts.length >= MAX_CRAFTS) return;
  const kind = pickKind(game.score);
  const spec = CRAFT[kind];
  const { width, height } = spec.sprite;
  if (width > game.cols) return;
  const x = Math.floor(Math.random() * (game.cols - width + 1));
  const y = -height;
  const blocked = game.crafts.some((craft) => {
    const other = CRAFT[craft.kind].sprite;
    return overlaps(x, y, width, height, craft.x, craft.y, other.width, other.height);
  });
  if (blocked) return;
  game.crafts.push({
    kind,
    x,
    y,
    hp: spec.hp,
    vx: kind === "asteroid" ? asteroidDrift() : 0,
    cooldown: spec.shot === 0 ? 0 : Math.random() * spec.shot,
  });
}

function addBoom(game: Game, x: number, y: number, width: number, height: number) {
  const boom = EXPLOSIONS[0];
  game.booms.push({
    x: x + (width - boom.width) / 2,
    y: y + (height - boom.height) / 2,
    frame: 0,
    age: 0,
  });
}

function begin(game: Game) {
  if (!game.ready || game.phase === "play" || game.cols < 1) return;
  game.phase = "play";
  game.score = 0;
  game.lives = 3;
  game.crafts = [];
  game.shots = [];
  game.booms = [];
  game.iframes = 0;
  game.fireWait = 0;
  game.spawnIn = 0.3;
  game.ready = true;
  placePlayer(game, false);
}

function step(game: Game) {
  if (game.cols < 1 || game.rows < 1) return;
  game.tick += 1;

  for (const star of game.stars) {
    star.y += star.speed * STEP;
    if (star.y >= game.rows) {
      star.y = 1;
      star.x = Math.random() * game.cols;
    }
  }

  if (game.phase === "play") {
    const maxX = Math.max(0, game.cols - PLAYER.width);
    if (game.pointer && game.pointerX !== null) {
      game.playerX = clamp(game.pointerX, 0, maxX);
    } else if (game.keys.left !== game.keys.right) {
      game.playerX = clamp(game.playerX + (game.keys.left ? -1 : 1), 0, maxX);
    }

    const firing = game.keys.fire || game.pointer;
    if (game.fireWait > 0) game.fireWait -= 1;
    else if (firing) {
      game.shots.push({
        friendly: true,
        hit: false,
        x: game.playerX + (PLAYER.width - MISSILE.width) / 2,
        y: game.playerY - MISSILE.height,
      });
      game.fireWait = 3;
    }

    for (const craft of game.crafts) {
      const spec = CRAFT[craft.kind];
      craft.y += spec.speed * STEP;
      if (craft.vx !== 0) {
        craft.x += craft.vx * STEP;
        const limit = game.cols - spec.sprite.width;
        if (craft.x < 0 || craft.x > limit) {
          craft.vx *= -1;
          craft.x = clamp(craft.x, 0, Math.max(0, limit));
        }
      }
      const boltY = craft.y + spec.sprite.height;
      const onScreen = craft.y >= 1 && boltY + BOLT.height <= game.playerY;
      if (spec.shot > 0 && onScreen) {
        craft.cooldown -= STEP;
        if (craft.cooldown <= 0) {
          game.shots.push({
            friendly: false,
            hit: false,
            x: craft.x + (spec.sprite.width - BOLT.width) / 2,
            y: boltY,
          });
          craft.cooldown = spec.shot;
        }
      }
    }

    game.crafts = game.crafts.filter((craft) => craft.y < game.rows);

    for (const shot of game.shots) {
      shot.y += (shot.friendly ? -24 : 14) * STEP;
    }

    for (const shot of game.shots) {
      if (!shot.friendly || shot.hit) continue;
      for (const craft of game.crafts) {
        const spec = CRAFT[craft.kind];
        if (
          !overlaps(
            shot.x,
            shot.y,
            MISSILE.width,
            MISSILE.height,
            craft.x,
            craft.y,
            spec.sprite.width,
            spec.sprite.height,
          )
        ) {
          continue;
        }
        shot.hit = true;
        craft.hp -= 1;
        if (craft.hp <= 0) {
          game.score += spec.score;
          addBoom(game, craft.x, craft.y, spec.sprite.width, spec.sprite.height);
        }
        break;
      }
    }

    game.crafts = game.crafts.filter((craft) => craft.hp > 0);

    if (game.iframes <= 0) {
      for (const craft of game.crafts) {
        const spec = CRAFT[craft.kind];
        if (
          !overlaps(
            game.playerX,
            game.playerY,
            PLAYER.width,
            PLAYER_BLOCK,
            craft.x,
            craft.y,
            spec.sprite.width,
            spec.sprite.height,
          )
        ) {
          continue;
        }
        if (spec.hp === 1) {
          craft.hp = 0;
          addBoom(game, craft.x, craft.y, spec.sprite.width, spec.sprite.height);
        }
        hurt(game);
        break;
      }
      game.crafts = game.crafts.filter((craft) => craft.hp > 0);

      if (game.phase === "play" && game.iframes <= 0) {
        for (const shot of game.shots) {
          if (shot.friendly || shot.hit) continue;
          if (
            overlaps(
              shot.x,
              shot.y,
              BOLT.width,
              BOLT.height,
              game.playerX,
              game.playerY,
              PLAYER.width,
              PLAYER_BLOCK,
            )
          ) {
            shot.hit = true;
            hurt(game);
            break;
          }
        }
      }
    }

    if (game.iframes > 0) game.iframes -= 1;

    if (game.phase === "play") {
      game.spawnIn -= STEP;
      if (game.spawnIn <= 0) {
        spawnCraft(game);
        game.spawnIn = spawnDelay(game.score);
      }
    }

    game.shots = game.shots.filter((shot) => {
      if (shot.hit) return false;
      const height = shot.friendly ? MISSILE.height : BOLT.height;
      return shot.y + height > 0 && shot.y < game.rows;
    });
  }

  for (const boom of game.booms) {
    boom.age += 1;
    if (boom.age % 2 === 0) boom.frame += 1;
  }
  game.booms = game.booms.filter((boom) => boom.frame < EXPLOSIONS.length);
}

function hurt(game: Game) {
  if (game.iframes > 0 || game.phase !== "play") return;
  addBoom(game, game.playerX, game.playerY, PLAYER.width, PLAYER.height);
  game.lives -= 1;
  if (game.lives <= 0) {
    game.phase = "over";
    game.ready = !game.keys.fire && !game.pointer;
    game.crafts = [];
    game.shots = [];
    return;
  }
  game.iframes = 18;
}

function emptyGrid(cols: number, rows: number) {
  return Array.from({ length: rows }, () => Array.from({ length: cols }, () => " "));
}

function paint(
  grid: string[][],
  rows: readonly string[],
  x0: number,
  y0: number,
  opaque = false,
) {
  const x = Math.round(x0);
  const y = Math.round(y0);
  for (let r = 0; r < rows.length; r++) {
    const gy = y + r;
    if (gy < 0 || gy >= grid.length) continue;
    const line = rows[r];
    for (let c = 0; c < line.length; c++) {
      const ch = line[c];
      if (!opaque && ch === " ") continue;
      const gx = x + c;
      if (gx < 0 || gx >= grid[0].length) continue;
      grid[gy][gx] = ch;
    }
  }
}

function paintCentered(grid: string[][], text: string, y: number) {
  const cols = grid[0].length;
  const line = text.length > cols ? text.slice(0, cols) : text;
  const x = Math.floor((cols - line.length) / 2);
  paint(grid, [line], x, y, true);
}

function statusLine(cols: number, score: number, lives: number) {
  const core = ` SPACEEX  SCORE ${String(score).padStart(6, "0")}  HULL ${"*".repeat(Math.max(0, lives))} `;
  if (cols < 2) return "+".slice(0, cols);
  const inner = cols - 2;
  if (core.length >= inner) return `+${core.slice(0, inner)}+`;
  const gap = inner - core.length;
  const left = Math.floor(gap / 2);
  return `+${"-".repeat(left)}${core}${"-".repeat(gap - left)}+`;
}

function render(game: Game) {
  if (game.cols < 1 || game.rows < 1) return "";
  const grid = emptyGrid(game.cols, game.rows);

  for (const star of game.stars) {
    const x = Math.round(star.x);
    const y = Math.round(star.y);
    if (y >= 1 && y < game.rows && x >= 0 && x < game.cols) grid[y][x] = star.ch;
  }

  if (game.phase === "play") {
    for (const craft of game.crafts) {
      const spec = CRAFT[craft.kind];
      paint(
        grid,
        withDamage(spec.sprite.rows, spec.marks, craft.hp, spec.hp),
        craft.x,
        craft.y,
      );
    }
    for (const shot of game.shots) {
      paint(grid, shot.friendly ? MISSILE.rows : BOLT.rows, shot.x, shot.y);
    }
  }

  for (const boom of game.booms) {
    const frame = EXPLOSIONS[boom.frame];
    if (frame) paint(grid, frame.rows, boom.x, boom.y);
  }

  if (game.phase === "play" && !(game.iframes > 0 && game.tick % 2 === 0)) {
    paint(grid, playerRows(game.tick), game.playerX, game.playerY);
  }

  paint(grid, [statusLine(game.cols, game.score, game.lives)], 0, 0, true);

  if (game.phase === "start") {
    const ship = playerRows(game.tick);
    const block = TITLE.length + 2 + ship.length + 2;
    let y = Math.floor((game.rows - block) / 2);
    if (y < 2) y = 2;
    paint(grid, TITLE, Math.floor((game.cols - TITLE[0].length) / 2), y);
    paint(grid, ship, Math.floor((game.cols - PLAYER.width) / 2), y + TITLE.length + 2);
    const hintY = Math.min(game.rows - 1, y + TITLE.length + 2 + ship.length + 1);
    paintCentered(grid, HINT, hintY);
  }

  if (game.phase === "over") {
    const block = GAME_OVER.length + 2;
    let y = Math.floor((game.rows - block) / 2);
    if (y < 2) y = 2;
    paint(grid, GAME_OVER, Math.floor((game.cols - GAME_OVER[0].length) / 2), y);
    paintCentered(grid, `SCORE ${String(game.score).padStart(6, "0")}`, y + GAME_OVER.length + 1);
    const promptY = Math.min(game.rows - 1, y + GAME_OVER.length + 3);
    paintCentered(grid, RESTART_HINT, promptY);
  }

  return grid.map((row) => row.join("")).join("\n");
}

function chooseFont(width: number, height: number, probe: HTMLSpanElement) {
  let size = 20;
  const measure = (px: number) => {
    probe.style.fontSize = `${px}px`;
    return probe.getBoundingClientRect().width / 10;
  };
  let charW = measure(size);
  let cols = Math.floor(width / charW);
  let rows = Math.floor(height / size);
  while (size > 8 && (cols < 52 || rows < 28)) {
    size -= 1;
    charW = measure(size);
    cols = Math.floor(width / charW);
    rows = Math.floor(height / size);
  }
  if (!Number.isFinite(charW) || charW <= 0) {
    charW = size * 0.6;
    cols = Math.floor(width / charW);
    rows = Math.floor(height / size);
  }
  return {
    size,
    charW,
    cols: Math.max(1, Math.min(cols, 240)),
    rows: Math.max(1, Math.min(rows, 120)),
  };
}

export default function Game() {
  const screenRef = useRef<HTMLPreElement>(null);
  const probeRef = useRef<HTMLSpanElement>(null);
  const gameRef = useRef<Game>(createGame());
  const [text, setText] = useState("");
  const [fontSize, setFontSize] = useState(16);

  useEffect(() => {
    const screen = screenRef.current;
    const probe = probeRef.current;
    if (!screen || !probe) return;

    const game = gameRef.current;
    let alive = true;

    const fit = () => {
      const width = screen.clientWidth;
      const height = screen.clientHeight;
      if (width < 8 || height < 8) return;
      const next = chooseFont(width, height, probe);
      if (next.cols === game.cols && next.rows === game.rows && next.size === game.fontSize) {
        return;
      }
      screen.style.fontSize = `${next.size}px`;
      const first = game.cols === 0;
      game.cols = next.cols;
      game.rows = next.rows;
      game.charW = next.charW;
      game.fontSize = next.size;
      placePlayer(game, first || game.phase !== "play");
      for (const craft of game.crafts) {
        const widthLimit = game.cols - CRAFT[craft.kind].sprite.width;
        craft.x = clamp(craft.x, 0, Math.max(0, widthLimit));
      }
      seedStars(game);
      if (alive) {
        setFontSize(next.size);
        setText(render(game));
      }
    };

    const observer = new ResizeObserver(() => fit());
    observer.observe(screen);
    fit();

    let last = performance.now();
    let acc = 0;
    let frame = 0;
    const loop = (now: number) => {
      if (!alive) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      acc += dt;
      let stepped = false;
      let guard = 0;
      while (acc >= STEP && guard < 3) {
        step(game);
        acc -= STEP;
        stepped = true;
        guard += 1;
      }
      if (stepped) setText(render(game));
      frame = requestAnimationFrame(loop);
    };
    frame = requestAnimationFrame(loop);

    const onKeyDown = (event: KeyboardEvent) => {
      const key = event.key;
      if (key === "ArrowLeft" || key === "a" || key === "A") {
        event.preventDefault();
        game.keys.left = true;
        return;
      }
      if (key === "ArrowRight" || key === "d" || key === "D") {
        event.preventDefault();
        game.keys.right = true;
        return;
      }
      if (key === " " || key === "Spacebar") {
        event.preventDefault();
        if (game.phase !== "play" && game.ready) begin(game);
        if (game.phase === "play") game.keys.fire = true;
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      const key = event.key;
      if (key === "ArrowLeft" || key === "a" || key === "A") game.keys.left = false;
      if (key === "ArrowRight" || key === "d" || key === "D") game.keys.right = false;
      if (key === " " || key === "Spacebar") {
        game.keys.fire = false;
        if (game.phase !== "play") game.ready = true;
      }
    };

    const blockTouch = (event: TouchEvent) => event.preventDefault();
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    screen.addEventListener("touchmove", blockTouch, { passive: false });

    return () => {
      alive = false;
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      screen.removeEventListener("touchmove", blockTouch);
    };
  }, []);

  const aim = (clientX: number) => {
    const game = gameRef.current;
    const screen = screenRef.current;
    if (!game || !screen || game.charW <= 0) return;
    const rect = screen.getBoundingClientRect();
    const col = Math.floor((clientX - rect.left) / game.charW);
    const maxX = Math.max(0, game.cols - PLAYER.width);
    game.pointerX = clamp(col - Math.floor(PLAYER.width / 2), 0, maxX);
  };

  return (
    <main className={styles.stage}>
      <span ref={probeRef} className={styles.probe} aria-hidden="true">
        MMMMMMMMMM
      </span>
      <pre
        ref={screenRef}
        className={styles.screen}
        style={{ fontSize: `${fontSize}px` }}
        tabIndex={0}
        aria-label="Spaceex"
        onPointerDown={(event) => {
          if (event.button !== 0) return;
          const game = gameRef.current;
          if (!game) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          game.pointer = true;
          aim(event.clientX);
          if (game.phase !== "play" && game.ready) begin(game);
        }}
        onPointerMove={(event) => {
          const game = gameRef.current;
          if (!game?.pointer) return;
          aim(event.clientX);
        }}
        onPointerUp={(event) => {
          const game = gameRef.current;
          if (!game) return;
          if (event.currentTarget.hasPointerCapture(event.pointerId)) {
            event.currentTarget.releasePointerCapture(event.pointerId);
          }
          game.pointer = false;
          if (game.phase !== "play") game.ready = true;
        }}
        onPointerCancel={() => {
          const game = gameRef.current;
          if (!game) return;
          game.pointer = false;
          if (game.phase !== "play") game.ready = true;
        }}
      >
        {text}
      </pre>
    </main>
  );
}
