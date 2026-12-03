"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/equalizador", rotulo: "Equalizador" },
  { href: "/auditoria-nfe", rotulo: "Auditoria NF-e" },
  { href: "/danfse", rotulo: "DANFSe" },
];

export function SiteHeader() {
  const pathname = usePathname();
  return (
    <header className="no-print border-b border-border print:hidden">
      <div className="mx-auto flex w-full max-w-[1200px] flex-wrap items-center justify-between gap-x-6 px-4 md:px-8">
        <Link href="/equalizador" className="flex min-h-14 items-baseline gap-2 rounded-sm outline-offset-4" aria-label="Compra Líquida — início">
          <span className="font-heading text-[1.5rem] leading-none tracking-[-0.015em] text-navy">Compra Líquida</span>
        </Link>
        <nav aria-label="Principal" className="-mx-2 md:mx-0">
          <ul className="flex gap-1">
            {LINKS.map(({ href, rotulo }) => {
              const ativo = pathname === href || pathname.startsWith(`${href}/`);
              return (
                <li key={href}>
                  <Link
                    href={href}
                    data-press
                    aria-current={ativo ? "page" : undefined}
                    className={cn(
                      "relative inline-flex min-h-11 items-center px-2.5 text-sm font-medium outline-offset-[-2px] hover:text-primary md:px-3",
                      "after:absolute after:inset-x-2.5 after:bottom-0 after:h-0.5 after:origin-left after:scale-x-0 after:bg-primary after:transition-transform after:duration-300 after:ease-[cubic-bezier(0.16,1,0.3,1)] md:after:inset-x-3",
                      ativo ? "text-foreground after:scale-x-100" : "text-muted-foreground",
                    )}
                  >
                    {rotulo}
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
