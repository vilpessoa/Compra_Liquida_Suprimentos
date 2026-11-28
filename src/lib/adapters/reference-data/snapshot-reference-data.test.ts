import { describe, expect, it } from "vitest";
import type { ObservabilidadeROCDomain, OperacaoInput } from "@/lib/ports/rtc-dto";
import { createTaxEngine } from "@/lib/adapters/tax-engine";
import { getRtcRepos } from "@/lib/engines/rtc";
import { createReferenceData } from "./index";
import { SnapshotReferenceData } from "./snapshot-reference-data";
import { RfbHttpReferenceData } from "./rfb-http-reference-data";

const ref = new SnapshotReferenceData();
const DATA = "2026-06-15";

describe("SnapshotReferenceData: NCM/NBS e localidades", () => {
  it("createReferenceData usa o snapshot por padrão e informa proveniência com SHA oficial", () => {
    const r = createReferenceData();
    expect(r.id).toBe("snapshot");
    expect(r.proveniencia().fonte).toBe("ReceitaFederal/calculadora-rtc-regime-regular");
    expect(r.proveniencia().versao).toMatch(/^[0-9a-f]{40}\+base:V\d{4}$/);
  });

  it("busca por código (prefixo) e por descrição (sem acento), só vigentes na data", async () => {
    const porCodigo = await ref.buscarNcmNbs("7607", DATA, 50, "NCM");
    expect(porCodigo.length).toBeGreaterThan(0);
    expect(porCodigo.every((x) => x.codigo.startsWith("7607") && x.tipo === "NCM")).toBe(true);
    const porTexto = await ref.buscarNcmNbs("servicos de construcao", DATA, 500, "NBS");
    expect(porTexto.some((x) => x.codigo === "101")).toBe(true);
    const completo = await ref.obterNcmNbs("76071120", DATA);
    expect(completo).toMatchObject({ codigo: "76071120", tipo: "NCM", completo: true });
    expect(await ref.obterNcmNbs("99999999", DATA)).toBeNull();
  });

  it("UFs e municípios vêm das tabelas oficiais", async () => {
    const ufs = await ref.listarUfs();
    expect(ufs.find((u) => u.sigla === "SP")).toMatchObject({ codigo: 35 });
    const mun = await ref.listarMunicipios("sp");
    expect(mun.length).toBeGreaterThan(600);
    expect(mun.every((m) => m.uf === "SP")).toBe(true);
    expect(await ref.obterMunicipio(3550308)).toMatchObject({ nome: "São Paulo", uf: "SP" });
    expect(await ref.obterMunicipio(1)).toBeNull();
    expect(await ref.listarMunicipios("XX")).toEqual([]);
  });

  it("rfb-http é stub documentado (rejeita, não inventa)", async () => {
    await expect(new RfbHttpReferenceData("http://x/api").listarUfs()).rejects.toThrow(/stub|não está implementado/);
  });
});

describe("SnapshotReferenceData: classificações", () => {
  it("traz CST, flags de crédito, percentuais de redução e fundamentação legal da tabela oficial", async () => {
    const c = await ref.obterClassificacao("000001", DATA);
    expect(c).toMatchObject({
      cClassTrib: "000001",
      cst: "000",
      tipoAliquota: "Padrão",
      flagsCredito: { apropriacaoCreditoAdquirenteCbs: true, apropriacaoCreditoAdquirenteIbs: true, creditoPresumidoAdquirente: false },
      percentuaisReducao: { cbs: "0.0", ibsUf: "0.0", ibsMun: "0.0" },
    });
    expect(c!.fundamentacaoLegal[0].textoCurto).toBe("LC 214/2025");
    const pres = await ref.obterClassificacao("200022", DATA);
    expect(pres!.flagsCredito.creditoPresumidoAdquirente).toBe(true);
    expect(await ref.obterClassificacao("999999", DATA)).toBeNull();
  });

  it("INDETERMINADO com motivo para formato, NCM inexistente e data fora da base", async () => {
    expect(await ref.classificacoesPorNcmNbs("7607", DATA)).toMatchObject({ status: "INDETERMINADO", codigo: "NCM_NBS_FORMATO_INVALIDO" });
    expect(await ref.classificacoesPorNcmNbs("99999999", DATA)).toMatchObject({ status: "INDETERMINADO", codigo: "NCM_NAO_ENCONTRADO" });
    const antes = await ref.classificacoesPorNcmNbs("76071120", "2025-09-01");
    expect(antes.status).toBe("INDETERMINADO");
  });

  it("lista vinculada ao NCM/NBS traz sempre as flags oficiais e proveniência", async () => {
    const r = await ref.classificacoesPorNcmNbs("76071120", DATA);
    expect(r.status).toBe("OK");
    if (r.status !== "OK") return;
    expect(r.tpDoc).toBe(55);
    expect(r.classificacoes.some((c) => c.cClassTrib === "000001")).toBe(true);
    expect(r.proveniencia.adapter).toBe("snapshot");
    for (const c of r.classificacoes) expect(typeof c.flagsCredito.apropriacaoCreditoAdquirenteCbs).toBe("boolean");
  });
});

/**
 * GUARDA DE NÃO-DIVERGÊNCIA: para cada NCM/NBS amostrado e TODA cClassTrib do catálogo, o vínculo calculado aqui deve
 * coincidir com o veredito do próprio motor oficial (erro de vínculo <=> não vinculada). Itens que o motor recusa por
 * outro motivo ANTES da crítica de nomenclatura (ex.: exige grupo de tributação regular) são ignorados.
 */
describe("vínculo NCM/NBS x cClassTrib == motor oficial", () => {
  const motor = createTaxEngine();
  const VINCULO = /não vinculada|não está vinculada|incompatível com|NCM completo|NBS completo|obrigatória|obrigatório|não permitida|não admitid/i;

  async function conferir(codigo: string, tpDoc: number, data: string) {
    const r = await ref.classificacoesPorNcmNbs(codigo, data);
    const vinculadas = new Set(r.status === "OK" ? r.classificacoes.map((c) => c.cClassTrib) : []);
    const candidatas: Array<{ cd: string; cst: string }> = [];
    const repos = await getRtcRepos();
    for (const cd of [...repos.d.classificacoesPorCd.keys()].sort()) {
      try {
        const b = repos.buscarClassificacaoCbsIbs(cd, data);
        candidatas.push({ cd, cst: b.cst });
      } catch {
        /* não vigente na data */
      }
    }
    const op: OperacaoInput = {
      id: "t",
      versao: "1.0.0",
      dhFatoGerador: `${data}T10:00:00-03:00`,
      municipio: 3550308,
      tpDoc,
      itens: candidatas.map((c, i) => ({
        numero: i + 1,
        ...(codigo.length === 8 ? { ncm: codigo } : { nbs: codigo }),
        cst: c.cst,
        cClassTrib: c.cd,
        baseCalculo: "100.00",
        quantidade: "1",
        unidade: "UN",
      })),
    };
    const resp = await motor.calcularObservabilidade(op);
    expect(resp.status).toBe(200);
    const body = resp.body as ObservabilidadeROCDomain;
    const divergencias: string[] = [];
    let verificadas = 0;
    body.objetos.forEach((o, i) => {
      const cd = candidatas[i].cd;
      const erro = (o.erros ?? [])[0];
      const detalhe = erro?.detail ?? "";
      const erroVinculo = !!erro && VINCULO.test(detalhe);
      // Erro que não é de vínculo (ex.: exige grupo de tributação regular, avaliado antes): não verificável por este teste.
      if (erro && !erroVinculo) return;
      verificadas++;
      if (erroVinculo === vinculadas.has(cd)) divergencias.push(`${cd}: motor=${erroVinculo ? "nao-vinculada" : "ok"} local=${vinculadas.has(cd) ? "vinculada" : "nao"} :: ${detalhe}`);
    });
    return { divergencias, verificadas, total: candidatas.length };
  }

  const amostrasNcm = ["76071120", "22021000", "10063011", "30049099", "84713012", "02013000", "04011010", "27101259", "87032310", "33049990"];
  it.each(amostrasNcm)("NCM %s (NF-e, 2026): zero divergências contra o motor", async (ncm) => {
    const ok = await ref.obterNcmNbs(ncm, DATA);
    if (!ok) return; // NCM de amostra inexistente na tabela: nada a conferir
    const { divergencias, verificadas } = await conferir(ncm, 55, DATA);
    expect(verificadas).toBeGreaterThan(50);
    expect(divergencias).toEqual([]);
  });

  it("NBS (NFS-e, 2026): zero divergências contra o motor", async () => {
    const nbs = (await ref.buscarNcmNbs("1", DATA, 2000, "NBS")).filter((x) => x.completo).slice(0, 400);
    expect(nbs.length).toBeGreaterThan(10);
    // amostra espalhada
    const passo = Math.max(1, Math.floor(nbs.length / 6));
    for (let i = 0; i < nbs.length; i += passo) {
      const { divergencias, verificadas } = await conferir(nbs[i].codigo, 91, DATA);
      expect(verificadas).toBeGreaterThan(20);
      expect(divergencias).toEqual([]);
    }
  });
});
