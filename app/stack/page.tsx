import type { Metadata } from "next";
import { Press_Start_2P } from "next/font/google";
import StackGame from "./StackGame";
import "./stack.css";

const pixel = Press_Start_2P({
  weight: "400",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "STACK",
  description: "A retro endless tower stacker — drop blocks, slice the overhang, climb forever",
};

export default function StackPage() {
  return <StackGame fontClass={pixel.className} fontFamily={pixel.style.fontFamily} />;
}
