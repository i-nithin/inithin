import type { Metadata } from "next";
import { Press_Start_2P } from "next/font/google";
import FlappyGame from "./FlappyGame";
import "./flappy.css";

const pixel = Press_Start_2P({
  weight: "400",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "FLAPPY BIRD",
  description: "Tap or space to flap through pipe gaps",
};

export default function FlappyPage() {
  return <FlappyGame fontClass={pixel.className} fontFamily={pixel.style.fontFamily} />;
}
