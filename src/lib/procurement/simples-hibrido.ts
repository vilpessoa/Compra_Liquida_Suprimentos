/**
 * Cenário "Simples híbrido" (item 02 do plano, Fase 2).
 *
 * ACHADO (verificado no Java oficial, ReceitaFederal/calculadora-rtc-simples-nacional @ a926d5a, scripts/rfb-sources.lock,
 * e na tabela oficial do snapshot): o fornecedor do Simples que opta pelo regime REGULAR do IBS/CBS cai no regime de
 * apuração `SOMENTE_RECEITA`, que NÃO calcula tributos no motor do Simples:
 *   - enumeration/CodigoRegimeApuracaoSimplesEnum.java:28-32 — SOMENTE_RECEITA: "Optou pelo regime regular do IBS e da CBS:
 *     só a receita bruta, sem cálculo de tributos (CRT 1 ou 2 + tpRegimeIBSCBS 1; NFS-e 3+3 e 4+3)";
 *   - service/SimplesNacionalCalculoService.java:170-178 — `getCalculaTributos() == false` => item NAO_CALCULADO, motivo
 *     REGIME_SOMENTE_RECEITA, "o evento leva só a receita bruta" (o regime tem precedência);
 *   - service/ProcessadorItemSimples.java:294-295 — nem cAtivSN nem alíquotas são exigidos nesse regime;
 *   - service/CalculoSimplesUnificadoService.java:70-72 — "no SOMENTE_RECEITA a fonte [de alíquotas] não é consultada";
 *   - model/output/OperacaoSimplesDomain.java:55-57 — SOMENTE_RECEITA: "optante pelo regime regular do IBS e da CBS: os
 *     itens saem NAO_CALCULADO, só com a receita bruta";
 *   - enumeration/RegimeCalculoSimplesEnum.java:17-19 — o endpoint CLÁSSICO rejeita tpRegimeIBSCBS=1 (o regime regular
 *     não é calculado por ele); e :28-31 — para CRT=2 "o IBS desse contribuinte é declarado pelo emitente no gIBSCBS da
 *     nota (regime regular), fora deste endpoint".
 * Logo, no híbrido o fornecedor DESTACA CBS/IBS pelo regime regular (por fora do preço) e quem calcula é o motor do REGIME
 * REGULAR — aqui, o TaxEnginePort. Os códigos (RASN_ID, RASN_CD, enquadramentos e vigência) NÃO são digitados: são lidos
 * do snapshot (src/data/rtc/simples-nacional.json: REGIME_APURACAO_SIMPLES_NACIONAL, onde RASN_IN_CALCULA_TRIBUTOS = 0,
 * e ENQUADRAMENTO_REGIME_SIMPLES_NACIONAL, linhas que apontam para ele).
 *
 * O que é calculado (nada é estimado):
 *   - valor da operação = preço renegociado informado pelo comprador (por item) ou, se ausente, o MESMO valor proposto
 *     (rótulo obrigatório); tributos destacados, desembolso (valor + tributos), crédito (regra de credito.ts, via o mesmo
 *     `calcularProposta`) e custo líquido; ganho de crédito e Δ custo líquido contra o cenário atual da proposta;
 *   - impacto no fornecedor (DAS × regime regular): NAO_DETERMINAVEL, exige dados do fornecedor.
 * Fato gerador anterior ao início de vigência do enquadramento oficial => INDETERMINADO (o regime não existe na data).
 */
import simplesNacional from "@/data/rtc/simples-nacional.json";
import { Dc, moeda } from "./decimal";
import { motivoSemCredito } from "./credito";
import { avisoSePossuiCredito } from "./situacao-fiscal";
import {
  INDETERMINADO,
  type EnquadramentoHibridoOficial,
  type EntradaEqualizador,
  type MotivoIndeterminado,
  type PropostaEqualizador,
  type ResultadoProposta,
  type SimulacaoHibrida,
  type ValorOuIndeterminado,
} from "./tipos";

export const ROTULO_PRECO_MESMO_VALOR = "mesmo valor da operação proposto — ajuste se o fornecedor renegociar";
export const ROTULO_PRECO_RENEGOCIADO = "preço renegociado informado pelo comprador (valor unitário por item); itens sem preço renegociado mantêm o valor proposto";
export const ROTULO_EQUILIBRIO = "aproximação linear — confirme informando esse preço renegociado (o portal recalcula com o motor oficial)";
export const MSG_IMPACTO_FORNECEDOR = "Impacto no custo do fornecedor (DAS × regime regular) exige dados do fornecedor — avaliar com ele";

const FONTE_SNAPSHOT =
  "src/data/rtc/simples-nacional.json — REGIME_APURACAO_SIMPLES_NACIONAL (RASN_IN_CALCULA_TRIBUTOS = 0) e ENQUADRAMENTO_REGIME_SIMPLES_NACIONAL";
const REFERENCIA_JAVA =
  "ReceitaFederal/calculadora-rtc-simples-nacional@a926d5a: CodigoRegimeApuracaoSimplesEnum.java:28-32; SimplesNacionalCalculoService.java:170-178; ProcessadorItemSimples.java:294-295; CalculoSimplesUnificadoService.java:70-72";

type Linha = Record<string, unknown>;
interface Tabelas {
  REGIME_APURACAO_SIMPLES_NACIONAL: { rows: Linha[] };
  ENQUADRAMENTO_REGIME_SIMPLES_NACIONAL: { rows: Linha[] };
}
const tabelas = simplesNacional as unknown as Tabelas;

const num = (v: unknown): number | null => (v == null ? null : Number(v));
const vigenteEm = (data: string, ini: unknown, fim: unknown): boolean =>
  typeof ini === "string" && ini <= data && data <= (typeof fim === "string" ? fim : data);

/**
 * Localiza no snapshot o regime de apuração que não calcula tributos (o "regime regular do IBS/CBS" do Simples) e as
 * linhas de enquadramento que levam a ele. `null` se a tabela não tiver exatamente um regime assim.
 */
export function enquadramentoHibridoOficial(data: string): EnquadramentoHibridoOficial | null {
  const regimes = tabelas.REGIME_APURACAO_SIMPLES_NACIONAL.rows.filter((r) => num(r.RASN_IN_CALCULA_TRIBUTOS) === 0);
  if (regimes.length !== 1) return null;
  const regime = regimes[0];
  const linhas = tabelas.ENQUADRAMENTO_REGIME_SIMPLES_NACIONAL.rows.filter((r) => num(r.ERSN_RASN_ID) === num(regime.RASN_ID));
  if (linhas.length === 0) return null;
  const inicios = linhas.map((l) => l.ERSN_INICIO_VIGENCIA).filter((x): x is string => typeof x === "string").sort();
  const vigenteNaData =
    vigenteEm(data, regime.RASN_INICIO_VIGENCIA, regime.RASN_FIM_VIGENCIA) &&
    linhas.some((l) => vigenteEm(data, l.ERSN_INICIO_VIGENCIA, l.ERSN_FIM_VIGENCIA));
  return {
    fonte: FONTE_SNAPSHOT,
    regimeApuracao: {
      id: num(regime.RASN_ID)!,
      codigo: String(regime.RASN_CD),
      descricao: String(regime.RASN_DESCRICAO),
      calculaTributos: false,
    },
    enquadramentos: linhas.map((l) => ({
      vocabulario: String(l.ERSN_VOCABULARIO_REGIME),
      crt: num(l.ERSN_CRT),
      tpRegimeIBSCBS: num(l.ERSN_TPREGIMEIBSCBS),
      opSimpNac: num(l.ERSN_OPSIMPNAC),
      regApIBSCBSSN: num(l.ERSN_REGAPIBSCBSSN),
    })),
    vigenteNaData,
    inicioVigencia: inicios[0] ?? null,
    referenciaJava: REFERENCIA_JAVA,
  };
}

const semGanho = { ganhoCredito: INDETERMINADO, deltaCustoLiquido: INDETERMINADO } as const;

export async function simularHibrido(args: {
  entrada: EntradaEqualizador;
  proposta: PropostaEqualizador;
  /** Resultado do Equalizador para a proposta como recebida (cenário atual, fornecedor do Simples). */
  resultadoAtual: ResultadoProposta;
  /** Calcula pelo regime regular (TaxEnginePort); sem argumento = mesmo preço proposto (memoizado pelo chamador). */
  calcularRegular: (precosRenegociados?: Array<string | null>) => Promise<ResultadoProposta>;
}): Promise<SimulacaoHibrida> {
  const { entrada, proposta, resultadoAtual } = args;
  const precos = proposta.precoRenegociadoHibrido;
  const renegociado = !!precos && precos.some((p) => p !== null && p !== undefined);
  const sem = motivoSemCredito({ compradorRegime: entrada.compradorRegime, usoConsumoPessoal: entrada.finalidadeUsoConsumoPessoal });
  const enq = enquadramentoHibridoOficial(entrada.dataFatoGerador);

  const baseSaida = {
    enquadramentoOficial: enq,
    rotuloPreco: renegociado ? ROTULO_PRECO_RENEGOCIADO : ROTULO_PRECO_MESMO_VALOR,
    precoRenegociadoInformado: renegociado,
    compradorSemCredito: sem ? { codigo: sem.codigo, mensagem: sem.mensagem } : null,
    impactoFornecedor: "NAO_DETERMINAVEL" as const,
    mensagemImpactoFornecedor: MSG_IMPACTO_FORNECEDOR,
  };
  const indet = (indeterminacoes: MotivoIndeterminado[], atual: SimulacaoHibrida["cenarioAtual"]): SimulacaoHibrida => ({
    status: "INDETERMINADO",
    indeterminacoes,
    ...baseSaida,
    valorOperacao: null,
    tributosDestacados: null,
    totalDesembolsado: null,
    creditoRecuperavel: null,
    creditoCondicionado: null,
    custoLiquido: null,
    cenarioAtual: atual,
    ...semGanho,
    valorOperacaoEquilibrio: INDETERMINADO,
    rotuloValorOperacaoEquilibrio: ROTULO_EQUILIBRIO,
    ressalvas: [],
    avisos: [],
    avisoSituacaoFiscal: null,
  });

  // Cenário atual: crédito do comprador sem direito a crédito é 0 por regra (credito.ts); senão, o do motor do Simples.
  const atualCredito: ValorOuIndeterminado = sem ? "0.00" : resultadoAtual.valores ? resultadoAtual.valores.creditoRecuperavel.total : INDETERMINADO;
  const atualCusto: ValorOuIndeterminado = resultadoAtual.valores ? resultadoAtual.valores.custoLiquido : INDETERMINADO;
  const atual = { creditoRecuperavel: atualCredito, custoLiquido: atualCusto };

  if (!enq) {
    return indet(
      [
        {
          codigo: "ENQUADRAMENTO_HIBRIDO_NAO_LOCALIZADO",
          mensagem: "Não foi possível localizar, na tabela oficial de enquadramento do Simples, o regime que apura IBS/CBS pelo regime regular.",
          acao: "Verificar a integridade do snapshot oficial (src/data/rtc/simples-nacional.json).",
        },
      ],
      atual,
    );
  }
  if (!enq.vigenteNaData) {
    return indet(
      [
        {
          codigo: "REGIME_HIBRIDO_NAO_VIGENTE_NA_DATA",
          mensagem: `O enquadramento oficial do regime ${enq.regimeApuracao.codigo} só vigora a partir de ${enq.inicioVigencia ?? "(vigência não informada)"}; o fato gerador (${entrada.dataFatoGerador}) é anterior: o cenário híbrido não existe na data.`,
          acao: "Simular o híbrido apenas para fato gerador dentro da vigência oficial do enquadramento.",
        },
      ],
      atual,
    );
  }

  const regular = await args.calcularRegular(renegociado ? precos : undefined);
  if (!regular.valores) {
    return indet(
      [
        {
          codigo: "HIBRIDO_REGIME_REGULAR_INDETERMINADO",
          mensagem: `O cálculo pelo regime regular não é determinável: ${regular.indeterminacoes.map((m) => m.mensagem).join(" | ") || "motivo não informado"}`,
          acao: regular.indeterminacoes.find((m) => m.acao)?.acao,
        },
      ],
      atual,
    );
  }
  const v = regular.valores;
  const tributosTotal = new Dc(v.cbs).plus(v.ibsTotal).plus(v.is);
  const ganho: ValorOuIndeterminado = atualCredito === INDETERMINADO ? INDETERMINADO : moeda(new Dc(v.creditoRecuperavel.total).minus(atualCredito));
  const delta: ValorOuIndeterminado = atualCusto === INDETERMINADO ? INDETERMINADO : moeda(new Dc(v.custoLiquido).minus(atualCusto));
  // Equilíbrio (aproximação): custoLiquidoAtual × (valorOperacaoHibrido ÷ custoLiquidoHibrido). Premissa: o custo líquido do
  // híbrido é proporcional ao valor da operação (alíquotas constantes). Só usa saídas do motor; o arredondamento por tributo
  // pode gerar diferença de centavos. Qualquer termo indeterminado ou zero => INDETERMINADO.
  const vOpH = new Dc(v.valorOperacao);
  const custoH = new Dc(v.custoLiquido);
  const equilibrio: ValorOuIndeterminado =
    atualCusto === INDETERMINADO || new Dc(atualCusto).lte(0) || vOpH.lte(0) || custoH.lte(0)
      ? INDETERMINADO
      : moeda(new Dc(atualCusto).mul(vOpH).div(custoH));
  const avisos = [...regular.avisos];
  if (sem) avisos.push(`${sem.mensagem} O cenário híbrido não gera crédito para este comprador.`);
  return {
    status: "OK",
    indeterminacoes: [],
    ...baseSaida,
    valorOperacao: v.valorOperacao,
    tributosDestacados: { cbs: v.cbs, ibsUf: v.ibsUf, ibsMun: v.ibsMun, ibsTotal: v.ibsTotal, is: v.is, total: moeda(tributosTotal) },
    totalDesembolsado: v.totalDesembolsado,
    creditoRecuperavel: v.creditoRecuperavel.total,
    creditoCondicionado: v.creditoCondicionado,
    custoLiquido: v.custoLiquido,
    cenarioAtual: atual,
    ganhoCredito: ganho,
    deltaCustoLiquido: delta,
    valorOperacaoEquilibrio: equilibrio,
    rotuloValorOperacaoEquilibrio: ROTULO_EQUILIBRIO,
    ressalvas: [...regular.ressalvas],
    avisos,
    avisoSituacaoFiscal: avisoSePossuiCredito(v.creditoRecuperavel.total),
  };
}
