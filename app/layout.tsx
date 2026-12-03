import type { Metadata } from "next";
import { Geist_Mono, Instrument_Serif, Plus_Jakarta_Sans } from "next/font/google";
import { Header } from "@/components/shell/Header";
import { PoweredBy } from "@/components/shell/PoweredBy";
import { Sidenav } from "@/components/shell/Sidenav";
import { Providers } from "./providers";
import "./globals.css";

const jakarta = Plus_Jakarta_Sans({ variable: "--font-jakarta", subsets: ["latin"] });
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
      className={`${jakarta.variable} ${geistMono.variable} ${instrumentSerif.variable} h-full antialiased`}
    >
      <body className="min-h-full text-ink">
        <Providers>
          <Sidenav />
          <div className="flex min-h-screen flex-col lg:pl-[296px]">
            <Header />
            <main className="mx-auto w-full max-w-[1360px] flex-1 px-8 py-8">{children}</main>
            <PoweredBy />
          </div>
        </Providers>
      </body>
    </html>
  );
}
