import type { Metadata } from "next";
import { Press_Start_2P } from "next/font/google";
import BrickoutGame from "./BrickoutGame";
import "./brickout.css";

const pixel = Press_Start_2P({
  weight: "400",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "BRICKOUT",
  description: "An endless Breakout-style brick breaker",
};

export default function BrickoutPage() {
  return <BrickoutGame fontClass={pixel.className} fontFamily={pixel.style.fontFamily} />;
}
