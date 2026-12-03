import { describe, expect, it } from "vitest";
import { dataHoraDocumento } from "./format";

describe("dataHoraDocumento", () => {
  it("mantém a hora escrita no documento, sem converter fuso", () => {
    expect(dataHoraDocumento("2026-11-17T10:56:18-03:00")).toBe("17/11/2026 10:56:18 (UTC−03:00)");
  });
  it("aceita Z e devolve o texto original quando não reconhece", () => {
    expect(dataHoraDocumento("2026-01-02T03:04:05Z")).toBe("02/01/2026 03:04:05 (UTC)");
    expect(dataHoraDocumento("ontem")).toBe("ontem");
  });
});
