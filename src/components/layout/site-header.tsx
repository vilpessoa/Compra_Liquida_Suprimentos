"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { FileCheck2, FileText, Scale, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/equalizador", rotulo: "Equalizador de Propostas", curto: "Equalizador", Icone: Scale },
  { href: "/auditoria-nfe", rotulo: "Auditoria de NF-e", curto: "Auditoria NF-e", Icone: FileCheck2 },
  { href: "/danfse", rotulo: "DANFSe", curto: "DANFSe", Icone: FileText },
];

export function SiteHeader() {
  const pathname = usePathname();
  return (
    <header className="no-print border-b border-navy/40 bg-navy text-navy-foreground print:hidden">
      <div className="mx-auto flex w-full max-w-[1400px] flex-col gap-3 px-4 py-3 md:flex-row md:items-center md:justify-between md:px-6">
        <Link href="/equalizador" className="flex items-start gap-2.5 rounded-md outline-offset-4 focus-visible:outline-white">
          <ShieldCheck className="mt-0.5 size-6 shrink-0" aria-hidden />
          <span className="text-base leading-snug md:text-lg">
            <span className="font-semibold">Compra Líquida</span>
            <span className="font-normal text-navy-foreground/85"> — Inteligência Tributária para Suprimentos</span>
          </span>
        </Link>
        <nav aria-label="Principal">
          <ul className="flex flex-wrap gap-1">
            {LINKS.map(({ href, rotulo, curto, Icone }) => {
              const ativo = pathname === href || pathname.startsWith(`${href}/`);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    aria-current={ativo ? "page" : undefined}
                    className={cn(
                      "inline-flex min-h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium outline-offset-2 transition-colors focus-visible:outline-white",
                      ativo ? "bg-white text-navy" : "text-navy-foreground/90 hover:bg-white/15",
                    )}
                  >
                    <Icone className="size-4" aria-hidden />
                    <span className="hidden sm:inline">{rotulo}</span>
                    <span className="sm:hidden">{curto}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>
      </div>
    </header>
  );
}
