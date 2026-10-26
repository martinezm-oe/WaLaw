import type { Metadata, Viewport } from "next";

import { RegisterServiceWorker } from "@/components/pwa/register-sw";

import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Walaw — Vigilancia de procesos judiciales",
    template: "%s · Walaw",
  },
  description:
    "Vigilancia diaria de procesos judiciales en Colombia. Registra tus radicados y recibe las actuaciones nuevas antes de las 8:00 a. m.",
  applicationName: "Walaw",
  appleWebApp: { capable: true, title: "Walaw", statusBarStyle: "default" },
  icons: {
    apple: "/icons/apple-touch-icon.png",
  },
};

export const viewport: Viewport = {
  themeColor: "#1e2a4a",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es-CO">
      <body className="min-h-dvh antialiased">
        {children}
        <RegisterServiceWorker />
      </body>
    </html>
  );
}
