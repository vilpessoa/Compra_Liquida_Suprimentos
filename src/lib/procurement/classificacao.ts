/**
 * Classificação sugerida (item 05 do plano): NEGOCIAR / APOIAR / MONITORAR, por regra CONFIGURÁVEL vinda na requisição.
 * O portal não embute limite algum.
 *
 * Regra ausente, ou sem nenhum critério preenchido (limiteDiferencaCreditoPercentual, limiteImpactoAnual,
 * criticidadesQueExigemNegociacao não vazia) => `classificacao: null`, motivo "regra não configurada".
 *
 * Lógica (cada critério avaliado entra em `justificativa` com valores e limites), em ordem de precedência:
 *  1. APOIAR — fornecedor do Simples com híbrido simulado (status OK) e Δ custo líquido < 0 (o híbrido REDUZ o custo líquido
 *     do comprador no preço simulado): o comprador pode apoiar a migração. Ganho de crédito isolado NUNCA justifica APOIAR
 *     (CBS/IBS por fora do preço podem aumentar o custo líquido mesmo com mais crédito). Se o híbrido foi simulado e é INDETERMINADO, APOIAR não pode ser
 *     descartado => sem sugestão. Híbrido não simulado: critério "não avaliado" (não bloqueia).
 *  2. NEGOCIAR — qualquer um, entre os critérios configurados:
 *       a) diferença de crédito % sobre o valor ≥ limiteDiferencaCreditoPercentual (valor com 4 casas, o mesmo exibido);
 *       b) diferença de crédito ANUAL projetada (linear; exige volumeAnualEstimado) ≥ limiteImpactoAnual;
 *       c) criticidade informada está em criticidadesQueExigemNegociacao E diferença de crédito > 0.
 *     Um critério atendido (valor determinado) basta, mesmo que outro seja indeterminado.
 *  3. MONITORAR — nenhum critério atendido, nenhum INDETERMINADO e ao menos um critério pôde ser avaliado (critérios sem
 *     entrada opcional — volume/criticidade — ficam "não avaliados" e são listados).
 *  Métrica base INDETERMINADA (e nenhum critério atendido) => sem sugestão, com motivo. Fornecedor do regime regular:
 *  a diferença de crédito por regime não se aplica => os critérios a-c não se aplicam; sem critério avaliável => sem
 *  sugestão (o portal não presume "monitorar" sem métrica).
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
  type ComparacaoRegime,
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

export function normalizarRegra(regra: RegraClassificacao | undefined): { aplicada: RegraClassificacaoAplicada; configurada: boolean } {
  const limite = (v: string | undefined, campo: string): string | null => {
    if (v === undefined) return null;
    const d = paraDecimal(String(v));
    if (d === null || d.isNegative()) {
      throw new ErroEntrada("REGRA_CLASSIFICACAO_INVALIDA", `${campo} deve ser um decimal não negativo.`, `regraClassificacao.${campo}`);
    }
    return d.toFixed();
  };
  const aplicada: RegraClassificacaoAplicada = {
    limiteDiferencaCreditoPercentual: limite(regra?.limiteDiferencaCreditoPercentual, "limiteDiferencaCreditoPercentual"),
    limiteImpactoAnual: limite(regra?.limiteImpactoAnual, "limiteImpactoAnual"),
    criticidadesQueExigemNegociacao: [...new Set(regra?.criticidadesQueExigemNegociacao ?? [])],
  };
  const configurada =
    aplicada.limiteDiferencaCreditoPercentual !== null || aplicada.limiteImpactoAnual !== null || aplicada.criticidadesQueExigemNegociacao.length > 0;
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
  comparacao: ComparacaoRegime | null;
  hibrido: SimulacaoHibrida | null;
  impacto: MetricasImpacto;
  regra: RegraClassificacao | undefined;
}): ResultadoClassificacao {
  const { proposta, indice, comparacao, hibrido, impacto } = args;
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

    // 2a. diferença de crédito %
    if (aplicada.limiteDiferencaCreditoPercentual !== null) {
      const lim = aplicada.limiteDiferencaCreditoPercentual;
      if (!comparacao) {
        criterios.push({ nome: "NEGOCIAR", estado: "NAO_APLICAVEL", linha: `NEGOCIAR (diferença de crédito % ≥ ${pct(lim)}): não se aplica (fornecedor do regime regular).` });
      } else if (comparacao.diferencaPercentualSobreValor === INDETERMINADO) {
        criterios.push({
          nome: "NEGOCIAR",
          estado: "INDETERMINADO",
          linha: `NEGOCIAR (diferença de crédito % ≥ ${pct(lim)}): INDETERMINADO — ${comparacao.motivo ?? "diferença de crédito por regime não determinável"}.`,
        });
      } else {
        const ok = new Dc(comparacao.diferencaPercentualSobreValor).gte(lim);
        criterios.push({
          nome: "NEGOCIAR",
          estado: ok ? "ATENDIDO" : "NAO_ATENDIDO",
          linha: `NEGOCIAR (diferença de crédito % ≥ limite): ${pct(comparacao.diferencaPercentualSobreValor)} do valor da operação ${ok ? "≥" : "<"} ${pct(lim)} — ${ok ? "atendido" : "não atendido"}.`,
        });
      }
    }

    // 2b. impacto anual
    if (aplicada.limiteImpactoAnual !== null) {
      const lim = aplicada.limiteImpactoAnual;
      const rot = `NEGOCIAR (diferença de crédito anual projetada ≥ R$ ${moeda(new Dc(lim))})`;
      if (!comparacao) {
        criterios.push({ nome: "NEGOCIAR", estado: "NAO_APLICAVEL", linha: `${rot}: não se aplica (fornecedor do regime regular).` });
      } else if (!impacto.projecaoAnual) {
        criterios.push({ nome: "NEGOCIAR", estado: "NAO_AVALIADO", linha: `${rot}: não avaliado (volume anual estimado não informado).` });
      } else if (impacto.projecaoAnual.diferencaCreditoRegimeAnual === INDETERMINADO || impacto.projecaoAnual.diferencaCreditoRegimeAnual === null) {
        criterios.push({ nome: "NEGOCIAR", estado: "INDETERMINADO", linha: `${rot}: INDETERMINADO — ${impacto.motivo ?? comparacao.motivo ?? "projeção não determinável"}.` });
      } else {
        const v = impacto.projecaoAnual.diferencaCreditoRegimeAnual;
        const ok = new Dc(v).gte(lim);
        criterios.push({
          nome: "NEGOCIAR",
          estado: ok ? "ATENDIDO" : "NAO_ATENDIDO",
          linha: `NEGOCIAR (diferença de crédito anual projetada ≥ limite): R$ ${v} ${ok ? "≥" : "<"} R$ ${lim} (${impacto.projecaoAnual.rotulo}) — ${ok ? "atendido" : "não atendido"}.`,
        });
      }
    }

    // 2c. criticidade
    if (aplicada.criticidadesQueExigemNegociacao.length > 0) {
      const lista = aplicada.criticidadesQueExigemNegociacao.join("/");
      const rot = `NEGOCIAR (criticidade em {${lista}} e diferença de crédito > 0)`;
      const crit: Criticidade | null = proposta.criticidade ?? null;
      if (!crit) {
        criterios.push({ nome: "NEGOCIAR", estado: "NAO_AVALIADO", linha: `${rot}: não avaliado (criticidade não informada).` });
      } else if (!aplicada.criticidadesQueExigemNegociacao.includes(crit)) {
        criterios.push({ nome: "NEGOCIAR", estado: "NAO_ATENDIDO", linha: `${rot}: criticidade ${crit} não está na lista — não atendido.` });
      } else if (!comparacao) {
        criterios.push({ nome: "NEGOCIAR", estado: "NAO_APLICAVEL", linha: `${rot}: criticidade ${crit} está na lista, mas a diferença de crédito por regime não se aplica (fornecedor do regime regular).` });
      } else if (comparacao.diferencaCredito === INDETERMINADO) {
        criterios.push({ nome: "NEGOCIAR", estado: "INDETERMINADO", linha: `${rot}: criticidade ${crit} está na lista; diferença de crédito INDETERMINADA — ${comparacao.motivo ?? "não determinável"}.` });
      } else {
        const ok = new Dc(comparacao.diferencaCredito).gt(0);
        criterios.push({
          nome: "NEGOCIAR",
          estado: ok ? "ATENDIDO" : "NAO_ATENDIDO",
          linha: `${rot}: criticidade ${crit} está na lista; diferença de crédito = R$ ${comparacao.diferencaCredito} — ${ok ? "atendido" : "não atendido"}.`,
        });
      }
    }

    justificativa = criterios.map((c) => c.linha);
    const apoiar = criterios.find((c) => c.nome === "APOIAR")!;
    const negociar = criterios.filter((c) => c.nome === "NEGOCIAR");
    const avaliados = criterios.filter((c) => c.estado === "ATENDIDO" || c.estado === "NAO_ATENDIDO");
    const indeterminados = criterios.filter((c) => c.estado === "INDETERMINADO");

    if (apoiar.estado === "ATENDIDO") {
      sugerida = "APOIAR";
    } else if (apoiar.estado === "INDETERMINADO") {
      motivoSemSugestao = "O cenário Simples híbrido foi solicitado mas é INDETERMINADO: não se pode descartar APOIAR. Sem sugestão.";
    } else if (negociar.some((c) => c.estado === "ATENDIDO")) {
      sugerida = "NEGOCIAR";
    } else if (indeterminados.length > 0) {
      motivoSemSugestao = "Há critério com métrica INDETERMINADA (ver justificativa) e nenhum critério atendido: sem sugestão.";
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
