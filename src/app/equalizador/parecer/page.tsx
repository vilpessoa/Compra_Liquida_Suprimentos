import type { Metadata } from "next";
import { ParecerCotacao } from "@/components/equalizador/parecer";

export const metadata: Metadata = { title: "Parecer de Cotação — Compra Líquida" };

export default function Page() {
  return <ParecerCotacao />;
}
