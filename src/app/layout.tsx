import type { Metadata } from "next";
import localFont from "next/font/local";
import type { ReactNode } from "react";
import { EarlyTaps } from "@/components/early-taps";
import { KEEP_EARLY_TAPS } from "@/lib/early-taps";
import "./globals.css";

const figtree = localFont({
  src: "../../node_modules/@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2",
  weight: "300 900",
  variable: "--figtree",
  adjustFontFallback: false,
});

const DESCRIPTION =
  "Reads invoices and receipts, checks every sum, tax and date, and lets a person approve and export them. A demo with fictional data.";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3200"),
  title: { default: "Countwren", template: "%s | Countwren" },
  description: DESCRIPTION,
  openGraph: {
    type: "website",
    siteName: "Countwren",
    title: "Invoices in. Checked numbers out.",
    description: DESCRIPTION,
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en-GB" className={figtree.variable}>
      <body>
        <script dangerouslySetInnerHTML={{ __html: KEEP_EARLY_TAPS }} />
        {children}
        <EarlyTaps />
      </body>
    </html>
  );
}
