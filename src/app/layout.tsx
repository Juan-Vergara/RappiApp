import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Rappi Pulse — AI-Powered Store Availability Dashboard",
  description:
    "Monitoreo histórico de disponibilidad de tiendas Rappi (SignalFx) con detección de incidentes, mapa de calor horario y chatbot semántico impulsado por IA.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="es" className="dark">
      <body className="min-h-screen bg-[#0b0f19] text-slate-100 antialiased selection:bg-[#ff441f]/30 selection:text-white">
        {children}
      </body>
    </html>
  );
}
