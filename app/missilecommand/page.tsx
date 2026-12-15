import type { Metadata } from "next";
import { Press_Start_2P } from "next/font/google";
import MissileCommandGame from "./MissileCommandGame";
import "./missilecommand.css";

const pixel = Press_Start_2P({
  weight: "400",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "MISSILE COMMAND",
  description: "Defend cities from endless falling missiles",
};

export default function MissileCommandPage() {
  return (
    <MissileCommandGame fontClass={pixel.className} fontFamily={pixel.style.fontFamily} />
  );
}
