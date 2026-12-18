import type { Metadata, Viewport } from "next";
import { ColorSchemeScript } from "@/components/layout/color-scheme-script";
import "./globals.css";

export const metadata: Metadata = {
  title: "Peace Lens AI — Ruang Kerja Counter-Narrative LSM Cirebon",
  description:
    "Alat bantu analisis ujaran kebencian, penyusunan draf counter-narrative, dan verifikasi checklist etika untuk tim media LSM di Cirebon.",
};

export const viewport: Viewport = {
  colorScheme: "light dark",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" suppressHydrationWarning>
      <body suppressHydrationWarning>
        <ColorSchemeScript />
        {children}
      </body>
    </html>
  );
}
