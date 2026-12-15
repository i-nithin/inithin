"use client";

import { useEffect, useRef, useState } from "react";
import {
  createGame,
  draw,
  resetGame,
  resumeAudio,
  setPaused,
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
  phase: Game["phase"];
  sound: boolean;
};

export default function DoodleGame({ fontClass, fontFamily }: Props) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);
  const sizeRef = useRef({ w: 0, h: 0, dpr: 1 });
  const fontRef = useRef(fontFamily);
  const [hud, setHud] = useState<Hud>({
    score: 0,
    highScore: 0,
    phase: "ready",
    sound: false,
  });
  const [hint, setHint] = useState("Arrows / A D to move · Enter to start · P pause");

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
      phase: "ready",
      sound: false,
    });
    setHint(
      window.matchMedia("(pointer: coarse)").matches
        ? "Tap left / right or drag · Tap to start · Pause when tab hides"
        : "Arrows / A D to move · Enter to start · P / Esc pause",
    );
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
      const aspect = 180 / 320;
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
    let acc = 0;
    const STEP = 1 / 60;

    const loop = (now: number) => {
      const game = gameRef.current;
      if (!game) {
        frame = requestAnimationFrame(loop);
        return;
      }
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      acc += dt;
      let guard = 0;
      while (acc >= STEP && guard < 5) {
        update(game, STEP);
        acc -= STEP;
        guard += 1;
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

      setHud((prev) => {
        if (
          prev.score === game.score &&
          prev.highScore === game.highScore &&
          prev.phase === game.phase &&
          prev.sound === game.soundEnabled
        ) {
          return prev;
        }
        return {
          score: game.score,
          highScore: game.highScore,
          phase: game.phase,
          sound: game.soundEnabled,
        };
      });
      frame = requestAnimationFrame(loop);
    };

    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const game = gameRef.current;
      if (!game) return;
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
      if (key === "p" || key === "P" || key === "Escape") {
        event.preventDefault();
        if (game.phase === "play" || game.phase === "paused") togglePause(game);
        return;
      }
      if (key === "m" || key === "M") {
        event.preventDefault();
        game.soundEnabled = !game.soundEnabled;
        if (game.soundEnabled) resumeAudio();
        return;
      }
      if (key === " " || key === "Enter") {
        event.preventDefault();
        if (game.phase === "ready" || game.phase === "over") startGame(game);
        else if (game.phase === "paused") togglePause(game);
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      const game = gameRef.current;
      if (!game) return;
      const key = event.key;
      if (key === "ArrowLeft" || key === "a" || key === "A") game.keys.left = false;
      if (key === "ArrowRight" || key === "d" || key === "D") game.keys.right = false;
    };

    const onVis = () => {
      const game = gameRef.current;
      if (!game) return;
      if (document.hidden) setPaused(game, true);
    };

    const onBlur = () => {
      const game = gameRef.current;
      if (!game) return;
      setPaused(game, true);
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    document.addEventListener("visibilitychange", onVis);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      document.removeEventListener("visibilitychange", onVis);
      window.removeEventListener("blur", onBlur);
    };
  }, []);

  useEffect(() => {
    const onOrient = (event: DeviceOrientationEvent) => {
      const game = gameRef.current;
      if (!game || game.touchX !== null) return;
      const gamma = event.gamma;
      if (typeof gamma !== "number") return;
      game.tiltX = Math.max(-1, Math.min(1, gamma / 25));
    };
    window.addEventListener("deviceorientation", onOrient);
    return () => window.removeEventListener("deviceorientation", onOrient);
  }, []);

  const aimTouch = (clientX: number) => {
    const game = gameRef.current;
    const canvas = canvasRef.current;
    if (!game || !canvas) return;
    const rect = canvas.getBoundingClientRect();
    const aspect = game.worldW / game.viewH;
    let drawW = rect.width;
    let drawH = drawW / aspect;
    if (drawH > rect.height) {
      drawH = rect.height;
      drawW = drawH * aspect;
    }
    const ox = (rect.width - drawW) / 2;
    const local = ((clientX - rect.left - ox) / drawW) * game.worldW;
    game.touchX = Math.max(0, Math.min(game.worldW, local));
  };

  const pressSide = (side: "left" | "right", down: boolean) => {
    const game = gameRef.current;
    if (!game) return;
    if (side === "left") game.keys.left = down;
    else game.keys.right = down;
  };

  return (
    <div
      className={`cabinet ${fontClass}`}
      role="application"
      aria-label="Doodle Jumper"
      onContextMenu={(event) => event.preventDefault()}
    >
      <header className="hud">
        <h1 className="title">DOODLE JUMPER</h1>
        <div className="meters" aria-live="polite">
          <div className="meter">
            <span className="label">SCORE</span>
            <span className="value">{hud.score}</span>
          </div>
          <div className="meter">
            <span className="label">HI</span>
            <span className="value">{hud.highScore}</span>
          </div>
        </div>
        <p className="hint" id="doodle-controls-hint">
          {hint}
          {` · SFX ${hud.sound ? "ON" : "OFF"} (M)`}
        </p>
      </header>

      <div className="stage" ref={stageRef}>
        <canvas
          ref={canvasRef}
          tabIndex={0}
          role="img"
          aria-label="Doodle Jumper playfield"
          aria-describedby="doodle-controls-hint"
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            const game = gameRef.current;
            if (!game) return;
            event.currentTarget.focus();
            event.currentTarget.setPointerCapture(event.pointerId);
            resumeAudio();
            if (game.phase === "ready" || game.phase === "over") {
              startGame(game);
              return;
            }
            if (game.phase === "paused") {
              togglePause(game);
              return;
            }
            aimTouch(event.clientX);
          }}
          onPointerMove={(event) => {
            const game = gameRef.current;
            if (!game || game.touchX === null) return;
            aimTouch(event.clientX);
          }}
          onPointerUp={(event) => {
            const game = gameRef.current;
            if (!game) return;
            if (event.currentTarget.hasPointerCapture(event.pointerId)) {
              event.currentTarget.releasePointerCapture(event.pointerId);
            }
            game.touchX = null;
          }}
          onPointerCancel={() => {
            const game = gameRef.current;
            if (game) game.touchX = null;
          }}
        />
      </div>

      <div className="dpad" aria-label="Move controls">
        <button
          className="left"
          type="button"
          aria-label="Move left"
          onPointerDown={(event) => {
            event.preventDefault();
            pressSide("left", true);
          }}
          onPointerUp={(event) => {
            event.preventDefault();
            pressSide("left", false);
          }}
          onPointerLeave={() => pressSide("left", false)}
          onPointerCancel={() => pressSide("left", false)}
        >
          ◀
        </button>
        <button
          className="action"
          type="button"
          aria-label={hud.phase === "play" ? "Pause" : "Start or resume"}
          onPointerDown={(event) => {
            event.preventDefault();
            const game = gameRef.current;
            if (!game) return;
            resumeAudio();
            if (game.phase === "ready" || game.phase === "over") startGame(game);
            else togglePause(game);
          }}
        >
          {hud.phase === "play" ? "Ⅱ" : "GO"}
        </button>
        <button
          className="right"
          type="button"
          aria-label="Move right"
          onPointerDown={(event) => {
            event.preventDefault();
            pressSide("right", true);
          }}
          onPointerUp={(event) => {
            event.preventDefault();
            pressSide("right", false);
          }}
          onPointerLeave={() => pressSide("right", false)}
          onPointerCancel={() => pressSide("right", false)}
        >
          ▶
        </button>
      </div>

      <button
        className="sound"
        type="button"
        aria-pressed={hud.sound}
        aria-label={hud.sound ? "Mute sound" : "Enable sound"}
        onClick={() => {
          const game = gameRef.current;
          if (!game) return;
          game.soundEnabled = !game.soundEnabled;
          if (game.soundEnabled) resumeAudio();
        }}
      >
        SFX {hud.sound ? "ON" : "OFF"}
      </button>

      <button
        className="reset"
        type="button"
        aria-label="Reset game"
        onClick={() => {
          const game = gameRef.current;
          if (!game) return;
          resetGame(game);
        }}
      >
        RESET
      </button>
    </div>
  );
}
