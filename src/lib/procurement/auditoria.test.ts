import { describe, expect, it } from "vitest";
import { createTaxEngine } from "@/lib/adapters/tax-engine";
import { XsdXmlValidator } from "@/lib/adapters/xml-validator/xsd-validator";
import { lerFixtureNfe } from "@/lib/nfe/fixtures-oficiais";
import { parseNfe } from "@/lib/nfe/parser";
import { auditarNfe, determinarIncidencia, AVISO_ARITMETICA, MENSAGEM_ESTRUTURA_FORA_DO_LEIAUTE, type DepsAuditoria } from "./auditoria";
import { ErroEntrada } from "./tipos";

const deps: DepsAuditoria = { xmlValidator: new XsdXmlValidator(), taxEngine: createTaxEngine() };
const FIXTURE = "nfe/valido/nota/nfe_valido.xml";

const ibscbs = (o: { p: string; vUf: string; vMun?: string; vCbs: string; pUf?: string; pMun?: string; pCbs?: string }) => `<IBSCBS>
            <CST>000</CST>
            <cClassTrib>000001</cClassTrib>
            <gIBSCBS>
              <vBC>100.00</vBC>
              <gIBSUF><pIBSUF>${o.pUf ?? "0.10"}</pIBSUF><vIBSUF>${o.vUf}</vIBSUF></gIBSUF>
              <gIBSMun><pIBSMun>${o.pMun ?? "0.00"}</pIBSMun><vIBSMun>${o.vMun ?? "0.00"}</vIBSMun></gIBSMun>
              <vIBS>${o.p}</vIBS>
              <gCBS><pCBS>${o.pCbs ?? "0.90"}</pCBS><vCBS>${o.vCbs}</vCBS></gCBS>
            </gIBSCBS>
          </IBSCBS>`;

/** Deriva do XML oficial da RFB (fixture) um documento com IBSCBS e totais coerentes com `o` e data `dhEmi`. */
function xmlCom(o: Parameters<typeof ibscbs>[0], dhEmi: string, totais: { uf: string; mun: string; ibs: string; cbs: string }): string {
  return lerFixtureNfe(FIXTURE)
    .replace("2025-09-01T00:00:00-03:00", dhEmi)
    .replace(/<IBSCBS>[\s\S]*?<\/IBSCBS>\s*<\/imposto>/, `${ibscbs(o)}\n        </imposto>`)
    .replace(
      /<IBSCBSTot>[\s\S]*?<\/IBSCBSTot>/,
      `<IBSCBSTot><vBCIBSCBS>100.00</vBCIBSCBS><gIBS><gIBSUF><vDif>0.00</vDif><vDevTrib>0.00</vDevTrib><vIBSUF>${totais.uf}</vIBSUF></gIBSUF><gIBSMun><vDif>0.00</vDif><vDevTrib>0.00</vDevTrib><vIBSMun>${totais.mun}</vIBSMun></gIBSMun><vIBS>${totais.ibs}</vIBS><vCredPres>0.00</vCredPres><vCredPresCondSus>0.00</vCredPresCondSus></gIBS><gCBS><vDif>0.00</vDif><vDevTrib>0.00</vDevTrib><vCBS>${totais.cbs}</vCBS><vCredPres>0.00</vCredPres><vCredPresCondSus>0.00</vCredPresCondSus></gCBS></IBSCBSTot>`,
    );
}
const CORRETO_2026 = { p: "0.10", vUf: "0.10", vCbs: "0.90" };
const TOT_2026 = { uf: "0.10", mun: "0.00", ibs: "0.10", cbs: "0.90" };

describe("auditoria de NF-e: XMLs oficiais da RFB (fixtures)", () => {
  it("XML oficial como está: chave com DV inválido é achado; item não verificável (2025 fora da base) impede CONFORME", async () => {
    const r = await auditarNfe({ xml: lerFixtureNfe(FIXTURE) }, deps);
    expect(r.xsd.valido).toBe(true);
    expect(r.achados.map((a) => a.codigo)).toContain("CHAVE_ACESSO_DV_INVALIDO");
    expect(r.chave).toMatchObject({ presente: true, tamanhoValido: true, dvValido: false, dvInformado: "0", dvCalculado: "5" });
    expect(r.fatoGerador).toEqual({ data: "2025-09-01", campo: "ide/dhEmi", ano: 2025 });
    expect(r.incidencia).toMatchObject({ municipio: 3304557, campo: "dest/enderDest/cMun" });
    expect(r.itens[0].status).toBe("NAO_VERIFICAVEL");
    expect(r.itens[0].motivo?.mensagem).toContain("REG-028");
    expect(r.statusGeral).toBe("NAO_VERIFICAVEL");
  });

  it("todas as fixtures oficiais: chaves com DV inválido reportadas; fragmentos sem data/município => NAO_VERIFICAVEL (nunca CONFORME)", async () => {
    for (const f of ["nfe/valido/nota/nfe_valido.xml", "nfce/valido/nota/nfce_valido.xml"]) {
      const r = await auditarNfe({ xml: lerFixtureNfe(f) }, deps);
      expect(r.achados.some((a) => a.codigo === "CHAVE_ACESSO_DV_INVALIDO"), f).toBe(true);
      expect(r.statusGeral, f).not.toBe("CONFORME");
    }
    for (const f of ["nfe/valido/grupo/nfe_valido.xml", "nfce/valido/grupo/nfce_valido.xml", "entradas/nfe.xml", "entradas/nfce.xml"]) {
      const r = await auditarNfe({ xml: lerFixtureNfe(f) }, deps);
      expect(r.chave.presente, f).toBe(false);
      expect(r.achados[0].codigo, f).toBe("CHAVE_ACESSO_AUSENTE");
      expect(r.statusGeral, f).toBe("NAO_VERIFICAVEL");
      expect(r.itens.every((i) => i.motivo?.codigo === "DATA_AUSENTE"), f).toBe(true);
    }
  });

  it("NFC-e oficial (2026): o motor oficial recusa a base inconsistente do XML (REG-026) => NAO_VERIFICAVEL, totais não comparados", async () => {
    const r = await auditarNfe({ xml: lerFixtureNfe("nfce/valido/nota/nfce_valido.xml") }, deps);
    expect(r.fatoGerador.ano).toBe(2026);
    expect(r.itens[0].status).toBe("NAO_VERIFICAVEL");
    expect(r.itens[0].motivo?.mensagem).toContain("REG-026");
    expect(r.totais.comparados).toBe(false);
    expect(r.statusGeral).toBe("NAO_VERIFICAVEL");
  });

  it("XML fora do XSD e sem infNFe legível (ilegível pelo parser) => NAO_VERIFICAVEL, itens vazios", async () => {
    const r = await auditarNfe({ xml: "<NFe xmlns=\"http://www.portalfiscal.inf.br/nfe\"><x/></NFe>" }, deps);
    expect(r.xsd.valido).toBe(false);
    expect(r.estruturaValida).toBe(false);
    expect(r.statusGeral).toBe("NAO_VERIFICAVEL");
    expect(r.itens).toEqual([]);
  });

  it("XML malformado => NAO_VERIFICAVEL", async () => {
    const r = await auditarNfe({ xml: "<NFe><infNFe>" }, deps);
    expect(r.statusGeral).toBe("NAO_VERIFICAVEL");
    expect(r.itens).toEqual([]);
  });
});

/** Variante em memória (sem dados reais): nfeProc com protNFe ANTES de NFe, ide embaralhado e <Id>/<versao> soltos em infNFe. */
function reordenar(xml: string): string {
  const semLote = xml
    .replace(/<enviNFe[^>]*>/, '<nfeProc versao="4.00" xmlns="http://www.portalfiscal.inf.br/nfe"><protNFe versao="4.00"><infProt><nProt>1</nProt><cStat>100</cStat></infProt></protNFe>')
    .replace(/<idLote>[^<]*<\/idLote>\s*<indSinc>[^<]*<\/indSinc>/, "")
    .replace("</enviNFe>", "</nfeProc>");
  return semLote
    .replace(/<ide>([\s\S]*?)<dhEmi>([^<]*)<\/dhEmi>/, "<ide><dhEmi>$2</dhEmi>$1") // dhEmi para o início do ide
    .replace(/(<infNFe[^>]*>)/, "$1<Id>solto</Id><versao>4.00</versao>");
}

describe("auditoria: XML fora da ordem do leiaute (re-exportação por ERP)", () => {
  const xml = reordenar(xmlCom(CORRETO_2026, "2026-06-15T10:00:00-03:00", TOT_2026));

  it("o XSD rejeita, mas a auditoria dos valores tributários continua e decide pelos itens", async () => {
    const r = await auditarNfe({ xml }, deps);
    expect(r.xsd.valido).toBe(false);
    expect(r.xsd.erros.length).toBeGreaterThan(0);
    expect(r.estruturaValida).toBe(false);
    const a = r.achados.find((x) => x.codigo === "ESTRUTURA_FORA_DO_LEIAUTE");
    expect(a?.mensagem).toBe(MENSAGEM_ESTRUTURA_FORA_DO_LEIAUTE);
    expect(a?.erros?.length).toBeGreaterThan(0);
    expect(r.fatoGerador.data).toBe("2026-06-15");
    expect(r.itens).toHaveLength(1);
    expect(r.itens[0]).toMatchObject({ status: "CONFORME", modo: "COMPARACAO_PLENA" });
    expect(r.statusGeral).toBe("CONFORME");
    expect(r.motivoStatusGeral).toContain("não segue a ordem/estrutura");
    expect(r.chave.presente).toBe(true);
  });

  it("valores divergentes continuam sendo detectados mesmo fora da ordem", async () => {
    const r = await auditarNfe({ xml: reordenar(xmlCom({ ...CORRETO_2026, vCbs: "0.91", pCbs: "0.91" }, "2026-06-15T10:00:00-03:00", { ...TOT_2026, cbs: "0.91" })) }, deps);
    expect(r.estruturaValida).toBe(false);
    expect(r.statusGeral).toBe("DIVERGENTE");
  });

  it("XML íntegro: estruturaValida true e sem o achado", async () => {
    const r = await auditarNfe({ xml: xmlCom(CORRETO_2026, "2026-06-15T10:00:00-03:00", TOT_2026) }, deps);
    expect(r.estruturaValida).toBe(true);
    expect(r.achados.some((x) => x.codigo === "ESTRUTURA_FORA_DO_LEIAUTE")).toBe(false);
  });

  it("composicaoBase informativa quando vBC difere de vProd (sem validar a composição)", async () => {
    const r = await auditarNfe({ xml: xmlCom(CORRETO_2026, "2026-06-15T10:00:00-03:00", TOT_2026) }, deps);
    expect(r.itens[0].composicaoBase).toMatchObject({ vProd: "2.00", vBC: "100.00", vICMS: "0.00", vPIS: null, vCOFINS: null, diferencaVBCMenosVProd: "98", nota: "composição não verificada pelo portal" });
    expect(r.achados.some((x) => x.codigo === "BASE_IBSCBS_DIFERE_DE_VPROD")).toBe(true);
    expect(r.itens[0].status).toBe("CONFORME");
  });

  it("o parser lê nfeProc com protNFe antes de NFe e ignora <Id>/<versao> soltos", () => {
    const d = parseNfe(xml);
    expect(d.origemRaiz).toBe("nfeProc");
    expect(d.chave).toMatch(/^\d{44}$/);
    expect(d.itens).toHaveLength(1);
    expect(d.itens[0].imposto.vICMS).toBe("0.00");
  });
});

describe("auditoria: recálculo pelo motor oficial (tolerância zero)", () => {
  it("2026 com valores corretos (derivado do XML oficial): CONFORME, comparação plena com a base oficial", async () => {
    const r = await auditarNfe({ xml: xmlCom(CORRETO_2026, "2026-06-15T10:00:00-03:00", TOT_2026) }, deps);
    expect(r.itens[0]).toMatchObject({ status: "CONFORME", modo: "COMPARACAO_PLENA", origemAliquotas: "base oficial RFB", estadoMotor: "CALCULADO", divergencias: [] });
    expect(r.totais).toEqual({ comparados: true, divergencias: [] });
    expect(r.statusGeral).toBe("CONFORME");
    expect(r.proveniencia).toMatchObject({ adapter: "local-rtc", versaoBase: "V0073" });
  });

  it("diferença de R$ 0,01 já é DIVERGENTE, com Δ R$ por tributo e Δ p.p.", async () => {
    const r = await auditarNfe({ xml: xmlCom({ ...CORRETO_2026, vCbs: "0.91", pCbs: "0.91" }, "2026-06-15T10:00:00-03:00", { ...TOT_2026, cbs: "0.91" }) }, deps);
    const i = r.itens[0];
    expect(i.status).toBe("DIVERGENTE");
    expect(i.tributos!.cbs).toMatchObject({ xml: "0.91", oficial: "0.90", deltaValor: "0.01", deltaAliquotaNominalPP: "0.01" });
    expect(i.tributos!.ibsUf.deltaValor).toBe("0");
    expect(i.divergencias.map((d) => d.campo)).toEqual(["IBSCBS.gIBSCBS.gCBS.pCBS", "IBSCBS.gIBSCBS.gCBS.vCBS"]);
    expect(r.totais.divergencias.map((d) => d.campo)).toEqual(["total/IBSCBSTot/gCBS/vCBS"]);
    expect(r.statusGeral).toBe("DIVERGENTE");
  });

  it("2027 sem alíquotas do usuário: recalcula com as do XML e marca 'verificação aritmética apenas'", async () => {
    const xml = xmlCom({ p: "1.00", vUf: "0.50", vMun: "0.50", vCbs: "88.00", pUf: "0.50", pMun: "0.50", pCbs: "88.00" }, "2027-06-15T10:00:00-03:00", { uf: "0.50", mun: "0.50", ibs: "1.00", cbs: "88.00" });
    const r = await auditarNfe({ xml }, deps);
    expect(r.itens[0].modo).toBe("VERIFICACAO_ARITMETICA");
    expect(r.itens[0].motivo?.mensagem).toBe(AVISO_ARITMETICA);
    expect(r.itens[0].origemAliquotas).toContain(AVISO_ARITMETICA);
    expect(r.itens[0].status).toBe("CONFORME"); // aritmética confere
    expect(r.statusGeral).toBe("CONFORME");
  });

  it("2027 com alíquotas informadas pelo usuário (com citação): compara contra elas", async () => {
    const xml = xmlCom({ p: "1.00", vUf: "0.50", vMun: "0.50", vCbs: "88.00", pUf: "0.50", pMun: "0.50", pCbs: "88.00" }, "2027-06-15T10:00:00-03:00", { uf: "0.50", mun: "0.50", ibs: "1.00", cbs: "88.00" });
    const r = await auditarNfe(
      {
        xml,
        aliquotasNominaisInformadas: {
          cbs: { valor: "8.8", citacao: "Ato fictício art. 1" },
          ibsUf: { valor: "0.5", citacao: "Ato fictício art. 2" },
          ibsMun: { valor: "0.5", citacao: "Ato fictício art. 3" },
        },
      },
      deps,
    );
    const i = r.itens[0];
    expect(i.modo).toBe("ALIQUOTA_INFORMADA_PELO_USUARIO");
    expect(i.origemAliquotas).toContain("informada pelo usuário: cbs: Ato fictício art. 1");
    expect(i.status).toBe("DIVERGENTE");
    expect(i.tributos!.cbs).toMatchObject({ xml: "88.00", oficial: "8.80", deltaValor: "79.2", deltaAliquotaNominalPP: "79.2" });
  });

  it("alíquotas nominais informadas para fato gerador de 2026 são erro de entrada", async () => {
    await expect(
      auditarNfe({ xml: xmlCom(CORRETO_2026, "2026-06-15T10:00:00-03:00", TOT_2026), aliquotasNominaisInformadas: { cbs: { valor: "1", citacao: "Ato fictício art. 1" } } }, deps),
    ).rejects.toBeInstanceOf(ErroEntrada);
  });

  it("um item NAO_VERIFICAVEL entre itens conformes impede CONFORME geral", async () => {
    const base = xmlCom(CORRETO_2026, "2026-06-15T10:00:00-03:00", TOT_2026);
    const det = /<det nItem="1">[\s\S]*?<\/det>/.exec(base)![0];
    const segundo = det.replace('nItem="1"', 'nItem="2"').replace("<NCM>76071120</NCM>", "<NCM>99999999</NCM>");
    const r = await auditarNfe({ xml: base.replace(det, det + segundo) }, deps);
    expect(r.itens.map((i) => i.status)).toEqual(["CONFORME", "NAO_VERIFICAVEL"]);
    expect(r.statusGeral).toBe("NAO_VERIFICAVEL");
  });

  it("emitente do Simples (CRT 1) não é recalculado pelo motor regular", async () => {
    const base = xmlCom(CORRETO_2026, "2026-06-15T10:00:00-03:00", TOT_2026).replace("<CRT>3</CRT>", "<CRT>1</CRT>");
    const r = await auditarNfe({ xml: base }, deps);
    expect(r.itens[0].motivo?.codigo).toBe("EMITENTE_SIMPLES_NAO_SUPORTADO");
    expect(r.statusGeral).toBe("NAO_VERIFICAVEL");
  });
});

describe("município de incidência do IBS (precedência do leiaute)", () => {
  const doc = parseNfe(lerFixtureNfe(FIXTURE));
  it("entrega/cMun > dest/enderDest/cMun > ide/cMunFGIBS; nunca cMunFG", () => {
    expect(determinarIncidencia(doc, { entregaCMun: "3550308", cMunFGIBS: "4106902" })).toMatchObject({ municipio: 3550308, campo: "entrega/cMun" });
    expect(determinarIncidencia(doc, { cMunFGIBS: "4106902" })).toMatchObject({ municipio: 3304557, campo: "dest/enderDest/cMun" });
    expect(determinarIncidencia({ ...doc, destinatario: undefined }, { cMunFGIBS: "4106902" })).toMatchObject({ municipio: 4106902, campo: "ide/cMunFGIBS" });
    expect(determinarIncidencia({ ...doc, destinatario: undefined }, {})).toMatchObject({ municipio: null, campo: null });
  });
});
