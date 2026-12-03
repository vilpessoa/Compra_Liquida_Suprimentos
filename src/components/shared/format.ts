/** Formatação pt-BR. Nada aqui calcula valores: apenas apresenta o texto decimal devolvido pela API. */

const BRL = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const NUM = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 20 });
const NUM_FIXO = new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 20 });

function ehNumerico(v: string): boolean {
  return /^-?\d+(\.\d+)?$/.test(v.trim());
}

/** "1234.50" -> "R$ 1.234,50". Texto decimal é repassado ao Intl sem conversão para float. */
export function moeda(v: string | null | undefined): string {
  if (v === null || v === undefined || v === "") return "—";
  if (!ehNumerico(v)) return v;
  return BRL.format(v as unknown as number);
}

/** Valor R$ com sinal explícito (para Δ). */
export function moedaComSinal(v: string | null | undefined): string {
  if (v === null || v === undefined) return "—";
  if (!ehNumerico(v)) return v;
  const f = moeda(v);
  return v.trim().startsWith("-") || /^0+(\.0+)?$/.test(v.trim()) ? f : `+${f}`;
}

/** Número decimal (quantidade, alíquota): mantém todas as casas devolvidas. */
export function numero(v: string | null | undefined): string {
  if (v === null || v === undefined || v === "") return "—";
  if (!ehNumerico(v)) return v;
  return NUM.format(v as unknown as number);
}

/** Pontos percentuais: "0.9000" -> "0,9 p.p." */
export function pontosPercentuais(v: string | null | undefined): string {
  if (v === null || v === undefined) return "—";
  if (!ehNumerico(v)) return v;
  const n = NUM_FIXO.format(v as unknown as number);
  return `${v.trim().startsWith("-") || /^0+(\.0+)?$/.test(v.trim()) ? "" : "+"}${n} p.p.`;
}

export function percentual(v: string | null | undefined): string {
  if (v === null || v === undefined || v === "") return "—";
  return ehNumerico(v) ? `${NUM.format(v as unknown as number)}%` : v;
}

export function dataBr(iso: string | null | undefined): string {
  if (!iso) return "—";
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : iso;
}

/** Data e hora como escritas no documento fiscal (sem converter fuso), ex.: 17/11/2026 10:56:18 (UTC−03:00). */
export function dataHoraDocumento(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?(Z|[+-]\d{2}:\d{2})?/.exec(iso);
  if (!m) return iso;
  const fuso = m[7] ? (m[7] === "Z" ? " (UTC)" : ` (UTC${m[7].replace("-", "−")})`) : "";
  return `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}${m[6] ? `:${m[6]}` : ""}${fuso}`;
}

export function dataHoraBr(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "medium" });
}

export const soDigitos = (s: string): string => s.replace(/\D+/g, "");

export function mascaraCnpj(s: string): string {
  const d = soDigitos(s).slice(0, 14);
  return d
    .replace(/^(\d{2})(\d)/, "$1.$2")
    .replace(/^(\d{2})\.(\d{3})(\d)/, "$1.$2.$3")
    .replace(/\.(\d{3})(\d)/, ".$1/$2")
    .replace(/(\d{4})(\d)/, "$1-$2");
}

export function mascaraChave(s: string): string {
  return (soDigitos(s).slice(0, 44).match(/.{1,4}/g) ?? []).join(" ");
}

/** Aceita "10", "10.5" e "10,5". Rejeita separador de milhar (ambíguo). Devolve null se inválido. */
export function normalizarDecimal(s: string): string | null {
  const t = s.trim();
  if (/^\d+$/.test(t)) return t;
  if (/^\d+\.\d+$/.test(t)) return t;
  if (/^\d+,\d+$/.test(t)) return t.replace(",", ".");
  return null;
}

export function casasDecimais(s: string): number {
  const i = s.indexOf(".");
  return i < 0 ? 0 : s.length - i - 1;
}

export function novaChave(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : `k${Math.random().toString(36).slice(2)}${Date.now()}`;
}

/**
 * A tabela oficial de fundamentações legais grava quebras de linha como as sequências literais
 * "\n" e "\r\n" (texto copiado da lei). Apenas apresentação: o conteúdo não é alterado.
 */
export function textoOficial(texto: string): string {
  return texto.replace(/\\r\\n|\\n|\\r/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}
