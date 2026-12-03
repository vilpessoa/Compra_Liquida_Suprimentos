import type { Metadata } from "next";
import { AuditoriaPage } from "@/components/auditoria/auditoria-page";

export const metadata: Metadata = { title: "Auditoria de NF-e — Compra Líquida" };

export default function Page() {
  return <AuditoriaPage />;
}
