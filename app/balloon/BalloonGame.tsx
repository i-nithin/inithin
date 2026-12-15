"use client";

import { useEffect, useRef, useState } from "react";
import {
  createGame,
  draw,
  LOGICAL_H,
  LOGICAL_W,
  loadHighScore,
  moveAim,
  resetRound,
  setAim,
  setPausedForVisibility,
  togglePause,
  tryPopAt,
  update,
  type Game,
  type SfxKind,
} from "./game";

type Props = {
  fontClass: string;
  fontFamily: string;
};

type Hud = {
  score: number;
  highScore: number;
  lives: number;
  timeLeft: number;
  combo: number;
  phase: Game["phase"];
  soundEnabled: boolean;
};

const AIM_SPEED = 90;

function createSfx() {
  let context: AudioContext | null = null;

  const ensure = () => {
    if (typeof window === "undefined") return null;
    if (!context) {
      const AudioContextCtor =
        window.AudioContext ??
        (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioContextCtor) return null;
      context = new AudioContextCtor();
    }
    if (context.state === "suspended") {
      void context.resume();
    }
    return context;
  };

  return (kind: SfxKind, enabled: boolean) => {
    if (!enabled) return;
    const ctx = ensure();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.connect(gain);
    gain.connect(ctx.destination);

    if (kind === "pop") {
      osc.type = "square";
      osc.frequency.setValueAtTime(520, now);
      osc.frequency.exponentialRampToValueAtTime(180, now + 0.09);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.08, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
      osc.start(now);
      osc.stop(now + 0.11);
      return;
    }

    if (kind === "miss") {
      osc.type = "triangle";
      osc.frequency.setValueAtTime(180, now);
      osc.frequency.exponentialRampToValueAtTime(70, now + 0.18);
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.exponentialRampToValueAtTime(0.06, now + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
      osc.start(now);
      osc.stop(now + 0.22);
      return;
    }

    if (kind === "start") {
      osc.type = "square";
      osc.frequency.setValueAtTime(260, now);
      osc.frequency.setValueAtTime(390, now + 0.08);
      gain.gain.setValueAtTime(0.05, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
      osc.start(now);
      osc.stop(now + 0.22);
      return;
    }

    if (kind === "pause") {
      osc.type = "square";
      osc.frequency.setValueAtTime(220, now);
      gain.gain.setValueAtTime(0.04, now);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
      osc.start(now);
      osc.stop(now + 0.09);
      return;
    }

    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(55, now + 0.35);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.07, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);
    osc.start(now);
    osc.stop(now + 0.42);
  };
}

function readReducedMotion(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export default function BalloonGame({ fontClass, fontFamily }: Props) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);
  const fontRef = useRef(fontFamily);
  const keysRef = useRef({
    up: false,
    down: false,
    left: false,
    right: false,
  });
  const playSfxRef = useRef(createSfx());
  const [hud, setHud] = useState<Hud>({
    score: 0,
    highScore: 0,
    lives: 3,
    timeLeft: 60,
    combo: 0,
    phase: "start",
    soundEnabled: false,
  });

  useEffect(() => {
    fontRef.current = fontFamily;
  }, [fontFamily]);

  useEffect(() => {
    const reduced = readReducedMotion();
    gameRef.current = createGame(reduced);
    gameRef.current.highScore = loadHighScore();
    setHud((prev) => ({ ...prev, highScore: gameRef.current?.highScore ?? 0 }));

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
      const aspect = LOGICAL_W / LOGICAL_H;
      let w = availW;
      let h = w / aspect;
      if (h > availH) {
        h = availH;
        w = h * aspect;
      }
      // Snap to integer CSS pixels for crisp upscaling.
      w = Math.max(LOGICAL_W, Math.floor(w));
      h = Math.max(LOGICAL_H, Math.floor(w / aspect));
      if (h > availH) {
        h = Math.max(LOGICAL_H, Math.floor(availH));
        w = Math.max(LOGICAL_W, Math.floor(h * aspect));
      }
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      canvas.width = LOGICAL_W;
      canvas.height = LOGICAL_H;
    };

    const observer = new ResizeObserver(fit);
    observer.observe(stage);
    fit();
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    let accumulator = 0;
    const FIXED = 1 / 60;

    const loop = (now: number) => {
      const game = gameRef.current;
      if (!game) {
        frame = requestAnimationFrame(loop);
        return;
      }

      const rawDt = (now - last) / 1000;
      last = now;
      accumulator += Math.min(0.25, rawDt);

      const playSfx = (kind: SfxKind) => playSfxRef.current(kind, game.soundEnabled);

      const keys = keysRef.current;
      if (game.phase === "play") {
        const dx = (keys.left ? -1 : 0) + (keys.right ? 1 : 0);
        const dy = (keys.up ? -1 : 0) + (keys.down ? 1 : 0);
        if (dx !== 0 || dy !== 0) {
          moveAim(game, dx * AIM_SPEED * Math.min(rawDt, 0.05), dy * AIM_SPEED * Math.min(rawDt, 0.05));
        }
      }

      while (accumulator >= FIXED) {
        update(game, FIXED, playSfx);
        accumulator -= FIXED;
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          draw(ctx, game, fontRef.current);
        }
      }

      setHud((prev) => {
        const next: Hud = {
          score: game.score,
          highScore: game.highScore,
          lives: game.lives,
          timeLeft: Math.ceil(game.timeLeft),
          combo: game.combo,
          phase: game.phase,
          soundEnabled: game.soundEnabled,
        };
        return prev.score === next.score &&
          prev.highScore === next.highScore &&
          prev.lives === next.lives &&
          prev.timeLeft === next.timeLeft &&
          prev.combo === next.combo &&
          prev.phase === next.phase &&
          prev.soundEnabled === next.soundEnabled
          ? prev
          : next;
      });

      frame = requestAnimationFrame(loop);
    };

    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    const startOrRestart = () => {
      const game = gameRef.current;
      if (!game) return;
      if (game.phase === "start" || game.phase === "over") {
        resetRound(game);
        playSfxRef.current("start", game.soundEnabled);
      }
    };

    const onKeyDown = (event: KeyboardEvent) => {
      const game = gameRef.current;
      if (!game) return;
      const key = event.key;

      if (key === "ArrowUp" || key === "w" || key === "W") {
        event.preventDefault();
        keysRef.current.up = true;
        game.aimVisible = true;
        return;
      }
      if (key === "ArrowDown" || key === "s" || key === "S") {
        event.preventDefault();
        keysRef.current.down = true;
        game.aimVisible = true;
        return;
      }
      if (key === "ArrowLeft" || key === "a" || key === "A") {
        event.preventDefault();
        keysRef.current.left = true;
        game.aimVisible = true;
        return;
      }
      if (key === "ArrowRight" || key === "d" || key === "D") {
        event.preventDefault();
        keysRef.current.right = true;
        game.aimVisible = true;
        return;
      }

      if (key === "p" || key === "P" || key === "Escape") {
        event.preventDefault();
        if (game.phase === "play" || game.phase === "paused") {
          togglePause(game);
          playSfxRef.current("pause", game.soundEnabled);
        }
        return;
      }

      if (key === "m" || key === "M") {
        event.preventDefault();
        game.soundEnabled = !game.soundEnabled;
        return;
      }

      if (key === " " || key === "Enter") {
        event.preventDefault();
        if (game.phase === "start" || game.phase === "over") {
          startOrRestart();
          return;
        }
        if (game.phase === "paused") {
          togglePause(game);
          return;
        }
        if (game.phase === "play") {
          tryPopAt(game, game.aimX, game.aimY, (kind) =>
            playSfxRef.current(kind, game.soundEnabled),
          );
        }
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      const key = event.key;
      if (key === "ArrowUp" || key === "w" || key === "W") keysRef.current.up = false;
      if (key === "ArrowDown" || key === "s" || key === "S") keysRef.current.down = false;
      if (key === "ArrowLeft" || key === "a" || key === "A") keysRef.current.left = false;
      if (key === "ArrowRight" || key === "d" || key === "D") keysRef.current.right = false;
    };

    const onVisibility = () => {
      const game = gameRef.current;
      if (!game) return;
      setPausedForVisibility(game, document.hidden);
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

  const toLogical = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    return {
      x: ((clientX - rect.left) / rect.width) * LOGICAL_W,
      y: ((clientY - rect.top) / rect.height) * LOGICAL_H,
    };
  };

  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const game = gameRef.current;
    if (!game) return;
    event.preventDefault();
    canvasRef.current?.focus();

    if (game.phase === "start" || game.phase === "over") {
      resetRound(game);
      playSfxRef.current("start", game.soundEnabled);
      return;
    }
    if (game.phase === "paused") {
      togglePause(game);
      return;
    }

    const point = toLogical(event.clientX, event.clientY);
    if (!point) return;
    setAim(game, point.x, point.y);
    tryPopAt(game, point.x, point.y, (kind) => playSfxRef.current(kind, game.soundEnabled));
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
      aria-label="Balloon Pop arcade game"
      onContextMenu={(event) => event.preventDefault()}
    >
      <header className="hud">
        <h1 className="title">BALLOON POP</h1>
        <div className="meters" aria-live="polite">
          <div className="meter">
            <span className="label">SCORE</span>
            <span className="value">{hud.score}</span>
          </div>
          <div className="meter">
            <span className="label">BEST</span>
            <span className="value">{hud.highScore}</span>
          </div>
          <div className="meter">
            <span className="label">TIME</span>
            <span className="value">{hud.timeLeft}</span>
          </div>
        </div>
        <div className="lives" aria-label={`${hud.lives} lives remaining`}>
          {Array.from({ length: 3 }, (_, index) => (
            <i key={index} className={index < hud.lives ? "on" : "off"} />
          ))}
        </div>
        {hud.combo > 1 ? (
          <span className="combo" aria-label={`Combo ${hud.combo}`}>
            x{hud.combo}
          </span>
        ) : null}
      </header>

      <div className="stage" ref={stageRef}>
        <canvas
          ref={canvasRef}
          tabIndex={0}
          aria-label={`Balloon Pop playfield. ${phaseLabel}. Use arrow keys to aim, Space to pop, or tap balloons.`}
          onPointerDown={onPointerDown}
        />
      </div>

      <footer className="hints">
        <p className="controls-hint">
          <span className="sr-only">Controls: </span>
          Arrows / WASD aim · Space pop · P / Esc pause · M sound (
          {hud.soundEnabled ? "on" : "off"}) · Tap to pop
        </p>
        <div className="touch-bar" aria-label="Touch controls">
          <button
            type="button"
            className="touch-btn"
            aria-label="Pop at aim"
            onPointerDown={(event) => {
              event.preventDefault();
              const game = gameRef.current;
              if (!game) return;
              if (game.phase === "start" || game.phase === "over") {
                resetRound(game);
                playSfxRef.current("start", game.soundEnabled);
                return;
              }
              if (game.phase === "paused") {
                togglePause(game);
                return;
              }
              tryPopAt(game, game.aimX, game.aimY, (kind) =>
                playSfxRef.current(kind, game.soundEnabled),
              );
            }}
          >
            POP
          </button>
          <button
            type="button"
            className="touch-btn"
            aria-label={hud.phase === "paused" ? "Resume" : "Pause"}
            onPointerDown={(event) => {
              event.preventDefault();
              const game = gameRef.current;
              if (!game) return;
              if (game.phase === "play" || game.phase === "paused") {
                togglePause(game);
                playSfxRef.current("pause", game.soundEnabled);
              }
            }}
          >
            {hud.phase === "paused" ? "GO" : "II"}
          </button>
          <button
            type="button"
            className="touch-btn"
            aria-label={hud.soundEnabled ? "Mute sound" : "Enable sound"}
            onPointerDown={(event) => {
              event.preventDefault();
              const game = gameRef.current;
              if (!game) return;
              game.soundEnabled = !game.soundEnabled;
            }}
          >
            {hud.soundEnabled ? "SFX" : "MUTE"}
          </button>
        </div>
      </footer>
    </div>
  );
}
