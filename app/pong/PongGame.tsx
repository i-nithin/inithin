"use client";

import { useEffect, useRef, useState } from "react";
import {
  createGame,
  draw,
  resetGame,
  setInputDir,
  setPaused,
  setPointerTarget,
  startPlay,
  togglePause,
  update,
  type Game,
  type Sfx,
} from "./game";

const FIXED = 1 / 60;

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

type Tone = Exclude<Sfx, null>;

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
    osc.frequency.exponentialRampToValueAtTime(660, now + 0.05);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.045, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.07);
    osc.start(now);
    osc.stop(now + 0.08);
    return;
  }

  if (kind === "wall") {
    osc.type = "square";
    osc.frequency.setValueAtTime(220, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.03, now + 0.005);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
    osc.start(now);
    osc.stop(now + 0.06);
    return;
  }

  if (kind === "score") {
    osc.type = "triangle";
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.setValueAtTime(780, now + 0.08);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.04, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc.start(now);
    osc.stop(now + 0.17);
    return;
  }

  if (kind === "die") {
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(70, now + 0.32);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.05, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
    osc.start(now);
    osc.stop(now + 0.35);
    return;
  }

  osc.type = "square";
  osc.frequency.setValueAtTime(260, now);
  osc.frequency.setValueAtTime(390, now + 0.06);
  osc.frequency.setValueAtTime(520, now + 0.12);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.04, now + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.2);
  osc.start(now);
  osc.stop(now + 0.21);
}

export default function PongGame({ fontClass, fontFamily }: Props) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);
  const sizeRef = useRef({ w: 0, h: 0, dpr: 1 });
  const fontRef = useRef(fontFamily);
  const audioRef = useRef<AudioContext | null>(null);
  const mutedRef = useRef(true);
  const keysRef = useRef({ up: false, down: false });
  const [hud, setHud] = useState<Hud>({
    score: 0,
    highScore: 0,
    phase: "start",
    muted: true,
  });
  const [ready, setReady] = useState(false);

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

  const syncInputDir = () => {
    const game = gameRef.current;
    if (!game) return;
    const { up, down } = keysRef.current;
    if (up === down) setInputDir(game, 0);
    else setInputDir(game, up ? -1 : 1);
  };

  useEffect(() => {
    fontRef.current = fontFamily;
  }, [fontFamily]);

  useEffect(() => {
    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    gameRef.current = createGame(reduced);
    mutedRef.current = true;
    setHud({
      score: gameRef.current.score,
      highScore: gameRef.current.highScore,
      phase: gameRef.current.phase,
      muted: true,
    });
    setReady(true);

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
    if (!stage || !canvas || !ready) return;

    const fit = () => {
      const style = getComputedStyle(stage);
      const padX = parseFloat(style.paddingLeft) + parseFloat(style.paddingRight);
      const padY = parseFloat(style.paddingTop) + parseFloat(style.paddingBottom);
      const availW = Math.max(1, stage.clientWidth - padX);
      const availH = Math.max(1, stage.clientHeight - padY);
      const game = gameRef.current;
      if (!game) return;
      const aspect = game.width / game.height;
      let w = availW;
      let h = w / aspect;
      if (h > availH) {
        h = availH;
        w = h * aspect;
      }
      w = Math.max(1, Math.floor(w));
      h = Math.max(1, Math.floor(h));
      // Fixed logical buffer → CSS upscale with image-rendering: pixelated.
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      canvas.width = game.width;
      canvas.height = game.height;
      sizeRef.current = { w, h, dpr: 1 };
    };

    const observer = new ResizeObserver(fit);
    observer.observe(stage);
    fit();
    return () => observer.disconnect();
  }, [ready]);

  useEffect(() => {
    if (!ready) return;
    let frame = 0;
    let last = performance.now();
    let acc = 0;

    const loop = (now: number) => {
      const game = gameRef.current;
      if (!game) {
        frame = requestAnimationFrame(loop);
        return;
      }
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      acc += dt;
      while (acc >= FIXED) {
        update(game, FIXED);
        if (game.sfx) {
          playTone(audioRef.current, mutedRef.current, game.sfx);
          game.sfx = null;
        }
        acc -= FIXED;
      }

      const canvas = canvasRef.current;
      const { w, h } = sizeRef.current;
      if (canvas && w > 0 && h > 0) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.imageSmoothingEnabled = false;
          draw(ctx, game, fontRef.current);
        }
      }

      setHud((prev) =>
        prev.score === game.score &&
        prev.highScore === game.highScore &&
        prev.phase === game.phase &&
        prev.muted === mutedRef.current
          ? prev
          : {
              score: game.score,
              highScore: game.highScore,
              phase: game.phase,
              muted: mutedRef.current,
            },
      );
      frame = requestAnimationFrame(loop);
    };

    frame = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(frame);
  }, [ready]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const game = gameRef.current;
      if (!game) return;

      if (event.key === "p" || event.key === "P" || event.key === "Escape") {
        event.preventDefault();
        if (game.phase === "play" || game.phase === "paused") togglePause(game);
        return;
      }

      if (event.key === "m" || event.key === "M") {
        event.preventDefault();
        mutedRef.current = !mutedRef.current;
        game.muted = mutedRef.current;
        if (!mutedRef.current) ensureAudio();
        return;
      }

      if (event.key === " " || event.key === "Enter") {
        event.preventDefault();
        ensureAudio();
        if (game.phase === "start") startPlay(game);
        else if (game.phase === "over" && game.phaseTime >= 0.25) {
          resetGame(game);
          startPlay(game);
        } else if (game.phase === "paused") {
          setPaused(game, false);
        }
        return;
      }

      if (
        event.key === "ArrowUp" ||
        event.key === "w" ||
        event.key === "W"
      ) {
        event.preventDefault();
        keysRef.current.up = true;
        syncInputDir();
        return;
      }
      if (
        event.key === "ArrowDown" ||
        event.key === "s" ||
        event.key === "S"
      ) {
        event.preventDefault();
        keysRef.current.down = true;
        syncInputDir();
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (
        event.key === "ArrowUp" ||
        event.key === "w" ||
        event.key === "W"
      ) {
        keysRef.current.up = false;
        syncInputDir();
      } else if (
        event.key === "ArrowDown" ||
        event.key === "s" ||
        event.key === "S"
      ) {
        keysRef.current.down = false;
        syncInputDir();
      }
    };

    const onVisibility = () => {
      const game = gameRef.current;
      if (!game) return;
      if (document.hidden) setPaused(game, true);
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

  const logicalYFromClient = (clientY: number): number | null => {
    const canvas = canvasRef.current;
    const game = gameRef.current;
    if (!canvas || !game) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.height <= 0) return null;
    const y = ((clientY - rect.top) / rect.height) * game.height;
    return y;
  };

  const onCanvasActivate = () => {
    const game = gameRef.current;
    if (!game) return;
    ensureAudio();
    if (game.phase === "start") startPlay(game);
    else if (game.phase === "over" && game.phaseTime >= 0.25) {
      resetGame(game);
      startPlay(game);
    } else if (game.phase === "paused") {
      setPaused(game, false);
    }
  };

  const onPointerDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const game = gameRef.current;
    if (!game) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    ensureAudio();
    if (game.phase === "start" || game.phase === "over" || game.phase === "paused") {
      onCanvasActivate();
    }
    const y = logicalYFromClient(event.clientY);
    if (y !== null && (game.phase === "play" || game.phase === "paused")) {
      setPointerTarget(game, y);
    }
  };

  const onPointerMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const game = gameRef.current;
    if (!game || !event.currentTarget.hasPointerCapture(event.pointerId)) return;
    const y = logicalYFromClient(event.clientY);
    if (y !== null) setPointerTarget(game, y);
  };

  const onPointerUp = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const game = gameRef.current;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    if (game) setPointerTarget(game, null);
  };

  const holdDir = (dir: -1 | 1, down: boolean) => {
    if (dir < 0) keysRef.current.up = down;
    else keysRef.current.down = down;
    syncInputDir();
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
      aria-label="Pong survival versus CPU"
      onContextMenu={(event) => event.preventDefault()}
    >
      <header className="hud">
        <h1 className="title">PONG</h1>
        <div className="scores" aria-live="polite">
          <span className="label">SCORE</span>
          <span className="value">{hud.score}</span>
          <span className="hi">
            <span className="label">HI</span>
            <span className="value">{hud.highScore}</span>
          </span>
        </div>
        <p className="status" aria-live="polite">
          {phaseLabel}
        </p>
        <button
          type="button"
          className="mute"
          aria-pressed={!hud.muted}
          aria-label={hud.muted ? "Unmute sound" : "Mute sound"}
          onClick={() => {
            mutedRef.current = !mutedRef.current;
            if (gameRef.current) gameRef.current.muted = mutedRef.current;
            if (!mutedRef.current) ensureAudio();
            setHud((prev) => ({ ...prev, muted: mutedRef.current }));
          }}
        >
          {hud.muted ? "SFX OFF" : "SFX ON"}
        </button>
      </header>

      <div className="stage" ref={stageRef}>
        <canvas
          ref={canvasRef}
          tabIndex={0}
          aria-label="Pong court. Arrow keys or W S move paddle. P or Escape pauses. M toggles sound."
          aria-describedby="pong-controls-hint"
          onPointerDown={onPointerDown}
          onPointerMove={onPointerMove}
          onPointerUp={onPointerUp}
          onPointerCancel={onPointerUp}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              onCanvasActivate();
            }
          }}
        />
      </div>

      <p className="hint" id="pong-controls-hint">
        ↑↓ / W S move · P / Esc pause · M sound · Enter start
      </p>

      <div className="vpad" aria-label="Paddle controls" role="group">
        <button
          type="button"
          className="up"
          aria-label="Move paddle up"
          onPointerDown={(event) => {
            event.preventDefault();
            holdDir(-1, true);
          }}
          onPointerUp={(event) => {
            event.preventDefault();
            holdDir(-1, false);
          }}
          onPointerCancel={(event) => {
            event.preventDefault();
            holdDir(-1, false);
          }}
          onPointerLeave={(event) => {
            if (event.buttons === 0) holdDir(-1, false);
          }}
        >
          ▲
        </button>
        <button
          type="button"
          className="down"
          aria-label="Move paddle down"
          onPointerDown={(event) => {
            event.preventDefault();
            holdDir(1, true);
          }}
          onPointerUp={(event) => {
            event.preventDefault();
            holdDir(1, false);
          }}
          onPointerCancel={(event) => {
            event.preventDefault();
            holdDir(1, false);
          }}
          onPointerLeave={(event) => {
            if (event.buttons === 0) holdDir(1, false);
          }}
        >
          ▼
        </button>
        <button
          type="button"
          className="pause"
          aria-label={hud.phase === "paused" ? "Resume" : "Pause"}
          onPointerDown={(event) => {
            event.preventDefault();
            const game = gameRef.current;
            if (!game) return;
            if (game.phase === "play" || game.phase === "paused") togglePause(game);
          }}
        >
          {hud.phase === "paused" ? "GO" : "II"}
        </button>
      </div>
    </div>
  );
}
