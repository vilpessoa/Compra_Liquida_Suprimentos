import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_ACESSO, cookieValido, tokenConfigurado, tokenValido } from "@/app/api/_lib/acesso";

/**
 * Proteção mínima OPT-IN. Sem PORTAL_ACCESS_TOKEN não faz nada (a demonstração segue aberta).
 * Com a variável definida:
 *  - /api/*: exige `Authorization: Bearer <token>` OU o cookie httpOnly `cl_acesso` (HMAC do token); senão 401
 *    { erro: { codigo: "ACESSO_NEGADO", mensagem } }.
 *  - páginas: sem o cookie, redirecionam para /acesso.
 * Isenções: /acesso, /api/acesso (login/logout), /_next, /wasm, /xsd e o favicon.
 * Não substitui SSO nem proxy corporativo (docs/INTERNALIZACAO.md §6.6).
 */
export const config = { matcher: ["/((?!_next/|wasm/|xsd/|favicon.ico).*)"] };

const ISENTAS = ["/acesso", "/api/acesso"];
const isenta = (p: string) => ISENTAS.some((i) => p === i || p.startsWith(`${i}/`));

export async function middleware(req: NextRequest) {
  const token = tokenConfigurado();
  if (!token) return NextResponse.next();

  const { pathname } = req.nextUrl;
  if (isenta(pathname) || pathname.startsWith("/_next/") || pathname.startsWith("/wasm/") || pathname.startsWith("/xsd/") || pathname === "/favicon.ico") {
    return NextResponse.next();
  }

  const cookieOk = await cookieValido(req.cookies.get(COOKIE_ACESSO)?.value, token);
  if (pathname === "/api" || pathname.startsWith("/api/")) {
    if (cookieOk) return NextResponse.next();
    const m = /^Bearer\s+(.+)$/i.exec(req.headers.get("authorization") ?? "");
    if (m && (await tokenValido(m[1].trim(), token))) return NextResponse.next();
    return NextResponse.json(
      { erro: { codigo: "ACESSO_NEGADO", mensagem: "Acesso negado. Envie Authorization: Bearer <token> ou autentique-se em /acesso." } },
      { status: 401, headers: { "Cache-Control": "no-store", "WWW-Authenticate": "Bearer" } },
    );
  }

  if (cookieOk) return NextResponse.next();
  const destino = req.nextUrl.clone();
  destino.pathname = "/acesso";
  destino.search = "";
  if (pathname !== "/") destino.searchParams.set("proximo", pathname);
  return NextResponse.redirect(destino);
}
