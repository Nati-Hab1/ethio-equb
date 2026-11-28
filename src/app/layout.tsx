import type { Metadata, Viewport } from "next";
import { Poppins } from "next/font/google";
import { ClerkProvider } from "@clerk/nextjs";
import "./globals.css";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
  variable: "--font-poppins",
});

export const metadata: Metadata = {
  title: { default: "Equb — Traditional savings. Modern trust.", template: "%s · Equb" },
  description:
    "Save together through Ethiopia's traditional Equb, with transparent Solana escrow, Chapa ETB payments and an AI assistant.",
  applicationName: "Equb",
};

export const viewport: Viewport = { themeColor: "#0b6e4f" };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <ClerkProvider
      appearance={{
        variables: {
          colorPrimary: "#0b6e4f",
          colorForeground: "#18242f",
          borderRadius: "0.5rem",
          fontFamily: "var(--font-poppins), Poppins, sans-serif",
        },
      }}
    >
      <html lang="en" className={`h-full antialiased ${poppins.variable}`}>
        <body className="min-h-full font-sans">{children}</body>
      </html>
    </ClerkProvider>
  );
}
