import type { Metadata } from "next";
import { Press_Start_2P } from "next/font/google";
import SnakeGame from "./SnakeGame";
import "./snake.css";

const pixel = Press_Start_2P({
  weight: "400",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "SNAKE",
  description: "A classic arcade snake game",
};

export default function SnakePage() {
  return <SnakeGame fontClass={pixel.className} fontFamily={pixel.style.fontFamily} />;
}
