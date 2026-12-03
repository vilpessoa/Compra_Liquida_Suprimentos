/**
 * Equalizador de propostas: monta a operação OFICIAL, chama os motores via PORTS (TaxEnginePort/SimplesEnginePort),
 * aplica a regra de crédito (credito.ts) e ranqueia (ranking.ts). Nada é presumido: o que não se determina pelas fontes
 * oficiais vira INDETERMINADO (com motivo e ação) e bloqueia a decisão correspondente.
 *
 * Decisões de modelagem (documentadas para revisão):
 *  - Documento fiscal: NCM => NF-e (tpDoc 55); NBS => NFS-e (tpDoc 91) — os mesmos usados no vínculo oficial NCM/NBS↔cClassTrib
 *    (SnapshotReferenceData). Propostas com NCM e NBS geram uma operação por tpDoc.
 *  - IBS tem incidência no DESTINO: município/UF do comprador (`municipio`/`uf` da operação oficial); a UF do fornecedor
 *    não entra no cálculo (só é eco/identificação).
 *  - Base do item = round2(quantidade × valor unitário) (valor fiscal HALF_EVEN; o motor exige ≤ 2 casas); o arredondamento,
 *    quando houver, é exposto em `arredondamentoValorOperacao`.
 *  - `dhFatoGerador` da operação = data informada às 00:00:00-03:00 (o motor usa só a parte de data).
 *  - REGULAR: total desembolsado = valor da operação + CBS + IBS UF + IBS Mun + IS (o valor informado é SEM tributos).
 *  - SIMPLES_NACIONAL (fornecedor): CBS/IBS do motor Simples são recolhidos pelo fornecedor (DAS) e NÃO se somam ao preço:
 *    desembolso = valor da operação. Contrato "clássico" do motor Simples (alíquotas efetivas informadas por item), CRT=1.
 *    IS de fornecedor do Simples => INDETERMINADO (o motor Simples não calcula IS).
 *  - Data ≥ 2027 (regime REGULAR) sem alíquotas nominais com citação => INDETERMINADO (ADR-005); 2026 com alíquotas informadas
 *    => erro de entrada (o motor oficial proíbe: REG-036).
 */
import type { SimplesEnginePort } from "@/lib/ports/simples-engine";
import type { TaxEnginePort } from "@/lib/ports/tax-engine";
import type { ClassificacaoTributaria, ReferenceDataPort } from "@/lib/ports/reference-data";
import type {
  ItemOperacaoInput,
  ObservabilidadeItemDomain,
  ObservabilidadeROCDomain,
  OperacaoInput,
  ProblemDetailBody,
} from "@/lib/ports/rtc-dto";
import type {
  ObservabilidadeSimplesDomain,
  OperacaoSimplesInput,
  ProblemDetail,
} from "@/lib/ports/simples-engine";
import { Dc, ZERO, arredondarValorFiscal, casasDecimais, moeda, paraDecimal } from "./decimal";
import { RESSALVA_CREDITO_PRESUMIDO, creditoDoTributo, motivoSemCredito } from "./credito";
import { analisarFornecedores, validarEntradaAnalise } from "./analise-fornecedor";
import { dataValida } from "./datas";
import { construirRanking } from "./ranking";
import {
  ErroEntrada,
  type AliquotasNominaisInformadas,
  type CreditoTributo,
  type CreditosItem,
  type EntradaEqualizador,
  type ItemProposta,
  type ItemResultado,
  type MotivoIndeterminado,
  type PropostaEqualizador,
  type ProvenienciaProposta,
  type ResultadoEqualizador,
  type ResultadoProposta,
  type ValoresProposta,
  type ValoresTributos,
} from "./tipos";

export interface DepsEqualizador {
  taxEngine: TaxEnginePort;
  simplesEngine: SimplesEnginePort;
  referenceData: ReferenceDataPort;
}

export const TP_DOC_NFE = 55;
export const TP_DOC_NFSE = 91;
const ORIGEM_BASE_OFICIAL = "base oficial RFB";

// ───────────────────────────── validação da entrada ─────────────────────────────

const RE_ALIQUOTA = /^\d{1,3}(\.\d{1,4})?$/;

function validarAliquotasNominais(n: AliquotasNominaisInformadas | undefined, ano: number): void {
  if (!n) return;
  const chaves = ["cbs", "ibsUf", "ibsMun", "isAdValorem", "isAdRem"] as const;
  const informadas = chaves.filter((k) => n[k] !== undefined);
  if (informadas.length > 0 && ano <= 2026) {
    throw new ErroEntrada(
      "ALIQUOTAS_NOMINAIS_NAO_ADMITIDAS_2026",
      "Para fato gerador em 2026 o cálculo usa somente as alíquotas da base oficial: não informe alíquotas nominais (o motor oficial as recusa, REG-036).",
      "aliquotasNominaisInformadas",
    );
  }
  for (const k of informadas) {
    const a = n[k]!;
    if (typeof a.citacao !== "string" || a.citacao.trim().length < 5) {
      throw new ErroEntrada("CITACAO_OBRIGATORIA", `A alíquota ${k} exige a citação do ato legal de origem (mínimo de 5 caracteres).`, `aliquotasNominaisInformadas.${k}.citacao`);
    }
    const v = paraDecimal(String(a.valor));
    if (v === null || v.isNegative()) {
      throw new ErroEntrada("ALIQUOTA_INVALIDA", `Alíquota ${k} inválida: informe um número decimal não negativo em pontos percentuais.`, `aliquotasNominaisInformadas.${k}.valor`);
    }
    if (k !== "isAdRem") {
      if (!RE_ALIQUOTA.test(String(a.valor).trim()) || v.gt(100)) {
        throw new ErroEntrada("ALIQUOTA_INVALIDA", `Alíquota ${k} fora do domínio oficial (0 a 100, até 3 inteiros e 4 decimais).`, `aliquotasNominaisInformadas.${k}.valor`);
      }
    }
  }
}

interface ItemPreparado {
  src: ItemProposta;
  numero: number;
  quantidade: Dc;
  valorUnitario: Dc;
  base: Dc;
  arredondamento: { exato: string; aplicado: string } | null;
  tpDoc: number;
}

function prepararItem(src: ItemProposta, i: number, p: number): ItemPreparado {
  const campo = (c: string) => `propostas[${p}].itens[${i}].${c}`;
  const temNcm = !!src.ncm;
  const temNbs = !!src.nbs;
  if (temNcm === temNbs) {
    throw new ErroEntrada("NCM_NBS_EXCLUSIVOS", "Informe exatamente um entre NCM e NBS no item.", campo("ncm"));
  }
  if (temNcm && !/^\d{8}$/.test(src.ncm!)) throw new ErroEntrada("NCM_INVALIDO", "NCM deve ter 8 dígitos.", campo("ncm"));
  if (temNbs && !/^\d{9}$/.test(src.nbs!)) throw new ErroEntrada("NBS_INVALIDO", "NBS deve ter 9 dígitos.", campo("nbs"));
  if (!/^\d{3}$/.test(src.cst)) throw new ErroEntrada("CST_INVALIDO", "CST deve ter 3 dígitos.", campo("cst"));
  if (!/^\d{6}$/.test(src.cClassTrib)) throw new ErroEntrada("CCLASSTRIB_INVALIDO", "cClassTrib deve ter 6 dígitos.", campo("cClassTrib"));
  if (!src.unidade || src.unidade.trim() === "") throw new ErroEntrada("UNIDADE_OBRIGATORIA", "Unidade obrigatória.", campo("unidade"));
  const q = paraDecimal(src.quantidade);
  if (q === null || q.lte(0) || casasDecimais(q) > 4 || q.trunc().toString().length > 7) {
    throw new ErroEntrada("QUANTIDADE_INVALIDA", "Quantidade deve ser > 0, com até 7 inteiros e 4 decimais.", campo("quantidade"));
  }
  const u = paraDecimal(src.valorOperacao);
  if (u === null || u.isNegative()) {
    throw new ErroEntrada("VALOR_INVALIDO", "Valor unitário (sem CBS/IBS) deve ser um decimal não negativo.", campo("valorOperacao"));
  }
  const exato = q.mul(u);
  const base = arredondarValorFiscal(exato);
  if (base.trunc().toString().length > 13) {
    throw new ErroEntrada("VALOR_INVALIDO", "Valor da operação do item excede 13 dígitos inteiros.", campo("valorOperacao"));
  }
  return {
    src,
    numero: i + 1,
    quantidade: q,
    valorUnitario: u,
    base,
    arredondamento: exato.eq(base) ? null : { exato: exato.toFixed(), aplicado: moeda(base) },
    tpDoc: temNcm ? TP_DOC_NFE : TP_DOC_NFSE,
  };
}

// ───────────────────────────── helpers ─────────────────────────────

const nomeErro = (e: unknown): string => (e instanceof Error ? e.name : "Erro");

function eh(e: unknown, nome: string): boolean {
  return e instanceof Error && e.name === nome;
}

function resumoErrosMotor(body: unknown): string {
  const b = body as { detail?: string; errors?: Array<{ code?: string; detail?: string }> };
  const lista = (b.errors ?? []).map((x) => `${x.code ?? "?"}: ${x.detail ?? ""}`.trim());
  return [b.detail, ...lista].filter(Boolean).join(" | ") || "o motor recusou a operação";
}

function dec2(v: string | undefined | null): string | null {
  return v === undefined || v === null ? null : v;
}

function somar(vs: Array<string | null>): Dc {
  return vs.reduce<Dc>((a, v) => (v === null ? a : a.plus(v)), ZERO);
}

function itemBase(p: ItemPreparado, c: ClassificacaoTributaria | null): ItemResultado {
  return {
    numero: p.numero,
    descricao: p.src.descricao,
    ...(p.src.ncm ? { ncm: p.src.ncm } : { nbs: p.src.nbs }),
    quantidade: p.quantidade.toFixed(),
    unidade: p.src.unidade.trim(),
    valorUnitario: p.valorUnitario.toFixed(),
    valorOperacao: moeda(p.base),
    arredondamentoValorOperacao: p.arredondamento,
    cst: p.src.cst,
    cClassTrib: p.src.cClassTrib,
    estadoMotor: null,
    tributos: null,
    diferimento: null,
    creditos: null,
    memoriaCalculo: {},
    flagsCredito: c?.flagsCredito ?? null,
    fundamentacaoLegal: c?.fundamentacaoLegal ?? [],
    indeterminacoes: [],
  };
}

const semCreditoZero = (motivo: string): CreditoTributo => ({ valor: "0.00", condicionado: false, motivo });

// ───────────────────────────── regime REGULAR ─────────────────────────────

function origemAliquotasRegular(ano: number, n?: AliquotasNominaisInformadas): string {
  if (ano <= 2026) return ORIGEM_BASE_OFICIAL;
  const partes: string[] = [];
  const rot: Array<[keyof AliquotasNominaisInformadas, string]> = [
    ["cbs", "CBS"],
    ["ibsUf", "IBS UF"],
    ["ibsMun", "IBS Mun"],
    ["isAdValorem", "IS ad valorem"],
    ["isAdRem", "IS ad rem"],
  ];
  for (const [k, nome] of rot) if (n?.[k]) partes.push(`${nome}: ${n[k]!.citacao.trim()}`);
  return partes.length > 0 ? `informada pelo usuário: ${partes.join("; ")}` : "não determinada: alíquotas nominais não informadas";
}

function montarOperacaoRegular(
  itens: ItemPreparado[],
  tpDoc: number,
  entrada: EntradaEqualizador,
  indiceProposta: number,
  ano: number,
): OperacaoInput {
  const n = entrada.aliquotasNominaisInformadas;
  return {
    id: `equalizador-p${indiceProposta + 1}-d${tpDoc}`,
    versao: "1.0.0",
    dhFatoGerador: `${entrada.dataFatoGerador}T00:00:00-03:00`,
    municipio: entrada.compradorMunicipioIbge,
    uf: entrada.compradorUf,
    tpDoc,
    itens: itens.map((p): ItemOperacaoInput => {
      const is = p.src.impostoSeletivo;
      const item: ItemOperacaoInput = {
        numero: p.numero,
        ...(p.src.ncm ? { ncm: p.src.ncm } : { nbs: p.src.nbs }),
        cst: p.src.cst,
        cClassTrib: p.src.cClassTrib,
        baseCalculo: moeda(p.base),
        quantidade: p.quantidade.toFixed(),
        unidade: p.src.unidade.trim(),
      };
      if (is) {
        item.impostoSeletivo = {
          cst: is.cst,
          cClassTrib: is.cClassTribIS,
          baseCalculo: is.baseCalculo,
          ...(is.quantidade !== undefined ? { quantidade: is.quantidade } : {}),
          ...(is.unidade !== undefined ? { unidade: is.unidade } : {}),
          ...(is.impostoInformado !== undefined ? { impostoInformado: is.impostoInformado } : {}),
        };
      }
      if (p.src.tributacaoRegular) item.tributacaoRegular = { ...p.src.tributacaoRegular };
      if (ano >= 2027 && n) {
        item.aliquotasNominais = {
          cbs: n.cbs!.valor,
          ibsEstadual: n.ibsUf!.valor,
          ibsMunicipal: n.ibsMun!.valor,
          ...(is && (n.isAdValorem || n.isAdRem)
            ? {
                impostoSeletivo: {
                  ...(n.isAdValorem ? { adValorem: n.isAdValorem.valor } : {}),
                  ...(n.isAdRem ? { adRem: n.isAdRem.valor } : {}),
                },
              }
            : {}),
        };
      }
      return item;
    }),
  };
}

function valoresRegular(o: ObservabilidadeItemDomain): {
  v: ValoresTributos;
  difCbs: boolean;
  difUf: boolean;
  difMun: boolean;
  vDif: { cbs: string; ibsUf: string; ibsMun: string };
  suspenso: boolean;
  temGrupo: boolean;
  cbsPresente: boolean;
  ufPresente: boolean;
  munPresente: boolean;
} {
  const g = o.tribCalc?.IBSCBS.gIBSCBS;
  const cbs = dec2(g?.gCBS?.vCBS);
  const uf = dec2(g?.gIBSUF?.vIBSUF);
  const mun = dec2(g?.gIBSMun?.vIBSMun);
  const isv = o.tribCalc?.IS?.vIS ?? "0.00";
  const dif = (x?: { vDif?: string }) => !!x?.vDif && new Dc(x.vDif).gt(0);
  return {
    v: {
      cbs: cbs ?? "0.00",
      ibsUf: uf ?? "0.00",
      ibsMun: mun ?? "0.00",
      ibsTotal: moeda(somar([uf, mun])),
      is: isv,
    },
    difCbs: dif(g?.gCBS?.gDif),
    difUf: dif(g?.gIBSUF?.gDif),
    difMun: dif(g?.gIBSMun?.gDif),
    vDif: { cbs: g?.gCBS?.gDif?.vDif ?? "0.00", ibsUf: g?.gIBSUF?.gDif?.vDif ?? "0.00", ibsMun: g?.gIBSMun?.gDif?.vDif ?? "0.00" },
    suspenso: !!g?.gTribRegular,
    temGrupo: !!g,
    cbsPresente: cbs !== null,
    ufPresente: uf !== null,
    munPresente: mun !== null,
  };
}

async function calcularRegular(
  proposta: PropostaEqualizador,
  indice: number,
  itens: ItemPreparado[],
  classes: Array<ClassificacaoTributaria | null>,
  entrada: EntradaEqualizador,
  deps: DepsEqualizador,
  prov: ProvenienciaProposta,
  resultados: ItemResultado[],
): Promise<void> {
  const ano = Number(entrada.dataFatoGerador.slice(0, 4));
  const ctx = { compradorRegime: entrada.compradorRegime, usoConsumoPessoal: entrada.finalidadeUsoConsumoPessoal };
  const porDoc = new Map<number, ItemPreparado[]>();
  for (const p of itens) porDoc.set(p.tpDoc, [...(porDoc.get(p.tpDoc) ?? []), p]);

  for (const [tpDoc, grupo] of porDoc) {
    const op = montarOperacaoRegular(grupo, tpDoc, entrada, indice, ano);
    let resp;
    try {
      resp = await deps.taxEngine.calcularObservabilidade(op);
    } catch (e) {
      const m: MotivoIndeterminado = eh(e, "MotorLocalNaoValidadoError")
        ? {
            codigo: "MOTOR_LOCAL_NAO_VALIDADO",
            mensagem: "O motor local não garante fidelidade ao motor oficial para esta combinação; o valor não foi calculado.",
            acao: "Usar TAX_ENGINE=rfb-http (motor oficial) ou bloquear esta decisão.",
          }
        : {
            codigo: "MOTOR_INDISPONIVEL",
            mensagem: `Falha ao consultar o motor de cálculo (${nomeErro(e)}).`,
            acao: "Tentar novamente; se persistir, verificar a configuração do motor (TAX_ENGINE / RTC_API_URL).",
          };
      for (const p of grupo) resultados[p.numero - 1].indeterminacoes.push({ ...m, item: p.numero });
      continue;
    }
    prov.versaoBase = resp.headers["x-calc-db-version"] ?? prov.versaoBase;
    prov.versaoMotor = resp.headers["x-calc-app-version"] ?? prov.versaoMotor;
    if (resp.status !== 200) {
      const m: MotivoIndeterminado = {
        codigo: "MOTOR_REJEITOU_OPERACAO",
        mensagem: resumoErrosMotor(resp.body as ProblemDetailBody),
        acao: "Corrigir os dados informados (data, município, CST/cClassTrib, NCM/NBS) e recalcular.",
      };
      for (const p of grupo) resultados[p.numero - 1].indeterminacoes.push({ ...m, item: p.numero });
      continue;
    }
    const corpo = resp.body as ObservabilidadeROCDomain;
    for (const p of grupo) {
      const r = resultados[p.numero - 1];
      const o = corpo.objetos.find((x) => x.nObj === p.numero);
      if (!o) {
        r.indeterminacoes.push({ codigo: "ITEM_AUSENTE_NA_RESPOSTA", mensagem: "O motor não devolveu este item.", item: p.numero });
        continue;
      }
      r.estadoMotor = o.estadoItem;
      if (o.estadoItem !== "CALCULADO" && o.estadoItem !== "CALCULO_SIMULADO") {
        const det = (o.erros ?? []).map((e) => `${e.code}: ${e.detail}`).join(" | ");
        r.indeterminacoes.push({
          codigo: o.estadoItem === "NAO_IMPLEMENTADO" ? "CALCULO_NAO_IMPLEMENTADO_NO_MOTOR_OFICIAL" : `MOTOR_${o.estadoItem}`,
          mensagem: det || `Estado do item no motor: ${o.estadoItem}.`,
          acao:
            o.estadoItem === "NAO_IMPLEMENTADO"
              ? "Tratamento ainda não implementado pela RFB: escolher outra cClassTrib aplicável ou bloquear a decisão."
              : "Corrigir os dados do item conforme o erro do motor.",
          item: p.numero,
        });
        continue;
      }
      const flags = classes[p.numero - 1]!.flagsCredito;
      const vr = valoresRegular(o);
      r.tributos = vr.v;
      if (vr.difCbs || vr.difUf || vr.difMun) r.diferimento = vr.vDif;
      const memo = o.tribCalc?.IBSCBS.memoriaCalculo;
      r.memoriaCalculo = {
        ...(memo?.cbs ? { cbs: memo.cbs } : {}),
        ...(memo?.ibsUF ? { ibsUf: memo.ibsUF } : {}),
        ...(memo?.ibsMun ? { ibsMun: memo.ibsMun } : {}),
        ...(o.tribCalc?.IS?.memoriaCalculo ? { is: o.tribCalc.IS.memoriaCalculo } : {}),
      };
      const mk = (t: "CBS" | "IBS", val: string | null, dif: boolean, presente: boolean): CreditoTributo =>
        creditoDoTributo({ ctx, tributo: t, valorTributo: presente ? val : null, flags, diferido: dif, suspenso: vr.suspenso });
      const creditos: CreditosItem = {
        cbs: mk("CBS", vr.v.cbs, vr.difCbs, vr.cbsPresente),
        ibsUf: mk("IBS", vr.v.ibsUf, vr.difUf, vr.ufPresente),
        ibsMun: mk("IBS", vr.v.ibsMun, vr.difMun, vr.munPresente),
      };
      r.creditos = creditos;
    }
  }
}

// ───────────────────────────── fornecedor SIMPLES NACIONAL ─────────────────────────────

const RE_ALIQ_SIMPLES = /^\d{1,3}(\.\d{1,34})?$/;

const ACAO_CATIVSN = "Solicitar ao fornecedor o código de atividade do Simples Nacional (cAtivSN) da operação.";

async function calcularSimples(
  proposta: PropostaEqualizador,
  indice: number,
  itens: ItemPreparado[],
  classes: Array<ClassificacaoTributaria | null>,
  entrada: EntradaEqualizador,
  deps: DepsEqualizador,
  prov: ProvenienciaProposta,
  resultados: ItemResultado[],
  ressalvasExtras: string[],
): Promise<MotivoIndeterminado[]> {
  const globais: MotivoIndeterminado[] = [];
  const ef = proposta.aliquotasEfetivasSimples;
  if (!ef || !ef.referencia || ef.referencia.trim().length < 3) {
    globais.push({
      codigo: "CREDITO_NAO_DETERMINAVEL",
      mensagem:
        "Fornecedor do Simples Nacional sem as alíquotas efetivas de CBS e IBS declaradas (com a referência da declaração): o crédito do adquirente não pode ser determinado pela base oficial.",
      acao: "Solicitar ao fornecedor as alíquotas efetivas de CBS e IBS (PGDAS-D/declaração) e informá-las na proposta.",
    });
    return globais;
  }
  if (!RE_ALIQ_SIMPLES.test(ef.cbs.trim()) || !RE_ALIQ_SIMPLES.test(ef.ibs.trim())) {
    throw new ErroEntrada(
      "ALIQUOTA_SIMPLES_INVALIDA",
      "Alíquotas efetivas do Simples inválidas: pontos percentuais, até 3 inteiros e 34 decimais, sem sinal.",
      `propostas[${indice}].aliquotasEfetivasSimples`,
    );
  }
  prov.origemAliquotas = `informada pelo usuário: alíquotas efetivas declaradas pelo fornecedor — ${ef.referencia.trim()}`;
  const ctx = { compradorRegime: entrada.compradorRegime, usoConsumoPessoal: entrada.finalidadeUsoConsumoPessoal };

  for (const p of itens) {
    const r = resultados[p.numero - 1];
    if (p.src.impostoSeletivo) {
      r.indeterminacoes.push({
        codigo: "IS_FORNECEDOR_SIMPLES_NAO_DETERMINAVEL",
        mensagem: "Imposto Seletivo em fornecimento de optante do Simples Nacional não é calculado pelo motor oficial do Simples.",
        acao: "Solicitar ao fornecedor o valor do IS ou excluir o item da comparação.",
        item: p.numero,
      });
      continue;
    }
    const op: OperacaoSimplesInput = {
      id: `equalizador-p${indice + 1}-i${p.numero}`,
      versao: "1.0.0",
      data: entrada.dataFatoGerador,
      tpDoc: String(p.tpDoc),
      CRT: "1",
      itens: [
        {
          numero: p.numero,
          cClassTrib: p.src.cClassTrib,
          ...(p.src.cAtivSN ? { cAtivSN: p.src.cAtivSN } : {}),
          ...(p.src.ncm ? { ncm: p.src.ncm } : { nbs: p.src.nbs }),
          baseCalculo: moeda(p.base),
          ...(p.tpDoc === TP_DOC_NFE ? { valorImpostoSeletivo: "0.00" } : {}),
          pIBSSN: ef.ibs.trim(),
          pCBSSN: ef.cbs.trim(),
        },
      ],
    };
    let resp;
    try {
      resp = await deps.simplesEngine.calcularClassico(op);
    } catch (e) {
      r.indeterminacoes.push({
        codigo: eh(e, "MotorLocalNaoValidadoError") ? "MOTOR_LOCAL_NAO_VALIDADO" : "MOTOR_INDISPONIVEL",
        mensagem: eh(e, "MotorLocalNaoValidadoError")
          ? "O motor local do Simples não garante fidelidade ao oficial para esta entrada."
          : `Falha ao consultar o motor do Simples (${nomeErro(e)}).`,
        acao: "Usar SIMPLES_ENGINE=rfb-http (motor oficial) ou bloquear esta decisão.",
        item: p.numero,
      });
      continue;
    }
    prov.versaoMotor = resp.headers?.["x-calc-app-version"] ?? prov.versaoMotor;
    if (resp.status !== 200) {
      const b = resp.body as ProblemDetail;
      const det = [b.detail, ...(b.errors ?? []).map((x) => `${x.code ?? "?"}: ${x.detail ?? ""}`)].filter(Boolean).join(" | ");
      r.indeterminacoes.push({
        codigo: "MOTOR_SIMPLES_REJEITOU_OPERACAO",
        mensagem: det || b.title || "o motor do Simples recusou a operação",
        acao: "Conferir data do fato gerador (o motor do Simples vigora a partir de 2027-01-01), cClassTrib/NCM/NBS e cAtivSN.",
        item: p.numero,
      });
      continue;
    }
    const corpo = resp.body as ObservabilidadeSimplesDomain;
    const o = corpo.objetos?.[0];
    r.estadoMotor = o?.estadoItem ?? null;
    if (!o || o.estadoItem !== "CALCULADO" || !o.tribCalc) {
      const det = o?.motivoEstado?.descricao ?? (o?.erros ?? []).map((e) => `${e.code}: ${e.detail}`).join(" | ");
      r.indeterminacoes.push({
        codigo: o?.motivoEstado ? `SIMPLES_${o.motivoEstado.codigo}` : `MOTOR_SIMPLES_${o?.estadoItem ?? "SEM_RESPOSTA"}`,
        mensagem: det || "O motor do Simples não calculou o item.",
        acao: o?.motivoEstado?.codigo?.startsWith("CATIVSN") ? ACAO_CATIVSN : "Conferir os dados do item e as alíquotas efetivas informadas.",
        item: p.numero,
      });
      continue;
    }
    const t = o.tribCalc;
    const pendCbs = t.vCBSPendSusp ?? "0.00";
    const pendIbs = t.vIBSPendSusp ?? "0.00";
    const vCbs = t.vCBSSN ?? "0.00";
    const vIbs = t.vIBSSN ?? "0.00";
    r.tributos = { cbs: vCbs, ibsUf: null, ibsMun: null, ibsTotal: vIbs, is: "0.00" };
    r.memoriaCalculo = {
      ...(t.memoriaCalculo?.cbs ? { cbs: t.memoriaCalculo.cbs } : {}),
      ...(t.memoriaCalculo?.ibs ? { ibs: t.memoriaCalculo.ibs } : {}),
    };
    const flags = classes[p.numero - 1]!.flagsCredito;
    const cbsC = creditoDoTributo({ ctx, tributo: "CBS", valorTributo: vCbs, flags, diferido: false, suspenso: false });
    const ibsC = creditoDoTributo({ ctx, tributo: "IBS", valorTributo: vIbs, flags, diferido: false, suspenso: false });
    r.creditos = {
      cbs: cbsC,
      ibsUf: semCreditoZero("IBS do Simples não discriminado em UF/Município: ver ibsTotalSimples."),
      ibsMun: semCreditoZero("IBS do Simples não discriminado em UF/Município: ver ibsTotalSimples."),
      ibsTotalSimples: ibsC,
    };
    if (new Dc(pendCbs).gt(0) || new Dc(pendIbs).gt(0)) {
      ressalvasExtras.push(
        `Item ${p.numero}: o motor do Simples devolveu valores pendentes/suspensos (CBS ${pendCbs} / IBS ${pendIbs}); não entram no crédito.`,
      );
    }
  }
  return globais;
}

// ───────────────────────────── proposta ─────────────────────────────

export async function calcularProposta(
  proposta: PropostaEqualizador,
  indice: number,
  entrada: EntradaEqualizador,
  deps: DepsEqualizador,
): Promise<ResultadoProposta> {
  const ano = Number(entrada.dataFatoGerador.slice(0, 4));
  const itens = proposta.itens.map((it, i) => prepararItem(it, i, indice));
  const prov: ProvenienciaProposta = {
    adapter: proposta.regime === "REGULAR" ? deps.taxEngine.id : deps.simplesEngine.id,
    versaoBase: null,
    versaoMotor: null,
    origemAliquotas: proposta.regime === "REGULAR" ? origemAliquotasRegular(ano, entrada.aliquotasNominaisInformadas) : ORIGEM_BASE_OFICIAL,
    fonteReferencia: deps.referenceData.proveniencia().versao,
  };
  const classes: Array<ClassificacaoTributaria | null> = [];
  const resultados: ItemResultado[] = [];
  for (const p of itens) {
    const c = await deps.referenceData.obterClassificacao(p.src.cClassTrib, entrada.dataFatoGerador);
    classes.push(c);
    const r = itemBase(p, c);
    if (!c) {
      r.indeterminacoes.push({
        codigo: "CLASSIFICACAO_NAO_ENCONTRADA",
        mensagem: `cClassTrib ${p.src.cClassTrib} não existe ou não está vigente em ${entrada.dataFatoGerador} na base oficial.`,
        acao: "Escolher uma cClassTrib entre as opções oficiais vinculadas ao NCM/NBS.",
        item: p.numero,
      });
    } else if (c.cst !== p.src.cst) {
      r.indeterminacoes.push({
        codigo: "CST_INCOMPATIVEL_COM_CCLASSTRIB",
        mensagem: `A cClassTrib ${c.cClassTrib} pertence ao CST ${c.cst}, não ao informado (${p.src.cst}).`,
        acao: "Usar o CST oficial da cClassTrib escolhida.",
        item: p.numero,
      });
    }
    resultados.push(r);
  }

  const indeterminacoes: MotivoIndeterminado[] = [];
  const ressalvasExtras: string[] = [];
  const itensCalculaveis = itens.filter((p) => resultados[p.numero - 1].indeterminacoes.length === 0);

  if (proposta.regime === "REGULAR") {
    const n = entrada.aliquotasNominaisInformadas;
    if (ano >= 2027 && !(n?.cbs && n.ibsUf && n.ibsMun)) {
      indeterminacoes.push({
        codigo: "ALIQUOTA_NOMINAL_NAO_INFORMADA",
        mensagem:
          "Fato gerador em 2027 ou depois: a base oficial não contém as alíquotas nominais de CBS e IBS. O cálculo fica bloqueado até o comprador informar as alíquotas nominais (CBS, IBS UF e IBS Município) citando o ato legal de origem.",
        acao: "Informar as alíquotas nominais de CBS, IBS UF e IBS Município com a citação do ato legal.",
      });
    } else if (itensCalculaveis.length > 0) {
      await calcularRegular(proposta, indice, itensCalculaveis, classes, entrada, deps, prov, resultados);
    }
  } else {
    const globais = await calcularSimples(proposta, indice, itensCalculaveis, classes, entrada, deps, prov, resultados, ressalvasExtras);
    indeterminacoes.push(...globais);
  }

  return consolidar(proposta, indice, entrada, resultados, classes, indeterminacoes, ressalvasExtras, prov);
}

function consolidar(
  proposta: PropostaEqualizador,
  indice: number,
  entrada: EntradaEqualizador,
  itens: ItemResultado[],
  classes: Array<ClassificacaoTributaria | null>,
  globais: MotivoIndeterminado[],
  ressalvasExtras: string[],
  prov: ProvenienciaProposta,
): ResultadoProposta {
  const indet = [...globais, ...itens.flatMap((i) => i.indeterminacoes)];
  const ressalvas: string[] = [...ressalvasExtras];
  const avisos: string[] = [];
  const base: Pick<ResultadoProposta, "indice" | "fornecedor" | "cnpj" | "uf" | "regime" | "itens" | "proveniencia"> = {
    indice,
    fornecedor: proposta.fornecedor,
    ...(proposta.cnpj ? { cnpj: proposta.cnpj } : {}),
    uf: proposta.uf,
    regime: proposta.regime,
    itens,
    proveniencia: prov,
  };
  if (indet.length > 0 || itens.some((i) => i.tributos === null || i.creditos === null)) {
    return { ...base, status: "INDETERMINADO", indeterminacoes: indet, ressalvas, avisos, valores: null };
  }

  const regular = proposta.regime === "REGULAR";
  const elegivel = motivoSemCredito({ compradorRegime: entrada.compradorRegime, usoConsumoPessoal: entrada.finalidadeUsoConsumoPessoal }) === null;

  itens.forEach((it, i) => {
    const c = classes[i]!;
    if (elegivel && c.flagsCredito.creditoPresumidoAdquirente) {
      ressalvas.push(`Item ${it.numero} (cClassTrib ${c.cClassTrib}): ${RESSALVA_CREDITO_PRESUMIDO}.`);
    }
    if (it.diferimento) {
      avisos.push(
        `Item ${it.numero}: há diferimento (vDif CBS ${it.diferimento.cbs}, IBS UF ${it.diferimento.ibsUf}, IBS Mun ${it.diferimento.ibsMun}): o tributo diferido é cobrado em operação posterior e não consta do desembolso nem do crédito desta operação.`,
      );
    }
    const cr = it.creditos!;
    const cond = [cr.cbs, cr.ibsUf, cr.ibsMun, cr.ibsTotalSimples].some((x) => x && x.condicionado && new Dc(x.valor).gt(0));
    if (cond) avisos.push(`Item ${it.numero}: crédito condicionado (há diferimento): a realização depende da cobrança posterior.`);
  });

  const cbs = somar(itens.map((i) => i.tributos!.cbs));
  const ibsUf = regular ? somar(itens.map((i) => i.tributos!.ibsUf)) : null;
  const ibsMun = regular ? somar(itens.map((i) => i.tributos!.ibsMun)) : null;
  const ibsTotal = somar(itens.map((i) => i.tributos!.ibsTotal));
  const isv = somar(itens.map((i) => i.tributos!.is));
  const valorOperacao = somar(itens.map((i) => i.valorOperacao));
  const credCbs = somar(itens.map((i) => i.creditos!.cbs.valor));
  const credUf = regular ? somar(itens.map((i) => i.creditos!.ibsUf.valor)) : null;
  const credMun = regular ? somar(itens.map((i) => i.creditos!.ibsMun.valor)) : null;
  const credIbs = regular
    ? somar([credUf!.toFixed(2), credMun!.toFixed(2)])
    : somar(itens.map((i) => i.creditos!.ibsTotalSimples!.valor));
  const credTotal = credCbs.plus(credIbs);
  const condicionado = itens.reduce<Dc>((acc, it) => {
    const c = it.creditos!;
    return [c.cbs, c.ibsUf, c.ibsMun, c.ibsTotalSimples].reduce<Dc>((a, x) => (x?.condicionado ? a.plus(x.valor) : a), acc);
  }, ZERO);
  // Regular: tributos se somam ao preço (valor informado é SEM CBS/IBS). Simples: já embutidos no preço do fornecedor.
  const desembolso = regular ? valorOperacao.plus(cbs).plus(ibsTotal).plus(isv) : valorOperacao;

  const valores: ValoresProposta = {
    valorOperacao: moeda(valorOperacao),
    cbs: moeda(cbs),
    ibsUf: ibsUf ? moeda(ibsUf) : null,
    ibsMun: ibsMun ? moeda(ibsMun) : null,
    ibsTotal: moeda(ibsTotal),
    is: moeda(isv),
    tributosSomadosAoPreco: regular,
    totalDesembolsado: moeda(desembolso),
    creditoRecuperavel: {
      cbs: moeda(credCbs),
      ibsUf: credUf ? moeda(credUf) : null,
      ibsMun: credMun ? moeda(credMun) : null,
      ibsTotal: moeda(credIbs),
      is: "0.00",
      total: moeda(credTotal),
    },
    creditoCondicionado: moeda(condicionado),
    custoLiquido: moeda(desembolso.minus(credTotal)),
  };
  return {
    ...base,
    status: ressalvas.length > 0 ? "COM_RESSALVA" : "OK",
    indeterminacoes: [],
    ressalvas,
    avisos,
    valores,
  };
}

// ───────────────────────────── entrada principal ─────────────────────────────

export async function equalizar(entrada: EntradaEqualizador, deps: DepsEqualizador): Promise<ResultadoEqualizador> {
  if (!dataValida(entrada.dataFatoGerador)) {
    throw new ErroEntrada("DATA_INVALIDA", "dataFatoGerador é obrigatória e deve ser uma data válida (AAAA-MM-DD).", "dataFatoGerador");
  }
  const ano = Number(entrada.dataFatoGerador.slice(0, 4));
  if (entrada.compradorRegime !== "REGULAR" && entrada.compradorRegime !== "SIMPLES_NACIONAL") {
    throw new ErroEntrada("REGIME_INVALIDO", "compradorRegime deve ser REGULAR ou SIMPLES_NACIONAL.", "compradorRegime");
  }
  if (typeof entrada.finalidadeUsoConsumoPessoal !== "boolean") {
    throw new ErroEntrada("FINALIDADE_OBRIGATORIA", "Declare a finalidade (uso/consumo pessoal: sim ou não).", "finalidadeUsoConsumoPessoal");
  }
  if (!Array.isArray(entrada.propostas) || entrada.propostas.length < 1 || entrada.propostas.length > 3) {
    throw new ErroEntrada("PROPOSTAS_INVALIDAS", "Informe de 1 a 3 propostas.", "propostas");
  }
  const mun = await deps.referenceData.obterMunicipio(entrada.compradorMunicipioIbge);
  if (!mun) {
    throw new ErroEntrada(
      "MUNICIPIO_NAO_ENCONTRADO",
      `Município ${entrada.compradorMunicipioIbge} não consta da tabela oficial (destino da operação = local de incidência do IBS).`,
      "compradorMunicipioIbge",
    );
  }
  if (mun.uf !== entrada.compradorUf.toUpperCase()) {
    throw new ErroEntrada("MUNICIPIO_FORA_DA_UF", `O município ${mun.nome} (${mun.codigoIbge}) pertence a ${mun.uf}, não a ${entrada.compradorUf}.`, "compradorUf");
  }
  validarAliquotasNominais(entrada.aliquotasNominaisInformadas, ano);
  validarEntradaAnalise(entrada);

  const norm: EntradaEqualizador = { ...entrada, compradorUf: mun.uf };
  const propostas: ResultadoProposta[] = [];
  for (let i = 0; i < norm.propostas.length; i++) {
    const p = norm.propostas[i];
    if (!p.itens || p.itens.length === 0) throw new ErroEntrada("ITENS_OBRIGATORIOS", "Cada proposta precisa de ao menos um item.", `propostas[${i}].itens`);
    propostas.push(await calcularProposta(p, i, norm, deps));
  }
  // Fase 2 (WP10): blocos de análise de fornecedores por proposta; não alteram status, valores nem ranking.
  const ranking = construirRanking(norm, propostas);
  const analisadas = await analisarFornecedores({ entrada: norm, propostas, ranking, calcular: (p, i) => calcularProposta(p, i, norm, deps) });
  return {
    dataFatoGerador: norm.dataFatoGerador,
    compradorRegime: norm.compradorRegime,
    compradorUf: norm.compradorUf,
    compradorMunicipioIbge: mun.codigoIbge,
    compradorMunicipioNome: mun.nome,
    finalidadeUsoConsumoPessoal: norm.finalidadeUsoConsumoPessoal,
    propostas: analisadas,
    ranking,
  };
}
