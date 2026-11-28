import type { FlagsCreditoClassificacao, FundamentacaoLegalOficial } from "@/lib/ports/reference-data";

export type RegimeTributario = "REGULAR" | "SIMPLES_NACIONAL";
export type StatusProposta = "OK" | "INDETERMINADO" | "COM_RESSALVA";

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
