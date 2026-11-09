import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible_Mono, Atkinson_Hyperlegible_Next, Noto_Sans_Kannada } from "next/font/google";
import "./globals.css";

/**
 * Atkinson Hyperlegible: drawn for low-vision readers, so codes like 0/O, 1/l/I and 5/S never mix up on
 * a phone in a bright classroom. Mono for codes (register numbers, test codes, statuses); Noto Sans
 * Kannada picks up Kannada text on the parent pages.
 */
const sans = Atkinson_Hyperlegible_Next({ variable: "--font-text", subsets: ["latin"] });
const mono = Atkinson_Hyperlegible_Mono({ variable: "--font-code", subsets: ["latin"] });
const kannada = Noto_Sans_Kannada({ variable: "--font-kannada", subsets: ["kannada"] });

/** Every page is per-user and must show live data: never prerender or cache. */
export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "MEI Attendance",
  description: "Attendance, marks and parent alerts for MEI Polytechnic",
  appleWebApp: { capable: true, title: "MEI Attendance", statusBarStyle: "default" },
  icons: { apple: "/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#1e3a78",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${sans.variable} ${mono.variable} ${kannada.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col font-sans">{children}</body>
    </html>
  );
}
