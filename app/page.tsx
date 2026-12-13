import { EB_Garamond } from "next/font/google";

const quoteFont = EB_Garamond({
  subsets: ["latin"],
  weight: "500",
  display: "swap",
  variable: "--font-quote",
});

export default function Home() {
  return (
    <main className={quoteFont.variable}>
      <img src="/portrait.png" alt="Steve Jobs" />
      <p className="quote">Think different</p>
    </main>
  );
}
