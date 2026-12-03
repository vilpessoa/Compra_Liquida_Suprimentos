/**
 * Proteção de acesso opt-in (PORTAL_ACCESS_TOKEN). Somente Web Crypto: roda no runtime edge do middleware
 * e no runtime Node das rotas. O token nunca é logado nem guardado em claro no cookie.
 */
export const COOKIE_ACESSO = "cl_acesso";
export const COOKIE_MAX_AGE_S = 8 * 60 * 60;
const CHAVE_DERIVACAO = "cl-acesso-v1";

/** Token configurado, ou null quando a proteção está desligada (variável ausente ou vazia). */
export function tokenConfigurado(): string | null {
  const t = process.env.PORTAL_ACCESS_TOKEN;
  return t && t.length > 0 ? t : null;
}

const hex = (buf: ArrayBuffer) => Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");

/** HMAC-SHA256(token, "cl-acesso-v1") em hexadecimal: valor do cookie. */
export async function valorDoCookie(token: string): Promise<string> {
  const enc = new TextEncoder();
  const chave = await crypto.subtle.importKey("raw", enc.encode(token), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(await crypto.subtle.sign("HMAC", chave, enc.encode(CHAVE_DERIVACAO)));
}

/** Comparação em tempo constante de duas strings de mesmo tamanho (o HMAC tem tamanho fixo). */
function iguais(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/**
 * Confere um token candidato (Bearer ou corpo do formulário) em tempo constante: compara os HMAC de ambos,
 * que têm tamanho fixo, sem vazar o tamanho do token real.
 */
export async function tokenValido(candidato: string, token: string): Promise<boolean> {
  const [a, b] = await Promise.all([valorDoCookie(candidato), valorDoCookie(token)]);
  return iguais(a, b);
}

/** Confere o valor do cookie `cl_acesso` contra o HMAC esperado. */
export async function cookieValido(valor: string | undefined, token: string): Promise<boolean> {
  if (!valor) return false;
  return iguais(valor, await valorDoCookie(token));
}
