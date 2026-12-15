"use client";

import { useEffect, useRef, useState } from "react";
import {
  createGame,
  draw,
  loadHighScore,
  pauseForHidden,
  setDuck,
  setJump,
  togglePause,
  update,
  type Game,
} from "./game";

const STEP = 1 / 60;

type Props = {
  fontClass: string;
  fontFamily: string;
};

type Hud = {
  score: number;
  highScore: number;
  phase: Game["phase"];
  muted: boolean;
};

export default function DinoGame({ fontClass, fontFamily }: Props) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);
  const sizeRef = useRef({ w: 0, h: 0, dpr: 1 });
  const fontRef = useRef(fontFamily);
  const mutedRef = useRef(true);
  const audioRef = useRef<AudioContext | null>(null);
  const [hud, setHud] = useState<Hud>({
    score: 0,
    highScore: 0,
    phase: "start",
    muted: true,
  });

  useEffect(() => {
    fontRef.current = fontFamily;
  }, [fontFamily]);

  useEffect(() => {
    const high = loadHighScore();
    const game = createGame(high);
    game.reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    gameRef.current = game;
    setHud({
      score: 0,
      highScore: high,
      phase: "start",
      muted: true,
    });

    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onMotion = () => {
      if (gameRef.current) gameRef.current.reducedMotion = media.matches;
    };
    media.addEventListener("change", onMotion);
    return () => media.removeEventListener("change", onMotion);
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
      const aspect = 800 / 240;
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
    let alive = true;
    let prevPhase: Game["phase"] = "start";
    let prevScore = 0;

    const beep = (freq: number, dur: number, type: OscillatorType = "square") => {
      if (mutedRef.current) return;
      try {
        const ctx = audioRef.current;
        if (!ctx) return;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.value = freq;
        gain.gain.value = 0.04;
        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + dur);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + dur);
      } catch {
        // ignore audio failures
      }
    };

    const loop = (now: number) => {
      if (!alive) return;
      const game = gameRef.current;
      if (!game) {
        frame = requestAnimationFrame(loop);
        return;
      }

      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      acc += dt;
      let stepped = false;
      let guard = 0;
      while (acc >= STEP && guard < 5) {
        update(game, STEP);
        acc -= STEP;
        stepped = true;
        guard += 1;
      }

      if (stepped) {
        if (game.phase === "play" && game.score > prevScore && game.score % 100 === 0) {
          beep(660, 0.06);
        }
        if (prevPhase !== "over" && game.phase === "over") beep(140, 0.22, "sawtooth");
        if (
          (prevPhase === "start" || prevPhase === "over") &&
          game.phase === "play"
        ) {
          beep(420, 0.05);
        }
        prevPhase = game.phase;
        prevScore = game.score;
      }

      const canvas = canvasRef.current;
      const { w, h, dpr } = sizeRef.current;
      if (canvas && w > 0 && h > 0) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.imageSmoothingEnabled = false;
          draw(ctx, game, w, h, fontRef.current);
        }
      }

      setHud((prev) => {
        if (
          prev.score === game.score &&
          prev.highScore === game.highScore &&
          prev.phase === game.phase &&
          prev.muted === mutedRef.current
        ) {
          return prev;
        }
        return {
          score: game.score,
          highScore: game.highScore,
          phase: game.phase,
          muted: mutedRef.current,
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
    const ensureAudio = () => {
      if (!audioRef.current) {
        const Ctx = window.AudioContext || (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (Ctx) audioRef.current = new Ctx();
      }
      void audioRef.current?.resume();
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const game = gameRef.current;
      if (!game) return;
      const key = event.key;

      if (key === "p" || key === "P" || key === "Escape") {
        event.preventDefault();
        togglePause(game);
        return;
      }

      if (key === "ArrowDown" || key === "s" || key === "S") {
        event.preventDefault();
        ensureAudio();
        setDuck(game, true);
        return;
      }

      if (
        key === " " ||
        key === "Spacebar" ||
        key === "ArrowUp" ||
        key === "w" ||
        key === "W" ||
        key === "Enter"
      ) {
        event.preventDefault();
        ensureAudio();
        setJump(game);
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      const game = gameRef.current;
      if (!game) return;
      if (event.key === "ArrowDown" || event.key === "s" || event.key === "S") {
        event.preventDefault();
        setDuck(game, false);
      }
    };

    const onVisibility = () => {
      const game = gameRef.current;
      if (!game) return;
      if (document.hidden) pauseForHidden(game);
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

  const ensureAudio = () => {
    if (!audioRef.current) {
      const Ctx =
        window.AudioContext ||
        (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctx) audioRef.current = new Ctx();
    }
    void audioRef.current?.resume();
  };

  const jump = () => {
    const game = gameRef.current;
    if (!game) return;
    ensureAudio();
    setJump(game);
  };

  const duckDown = () => {
    const game = gameRef.current;
    if (!game) return;
    ensureAudio();
    setDuck(game, true);
  };

  const duckUp = () => {
    const game = gameRef.current;
    if (!game) return;
    setDuck(game, false);
  };

  const phaseLabel =
    hud.phase === "start"
      ? "Start screen"
      : hud.phase === "play"
        ? "Running"
        : hud.phase === "paused"
          ? "Paused"
          : "Game over";

  return (
    <div
      className={`cabinet ${fontClass}`}
      role="application"
      aria-label="Chrome Dino runner"
      onContextMenu={(event) => event.preventDefault()}
    >
      <header className="hud">
        <h1 className="title">CHROME DINO</h1>
        <div className="scores">
          <div>
            <span className="label" id="dino-score-label">
              SCORE
            </span>
            <span className="value" aria-labelledby="dino-score-label">
              {String(hud.score).padStart(5, "0")}
            </span>
          </div>
          <div>
            <span className="label" id="dino-hi-label">
              HI
            </span>
            <span className="value" aria-labelledby="dino-hi-label">
              {String(hud.highScore).padStart(5, "0")}
            </span>
          </div>
        </div>
        <p className="status" id="dino-status" aria-live="polite">
          {phaseLabel}
        </p>
      </header>

      <div className="stage" ref={stageRef}>
        <canvas
          ref={canvasRef}
          className="screen"
          tabIndex={0}
          aria-labelledby="dino-controls-hint"
          aria-describedby="dino-status"
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            const canvas = event.currentTarget;
            const rect = canvas.getBoundingClientRect();
            const y = event.clientY - rect.top;
            canvas.focus();
            if (y > rect.height * 0.62) {
              event.currentTarget.setPointerCapture(event.pointerId);
              duckDown();
            } else {
              jump();
            }
          }}
          onPointerUp={(event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) {
              event.currentTarget.releasePointerCapture(event.pointerId);
            }
            duckUp();
          }}
          onPointerCancel={duckUp}
        />
      </div>

      <p className="hint" id="dino-controls-hint">
        Space / Up jump · Down duck · P or Esc pause
      </p>

      <div className="touch" aria-label="Touch controls">
        <button
          type="button"
          className="jump"
          aria-label="Jump"
          onPointerDown={(event) => {
            event.preventDefault();
            jump();
          }}
        >
          JUMP
        </button>
        <button
          type="button"
          className="duck"
          aria-label="Duck"
          onPointerDown={(event) => {
            event.preventDefault();
            duckDown();
          }}
          onPointerUp={(event) => {
            event.preventDefault();
            duckUp();
          }}
          onPointerLeave={duckUp}
          onPointerCancel={duckUp}
        >
          DUCK
        </button>
      </div>

      <div className="toolbar">
        <button
          type="button"
          className="mute"
          aria-pressed={!hud.muted}
          aria-label={hud.muted ? "Sound off" : "Sound on"}
          onClick={() => {
            ensureAudio();
            mutedRef.current = !mutedRef.current;
            setHud((prev) => ({ ...prev, muted: mutedRef.current }));
          }}
        >
          {hud.muted ? "SFX OFF" : "SFX ON"}
        </button>
        <button
          type="button"
          className="pause"
          aria-label={hud.phase === "paused" ? "Resume" : "Pause"}
          onClick={() => {
            const game = gameRef.current;
            if (!game) return;
            togglePause(game);
          }}
        >
          {hud.phase === "paused" ? "RESUME" : "PAUSE"}
        </button>
      </div>
    </div>
  );
}
