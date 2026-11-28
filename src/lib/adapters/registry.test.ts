import { afterEach, describe, expect, it, vi } from "vitest";
import { envChoice, getAdapters, resetAdapters } from "./registry";

afterEach(() => {
  vi.unstubAllEnvs();
  resetAdapters();
});

describe("registry de adapters", () => {
  it("getAdapters devolve os adapters padrão e reutiliza a instância enquanto o ambiente não muda", () => {
    const a = getAdapters();
    expect(a.taxEngine.id).toBe("local-rtc");
    expect(a.simplesEngine.id).toBe("local");
    expect(a.referenceData.id).toBe("snapshot");
    expect(a.xmlValidator.id).toBe("xsd-oficial-rfb");
    expect(a.nfeConsulta.configurado()).toBe(false);
    expect(getAdapters()).toBe(a);
  });

  it("recria os adapters quando uma variável relevante muda", () => {
    const a = getAdapters();
    vi.stubEnv("NFE_API_URL", "https://provedor.exemplo");
    vi.stubEnv("NFE_API_KEY", "k");
    const b = getAdapters();
    expect(b).not.toBe(a);
    expect(b.nfeConsulta.configurado()).toBe(true);
  });

  it("valores inválidos falham rápido; rfb-http exige URL", () => {
    vi.stubEnv("REFERENCE_DATA", "banana");
    expect(() => getAdapters()).toThrow(/REFERENCE_DATA/);
    vi.stubEnv("REFERENCE_DATA", "rfb-http");
    vi.stubEnv("RTC_API_URL", "");
    expect(() => getAdapters()).toThrow(/RTC_API_URL/);
    expect(envChoice("NAO_DEFINIDA_XYZ", ["a", "b"] as const, "a")).toBe("a");
  });
});
