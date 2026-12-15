import type { Metadata } from "next";
import { Press_Start_2P } from "next/font/google";
import BalloonGame from "./BalloonGame";
import "./balloon.css";

const pixel = Press_Start_2P({
  weight: "400",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "BALLOON POP",
  description: "A retro balloon-popping arcade game",
};

export default function BalloonPage() {
  return <BalloonGame fontClass={pixel.className} fontFamily={pixel.style.fontFamily} />;
}
