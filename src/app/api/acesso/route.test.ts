import { afterEach, describe, expect, it, vi } from "vitest";
import { COOKIE_ACESSO, valorDoCookie } from "../_lib/acesso";
import { DELETE, POST } from "./route";
import { LIMITE_TENTATIVAS_ACESSO_POR_MIN, resetRateLimit } from "../_lib/rate-limit";

afterEach(() => {
  vi.unstubAllEnvs();
  resetRateLimit();
});

const post = (corpo: unknown) =>
  POST(new Request("http://localhost/api/acesso", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(corpo) }));

describe("/api/acesso", () => {
  it("sem PORTAL_ACCESS_TOKEN: 200 sem cookie", async () => {
    vi.stubEnv("PORTAL_ACCESS_TOKEN", "");
    const r = await post({ token: "x" });
    expect(r.status).toBe(200);
    expect(r.headers.get("set-cookie")).toBeNull();
  });

  it("token correto: cookie httpOnly, SameSite=Lax, 8 h, com HMAC (não o token)", async () => {
    vi.stubEnv("PORTAL_ACCESS_TOKEN", "segredo-de-teste");
    const r = await post({ token: "segredo-de-teste" });
    expect(r.status).toBe(200);
    const c = r.headers.get("set-cookie")!;
    expect(c).toContain(`${COOKIE_ACESSO}=${await valorDoCookie("segredo-de-teste")}`);
    expect(c).not.toContain("segredo-de-teste");
    expect(c).toMatch(/HttpOnly/i);
    expect(c).toMatch(/SameSite=lax/i);
    expect(c).toMatch(/Max-Age=28800/i);
    expect(c).not.toMatch(/Secure/i); // NODE_ENV=test
  });

  it("Secure em produção", async () => {
    vi.stubEnv("PORTAL_ACCESS_TOKEN", "t");
    vi.stubEnv("NODE_ENV", "production");
    expect((await post({ token: "t" })).headers.get("set-cookie")).toMatch(/Secure/i);
  });

  it("token errado: 401 ACESSO_NEGADO sem cookie", async () => {
    vi.stubEnv("PORTAL_ACCESS_TOKEN", "segredo-de-teste");
    const r = await post({ token: "errado" });
    expect(r.status).toBe(401);
    expect((await r.json()).erro.codigo).toBe("ACESSO_NEGADO");
    expect(r.headers.get("set-cookie")).toBeNull();
  });

  it("corpo inválido: 400", async () => {
    vi.stubEnv("PORTAL_ACCESS_TOKEN", "t");
    expect((await post({})).status).toBe(400);
  });

  it("DELETE remove o cookie", async () => {
    const r = await DELETE();
    expect(r.status).toBe(200);
    expect(r.headers.get("set-cookie")).toMatch(/Max-Age=0/i);
  });

  it("limita tentativas por IP mesmo sem RATE_LIMIT_PER_MIN (força bruta)", async () => {
    vi.stubEnv("PORTAL_ACCESS_TOKEN", "segredo-de-teste");
    vi.stubEnv("RATE_LIMIT_PER_MIN", "");
    for (let i = 0; i < LIMITE_TENTATIVAS_ACESSO_POR_MIN; i++) expect((await post({ token: "errado" })).status).toBe(401);
    const r = await post({ token: "segredo-de-teste" });
    expect(r.status).toBe(429);
    expect(r.headers.get("Retry-After")).not.toBeNull();
  });
});
