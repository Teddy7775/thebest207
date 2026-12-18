import type { Metadata } from "next";
import "./globals.css";
import "./member-space.css";
import "./command-center.css";
import "./market.css";
import "./tontine.css";

export const metadata: Metadata = {
  title: "TheBest237 — Espace communautaire",
  description: "Tontine, investissement GOLD, entraide et vie associative.",
  icons: {
    icon: "/thebest-logo.png",
    shortcut: "/thebest-logo.png",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="fr">
      <body className="antialiased">{children}</body>
    </html>
  );
}
