import type { Metadata } from "next";
import { Press_Start_2P } from "next/font/google";
import SpaceShooterGame from "./SpaceShooterGame";
import "./spaceshooter.css";

const pixel = Press_Start_2P({
  weight: "400",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "SPACE SHOOTER",
  description: "A retro vertical arcade space shooter",
};

export default function SpaceShooterPage() {
  return (
    <SpaceShooterGame fontClass={pixel.className} fontFamily={pixel.style.fontFamily} />
  );
}
