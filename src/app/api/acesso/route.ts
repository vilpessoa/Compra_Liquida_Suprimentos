import { z } from "zod";
import { COOKIE_ACESSO, COOKIE_MAX_AGE_S, tokenConfigurado, tokenValido, valorDoCookie } from "../_lib/acesso";
import { erro, json, lerJson, validar } from "../_lib/http";
import { aplicarLimiteAcesso } from "../_lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const corpoSchema = z.object({ token: z.string().min(1).max(1024) }).strict();

const opcoesCookie = () => ({
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
});

/** POST { token }: valida e define o cookie httpOnly `cl_acesso` (HMAC do token, 8 h). Nunca registra o token. */
export async function POST(req: Request) {
  const token = tokenConfigurado();
  if (!token) return json(200, { ok: true, protegido: false });
  const limitada = aplicarLimiteAcesso(req);
  if (limitada) return limitada;
  const corpo = await lerJson(req, 4 * 1024);
  if (!corpo.ok) return corpo.resposta;
  const v = validar(corpoSchema, corpo.valor);
  if (!v.ok) return v.resposta;
  if (!(await tokenValido(v.dados.token, token))) return erro(401, "ACESSO_NEGADO", "Token de acesso inválido.");
  const resp = json(200, { ok: true, protegido: true });
  resp.cookies.set(COOKIE_ACESSO, await valorDoCookie(token), { ...opcoesCookie(), maxAge: COOKIE_MAX_AGE_S });
  return resp;
}

/** DELETE: remove o cookie (sair). */
export async function DELETE() {
  const resp = json(200, { ok: true });
  resp.cookies.set(COOKIE_ACESSO, "", { ...opcoesCookie(), maxAge: 0 });
  return resp;
}
