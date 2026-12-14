import type { Metadata } from "next";
import Game from "./game";

export const metadata: Metadata = {
  title: "Spaceex",
  description: "An ASCII space shooter",
};

export default function SpaceexPage() {
  return <Game />;
}
