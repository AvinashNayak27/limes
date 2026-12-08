import type { Metadata } from "next";
import "./globals.css";
import { LimesProvider } from "@/context/LimesContext";
import { AppShell } from "@/components/AppShell";

export const metadata: Metadata = {
  title: "LIMES — Jump-Safe Leveraged Prediction Perps on Solana",
  description:
    "1x–10x leveraged prediction market perpetuals on Solana with Martingale-Fair Knock-Out Corridors and $0.00 bad debt.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" data-theme="dark" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,300;0,400;1,300;1,400&family=Geist+Mono:wght@400;500;600&family=Outfit:wght@300;400;500;600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="min-h-screen antialiased">
        <LimesProvider>
          <AppShell>{children}</AppShell>
        </LimesProvider>
      </body>
    </html>
  );
}
