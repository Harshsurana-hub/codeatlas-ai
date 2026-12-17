import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "CodeAtlas AI — Codebase Knowledge Graph & Graph-RAG Explorer",
  description:
    "Inspired by Graphify (YC S26). Parse any GitHub repository into an interactive dependency knowledge graph with Graph-RAG Q&A and Blast-Radius Impact Analysis.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="h-full antialiased">
      <head>
        <meta name="color-scheme" content="dark" />
      </head>
      <body className="min-h-full bg-zinc-950 text-zinc-100">{children}</body>
    </html>
  );
}
