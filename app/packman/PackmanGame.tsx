"use client";

import { useEffect, useRef, useState } from "react";
import {
  createGame,
  draw,
  resetGame,
  setDirection,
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

export default function PackmanGame({ fontClass, fontFamily }: Props) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game>(createGame());
  const sizeRef = useRef({ w: 0, h: 0, dpr: 1 });
  const fontRef = useRef(fontFamily);
  const pointerRef = useRef({ x: 0, y: 0, down: false });
  const [hud, setHud] = useState({ score: 0, lives: 3 });

  const steer = (game: Game, dir: Dir) => {
    if (game.phase === "over") {
      resetGame(game);
      game.phase = "play";
      setDirection(game, dir);
      return;
    }
    if (game.phase === "ready") game.phase = "play";
    setDirection(game, dir);
  };

  useEffect(() => {
    fontRef.current = fontFamily;
  }, [fontFamily]);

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
      const game = gameRef.current;
      const aspect = game.cols / game.rows;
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

    const loop = (now: number) => {
      const game = gameRef.current;
      const dt = (now - last) / 1000;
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
      setHud((prev) =>
        prev.score === game.score && prev.lives === game.lives
          ? prev
          : { score: game.score, lives: game.lives },
      );
      frame = requestAnimationFrame(loop);
    };

    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const game = gameRef.current;
      const dir = KEYS[event.key];
      if (dir) {
        event.preventDefault();
        steer(game, dir);
        return;
      }
      if (event.key === " " || event.key === "Enter") {
        event.preventDefault();
        if (game.phase === "over") resetGame(game);
        else if (game.phase === "ready") game.phase = "play";
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    pointerRef.current = { x: event.clientX, y: event.clientY, down: true };
  };

  const onPointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!pointerRef.current.down) return;
    const dx = event.clientX - pointerRef.current.x;
    const dy = event.clientY - pointerRef.current.y;
    pointerRef.current.down = false;
    const game = gameRef.current;
    if (Math.hypot(dx, dy) < 24) {
      if (game.phase === "over") {
        resetGame(game);
        game.phase = "play";
      } else if (game.phase === "ready") {
        game.phase = "play";
      }
      return;
    }
    if (Math.abs(dx) > Math.abs(dy)) steer(game, dx > 0 ? "right" : "left");
    else steer(game, dy > 0 ? "down" : "up");
  };

  return (
    <div
      className={`cabinet ${fontClass}`}
      role="application"
      aria-label="Packman"
      onContextMenu={(event) => event.preventDefault()}
    >
      <header className="hud">
        <span className="label">SCORE</span>
        <span className="value">{hud.score}</span>
        <span className="lives" aria-label={`${hud.lives} lives`}>
          {Array.from({ length: hud.lives }, (_, index) => (
            <i key={index} />
          ))}
        </span>
      </header>
      <div className="stage" ref={stageRef}>
        <canvas
          ref={canvasRef}
          aria-label="Packman maze"
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
        />
      </div>
      <div className="dpad" aria-label="Direction pad">
        {(
          [
            ["up", "Up", "▲"],
            ["left", "Left", "◀"],
            ["right", "Right", "▶"],
            ["down", "Down", "▼"],
          ] as const
        ).map(([dir, label, glyph]) => (
          <button
            key={dir}
            className={dir}
            type="button"
            aria-label={label}
            onPointerDown={(event) => {
              event.preventDefault();
              steer(gameRef.current, dir);
            }}
          >
            {glyph}
          </button>
        ))}
      </div>
    </div>
  );
}
