import { getAdapters } from "@/lib/adapters/registry";
import { erro, json } from "../_lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/health — adapters ativos e proveniência. Nunca devolve segredos (chaves, URLs com credenciais). */
export async function GET() {
  try {
    const a = getAdapters();
    return json(200, {
      status: "ok",
      adapters: {
        motorRegimeRegular: a.taxEngine.id,
        motorSimples: a.simplesEngine.id,
        dadosReferencia: a.referenceData.id,
        validadorXml: a.xmlValidator.id,
        consultaNfe: { id: a.nfeConsulta.id, configurado: a.nfeConsulta.configurado() },
        extratorPropostas: { id: a.quoteExtractor.id, tipo: a.quoteExtractor.tipo },
      },
      proveniencia: a.referenceData.proveniencia(),
    });
  } catch (e) {
    // Mensagem de configuração (nomes de variáveis), sem valores.
    return erro(503, "CONFIGURACAO_INVALIDA", e instanceof Error ? e.message.replace(/https?:\/\/\S+/g, "<url>") : "Configuração inválida de adapters.");
  }
}
