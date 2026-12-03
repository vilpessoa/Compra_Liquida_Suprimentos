import { getAdapters } from "@/lib/adapters/registry";
import { equalizar, entradaEqualizadorSchema, type EntradaEqualizador } from "@/lib/procurement";
import { json, lerJson, tratarExcecao, validar } from "../_lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * POST /api/equalizar — Equalizador de propostas (até 3).
 * Entrada: EntradaEqualizador (ver src/lib/procurement/tipos.ts): dataFatoGerador, compradorRegime, compradorUf,
 * compradorMunicipioIbge (destino = local de incidência do IBS), finalidadeUsoConsumoPessoal, aliquotasNominaisInformadas?
 * (valor + citação), propostas[]. Saída: ResultadoEqualizador + proveniencia da base de referência.
 * Fase 2 (opcional, retrocompatível; ADR-006): regraClassificacao; por proposta simularHibrido, precoRenegociadoHibrido,
 * volumeAnualEstimado, criticidade, decisaoComprador/justificativaDecisao, verificacaoFiscalComprador. Saída por proposta:
 * comparacaoRegime, simulacaoHibrida, impacto, classificacao, avisoSituacaoFiscal (valores não determináveis = "INDETERMINADO").
 * 400 entrada malformada (zod) · 422 regra de entrada (ErroEntrada: município, data, citação ...) · 415/413 corpo.
 */
export async function POST(req: Request) {
  try {
    const corpo = await lerJson(req);
    if (!corpo.ok) return corpo.resposta;
    const v = validar(entradaEqualizadorSchema, corpo.valor);
    if (!v.ok) return v.resposta;
    const a = getAdapters();
    const resultado = await equalizar(v.dados as EntradaEqualizador, {
      taxEngine: a.taxEngine,
      simplesEngine: a.simplesEngine,
      referenceData: a.referenceData,
    });
    return json(200, { ...resultado, proveniencia: a.referenceData.proveniencia() });
  } catch (e) {
    return tratarExcecao("equalizar", e);
  }
}
