import type { Metadata } from "next";
import { Press_Start_2P } from "next/font/google";
import TetrisGame from "./TetrisGame";
import "./tetris.css";

const pixel = Press_Start_2P({
  weight: "400",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "TETRIS",
  description: "Classic falling tetromino puzzle",
};

export default function TetrisPage() {
  return <TetrisGame fontClass={pixel.className} fontFamily={pixel.style.fontFamily} />;
}
