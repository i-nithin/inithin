"use client";

import { useEffect, useRef, useState } from "react";
import {
  beginGame,
  createGame,
  draw,
  pauseForVisibility,
  setDirection,
  setReducedMotion,
  syncHighScore,
  togglePause,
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

type Tone = "eat" | "die" | "start" | "pause";

function playTone(audio: AudioContext | null, muted: boolean, kind: Tone) {
  if (!audio || muted) return;
  const now = audio.currentTime;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.connect(gain);
  gain.connect(audio.destination);

  if (kind === "eat") {
    osc.type = "square";
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(880, now + 0.08);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.05, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
    osc.start(now);
    osc.stop(now + 0.11);
    return;
  }

  if (kind === "die") {
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(80, now + 0.28);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.05, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.3);
    osc.start(now);
    osc.stop(now + 0.32);
    return;
  }

  if (kind === "pause") {
    osc.type = "triangle";
    osc.frequency.setValueAtTime(330, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.03, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);
    osc.start(now);
    osc.stop(now + 0.09);
    return;
  }

  osc.type = "square";
  osc.frequency.setValueAtTime(260, now);
  osc.frequency.setValueAtTime(390, now + 0.07);
  osc.frequency.setValueAtTime(520, now + 0.14);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.045, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
  osc.start(now);
  osc.stop(now + 0.24);
}

export default function SnakeGame({ fontClass, fontFamily }: Props) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game>(createGame());
  const sizeRef = useRef({ w: 0, h: 0, dpr: 1 });
  const fontRef = useRef(fontFamily);
  const pointerRef = useRef({ x: 0, y: 0, down: false });
  const audioRef = useRef<AudioContext | null>(null);
  const mutedRef = useRef(true);
  const lastScoreRef = useRef(0);
  const lastPhaseRef = useRef<Game["phase"]>("start");
  const [hud, setHud] = useState({ score: 0, highScore: 0, phase: "start" as Game["phase"] });
  const [muted, setMuted] = useState(true);

  const ensureAudio = () => {
    if (typeof window === "undefined") return null;
    if (!audioRef.current) {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      audioRef.current = new Ctx();
    }
    if (audioRef.current.state === "suspended") {
      void audioRef.current.resume();
    }
    return audioRef.current;
  };

  const startOrRestart = () => {
    const game = gameRef.current;
    const before = game.phase;
    beginGame(game);
    if (game.phase === "play" && before !== "play") {
      playTone(ensureAudio(), mutedRef.current, "start");
    }
  };

  const steer = (dir: Dir) => {
    const game = gameRef.current;
    if (game.phase === "start" || game.phase === "over") {
      startOrRestart();
      setDirection(game, dir);
      return;
    }
    if (game.phase === "paused") {
      togglePause(game);
    }
    setDirection(game, dir);
  };

  useEffect(() => {
    fontRef.current = fontFamily;
  }, [fontFamily]);

  useEffect(() => {
    mutedRef.current = muted;
  }, [muted]);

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
      const side = Math.max(1, Math.floor(Math.min(availW, availH)));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.style.width = `${side}px`;
      canvas.style.height = `${side}px`;
      canvas.width = Math.floor(side * dpr);
      canvas.height = Math.floor(side * dpr);
      sizeRef.current = { w: side, h: side, dpr };
    };

    const observer = new ResizeObserver(fit);
    observer.observe(stage);
    fit();
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    syncHighScore(gameRef.current);
    setHud({
      score: gameRef.current.score,
      highScore: gameRef.current.highScore,
      phase: gameRef.current.phase,
    });

    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const applyMotion = () => setReducedMotion(gameRef.current, media.matches);
    applyMotion();
    media.addEventListener("change", applyMotion);

    let frame = 0;
    let last = performance.now();

    const loop = (now: number) => {
      const game = gameRef.current;
      const dt = (now - last) / 1000;
      last = now;
      update(game, dt);

      if (game.score > lastScoreRef.current) {
        playTone(audioRef.current, mutedRef.current, "eat");
      }
      if (lastPhaseRef.current !== "over" && game.phase === "over") {
        playTone(audioRef.current, mutedRef.current, "die");
      }
      lastScoreRef.current = game.score;
      lastPhaseRef.current = game.phase;

      const canvas = canvasRef.current;
      const { w, h, dpr } = sizeRef.current;
      if (canvas && w > 0 && h > 0) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.imageSmoothingEnabled = false;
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

    const onVisibility = () => {
      if (document.hidden) pauseForVisibility(gameRef.current);
    };
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelAnimationFrame(frame);
      media.removeEventListener("change", applyMotion);
      document.removeEventListener("visibilitychange", onVisibility);
      void audioRef.current?.close();
      audioRef.current = null;
    };
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const game = gameRef.current;
      const dir = KEYS[event.key];
      if (dir) {
        event.preventDefault();
        ensureAudio();
        steer(dir);
        return;
      }
      if (event.key === " " || event.key === "Enter") {
        event.preventDefault();
        ensureAudio();
        if (game.phase === "start" || game.phase === "over") startOrRestart();
        else if (game.phase === "paused") togglePause(game);
        return;
      }
      if (event.key === "p" || event.key === "P" || event.key === "Escape") {
        event.preventDefault();
        if (game.phase === "play" || game.phase === "paused") {
          togglePause(game);
          playTone(ensureAudio(), mutedRef.current, "pause");
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    pointerRef.current = { x: event.clientX, y: event.clientY, down: true };
    ensureAudio();
  };

  const onPointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!pointerRef.current.down) return;
    const dx = event.clientX - pointerRef.current.x;
    const dy = event.clientY - pointerRef.current.y;
    pointerRef.current.down = false;
    const game = gameRef.current;
    if (Math.hypot(dx, dy) < 24) {
      if (game.phase === "start" || game.phase === "over") startOrRestart();
      else if (game.phase === "paused") togglePause(game);
      return;
    }
    if (Math.abs(dx) > Math.abs(dy)) steer(dx > 0 ? "right" : "left");
    else steer(dy > 0 ? "down" : "up");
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
      aria-label="Snake arcade game"
      onContextMenu={(event) => event.preventDefault()}
    >
      <header className="hud">
        <h1 className="title">SNAKE</h1>
        <div className="scores" aria-live="polite">
          <div className="score-block">
            <span className="label" id="snake-score-label">
              SCORE
            </span>
            <span className="value" aria-labelledby="snake-score-label">
              {hud.score}
            </span>
          </div>
          <div className="score-block">
            <span className="label" id="snake-hi-label">
              HI
            </span>
            <span className="value" aria-labelledby="snake-hi-label">
              {hud.highScore}
            </span>
          </div>
        </div>
        <p className="status" aria-live="polite">
          {phaseLabel}
        </p>
        <button
          type="button"
          className="sound"
          aria-pressed={!muted}
          aria-label={muted ? "Unmute sound effects" : "Mute sound effects"}
          onClick={() => {
            const next = !muted;
            setMuted(next);
            mutedRef.current = next;
            if (!next) ensureAudio();
          }}
        >
          {muted ? "SFX OFF" : "SFX ON"}
        </button>
      </header>

      <div className="stage" ref={stageRef}>
        <canvas
          ref={canvasRef}
          tabIndex={0}
          aria-label="Snake playfield. Use arrow keys or WASD to move. Press Enter to start. Press P or Escape to pause."
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
        />
      </div>

      <footer className="controls">
        <p className="hint" id="snake-controls-hint">
          Arrows / WASD · Enter start · P / Esc pause · swipe or pad
        </p>
      </footer>

      <div className="dpad" aria-label="Direction pad" role="group">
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
              ensureAudio();
              steer(dir);
            }}
          >
            {glyph}
          </button>
        ))}
      </div>
    </div>
  );
}
