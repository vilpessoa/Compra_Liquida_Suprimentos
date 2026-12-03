/**
 * Impacto (item 04 do plano): crédito recuperável da cotação, diferença de crédito por regime (INFORMATIVA), diferença de
 * custo líquido vs. a melhor proposta do ranking (base do gatilho NEGOCIAR) e projeções anuais.
 *
 * Entradas opcionais por proposta: `volumeAnualEstimado` (R$, mesma base do valor da operação da cotação, sem CBS/IBS)
 * e `criticidade`. Projeção LINEAR, sem sazonalidade nem mudança de preço/mix:
 *     fator = volumeAnual ÷ valor total da operação da cotação
 *     projeção anual = métrica da cotação × fator
 * calculada com a razão exata e arredondada UMA vez (2 casas, HALF_EVEN); o `fatorProjecao` exibido (8 casas) é só
 * informativo. Sem volume => projeções null (nada é presumido). Métrica base indeterminada => INDETERMINADO.
 */
import { Dc, moeda } from "./decimal";
import { valorOperacaoDosItens } from "./regime-comparado";
import {
  INDETERMINADO,
  type ComparacaoRegime,
  type Criticidade,
  type DiferencaCustoLiquidoVsMelhor,
  type MetricasImpacto,
  type PropostaEqualizador,
  type Ranking,
  type ResultadoProposta,
  type ValorOuIndeterminado,
} from "./tipos";

export const ROTULO_PROJECAO_LINEAR = "projeção linear a partir desta cotação" as const;

/**
 * Diferença de custo líquido vs. a melhor proposta do ranking (gatilho de NEGOCIAR). Só existe quando a API devolve
 * ranking comparável e a proposta consta nele; senão "não avaliado" com o motivo do ranking. A melhor tem 0.
 * Projeção anual = diferença × (volumeAnual ÷ valor da operação da cotação), arredondada uma vez; só com volume informado.
 */
export function calcularDiferencaCustoLiquidoVsMelhor(args: {
  proposta: PropostaEqualizador;
  resultado: ResultadoProposta;
  ranking: Ranking;
}): DiferencaCustoLiquidoVsMelhor {
  const { proposta, resultado, ranking } = args;
  const naoAvaliado = (motivo: string): DiferencaCustoLiquidoVsMelhor => ({
    status: "NAO_AVALIADO", motivo, melhor: null, custoLiquidoProposta: null, diferenca: null, percentual: null, projecaoAnual: null,
  });
  if (!ranking.disponivel) return naoAvaliado(`Sem ranking comparável: ${ranking.motivo}`);
  const eu = ranking.posicoes.find((x) => x.indice === resultado.indice);
  if (!eu) {
    const ex = ranking.excluidas.find((x) => x.indice === resultado.indice);
    return naoAvaliado(`Proposta fora do ranking${ex ? `: ${ex.motivo}` : ""}.`);
  }
  const melhorPos = ranking.posicoes.find((x) => x.posicao === 1)!;
  const melhor = new Dc(melhorPos.custoLiquido);
  const dif = new Dc(eu.custoLiquido).minus(melhor);
  let percentual: string | null = null;
  let motivoPercentual: string | undefined;
  if (melhor.gt(0)) percentual = dif.div(melhor).mul(100).toDecimalPlaces(4).toFixed(4);
  else motivoPercentual = "Custo líquido da melhor proposta igual a zero: não há base para o percentual.";

  let projecaoAnual: DiferencaCustoLiquidoVsMelhor["projecaoAnual"] = null;
  if (proposta.volumeAnualEstimado !== undefined) {
    const valorCotacao = valorOperacaoDosItens(resultado);
    projecaoAnual = {
      rotulo: ROTULO_PROJECAO_LINEAR,
      diferencaAnual: valorCotacao.lte(0) ? INDETERMINADO : moeda(dif.mul(new Dc(proposta.volumeAnualEstimado)).div(valorCotacao)),
    };
  }
  return {
    status: "OK",
    melhor: { indice: melhorPos.indice, fornecedor: melhorPos.fornecedor, custoLiquido: melhorPos.custoLiquido },
    custoLiquidoProposta: eu.custoLiquido,
    diferenca: moeda(dif),
    percentual,
    ...(motivoPercentual ? { motivoPercentual } : {}),
    projecaoAnual,
  };
}

export function calcularImpacto(args: {
  proposta: PropostaEqualizador;
  resultado: ResultadoProposta;
  comparacao: ComparacaoRegime | null;
  ranking: Ranking;
}): MetricasImpacto {
  const { proposta, resultado, comparacao, ranking } = args;
  const credito: ValorOuIndeterminado = resultado.valores ? resultado.valores.creditoRecuperavel.total : INDETERMINADO;
  const diferenca: ValorOuIndeterminado | null = comparacao ? comparacao.diferencaCredito : null;
  const criticidade: Criticidade | null = proposta.criticidade ?? null;
  const volume = proposta.volumeAnualEstimado !== undefined ? new Dc(proposta.volumeAnualEstimado) : null;

  let fator: ValorOuIndeterminado | null = null;
  let projecao: MetricasImpacto["projecaoAnual"] = null;
  let motivoProjecao: string | undefined;
  if (volume) {
    const valorCotacao = valorOperacaoDosItens(resultado);
    const projetar = (m: string): string => moeda(new Dc(m).mul(volume).div(valorCotacao));
    if (valorCotacao.lte(0)) {
      fator = INDETERMINADO;
      motivoProjecao = "Valor total da operação da cotação igual a zero: não há base para a projeção linear.";
      projecao = { rotulo: ROTULO_PROJECAO_LINEAR, creditoRecuperavelAnual: INDETERMINADO, diferencaCreditoRegimeAnual: diferenca === null ? null : INDETERMINADO };
    } else {
      fator = volume.div(valorCotacao).toDecimalPlaces(8).toFixed(8);
      projecao = {
        rotulo: ROTULO_PROJECAO_LINEAR,
        creditoRecuperavelAnual: credito === INDETERMINADO ? INDETERMINADO : projetar(credito),
        diferencaCreditoRegimeAnual: diferenca === null ? null : diferenca === INDETERMINADO ? INDETERMINADO : projetar(diferenca),
      };
    }
  }

  const determinavel = credito !== INDETERMINADO || (diferenca !== null && diferenca !== INDETERMINADO);
  const motivos: string[] = [];
  if (!determinavel) motivos.push("Nenhuma métrica base (crédito recuperável da cotação, diferença de crédito por regime) é determinável pelas fontes oficiais.");
  if (motivoProjecao) motivos.push(motivoProjecao);
  return {
    status: determinavel ? "OK" : "INDETERMINADO",
    ...(motivos.length ? { motivo: motivos.join(" ") } : {}),
    criticidade,
    creditoRecuperavelCotacao: credito,
    diferencaCreditoRegime: diferenca,
    diferencaCustoLiquidoVsMelhor: calcularDiferencaCustoLiquidoVsMelhor({ proposta, resultado, ranking }),
    volumeAnualEstimado: volume ? volume.toFixed() : null,
    fatorProjecao: fator,
    projecaoAnual: projecao,
  };
}
