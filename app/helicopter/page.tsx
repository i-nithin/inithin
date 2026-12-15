import type { Metadata } from "next";
import { Press_Start_2P } from "next/font/google";
import HelicopterGame from "./HelicopterGame";
import "./helicopter.css";

const pixel = Press_Start_2P({
  weight: "400",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "HELICOPTER",
  description: "Hold to rise through an endlessly scrolling cave",
};

export default function HelicopterPage() {
  return (
    <HelicopterGame fontClass={pixel.className} fontFamily={pixel.style.fontFamily} />
  );
}
