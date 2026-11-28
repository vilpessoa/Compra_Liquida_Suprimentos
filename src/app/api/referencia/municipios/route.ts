import { getAdapters } from "@/lib/adapters/registry";
import { erro, json, tratarExcecao } from "../../_lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/referencia/municipios?uf=SP — municípios da UF (tabela oficial MUNICIPIO; código IBGE). */
export async function GET(req: Request) {
  try {
    const uf = new URL(req.url).searchParams.get("uf")?.trim().toUpperCase() ?? "";
    if (!/^[A-Z]{2}$/.test(uf)) return erro(400, "UF_OBRIGATORIA", 'Informe a UF (2 letras) em "?uf=".');
    const r = getAdapters().referenceData;
    if (!(await r.listarUfs()).some((u) => u.sigla === uf)) return erro(404, "UF_NAO_ENCONTRADA", `UF ${uf} não consta da tabela oficial.`);
    return json(200, { uf, municipios: await r.listarMunicipios(uf), proveniencia: r.proveniencia() });
  } catch (e) {
    return tratarExcecao("referencia/municipios", e);
  }
}
