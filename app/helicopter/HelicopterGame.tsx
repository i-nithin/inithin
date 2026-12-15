"use client";

import { useEffect, useRef, useState } from "react";
import {
  WORLD_H,
  WORLD_W,
  beginOrRestart,
  createGame,
  draw,
  setPaused,
  setThrust,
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
  phase: Game["phase"];
  soundEnabled: boolean;
};

const FIXED_DT = 1 / 60;

export default function HelicopterGame({ fontClass, fontFamily }: Props) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);
  const fontRef = useRef(fontFamily);
  const sizeRef = useRef({ cssW: 0, cssH: 0, dpr: 1 });
  const [hud, setHud] = useState<Hud>({
    score: 0,
    highScore: 0,
    phase: "start",
    soundEnabled: false,
  });

  useEffect(() => {
    fontRef.current = fontFamily;
  }, [fontFamily]);

  useEffect(() => {
    const reducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    gameRef.current = createGame(reducedMotion);
    setHud({
      score: 0,
      highScore: gameRef.current.highScore,
      phase: "start",
      soundEnabled: false,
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
      // Leave room for the .frame 3px border on each side.
      const frameBorder = 6;
      const availW = Math.max(1, stage.clientWidth - padX - frameBorder);
      const availH = Math.max(1, stage.clientHeight - padY - frameBorder);
      const aspect = WORLD_W / WORLD_H;
      let w = availW;
      let h = w / aspect;
      if (h > availH) {
        h = availH;
        w = h * aspect;
      }
      w = Math.max(1, Math.floor(w));
      h = Math.max(1, Math.floor(h));
      const dpr = Math.min(window.devicePixelRatio || 1, 3);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      canvas.width = Math.floor(WORLD_W * dpr);
      canvas.height = Math.floor(WORLD_H * dpr);
      sizeRef.current = { cssW: w, cssH: h, dpr };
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

    const loop = (now: number) => {
      const game = gameRef.current;
      const canvas = canvasRef.current;
      if (!game || !canvas) {
        frame = requestAnimationFrame(loop);
        return;
      }

      const raw = Math.min(0.05, (now - last) / 1000);
      last = now;
      acc += raw;
      while (acc >= FIXED_DT) {
        update(game, FIXED_DT);
        acc -= FIXED_DT;
      }

      const { dpr } = sizeRef.current;
      const ctx = canvas.getContext("2d");
      if (ctx && dpr > 0) {
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.imageSmoothingEnabled = false;
        draw(ctx, game, fontRef.current);
      }

      setHud((prev) => {
        if (
          prev.score === game.score &&
          prev.highScore === game.highScore &&
          prev.phase === game.phase &&
          prev.soundEnabled === game.soundEnabled
        ) {
          return prev;
        }
        return {
          score: game.score,
          highScore: game.highScore,
          phase: game.phase,
          soundEnabled: game.soundEnabled,
        };
      });

      frame = requestAnimationFrame(loop);
    };

    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    const thrustKeys = new Set([" ", "ArrowUp", "w", "W"]);

    const onKeyDown = (event: KeyboardEvent) => {
      const game = gameRef.current;
      if (!game) return;

      if (event.key === "p" || event.key === "P" || event.key === "Escape") {
        event.preventDefault();
        togglePause(game);
        return;
      }
      if (event.key === "m" || event.key === "M") {
        event.preventDefault();
        game.soundEnabled = !game.soundEnabled;
        return;
      }
      if (thrustKeys.has(event.key)) {
        event.preventDefault();
        if (event.repeat) return;
        if (game.phase === "start" || game.phase === "over") {
          beginOrRestart(game);
          setThrust(game, true);
          return;
        }
        if (game.phase === "play") setThrust(game, true);
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      const game = gameRef.current;
      if (!game) return;
      if (thrustKeys.has(event.key)) {
        event.preventDefault();
        setThrust(game, false);
      }
    };

    const onVisibility = () => {
      const game = gameRef.current;
      if (!game) return;
      if (document.hidden) {
        setPaused(game, true);
        setThrust(game, false);
      }
    };

    const onBlur = () => {
      const game = gameRef.current;
      if (!game) return;
      setThrust(game, false);
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, []);

  const onThrustDown = () => {
    const game = gameRef.current;
    if (!game) return;
    if (game.phase === "start" || game.phase === "over") {
      beginOrRestart(game);
      setThrust(game, true);
      return;
    }
    if (game.phase === "play") setThrust(game, true);
  };

  const onThrustUp = () => {
    const game = gameRef.current;
    if (!game) return;
    setThrust(game, false);
  };

  const onToggleSound = () => {
    const game = gameRef.current;
    if (!game) return;
    game.soundEnabled = !game.soundEnabled;
  };

  const onTogglePause = () => {
    const game = gameRef.current;
    if (!game) return;
    togglePause(game);
  };

  const statusLabel =
    hud.phase === "start"
      ? "Ready"
      : hud.phase === "play"
        ? "Playing"
        : hud.phase === "paused"
          ? "Paused"
          : "Game over";

  return (
    <div
      className={`cabinet ${fontClass}`}
      role="application"
      aria-label="Helicopter cave arcade cabinet"
      onContextMenu={(event) => event.preventDefault()}
    >
      <header className="hud">
        <div className="brand">
          <h1>HELICOPTER</h1>
          <p>Hold to rise, release to fall through the cave.</p>
        </div>
        <div className="scores" aria-live="polite">
          <span className="label">DISTANCE</span>
          <span className="value">{hud.score}</span>
          <span className="best">BEST {hud.highScore}</span>
        </div>
        <div className="toolbar">
          <button
            type="button"
            aria-pressed={hud.soundEnabled}
            aria-label={hud.soundEnabled ? "Mute sound" : "Enable sound"}
            onClick={onToggleSound}
          >
            {hud.soundEnabled ? "SND ON" : "SND OFF"}
          </button>
          <button
            type="button"
            aria-label={hud.phase === "paused" ? "Resume game" : "Pause game"}
            onClick={onTogglePause}
            disabled={hud.phase !== "play" && hud.phase !== "paused"}
          >
            {hud.phase === "paused" ? "RESUME" : "PAUSE"}
          </button>
        </div>
      </header>

      <div className="stage" ref={stageRef}>
        <div className="frame">
          <canvas
            ref={canvasRef}
            tabIndex={0}
            role="img"
            aria-label={`Helicopter cave playfield. Status: ${statusLabel}. Distance ${hud.score}. Best ${hud.highScore}.`}
            aria-describedby="heli-controls-hint"
            onPointerDown={(event) => {
              event.preventDefault();
              canvasRef.current?.focus();
              canvasRef.current?.setPointerCapture(event.pointerId);
              onThrustDown();
            }}
            onPointerUp={onThrustUp}
            onPointerCancel={onThrustUp}
            onLostPointerCapture={onThrustUp}
          />
        </div>
      </div>

      <p className="hint" id="heli-controls-hint">
        Hold Space / Up / W or touch to rise · release to fall · P or Esc pause · M
        sound (starts off)
      </p>

      <button
        className="thrust-btn"
        type="button"
        aria-describedby="heli-controls-hint"
        aria-label="Hold to rise"
        onPointerDown={(event) => {
          event.preventDefault();
          (event.currentTarget as HTMLButtonElement).setPointerCapture(event.pointerId);
          onThrustDown();
        }}
        onPointerUp={onThrustUp}
        onPointerCancel={onThrustUp}
        onLostPointerCapture={onThrustUp}
      >
        HOLD
      </button>
    </div>
  );
}
