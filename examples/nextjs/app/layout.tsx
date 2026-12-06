import "@world-map/core/styles.css";
import "./globals.css";
import type { ReactNode } from "react";

export const metadata = {
  title: "World Map Next.js Example",
  description: "Interactive world map with SVG, pixel, and globe renderers",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
