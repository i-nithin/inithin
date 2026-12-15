"use client";

import { useEffect, useRef, useState } from "react";
import {
  beginGame,
  createGame,
  draw,
  queueFire,
  resizeGame,
  togglePause,
  update,
  type Game,
} from "./game";

type Props = {
  fontClass: string;
  fontFamily: string;
};

type TouchAction = "left" | "right" | "thrust" | "fire";

export default function AsteroidsGame({ fontClass, fontFamily }: Props) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game>(createGame());
  const sizeRef = useRef({ w: 0, h: 0, dpr: 1 });
  const fontRef = useRef(fontFamily);
  const [hud, setHud] = useState({
    score: 0,
    high: 0,
    lives: 3,
    phase: "start" as Game["phase"],
    soundOn: false,
  });

  useEffect(() => {
    fontRef.current = fontFamily;
  }, [fontFamily]);

  useEffect(() => {
    const game = gameRef.current;
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const apply = () => {
      game.reducedMotion = mq.matches;
    };
    apply();
    mq.addEventListener("change", apply);
    return () => mq.removeEventListener("change", apply);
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
      // Prefer filling the stage; keep a gentle max aspect so desktop stays arcade-like.
      let w = availW;
      let h = availH;
      const maxAspect = 1.6;
      const minAspect = 0.72;
      if (w / h > maxAspect) w = Math.floor(h * maxAspect);
      if (w / h < minAspect) h = Math.floor(w / minAspect);
      w = Math.max(280, Math.floor(w));
      h = Math.max(220, Math.floor(h));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      sizeRef.current = { w, h, dpr };
      resizeGame(gameRef.current, w, h);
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

    const loop = (now: number) => {
      if (!alive) return;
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
          ctx.imageSmoothingEnabled = false;
          draw(ctx, game, fontRef.current);
        }
      }
      setHud((prev) => {
        if (
          prev.score === game.score &&
          prev.high === game.high &&
          prev.lives === game.lives &&
          prev.phase === game.phase &&
          prev.soundOn === game.soundOn
        ) {
          return prev;
        }
        return {
          score: game.score,
          high: game.high,
          lives: game.lives,
          phase: game.phase,
          soundOn: game.soundOn,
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
    const game = gameRef.current;

    const setKey = (key: string, down: boolean) => {
      if (key === "ArrowLeft" || key === "a" || key === "A") game.keys.left = down;
      else if (key === "ArrowRight" || key === "d" || key === "D") game.keys.right = down;
      else if (key === "ArrowUp" || key === "w" || key === "W") game.keys.thrust = down;
      else if (key === " " || key === "Spacebar") game.keys.fire = down;
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const key = event.key;
      if (
        key === "ArrowLeft" ||
        key === "ArrowRight" ||
        key === "ArrowUp" ||
        key === "a" ||
        key === "A" ||
        key === "d" ||
        key === "D" ||
        key === "w" ||
        key === "W" ||
        key === " " ||
        key === "Spacebar"
      ) {
        event.preventDefault();
        if (event.repeat) return;
        setKey(key, true);
        if (key === " " || key === "Spacebar") {
          if (game.phase === "start" || game.phase === "over") beginGame(game);
          else queueFire(game);
        }
        return;
      }
      if (key === "Enter") {
        event.preventDefault();
        if (game.phase === "start" || game.phase === "over") beginGame(game);
        return;
      }
      if (key === "p" || key === "P" || key === "Escape") {
        event.preventDefault();
        togglePause(game);
        return;
      }
      if (key === "m" || key === "M") {
        event.preventDefault();
        game.soundOn = !game.soundOn;
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      setKey(event.key, false);
    };

    const onVisibility = () => {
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

  const setTouch = (action: TouchAction, down: boolean) => {
    const game = gameRef.current;
    game.touch[action] = down;
    if (down && action === "fire") {
      if (game.phase === "start" || game.phase === "over") beginGame(game);
      else queueFire(game);
    }
  };

  const onCanvasActivate = () => {
    const game = gameRef.current;
    if (game.phase === "start" || game.phase === "over") beginGame(game);
    else if (game.phase === "paused") game.phase = "play";
    canvasRef.current?.focus();
  };

  const onPauseTap = () => {
    togglePause(gameRef.current);
  };

  const phaseLabel =
    hud.phase === "start"
      ? "Start screen"
      : hud.phase === "play"
        ? "Playing"
        : hud.phase === "paused"
          ? "Paused"
          : hud.phase === "dying"
            ? "Respawning"
            : "Game over";

  return (
    <div
      className={`cabinet ${fontClass}`}
      role="application"
      aria-label="Asteroids arcade game"
      onContextMenu={(event) => event.preventDefault()}
    >
      <header className="hud">
        <h1 className="title">ASTEROIDS</h1>
        <div className="hud-row" aria-live="polite">
          <div className="stat">
            <span className="label">SCORE</span>
            <span className="value">{hud.score}</span>
          </div>
          <div className="stat">
            <span className="label">HIGH</span>
            <span className="value">{hud.high}</span>
          </div>
          <div className="stat lives" aria-label={`${hud.lives} lives`}>
            <span className="label">LIVES</span>
            <span className="value lives-marks">
              {Array.from({ length: hud.lives }, (_, index) => (
                <i key={index} />
              ))}
            </span>
          </div>
        </div>
        <p className="status" aria-live="polite">
          {phaseLabel}
        </p>
      </header>

      <div className="stage" ref={stageRef}>
        <canvas
          ref={canvasRef}
          tabIndex={0}
          role="img"
          aria-label="Asteroids playfield. Rotate with left and right, thrust with up, fire with space, pause with P or Escape."
          onClick={onCanvasActivate}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              onCanvasActivate();
            }
          }}
        />
      </div>

      <p className="hint" id="asteroids-controls">
        A/D rotate · W thrust · space fire · P / Esc pause · M sound ({hud.soundOn ? "on" : "off"})
      </p>

      <div className="pad" aria-label="Touch controls" aria-describedby="asteroids-controls">
        <button
          type="button"
          className="left"
          aria-label="Rotate left"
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
          className="thrust"
          aria-label="Thrust"
          onPointerDown={(event) => {
            event.preventDefault();
            setTouch("thrust", true);
          }}
          onPointerUp={() => setTouch("thrust", false)}
          onPointerLeave={() => setTouch("thrust", false)}
          onPointerCancel={() => setTouch("thrust", false)}
        >
          ▲
        </button>
        <button
          type="button"
          className="right"
          aria-label="Rotate right"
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
          className="pause"
          aria-label={hud.phase === "paused" ? "Resume" : "Pause"}
          onPointerDown={(event) => {
            event.preventDefault();
            onPauseTap();
          }}
        >
          {hud.phase === "paused" ? "GO" : "II"}
        </button>
      </div>
    </div>
  );
}
