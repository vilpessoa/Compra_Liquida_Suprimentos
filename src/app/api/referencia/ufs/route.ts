import { getAdapters } from "@/lib/adapters/registry";
import { json, tratarExcecao } from "../../_lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/referencia/ufs — UFs da tabela oficial (UF). */
export async function GET() {
  try {
    const r = getAdapters().referenceData;
    return json(200, { ufs: await r.listarUfs(), proveniencia: r.proveniencia() });
  } catch (e) {
    return tratarExcecao("referencia/ufs", e);
  }
}
