import { getAdapters } from "@/lib/adapters/registry";
import { dataValida, erro, json, tratarExcecao } from "../../_lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/referencia/ncm-nbs?q=<código ou descrição>&data=AAAA-MM-DD[&tipo=NCM|NBS][&limite=1..100]
 * Códigos/descrições vigentes NA DATA (a data é obrigatória: nada é presumido).
 */
export async function GET(req: Request) {
  try {
    const p = new URL(req.url).searchParams;
    const q = p.get("q")?.trim() ?? "";
    const data = p.get("data") ?? "";
    const tipo = p.get("tipo");
    if (q.length < 2) return erro(400, "TERMO_OBRIGATORIO", 'Informe "?q=" com ao menos 2 caracteres (código ou descrição).');
    if (!dataValida(data)) return erro(400, "DATA_INVALIDA", 'Informe "?data=AAAA-MM-DD" (data do fato gerador).');
    if (tipo !== null && tipo !== "NCM" && tipo !== "NBS") return erro(400, "TIPO_INVALIDO", 'tipo deve ser "NCM" ou "NBS".');
    const limite = Math.min(100, Math.max(1, Number(p.get("limite") ?? 20) || 20));
    const r = getAdapters().referenceData;
    return json(200, { itens: await r.buscarNcmNbs(q, data, limite, tipo ?? undefined), data, proveniencia: r.proveniencia() });
  } catch (e) {
    return tratarExcecao("referencia/ncm-nbs", e);
  }
}
