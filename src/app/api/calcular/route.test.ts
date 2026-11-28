import { describe, expect, it } from "vitest";
import { POST } from "./route";

const op = {
  id: "t", versao: "1.0.0", dhFatoGerador: "2026-06-15T10:00:00-03:00", municipio: 3550308, tpDoc: 55,
  itens: [{ numero: 1, ncm: "76071120", cst: "000", cClassTrib: "000001", baseCalculo: 100 }],
};
const post = (corpo: unknown, qs = "") =>
  POST(new Request(`http://x/api/calcular${qs}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corpo) }));

describe("POST /api/calcular (repasse ao TaxEnginePort)", () => {
  it("200 observabilidade: corpo oficial + headers x-calc-*", async () => {
    const res = await post(op);
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("x-calc-db-version")).toBe("V0073");
    const j = await res.json();
    expect(j.objetos[0]).toMatchObject({ nObj: 1, estadoItem: "CALCULADO" });
    expect(j.objetos[0].tribCalc.IBSCBS.gIBSCBS.gCBS.vCBS).toBe("0.90");
  });

  it("regime-geral e erro de negócio do motor repassado com seu status (400/422)", async () => {
    const ok = await post(op, "?modo=regime-geral");
    expect(ok.status).toBe(200);
    expect((await ok.json()).objetos[0].calculoSimulado).toBe(false);
    const ruim = await post({ ...op, municipio: 1 });
    expect(ruim.status).toBe(422);
  });

  it("400 modo inválido ou corpo que não é objeto; 415", async () => {
    expect((await post(op, "?modo=x")).status).toBe(400);
    expect((await post([1])).status).toBe(400);
    expect((await POST(new Request("http://x/api/calcular", { method: "POST", headers: { "content-type": "text/plain" }, body: "x" }))).status).toBe(415);
  });
});
