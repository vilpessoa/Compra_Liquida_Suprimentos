import type { FlagsCreditoClassificacao, FundamentacaoLegalOficial } from "@/lib/ports/reference-data";

export type RegimeTributario = "REGULAR" | "SIMPLES_NACIONAL";
export type StatusProposta = "OK" | "INDETERMINADO" | "COM_RESSALVA";

/** Marca explícita de valor não determinável pelas fontes oficiais (nunca assumir zero). */
export const INDETERMINADO = "INDETERMINADO" as const;
/** Valor monetário/percentual em texto decimal, ou a marca INDETERMINADO. */
export type ValorOuIndeterminado = string | typeof INDETERMINADO;

export type Criticidade = "ALTA" | "MEDIA" | "BAIXA";
export type DecisaoComprador = "NEGOCIAR" | "APOIAR" | "MONITORAR" | "SUBSTITUIR";
export type ClasseSugerida = "NEGOCIAR" | "APOIAR" | "MONITORAR";

/** Verificação de situação fiscal feita FORA do portal pelo comprador; apenas ecoada (não altera nenhum cálculo). */
export interface VerificacaoFiscalComprador {
  fonte: string;
  /** YYYY-MM-DD. */
  data: string;
}

/** Regra de classificação configurada pelo comprador na requisição (nenhum limite é embutido no portal). */
export interface RegraClassificacao {
  /**
   * Em pontos percentuais do custo líquido da melhor proposta do ranking (ex.: "1.5" = 1,5%): quanto o custo líquido da
   * proposta excede o da melhor. (Substitui `limiteDiferencaCreditoPercentual`, descontinuado: a API responde 422
   * REGRA_CAMPO_DESCONTINUADO se ele vier.)
   */
  limiteDiferencaCustoLiquidoPercentual?: string;
  /** R$ por ano (diferença de custo líquido vs. melhor proposta, projeção linear). */
  limiteImpactoAnual?: string;
  criticidadesQueExigemNegociacao?: Criticidade[];
}

/** Alíquota nominal informada pelo comprador (pontos percentuais, texto decimal) com a citação do ato legal (ADR-005). */
export interface AliquotaNominalInformada {
  valor: string;
  citacao: string;
}

export interface AliquotasNominaisInformadas {
  cbs?: AliquotaNominalInformada;
  ibsUf?: AliquotaNominalInformada;
  ibsMun?: AliquotaNominalInformada;
  /** Imposto Seletivo ad valorem (% sobre a base). */
  isAdValorem?: AliquotaNominalInformada;
  /** Imposto Seletivo ad rem (R$ por unidade de medida do IS). */
  isAdRem?: AliquotaNominalInformada;
}

export interface ImpostoSeletivoItem {
  cst: string;
  cClassTribIS: string;
  /** Base de cálculo do IS (13v2), informada pelo comprador. */
  baseCalculo: string;
  quantidade?: string;
  unidade?: string;
  impostoInformado?: string;
}

export interface ItemProposta {
  ncm?: string;
  nbs?: string;
  /** CST e cClassTrib escolhidos pelo comprador entre as opções oficiais (ReferenceDataPort.classificacoesPorNcmNbs). */
  cst: string;
  cClassTrib: string;
  descricao: string;
  quantidade: string;
  unidade: string;
  /** Valor UNITÁRIO SEM CBS/IBS. Não há gross-up. */
  valorOperacao: string;
  impostoSeletivo?: ImpostoSeletivoItem;
  /** Só para cClassTrib que exige o grupo de tributação regular (suspensão/desoneração). */
  tributacaoRegular?: { cst: string; cClassTrib: string };
  /** Código de atividade do Simples Nacional do fornecedor (exigido pelo motor do Simples; ver ADR-005). */
  cAtivSN?: string;
}

export interface AliquotasEfetivasSimplesDeclaradas {
  /** Pontos percentuais, texto decimal. */
  cbs: string;
  ibs: string;
  /** Referência da declaração do fornecedor (ex.: "PGDAS-D 10/2026, recibo ..."). Obrigatória. */
  referencia: string;
}

export interface PropostaEqualizador {
  fornecedor: string;
  cnpj?: string;
  uf: string;
  regime: RegimeTributario;
  aliquotasEfetivasSimples?: AliquotasEfetivasSimplesDeclaradas;
  itens: ItemProposta[];
  /** Só fornecedor do Simples: simula o cenário "Simples híbrido" (IBS/CBS destacados pelo regime regular, por fora). */
  simularHibrido?: boolean;
  /**
   * Valor UNITÁRIO (sem CBS/IBS) renegociado por item, na mesma ordem de `itens`; `null` mantém o valor proposto.
   * Só com `simularHibrido`. O portal nunca estima preço.
   */
  precoRenegociadoHibrido?: Array<string | null>;
  /** R$ por ano, na mesma base do valor da operação da cotação (sem CBS/IBS). Habilita a projeção linear. */
  volumeAnualEstimado?: string;
  criticidade?: Criticidade;
  /** Decisão do comprador (confirma ou troca a sugestão). SUBSTITUIR só existe por decisão do comprador. */
  decisaoComprador?: DecisaoComprador;
  /** Obrigatória quando a decisão difere da sugestão (ou não há sugestão) ou é SUBSTITUIR. */
  justificativaDecisao?: string;
  verificacaoFiscalComprador?: VerificacaoFiscalComprador;
}

export interface EntradaEqualizador {
  /** YYYY-MM-DD. */
  dataFatoGerador: string;
  compradorRegime: RegimeTributario;
  compradorUf: string;
  /** Destino da operação = local de incidência do IBS. */
  compradorMunicipioIbge: number;
  /** Declaração do comprador: aquisição para uso/consumo pessoal (não gera crédito). */
  finalidadeUsoConsumoPessoal: boolean;
  aliquotasNominaisInformadas?: AliquotasNominaisInformadas;
  /** Regra de classificação (Negociar/Apoiar/Monitorar). Sem regra (ou sem nenhum critério) não há classificação. */
  regraClassificacao?: RegraClassificacao;
  propostas: PropostaEqualizador[];
}

export interface MotivoIndeterminado {
  codigo: string;
  mensagem: string;
  acao?: string;
  /** Número do item (1-based) quando a causa é de um item. */
  item?: number;
}

export interface CreditoTributo {
  /** Valor recuperável (2 casas). "0.00" quando não há crédito. */
  valor: string;
  /** Crédito sujeito a condição (diferimento/pendente-suspenso): pode não se realizar na data. */
  condicionado: boolean;
  motivo: string;
}

export interface ValoresTributos {
  cbs: string;
  /** `null` quando o motor não discrimina (fornecedor do Simples: só o IBS total). */
  ibsUf: string | null;
  ibsMun: string | null;
  ibsTotal: string;
  is: string;
}

export interface CreditosItem {
  cbs: CreditoTributo;
  ibsUf: CreditoTributo;
  ibsMun: CreditoTributo;
  /** Só fornecedor do Simples (IBS não discriminado em UF/Município). */
  ibsTotalSimples?: CreditoTributo;
}

export interface ItemResultado {
  numero: number;
  descricao: string;
  ncm?: string;
  nbs?: string;
  quantidade: string;
  unidade: string;
  valorUnitario: string;
  /** Valor da operação do item (SEM CBS/IBS) = round2(quantidade × valorUnitario). */
  valorOperacao: string;
  /** Preenchido quando quantidade × valor unitário tinha mais de 2 casas (arredondamento HALF_EVEN do valor fiscal). */
  arredondamentoValorOperacao: { exato: string; aplicado: string } | null;
  cst: string;
  cClassTrib: string;
  /** Estado do item devolvido pelo motor (CALCULADO, CALCULO_SIMULADO, NAO_IMPLEMENTADO, ...). */
  estadoMotor: string | null;
  tributos: ValoresTributos | null;
  /** Valor diferido (vDif) por tributo, quando há diferimento: cobrado em operação posterior, fora do desembolso/crédito desta. */
  diferimento: { cbs: string; ibsUf: string; ibsMun: string } | null;
  creditos: CreditosItem | null;
  memoriaCalculo: { cbs?: string; ibsUf?: string; ibsMun?: string; ibs?: string; is?: string };
  flagsCredito: FlagsCreditoClassificacao | null;
  fundamentacaoLegal: FundamentacaoLegalOficial[];
  indeterminacoes: MotivoIndeterminado[];
}

export interface ValoresProposta {
  valorOperacao: string;
  cbs: string;
  ibsUf: string | null;
  ibsMun: string | null;
  ibsTotal: string;
  is: string;
  /** `false` para fornecedor do Simples: CBS/IBS são recolhidos por ele no DAS e não se somam ao preço. */
  tributosSomadosAoPreco: boolean;
  totalDesembolsado: string;
  creditoRecuperavel: { cbs: string; ibsUf: string | null; ibsMun: string | null; ibsTotal: string; is: string; total: string };
  /** Parcela do crédito recuperável (já incluída no total) que é condicionada. */
  creditoCondicionado: string;
  custoLiquido: string;
}

export interface ProvenienciaProposta {
  /** Adapter do motor que calculou (ex.: "local-rtc", "rfb-http", "local" no Simples). */
  adapter: string;
  versaoBase: string | null;
  versaoMotor: string | null;
  /** "base oficial RFB" ou "informada pelo usuário: <citação>". */
  origemAliquotas: string;
  fonteReferencia: string;
}

/**
 * Diferença de crédito por regime: o crédito que o comprador teria se ESTE fornecedor apurasse IBS/CBS no regime
 * regular, menos o crédito obtido com a proposta como está. Só para fornecedor do Simples Nacional.
 */
export interface ComparacaoRegime {
  status: "OK" | "INDETERMINADO";
  rotulo: "Diferença de crédito por regime";
  descricao: string;
  /** Crédito da proposta como recebida (fornecedor do Simples). */
  creditoObtido: ValorOuIndeterminado;
  /** Crédito calculado pelo TaxEnginePort (regime regular) com a mesma operação e a mesma regra de crédito. */
  creditoRegimeRegular: ValorOuIndeterminado;
  /** creditoRegimeRegular − creditoObtido (positivo = o comprador deixa de ter esse crédito por o fornecedor ser do Simples). */
  diferencaCredito: ValorOuIndeterminado;
  /** diferencaCredito ÷ valor da operação × 100 (pontos percentuais, 4 casas, HALF_EVEN). */
  diferencaPercentualSobreValor: ValorOuIndeterminado;
  /** Valor da operação (sem CBS/IBS) usado como base do percentual. */
  valorOperacaoBase: string;
  /** Origem das alíquotas usadas no cálculo do regime regular. */
  origemAliquotasRegimeRegular: string;
  /** Sempre presente: a diferença de crédito não é economia (CBS/IBS do regime regular vão por fora do preço). */
  observacao: string;
  /** Custo líquido da proposta como está (quando determinável). */
  custoLiquidoAtual?: string;
  /** Custo líquido do cálculo regular com o MESMO valor da operação (quando determinável), para comparar com o atual. */
  custoLiquidoRegimeRegularMesmoValor?: string;
  motivo?: string;
  acao?: string;
}

export interface SimulacaoHibridaCenarioAtual {
  creditoRecuperavel: ValorOuIndeterminado;
  custoLiquido: ValorOuIndeterminado;
}

/**
 * Simples híbrido: o fornecedor opta pelo regime regular do IBS/CBS (regime de apuração SOMENTE_RECEITA da tabela
 * oficial) e destaca CBS/IBS na nota, POR FORA do preço, calculados pelo motor do regime regular.
 */
export interface SimulacaoHibrida {
  status: "OK" | "INDETERMINADO";
  indeterminacoes: MotivoIndeterminado[];
  /** Linha oficial (lida do snapshot) que sustenta o cálculo pelo regime regular; `null` se não localizada. */
  enquadramentoOficial: EnquadramentoHibridoOficial | null;
  /** Rótulo obrigatório do preço do cenário. */
  rotuloPreco: string;
  precoRenegociadoInformado: boolean;
  /** Preenchidos só quando status OK. */
  valorOperacao: string | null;
  tributosDestacados: { cbs: string; ibsUf: string | null; ibsMun: string | null; ibsTotal: string; is: string; total: string } | null;
  totalDesembolsado: string | null;
  creditoRecuperavel: string | null;
  creditoCondicionado: string | null;
  custoLiquido: string | null;
  cenarioAtual: SimulacaoHibridaCenarioAtual;
  /** creditoRecuperavel (híbrido) − creditoRecuperavel (atual). */
  ganhoCredito: ValorOuIndeterminado;
  /** custoLiquido (híbrido) − custoLiquido (atual); negativo = o híbrido reduz o custo líquido do comprador. */
  deltaCustoLiquido: ValorOuIndeterminado;
  /**
   * Valor da operação (total) no híbrido que igualaria o custo líquido atual: custoLiquidoAtual × (valorOperacaoHibrido ÷
   * custoLiquidoHibrido), só com saídas do motor. Aproximação linear; INDETERMINADO se algum termo for indeterminado ou zero.
   */
  valorOperacaoEquilibrio: ValorOuIndeterminado;
  rotuloValorOperacaoEquilibrio: string;
  /** Preenchido quando o regime do comprador não toma crédito (Simples ou uso/consumo pessoal). */
  compradorSemCredito: { codigo: string; mensagem: string } | null;
  impactoFornecedor: "NAO_DETERMINAVEL";
  mensagemImpactoFornecedor: string;
  ressalvas: string[];
  avisos: string[];
  avisoSituacaoFiscal: string | null;
}

export interface EnquadramentoHibridoOficial {
  fonte: string;
  regimeApuracao: { id: number; codigo: string; descricao: string; calculaTributos: boolean };
  /** Combinações de campos do documento (vocabulário CRT / NFS-e) que levam a este regime, lidas do snapshot. */
  enquadramentos: Array<{ vocabulario: string; crt: number | null; tpRegimeIBSCBS: number | null; opSimpNac: number | null; regApIBSCBSSN: number | null }>;
  vigenteNaData: boolean;
  inicioVigencia: string | null;
  referenciaJava: string;
}

/** Diferença de custo líquido da proposta em relação à melhor do ranking (gatilho de NEGOCIAR; a melhor tem 0). */
export interface DiferencaCustoLiquidoVsMelhor {
  /** NAO_AVALIADO: sem ranking comparável ou proposta fora dele (ver `motivo`). */
  status: "OK" | "NAO_AVALIADO";
  motivo?: string;
  /** Índice (na requisição) e nome da melhor proposta do ranking (a primeira, se houver empate). */
  melhor: { indice: number; fornecedor: string; custoLiquido: string } | null;
  custoLiquidoProposta: string | null;
  /** R$: custo líquido da proposta − custo líquido da melhor (≥ 0). */
  diferenca: string | null;
  /** % sobre o custo líquido da melhor (4 casas). `null` com `motivoPercentual` se a base for zero. */
  percentual: string | null;
  motivoPercentual?: string;
  /** Só com volume anual informado. */
  projecaoAnual: { rotulo: "projeção linear a partir desta cotação"; diferencaAnual: ValorOuIndeterminado } | null;
}

export interface MetricasImpacto {
  status: "OK" | "INDETERMINADO";
  motivo?: string;
  criticidade: Criticidade | null;
  /** Crédito total recuperável da cotação (desta proposta). */
  creditoRecuperavelCotacao: ValorOuIndeterminado;
  /** INFORMATIVA (não é critério de classificação). `null` = não se aplica (fornecedor do regime regular). */
  diferencaCreditoRegime: ValorOuIndeterminado | null;
  diferencaCustoLiquidoVsMelhor: DiferencaCustoLiquidoVsMelhor;
  volumeAnualEstimado: string | null;
  /** volumeAnual ÷ valor total da operação da cotação (8 casas, só exibição; a projeção usa a razão exata). */
  fatorProjecao: ValorOuIndeterminado | null;
  projecaoAnual: {
    rotulo: "projeção linear a partir desta cotação";
    creditoRecuperavelAnual: ValorOuIndeterminado;
    diferencaCreditoRegimeAnual: ValorOuIndeterminado | null;
  } | null;
}

export interface RegraClassificacaoAplicada {
  limiteDiferencaCustoLiquidoPercentual: string | null;
  limiteImpactoAnual: string | null;
  criticidadesQueExigemNegociacao: Criticidade[];
}

export interface Classificacao {
  /** SUBSTITUIR nunca é sugerido: é julgamento do comprador (ver `substituirRequerConfirmacao`). */
  sugerida: ClasseSugerida | null;
  motivoSemSugestao?: string;
  /** Cada critério avaliado, com valores e limites. */
  justificativa: string[];
  regraAplicada: RegraClassificacaoAplicada;
  substituirRequerConfirmacao: true;
  decisaoComprador?: DecisaoComprador;
  justificativaDecisao?: string;
}

export interface FundamentacaoCitada {
  /** FDLG_ID da tabela oficial FUNDAMENTACAO_LEGAL. */
  id: number;
  textoCurto: string | null;
  texto: string;
  referenciaNormativa: string | null;
  observacao: string;
}

export interface ResultadoProposta {
  indice: number;
  fornecedor: string;
  cnpj?: string;
  uf: string;
  regime: RegimeTributario;
  status: StatusProposta;
  indeterminacoes: MotivoIndeterminado[];
  ressalvas: string[];
  avisos: string[];
  valores: ValoresProposta | null;
  itens: ItemResultado[];
  proveniencia: ProvenienciaProposta;
  /** Fase 2 (WP10). Sempre preenchidos por `equalizar()`; opcionais no tipo por retrocompatibilidade. */
  comparacaoRegime?: ComparacaoRegime | null;
  simulacaoHibrida?: SimulacaoHibrida | null;
  impacto?: MetricasImpacto;
  classificacao?: Classificacao | null;
  /** Motivo de `classificacao` ser null (ex.: "regra não configurada"). */
  classificacaoMotivo?: string;
  /** Decisão do comprador ecoada (existe mesmo sem regra configurada). */
  decisaoComprador?: { decisao: DecisaoComprador; justificativaDecisao: string | null; sugeridaNoMomento: ClasseSugerida | null } | null;
  /** Presente em toda proposta com crédito > 0. */
  avisoSituacaoFiscal?: string | null;
  /** Fundamentação oficial citada SOMENTE se existe literalmente na tabela oficial. */
  fundamentacaoCreditoCondicionado?: FundamentacaoCitada | null;
  verificacaoFiscalComprador?: (VerificacaoFiscalComprador & { rotulo: string }) | null;
}

export interface PosicaoRanking {
  posicao: number;
  indice: number;
  fornecedor: string;
  custoLiquido: string;
  /** custo líquido da pior proposta comparável − custo líquido desta. */
  savingVsPior: string;
  empate: boolean;
}

export type Ranking =
  | { disponivel: true; criterio: "MELHOR_OPCAO_FINANCEIRA"; posicoes: PosicaoRanking[]; melhores: number[]; empateNoPrimeiro: boolean; savingMelhorVsPior: string; excluidas: Array<{ indice: number; motivo: string }> }
  | { disponivel: false; motivo: string; codigo: string };

export interface ResultadoEqualizador {
  dataFatoGerador: string;
  compradorRegime: RegimeTributario;
  compradorUf: string;
  compradorMunicipioIbge: number;
  compradorMunicipioNome: string;
  finalidadeUsoConsumoPessoal: boolean;
  propostas: ResultadoProposta[];
  ranking: Ranking;
}

export class ErroEntrada extends Error {
  constructor(
    readonly codigo: string,
    mensagem: string,
    readonly campo?: string,
  ) {
    super(mensagem);
    this.name = "ErroEntrada";
  }
}
