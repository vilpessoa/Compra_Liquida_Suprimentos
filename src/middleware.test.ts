import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { COOKIE_ACESSO, valorDoCookie } from "@/app/api/_lib/acesso";
import { middleware } from "./middleware";

const req = (path: string, init: { headers?: Record<string, string> } = {}) =>
  new NextRequest(`http://localhost${path}`, { headers: init.headers });
const passou = (r: Response) => r.headers.get("x-middleware-next") === "1";

afterEach(() => vi.unstubAllEnvs());

describe("middleware de acesso", () => {
  it("sem PORTAL_ACCESS_TOKEN não faz nada (API e páginas)", async () => {
    vi.stubEnv("PORTAL_ACCESS_TOKEN", "");
    expect(passou(await middleware(req("/api/calcular")))).toBe(true);
    expect(passou(await middleware(req("/equalizador")))).toBe(true);
  });

  describe("com PORTAL_ACCESS_TOKEN", () => {
    const TOKEN = "segredo-de-teste";

    it("401 ACESSO_NEGADO em /api/* sem credencial", async () => {
      vi.stubEnv("PORTAL_ACCESS_TOKEN", TOKEN);
      const r = await middleware(req("/api/calcular"));
      expect(r.status).toBe(401);
      expect((await r.json()).erro.codigo).toBe("ACESSO_NEGADO");
    });

    it("401 com Bearer errado", async () => {
      vi.stubEnv("PORTAL_ACCESS_TOKEN", TOKEN);
      expect((await middleware(req("/api/calcular", { headers: { authorization: "Bearer outro" } }))).status).toBe(401);
    });

    it("passa com Bearer correto", async () => {
      vi.stubEnv("PORTAL_ACCESS_TOKEN", TOKEN);
      expect(passou(await middleware(req("/api/calcular", { headers: { authorization: `Bearer ${TOKEN}` } })))).toBe(true);
    });

    it("passa com cookie válido; recusa cookie inválido ou o token em claro", async () => {
      vi.stubEnv("PORTAL_ACCESS_TOKEN", TOKEN);
      const valor = await valorDoCookie(TOKEN);
      expect(valor).not.toContain(TOKEN);
      expect(passou(await middleware(req("/api/calcular", { headers: { cookie: `${COOKIE_ACESSO}=${valor}` } })))).toBe(true);
      expect((await middleware(req("/api/calcular", { headers: { cookie: `${COOKIE_ACESSO}=${TOKEN}` } }))).status).toBe(401);
      expect((await middleware(req("/api/calcular", { headers: { cookie: `${COOKIE_ACESSO}=abc` } }))).status).toBe(401);
    });

    it("redireciona páginas para /acesso sem cookie; com cookie passa", async () => {
      vi.stubEnv("PORTAL_ACCESS_TOKEN", TOKEN);
      const r = await middleware(req("/equalizador"));
      expect(r.status).toBe(307);
      const loc = new URL(r.headers.get("location")!);
      expect(loc.pathname).toBe("/acesso");
      expect(loc.searchParams.get("proximo")).toBe("/equalizador");
      const valor = await valorDoCookie(TOKEN);
      expect(passou(await middleware(req("/equalizador", { headers: { cookie: `${COOKIE_ACESSO}=${valor}` } })))).toBe(true);
    });

    it("isenta /acesso, /api/acesso, assets e favicon", async () => {
      vi.stubEnv("PORTAL_ACCESS_TOKEN", TOKEN);
      for (const p of ["/acesso", "/api/acesso", "/_next/static/x.js", "/wasm/danfse.wasm", "/xsd/a.xsd", "/favicon.ico"]) {
        expect(passou(await middleware(req(p))), p).toBe(true);
      }
    });
  });
});
