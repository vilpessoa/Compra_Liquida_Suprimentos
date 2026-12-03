import { getAdapters } from "@/lib/adapters/registry";
import { dataValida, erro, json, tratarExcecao } from "../../_lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/referencia/classificacoes?codigo=<NCM 8 dígitos | NBS 9 dígitos>&data=AAAA-MM-DD
 * cClassTrib vinculadas pela regra oficial do motor (tpDoc 55 para NCM, 91 para NBS), cada uma com CST, descrição,
 * tipo de alíquota, percentuais de redução vigentes, flags de crédito e fundamentação legal oficial.
 * Resposta 200 com { status: "OK", classificacoes } ou { status: "INDETERMINADO", codigo, mensagem, acao } (bloqueia a decisão).
 */
export async function GET(req: Request) {
  try {
    const p = new URL(req.url).searchParams;
    const codigo = p.get("codigo")?.trim() ?? "";
    const data = p.get("data") ?? "";
    if (!codigo) return erro(400, "CODIGO_OBRIGATORIO", 'Informe "?codigo=" (NCM com 8 ou NBS com 9 dígitos).');
    if (!dataValida(data)) return erro(400, "DATA_INVALIDA", 'Informe "?data=AAAA-MM-DD" (data do fato gerador).');
    const r = getAdapters().referenceData;
    return json(200, await r.classificacoesPorNcmNbs(codigo, data));
  } catch (e) {
    return tratarExcecao("referencia/classificacoes", e);
  }
}
