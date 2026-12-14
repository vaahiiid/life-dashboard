import type { Metadata, Viewport } from "next";
import "./globals.css";
import { Shell } from "./shell";
import { NoZoom } from "@/components/no-zoom";

export const metadata: Metadata = {
  title: "Life",
  description: "My personal life dashboard",
  manifest: "/manifest.json",
  applicationName: "Life",
  appleWebApp: { capable: true, title: "Life", statusBarStyle: "default" },
  icons: {
    icon: [{ url: "/icon.svg", type: "image/svg+xml" }, { url: "/icons/icon-192.png", sizes: "192x192" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  formatDetection: { telephone: false },
  robots: { index: false, follow: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f7f7f8" },
    { media: "(prefers-color-scheme: dark)", color: "#0b0d12" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-GB">
      <body>
        <NoZoom />
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
