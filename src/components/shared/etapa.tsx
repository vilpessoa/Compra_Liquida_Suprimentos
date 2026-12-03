import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Seção numerada de um fluxo em etapas. A etapa atual ganha o numeral em destaque e um filete lateral. */
export function Etapa({
  n,
  id,
  titulo,
  descricao,
  atual,
  acao,
  children,
}: {
  n: number;
  id: string;
  titulo: string;
  descricao?: ReactNode;
  atual?: boolean;
  acao?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-labelledby={`${id}-titulo`} id={id} data-atual={atual ? "true" : undefined} className="scroll-mt-6 md:grid md:grid-cols-[4.5rem_minmax(0,1fr)] md:gap-x-6">
      <div className="hidden md:block">
        <span
          aria-hidden
          className={cn("num-display block text-[3.25rem] leading-none transition-colors duration-300 ease-[cubic-bezier(0.16,1,0.3,1)]", atual ? "text-primary" : "text-border")}
        >
          {n}
        </span>
      </div>
      <div className="min-w-0 space-y-5">
        <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
          <div className="min-w-0 space-y-1">
            <h2 id={`${id}-titulo`}>
              <span aria-hidden className="mr-2 text-primary md:hidden">
                {n}.
              </span>
              {titulo}
            </h2>
            {descricao ? <p className="max-w-2xl text-sm text-muted-foreground">{descricao}</p> : null}
          </div>
          {acao}
        </header>
        {children}
      </div>
    </section>
  );
}

/** Indicador de etapas no topo: ancora para cada seção; a atual é marcada com aria-current="step". */
export function Progresso({ etapas, atual }: { etapas: Array<{ id: string; rotulo: string }>; atual: number }) {
  return (
    <ol aria-label="Etapas" className="mb-10 flex flex-wrap gap-x-6 gap-y-1 border-b border-border text-sm">
      {etapas.map((e, i) => {
        const n = i + 1;
        const feita = n < atual;
        const ativa = n === atual;
        return (
          <li key={e.id}>
            <a
              href={`#${e.id}`}
              data-press
              aria-current={ativa ? "step" : undefined}
              className={cn(
                "relative inline-flex min-h-11 items-center gap-2 font-medium after:absolute after:inset-x-0 after:-bottom-px after:h-0.5 after:origin-left after:bg-primary after:transition-transform after:duration-300 after:ease-[cubic-bezier(0.16,1,0.3,1)]",
                ativa ? "text-foreground after:scale-x-100" : "text-muted-foreground after:scale-x-0 hover:text-foreground",
              )}
            >
              <span className={cn("num inline-flex size-6 items-center justify-center rounded-full border text-xs", ativa ? "border-primary bg-primary text-primary-foreground" : feita ? "border-primary text-primary" : "border-border")}>
                {feita ? "✓" : n}
              </span>
              {e.rotulo}
            </a>
          </li>
        );
      })}
    </ol>
  );
}
