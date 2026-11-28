import { getAdapters } from "@/lib/adapters/registry";
import { LIMITE_BYTES_XML } from "@/lib/nfe/parser";
import { aliquotasNominaisSchema, auditarNfe, entradaAuditoriaSchema, type EntradaAuditoria } from "@/lib/procurement";
import { erro, json, lerJson, tratarExcecao, validar } from "../_lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

/**
 * POST /api/auditar-nfe
 *  - multipart/form-data: campo `file` (XML da NF-e) e, opcional, `aliquotas` (JSON com aliquotasNominaisInformadas); ou
 *  - application/json: { xml, aliquotasNominaisInformadas? }.
 * Zero retenção: o XML não é gravado nem logado. Saída: ResultadoAuditoria (ver src/lib/procurement/auditoria.ts).
 */
export async function POST(req: Request) {
  try {
    const tipo = (req.headers.get("content-type") ?? "").toLowerCase();
    let entrada: EntradaAuditoria;
    if (tipo.includes("multipart/form-data")) {
      if (Number(req.headers.get("content-length") ?? 0) > LIMITE_BYTES_XML + 512 * 1024) return erro(413, "ARQUIVO_GRANDE_DEMAIS", "Arquivo excede o limite de 5 MB.");
      let form: FormData;
      try {
        form = await req.formData();
      } catch {
        return erro(400, "MULTIPART_INVALIDO", "Corpo multipart inválido.");
      }
      const arq = form.get("file");
      if (!(arq instanceof File)) return erro(400, "ARQUIVO_OBRIGATORIO", 'Envie o XML no campo "file".');
      if (arq.size > LIMITE_BYTES_XML) return erro(413, "ARQUIVO_GRANDE_DEMAIS", "Arquivo excede o limite de 5 MB.");
      const xml = await arq.text();
      let aliquotas: unknown;
      const bruto = form.get("aliquotas");
      if (typeof bruto === "string" && bruto.trim() !== "") {
        try {
          aliquotas = JSON.parse(bruto);
        } catch {
          return erro(400, "JSON_INVALIDO", 'O campo "aliquotas" deve conter JSON válido.');
        }
        const a = validar(aliquotasNominaisSchema, aliquotas);
        if (!a.ok) return a.resposta;
        aliquotas = a.dados;
      }
      entrada = { xml, ...(aliquotas ? { aliquotasNominaisInformadas: aliquotas as EntradaAuditoria["aliquotasNominaisInformadas"] } : {}) };
    } else if (tipo.includes("application/json")) {
      const corpo = await lerJson(req, LIMITE_BYTES_XML + 512 * 1024);
      if (!corpo.ok) return corpo.resposta;
      const v = validar(entradaAuditoriaSchema, corpo.valor);
      if (!v.ok) return v.resposta;
      entrada = v.dados as EntradaAuditoria;
    } else {
      return erro(415, "TIPO_NAO_SUPORTADO", 'Use multipart/form-data (campo "file") ou application/json ({ "xml": "..." }).');
    }
    const a = getAdapters();
    return json(200, await auditarNfe(entrada, { xmlValidator: a.xmlValidator, taxEngine: a.taxEngine }));
  } catch (e) {
    return tratarExcecao("auditar-nfe", e);
  }
}
