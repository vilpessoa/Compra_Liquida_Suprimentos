import { describe, expect, it, vi } from "vitest";
import { lerFixtureNfe } from "@/lib/nfe/fixtures-oficiais";
import { POST } from "./route";

const XML = lerFixtureNfe("nfe/valido/nota/nfe_valido.xml");
const json = (corpo: unknown) =>
  POST(new Request("http://x/api/auditar-nfe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corpo) }));

describe("POST /api/auditar-nfe", () => {
  it("JSON {xml}: audita; chave com DV inválido vira achado; item sem base oficial (2025) NAO_VERIFICAVEL", async () => {
    const res = await json({ xml: XML });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const j = await res.json();
    expect(j.achados[0].codigo).toBe("CHAVE_ACESSO_DV_INVALIDO");
    expect(j.statusGeral).toBe("NAO_VERIFICAVEL");
    expect(j.itens[0].motivo.mensagem).toContain("REG-028");
  });

  it("multipart com `file` e alíquotas em 2027", async () => {
    const xml = XML.replace("2025-09-01T00:00:00-03:00", "2027-06-15T00:00:00-03:00");
    const fd = new FormData();
    fd.append("file", new File([xml], "nfe.xml", { type: "text/xml" }));
    const res = await POST(new Request("http://x/api/auditar-nfe", { method: "POST", body: fd }));
    expect(res.status).toBe(200);
    const j = await res.json();
    expect(j.fatoGerador.ano).toBe(2027);
    expect(j.itens[0].modo).toBe("VERIFICACAO_ARITMETICA");
  });

  it("XML fora do XSD: 200 com NAO_VERIFICAVEL e erros do XSD", async () => {
    const j = await (await json({ xml: '<NFe xmlns="http://www.portalfiscal.inf.br/nfe"><x/></NFe>' })).json();
    expect(j.xsd.valido).toBe(false);
    expect(j.statusGeral).toBe("NAO_VERIFICAVEL");
  });

  it("422 alíquotas informadas para 2026; 400 sem arquivo / entrada inválida; 415", async () => {
    const r = await json({ xml: XML.replace("2025-09-01", "2026-06-15"), aliquotasNominaisInformadas: { cbs: { valor: "1", citacao: "Ato fictício art. 1" } } });
    expect(r.status).toBe(422);
    expect((await json({ xml: "" })).status).toBe(400);
    expect((await POST(new Request("http://x/api/auditar-nfe", { method: "POST", body: new FormData() }))).status).toBe(400);
    expect((await POST(new Request("http://x/api/auditar-nfe", { method: "POST", headers: { "content-type": "text/plain" }, body: "x" }))).status).toBe(415);
  });
});

describe("POST /api/auditar-nfe: validador XSD indisponível", () => {
  it("503 VALIDADOR_XSD_INDISPONIVEL, sem vazar o XML, com log resumido", async () => {
    const { XsdXmlValidator } = await import("@/lib/adapters/xml-validator/xsd-validator");
    const registry = await import("@/lib/adapters/registry");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const v = new XsdXmlValidator("/caminho/inexistente/xsd");
    const spy = vi.spyOn(registry, "getAdapters").mockImplementation(() => ({ xmlValidator: v, taxEngine: {} }) as unknown as ReturnType<typeof registry.getAdapters>);
    try {
      const res = await json({ xml: XML });
      expect(res.status).toBe(503);
      const j = await res.json();
      expect(j.erro.codigo).toBe("VALIDADOR_XSD_INDISPONIVEL");
      expect(JSON.stringify(j)).not.toContain("<NFe");
      const linha = String(log.mock.calls[0]?.[0]);
      expect(linha).toContain("ValidadorXsdIndisponivelError");
      expect(linha).toContain("ENOENT");
      expect(linha).not.toContain("<NFe");
    } finally {
      spy.mockRestore();
      log.mockRestore();
    }
  });
});
