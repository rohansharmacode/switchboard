import type { Metadata } from "next";
import { Geist_Mono, Inter } from "next/font/google";
import { Header } from "@/components/shell/Header";
import { PoweredBy } from "@/components/shell/PoweredBy";
import { Sidenav } from "@/components/shell/Sidenav";
import { Providers } from "./providers";
import "./globals.css";

const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Switchboard",
  description: "Find the customers your competitor just upset.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full bg-paper-2 text-ink">
        <Providers>
          <Sidenav />
          <div className="flex min-h-screen flex-col lg:pl-[240px]">
            <div className="flex flex-1 flex-col bg-paper lg:mt-2 lg:mr-2 lg:rounded-t-large lg:border lg:border-b-0 lg:border-rule-soft">
              <Header />
              <main className="mx-auto w-full max-w-[1360px] flex-1 px-8 py-8">{children}</main>
              <PoweredBy />
            </div>
          </div>
        </Providers>
      </body>
    </html>
  );
}
