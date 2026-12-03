import { afterEach, describe, expect, it, vi } from "vitest";
import { resetAdapters } from "@/lib/adapters/registry";
import { GET } from "./route";

afterEach(() => {
  vi.unstubAllEnvs();
  resetAdapters();
});

describe("GET /api/health", () => {
  it("adapters ativos e proveniência, sem segredos", async () => {
    vi.stubEnv("NFE_API_URL", "https://provedor.exemplo");
    vi.stubEnv("NFE_API_KEY", "segredo-de-teste");
    vi.stubEnv("LLM_API_KEY", "outro-segredo");
    resetAdapters();
    const res = await GET();
    const texto = await res.text();
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const j = JSON.parse(texto);
    expect(j.adapters).toMatchObject({
      motorRegimeRegular: "local-rtc",
      motorSimples: "local",
      dadosReferencia: "snapshot",
      validadorXml: "xsd-oficial-rfb",
      consultaNfe: { configurado: true },
    });
    expect(j.proveniencia.versao).toMatch(/^[0-9a-f]{40}\+base:V\d{4}$/);
    expect(texto).not.toContain("segredo-de-teste");
    expect(texto).not.toContain("outro-segredo");
    expect(texto).not.toContain("provedor.exemplo");
  });

  it("configuração inválida: 503 com a causa (sem valores de URL)", async () => {
    vi.stubEnv("TAX_ENGINE", "rfb-http");
    vi.stubEnv("RTC_API_URL", "");
    resetAdapters();
    const res = await GET();
    expect(res.status).toBe(503);
    expect((await res.json()).erro.codigo).toBe("CONFIGURACAO_INVALIDA");
  });
});
