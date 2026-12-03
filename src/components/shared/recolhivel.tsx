"use client";

import { useEffect, useState, type ReactNode } from "react";
import { ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";

/** Seção recolhível nativa (<details>): operável por teclado e leitor de tela. Abre sozinha quando `abrirSe` (ex.: há erro de validação). */
export function Recolhivel({
  titulo,
  resumo,
  abrirSe,
  children,
  className,
  testId,
  aberto: abertoInicial,
}: {
  titulo: ReactNode;
  resumo?: ReactNode;
  abrirSe?: boolean;
  aberto?: boolean;
  children: ReactNode;
  className?: string;
  testId?: string;
}) {
  const [aberto, setAberto] = useState(!!abertoInicial);
  useEffect(() => {
    if (abrirSe) setAberto(true);
  }, [abrirSe]);
  return (
    <details
      open={aberto}
      onToggle={(e) => setAberto(e.currentTarget.open)}
      className={cn("group border-t border-border", className)}
      data-testid={testId}
    >
      <summary className="flex min-h-11 cursor-pointer items-center gap-2 py-2 text-sm font-medium text-foreground outline-none hover:text-primary focus-visible:ring-3 focus-visible:ring-ring/40 [&::-webkit-details-marker]:hidden">
        <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] group-open:rotate-90" aria-hidden />
        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          {titulo}
          {resumo ? <span className="block text-xs font-normal text-muted-foreground">{resumo}</span> : null}
        </span>
      </summary>
      <div className="space-y-4 pb-4 pt-1 sm:pl-6">{children}</div>
    </details>
  );
}
