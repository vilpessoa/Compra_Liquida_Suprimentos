import { describe, expect, it } from "vitest";
import { createNfeConsulta, GenericRestNfeConsulta, NotConfiguredNfeConsulta } from "./index";

describe("createNfeConsulta — contrato do provedor por variáveis de ambiente", () => {
  it("sem URL ou chave usa o adapter não configurado", () => {
    expect(createNfeConsulta({})).toBeInstanceOf(NotConfiguredNfeConsulta);
  });

  it("aplica caminho, cabeçalho e prefixo informados", async () => {
    const chamadas: Array<{ url: string; headers: Headers }> = [];
    const fetchFalso: typeof fetch = async (input, init) => {
      chamadas.push({ url: String(input), headers: new Headers(init?.headers) });
      return new Response("<nfeProc/>", { status: 200, headers: { "content-type": "application/xml" } });
    };
    const motor = createNfeConsulta({
      NFE_API_URL: "https://provedor.invalid",
      NFE_API_KEY: "k",
      NFE_API_PATH: "/v2/documentos/{chave}/xml",
      NFE_API_AUTH_HEADER: "X-Api-Key",
      NFE_API_AUTH_PREFIX: "",
    }, fetchFalso);
    expect(motor).toBeInstanceOf(GenericRestNfeConsulta);
    await motor.consultarXml("1".repeat(44)).catch(() => undefined);
    expect(chamadas).toHaveLength(1);
    expect(chamadas[0].url).toBe(`https://provedor.invalid/v2/documentos/${"1".repeat(44)}/xml`);
    expect(chamadas[0].headers.get("X-Api-Key")).toBe("k");
  });

  it("rejeita timeout inválido", () => {
    expect(() => createNfeConsulta({ NFE_API_URL: "https://p.invalid", NFE_API_KEY: "k", NFE_API_TIMEOUT_MS: "abc" })).toThrow(/NFE_API_TIMEOUT_MS/);
  });
});
