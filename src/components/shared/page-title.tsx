import type { ReactNode } from "react";

/** Título de página: serifa grande, alinhado à esquerda, com uma frase de apoio. */
export function PageTitle({ titulo, children }: { titulo: string; children?: ReactNode }) {
  return (
    <div className="mb-8 space-y-2 md:mb-10">
      <h1>{titulo}</h1>
      {children ? <p className="max-w-2xl text-[0.9375rem] leading-relaxed text-muted-foreground md:text-base">{children}</p> : null}
    </div>
  );
}
