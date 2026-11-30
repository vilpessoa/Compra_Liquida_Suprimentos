import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { aplicarLimite, ipDe, resetRateLimit } from "./rate-limit";

const req = (ip?: string) => new Request("http://localhost/api/x", { method: "POST", headers: ip ? { "x-forwarded-for": ip } : {} });

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
  resetRateLimit();
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
});

describe("rate limit", () => {
  it("desligado sem RATE_LIMIT_PER_MIN", () => {
    vi.stubEnv("RATE_LIMIT_PER_MIN", "");
    for (let i = 0; i < 50; i++) expect(aplicarLimite(req("1.1.1.1"))).toBeNull();
  });

  it("bloqueia acima do limite com 429, LIMITE_EXCEDIDO e Retry-After", async () => {
    vi.stubEnv("RATE_LIMIT_PER_MIN", "2");
    expect(aplicarLimite(req("1.1.1.1"))).toBeNull();
    expect(aplicarLimite(req("1.1.1.1"))).toBeNull();
    vi.advanceTimersByTime(20_000);
    const r = aplicarLimite(req("1.1.1.1"))!;
    expect(r.status).toBe(429);
    expect(r.headers.get("Retry-After")).toBe("40");
    expect((await r.json()).erro.codigo).toBe("LIMITE_EXCEDIDO");
  });

  it("IPs independentes; usa o primeiro IP de x-forwarded-for", () => {
    vi.stubEnv("RATE_LIMIT_PER_MIN", "1");
    expect(aplicarLimite(req("1.1.1.1, 9.9.9.9"))).toBeNull();
    expect(aplicarLimite(req("1.1.1.1"))!.status).toBe(429);
    expect(aplicarLimite(req("2.2.2.2"))).toBeNull();
    expect(ipDe(req())).toBe("desconhecido");
  });

  it("nova janela após 60 s", () => {
    vi.stubEnv("RATE_LIMIT_PER_MIN", "1");
    expect(aplicarLimite(req("1.1.1.1"))).toBeNull();
    expect(aplicarLimite(req("1.1.1.1"))).not.toBeNull();
    vi.advanceTimersByTime(60_000);
    expect(aplicarLimite(req("1.1.1.1"))).toBeNull();
  });

  it("valor inválido desliga", () => {
    vi.stubEnv("RATE_LIMIT_PER_MIN", "abc");
    expect(aplicarLimite(req("1.1.1.1"))).toBeNull();
  });
});
