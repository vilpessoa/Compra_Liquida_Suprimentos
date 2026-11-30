/**
 * Impacto (item 04 do plano): crédito recuperável da cotação, diferença de crédito por regime e projeção anual.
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
  type MetricasImpacto,
  type PropostaEqualizador,
  type ResultadoProposta,
  type ValorOuIndeterminado,
} from "./tipos";

export const ROTULO_PROJECAO_LINEAR = "projeção linear a partir desta cotação" as const;

export function calcularImpacto(args: {
  proposta: PropostaEqualizador;
  resultado: ResultadoProposta;
  comparacao: ComparacaoRegime | null;
}): MetricasImpacto {
  const { proposta, resultado, comparacao } = args;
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
    volumeAnualEstimado: volume ? volume.toFixed() : null,
    fatorProjecao: fator,
    projecaoAnual: projecao,
  };
}
