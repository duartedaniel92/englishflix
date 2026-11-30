import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { connection } from "next/server";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "EnglishFlix",
  description: "Inglês do B1 ao C2 com vídeos reais do YouTube, tarefas e provas.",
};

export default async function RootLayout({ children }: LayoutProps<"/">) {
  // A CSP com nonce exige renderização na hora em todas as páginas: página estática sairia sem o nonce.
  await connection();
  return (
    <html
      lang="pt-BR"
      className={`${geistSans.variable} ${geistMono.variable} dark h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
