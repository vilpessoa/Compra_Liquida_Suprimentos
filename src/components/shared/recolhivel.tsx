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
}: {
  titulo: ReactNode;
  resumo?: ReactNode;
  abrirSe?: boolean;
  children: ReactNode;
  className?: string;
  testId?: string;
}) {
  const [aberto, setAberto] = useState(false);
  useEffect(() => {
    if (abrirSe) setAberto(true);
  }, [abrirSe]);
  return (
    <details
      open={aberto}
      onToggle={(e) => setAberto(e.currentTarget.open)}
      className={cn("group rounded-lg border border-border bg-card", className)}
      data-testid={testId}
    >
      <summary className="flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold text-navy outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
        <ChevronRight className="size-4 shrink-0 transition-transform group-open:rotate-90" aria-hidden />
        <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
          {titulo}
          {resumo ? <span className="block text-xs font-normal text-muted-foreground">{resumo}</span> : null}
        </span>
      </summary>
      <div className="space-y-3 border-t border-border p-3">{children}</div>
    </details>
  );
}
