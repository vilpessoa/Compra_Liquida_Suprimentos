import { entradaEqualizadorSchema } from "@/lib/procurement/schema";
import type {
  Criticidade,
  DecisaoComprador,
  EntradaEqualizador,
  ItemProposta,
  PropostaEqualizador,
  RegimeTributario,
  RegraClassificacao,
  ResultadoEqualizador,
} from "@/lib/procurement/tipos";
import type { Proveniencia } from "@/components/shared/api-types";
import { ALIQUOTAS_VAZIAS, aliquotasParaApi, validarAliquotas, type AliquotasForm, type ChaveAliquota, type ErrosAliquotas } from "@/components/shared/aliquotas-nominais";
import { casasDecimais, normalizarDecimal, novaChave, soDigitos } from "@/components/shared/format";

export const CHAVE_SESSAO = "cl:equalizador:v1";
export const MAX_PROPOSTAS = 3;

export type RegimeForm = "" | RegimeTributario;

export interface NcmNbsEscolhido {
  codigo: string;
  descricao: string;
  tipo: "NCM" | "NBS";
}

export interface ItemForm {
  key: string;
  ncmNbs: NcmNbsEscolhido | null;
  cClassTrib: string;
  cst: string;
  exigeTribRegular: boolean;
  descricao: string;
  quantidade: string;
  unidade: string;
  valorUnitario: string;
  temIS: boolean;
  is: { cst: string; cClassTribIS: string; baseCalculo: string; quantidade: string; unidade: string; impostoInformado: string };
  tribRegular: { cst: string; cClassTrib: string };
  cAtivSN: string;
}

/** Campos opcionais da "Análise do fornecedor" (ADR-006). Todos nascem vazios: nenhum valor padrão. */
export interface AnaliseForm {
  volume: string;
  criticidade: "" | Criticidade;
  simularHibrido: boolean;
  /** Preço unitário renegociado no híbrido, por chave do item (vazio = mantém o preço proposto). */
  precosHibrido: Record<string, string>;
  verifFonte: string;
  verifData: string;
  /** Decisão do comprador registrada a partir do resultado (a API valida a justificativa). */
  decisao: "" | DecisaoComprador;
  justificativa: string;
}

export const analiseVazia = (): AnaliseForm => ({
  volume: "",
  criticidade: "",
  simularHibrido: false,
  precosHibrido: {},
  verifFonte: "",
  verifData: "",
  decisao: "",
  justificativa: "",
});

/** Regra de classificação (política de compras). Vazia por padrão: sem regra, sem sugestão. */
export interface RegraForm {
  limiteDiferenca: string;
  limiteImpacto: string;
  criticidades: Criticidade[];
}

export const regraVazia = (): RegraForm => ({ limiteDiferenca: "", limiteImpacto: "", criticidades: [] });

export interface PropostaForm {
  key: string;
  fornecedor: string;
  cnpj: string;
  uf: string;
  regime: RegimeForm;
  ef: { cbs: string; ibs: string; referencia: string };
  itens: ItemForm[];
  analise: AnaliseForm;
}

export interface CompraForm {
  data: string;
  regime: RegimeForm;
  uf: string;
  municipio: string;
  usoConsumoPessoal: boolean;
  aliquotas: AliquotasForm;
}

export interface EqualizadorForm {
  compra: CompraForm;
  regra: RegraForm;
  propostas: PropostaForm[];
}

export interface RespostaEqualizar extends ResultadoEqualizador {
  proveniencia: Proveniencia;
}

export interface SessaoEqualizador {
  form: EqualizadorForm;
  resultado: { entrada: EntradaEqualizador; resposta: RespostaEqualizar; emitidoEm: string } | null;
}

export const itemVazio = (): ItemForm => ({
  key: novaChave(),
  ncmNbs: null,
  cClassTrib: "",
  cst: "",
  exigeTribRegular: false,
  descricao: "",
  quantidade: "",
  unidade: "",
  valorUnitario: "",
  temIS: false,
  is: { cst: "", cClassTribIS: "", baseCalculo: "", quantidade: "", unidade: "", impostoInformado: "" },
  tribRegular: { cst: "", cClassTrib: "" },
  cAtivSN: "",
});

export const propostaVazia = (): PropostaForm => ({
  key: novaChave(),
  fornecedor: "",
  cnpj: "",
  uf: "",
  regime: "",
  ef: { cbs: "", ibs: "", referencia: "" },
  itens: [itemVazio()],
  analise: analiseVazia(),
});

export const formInicial = (): EqualizadorForm => ({
  compra: { data: "", regime: "", uf: "", municipio: "", usoConsumoPessoal: false, aliquotas: structuredClone(ALIQUOTAS_VAZIAS) },
  regra: regraVazia(),
  propostas: [propostaVazia(), propostaVazia()],
});

/** Sessões gravadas antes do WP11 não têm os campos novos: completa com os valores vazios. */
export function normalizarForm(f: EqualizadorForm): EqualizadorForm {
  return {
    ...f,
    regra: { ...regraVazia(), ...(f.regra ?? {}) },
    propostas: f.propostas.map((p) => ({ ...p, analise: { ...analiseVazia(), ...(p.analise ?? {}) } })),
  };
}

/** Assinatura do formulário para detectar "resultado desatualizado"; a decisão do comprador reenvia o cálculo e fica de fora. */
export function assinaturaForm(f: EqualizadorForm): string {
  return JSON.stringify({ ...f, propostas: f.propostas.map((p) => ({ ...p, analise: { ...p.analise, decisao: "", justificativa: "" } })) });
}

export const anoDaData = (data: string): number | null => {
  if (!dataValida(data)) return null;
  return Number(data.slice(0, 4));
};

export function dataValida(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}

/** Regra do ADR-005: data a partir de 2027-01-01 exige alíquotas nominais informadas; em 2026 a API as proíbe. */
export const exigeAliquotasInformadas = (data: string): boolean => dataValida(data) && data >= "2027-01-01";

export const temItemComIS = (f: EqualizadorForm): boolean => f.propostas.some((p) => p.itens.some((i) => i.temIS));

export function chavesAliquotasVisiveis(f: EqualizadorForm): ChaveAliquota[] {
  return temItemComIS(f) ? ["cbs", "ibsUf", "ibsMun", "isAdValorem", "isAdRem"] : ["cbs", "ibsUf", "ibsMun"];
}

export type Erros = Record<string, string>;

const RE_ALIQ_SIMPLES = /^\d{1,3}(\.\d{1,34})?$/;

export function validarForm(f: EqualizadorForm): { entrada: EntradaEqualizador | null; erros: Erros; errosAliquotas: ErrosAliquotas } {
  const erros: Erros = {};
  const c = f.compra;
  if (!dataValida(c.data)) erros["compra.data"] = "Informe a data do fato gerador (obrigatória, sem valor padrão).";
  if (c.regime === "") erros["compra.regime"] = "Selecione o regime do comprador.";
  if (!/^[A-Z]{2}$/.test(c.uf)) erros["compra.uf"] = "Selecione a UF do comprador (destino da operação).";
  if (!/^\d{7}$/.test(c.municipio)) erros["compra.municipio"] = "Selecione o município do comprador (local de incidência do IBS).";

  const exige = exigeAliquotasInformadas(c.data);
  let errosAliquotas: ErrosAliquotas = {};
  if (exige) {
    const visiveis = chavesAliquotasVisiveis(f);
    const obrig: ChaveAliquota[] = ["cbs", "ibsUf", "ibsMun"];
    const opc = visiveis.filter((k) => !obrig.includes(k));
    errosAliquotas = validarAliquotas(c.aliquotas, obrig, opc);
    if (temItemComIS(f) && c.aliquotas.isAdValorem.valor.trim() === "" && c.aliquotas.isAdRem.valor.trim() === "") {
      errosAliquotas["isAdValorem.valor"] = "Há item com Imposto Seletivo: informe a alíquota ad valorem ou ad rem, com a citação.";
    }
  }

  const rg = f.regra;
  if (rg.limiteDiferenca.trim() !== "" && normalizarDecimal(rg.limiteDiferenca) === null) erros["regra.limiteDiferenca"] = "Limite inválido: número ≥ 0 em pontos percentuais (ex.: 1,5).";
  if (rg.limiteImpacto.trim() !== "" && normalizarDecimal(rg.limiteImpacto) === null) erros["regra.limiteImpacto"] = "Limite inválido: valor em R$ ≥ 0, sem separador de milhar.";

  f.propostas.forEach((p, pi) => {
    const k = (campo: string) => `p${pi}.${campo}`;
    const an = p.analise;
    if (an.volume.trim() !== "") {
      const v = normalizarDecimal(an.volume);
      if (v === null || !(Number(v) > 0)) erros[k("volumeAnualEstimado")] = "Volume anual: valor em R$ maior que zero, sem separador de milhar (campo opcional).";
    }
    if (an.verifFonte.trim() !== "" || an.verifData.trim() !== "") {
      if (an.verifFonte.trim() === "") erros[k("verif.fonte")] = "Informe a fonte da verificação (ex.: CND federal, consulta ao Simples).";
      if (!dataValida(an.verifData)) erros[k("verif.data")] = "Informe a data da verificação.";
    }
    if (p.regime === "SIMPLES_NACIONAL" && an.simularHibrido) {
      p.itens.forEach((it, ii) => {
        const x = an.precosHibrido[it.key] ?? "";
        if (x.trim() !== "" && normalizarDecimal(x) === null) erros[k(`i${ii}.precoHibrido`)] = "Preço renegociado inválido: número ≥ 0 (vírgula ou ponto decimal).";
      });
    }
    if (p.fornecedor.trim() === "") erros[k("fornecedor")] = "Informe o fornecedor.";
    if (p.cnpj !== "" && soDigitos(p.cnpj).length !== 14) erros[k("cnpj")] = "CNPJ deve ter 14 dígitos (campo opcional).";
    if (!/^[A-Z]{2}$/.test(p.uf)) erros[k("uf")] = "Selecione a UF do fornecedor.";
    if (p.regime === "") erros[k("regime")] = "Selecione o regime do fornecedor.";
    if (p.regime === "SIMPLES_NACIONAL") {
      const { cbs, ibs, referencia } = p.ef;
      const alguma = cbs.trim() !== "" || ibs.trim() !== "" || referencia.trim() !== "";
      if (alguma) {
        const nc = normalizarDecimal(cbs);
        const ni = normalizarDecimal(ibs);
        if (nc === null || !RE_ALIQ_SIMPLES.test(nc)) erros[k("ef.cbs")] = "Alíquota efetiva de CBS inválida (pontos percentuais, ex.: 0,9).";
        if (ni === null || !RE_ALIQ_SIMPLES.test(ni)) erros[k("ef.ibs")] = "Alíquota efetiva de IBS inválida (pontos percentuais, ex.: 0,1).";
        if (referencia.trim().length < 3) erros[k("ef.referencia")] = "Informe a referência da declaração do fornecedor (ex.: PGDAS-D, recibo).";
      }
    }
    p.itens.forEach((it, ii) => {
      const ki = (campo: string) => `p${pi}.i${ii}.${campo}`;
      if (!it.ncmNbs) erros[ki("ncmNbs")] = "Busque e selecione o NCM ou NBS (código completo).";
      if (!it.cClassTrib) erros[ki("cClassTrib")] = "Selecione a cClassTrib oferecida pela base oficial.";
      if (it.descricao.trim() === "") erros[ki("descricao")] = "Informe a descrição do item.";
      const q = normalizarDecimal(it.quantidade);
      if (q === null || Number(q) <= 0 || casasDecimais(q) > 4 || q.split(".")[0].length > 7) {
        erros[ki("quantidade")] = "Quantidade > 0, com até 7 inteiros e 4 decimais.";
      }
      if (it.unidade.trim() === "") erros[ki("unidade")] = "Informe a unidade.";
      const v = normalizarDecimal(it.valorUnitario);
      if (v === null) erros[ki("valorUnitario")] = "Informe o valor unitário sem CBS/IBS (número ≥ 0, vírgula ou ponto decimal).";
      if (it.temIS) {
        if (!/^\d{3}$/.test(it.is.cst)) erros[ki("is.cst")] = "CST do IS: 3 dígitos.";
        if (!/^\d{6}$/.test(it.is.cClassTribIS)) erros[ki("is.cClassTribIS")] = "cClassTrib do IS: 6 dígitos.";
        if (normalizarDecimal(it.is.baseCalculo) === null) erros[ki("is.baseCalculo")] = "Informe a base de cálculo do IS.";
        if (it.is.quantidade.trim() !== "" && normalizarDecimal(it.is.quantidade) === null) erros[ki("is.quantidade")] = "Quantidade do IS inválida.";
        if (it.is.impostoInformado.trim() !== "" && normalizarDecimal(it.is.impostoInformado) === null) erros[ki("is.impostoInformado")] = "Valor do IS inválido.";
      }
      if (it.exigeTribRegular) {
        if (!/^\d{3}$/.test(it.tribRegular.cst)) erros[ki("tribRegular.cst")] = "CST da tributação regular: 3 dígitos.";
        if (!/^\d{6}$/.test(it.tribRegular.cClassTrib)) erros[ki("tribRegular.cClassTrib")] = "cClassTrib da tributação regular: 6 dígitos.";
      }
    });
  });

  if (Object.keys(erros).length > 0 || Object.keys(errosAliquotas).length > 0) return { entrada: null, erros, errosAliquotas };

  const propostas: PropostaEqualizador[] = f.propostas.map((p) => {
    const itens: ItemProposta[] = p.itens.map((it) => {
      const item: ItemProposta = {
        ...(it.ncmNbs!.tipo === "NCM" ? { ncm: it.ncmNbs!.codigo } : { nbs: it.ncmNbs!.codigo }),
        cst: it.cst,
        cClassTrib: it.cClassTrib,
        descricao: it.descricao.trim(),
        quantidade: normalizarDecimal(it.quantidade)!,
        unidade: it.unidade.trim(),
        valorOperacao: normalizarDecimal(it.valorUnitario)!,
      };
      if (it.temIS) {
        item.impostoSeletivo = {
          cst: it.is.cst,
          cClassTribIS: it.is.cClassTribIS,
          baseCalculo: normalizarDecimal(it.is.baseCalculo)!,
          ...(it.is.quantidade.trim() ? { quantidade: normalizarDecimal(it.is.quantidade)! } : {}),
          ...(it.is.unidade.trim() ? { unidade: it.is.unidade.trim() } : {}),
          ...(it.is.impostoInformado.trim() ? { impostoInformado: normalizarDecimal(it.is.impostoInformado)! } : {}),
        };
      }
      if (it.exigeTribRegular) item.tributacaoRegular = { cst: it.tribRegular.cst, cClassTrib: it.tribRegular.cClassTrib };
      if (p.regime === "SIMPLES_NACIONAL" && it.cAtivSN.trim() !== "") item.cAtivSN = it.cAtivSN.trim();
      return item;
    });
    const prop: PropostaEqualizador = {
      fornecedor: p.fornecedor.trim(),
      ...(soDigitos(p.cnpj) ? { cnpj: soDigitos(p.cnpj) } : {}),
      uf: p.uf,
      regime: p.regime as RegimeTributario,
      itens,
    };
    if (p.regime === "SIMPLES_NACIONAL" && (p.ef.cbs.trim() || p.ef.ibs.trim() || p.ef.referencia.trim())) {
      prop.aliquotasEfetivasSimples = { cbs: normalizarDecimal(p.ef.cbs)!, ibs: normalizarDecimal(p.ef.ibs)!, referencia: p.ef.referencia.trim() };
    }
    const an = p.analise;
    if (an.volume.trim() !== "") prop.volumeAnualEstimado = normalizarDecimal(an.volume)!;
    if (an.criticidade !== "") prop.criticidade = an.criticidade;
    if (p.regime === "SIMPLES_NACIONAL" && an.simularHibrido) {
      prop.simularHibrido = true;
      const precos = p.itens.map((it) => {
        const x = (an.precosHibrido[it.key] ?? "").trim();
        return x === "" ? null : normalizarDecimal(x)!;
      });
      if (precos.some((x) => x !== null)) prop.precoRenegociadoHibrido = precos;
    }
    if (an.verifFonte.trim() !== "") prop.verificacaoFiscalComprador = { fonte: an.verifFonte.trim(), data: an.verifData };
    if (an.decisao !== "") {
      prop.decisaoComprador = an.decisao;
      if (an.justificativa.trim() !== "") prop.justificativaDecisao = an.justificativa.trim();
    }
    return prop;
  });

  const entrada: EntradaEqualizador = {
    dataFatoGerador: c.data,
    compradorRegime: c.regime as RegimeTributario,
    compradorUf: c.uf,
    compradorMunicipioIbge: Number(c.municipio),
    finalidadeUsoConsumoPessoal: c.usoConsumoPessoal,
    ...(regraParaApi(f.regra) ? { regraClassificacao: regraParaApi(f.regra)! } : {}),
    ...(exige ? { aliquotasNominaisInformadas: aliquotasParaApi(c.aliquotas, chavesAliquotasVisiveis(f)) as EntradaEqualizador["aliquotasNominaisInformadas"] } : {}),
    propostas,
  };

  // Rede de segurança: o mesmo schema zod que a API usa.
  const z = entradaEqualizadorSchema.safeParse(entrada);
  if (!z.success) {
    for (const issue of z.error.issues) {
      const chave = caminhoParaChave(issue.path.map(String).join("."));
      erros[chave ?? "geral"] = issue.message;
    }
    return { entrada: null, erros, errosAliquotas };
  }
  return { entrada, erros, errosAliquotas };
}

/** Só envia o que o comprador preencheu; regra totalmente vazia não é enviada (sem regra, sem sugestão). */
export function regraParaApi(r: RegraForm): RegraClassificacao | null {
  const out: RegraClassificacao = {};
  if (r.limiteDiferenca.trim() !== "") out.limiteDiferencaCustoLiquidoPercentual = normalizarDecimal(r.limiteDiferenca) ?? r.limiteDiferenca.trim();
  if (r.limiteImpacto.trim() !== "") out.limiteImpactoAnual = normalizarDecimal(r.limiteImpacto) ?? r.limiteImpacto.trim();
  if (r.criticidades.length > 0) out.criticidadesQueExigemNegociacao = r.criticidades;
  return Object.keys(out).length > 0 ? out : null;
}

/** Traduz caminhos da API ("propostas[0].itens[1].quantidade" / "propostas.0.itens.1.quantidade") para as chaves de erro da UI. */
export function caminhoParaChave(caminho: string): string | null {
  const c = caminho.replace(/\[(\d+)\]/g, ".$1");
  let m = /^propostas\.(\d+)\.itens\.(\d+)\.(.+)$/.exec(c);
  if (m) {
    const campo = m[3] === "ncm" || m[3] === "nbs" ? "ncmNbs" : m[3] === "valorOperacao" ? "valorUnitario" : m[3].replace(/^impostoSeletivo\./, "is.").replace(/^tributacaoRegular\./, "tribRegular.").replace("cClassTribIS", "cClassTribIS");
    return `p${m[1]}.i${m[2]}.${campo}`;
  }
  m = /^propostas\.(\d+)\.precoRenegociadoHibrido\.(\d+)$/.exec(c);
  if (m) return `p${m[1]}.i${m[2]}.precoHibrido`;
  m = /^propostas\.(\d+)\.verificacaoFiscalComprador\.(fonte|data)$/.exec(c);
  if (m) return `p${m[1]}.verif.${m[2]}`;
  m = /^regraClassificacao\.(\w+)$/.exec(c);
  if (m) {
    const mp: Record<string, string> = { limiteDiferencaCustoLiquidoPercentual: "regra.limiteDiferenca", limiteImpactoAnual: "regra.limiteImpacto", criticidadesQueExigemNegociacao: "regra.criticidades" };
    return mp[m[1]] ?? "regra.geral";
  }
  m = /^propostas\.(\d+)\.aliquotasEfetivasSimples\.(\w+)$/.exec(c);
  if (m) return `p${m[1]}.ef.${m[2]}`;
  m = /^propostas\.(\d+)\.(\w+)$/.exec(c);
  if (m) return `p${m[1]}.${m[2]}`;
  m = /^aliquotasNominaisInformadas\.(\w+)\.(valor|citacao)$/.exec(c);
  if (m) return `aliq.${m[1]}.${m[2]}`;
  if (c === "aliquotasNominaisInformadas") return "aliq.geral";
  const mapa: Record<string, string> = {
    dataFatoGerador: "compra.data",
    compradorRegime: "compra.regime",
    compradorUf: "compra.uf",
    compradorMunicipioIbge: "compra.municipio",
    finalidadeUsoConsumoPessoal: "compra.uso",
  };
  return mapa[c] ?? null;
}

export function itemPreenchido(it: ItemForm): boolean {
  return Boolean(it.ncmNbs || it.descricao || it.quantidade || it.unidade || it.valorUnitario);
}
