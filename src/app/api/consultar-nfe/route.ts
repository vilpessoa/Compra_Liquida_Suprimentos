import { z } from "zod";
import { getAdapters } from "@/lib/adapters/registry";
import { analisarChaveAcesso } from "@/lib/nfe/chave-acesso";
import { aplicarLimite } from "../_lib/rate-limit";
import { erro, json, lerJson, tratarExcecao, validar } from "../_lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const corpoSchema = z.object({ chave: z.string().min(1) }).strict();

/**
 * POST /api/consultar-nfe { chave }
 * Valida a chave (44 dígitos + DV módulo 11). Se a consulta externa não está configurada (NFE_API_URL/NFE_API_KEY):
 * 200 { configurado: false, mensagem }. Configurada: 200 { configurado: true, status: "OK", chave, xml } ou
 * { configurado: true, status: "INDETERMINADO", codigo, mensagem, acao }.
 */
export async function POST(req: Request) {
  const limitada = aplicarLimite(req);
  if (limitada) return limitada;
  try {
    const corpo = await lerJson(req, 16 * 1024);
    if (!corpo.ok) return corpo.resposta;
    const v = validar(corpoSchema, corpo.valor);
    if (!v.ok) return v.resposta;
    const a = analisarChaveAcesso(v.dados.chave);
    if (!a.tamanhoValido) return erro(400, "CHAVE_TAMANHO_INVALIDO", "A chave de acesso deve ter 44 dígitos.");
    if (!a.dvValido) {
      return erro(422, "CHAVE_DV_INVALIDO", `Dígito verificador inválido: informado ${a.chave[43]}, calculado ${a.dvCalculado}.`);
    }
    const consulta = getAdapters().nfeConsulta;
    if (!consulta.configurado()) {
      return json(200, {
        configurado: false,
        chave: a.chave,
        mensagem:
          "Consulta de NF-e por chave não configurada neste ambiente (NFE_API_URL/NFE_API_KEY). Anexe o XML da NF-e para auditar.",
      });
    }
    const r = await consulta.consultarXml(a.chave);
    return json(200, { configurado: true, chave: a.chave, ...r });
  } catch (e) {
    return tratarExcecao("consultar-nfe", e);
  }
}
