"use client";

import { useEffect, useRef, useState } from "react";
import {
  createGame,
  draw,
  resetGame,
  setPaused,
  startPlay,
  togglePause,
  tryHop,
  update,
  type Dir,
  type Game,
} from "./game";

const KEYS: Record<string, Dir> = {
  ArrowUp: "up",
  ArrowDown: "down",
  ArrowLeft: "left",
  ArrowRight: "right",
  w: "up",
  a: "left",
  s: "down",
  d: "right",
  W: "up",
  A: "left",
  S: "down",
  D: "right",
};

type Props = {
  fontClass: string;
  fontFamily: string;
};

type Hud = {
  score: number;
  highScore: number;
  phase: Game["phase"];
};

export default function HopperGame({ fontClass, fontFamily }: Props) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);
  const sizeRef = useRef({ w: 0, h: 0, dpr: 1 });
  const fontRef = useRef(fontFamily);
  const [hud, setHud] = useState<Hud>({ score: 0, highScore: 0, phase: "start" });
  const [ready, setReady] = useState(false);

  useEffect(() => {
    fontRef.current = fontFamily;
  }, [fontFamily]);

  useEffect(() => {
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    gameRef.current = createGame(reduced);
    setHud({
      score: gameRef.current.score,
      highScore: gameRef.current.highScore,
      phase: gameRef.current.phase,
    });
    setReady(true);
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    const canvas = canvasRef.current;
    if (!stage || !canvas || !ready) return;

    const fit = () => {
      const style = getComputedStyle(stage);
      const padX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
      const padY = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
      const availW = Math.max(1, stage.clientWidth - padX);
      const availH = Math.max(1, stage.clientHeight - padY);
      const game = gameRef.current;
      if (!game) return;
      const aspect = game.cols / game.viewRows;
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
  }, [ready]);

  useEffect(() => {
    if (!ready) return;
    let frame = 0;
    let last = performance.now();
    let acc = 0;
    const FIXED = 1 / 60;

    const loop = (now: number) => {
      const game = gameRef.current;
      if (!game) {
        frame = requestAnimationFrame(loop);
        return;
      }
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      acc += dt;
      while (acc >= FIXED) {
        update(game, FIXED);
        acc -= FIXED;
      }

      const canvas = canvasRef.current;
      const { w, h, dpr } = sizeRef.current;
      if (canvas && w > 0 && h > 0) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          draw(ctx, game, w, h, fontRef.current);
        }
      }

      setHud((prev) =>
        prev.score === game.score &&
        prev.highScore === game.highScore &&
        prev.phase === game.phase
          ? prev
          : { score: game.score, highScore: game.highScore, phase: game.phase },
      );
      frame = requestAnimationFrame(loop);
    };

    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [ready]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const game = gameRef.current;
      if (!game) return;

      if (event.key === "p" || event.key === "P" || event.key === "Escape") {
        event.preventDefault();
        if (game.phase === "play" || game.phase === "paused") togglePause(game);
        return;
      }

      if (event.key === " " || event.key === "Enter") {
        event.preventDefault();
        if (game.phase === "start") startPlay(game);
        else if (game.phase === "over") {
          if (game.phaseTime >= 0.2) {
            resetGame(game);
            startPlay(game);
          }
        } else if (game.phase === "paused") {
          setPaused(game, false);
        }
        return;
      }

      const dir = KEYS[event.key];
      if (dir) {
        event.preventDefault();
        tryHop(game, dir);
      }
    };

    const onVisibility = () => {
      const game = gameRef.current;
      if (!game) return;
      if (document.hidden) setPaused(game, true);
    };

    window.addEventListener("keydown", onKey);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const hop = (dir: Dir) => {
    const game = gameRef.current;
    if (!game) return;
    tryHop(game, dir);
  };

  const onCanvasActivate = () => {
    const game = gameRef.current;
    if (!game) return;
    if (game.phase === "start") startPlay(game);
    else if (game.phase === "over" && game.phaseTime >= 0.2) {
      resetGame(game);
      startPlay(game);
    } else if (game.phase === "paused") {
      setPaused(game, false);
    }
  };

  const phaseLabel =
    hud.phase === "start"
      ? "Start screen"
      : hud.phase === "play"
        ? "Playing"
        : hud.phase === "paused"
          ? "Paused"
          : hud.phase === "dying"
            ? "Dying"
            : "Game over";

  return (
    <div
      className={`cabinet ${fontClass}`}
      role="application"
      aria-label="Hopper endless lane hop game"
      onContextMenu={(event) => event.preventDefault()}
    >
      <header className="hud">
        <h1 className="title">HOPPER</h1>
        <div className="scores" aria-live="polite">
          <span className="label">SCORE</span>
          <span className="value">{hud.score}</span>
          <span className="hi">
            <span className="label">HI</span>
            <span className="value">{hud.highScore}</span>
          </span>
        </div>
        <p className="status" aria-live="polite">
          {phaseLabel}
        </p>
      </header>

      <div className="stage" ref={stageRef}>
        <canvas
          ref={canvasRef}
          tabIndex={0}
          aria-label="Hopper playfield. Use arrow keys or WASD to hop. P or Escape to pause."
          onClick={onCanvasActivate}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              onCanvasActivate();
            }
          }}
        />
      </div>

      <p className="hint" id="hopper-controls-hint">
        Arrows / WASD hop · P / Esc pause · Enter start
      </p>

      <div className="dpad" aria-label="Direction pad" role="group">
        {(
          [
            ["up", "Hop forward", "▲"],
            ["left", "Hop left", "◀"],
            ["right", "Hop right", "▶"],
            ["down", "Hop back", "▼"],
          ] as const
        ).map(([dir, label, glyph]) => (
          <button
            key={dir}
            className={dir}
            type="button"
            aria-label={label}
            onPointerDown={(event) => {
              event.preventDefault();
              hop(dir);
            }}
          >
            {glyph}
          </button>
        ))}
      </div>
    </div>
  );
}
