import { describe, expect, it } from "vitest";
import { GET as ncmNbs } from "./ncm-nbs/route";
import { GET as classificacoes } from "./classificacoes/route";
import { GET as municipios } from "./municipios/route";
import { GET as ufs } from "./ufs/route";

const get = (h: (r: Request) => Promise<Response> | Response, qs: string) => h(new Request(`http://x/api/referencia/y${qs}`));

describe("GET /api/referencia/ncm-nbs", () => {
  it("busca por código e por descrição na data; no-store", async () => {
    const res = await get(ncmNbs, "?q=76071120&data=2026-06-15");
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const j = await res.json();
    expect(j.itens[0]).toMatchObject({ codigo: "76071120", tipo: "NCM", completo: true });
    const j2 = await (await get(ncmNbs, "?q=servicos%20de%20construcao&data=2026-06-15&tipo=NBS&limite=100")).json();
    expect(j2.itens.some((x: { codigo: string }) => x.codigo === "101")).toBe(true);
  });
  it("400: termo curto, data ausente/ inválida, tipo inválido", async () => {
    expect((await get(ncmNbs, "?q=7&data=2026-06-15")).status).toBe(400);
    expect((await get(ncmNbs, "?q=7607")).status).toBe(400);
    expect((await get(ncmNbs, "?q=7607&data=2026-13-40")).status).toBe(400);
    expect((await get(ncmNbs, "?q=7607&data=2026-06-15&tipo=X")).status).toBe(400);
  });
});

describe("GET /api/referencia/classificacoes", () => {
  it("OK: cClassTrib vinculadas com CST, flags de crédito e fundamentação", async () => {
    const j = await (await get(classificacoes, "?codigo=76071120&data=2026-06-15")).json();
    expect(j.status).toBe("OK");
    expect(j.tpDoc).toBe(55);
    const c = j.classificacoes.find((x: { cClassTrib: string }) => x.cClassTrib === "000001");
    expect(c).toMatchObject({ cst: "000", flagsCredito: { apropriacaoCreditoAdquirenteCbs: true } });
    expect(c.fundamentacaoLegal.length).toBeGreaterThan(0);
  });
  it("INDETERMINADO (200) para NCM inexistente; 400 sem código/data", async () => {
    const res = await get(classificacoes, "?codigo=99999999&data=2026-06-15");
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ status: "INDETERMINADO", codigo: "NCM_NAO_ENCONTRADO" });
    expect((await get(classificacoes, "?data=2026-06-15")).status).toBe(400);
    expect((await get(classificacoes, "?codigo=76071120")).status).toBe(400);
  });
});

describe("GET /api/referencia/municipios e /ufs", () => {
  it("municípios por UF (tabela oficial)", async () => {
    const j = await (await get(municipios, "?uf=sp")).json();
    expect(j.uf).toBe("SP");
    expect(j.municipios.find((m: { codigoIbge: number }) => m.codigoIbge === 3550308).nome).toBe("São Paulo");
  });
  it("400 sem UF, 404 UF desconhecida", async () => {
    expect((await get(municipios, "")).status).toBe(400);
    expect((await get(municipios, "?uf=XX")).status).toBe(404);
  });
  it("UFs", async () => {
    const res = await ufs();
    expect(res.headers.get("cache-control")).toBe("no-store");
    const j = await res.json();
    expect(j.ufs.length).toBeGreaterThanOrEqual(27);
    expect(j.ufs.find((u: { sigla: string }) => u.sigla === "SP")).toMatchObject({ codigo: 35 });
  });
});
