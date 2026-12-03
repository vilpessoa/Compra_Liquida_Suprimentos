import { getAdapters } from "@/lib/adapters/registry";
import type { OperacaoInput } from "@/lib/ports/rtc-dto";
import { erro, json, lerJson, tratarExcecao } from "../_lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * POST /api/calcular[?modo=observabilidade|regime-geral] — repasse do OperacaoInput OFICIAL ao TaxEnginePort.
 * Devolve o status HTTP e o corpo do motor (400/404/422 de negócio inclusive) e os headers x-calc-* /
 * x-warning-dados-simulados. Padrão: observabilidade (erros por item, HTTP 200). `MotorLocalNaoValidadoError` => 501.
 */
export async function POST(req: Request) {
  try {
    const modo = new URL(req.url).searchParams.get("modo") ?? "observabilidade";
    if (modo !== "observabilidade" && modo !== "regime-geral") return erro(400, "MODO_INVALIDO", 'modo deve ser "observabilidade" ou "regime-geral".');
    const corpo = await lerJson(req);
    if (!corpo.ok) return corpo.resposta;
    if (typeof corpo.valor !== "object" || corpo.valor === null || Array.isArray(corpo.valor)) {
      return erro(400, "ENTRADA_INVALIDA", "O corpo deve ser o objeto OperacaoInput oficial.");
    }
    const motor = getAdapters().taxEngine;
    const op = corpo.valor as OperacaoInput;
    const r = modo === "regime-geral" ? await motor.calcularRegimeGeral(op) : await motor.calcularObservabilidade(op);
    const h: Record<string, string> = {};
    for (const [k, v] of Object.entries(r.headers)) if (typeof v === "string") h[k] = v;
    return json(r.status, r.body, h);
  } catch (e) {
    return tratarExcecao("calcular", e);
  }
}
