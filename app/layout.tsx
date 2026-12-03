import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { Header } from "@/components/shell/Header";
import { PoweredBy } from "@/components/shell/PoweredBy";
import { ShellChrome, ShellOverlays } from "@/components/shell/ShellEffects";
import { Sidenav } from "@/components/shell/Sidenav";
import { DEFAULT_THEME, THEME_SCRIPT } from "@/components/shell/theme-script";
import { copy } from "@/lib/copy";
import { Providers } from "./providers";
import "./globals.css";

/*
  Geist for UI and display: drawn for developer tools, with tight technical
  proportions that stay legible at projector size. Geist Mono shares its
  metrics, so credits, ids, timestamps and URLs line up with the sans.
*/
const geist = Geist({ variable: "--font-geist", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: copy.shell.productName, template: `%s | ${copy.shell.productName}` },
  description: copy.start.headline,
  openGraph: { title: copy.shell.productName, description: copy.start.headline },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme={DEFAULT_THEME}
      suppressHydrationWarning
      className={`${geist.variable} ${geistMono.variable} h-full antialiased`}
    >
      <head>
        {/* Stamps the stored theme before first paint, so there is no flash. */}
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body className="min-h-full bg-page text-ink">
        <ShellChrome>
          <Providers>
            <Sidenav />
            <div className="flex min-h-screen flex-col lg:pl-[var(--sidenav-w)]">
              <div className="flex flex-1 flex-col bg-paper lg:mt-2 lg:mr-2 lg:rounded-t-large lg:border lg:border-b-0 lg:border-rule-soft">
                <Header />
                <main className="mx-auto w-full max-w-[var(--content-max)] flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">{children}</main>
                <PoweredBy />
              </div>
            </div>
            <ShellOverlays />
          </Providers>
        </ShellChrome>
      </body>
    </html>
  );
}
