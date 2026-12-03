import { getAdapters } from "@/lib/adapters/registry";
import type { OperacaoSimplesInput, OperacaoSimplesNaoAssistidaInput } from "@/lib/ports/simples-engine";
import { erro, json, lerJson, tratarExcecao } from "../_lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * POST /api/simples[?contrato=nao-assistido|classico] — repasse da entrada OFICIAL ao SimplesEnginePort
 * (padrão: nao-assistido = linha `aliquotasEfetivas`; classico = alíquotas por item). Devolve status e corpo do motor.
 */
export async function POST(req: Request) {
  try {
    const contrato = new URL(req.url).searchParams.get("contrato") ?? "nao-assistido";
    if (contrato !== "nao-assistido" && contrato !== "classico") return erro(400, "CONTRATO_INVALIDO", 'contrato deve ser "nao-assistido" ou "classico".');
    const corpo = await lerJson(req);
    if (!corpo.ok) return corpo.resposta;
    if (typeof corpo.valor !== "object" || corpo.valor === null || Array.isArray(corpo.valor)) {
      return erro(400, "ENTRADA_INVALIDA", "O corpo deve ser o objeto de operação oficial do Simples Nacional.");
    }
    const motor = getAdapters().simplesEngine;
    const r =
      contrato === "classico"
        ? await motor.calcularClassico(corpo.valor as OperacaoSimplesInput)
        : await motor.calcularNaoAssistido(corpo.valor as OperacaoSimplesNaoAssistidaInput);
    return json(r.status, r.body, r.headers ?? {});
  } catch (e) {
    return tratarExcecao("simples", e);
  }
}
