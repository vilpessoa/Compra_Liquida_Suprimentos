/**
 * Análise de fornecedores (Fase 2, WP10): orquestra, por proposta, a comparação de regime, o cenário Simples híbrido,
 * o impacto, a classificação e o aviso de situação fiscal, SOBRE o resultado do Equalizador (que não é alterado: o
 * ranking continua exatamente o mesmo). O cálculo pelo regime regular é injetado (`calcular`), vindo do Equalizador, que
 * usa os ports (TaxEnginePort/ReferenceDataPort); aqui não se importa motor algum e não há dependência circular.
 * O cálculo "regime regular, mesmo preço" é memoizado por proposta (usado pela comparação e pelo híbrido sem renegociação).
 */
import { paraDecimal } from "./decimal";
import { dataValida } from "./datas";
import { classificar, normalizarRegra, validarJustificativa } from "./classificacao";
import { calcularImpacto } from "./impacto";
import { compararRegime } from "./regime-comparado";
import { simularHibrido } from "./simples-hibrido";
import { avisoSePossuiCredito, ecoarVerificacao, fundamentacaoApropriacaoCredito } from "./situacao-fiscal";
import { ErroEntrada, type EntradaEqualizador, type PropostaEqualizador, type Ranking, type ResultadoProposta } from "./tipos";

/** Validações de entrada dos campos novos (todos opcionais). Falha antes de qualquer chamada a motor. */
export function validarEntradaAnalise(entrada: EntradaEqualizador): void {
  normalizarRegra(entrada.regraClassificacao);
  entrada.propostas.forEach((p, i) => {
    const campo = (c: string) => `propostas[${i}].${c}`;
    if (p.simularHibrido && p.regime !== "SIMPLES_NACIONAL") {
      throw new ErroEntrada("HIBRIDO_SOMENTE_SIMPLES", "O cenário Simples híbrido só se aplica a proposta de fornecedor do Simples Nacional.", campo("simularHibrido"));
    }
    if (p.precoRenegociadoHibrido !== undefined) {
      if (!p.simularHibrido) {
        throw new ErroEntrada("PRECO_RENEGOCIADO_SEM_SIMULACAO", "precoRenegociadoHibrido só vale com simularHibrido = true.", campo("precoRenegociadoHibrido"));
      }
      if (p.precoRenegociadoHibrido.length !== p.itens.length) {
        throw new ErroEntrada("PRECO_RENEGOCIADO_TAMANHO", "precoRenegociadoHibrido deve ter um elemento por item (use null para manter o valor proposto).", campo("precoRenegociadoHibrido"));
      }
      p.precoRenegociadoHibrido.forEach((v, k) => {
        if (v === null) return;
        const d = paraDecimal(String(v));
        if (d === null || d.isNegative()) {
          throw new ErroEntrada("PRECO_RENEGOCIADO_INVALIDO", "Preço renegociado (valor unitário sem CBS/IBS) deve ser um decimal não negativo.", campo(`precoRenegociadoHibrido[${k}]`));
        }
      });
    }
    if (p.volumeAnualEstimado !== undefined) {
      const d = paraDecimal(String(p.volumeAnualEstimado));
      if (d === null || d.lte(0)) {
        throw new ErroEntrada("VOLUME_ANUAL_INVALIDO", "volumeAnualEstimado (R$) deve ser um decimal maior que zero.", campo("volumeAnualEstimado"));
      }
    }
    if (p.verificacaoFiscalComprador && !dataValida(p.verificacaoFiscalComprador.data)) {
      throw new ErroEntrada("DATA_VERIFICACAO_INVALIDA", "verificacaoFiscalComprador.data deve ser uma data válida (AAAA-MM-DD).", campo("verificacaoFiscalComprador.data"));
    }
    validarJustificativa(p.decisaoComprador, p.justificativaDecisao, i);
  });
}

export type CalcularPropostaFn = (proposta: PropostaEqualizador, indice: number) => Promise<ResultadoProposta>;

/** A mesma proposta como se o fornecedor apurasse IBS/CBS no regime regular (opcionalmente com preços renegociados). */
export function comoRegimeRegular(p: PropostaEqualizador, precos?: Array<string | null>): PropostaEqualizador {
  return {
    fornecedor: p.fornecedor,
    ...(p.cnpj ? { cnpj: p.cnpj } : {}),
    uf: p.uf,
    regime: "REGULAR",
    itens: p.itens.map((it, k) => {
      const preco = precos?.[k];
      return preco !== undefined && preco !== null ? { ...it, valorOperacao: String(preco) } : it;
    }),
  };
}

export async function analisarFornecedores(args: {
  entrada: EntradaEqualizador;
  propostas: ResultadoProposta[];
  calcular: CalcularPropostaFn;
  /** Ranking já construído sobre as propostas (base da diferença de custo líquido vs. melhor). */
  ranking: Ranking;
}): Promise<ResultadoProposta[]> {
  const { entrada, propostas, calcular, ranking } = args;
  const fundamentacao = fundamentacaoApropriacaoCredito(entrada.dataFatoGerador);
  const saida: ResultadoProposta[] = [];

  for (let i = 0; i < propostas.length; i++) {
    const resultado = propostas[i];
    const proposta = entrada.propostas[i];
    let memo: Promise<ResultadoProposta> | null = null;
    const calcularRegular = (precos?: Array<string | null>): Promise<ResultadoProposta> => {
      if (precos) return calcular(comoRegimeRegular(proposta, precos), i);
      memo ??= calcular(comoRegimeRegular(proposta), i);
      return memo;
    };

    const comparacao = await compararRegime({ entrada, proposta, resultado, regularMesmoPreco: () => calcularRegular() });
    const hibrido =
      proposta.simularHibrido && proposta.regime === "SIMPLES_NACIONAL"
        ? await simularHibrido({ entrada, proposta, resultadoAtual: resultado, calcularRegular })
        : null;
    const impacto = calcularImpacto({ proposta, resultado, comparacao, ranking });
    const cls = classificar({ proposta, indice: i, hibrido, impacto, regra: entrada.regraClassificacao });
    const aviso = avisoSePossuiCredito(resultado.valores?.creditoRecuperavel.total);
    const temAviso = aviso !== null || hibrido?.avisoSituacaoFiscal != null;

    saida.push({
      ...resultado,
      comparacaoRegime: comparacao,
      simulacaoHibrida: hibrido,
      impacto,
      classificacao: cls.classificacao,
      ...(cls.motivo ? { classificacaoMotivo: cls.motivo } : {}),
      decisaoComprador: cls.decisao,
      avisoSituacaoFiscal: aviso,
      fundamentacaoCreditoCondicionado: temAviso ? fundamentacao : null,
      verificacaoFiscalComprador: ecoarVerificacao(proposta.verificacaoFiscalComprador),
    });
  }
  return saida;
}
