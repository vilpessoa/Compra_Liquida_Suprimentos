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

// ── Preenchimento do preço renegociado (só ajuda de digitação; o cálculo é sempre do motor oficial) ──
function escalar(v: string, casas: number): bigint | null {
  const m = /^(\d+)(?:\.(\d+))?$/.exec(v.trim());
  if (!m) return null;
  const frac = (m[2] ?? "").padEnd(casas, "0").slice(0, casas);
  return BigInt(m[1] + frac);
}

/**
 * Distribui o valor de equilíbrio (total) entre os itens de forma proporcional ao valor proposto de cada um:
 * preço unitário renegociado = preço unitário proposto × equilíbrio ÷ valor total proposto, truncado em 4 casas
 * (nunca acima do equilíbrio). Devolve null se algum termo não for numérico.
 */
export function precosPeloEquilibrio(unitarios: string[], totalProposto: string, equilibrio: string): string[] | null {
  const tot = escalar(totalProposto, 2);
  const eq = escalar(equilibrio, 2);
  if (tot === null || eq === null || tot === BigInt(0)) return null;
  const out: string[] = [];
  for (const u of unitarios) {
    const un = escalar(u, 6);
    if (un === null) return null;
    const r = ((un * eq) / tot / BigInt(100)) * BigInt(100); // escala 1e6, truncado em 4 casas
    const txt = r.toString().padStart(7, "0");
    out.push(`${txt.slice(0, -6)}.${txt.slice(-6, -2)}`);
  }
  return out;
}
