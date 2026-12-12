import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "PilotX AI — Think clearer, move faster",
  description: "A multi-model AI workspace for research, coding, and data discovery.",
  applicationName: "PilotX AI",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
