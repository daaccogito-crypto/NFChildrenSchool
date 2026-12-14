import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "TAG — Tecnologia de Acesso e Gestão",
  description:
    "Sistema web de controle de ponto escolar desenvolvido pelo NITE² para a ETE Deputado Afonso Ferraz.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="pt-BR">
      <body className="min-h-screen bg-black font-sans text-white antialiased">
        {children}
      </body>
    </html>
  );
}
