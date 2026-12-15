"use client";

import { useEffect, useRef, useState } from "react";
import {
  STEP,
  VIEW_H,
  VIEW_W,
  beginGame,
  createGame,
  draw,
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
  lives: number;
  wave: number;
  phase: Game["phase"];
  muted: boolean;
};

export default function SpaceShooterGame({ fontClass, fontFamily }: Props) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);
  const sizeRef = useRef({ w: 0, h: 0, dpr: 1 });
  const fontRef = useRef(fontFamily);
  const [hud, setHud] = useState<Hud>({
    score: 0,
    highScore: 0,
    lives: 3,
    wave: 1,
    phase: "start",
    muted: true,
  });

  useEffect(() => {
    fontRef.current = fontFamily;
  }, [fontFamily]);

  useEffect(() => {
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    gameRef.current = createGame(reducedMotion);
    setHud({
      score: 0,
      highScore: gameRef.current.highScore,
      lives: 3,
      wave: 1,
      phase: "start",
      muted: true,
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
      const aspect = VIEW_W / VIEW_H;
      let w = availW;
      let h = w / aspect;
      if (h > availH) {
        h = availH;
        w = h * aspect;
      }
      w = Math.max(1, Math.floor(w));
      h = Math.max(1, Math.floor(h));
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      canvas.width = VIEW_W;
      canvas.height = VIEW_H;
      sizeRef.current = { w, h, dpr: 1 };
    };

    const observer = new ResizeObserver(fit);
    observer.observe(stage);
    fit();
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    let acc = 0;
    let alive = true;

    const loop = (now: number) => {
      if (!alive) return;
      const game = gameRef.current;
      if (!game) {
        frame = requestAnimationFrame(loop);
        return;
      }
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      acc += dt;
      let guard = 0;
      while (acc >= STEP && guard < 5) {
        update(game, STEP);
        acc -= STEP;
        guard += 1;
      }

      const canvas = canvasRef.current;
      if (canvas && sizeRef.current.w > 0) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.imageSmoothingEnabled = false;
          draw(ctx, game, fontRef.current);
        }
      }

      setHud((prev) => {
        if (
          prev.score === game.score &&
          prev.highScore === game.highScore &&
          prev.lives === game.lives &&
          prev.wave === game.wave &&
          prev.phase === game.phase &&
          prev.muted === game.muted
        ) {
          return prev;
        }
        return {
          score: game.score,
          highScore: game.highScore,
          lives: game.lives,
          wave: game.wave,
          phase: game.phase,
          muted: game.muted,
        };
      });

      frame = requestAnimationFrame(loop);
    };

    frame = requestAnimationFrame(loop);
    return () => {
      alive = false;
      cancelAnimationFrame(frame);
    };
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const game = gameRef.current;
      if (!game) return;
      const key = event.key;

      if (key === "p" || key === "P" || key === "Escape") {
        event.preventDefault();
        togglePause(game);
        return;
      }

      if (key === "m" || key === "M") {
        event.preventDefault();
        game.muted = !game.muted;
        return;
      }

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
      if (key === " " || key === "Spacebar" || key === "z" || key === "Z") {
        event.preventDefault();
        game.keys.fire = true;
        if (game.phase === "start" || game.phase === "over") {
          if (game.spawnGate) beginGame(game);
        }
        return;
      }
      if (key === "Enter") {
        event.preventDefault();
        if (game.phase === "start" || game.phase === "over") beginGame(game);
        else if (game.phase === "paused") game.phase = "play";
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      const game = gameRef.current;
      if (!game) return;
      const key = event.key;
      if (key === "ArrowLeft" || key === "a" || key === "A") game.keys.left = false;
      if (key === "ArrowRight" || key === "d" || key === "D") game.keys.right = false;
      if (key === " " || key === "Spacebar" || key === "z" || key === "Z") {
        game.keys.fire = false;
        if (game.phase === "start" || game.phase === "over") game.spawnGate = true;
      }
    };

    const onVisibility = () => {
      const game = gameRef.current;
      if (!game) return;
      if (document.hidden && game.phase === "play") game.phase = "paused";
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

  const setTouch = (side: "left" | "right" | "fire", value: boolean) => {
    const game = gameRef.current;
    if (!game) return;
    game.touch[side] = value;
    if (side === "fire" && value) {
      if ((game.phase === "start" || game.phase === "over") && game.spawnGate) {
        beginGame(game);
      }
    }
    if (side === "fire" && !value && (game.phase === "start" || game.phase === "over")) {
      game.spawnGate = true;
    }
  };

  const phaseLabel =
    hud.phase === "start"
      ? "Start screen"
      : hud.phase === "play"
        ? "Playing"
        : hud.phase === "paused"
          ? "Paused"
          : "Game over";

  return (
    <div
      className={`cabinet ${fontClass}`}
      role="application"
      aria-label="Space shooter arcade game"
      onContextMenu={(event) => event.preventDefault()}
    >
      <header className="hud">
        <h1 className="title">SPACE SHOOTER</h1>
        <p className="status" aria-live="polite">
          {phaseLabel}
          {" · "}
          Score {hud.score}
          {" · "}
          High {hud.highScore}
          {" · "}
          Wave {hud.wave}
        </p>
        <div className="meta">
          <span className="lives" aria-label={`${hud.lives} lives`}>
            {Array.from({ length: Math.max(0, hud.lives) }, (_, index) => (
              <i key={index} />
            ))}
          </span>
          <button
            type="button"
            className="sound"
            aria-pressed={!hud.muted}
            aria-label={hud.muted ? "Unmute sound effects" : "Mute sound effects"}
            onClick={() => {
              const game = gameRef.current;
              if (!game) return;
              game.muted = !game.muted;
            }}
          >
            {hud.muted ? "SFX OFF" : "SFX ON"}
          </button>
        </div>
      </header>

      <div className="stage" ref={stageRef}>
        <canvas
          ref={canvasRef}
          tabIndex={0}
          aria-label="Space shooter playfield. Use arrow keys or A and D to move, Space or Z to fire, P or Escape to pause."
        />
      </div>

      <p className="hint" id="spaceshooter-controls">
        Move with arrows or A/D. Fire with Space or Z. Pause with P or Esc. Sound starts muted (M or
        SFX).
      </p>

      <div className="pad" aria-label="Touch controls" aria-describedby="spaceshooter-controls">
        <button
          type="button"
          className="left"
          aria-label="Move left"
          onPointerDown={(event) => {
            event.preventDefault();
            setTouch("left", true);
          }}
          onPointerUp={() => setTouch("left", false)}
          onPointerLeave={() => setTouch("left", false)}
          onPointerCancel={() => setTouch("left", false)}
        >
          ◀
        </button>
        <button
          type="button"
          className="fire"
          aria-label="Fire"
          onPointerDown={(event) => {
            event.preventDefault();
            setTouch("fire", true);
          }}
          onPointerUp={() => setTouch("fire", false)}
          onPointerLeave={() => setTouch("fire", false)}
          onPointerCancel={() => setTouch("fire", false)}
        >
          FIRE
        </button>
        <button
          type="button"
          className="right"
          aria-label="Move right"
          onPointerDown={(event) => {
            event.preventDefault();
            setTouch("right", true);
          }}
          onPointerUp={() => setTouch("right", false)}
          onPointerLeave={() => setTouch("right", false)}
          onPointerCancel={() => setTouch("right", false)}
        >
          ▶
        </button>
      </div>
    </div>
  );
}
