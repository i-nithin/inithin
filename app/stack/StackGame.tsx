"use client";

import { useEffect, useRef, useState } from "react";
import {
  WORLD_H,
  WORLD_W,
  createGame,
  draw,
  drop,
  setPaused,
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
  combo: number;
  phase: Game["phase"];
  soundEnabled: boolean;
};

const FIXED_DT = 1 / 60;

export default function StackGame({ fontClass, fontFamily }: Props) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);
  const fontRef = useRef(fontFamily);
  const sizeRef = useRef({ cssW: 0, cssH: 0, dpr: 1 });
  const [hud, setHud] = useState<Hud>({
    score: 0,
    highScore: 0,
    combo: 0,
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
      combo: 0,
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
      const availW = Math.max(1, stage.clientWidth - padX);
      const availH = Math.max(1, stage.clientHeight - padY);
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
          prev.combo === game.combo &&
          prev.phase === game.phase &&
          prev.soundEnabled === game.soundEnabled
        ) {
          return prev;
        }
        return {
          score: game.score,
          highScore: game.highScore,
          combo: game.combo,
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
    const onKey = (event: KeyboardEvent) => {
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
      if (event.key === " " || event.key === "Enter") {
        event.preventDefault();
        drop(game);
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

  const onDrop = () => {
    const game = gameRef.current;
    if (!game) return;
    drop(game);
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
      aria-label="Stack arcade cabinet"
      onContextMenu={(event) => event.preventDefault()}
    >
      <header className="hud">
        <div className="brand">
          <h1>STACK</h1>
          <p>Drop the sliding block. Slice the overhang. Climb forever.</p>
        </div>
        <div className="scores" aria-live="polite">
          <span className="label">HEIGHT</span>
          <span className="value">{hud.score}</span>
          <span className="best">BEST {hud.highScore}</span>
          <span className={`combo${hud.combo > 0 ? "" : " is-empty"}`} aria-hidden={hud.combo <= 0}>
            {hud.combo > 0 ? `COMBO ${hud.combo}` : "\u00a0"}
          </span>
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
            aria-label={`Stack playfield. Status: ${statusLabel}. Height ${hud.score}. Best ${hud.highScore}.`}
            onPointerDown={(event) => {
              event.preventDefault();
              canvasRef.current?.focus();
              onDrop();
            }}
          />
        </div>
      </div>

      <p className="hint" id="stack-controls-hint">
        Space / tap to drop · P or Esc to pause · M toggles sound (starts off)
      </p>

      <button
        className="drop-btn"
        type="button"
        aria-describedby="stack-controls-hint"
        aria-label="Drop block"
        onPointerDown={(event) => {
          event.preventDefault();
          onDrop();
        }}
      >
        DROP
      </button>
    </div>
  );
}
