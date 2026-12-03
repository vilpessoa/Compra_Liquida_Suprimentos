import type { Metadata } from "next";
import { EqualizadorPage } from "@/components/equalizador/equalizador-page";

export const metadata: Metadata = { title: "Equalizador de Propostas — Compra Líquida" };

export default function Page() {
  return <EqualizadorPage />;
}
