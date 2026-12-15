import type { Metadata } from "next";
import { Press_Start_2P } from "next/font/google";
import PongGame from "./PongGame";
import "./pong.css";

const pixel = Press_Start_2P({
  weight: "400",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "PONG",
  description: "Endless Pong survival versus CPU",
};

export default function PongPage() {
  return <PongGame fontClass={pixel.className} fontFamily={pixel.style.fontFamily} />;
}
