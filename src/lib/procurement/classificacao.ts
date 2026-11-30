/**
 * Classificação sugerida (item 05 do plano; Fase 3, decisão 1): NEGOCIAR / APOIAR / MONITORAR, por regra CONFIGURÁVEL vinda
 * na requisição. O portal não embute limite algum.
 *
 * Regra ausente, ou sem nenhum critério preenchido (limiteDiferencaCustoLiquidoPercentual, limiteImpactoAnual,
 * criticidadesQueExigemNegociacao não vazia) => `classificacao: null`, motivo "regra não configurada".
 * O campo antigo `limiteDiferencaCreditoPercentual` é DESCONTINUADO: 422 REGRA_CAMPO_DESCONTINUADO (nunca convertido).
 *
 * Base do gatilho de NEGOCIAR é o CUSTO LÍQUIDO, não a diferença de crédito por regime (crédito não é economia: um
 * fornecedor do Simples com custo líquido menor que o regular não é "caro"). Métrica: `impacto.diferencaCustoLiquidoVsMelhor`
 * = custo líquido da proposta − custo líquido da melhor do ranking (a melhor tem 0); só existe com ranking comparável e a
 * proposta nele. A diferença de crédito por regime segue no resultado como INFORMATIVA e NÃO é critério.
 *
 * Lógica (cada critério avaliado entra em `justificativa` com valores e limites), em ordem de precedência:
 *  1. APOIAR — fornecedor do Simples com híbrido simulado (status OK) e Δ custo líquido < 0 (o híbrido REDUZ o custo líquido
 *     do comprador no preço simulado). Ganho de crédito isolado NUNCA justifica APOIAR. Híbrido simulado e INDETERMINADO =>
 *     APOIAR não pode ser descartado => sem sugestão. Híbrido não simulado: critério "não avaliado" (não bloqueia).
 *  2. NEGOCIAR — qualquer um, entre os critérios configurados:
 *       a) diferença de custo líquido % vs. melhor ≥ limiteDiferencaCustoLiquidoPercentual (valor com 4 casas, o exibido);
 *       b) diferença de custo líquido ANUAL projetada (linear; exige volumeAnualEstimado) ≥ limiteImpactoAnual;
 *       c) criticidade informada está em criticidadesQueExigemNegociacao E diferença de custo líquido > 0.
 *  3. MONITORAR — nenhum critério atendido e ao menos um critério pôde ser avaliado.
 *  Critério não avaliável (sem ranking comparável, sem volume, sem criticidade) => linha "não avaliado: <motivo>"; se nenhum
 *  critério foi avaliado => sem sugestão com motivo (o portal não presume "monitorar").
 *  Limite 0 é satisfeito por diferença 0 (comparação literal ≥); prefira limites positivos.
 *
 * SUBSTITUIR nunca é sugerido (julgamento "sem alternativa viável", não cálculo): `substituirRequerConfirmacao: true`.
 * O comprador pode registrar `decisaoComprador`; `justificativaDecisao` é obrigatória quando a decisão for SUBSTITUIR,
 * diferir da sugestão ou não houver sugestão (a decisão não tem base calculada).
 */
import { Dc, moeda, paraDecimal } from "./decimal";
import {
  ErroEntrada,
  INDETERMINADO,
  type Classificacao,
  type ClasseSugerida,
  type Criticidade,
  type DecisaoComprador,
  type MetricasImpacto,
  type PropostaEqualizador,
  type RegraClassificacao,
  type RegraClassificacaoAplicada,
  type SimulacaoHibrida,
} from "./tipos";

export const MOTIVO_REGRA_NAO_CONFIGURADA = "regra não configurada";
export const MIN_JUSTIFICATIVA = 5;

export const MENSAGEM_CAMPO_DESCONTINUADO =
  "O campo regraClassificacao.limiteDiferencaCreditoPercentual foi descontinuado: diferença de crédito não é economia. " +
  "Use regraClassificacao.limiteDiferencaCustoLiquidoPercentual (quanto o custo líquido da proposta excede o da melhor proposta do ranking, em %). " +
  "O valor não é convertido automaticamente: reavalie o limite para a nova base.";

export function normalizarRegra(regra: RegraClassificacao | undefined): { aplicada: RegraClassificacaoAplicada; configurada: boolean } {
  if (regra && Object.prototype.hasOwnProperty.call(regra, "limiteDiferencaCreditoPercentual")) {
    throw new ErroEntrada("REGRA_CAMPO_DESCONTINUADO", MENSAGEM_CAMPO_DESCONTINUADO, "regraClassificacao.limiteDiferencaCreditoPercentual");
  }
  const limite = (v: string | undefined, campo: string): string | null => {
    if (v === undefined) return null;
    const d = paraDecimal(String(v));
    if (d === null || d.isNegative()) {
      throw new ErroEntrada("REGRA_CLASSIFICACAO_INVALIDA", `${campo} deve ser um decimal não negativo.`, `regraClassificacao.${campo}`);
    }
    return d.toFixed();
  };
  const aplicada: RegraClassificacaoAplicada = {
    limiteDiferencaCustoLiquidoPercentual: limite(regra?.limiteDiferencaCustoLiquidoPercentual, "limiteDiferencaCustoLiquidoPercentual"),
    limiteImpactoAnual: limite(regra?.limiteImpactoAnual, "limiteImpactoAnual"),
    criticidadesQueExigemNegociacao: [...new Set(regra?.criticidadesQueExigemNegociacao ?? [])],
  };
  const configurada =
    aplicada.limiteDiferencaCustoLiquidoPercentual !== null || aplicada.limiteImpactoAnual !== null || aplicada.criticidadesQueExigemNegociacao.length > 0;
  return { aplicada, configurada };
}

export function validarJustificativa(decisao: DecisaoComprador | undefined, justificativa: string | undefined, indice: number): void {
  if (!decisao) return;
  if (decisao === "SUBSTITUIR" && (justificativa ?? "").trim().length < MIN_JUSTIFICATIVA) {
    throw new ErroEntrada(
      "JUSTIFICATIVA_DECISAO_OBRIGATORIA",
      `SUBSTITUIR é decisão do comprador e exige justificativaDecisao (mínimo de ${MIN_JUSTIFICATIVA} caracteres).`,
      `propostas[${indice}].justificativaDecisao`,
    );
  }
}

type Estado = "ATENDIDO" | "NAO_ATENDIDO" | "INDETERMINADO" | "NAO_AVALIADO" | "NAO_APLICAVEL";
interface Criterio {
  nome: "APOIAR" | "NEGOCIAR";
  estado: Estado;
  linha: string;
}

const pct = (s: string) => `${s}%`;

export interface ResultadoClassificacao {
  classificacao: Classificacao | null;
  motivo?: string;
  decisao: { decisao: DecisaoComprador; justificativaDecisao: string | null; sugeridaNoMomento: ClasseSugerida | null } | null;
}

export function classificar(args: {
  proposta: PropostaEqualizador;
  indice: number;
  hibrido: SimulacaoHibrida | null;
  impacto: MetricasImpacto;
  regra: RegraClassificacao | undefined;
}): ResultadoClassificacao {
  const { proposta, indice, hibrido, impacto } = args;
  const { aplicada, configurada } = normalizarRegra(args.regra);
  validarJustificativa(proposta.decisaoComprador, proposta.justificativaDecisao, indice);

  let sugerida: ClasseSugerida | null = null;
  let motivoSemSugestao: string | undefined;
  let justificativa: string[] = [];

  if (configurada) {
    const criterios: Criterio[] = [];
    const simples = proposta.regime === "SIMPLES_NACIONAL";

    // 1. APOIAR
    if (!simples) {
      criterios.push({ nome: "APOIAR", estado: "NAO_APLICAVEL", linha: "APOIAR: não se aplica (fornecedor do regime regular; o híbrido é um cenário do Simples Nacional)." });
    } else if (!proposta.simularHibrido || !hibrido) {
      criterios.push({ nome: "APOIAR", estado: "NAO_AVALIADO", linha: "APOIAR: não avaliado (cenário Simples híbrido não simulado)." });
    } else if (hibrido.status !== "OK" || hibrido.deltaCustoLiquido === INDETERMINADO) {
      const m = hibrido.indeterminacoes.map((x) => x.mensagem).join(" | ") || "Δ custo líquido indeterminado (cenário atual indeterminado)";
      criterios.push({ nome: "APOIAR", estado: "INDETERMINADO", linha: `APOIAR: INDETERMINADO — ${m}.` });
    } else {
      const d = new Dc(hibrido.deltaCustoLiquido);
      const reduz = d.lt(0);
      criterios.push({
        nome: "APOIAR",
        estado: reduz ? "ATENDIDO" : "NAO_ATENDIDO",
        linha: reduz
          ? `APOIAR: atendido — no preço simulado o híbrido reduz o custo líquido do comprador (Δ R$ ${hibrido.deltaCustoLiquido}; ganho de crédito R$ ${hibrido.ganhoCredito}).`
          : `APOIAR: não atendido — no preço simulado o híbrido não reduz o custo líquido (Δ ${d.gt(0) ? "+" : ""}R$ ${hibrido.deltaCustoLiquido}; ganho de crédito R$ ${hibrido.ganhoCredito} isolado não justifica apoiar).`,
      });
    }

    const dcl = impacto.diferencaCustoLiquidoVsMelhor;
    const naoAvaliadoMetrica = (rot: string, motivo: string): Criterio => ({ nome: "NEGOCIAR", estado: "NAO_AVALIADO", linha: `${rot}: não avaliado: ${motivo}` });
    const metricaOk = dcl.status === "OK";
    const motivoMetrica = dcl.motivo ?? "diferença de custo líquido vs. melhor proposta indisponível";

    // 2a. diferença de custo líquido % vs. melhor
    if (aplicada.limiteDiferencaCustoLiquidoPercentual !== null) {
      const lim = aplicada.limiteDiferencaCustoLiquidoPercentual;
      const rot = `NEGOCIAR (diferença de custo líquido vs. melhor proposta % ≥ ${pct(lim)})`;
      if (!metricaOk) {
        criterios.push(naoAvaliadoMetrica(rot, motivoMetrica));
      } else if (dcl.percentual === null) {
        criterios.push(naoAvaliadoMetrica(rot, dcl.motivoPercentual ?? "percentual não determinável"));
      } else {
        const ok = new Dc(dcl.percentual).gte(lim);
        criterios.push({
          nome: "NEGOCIAR",
          estado: ok ? "ATENDIDO" : "NAO_ATENDIDO",
          linha: `${rot}: ${pct(dcl.percentual)} (R$ ${dcl.diferenca} sobre o custo líquido da melhor, R$ ${dcl.melhor!.custoLiquido}) ${ok ? "≥" : "<"} ${pct(lim)} — ${ok ? "atendido" : "não atendido"}.`,
        });
      }
    }

    // 2b. impacto anual (diferença de custo líquido projetada)
    if (aplicada.limiteImpactoAnual !== null) {
      const lim = aplicada.limiteImpactoAnual;
      const rot = `NEGOCIAR (diferença de custo líquido anual projetada ≥ R$ ${moeda(new Dc(lim))})`;
      if (proposta.volumeAnualEstimado === undefined) {
        criterios.push(naoAvaliadoMetrica(rot, "volume anual estimado não informado."));
      } else if (!metricaOk) {
        criterios.push(naoAvaliadoMetrica(rot, motivoMetrica));
      } else if (!dcl.projecaoAnual || dcl.projecaoAnual.diferencaAnual === INDETERMINADO) {
        criterios.push(naoAvaliadoMetrica(rot, impacto.motivo ?? "valor da operação da cotação igual a zero: não há base para a projeção linear."));
      } else {
        const v = dcl.projecaoAnual.diferencaAnual;
        const ok = new Dc(v).gte(lim);
        criterios.push({
          nome: "NEGOCIAR",
          estado: ok ? "ATENDIDO" : "NAO_ATENDIDO",
          linha: `${rot}: R$ ${v} ${ok ? "≥" : "<"} R$ ${lim} (${dcl.projecaoAnual.rotulo}) — ${ok ? "atendido" : "não atendido"}.`,
        });
      }
    }

    // 2c. criticidade
    if (aplicada.criticidadesQueExigemNegociacao.length > 0) {
      const lista = aplicada.criticidadesQueExigemNegociacao.join("/");
      const rot = `NEGOCIAR (criticidade em {${lista}} e diferença de custo líquido > 0)`;
      const crit: Criticidade | null = proposta.criticidade ?? null;
      if (!crit) {
        criterios.push(naoAvaliadoMetrica(rot, "criticidade não informada."));
      } else if (!aplicada.criticidadesQueExigemNegociacao.includes(crit)) {
        criterios.push({ nome: "NEGOCIAR", estado: "NAO_ATENDIDO", linha: `${rot}: criticidade ${crit} não está na lista — não atendido.` });
      } else if (!metricaOk) {
        criterios.push(naoAvaliadoMetrica(rot, `criticidade ${crit} está na lista, mas ${motivoMetrica}`));
      } else {
        const ok = new Dc(dcl.diferenca!).gt(0);
        criterios.push({
          nome: "NEGOCIAR",
          estado: ok ? "ATENDIDO" : "NAO_ATENDIDO",
          linha: `${rot}: criticidade ${crit} está na lista; diferença de custo líquido vs. melhor = R$ ${dcl.diferenca} — ${ok ? "atendido" : "não atendido"}.`,
        });
      }
    }

    justificativa = criterios.map((c) => c.linha);
    const apoiar = criterios.find((c) => c.nome === "APOIAR")!;
    const negociar = criterios.filter((c) => c.nome === "NEGOCIAR");
    const avaliados = criterios.filter((c) => c.estado === "ATENDIDO" || c.estado === "NAO_ATENDIDO");

    if (apoiar.estado === "ATENDIDO") {
      sugerida = "APOIAR";
    } else if (apoiar.estado === "INDETERMINADO") {
      motivoSemSugestao = "O cenário Simples híbrido foi solicitado mas é INDETERMINADO: não se pode descartar APOIAR. Sem sugestão.";
    } else if (negociar.some((c) => c.estado === "ATENDIDO")) {
      sugerida = "NEGOCIAR";
    } else if (avaliados.length > 0) {
      sugerida = "MONITORAR";
    } else {
      motivoSemSugestao = "Nenhum critério configurado pôde ser avaliado (ver justificativa): sem sugestão.";
    }
  }

  const decisaoIn = proposta.decisaoComprador;
  const just = (proposta.justificativaDecisao ?? "").trim();
  if (decisaoIn) {
    const exige = decisaoIn === "SUBSTITUIR" || sugerida === null || decisaoIn !== sugerida;
    if (exige && just.length < MIN_JUSTIFICATIVA) {
      throw new ErroEntrada(
        "JUSTIFICATIVA_DECISAO_OBRIGATORIA",
        `A decisão ${decisaoIn} ${sugerida === null ? "não tem sugestão calculada" : `difere da sugestão (${sugerida})`}: informe justificativaDecisao (mínimo de ${MIN_JUSTIFICATIVA} caracteres).`,
        `propostas[${indice}].justificativaDecisao`,
      );
    }
  }
  const decisao = decisaoIn ? { decisao: decisaoIn, justificativaDecisao: just.length > 0 ? just : null, sugeridaNoMomento: sugerida } : null;

  if (!configurada) {
    return { classificacao: null, motivo: MOTIVO_REGRA_NAO_CONFIGURADA, decisao };
  }
  const classificacao: Classificacao = {
    sugerida,
    ...(motivoSemSugestao ? { motivoSemSugestao } : {}),
    justificativa,
    regraAplicada: aplicada,
    substituirRequerConfirmacao: true,
    ...(decisaoIn ? { decisaoComprador: decisaoIn, ...(just.length > 0 ? { justificativaDecisao: just } : {}) } : {}),
  };
  return { classificacao, decisao };
}
