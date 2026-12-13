import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "BanglaAI — Intelligence Without Limits",
  description: "BanglaAI by BanglaAI Tech — a multi-model AI workspace for research, coding, and data discovery.",
  applicationName: "BanglaAI",
  icons: { icon: "/banglaai-mark.svg" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
