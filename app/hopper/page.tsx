import type { Metadata } from "next";
import { Press_Start_2P } from "next/font/google";
import HopperGame from "./HopperGame";
import "./hopper.css";

const pixel = Press_Start_2P({
  weight: "400",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "HOPPER",
  description: "An endless Crossy-road style lane hopper",
};

export default function HopperPage() {
  return <HopperGame fontClass={pixel.className} fontFamily={pixel.style.fontFamily} />;
}
