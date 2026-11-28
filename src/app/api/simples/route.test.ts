import { describe, expect, it } from "vitest";
import { POST } from "./route";

const base = { id: "t", versao: "3.0.0", data: "2027-06-30", tpDoc: "55", CRT: "1" };
const post = (corpo: unknown, qs = "") =>
  POST(new Request(`http://x/api/simples${qs}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corpo) }));

describe("POST /api/simples (repasse ao SimplesEnginePort)", () => {
  it("não assistido sem aliquotasEfetivas: 422 VSN-039 (nada é presumido)", async () => {
    const res = await post({ ...base, itens: [{ numero: 1, cAtivSN: "01", cClassTrib: "000001", baseCalculo: "1000.00", valorImpostoSeletivo: "0.00" }] });
    expect(res.status).toBe(422);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect((await res.json()).errors[0].code).toBe("VSN-039");
  });

  it("não assistido com alíquotas efetivas e contrato clássico", async () => {
    const item = { numero: 1, cAtivSN: "01", cClassTrib: "000001", baseCalculo: "1000.00", valorImpostoSeletivo: "0.00" };
    const na = await post({ ...base, aliquotasEfetivas: { fatorR: true, anexoI: { pCBSSN: "1.1612", pIBSSN: "0.0129" } }, itens: [item] });
    expect(na.status).toBe(200);
    expect((await na.json()).objetos[0].tribCalc).toMatchObject({ vCBSSN: "11.61", vIBSSN: "0.13" });
    const cl = await post({ ...base, itens: [{ ...item, pIBSSN: "1.25", pCBSSN: "2.75" }] }, "?contrato=classico");
    expect(cl.status).toBe(200);
    expect((await cl.json()).objetos[0].estadoItem).toBe("CALCULADO");
  });

  it("400 contrato inválido / corpo inválido; 415", async () => {
    expect((await post(base, "?contrato=x")).status).toBe(400);
    expect((await post("texto")).status).toBe(400);
    expect((await POST(new Request("http://x/api/simples", { method: "POST", headers: { "content-type": "text/plain" }, body: "x" }))).status).toBe(415);
  });
});
