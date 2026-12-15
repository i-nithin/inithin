import type { Metadata } from "next";
import { Press_Start_2P } from "next/font/google";
import AsteroidsGame from "./AsteroidsGame";
import "./asteroids.css";

const pixel = Press_Start_2P({
  weight: "400",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "ASTEROIDS",
  description: "A free-flying arcade rock field",
};

export default function AsteroidsPage() {
  return <AsteroidsGame fontClass={pixel.className} fontFamily={pixel.style.fontFamily} />;
}
