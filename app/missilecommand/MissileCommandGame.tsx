"use client";

import { useEffect, useRef, useState } from "react";
import {
  createGame,
  draw,
  fireAt,
  fireAtAim,
  nudgeAim,
  setAim,
  setPaused,
  startPlay,
  syncHighScore,
  togglePause,
  update,
  WORLD_H,
  WORLD_W,
  type Game,
  type SfxEvent,
} from "./game";

const STEP = 1 / 60;
const AIM_SPEED = 110;

type Props = {
  fontClass: string;
  fontFamily: string;
};

type Hud = {
  score: number;
  highScore: number;
  phase: Game["phase"];
  ammo: number;
  muted: boolean;
};

type Tone = SfxEvent;

function playTone(audio: AudioContext | null, muted: boolean, kind: Tone) {
  if (!audio || muted) return;
  const now = audio.currentTime;
  const osc = audio.createOscillator();
  const gain = audio.createGain();
  osc.connect(gain);
  gain.connect(audio.destination);

  if (kind === "launch") {
    osc.type = "square";
    osc.frequency.setValueAtTime(180, now);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.08);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.04, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.1);
    osc.start(now);
    osc.stop(now + 0.11);
    return;
  }

  if (kind === "boom") {
    osc.type = "triangle";
    osc.frequency.setValueAtTime(140, now);
    osc.frequency.exponentialRampToValueAtTime(60, now + 0.18);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.05, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
    osc.start(now);
    osc.stop(now + 0.24);
    return;
  }

  if (kind === "city") {
    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(90, now);
    osc.frequency.exponentialRampToValueAtTime(40, now + 0.3);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.055, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.32);
    osc.start(now);
    osc.stop(now + 0.34);
    return;
  }

  if (kind === "over") {
    osc.type = "square";
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.setValueAtTime(160, now + 0.12);
    osc.frequency.setValueAtTime(90, now + 0.24);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.045, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.4);
    osc.start(now);
    osc.stop(now + 0.42);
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

export default function MissileCommandGame({ fontClass, fontFamily }: Props) {
  const stageRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const gameRef = useRef<Game | null>(null);
  const sizeRef = useRef({ w: 0, h: 0, dpr: 1 });
  const fontRef = useRef(fontFamily);
  const audioRef = useRef<AudioContext | null>(null);
  const mutedRef = useRef(true);
  const keysRef = useRef({
    left: false,
    right: false,
    up: false,
    down: false,
  });
  const [hud, setHud] = useState<Hud>({
    score: 0,
    highScore: 0,
    phase: "start",
    ammo: 10,
    muted: true,
  });
  const [ready, setReady] = useState(false);

  useEffect(() => {
    fontRef.current = fontFamily;
  }, [fontFamily]);

  useEffect(() => {
    mutedRef.current = hud.muted;
    if (gameRef.current) gameRef.current.muted = hud.muted;
  }, [hud.muted]);

  useEffect(() => {
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const game = createGame(reduced);
    syncHighScore(game);
    gameRef.current = game;
    setHud({
      score: game.score,
      highScore: game.highScore,
      phase: game.phase,
      ammo: game.ammo,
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
      const aspect = WORLD_W / WORLD_H;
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
  }, [ready]);

  useEffect(() => {
    if (!ready) return;
    let frame = 0;
    let last = performance.now();
    let acc = 0;
    let alive = true;

    const flushSfx = (game: Game) => {
      if (game.sfx.length === 0) return;
      const events = game.sfx.splice(0, game.sfx.length);
      for (const event of events) {
        playTone(audioRef.current, mutedRef.current, event);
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

      const keys = keysRef.current;
      if (game.phase === "play") {
        let dx = 0;
        let dy = 0;
        if (keys.left) dx -= 1;
        if (keys.right) dx += 1;
        if (keys.up) dy -= 1;
        if (keys.down) dy += 1;
        if (dx !== 0 || dy !== 0) {
          const len = Math.hypot(dx, dy) || 1;
          nudgeAim(game, (dx / len) * AIM_SPEED * dt, (dy / len) * AIM_SPEED * dt);
        }
      }

      let guard = 0;
      while (acc >= STEP && guard < 5) {
        update(game, STEP);
        acc -= STEP;
        guard += 1;
      }
      flushSfx(game);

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
          prev.ammo === game.ammo &&
          prev.muted === mutedRef.current
        ) {
          return prev;
        }
        return {
          score: game.score,
          highScore: game.highScore,
          phase: game.phase,
          ammo: game.ammo,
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
  }, [ready]);

  const ensureAudio = () => {
    if (!audioRef.current) {
      const Ctx =
        window.AudioContext ||
        (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (Ctx) audioRef.current = new Ctx();
    }
    void audioRef.current?.resume();
    return audioRef.current;
  };

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const game = gameRef.current;
      if (!game) return;
      const key = event.key;

      if (key === "p" || key === "P" || key === "Escape") {
        event.preventDefault();
        ensureAudio();
        togglePause(game);
        return;
      }

      if (key === "m" || key === "M") {
        event.preventDefault();
        mutedRef.current = !mutedRef.current;
        setHud((prev) => ({ ...prev, muted: mutedRef.current }));
        return;
      }

      if (key === "ArrowLeft" || key === "a" || key === "A") {
        event.preventDefault();
        keysRef.current.left = true;
        return;
      }
      if (key === "ArrowRight" || key === "d" || key === "D") {
        event.preventDefault();
        keysRef.current.right = true;
        return;
      }
      if (key === "ArrowUp" || key === "w" || key === "W") {
        event.preventDefault();
        keysRef.current.up = true;
        return;
      }
      if (key === "ArrowDown" || key === "s" || key === "S") {
        event.preventDefault();
        keysRef.current.down = true;
        return;
      }

      if (key === " " || key === "Spacebar") {
        event.preventDefault();
        ensureAudio();
        fireAtAim(game);
        return;
      }

      if (key === "Enter") {
        event.preventDefault();
        ensureAudio();
        if (game.phase === "start" || game.phase === "over") startPlay(game);
        else if (game.phase === "paused") setPaused(game, false);
        else fireAtAim(game);
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      const key = event.key;
      if (key === "ArrowLeft" || key === "a" || key === "A") keysRef.current.left = false;
      if (key === "ArrowRight" || key === "d" || key === "D") keysRef.current.right = false;
      if (key === "ArrowUp" || key === "w" || key === "W") keysRef.current.up = false;
      if (key === "ArrowDown" || key === "s" || key === "S") keysRef.current.down = false;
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
      void audioRef.current?.close();
      audioRef.current = null;
    };
  }, []);

  const canvasToWorld = (clientX: number, clientY: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const { w, h } = sizeRef.current;
    if (w <= 0 || h <= 0) return null;
    const scale = Math.min(w / WORLD_W, h / WORLD_H);
    const boardW = WORLD_W * scale;
    const boardH = WORLD_H * scale;
    const ox = (w - boardW) / 2;
    const oy = (h - boardH) / 2;
    const localX = ((clientX - rect.left) / rect.width) * w;
    const localY = ((clientY - rect.top) / rect.height) * h;
    return {
      x: (localX - ox) / scale,
      y: (localY - oy) / scale,
    };
  };

  const onPointer = (clientX: number, clientY: number, fire: boolean) => {
    const game = gameRef.current;
    if (!game) return;
    ensureAudio();
    const world = canvasToWorld(clientX, clientY);
    if (!world) return;
    setAim(game, world.x, world.y);
    if (fire) fireAt(game, world.x, world.y);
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
      aria-label="Missile Command endless defense game"
      onContextMenu={(event) => event.preventDefault()}
    >
      <header className="hud">
        <h1 className="title">MISSILE COMMAND</h1>
        <div className="scores" aria-live="polite">
          <div>
            <span className="label" id="mc-score-label">
              SCORE
            </span>
            <span className="value" aria-labelledby="mc-score-label">
              {hud.score}
            </span>
          </div>
          <div className="hi">
            <span className="label" id="mc-hi-label">
              HI
            </span>
            <span className="value" aria-labelledby="mc-hi-label">
              {hud.highScore}
            </span>
          </div>
          <div>
            <span className="label" id="mc-ammo-label">
              AMMO
            </span>
            <span className="value" aria-labelledby="mc-ammo-label">
              {hud.ammo}
            </span>
          </div>
        </div>
        <p className="status" id="mc-status" aria-live="polite">
          {phaseLabel}
        </p>
      </header>

      <div className="stage" ref={stageRef}>
        <canvas
          ref={canvasRef}
          tabIndex={0}
          aria-labelledby="mc-controls-hint"
          aria-describedby="mc-status"
          aria-label="Missile Command playfield. Click or tap to launch counter-missiles. Arrow keys aim. Space fires. P or Escape pauses."
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            event.currentTarget.focus();
            event.currentTarget.setPointerCapture(event.pointerId);
            onPointer(event.clientX, event.clientY, true);
          }}
          onPointerMove={(event) => {
            if (!event.currentTarget.hasPointerCapture(event.pointerId)) {
              const game = gameRef.current;
              if (!game || game.phase !== "play") return;
              const world = canvasToWorld(event.clientX, event.clientY);
              if (world) setAim(game, world.x, world.y);
              return;
            }
            onPointer(event.clientX, event.clientY, false);
          }}
          onPointerUp={(event) => {
            if (event.currentTarget.hasPointerCapture(event.pointerId)) {
              event.currentTarget.releasePointerCapture(event.pointerId);
            }
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter" || event.key === " ") {
              event.preventDefault();
              const game = gameRef.current;
              if (!game) return;
              ensureAudio();
              if (game.phase === "start" || game.phase === "over") startPlay(game);
              else if (game.phase === "paused") setPaused(game, false);
              else fireAtAim(game);
            }
          }}
        />
      </div>

      <p className="hint" id="mc-controls-hint">
        Click / tap fire · Arrows aim · Space fire · P / Esc pause · M mute
      </p>

      <div className="touch" aria-label="Touch controls" role="group">
        <button
          type="button"
          className="fire"
          aria-label="Fire at crosshair"
          onPointerDown={(event) => {
            event.preventDefault();
            const game = gameRef.current;
            if (!game) return;
            ensureAudio();
            fireAtAim(game);
          }}
        >
          FIRE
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
            ensureAudio();
            togglePause(game);
          }}
        >
          {hud.phase === "paused" ? "RESUME" : "PAUSE"}
        </button>
      </div>
    </div>
  );
}
