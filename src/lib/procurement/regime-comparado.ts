/**
 * Diferença de crédito por regime (item 01 do plano, Fase 2).
 *

 * (Fornecedor já REGULAR com proposta OK: diferença nula por definição; INDETERMINADA segue INDETERMINADA.)
 * Para cada proposta de fornecedor SIMPLES_NACIONAL, calcula "o crédito que o comprador teria se este fornecedor
 * apurasse IBS/CBS no regime regular": monta a MESMA operação (mesmos itens, NCM/NBS, CST/cClassTrib, quantidade, valor
 * da operação, data, município do comprador e — a partir de 2027 — as alíquotas nominais informadas pelo usuário) e a
 * calcula pelo TaxEnginePort (regime regular), aplicando a MESMA regra de crédito de credito.ts (porque o cálculo passa
 * pelo mesmo `calcularProposta` do Equalizador). Nenhum valor é estimado:
 *   - lado Simples INDETERMINADO (ex.: fato gerador em 2026 — o motor do Simples só vigora a partir de 2027 —, VSN-015,
 *     sem alíquotas efetivas declaradas) => `creditoObtido` e `diferencaCredito` INDETERMINADO (nunca zero);
 *   - lado regime regular INDETERMINADO (ex.: 2027 sem alíquotas nominais) => `creditoRegimeRegular` e a diferença
 *     INDETERMINADO;
 *   - comprador sem direito a crédito (Simples ou uso/consumo pessoal; credito.ts, regras 1 e 2): crédito = 0 nos dois
 *     lados POR REGRA, determinável sem motor.
 *
 * `diferencaCredito = creditoRegimeRegular − creditoObtido` (positivo = o comprador deixa de ter esse crédito por o
 * fornecedor ser do Simples). O percentual é sobre o valor da operação (sem CBS/IBS), 4 casas HALF_EVEN, e é esse valor
 * arredondado que a classificação compara com o limite.
 *
 * Não importa motores: o cálculo regular é injetado (`regularMesmoPreco`), vindo do Equalizador, que usa os ports.
 */
import { Dc, moeda } from "./decimal";
import { motivoSemCredito } from "./credito";
import {
  INDETERMINADO,
  type ComparacaoRegime,
  type EntradaEqualizador,
  type MotivoIndeterminado,
  type PropostaEqualizador,
  type ResultadoProposta,
  type ValorOuIndeterminado,
} from "./tipos";

export const DESCRICAO_COMPARACAO =
  "Crédito que o comprador teria se este fornecedor apurasse IBS/CBS no regime regular (mesma operação, mesma regra de crédito), menos o crédito obtido com a proposta como está.";

export const OBSERVACAO_COMPARACAO =
  "Diferença de crédito não é economia: o fornecedor do regime regular destaca CBS/IBS por fora do preço. Compare o custo líquido.";

export function resumirIndeterminacoes(ms: MotivoIndeterminado[]): string {
  const vistos = new Set<string>();
  for (const m of ms) vistos.add(`${m.mensagem}${m.item ? ` (item ${m.item})` : ""}`);
  return [...vistos].join(" | ");
}

function acoes(ms: MotivoIndeterminado[]): string | undefined {
  const a = [...new Set(ms.map((m) => m.acao).filter((x): x is string => !!x))];
  return a.length ? a.join(" | ") : undefined;
}

export function valorOperacaoDosItens(r: ResultadoProposta): Dc {
  return r.itens.reduce<Dc>((acc, i) => acc.plus(i.valorOperacao), new Dc(0));
}

export async function compararRegime(args: {
  entrada: EntradaEqualizador;
  proposta: PropostaEqualizador;
  /** Resultado do Equalizador para a proposta como recebida (lado Simples). */
  resultado: ResultadoProposta;
  /** Calcula a mesma proposta como se o fornecedor fosse do regime regular (memoizado pelo chamador). */
  regularMesmoPreco: () => Promise<ResultadoProposta>;
}): Promise<ComparacaoRegime | null> {
  const { entrada, proposta, resultado } = args;
  const base = valorOperacaoDosItens(resultado);

  if (proposta.regime === "REGULAR") {
    // Fornecedor que já apura IBS/CBS no regime regular: o "crédito do regime regular" é o da própria proposta (mesmo
    // cálculo do motor regular), logo a diferença por regime é nula por definição. Proposta INDETERMINADA segue INDETERMINADA.
    const rotulo = "Diferença de crédito por regime" as const;
    if (!resultado.valores) {
      return {
        status: "INDETERMINADO", rotulo, descricao: DESCRICAO_COMPARACAO,
        creditoObtido: INDETERMINADO, creditoRegimeRegular: INDETERMINADO, diferencaCredito: INDETERMINADO, diferencaPercentualSobreValor: INDETERMINADO,
        valorOperacaoBase: moeda(base), observacao: OBSERVACAO_COMPARACAO, origemAliquotasRegimeRegular: resultado.proveniencia.origemAliquotas,
        motivo: resumirIndeterminacoes(resultado.indeterminacoes) || "proposta indeterminada",
        ...(acoes(resultado.indeterminacoes) ? { acao: acoes(resultado.indeterminacoes) } : {}),
      };
    }
    const cred = resultado.valores.creditoRecuperavel.total;
    const temBase = base.gt(0);
    return {
      status: temBase ? "OK" : "INDETERMINADO", rotulo, descricao: DESCRICAO_COMPARACAO,
      creditoObtido: cred, creditoRegimeRegular: cred, diferencaCredito: "0.00", custoLiquidoAtual: resultado.valores.custoLiquido,
      custoLiquidoRegimeRegularMesmoValor: resultado.valores.custoLiquido,
      diferencaPercentualSobreValor: temBase ? "0.0000" : INDETERMINADO,
      valorOperacaoBase: moeda(base), observacao: OBSERVACAO_COMPARACAO, origemAliquotasRegimeRegular: resultado.proveniencia.origemAliquotas,
      motivo: temBase
        ? "fornecedor já apura IBS/CBS no regime regular — diferença por regime nula por definição"
        : "Valor da operação igual a zero: não há base para o percentual.",
    };
  }


  const sem = motivoSemCredito({ compradorRegime: entrada.compradorRegime, usoConsumoPessoal: entrada.finalidadeUsoConsumoPessoal });
  if (sem) {
    const pct = base.gt(0) ? "0.0000" : INDETERMINADO;
    return {
      status: pct === INDETERMINADO ? "INDETERMINADO" : "OK",
      rotulo: "Diferença de crédito por regime",
      descricao: DESCRICAO_COMPARACAO,
      creditoObtido: "0.00",
      creditoRegimeRegular: "0.00",
      diferencaCredito: "0.00",
      diferencaPercentualSobreValor: pct,
      valorOperacaoBase: moeda(base),
      observacao: OBSERVACAO_COMPARACAO,
      origemAliquotasRegimeRegular: "não aplicável: o comprador não toma crédito",
      motivo: sem.mensagem,
      ...(pct === INDETERMINADO ? { acao: "Valor da operação igual a zero: não há base para o percentual." } : {}),
    };
  }

  const regular = await args.regularMesmoPreco();
  const motivos: string[] = [];
  const dicas: string[] = [];

  let obtido: ValorOuIndeterminado = INDETERMINADO;
  if (resultado.valores) obtido = resultado.valores.creditoRecuperavel.total;
  else {
    motivos.push(`Lado Simples: ${resumirIndeterminacoes(resultado.indeterminacoes) || "proposta indeterminada"}`);
    const a = acoes(resultado.indeterminacoes);
    if (a) dicas.push(a);
  }
  let regularCred: ValorOuIndeterminado = INDETERMINADO;
  if (regular.valores) regularCred = regular.valores.creditoRecuperavel.total;
  else {
    motivos.push(`Lado regime regular: ${resumirIndeterminacoes(regular.indeterminacoes) || "cálculo indeterminado"}`);
    const a = acoes(regular.indeterminacoes);
    if (a) dicas.push(a);
  }

  let diferenca: ValorOuIndeterminado = INDETERMINADO;
  let pct: ValorOuIndeterminado = INDETERMINADO;
  if (obtido !== INDETERMINADO && regularCred !== INDETERMINADO) {
    const d = new Dc(regularCred).minus(obtido);
    diferenca = moeda(d);
    if (base.gt(0)) pct = d.div(base).mul(100).toDecimalPlaces(4).toFixed(4);
    else motivos.push("Valor da operação igual a zero: não há base para o percentual.");
  }
  const ok = diferenca !== INDETERMINADO && pct !== INDETERMINADO;
  return {
    status: ok ? "OK" : "INDETERMINADO",
    rotulo: "Diferença de crédito por regime",
    descricao: DESCRICAO_COMPARACAO,
    creditoObtido: obtido,
    creditoRegimeRegular: regularCred,
    diferencaCredito: diferenca,
    diferencaPercentualSobreValor: pct,
    valorOperacaoBase: moeda(base),
    observacao: OBSERVACAO_COMPARACAO,
    ...(resultado.valores ? { custoLiquidoAtual: resultado.valores.custoLiquido } : {}),
    ...(regular.valores ? { custoLiquidoRegimeRegularMesmoValor: regular.valores.custoLiquido } : {}),
    origemAliquotasRegimeRegular: regular.proveniencia.origemAliquotas,
    ...(motivos.length ? { motivo: motivos.join(" || ") } : {}),
    ...(dicas.length ? { acao: dicas.join(" | ") } : {}),
  };
}
