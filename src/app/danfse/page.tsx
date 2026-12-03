import type { Metadata } from "next";
import { DanfsePage } from "@/components/danfse/danfse-page";

export const metadata: Metadata = { title: "DANFSe — Compra Líquida" };

export default function Page() {
  return <DanfsePage />;
}
