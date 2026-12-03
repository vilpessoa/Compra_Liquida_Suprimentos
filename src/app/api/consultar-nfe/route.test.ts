import { afterEach, describe, expect, it, vi } from "vitest";
import { resetAdapters } from "@/lib/adapters/registry";
import { calcularDvChaveAcesso } from "@/lib/nfe/chave-acesso";
import { chaveDoId, lerFixtureNfe } from "@/lib/nfe/fixtures-oficiais";
import { POST } from "./route";

const base43 = chaveDoId(lerFixtureNfe("nfe/valido/nota/nfe_valido.xml")).slice(0, 43);
const CHAVE_VALIDA = base43 + calcularDvChaveAcesso(base43);
const CHAVE_DV_RUIM = chaveDoId(lerFixtureNfe("nfe/valido/nota/nfe_valido.xml")); // DV inválido (achado da auditoria)

const post = (corpo: unknown) =>
  POST(new Request("http://x/api/consultar-nfe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corpo) }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  resetAdapters();
});

describe("POST /api/consultar-nfe", () => {
  it("chave válida e consulta não configurada: 200 { configurado:false, mensagem }", async () => {
    vi.stubEnv("NFE_API_URL", "");
    vi.stubEnv("NFE_API_KEY", "");
    const res = await post({ chave: CHAVE_VALIDA });
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const j = await res.json();
    expect(j.configurado).toBe(false);
    expect(j.mensagem).toContain("NFE_API_URL");
  });

  it("valida a chave: tamanho (400) e DV (422), antes de qualquer consulta", async () => {
    expect((await post({ chave: "123" })).status).toBe(400);
    const r = await post({ chave: CHAVE_DV_RUIM });
    expect(r.status).toBe(422);
    expect((await r.json()).erro.codigo).toBe("CHAVE_DV_INVALIDO");
    expect((await post({})).status).toBe(400);
  });

  it("configurada: repassa o resultado do provedor (aqui, 404 => INDETERMINADO) sem expor a chave de API", async () => {
    vi.stubEnv("NFE_API_URL", "https://provedor.exemplo");
    vi.stubEnv("NFE_API_KEY", "segredo-de-teste");
    vi.stubGlobal("fetch", async () => new Response("", { status: 404 }));
    resetAdapters();
    const res = await post({ chave: CHAVE_VALIDA });
    const texto = await res.text();
    expect(res.status).toBe(200);
    expect(JSON.parse(texto)).toMatchObject({ configurado: true, status: "INDETERMINADO", codigo: "NFE_NAO_ENCONTRADA" });
    expect(texto).not.toContain("segredo-de-teste");
  });
});
