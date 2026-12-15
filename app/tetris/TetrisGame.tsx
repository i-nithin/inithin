"use client";

import { useEffect, useRef, useState } from "react";
import {
  createGame,
  draw,
  hardDrop,
  move,
  rotate,
  setPaused,
  softDrop,
  startGame,
  togglePause,
  update,
  type Game,
} from "./game";

type Props = {
  fontClass: string;
  fontFamily: string;
};

type Hud = {
  score: number;
  highScore: number;
  lines: number;
  level: number;
  phase: Game["phase"];
  soundOn: boolean;
};

export default function TetrisGame({ fontClass, fontFamily }: Props) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);
  const sizeRef = useRef({ w: 0, h: 0, dpr: 1 });
  const fontRef = useRef(fontFamily);
  const [hud, setHud] = useState<Hud>({
    score: 0,
    highScore: 0,
    lines: 0,
    level: 1,
    phase: "start",
    soundOn: false,
  });

  useEffect(() => {
    fontRef.current = fontFamily;
  }, [fontFamily]);

  useEffect(() => {
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    gameRef.current = createGame(reduced);
    setHud({
      score: 0,
      highScore: gameRef.current.highScore,
      lines: 0,
      level: 1,
      phase: "start",
      soundOn: false,
    });
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas) return;

    const fit = () => {
      const style = getComputedStyle(stage);
      const padX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
      const padY = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
      const availW = Math.max(1, stage.clientWidth - padX);
      const availH = Math.max(1, stage.clientHeight - padY);
      // Board-ish aspect with side panel: ~14:20
      const aspect = 14 / 20;
      let w = availW;
      let h = w / aspect;
      if (h > availH) {
        h = availH;
        w = h * aspect;
      }
      w = Math.max(1, Math.floor(w));
      h = Math.max(1, Math.floor(h));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      sizeRef.current = { w, h, dpr };
    };

    const observer = new ResizeObserver(fit);
    observer.observe(stage);
    fit();
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    let alive = true;

    const syncHud = (game: Game) => {
      setHud((prev) => {
        if (
          prev.score === game.score &&
          prev.highScore === game.highScore &&
          prev.lines === game.lines &&
          prev.level === game.level &&
          prev.phase === game.phase &&
          prev.soundOn === game.soundOn
        ) {
          return prev;
        }
        return {
          score: game.score,
          highScore: game.highScore,
          lines: game.lines,
          level: game.level,
          phase: game.phase,
          soundOn: game.soundOn,
        };
      });
    };

    const loop = (now: number) => {
      if (!alive) return;
      const game = gameRef.current;
      if (!game) {
        frame = requestAnimationFrame(loop);
        return;
      }
      const dt = Math.min(100, now - last);
      last = now;
      update(game, dt);
      const canvas = canvasRef.current;
      const { w, h, dpr } = sizeRef.current;
      if (canvas && w > 0 && h > 0) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          draw(ctx, game, w, h, fontRef.current);
        }
      }
      syncHud(game);
      frame = requestAnimationFrame(loop);
    };

    frame = requestAnimationFrame(loop);
    return () => {
      alive = false;
      cancelAnimationFrame(frame);
    };
  }, []);

  useEffect(() => {
    const beginOrRestart = () => {
      const game = gameRef.current;
      if (!game) return;
      if (game.phase === "start" || game.phase === "over") startGame(game);
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const game = gameRef.current;
      if (!game) return;
      const key = event.key;

      if (key === "p" || key === "P" || key === "Escape") {
        event.preventDefault();
        if (game.phase === "play" || game.phase === "paused") togglePause(game);
        return;
      }

      if (key === "m" || key === "M") {
        event.preventDefault();
        game.soundOn = !game.soundOn;
        return;
      }

      if (key === "Enter") {
        event.preventDefault();
        beginOrRestart();
        return;
      }

      if (game.phase === "start" || game.phase === "over") {
        if (
          key === " " ||
          key === "ArrowLeft" ||
          key === "ArrowRight" ||
          key === "ArrowDown" ||
          key === "ArrowUp" ||
          key === "z" ||
          key === "Z" ||
          key === "x" ||
          key === "X"
        ) {
          event.preventDefault();
          beginOrRestart();
        }
        return;
      }

      if (game.phase !== "play") return;

      if (key === "ArrowLeft" || key === "a" || key === "A") {
        event.preventDefault();
        move(game, -1);
        return;
      }
      if (key === "ArrowRight" || key === "d" || key === "D") {
        event.preventDefault();
        move(game, 1);
        return;
      }
      if (key === "ArrowDown" || key === "s" || key === "S") {
        event.preventDefault();
        softDrop(game, true);
        return;
      }
      if (key === "ArrowUp" || key === "x" || key === "X" || key === "w" || key === "W") {
        event.preventDefault();
        rotate(game, 1);
        return;
      }
      if (key === "z" || key === "Z") {
        event.preventDefault();
        rotate(game, -1);
        return;
      }
      if (key === " ") {
        event.preventDefault();
        hardDrop(game);
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      const game = gameRef.current;
      if (!game) return;
      if (event.key === "ArrowDown" || event.key === "s" || event.key === "S") {
        softDrop(game, false);
      }
    };

    const onVisibility = () => {
      const game = gameRef.current;
      if (!game) return;
      if (document.hidden) setPaused(game, true);
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const act = (fn: (game: Game) => void) => {
    const game = gameRef.current;
    if (!game) return;
    fn(game);
  };

  const pressStart = () => {
    act((game) => {
      if (game.phase === "start" || game.phase === "over") startGame(game);
    });
  };

  return (
    <div
      className={`cabinet ${fontClass}`}
      role="application"
      aria-label="Tetris"
      onContextMenu={(event) => event.preventDefault()}
    >
      <header className="hud">
        <h1 className="title">TETRIS</h1>
        <div className="stats" aria-live="polite">
          <div>
            <span className="label">SCORE</span>
            <span className="value">{hud.score}</span>
          </div>
          <div>
            <span className="label">HIGH</span>
            <span className="value">{hud.highScore}</span>
          </div>
          <div>
            <span className="label">LVL</span>
            <span className="value">{hud.level}</span>
          </div>
        </div>
      </header>

      <div className="stage" ref={stageRef}>
        <canvas
          ref={canvasRef}
          tabIndex={0}
          aria-label="Tetris playfield. Use arrow keys to move, Z or X to rotate, space to hard drop, P to pause."
          onClick={() => canvasRef.current?.focus()}
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            const game = gameRef.current;
            if (!game) return;
            if (game.phase === "start" || game.phase === "over") {
              startGame(game);
            }
          }}
        />
      </div>

      <p className="hints hints-desk" id="tetris-controls">
        ←→ move · ↓ soft · Space hard · Z/X rotate · P pause · M sound
        {hud.phase === "paused" ? " · PAUSED" : ""}
        {hud.soundOn ? " · SND ON" : " · SND OFF"}
      </p>
      <p className="hints hints-touch" aria-hidden="true">
        {hud.phase === "paused" ? "PAUSED · " : ""}
        rotate · move · soft · drop · pause
        {hud.soundOn ? " · SND" : " · MUTE"}
      </p>

      <div className="pad" aria-label="Touch controls" role="group">
        <button type="button" className="rotate" aria-label="Rotate" onPointerDown={(e) => { e.preventDefault(); act((g) => { if (g.phase === "start" || g.phase === "over") startGame(g); else rotate(g, 1); }); }}>
          ↻
        </button>
        <button type="button" className="left" aria-label="Move left" onPointerDown={(e) => { e.preventDefault(); act((g) => { if (g.phase === "start" || g.phase === "over") startGame(g); else move(g, -1); }); }}>
          ◀
        </button>
        <button
          type="button"
          className="down"
          aria-label="Soft drop"
          onPointerDown={(e) => {
            e.preventDefault();
            act((g) => {
              if (g.phase === "start" || g.phase === "over") startGame(g);
              else softDrop(g, true);
            });
          }}
          onPointerUp={(e) => {
            e.preventDefault();
            act((g) => softDrop(g, false));
          }}
          onPointerCancel={() => act((g) => softDrop(g, false))}
          onPointerLeave={() => act((g) => softDrop(g, false))}
        >
          ▼
        </button>
        <button type="button" className="right" aria-label="Move right" onPointerDown={(e) => { e.preventDefault(); act((g) => { if (g.phase === "start" || g.phase === "over") startGame(g); else move(g, 1); }); }}>
          ▶
        </button>
        <button type="button" className="drop" aria-label="Hard drop" onPointerDown={(e) => { e.preventDefault(); act((g) => { if (g.phase === "start" || g.phase === "over") startGame(g); else hardDrop(g); }); }}>
          ⬇
        </button>
        <button type="button" className="pause" aria-label="Pause" onPointerDown={(e) => { e.preventDefault(); act((g) => { if (g.phase === "play" || g.phase === "paused") togglePause(g); }); }}>
          ❚❚
        </button>
        <button
          type="button"
          className="sound"
          aria-label={hud.soundOn ? "Mute sound" : "Enable sound"}
          aria-pressed={hud.soundOn}
          onPointerDown={(e) => {
            e.preventDefault();
            act((g) => {
              g.soundOn = !g.soundOn;
            });
          }}
        >
          {hud.soundOn ? "SND" : "MUTE"}
        </button>
        <button type="button" className="start" aria-label="Start or restart" onPointerDown={(e) => { e.preventDefault(); pressStart(); }}>
          ▶
        </button>
      </div>
    </div>
  );
}
