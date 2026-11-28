import { describe, expect, it } from "vitest";
import { POST } from "./route";

const post = (corpo: unknown, headers: Record<string, string> = { "content-type": "application/json" }) =>
  POST(new Request("http://x/api/equalizar", { method: "POST", headers, body: typeof corpo === "string" ? corpo : JSON.stringify(corpo) }));

const item = (v: string) => ({ ncm: "76071120", cst: "000", cClassTrib: "000001", descricao: "Folha", quantidade: "10", unidade: "KG", valorOperacao: v });
const entrada = (extra: Record<string, unknown> = {}) => ({
  dataFatoGerador: "2026-06-15", compradorRegime: "REGULAR", compradorUf: "SP", compradorMunicipioIbge: 3550308, finalidadeUsoConsumoPessoal: false,
  propostas: [
    { fornecedor: "A", uf: "SP", regime: "REGULAR", itens: [item("10")] },
    { fornecedor: "B", uf: "MG", regime: "REGULAR", itens: [item(9.9 as unknown as string)] },
  ],
  ...extra,
});

describe("POST /api/equalizar", () => {
  it("200: resultado com ranking, valores e proveniência; no-store", async () => {
    const res = await post(entrada());
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const j = await res.json();
    expect(j.propostas[0].valores.custoLiquido).toBe("100.00");
    expect(j.propostas[1].valores.custoLiquido).toBe("99.00");
    expect(j.ranking).toMatchObject({ disponivel: true, melhores: [1] });
    expect(j.proveniencia.adapter).toBe("snapshot");
  });

  it("400: campo desconhecido, regime inválido, mais de 3 propostas (zod)", async () => {
    const r1 = await post({ ...entrada(), campoQueNaoExiste: 1 });
    expect(r1.status).toBe(400);
    expect((await r1.json()).erro.codigo).toBe("ENTRADA_INVALIDA");
    const r2 = await post(entrada({ compradorRegime: "OUTRO" }));
    expect(r2.status).toBe(400);
    const p = entrada().propostas;
    const r3 = await post(entrada({ propostas: [...p, ...p] }));
    expect(r3.status).toBe(400);
    expect((await r3.json()).erro.detalhes[0].campo).toBe("propostas");
  });

  it("422: município inexistente (ErroEntrada) e alíquota nominal em 2026", async () => {
    const r = await post(entrada({ compradorMunicipioIbge: 1 }));
    expect(r.status).toBe(422);
    expect((await r.json()).erro).toMatchObject({ codigo: "MUNICIPIO_NAO_ENCONTRADO", campo: "compradorMunicipioIbge" });
    const r2 = await post(entrada({ aliquotasNominaisInformadas: { cbs: { valor: "1", citacao: "Ato fictício art. 1" } } }));
    expect(r2.status).toBe(422);
    expect((await r2.json()).erro.codigo).toBe("ALIQUOTAS_NOMINAIS_NAO_ADMITIDAS_2026");
  });

  it("2027 sem alíquotas: 200 com proposta INDETERMINADA e sem ranking", async () => {
    const j = await (await post(entrada({ dataFatoGerador: "2027-03-10" }))).json();
    expect(j.propostas.every((p: { status: string }) => p.status === "INDETERMINADO")).toBe(true);
    expect(j.ranking.disponivel).toBe(false);
  });

  it("415 sem JSON e 400 com JSON inválido", async () => {
    expect((await post("x", { "content-type": "text/plain" })).status).toBe(415);
    expect((await post("{", { "content-type": "application/json" })).status).toBe(400);
  });
});
