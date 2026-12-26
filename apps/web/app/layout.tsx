import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/src/components/AuthProvider";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

export const metadata: Metadata = {
  title: "ConsentVault — Share Proof, Not Permanent PDFs",
  description:
    "Purpose-limited, revocable document verification vault (HLT-FIN-40).",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: "#0F172A",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={inter.variable}>
      <body className="font-sans bg-[#F8FAFC] text-[#0F172A] antialiased min-h-[100dvh]">
        <AuthProvider>{children}</AuthProvider>
      </body>
    </html>
  );
}
