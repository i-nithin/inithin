import type { Metadata } from "next";
import Link from "next/link";
import { EB_Garamond, Press_Start_2P } from "next/font/google";
import "./home.css";

const quoteFont = EB_Garamond({
  subsets: ["latin"],
  weight: "500",
  display: "swap",
  variable: "--font-quote",
});

const pixel = Press_Start_2P({
  weight: "400",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "nithin · arcade",
  description: "Select a game — insert coin",
};

const GAMES = [
  {
    href: "/tetris",
    name: "TETRIS",
    description: "Classic falling tetromino puzzle",
  },
  {
    href: "/flappy",
    name: "FLAPPY BIRD",
    description: "Tap or space to flap through pipe gaps",
  },
  {
    href: "/dino",
    name: "CHROME DINO",
    description: "Jump and duck past cacti and birds",
  },
  {
    href: "/balloon",
    name: "BALLOON POP",
    description: "A retro balloon-popping arcade game",
  },
  {
    href: "/spaceshooter",
    name: "SPACE SHOOTER",
    description: "A retro vertical arcade space shooter",
  },
  {
    href: "/snake",
    name: "SNAKE",
    description: "A classic arcade snake game",
  },
  {
    href: "/helicopter",
    name: "HELICOPTER",
    description: "Hold to rise through an endlessly scrolling cave",
  },
  {
    href: "/doodle",
    name: "DOODLE JUMPER",
    description: "An endless retro platform jumper",
  },
  {
    href: "/hopper",
    name: "HOPPER",
    description: "An endless Crossy-road style lane hopper",
  },
  {
    href: "/asteroids",
    name: "ASTEROIDS",
    description: "A free-flying arcade rock field",
  },
  {
    href: "/stack",
    name: "STACK",
    description: "Drop blocks, slice the overhang, climb forever",
  },
  {
    href: "/missilecommand",
    name: "MISSILE COMMAND",
    description: "Defend cities from endless falling missiles",
  },
  {
    href: "/brickout",
    name: "BRICKOUT",
    description: "An endless Breakout-style brick breaker",
  },
  {
    href: "/pong",
    name: "PONG",
    description: "Endless Pong survival versus CPU",
  },
  {
    href: "/packman",
    name: "PACKMAN",
    description: "A 1990s arcade maze chase",
  },
  {
    href: "/spaceex",
    name: "SPACEEX",
    description: "An ASCII space shooter",
  },
] as const;

export default function Home() {
  return (
    <main className={`arcade ${pixel.className} ${quoteFont.variable}`}>
      <div className="arcade__crt" aria-hidden="true" />

      <header className="arcade__intro">
        <img
          className="arcade__portrait"
          src="/portrait.png"
          alt="Steve Jobs"
        />
        <p className="arcade__quote">Think different</p>
      </header>

      <div className="arcade__marquee">
        <p className="arcade__blink">INSERT COIN</p>
        <h1 className="arcade__title">SELECT GAME</h1>
      </div>

      <nav className="arcade__grid" aria-label="Games">
        {GAMES.map((game, index) => (
          <Link
            key={game.href}
            href={game.href}
            className="arcade__card"
          >
            <span className="arcade__card-index" aria-hidden="true">
              {String(index + 1).padStart(2, "0")}
            </span>
            <span className="arcade__card-body">
              <span className="arcade__card-name">{game.name}</span>
              <span className="arcade__card-desc">{game.description}</span>
            </span>
            <span className="arcade__card-play" aria-hidden="true">
              PLAY
            </span>
          </Link>
        ))}
      </nav>

      <p className="arcade__footer">16 GAMES · PRESS START</p>
    </main>
  );
}
