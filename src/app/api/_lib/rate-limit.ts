import type { NextResponse } from "next/server";
import { erro } from "./http";

/**
 * Limite de taxa OPT-IN: janela fixa de 60 s, em memória, por IP.
 * RATE_LIMIT_PER_MIN (inteiro > 0); sem a variável (ou inválida) o limite fica DESLIGADO.
 *
 * ATENÇÃO: o estado vive na memória do processo. Na Vercel (serverless) cada instância tem o seu contador,
 * então o limite é aproximado e por instância. Para limite global use o proxy/WAF corporativo.
 * O IP vem do primeiro valor de `x-forwarded-for` (confiável só atrás de proxy que o defina).
 */
const JANELA_MS = 60_000;
const contadores = new Map<string, { inicio: number; usado: number }>();

function limiteConfigurado(): number | null {
  const n = Number(process.env.RATE_LIMIT_PER_MIN);
  return Number.isInteger(n) && n > 0 ? n : null;
}

export function ipDe(req: Request): string {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  return ip || "desconhecido";
}

/** Zera os contadores (testes). */
export function resetRateLimit(): void {
  contadores.clear();
}

/** Devolve a resposta 429 quando o IP excedeu o limite; null quando pode seguir (ou limite desligado). */
export function aplicarLimite(req: Request): NextResponse | null {
  const limite = limiteConfigurado();
  if (limite === null) return null;
  return contar(req, "geral", limite);
}

/**
 * Tentativas de login em /api/acesso: limite FIXO, sempre ativo quando a proteção está ligada
 * (independe de RATE_LIMIT_PER_MIN), em contador separado, contra força bruta do token.
 */
export const LIMITE_TENTATIVAS_ACESSO_POR_MIN = 10;
export function aplicarLimiteAcesso(req: Request): NextResponse | null {
  return contar(req, "acesso", LIMITE_TENTATIVAS_ACESSO_POR_MIN);
}

function contar(req: Request, espaco: string, limite: number): NextResponse | null {
  const agora = Date.now();
  for (const [k, c] of contadores) if (agora - c.inicio >= JANELA_MS) contadores.delete(k);
  const ip = `${espaco}:${ipDe(req)}`;
  const c = contadores.get(ip) ?? { inicio: agora, usado: 0 };
  c.usado++;
  contadores.set(ip, c);
  if (c.usado <= limite) return null;
  const retry = Math.max(1, Math.ceil((c.inicio + JANELA_MS - agora) / 1000));
  const resp = erro(429, "LIMITE_EXCEDIDO", `Limite de ${limite} requisições por minuto excedido. Tente novamente em ${retry} s.`);
  resp.headers.set("Retry-After", String(retry));
  return resp;
}
