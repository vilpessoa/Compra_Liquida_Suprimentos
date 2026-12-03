/**
 * Auditoria de NF-e: valida o XML contra o XSD oficial (falha de XSD vira o achado ESTRUTURA_FORA_DO_LEIAUTE e NÃO bloqueia), faz o parse seguro e, para cada item com grupo IBSCBS, RECALCULA
 * pelo motor oficial (via TaxEnginePort) com os dados do PRÓPRIO XML, comparando com o que o emitente declarou.
 *
 * CAMPOS USADOS (e por quê) — leiaute NF-e 4.00 (public/xsd/nfe/originais/leiauteNFe_v4.00.xsd) e Java oficial:
 *  - Data do fato gerador: `ide/dhEmi` (enviada inteira, com offset, em `dhFatoGerador`; o motor usa a parte de data —
 *    `engine.ts#dataFatoGerador`). É a data que o XML traz; o XML não tem campo próprio de "fato gerador do IBS/CBS".
 *  - Município de INCIDÊNCIA do IBS (destino da operação, LC 214 art. 11): o XSD documenta `ide/cMunFGIBS` como
 *    "município de ocorrência do fato gerador do IBS/CBS; preenchido SOMENTE quando indPres=5 e SEM endereço do destinatário
 *    (E05) ou local de entrega (G01)". Logo a precedência é: (1) `entrega/cMun` (local de entrega, G01), (2)
 *    `dest/enderDest/cMun` (endereço do destinatário, E05), (3) `ide/cMunFGIBS`. NÃO se usa `ide/cMunFG` (que é o
 *    município do fato gerador do ICMS, ou seja, o do emitente — usá-lo seria presumir). Sem nenhum dos três =>
 *    NAO_VERIFICAVEL (MUNICIPIO_INCIDENCIA_AUSENTE). A UF é derivada do município (tabela oficial) pelo motor.
 *  - Tipo de documento: `ide/mod` (55/65) => `tpDoc`.
 *  - Por item: NCM (`prod/NCM`), CST e cClassTrib (`imposto/IBSCBS`), base (`gIBSCBS/vBC`), tributação regular
 *    (`gTribRegular/CSTReg+cClassTribReg`), IS (`imposto/IS`: CSTIS, cClassTribIS, vBCIS, qTrib, uTrib; vIS como `impostoInformado`
 *    — a base do item no motor legado é vBCIS + vIS, que é o que o XML traz em gIBSCBS/vBC) e compra governamental (`ide/gCompraGov`).
 *  - Emitente do Simples (CRT 1, 2 ou 4): o motor do regime regular não se aplica => NAO_VERIFICAVEL.
 *
 * ALÍQUOTAS: fato gerador ≤ 2026 => alíquotas da base oficial, comparação plena. ≥ 2027 => a base oficial não tem alíquotas:
 * sem alíquotas informadas pelo usuário (com citação) recalcula com as alíquotas nominais do PRÓPRIO XML e marca
 * "verificação aritmética apenas — alíquota não verificável contra base oficial"; com alíquotas informadas (com citação) a
 * comparação é feita contra elas ("informada pelo usuário").
 *
 * Tolerância zero: valores oficiais já saem arredondados a 2 casas; qualquer diferença numérica é DIVERGENTE.
 */
import { XMLParser } from "fast-xml-parser";
import type { TaxEnginePort } from "@/lib/ports/tax-engine";
import type { XmlValidationResult, XmlValidatorPort } from "@/lib/ports/xml-validator";
import type { ItemOperacaoInput, ObservabilidadeItemDomain, ObservabilidadeROCDomain, OperacaoInput, ProblemDetailBody } from "@/lib/ports/rtc-dto";
import { analisarChaveAcesso } from "@/lib/nfe/chave-acesso";
import { ErroParseNfe, parseNfe, type NfeDocumento, type NfeItem } from "@/lib/nfe/parser";
import { paraDecimal } from "./decimal";
import { ErroEntrada, type AliquotasNominaisInformadas } from "./tipos";

export type StatusItemAuditoria = "CONFORME" | "DIVERGENTE" | "NAO_VERIFICAVEL";
export type ModoVerificacao = "COMPARACAO_PLENA" | "ALIQUOTA_INFORMADA_PELO_USUARIO" | "VERIFICACAO_ARITMETICA";

export const MENSAGEM_ESTRUTURA_FORA_DO_LEIAUTE =
  "O XML não segue a ordem/estrutura do leiaute oficial (XSD). Os valores tributários foram auditados, mas o arquivo pode não ser o original autorizado pela SEFAZ.";
export const NOTA_COMPOSICAO_BASE = "composição não verificada pelo portal";

export const AVISO_ARITMETICA = "verificação aritmética apenas — alíquota não verificável contra base oficial";

export interface DivergenciaCampo {
  campo: string;
  xml: string | null;
  oficial: string | null;
  /** xml − oficial (decimal) quando ambos são numéricos. */
  delta: string | null;
}

export interface ComparacaoTributo {
  xml: string | null;
  oficial: string | null;
  /** Δ R$ = xml − oficial. */
  deltaValor: string | null;
  /** Δ p.p. da alíquota nominal (pCBS/pIBSUF/pIBSMun/pIS) = xml − oficial. */
  deltaAliquotaNominalPP: string | null;
  /** Δ p.p. da alíquota efetiva (gRed/pAliqEfet). */
  deltaAliquotaEfetivaPP: string | null;
}

export interface ItemAuditoria {
  numero: number;
  status: StatusItemAuditoria;
  modo: ModoVerificacao | null;
  /** Origem das alíquotas usadas no recálculo. */
  origemAliquotas: string | null;
  motivo: { codigo: string; mensagem: string; acao?: string } | null;
  entrada: { ncm: string | null; cst: string | null; cClassTrib: string | null; vBC: string | null } | null;
  estadoMotor: string | null;
  tributos: { cbs: ComparacaoTributo; ibsUf: ComparacaoTributo; ibsMun: ComparacaoTributo; is: ComparacaoTributo } | null;
  divergencias: DivergenciaCampo[];
  memoriaCalculo: { cbs?: string; ibsUf?: string; ibsMun?: string; is?: string };
  /** Presente quando vBC difere de vProd (achado informativo, não divergência). */
  composicaoBase?: ComposicaoBaseItem;
}

/**
 * Informativo (NÃO é regra validada): valores lidos do XML que podem explicar a diferença entre vBC (IBSCBS) e vProd.
 * O endpoint oficial de base unificada não foi portado, então a composição não é verificada.
 */
export interface ComposicaoBaseItem {
  vProd: string | null;
  vICMS: string | null;
  vPIS: string | null;
  vCOFINS: string | null;
  vBC: string | null;
  /** vBC − vProd (decimal) quando ambos são numéricos. */
  diferencaVBCMenosVProd: string | null;
  nota: typeof NOTA_COMPOSICAO_BASE;
}

export interface IncidenciaIbs {
  municipio: number | null;
  /** Campo do XML usado. */
  campo: "entrega/cMun" | "dest/enderDest/cMun" | "ide/cMunFGIBS" | null;
  explicacao: string;
}

export interface ResultadoAuditoria {
  statusGeral: "CONFORME" | "DIVERGENTE" | "NAO_VERIFICAVEL";
  motivoStatusGeral: string;
  xsd: XmlValidationResult;
  chave: {
    presente: boolean;
    chave?: string;
    tamanhoValido?: boolean;
    dvValido?: boolean;
    dvInformado?: string;
    dvCalculado?: string;
  };
  /** false quando o XML não valida contra o XSD (ex.: elementos fora da ordem do leiaute). A auditoria dos valores continua. */
  estruturaValida: boolean;
  /** Achados do documento (ex.: DV da chave inválido, ESTRUTURA_FORA_DO_LEIAUTE com `erros` do xmllint). */
  achados: Array<{ codigo: string; mensagem: string; erros?: string[] }>;
  documento: { mod?: string; dhEmi?: string; emitenteCnpj?: string; emitenteCrt?: string; destinatarioUf?: string } | null;
  fatoGerador: { data: string | null; campo: "ide/dhEmi"; ano: number | null };
  incidencia: IncidenciaIbs | null;
  itens: ItemAuditoria[];
  totais: { comparados: boolean; divergencias: DivergenciaCampo[] };
  proveniencia: { adapter: string; versaoBase: string | null; versaoMotor: string | null };
}

export interface DepsAuditoria {
  xmlValidator: XmlValidatorPort;
  taxEngine: TaxEnginePort;
}

export interface EntradaAuditoria {
  xml: string;
  aliquotasNominaisInformadas?: AliquotasNominaisInformadas;
}

// ───────────────────────────── extração de campos que o parser não expõe ─────────────────────────────

type No = Record<string, unknown>;
const ehNo = (v: unknown): v is No => typeof v === "object" && v !== null && !Array.isArray(v);

function acharInfNFe(no: unknown): No | null {
  if (!ehNo(no)) return null;
  if (ehNo(no.infNFe)) return no.infNFe;
  for (const v of Object.values(no)) {
    const r = acharInfNFe(v);
    if (r) return r;
  }
  return null;
}
const txt = (v: unknown): string | undefined => (typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : undefined);

/** Lê entrega/cMun e ide/cMunFGIBS (o parser seguro não os expõe). O XML já passou pelo parseNfe (sem DOCTYPE). */
function lerCamposIncidencia(xml: string): { entregaCMun?: string; cMunFGIBS?: string; indPres?: string } {
  const p = new XMLParser({ ignoreAttributes: true, removeNSPrefix: true, parseTagValue: false, processEntities: false });
  const inf = acharInfNFe(p.parse(xml));
  if (!inf) return {};
  const entrega = ehNo(inf.entrega) ? inf.entrega : undefined;
  const ide = ehNo(inf.ide) ? inf.ide : undefined;
  return { entregaCMun: txt(entrega?.cMun), cMunFGIBS: txt(ide?.cMunFGIBS), indPres: txt(ide?.indPres) };
}

export function determinarIncidencia(doc: NfeDocumento, extra: { entregaCMun?: string; cMunFGIBS?: string }): IncidenciaIbs {
  const cand: Array<[IncidenciaIbs["campo"], string | undefined]> = [
    ["entrega/cMun", extra.entregaCMun],
    ["dest/enderDest/cMun", doc.destinatario?.cMun],
    ["ide/cMunFGIBS", extra.cMunFGIBS],
  ];
  for (const [campo, v] of cand) {
    if (v && /^\d{7}$/.test(v)) {
      return {
        municipio: Number(v),
        campo,
        explicacao: `Município de incidência do IBS (destino da operação) lido de ${campo}, na precedência do leiaute: local de entrega > endereço do destinatário > ide/cMunFGIBS.`,
      };
    }
  }
  return {
    municipio: null,
    campo: null,
    explicacao:
      "Sem entrega/cMun, dest/enderDest/cMun e ide/cMunFGIBS: o município de incidência do IBS não consta do XML (ide/cMunFG é o do ICMS e não é usado).",
  };
}

// ───────────────────────────── comparação ─────────────────────────────

const get = (o: unknown, caminho: string): string | null => {
  let x: unknown = o;
  for (const k of caminho.split(".")) {
    if (!ehNo(x)) return null;
    x = x[k];
  }
  return typeof x === "string" ? x : null;
};

const CAMPOS_GRUPO = (g: "gIBSUF" | "gIBSMun" | "gCBS", p: string, v: string): string[] => [
  `${g}.${p}`,
  `${g}.gDif.pDif`,
  `${g}.gDif.vDif`,
  `${g}.gRed.pRedAliq`,
  `${g}.gRed.pAliqEfet`,
  `${g}.${v}`,
];
const CAMPOS_IBSCBS: string[] = [
  "vBC",
  ...CAMPOS_GRUPO("gIBSUF", "pIBSUF", "vIBSUF"),
  ...CAMPOS_GRUPO("gIBSMun", "pIBSMun", "vIBSMun"),
  "vIBS",
  ...CAMPOS_GRUPO("gCBS", "pCBS", "vCBS"),
  "gTribRegular.CSTReg",
  "gTribRegular.cClassTribReg",
  "gTribRegular.pAliqEfetRegIBSUF",
  "gTribRegular.vTribRegIBSUF",
  "gTribRegular.pAliqEfetRegIBSMun",
  "gTribRegular.vTribRegIBSMun",
  "gTribRegular.pAliqEfetRegCBS",
  "gTribRegular.vTribRegCBS",
  "gTribCompraGov.pAliqIBSUF",
  "gTribCompraGov.vTribIBSUF",
  "gTribCompraGov.pAliqIBSMun",
  "gTribCompraGov.vTribIBSMun",
  "gTribCompraGov.pAliqCBS",
  "gTribCompraGov.vTribCBS",
];
// Campos do IS comparados: os que o XML declara e o motor calcula. (qTrib/uTrib são ECO da entrada, não resultado.)
const CAMPOS_IS: string[] = ["vBCIS", "pIS", "pISEspec", "vIS"];

function igual(a: string | null, b: string | null): boolean {
  if (a === null || b === null) return a === b;
  const da = paraDecimal(a);
  const db = paraDecimal(b);
  if (da !== null && db !== null) return da.eq(db);
  return a === b;
}
function delta(a: string | null, b: string | null): string | null {
  const da = a === null ? null : paraDecimal(a);
  const db = b === null ? null : paraDecimal(b);
  return da !== null && db !== null ? da.minus(db).toFixed() : null;
}

function compararGrupo(xml: unknown, oficial: unknown, campos: string[], prefixo: string, out: DivergenciaCampo[]): void {
  for (const c of campos) {
    const a = get(xml, c);
    // oficial: o motor serializa pISEspec/adRemIS como o XML (pISEspec = ad rem)
    const b = get(oficial, c);
    if (!igual(a, b)) out.push({ campo: `${prefixo}${c}`, xml: a, oficial: b, delta: delta(a, b) });
  }
}

function comparacaoTributo(xml: unknown, oficial: unknown, v: string, pNominal: string, pEfetiva: string | null): ComparacaoTributo {
  const x = get(xml, v);
  const o = get(oficial, v);
  return {
    xml: x,
    oficial: o,
    deltaValor: delta(x, o),
    deltaAliquotaNominalPP: delta(get(xml, pNominal), get(oficial, pNominal)),
    deltaAliquotaEfetivaPP: pEfetiva ? delta(get(xml, pEfetiva), get(oficial, pEfetiva)) : null,
  };
}

// ───────────────────────────── montagem da operação oficial ─────────────────────────────

interface ItemParaMotor {
  numero: number;
  fonte: NfeItem;
  entrada: ItemOperacaoInput;
  modo: ModoVerificacao;
  origemAliquotas: string;
}

function naoVerificavel(
  numero: number,
  codigo: string,
  mensagem: string,
  acao?: string,
  entrada: ItemAuditoria["entrada"] = null,
): ItemAuditoria {
  return {
    numero, status: "NAO_VERIFICAVEL", modo: null, origemAliquotas: null, motivo: { codigo, mensagem, ...(acao ? { acao } : {}) },
    entrada, estadoMotor: null, tributos: null, divergencias: [], memoriaCalculo: {},
  };
}

const ACAO_INFORMAR_ALIQUOTAS =
  "Informar as alíquotas nominais com a citação do ato legal para comparação, ou aceitar a verificação aritmética apenas.";

function montarItem(
  it: NfeItem,
  numero: number,
  ano: number,
  nominaisUsuario: AliquotasNominaisInformadas | undefined,
): ItemParaMotor | ItemAuditoria {
  const ib = it.imposto.IBSCBS;
  const g = ib?.gIBSCBS;
  const entradaInfo = { ncm: it.prod.NCM ?? null, cst: ib?.CST ?? null, cClassTrib: ib?.cClassTrib ?? null, vBC: g?.vBC ?? null };
  if (!ib) return naoVerificavel(numero, "SEM_GRUPO_IBSCBS", "O item não tem o grupo IBSCBS: não há o que recalcular.", undefined, entradaInfo);
  if (!ib.CST || !ib.cClassTrib) {
    return naoVerificavel(numero, "CST_CCLASSTRIB_AUSENTE", "IBSCBS sem CST ou cClassTrib.", undefined, entradaInfo);
  }
  if (g?.vBC === undefined) {
    return naoVerificavel(
      numero,
      "VBC_AUSENTE",
      "O item não traz gIBSCBS/vBC (base de cálculo): o recálculo exigiria presumir a base.",
      "Auditar o documento completo, com a base de cálculo declarada.",
      entradaInfo,
    );
  }
  const item: ItemOperacaoInput = {
    numero,
    ...(it.prod.NCM ? { ncm: it.prod.NCM } : {}),
    cst: ib.CST,
    cClassTrib: ib.cClassTrib,
    baseCalculo: g.vBC,
  };
  const is = it.imposto.IS;
  if (is) {
    if (!is.CSTIS || !is.cClassTribIS || is.vBCIS === undefined) {
      return naoVerificavel(numero, "IS_INCOMPLETO", "Grupo IS incompleto (CSTIS, cClassTribIS e vBCIS são necessários).", undefined, entradaInfo);
    }
    item.impostoSeletivo = {
      cst: is.CSTIS,
      cClassTrib: is.cClassTribIS,
      baseCalculo: is.vBCIS,
      ...(is.qTrib !== undefined ? { quantidade: is.qTrib } : {}),
      ...(is.uTrib !== undefined ? { unidade: is.uTrib } : {}),
      ...(is.vIS !== undefined ? { impostoInformado: is.vIS } : {}),
    };
  }
  if (g?.gTribRegular?.CSTReg && g.gTribRegular.cClassTribReg) {
    item.tributacaoRegular = { cst: g.gTribRegular.CSTReg, cClassTrib: g.gTribRegular.cClassTribReg };
  }

  if (ano <= 2026) {
    return { numero, fonte: it, entrada: item, modo: "COMPARACAO_PLENA", origemAliquotas: "base oficial RFB" };
  }
  // ≥ 2027: alíquotas do usuário (com citação) ou do próprio XML (aritmética apenas)
  const u = nominaisUsuario;
  if (u?.cbs && u.ibsUf && u.ibsMun) {
    item.aliquotasNominais = {
      cbs: u.cbs.valor,
      ibsEstadual: u.ibsUf.valor,
      ibsMunicipal: u.ibsMun.valor,
      ...(is && (u.isAdValorem || u.isAdRem)
        ? { impostoSeletivo: { ...(u.isAdValorem ? { adValorem: u.isAdValorem.valor } : {}), ...(u.isAdRem ? { adRem: u.isAdRem.valor } : {}) } }
        : {}),
    };
    const cit = (["cbs", "ibsUf", "ibsMun", "isAdValorem", "isAdRem"] as const).filter((k) => u[k]).map((k) => `${k}: ${u[k]!.citacao.trim()}`);
    return { numero, fonte: it, entrada: item, modo: "ALIQUOTA_INFORMADA_PELO_USUARIO", origemAliquotas: `informada pelo usuário: ${cit.join("; ")}` };
  }
  const pCbs = g?.gCBS?.pCBS;
  const pUf = g?.gIBSUF?.pIBSUF;
  const pMun = g?.gIBSMun?.pIBSMun;
  if (pCbs === undefined || pUf === undefined || pMun === undefined) {
    return naoVerificavel(
      numero,
      "ALIQUOTA_NOMINAL_AUSENTE_NO_XML",
      "Fato gerador em 2027 ou depois: a base oficial não tem alíquotas e o XML não traz pCBS, pIBSUF e pIBSMun para o recálculo.",
      ACAO_INFORMAR_ALIQUOTAS,
      entradaInfo,
    );
  }
  item.aliquotasNominais = {
    cbs: pCbs,
    ibsEstadual: pUf,
    ibsMunicipal: pMun,
    ...(is && (is.pIS !== undefined || is.pISEspec !== undefined)
      ? { impostoSeletivo: { ...(is.pIS !== undefined ? { adValorem: is.pIS } : {}), ...(is.pISEspec !== undefined ? { adRem: is.pISEspec } : {}) } }
      : {}),
  };
  return { numero, fonte: it, entrada: item, modo: "VERIFICACAO_ARITMETICA", origemAliquotas: `alíquotas nominais do próprio XML — ${AVISO_ARITMETICA}` };
}

// ───────────────────────────── principal ─────────────────────────────

const vazioDoc = (xsd: XmlValidationResult, motivo: string, extra?: Partial<ResultadoAuditoria>): ResultadoAuditoria => ({
  statusGeral: "NAO_VERIFICAVEL",
  motivoStatusGeral: motivo,
  xsd,
  estruturaValida: xsd.valido,
  chave: { presente: false },
  achados: [],
  documento: null,
  fatoGerador: { data: null, campo: "ide/dhEmi", ano: null },
  incidencia: null,
  itens: [],
  totais: { comparados: false, divergencias: [] },
  proveniencia: { adapter: "", versaoBase: null, versaoMotor: null },
  ...extra,
});

export async function auditarNfe(entrada: EntradaAuditoria, deps: DepsAuditoria): Promise<ResultadoAuditoria> {
  const prov = { adapter: deps.taxEngine.id, versaoBase: null as string | null, versaoMotor: null as string | null };

  // Indisponibilidade do validador propaga (ValidadorXsdIndisponivelError -> 503); XML fora do XSD NÃO bloqueia a auditoria.
  const xsd = await deps.xmlValidator.validar(entrada.xml, "nfe");
  let doc: NfeDocumento;
  try {
    doc = parseNfe(entrada.xml);
  } catch (e) {
    if (e instanceof ErroParseNfe) {
      const sufixo = xsd.valido ? "" : " Além disso, o XML não valida contra o XSD oficial da NF-e.";
      return vazioDoc(xsd, `XML não processável (${e.codigo}): ${e.message}.${sufixo}`.replace("..", "."), { proveniencia: prov });
    }
    throw e;
  }

  const achados: ResultadoAuditoria["achados"] = [];
  if (!xsd.valido) {
    achados.push({ codigo: "ESTRUTURA_FORA_DO_LEIAUTE", mensagem: MENSAGEM_ESTRUTURA_FORA_DO_LEIAUTE, erros: xsd.erros.slice(0, 50) });
  }
  const chave: ResultadoAuditoria["chave"] = { presente: doc.chave !== undefined };
  if (doc.chave !== undefined) {
    const a = analisarChaveAcesso(doc.chave);
    chave.chave = doc.chave;
    chave.tamanhoValido = a.tamanhoValido;
    if (a.tamanhoValido) {
      chave.dvValido = a.dvValido;
      chave.dvInformado = doc.chave[43];
      chave.dvCalculado = a.dvCalculado;
      if (!a.dvValido) {
        achados.push({
          codigo: "CHAVE_ACESSO_DV_INVALIDO",
          mensagem: `O dígito verificador da chave de acesso é inválido: informado ${doc.chave[43]}, calculado ${a.dvCalculado} (módulo 11).`,
        });
      }
    } else {
      achados.push({ codigo: "CHAVE_ACESSO_TAMANHO_INVALIDO", mensagem: "A chave de acesso não tem 44 dígitos." });
    }
  } else {
    achados.push({ codigo: "CHAVE_ACESSO_AUSENTE", mensagem: "O XML não traz infNFe/@Id: a chave de acesso não pôde ser conferida." });
  }

  const documento = {
    mod: doc.ide.mod,
    dhEmi: doc.dhEmi,
    emitenteCnpj: doc.emitente?.cnpj,
    emitenteCrt: doc.emitente?.crt,
    destinatarioUf: doc.destinatario?.uf,
  };
  const data = doc.dhEmi ? doc.dhEmi.slice(0, 10) : null;
  const ano = data && /^\d{4}-\d{2}-\d{2}$/.test(data) ? Number(data.slice(0, 4)) : null;
  const fatoGerador = { data, campo: "ide/dhEmi" as const, ano };
  const extra = lerCamposIncidencia(entrada.xml);
  const incidencia = determinarIncidencia(doc, extra);

  if (ano !== null && ano <= 2026 && entrada.aliquotasNominaisInformadas) {
    const k = Object.values(entrada.aliquotasNominaisInformadas).some((x) => x !== undefined);
    if (k) throw new ErroEntrada("ALIQUOTAS_NOMINAIS_NAO_ADMITIDAS_2026", "Para fato gerador em 2026 o cálculo usa somente as alíquotas da base oficial: não informe alíquotas nominais.", "aliquotasNominaisInformadas");
  }

  const base: ResultadoAuditoria = {
    statusGeral: "NAO_VERIFICAVEL",
    motivoStatusGeral: "",
    xsd,
    estruturaValida: xsd.valido,
    chave,
    achados,
    documento,
    fatoGerador,
    incidencia,
    itens: [],
    totais: { comparados: false, divergencias: [] },
    proveniencia: prov,
  };

  const bloqueioDoc = (codigo: string, mensagem: string, acao?: string): ResultadoAuditoria => {
    const itens = doc.itens.map((it, i) => naoVerificavel(Number(it.nItem ?? i + 1) || i + 1, codigo, mensagem, acao));
    return { ...base, itens, motivoStatusGeral: xsd.valido ? mensagem : `${mensagem} ${MENSAGEM_ESTRUTURA_FORA_DO_LEIAUTE}` };
  };

  if (!doc.dhEmi || ano === null) return bloqueioDoc("DATA_AUSENTE", "O XML não traz ide/dhEmi: sem a data do fato gerador não há cálculo.");
  if (incidencia.municipio === null) {
    return bloqueioDoc("MUNICIPIO_INCIDENCIA_AUSENTE", incidencia.explicacao, "Auditar o documento completo (com destinatário/local de entrega).");
  }
  const crt = doc.emitente?.crt;
  if (crt === "1" || crt === "2" || crt === "4") {
    return bloqueioDoc(
      "EMITENTE_SIMPLES_NAO_SUPORTADO",
      `Emitente com CRT ${crt} (Simples Nacional/MEI): o IBS/CBS do documento segue o regime do Simples, que esta auditoria não recalcula.`,
    );
  }
  if (doc.itens.length === 0) return bloqueioDoc("SEM_ITENS", "O documento não tem itens.");

  // Itens → operação oficial
  const itens: ItemAuditoria[] = [];
  const paraMotor: ItemParaMotor[] = [];
  const numeros = new Set<number>();
  doc.itens.forEach((it, i) => {
    let numero = Number(it.nItem ?? i + 1);
    if (!Number.isInteger(numero) || numero < 1 || numeros.has(numero)) numero = i + 1;
    numeros.add(numero);
    const r = montarItem(it, numero, ano, entrada.aliquotasNominaisInformadas);
    if ("fonte" in r) paraMotor.push(r);
    else itens.push(r);
  });

  if (paraMotor.length > 0) {
    const modTpDoc = doc.ide.mod && /^\d{1,3}$/.test(doc.ide.mod) ? Number(doc.ide.mod) : undefined;
    const cg = doc.ide.gCompraGov;
    const op: OperacaoInput = {
      id: "auditoria-nfe",
      versao: "1.0.0",
      dhFatoGerador: doc.dhEmi,
      municipio: incidencia.municipio,
      ...(modTpDoc !== undefined ? { tpDoc: modTpDoc } : {}),
      ...(cg?.tpEnteGov
        ? { gCompraGov: { tpEnteGov: Number(cg.tpEnteGov) as 1, ...(cg.tpOperGov ? { tpOperGov: Number(cg.tpOperGov) as 1 } : {}) } }
        : {}),
      itens: paraMotor.map((p) => p.entrada),
    };
    let corpo: ObservabilidadeROCDomain | null = null;
    let falha: { codigo: string; mensagem: string; acao?: string } | null = null;
    try {
      const resp = await deps.taxEngine.calcularObservabilidade(op);
      prov.versaoBase = resp.headers["x-calc-db-version"] ?? null;
      prov.versaoMotor = resp.headers["x-calc-app-version"] ?? null;
      if (resp.status === 200) corpo = resp.body as ObservabilidadeROCDomain;
      else {
        const b = resp.body as ProblemDetailBody;
        falha = {
          codigo: "MOTOR_REJEITOU_OPERACAO",
          mensagem: [b.detail, ...(b.errors ?? []).map((e) => `${e.code}: ${e.detail}`)].filter(Boolean).join(" | "),
        };
      }
    } catch (e) {
      falha =
        e instanceof Error && e.name === "MotorLocalNaoValidadoError"
          ? { codigo: "MOTOR_LOCAL_NAO_VALIDADO", mensagem: "O motor local não garante fidelidade ao oficial para este documento.", acao: "Usar TAX_ENGINE=rfb-http." }
          : { codigo: "MOTOR_INDISPONIVEL", mensagem: `Falha ao consultar o motor de cálculo (${e instanceof Error ? e.name : "erro"}).` };
    }
    for (const p of paraMotor) {
      if (falha || !corpo) {
        itens.push(naoVerificavel(p.numero, falha!.codigo, falha!.mensagem, falha!.acao, { ncm: p.fonte.prod.NCM ?? null, cst: p.entrada.cst, cClassTrib: p.entrada.cClassTrib, vBC: String(p.entrada.baseCalculo) }));
        continue;
      }
      itens.push(compararItem(p, corpo.objetos.find((o) => o.nObj === p.numero)));
    }
    // Totais só são comparados quando TODOS os itens foram recalculados (senão o total oficial seria parcial).
    if (corpo && paraMotor.length === doc.itens.length && itens.every((i) => i.status !== "NAO_VERIFICAVEL")) {
      base.totais = compararTotais(doc, corpo);
    }
  }
  itens.sort((a, b) => a.numero - b.numero);
  const comBaseDiferente = itens.filter((i) => i.composicaoBase).map((i) => i.numero);
  if (comBaseDiferente.length > 0) {
    achados.push({
      codigo: "BASE_IBSCBS_DIFERE_DE_VPROD",
      mensagem: `Informativo (não é divergência): em ${comBaseDiferente.length} item(ns) (${comBaseDiferente.join(", ")}) a base do IBS/CBS (gIBSCBS/vBC) difere do valor do produto (vProd), por exemplo por exclusão de ICMS, PIS e COFINS. A composição aparece nos detalhes de cada item; ${NOTA_COMPOSICAO_BASE}.`,
    });
  }

  const divergente = itens.some((i) => i.status === "DIVERGENTE") || base.totais.divergencias.length > 0;
  const naoVerif = itens.some((i) => i.status === "NAO_VERIFICAVEL");
  const statusGeral = divergente ? "DIVERGENTE" : naoVerif ? "NAO_VERIFICAVEL" : "CONFORME";
  const motivo =
    statusGeral === "CONFORME"
      ? "Todos os itens foram recalculados e conferem com o motor oficial (tolerância zero)."
      : statusGeral === "DIVERGENTE"
        ? `${itens.filter((i) => i.status === "DIVERGENTE").length} item(ns) divergente(s) em relação ao motor oficial${base.totais.divergencias.length ? " e/ou totais divergentes" : ""}.`
        : `${itens.filter((i) => i.status === "NAO_VERIFICAVEL").length} item(ns) não verificável(is): não é possível declarar o documento conforme.`;
  return { ...base, itens, statusGeral, motivoStatusGeral: xsd.valido ? motivo : `${motivo} ${MENSAGEM_ESTRUTURA_FORA_DO_LEIAUTE}` };
}

function compararItem(p: ItemParaMotor, o: ObservabilidadeItemDomain | undefined): ItemAuditoria {
  const ib = p.fonte.imposto.IBSCBS!;
  const info = { ncm: p.fonte.prod.NCM ?? null, cst: p.entrada.cst, cClassTrib: p.entrada.cClassTrib, vBC: String(p.entrada.baseCalculo) };
  if (!o) return naoVerificavel(p.numero, "ITEM_AUSENTE_NA_RESPOSTA", "O motor não devolveu este item.", undefined, info);
  if (o.estadoItem !== "CALCULADO" && o.estadoItem !== "CALCULO_SIMULADO") {
    const det = (o.erros ?? []).map((e) => `${e.code}: ${e.detail}`).join(" | ");
    return {
      ...naoVerificavel(
        p.numero,
        o.estadoItem === "NAO_IMPLEMENTADO" ? "CALCULO_NAO_IMPLEMENTADO_NO_MOTOR_OFICIAL" : `MOTOR_${o.estadoItem}`,
        det || `Estado do item no motor: ${o.estadoItem}.`,
        undefined,
        info,
      ),
      estadoMotor: o.estadoItem,
    };
  }
  const ofIb = o.tribCalc!.IBSCBS.gIBSCBS;
  const xmlG = ib.gIBSCBS;
  const div: DivergenciaCampo[] = [];
  compararGrupo(xmlG, ofIb, CAMPOS_IBSCBS, "IBSCBS.gIBSCBS.", div);
  const xIs = p.fonte.imposto.IS;
  const oIs = o.tribCalc!.IS;
  if (xIs || oIs) {
    if (!xIs || !oIs) {
      div.push({ campo: "IS", xml: xIs ? "presente" : null, oficial: oIs ? "presente" : null, delta: null });
    } else {
      // O motor serializa a alíquota ad rem em pISEspec (compatibilidade) e adRemIS.
      compararGrupo(xIs, { ...oIs, pISEspec: oIs.pISEspec ?? oIs.adRemIS }, CAMPOS_IS, "IS.", div);
    }
  }
  const tributos = {
    cbs: comparacaoTributo(xmlG?.gCBS, ofIb?.gCBS, "vCBS", "pCBS", "gRed.pAliqEfet"),
    ibsUf: comparacaoTributo(xmlG?.gIBSUF, ofIb?.gIBSUF, "vIBSUF", "pIBSUF", "gRed.pAliqEfet"),
    ibsMun: comparacaoTributo(xmlG?.gIBSMun, ofIb?.gIBSMun, "vIBSMun", "pIBSMun", "gRed.pAliqEfet"),
    is: comparacaoTributo(xIs, oIs, "vIS", "pIS", null),
  };
  const memo = o.tribCalc!.IBSCBS.memoriaCalculo;
  const composicao = composicaoBase(p.fonte);
  return {
    numero: p.numero,
    status: div.length === 0 ? "CONFORME" : "DIVERGENTE",
    modo: p.modo,
    origemAliquotas: p.origemAliquotas,
    motivo:
      p.modo === "VERIFICACAO_ARITMETICA"
        ? { codigo: "ALIQUOTA_NAO_VERIFICAVEL_CONTRA_BASE_OFICIAL", mensagem: AVISO_ARITMETICA }
        : null,
    entrada: info,
    estadoMotor: o.estadoItem,
    tributos,
    divergencias: div,
    memoriaCalculo: {
      ...(memo?.cbs ? { cbs: memo.cbs } : {}),
      ...(memo?.ibsUF ? { ibsUf: memo.ibsUF } : {}),
      ...(memo?.ibsMun ? { ibsMun: memo.ibsMun } : {}),
      ...(oIs?.memoriaCalculo ? { is: oIs.memoriaCalculo } : {}),
    },
    ...(composicao ? { composicaoBase: composicao } : {}),
  };
}

/** Só informa quando vBC difere de vProd; não valida a composição (ver ComposicaoBaseItem). */
function composicaoBase(it: NfeItem): ComposicaoBaseItem | undefined {
  const vBC = it.imposto.IBSCBS?.gIBSCBS?.vBC ?? null;
  const vProd = it.prod.vProd ?? null;
  if (vBC === null || vProd === null || igual(vBC, vProd)) return undefined;
  return {
    vProd,
    vICMS: it.imposto.vICMS ?? null,
    vPIS: it.imposto.vPIS ?? null,
    vCOFINS: it.imposto.vCOFINS ?? null,
    vBC,
    diferencaVBCMenosVProd: delta(vBC, vProd),
    nota: NOTA_COMPOSICAO_BASE,
  };
}

function compararTotais(doc: NfeDocumento, corpo: ObservabilidadeROCDomain): ResultadoAuditoria["totais"] {
  const t = doc.total.IBSCBSTot;
  const divs: DivergenciaCampo[] = [];
  if (!t) return { comparados: false, divergencias: divs };
  const o = corpo.total?.tribCalc.IBSCBSTot;
  const pares: Array<[string, string | undefined, string | undefined]> = [
    ["total/IBSCBSTot/vBCIBSCBS", t.vBCIBSCBS, o?.vBCIBSCBS],
    ["total/IBSCBSTot/gIBS/gIBSUF/vIBSUF", t.gIBS?.gIBSUF?.vIBSUF, o?.gIBS.gIBSUF.vIBSUF],
    ["total/IBSCBSTot/gIBS/gIBSMun/vIBSMun", t.gIBS?.gIBSMun?.vIBSMun, o?.gIBS.gIBSMun.vIBSMun],
    ["total/IBSCBSTot/gIBS/vIBS", t.gIBS?.vIBS, o?.gIBS.vIBS],
    ["total/IBSCBSTot/gCBS/vCBS", t.gCBS?.vCBS, o?.gCBS.vCBS],
  ];
  if (doc.total.ISTot?.vIS !== undefined) pares.push(["total/ISTot/vIS", doc.total.ISTot.vIS, corpo.total?.tribCalc.ISTot?.vIS]);
  for (const [campo, x, of] of pares) {
    const a = x ?? null;
    const b = of ?? null;
    if (!igual(a, b)) divs.push({ campo, xml: a, oficial: b, delta: delta(a, b) });
  }
  return { comparados: true, divergencias: divs };
}

