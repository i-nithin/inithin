import type { Metadata } from "next";
import { Press_Start_2P } from "next/font/google";
import PackmanGame from "./PackmanGame";
import "./packman.css";

const pixel = Press_Start_2P({
  weight: "400",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "PACKMAN",
  description: "A 1990s arcade maze chase",
};

export default function PackmanPage() {
  return <PackmanGame fontClass={pixel.className} fontFamily={pixel.style.fontFamily} />;
}
