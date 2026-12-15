"use client";

import { useEffect, useRef, useState } from "react";
import {
  beginGame,
  createGame,
  draw,
  pauseForVisibility,
  setMove,
  setPointerTarget,
  setReducedMotion,
  syncHighScore,
  togglePause,
  tryLaunch,
  update,
  type Game,
} from "./game";

type Props = {
  fontClass: string;
  fontFamily: string;
};

type Tone = "hit" | "die" | "start" | "pause" | "lose";

function playTone(audio: AudioContext | null, muted: boolean, kind: Tone) {
  if (!audio || muted) return;
  const now = audio.currentTime;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.connect(gain);
  gain.connect(audio.destination);

  if (kind === "hit") {
    osc.type = "square";
    osc.frequency.setValueAtTime(440, now);
    osc.frequency.exponentialRampToValueAtTime(720, now + 0.05);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.045, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
    osc.start(now);
    osc.stop(now + 0.08);
    return;
  }

  if (kind === "lose") {
    osc.type = "triangle";
    osc.frequency.setValueAtTime(240, now);
    osc.frequency.exponentialRampToValueAtTime(120, now + 0.18);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.04, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
    osc.start(now);
    osc.stop(now + 0.22);
    return;
  }

  if (kind === "die") {
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(200, now);
    osc.frequency.exponentialRampToValueAtTime(70, now + 0.3);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.05, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
    osc.start(now);
    osc.stop(now + 0.34);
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
  osc.frequency.setValueAtTime(280, now);
  osc.frequency.setValueAtTime(420, now + 0.07);
  osc.frequency.setValueAtTime(560, now + 0.14);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.045, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
  osc.start(now);
  osc.stop(now + 0.24);
}

export default function BrickoutGame({ fontClass, fontFamily }: Props) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game>(createGame());
  const sizeRef = useRef({ w: 0, h: 0, dpr: 1 });
  const fontRef = useRef(fontFamily);
  const audioRef = useRef<AudioContext | null>(null);
  const mutedRef = useRef(true);
  const lastScoreRef = useRef(0);
  const lastLivesRef = useRef(3);
  const lastPhaseRef = useRef<Game["phase"]>("start");
  const [hud, setHud] = useState({
    score: 0,
    highScore: 0,
    lives: 3,
    phase: "start" as Game["phase"],
  });
  const [muted, setMuted] = useState(true);

  const ensureAudio = () => {
    if (typeof window === "undefined") return null;
    if (!audioRef.current) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
      lastScoreRef.current = game.score;
      lastLivesRef.current = game.lives;
    }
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
      const game = gameRef.current;
      const aspect = game.width / game.height;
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
    syncHighScore(gameRef.current);
    setHud({
      score: gameRef.current.score,
      highScore: gameRef.current.highScore,
      lives: gameRef.current.lives,
      phase: gameRef.current.phase,
    });

    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const applyMotion = () => setReducedMotion(gameRef.current, media.matches);
    applyMotion();
    media.addEventListener("change", applyMotion);

    let frame = 0;
    let last = performance.now();
    let acc = 0;
    const FIXED = 1 / 60;

    const loop = (now: number) => {
      const game = gameRef.current;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      acc += dt;
      while (acc >= FIXED) {
        update(game, FIXED);
        acc -= FIXED;
      }

      if (game.score > lastScoreRef.current) {
        playTone(audioRef.current, mutedRef.current, "hit");
      }
      if (game.lives < lastLivesRef.current && game.phase === "play") {
        playTone(audioRef.current, mutedRef.current, "lose");
      }
      if (lastPhaseRef.current !== "over" && game.phase === "over") {
        playTone(audioRef.current, mutedRef.current, "die");
      }
      lastScoreRef.current = game.score;
      lastLivesRef.current = game.lives;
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
        prev.lives === game.lives &&
        prev.phase === game.phase
          ? prev
          : {
              score: game.score,
              highScore: game.highScore,
              lives: game.lives,
              phase: game.phase,
            },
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
    const onKeyDown = (event: KeyboardEvent) => {
      const game = gameRef.current;
      if (event.key === "ArrowLeft" || event.key === "a" || event.key === "A") {
        event.preventDefault();
        ensureAudio();
        if (game.phase === "start" || game.phase === "over") startOrRestart();
        else if (game.phase === "paused") togglePause(game);
        setMove(game, "left", true);
        return;
      }
      if (event.key === "ArrowRight" || event.key === "d" || event.key === "D") {
        event.preventDefault();
        ensureAudio();
        if (game.phase === "start" || game.phase === "over") startOrRestart();
        else if (game.phase === "paused") togglePause(game);
        setMove(game, "right", true);
        return;
      }
      if (event.key === " " || event.key === "Enter") {
        event.preventDefault();
        ensureAudio();
        if (game.phase === "start" || game.phase === "over") startOrRestart();
        else if (game.phase === "paused") togglePause(game);
        else if (game.phase === "play") tryLaunch(game);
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

    const onKeyUp = (event: KeyboardEvent) => {
      const game = gameRef.current;
      if (event.key === "ArrowLeft" || event.key === "a" || event.key === "A") {
        setMove(game, "left", false);
      }
      if (event.key === "ArrowRight" || event.key === "d" || event.key === "D") {
        setMove(game, "right", false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  const pointerToFieldX = (clientX: number) => {
    const canvas = canvasRef.current;
    const game = gameRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0) return null;
    const scale = Math.min(rect.width / game.width, rect.height / game.height);
    const ox = (rect.width - game.width * scale) / 2;
    return (clientX - rect.left - ox) / scale;
  };

  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    ensureAudio();
    const game = gameRef.current;
    if (game.phase === "start" || game.phase === "over") {
      startOrRestart();
      return;
    }
    if (game.phase === "paused") {
      togglePause(game);
      return;
    }
    const x = pointerToFieldX(event.clientX);
    if (x !== null) {
      setPointerTarget(game, x);
      tryLaunch(game);
    }
    canvasRef.current?.setPointerCapture(event.pointerId);
  };

  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (event.buttons === 0 && event.pointerType === "mouse") return;
    const game = gameRef.current;
    if (game.phase !== "play") return;
    const x = pointerToFieldX(event.clientX);
    if (x !== null) setPointerTarget(game, x);
  };

  const onPointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    setPointerTarget(gameRef.current, null);
    try {
      canvasRef.current?.releasePointerCapture(event.pointerId);
    } catch {
      // Ignore if capture was never set.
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
      aria-label="Brickout endless brick breaker"
      onContextMenu={(event) => event.preventDefault()}
    >
      <header className="hud">
        <h1 className="title">BRICKOUT</h1>
        <div className="scores" aria-live="polite">
          <div className="score-block">
            <span className="label" id="brickout-score-label">
              SCORE
            </span>
            <span className="value" aria-labelledby="brickout-score-label">
              {hud.score}
            </span>
          </div>
          <div className="score-block">
            <span className="label" id="brickout-hi-label">
              HI
            </span>
            <span className="value" aria-labelledby="brickout-hi-label">
              {hud.highScore}
            </span>
          </div>
          <div className="score-block">
            <span className="label" id="brickout-lives-label">
              BALLS
            </span>
            <span className="value" aria-labelledby="brickout-lives-label">
              {hud.lives}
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
          aria-label="Brickout playfield. Move with arrows or A and D. Space launches the ball. Press Enter to start. Press P or Escape to pause."
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
        />
      </div>

      <footer className="controls">
        <p className="hint" id="brickout-controls-hint">
          ← → / A D move · Space launch · Enter start · P / Esc pause · drag paddle
        </p>
      </footer>

      <div className="touchbar" aria-label="Paddle controls" role="group">
        <button
          type="button"
          className="left"
          aria-label="Move paddle left"
          onPointerDown={(event) => {
            event.preventDefault();
            ensureAudio();
            const game = gameRef.current;
            if (game.phase === "start" || game.phase === "over") startOrRestart();
            setMove(game, "left", true);
          }}
          onPointerUp={() => setMove(gameRef.current, "left", false)}
          onPointerLeave={() => setMove(gameRef.current, "left", false)}
          onPointerCancel={() => setMove(gameRef.current, "left", false)}
        >
          ◀
        </button>
        <button
          type="button"
          className="launch"
          aria-label="Launch ball"
          onPointerDown={(event) => {
            event.preventDefault();
            ensureAudio();
            const game = gameRef.current;
            if (game.phase === "start" || game.phase === "over") startOrRestart();
            else if (game.phase === "paused") togglePause(game);
            else tryLaunch(game);
          }}
        >
          FIRE
        </button>
        <button
          type="button"
          className="right"
          aria-label="Move paddle right"
          onPointerDown={(event) => {
            event.preventDefault();
            ensureAudio();
            const game = gameRef.current;
            if (game.phase === "start" || game.phase === "over") startOrRestart();
            setMove(game, "right", true);
          }}
          onPointerUp={() => setMove(gameRef.current, "right", false)}
          onPointerLeave={() => setMove(gameRef.current, "right", false)}
          onPointerCancel={() => setMove(gameRef.current, "right", false)}
        >
          ▶
        </button>
      </div>
    </div>
  );
}
