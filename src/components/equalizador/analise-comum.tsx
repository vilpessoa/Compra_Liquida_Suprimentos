import type { ReactNode } from "react";
import { Ban } from "lucide-react";
import { Chip } from "@/components/shared/tone";
import { moeda, moedaComSinal, pontosPercentuais } from "@/components/shared/format";
import { INDETERMINADO, type ClasseSugerida, type DecisaoComprador, type ResultadoProposta, type ValorOuIndeterminado } from "@/lib/procurement/tipos";

export const ROTULO_CLASSE: Record<DecisaoComprador, string> = { NEGOCIAR: "Negociar", APOIAR: "Apoiar", MONITORAR: "Monitorar", SUBSTITUIR: "Substituir" };

/** "INDETERMINADO" é exibido de forma inequívoca (âmbar, ícone e texto), nunca como zero. */
export function Indeterminado({ className }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 font-semibold text-warning ${className ?? ""}`} data-valor="INDETERMINADO">
      <Ban className="size-3.5 shrink-0" aria-hidden /> INDETERMINADO
    </span>
  );
}

export const ehIndeterminado = (v: unknown): boolean => v === INDETERMINADO;

/** Valor monetário vindo da API: INDETERMINADO vira chip âmbar; `null` mostra o texto de "não se aplica" informado. */
export function ValorMoeda({ v, sinal, nulo = "não se aplica" }: { v: ValorOuIndeterminado | null | undefined; sinal?: boolean; nulo?: string }) {
  if (v === null || v === undefined) return <span className="text-xs font-normal text-muted-foreground">{nulo}</span>;
  if (ehIndeterminado(v)) return <Indeterminado />;
  return <span className="num">{sinal ? moedaComSinal(v) : moeda(v)}</span>;
}

export function ValorPontos({ v, nulo = "não se aplica" }: { v: ValorOuIndeterminado | null | undefined; nulo?: string }) {
  if (v === null || v === undefined) return <span className="text-xs font-normal text-muted-foreground">{nulo}</span>;
  if (ehIndeterminado(v)) return <Indeterminado />;
  return <span className="num">{pontosPercentuais(v)}</span>;
}

const TOM_CLASSE: Record<DecisaoComprador, "warn" | "info" | "neutral"> = { NEGOCIAR: "warn", APOIAR: "info", MONITORAR: "neutral", SUBSTITUIR: "warn" };

export function ChipClasse({ classe, prefixo, ...rest }: { classe: ClasseSugerida | DecisaoComprador; prefixo?: string } & Record<string, unknown>) {
  return (
    <Chip tone={TOM_CLASSE[classe]} className="max-w-full whitespace-normal text-right" {...rest}>
      {prefixo ? `${prefixo} ` : ""}
      {ROTULO_CLASSE[classe]}
    </Chip>
  );
}

/** Texto da sugestão para tabelas e parecer. */
export function SugestaoTexto({ p }: { p: ResultadoProposta }): ReactNode {
  if (p.classificacao === undefined && p.classificacaoMotivo === undefined) return <span className="text-xs text-muted-foreground">não disponível</span>;
  if (!p.classificacao) return <span className="text-xs text-muted-foreground">Regra de classificação não configurada</span>;
  if (p.classificacao.sugerida === null) return <span className="text-xs text-muted-foreground">sem sugestão</span>;
  return <ChipClasse classe={p.classificacao.sugerida} prefixo="Sugerida:" />;
}
