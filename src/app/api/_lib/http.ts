/**
 * Utilitários comuns das API Routes de Suprimentos.
 * Regras: runtime Node, `Cache-Control: no-store`, nada de conteúdo da requisição em log (em falhas inesperadas: nome, mensagem truncada e 1ª linha do stack),
 * validação de entrada com zod e erros no formato { erro: { codigo, mensagem, campo?, detalhes? } }.
 */
import { NextResponse } from "next/server";
import type { ZodError, ZodType } from "zod";
import { ErroEntrada } from "@/lib/procurement/tipos";

export const NO_STORE = { "Cache-Control": "no-store" } as const;

export function json(status: number, corpo: unknown, headers: Record<string, string> = {}): NextResponse {
  return NextResponse.json(corpo, { status, headers: { ...NO_STORE, ...headers } });
}

export function erro(status: number, codigo: string, mensagem: string, extra: Record<string, unknown> = {}): NextResponse {
  return json(status, { erro: { codigo, mensagem, ...extra } });
}

export const LIMITE_JSON_BYTES = 2 * 1024 * 1024;

/** Lê o corpo JSON com limite de tamanho. Devolve a resposta de erro pronta ou o valor. */
export async function lerJson(req: Request, limite = LIMITE_JSON_BYTES): Promise<{ ok: true; valor: unknown } | { ok: false; resposta: NextResponse }> {
  const tipo = (req.headers.get("content-type") ?? "").toLowerCase();
  if (!tipo.includes("application/json")) {
    return { ok: false, resposta: erro(415, "TIPO_NAO_SUPORTADO", 'Use Content-Type: application/json.') };
  }
  const declarado = Number(req.headers.get("content-length") ?? 0);
  if (declarado > limite) return { ok: false, resposta: erro(413, "CORPO_GRANDE_DEMAIS", `Corpo acima do limite de ${limite} bytes.`) };
  let texto: string;
  try {
    texto = await req.text();
  } catch {
    return { ok: false, resposta: erro(400, "CORPO_ILEGIVEL", "Não foi possível ler o corpo da requisição.") };
  }
  if (Buffer.byteLength(texto, "utf8") > limite) return { ok: false, resposta: erro(413, "CORPO_GRANDE_DEMAIS", `Corpo acima do limite de ${limite} bytes.`) };
  try {
    return { ok: true, valor: JSON.parse(texto) };
  } catch {
    return { ok: false, resposta: erro(400, "JSON_INVALIDO", "JSON inválido.") };
  }
}

function detalhesZod(e: ZodError): Array<{ campo: string; mensagem: string }> {
  return e.issues.map((i) => ({ campo: i.path.map(String).join(".") || "(raiz)", mensagem: i.message }));
}

export function validar<T>(schema: ZodType<T>, valor: unknown): { ok: true; dados: T } | { ok: false; resposta: NextResponse } {
  const r = schema.safeParse(valor);
  if (r.success) return { ok: true, dados: r.data };
  return {
    ok: false,
    resposta: erro(400, "ENTRADA_INVALIDA", "Entrada inválida.", { detalhes: detalhesZod(r.error) }),
  };
}

/**
 * Resumo seguro de um erro para log: nome, code (fs), mensagem (sem quebras, até 200 chars) e a primeira linha de stack.
 * Erros de fs/xmllint não carregam conteúdo do documento; a truncagem é uma salvaguarda.
 */
export function descreverErro(e: unknown): string {
  if (!(e instanceof Error)) return "desconhecido";
  const c = (e as unknown as { code?: unknown }).code;
  const code = typeof c === "string" ? ` [${c}]` : "";
  const msg = e.message.replace(/\s+/g, " ").trim().slice(0, 200);
  const frame = (e.stack ?? "").split("\n").find((l) => l.trim().startsWith("at "))?.trim().slice(0, 200);
  return `${e.name}${code}: ${msg}${frame ? ` | ${frame}` : ""}`;
}

/** Traduz exceções para respostas; NUNCA devolve nem loga o conteúdo da requisição. */
export function tratarExcecao(rota: string, e: unknown): NextResponse {
  if (e instanceof ErroEntrada) {
    return erro(422, e.codigo, e.message, e.campo ? { campo: e.campo } : {});
  }
  if (e instanceof Error && e.name === "MotorLocalNaoValidadoError") {
    return erro(501, "MOTOR_LOCAL_NAO_VALIDADO", "O motor local não garante fidelidade ao motor oficial para esta entrada. Use o motor oficial (TAX_ENGINE=rfb-http / SIMPLES_ENGINE=rfb-http) ou bloqueie a decisão.");
  }
  if (e instanceof Error && e.name === "ValidadorXsdIndisponivelError") {
    console.error(`${rota}: validador XSD indisponível: ${descreverErro(e)}`);
    return erro(503, "VALIDADOR_XSD_INDISPONIVEL", "O validador de XSD está temporariamente indisponível. Tente novamente em instantes.");
  }
  console.error(`${rota}: falha inesperada: ${descreverErro(e)}`);
  return erro(500, "ERRO_INTERNO", "Falha interna ao processar a requisição.");
}

export const RE_DATA = /^\d{4}-\d{2}-\d{2}$/;
export function dataValida(s: string): boolean {
  if (!RE_DATA.test(s)) return false;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s;
}
