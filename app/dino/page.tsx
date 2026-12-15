import type { Metadata } from "next";
import { Press_Start_2P } from "next/font/google";
import DinoGame from "./DinoGame";
import "./dino.css";

const pixel = Press_Start_2P({
  weight: "400",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "CHROME DINO",
  description: "An offline T-rex runner — jump and duck past cacti and birds",
};

export default function DinoPage() {
  return <DinoGame fontClass={pixel.className} fontFamily={pixel.style.fontFamily} />;
}
