import type { Metadata } from "next";
import { Geist, Geist_Mono, Instrument_Serif } from "next/font/google";
import { Header } from "@/components/shell/Header";
import { PoweredBy } from "@/components/shell/PoweredBy";
import "./globals.css";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });
const instrumentSerif = Instrument_Serif({
  variable: "--font-instrument-serif",
  subsets: ["latin"],
  weight: "400",
});

export const metadata: Metadata = {
  title: "Switchboard",
  description: "Find the customers your competitor just upset.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} ${instrumentSerif.variable} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-paper text-ink">
        {/* No data fetching here. Providers pass the balance later; until then the badge shows a skeleton. */}
        <Header />
        <main className="mx-auto w-full max-w-[1360px] flex-1 px-8 py-10">{children}</main>
        <PoweredBy />
      </body>
    </html>
  );
}
