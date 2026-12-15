import type { Metadata } from "next";
import { Press_Start_2P } from "next/font/google";
import DoodleGame from "./DoodleGame";
import "./doodle.css";

const pixel = Press_Start_2P({
  weight: "400",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "DOODLE JUMPER",
  description: "An endless retro platform jumper",
};

export default function DoodlePage() {
  return <DoodleGame fontClass={pixel.className} fontFamily={pixel.style.fontFamily} />;
}
