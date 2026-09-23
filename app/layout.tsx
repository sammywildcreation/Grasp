import type { Metadata } from "next";
import { Onest } from "next/font/google";
import localFont from "next/font/local";
import { themeScript } from "@/lib/theme";
import "./globals.css";

// 01 Typefaces — "Two, and only two."
// Onest: everything else — headings inside the product, body, labels, buttons,
// numbers.
const onest = Onest({
  variable: "--font-onest",
  subsets: ["latin"],
  display: "swap",
});

// Cal Sans: page titles and hero lines only. Never below 24px, never for body
// copy or UI labels. Variable build ("calsans-cossui", the lean product cut)
// from github.com/calcom/font, SIL Open Font License — see app/fonts/OFL.txt.
const calSans = localFont({
  src: "./fonts/CalSansVF.woff2",
  variable: "--font-cal-sans",
  display: "swap",
  weight: "400 700",
});

export const metadata: Metadata = {
  title: "Grasp",
  description: "A study workspace that works on top of your own material.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${onest.variable} ${calSans.variable} h-full antialiased`}
      /*
        The inline script below writes `dark` onto this element before React
        hydrates, so the class React rendered and the class in the DOM differ
        by design. Without this the mismatch is reported as a hydration error
        on every load in dark mode.
      */
      suppressHydrationWarning
    >
      {/*
        suppressHydrationWarning covers this element's own attributes only, not
        its children. Browser extensions write to <body> before React hydrates
        — cz-shortcut-listen is ColorZilla — and the resulting mismatch is
        noise we cannot fix from here. Suppressing it keeps real hydration
        errors visible instead of buried.
      */}
      <body className="min-h-full" suppressHydrationWarning>
        {/*
          First node in the body and parser-blocking, so the remembered theme
          is on <html> before anything is painted. In a <script src> or an
          effect this would be a flash of the wrong theme on every load.
        */}
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
        {children}
      </body>
    </html>
  );
}
