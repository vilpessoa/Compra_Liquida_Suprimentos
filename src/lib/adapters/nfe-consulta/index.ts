import type { NfeConsultaPort } from "@/lib/ports/nfe-consulta";
import { GenericRestNfeConsulta } from "./generic-rest";
import { NotConfiguredNfeConsulta } from "./not-configured";

export { GenericRestNfeConsulta, type GenericRestOpcoes } from "./generic-rest";
export { NotConfiguredNfeConsulta } from "./not-configured";

/**
 * Escolhe o adapter pelas variáveis de ambiente:
 *   NFE_API_URL e NFE_API_KEY definidas  -> GenericRestNfeConsulta
 *   caso contrário                        -> NotConfiguredNfeConsulta
 * Contrato do provedor ajustável sem mudar código (o padrão é uma suposição, ver docs/API_MAP.md):
 *   NFE_API_PATH        template do caminho, padrão "/nfe/{chave}"
 *   NFE_API_AUTH_HEADER nome do cabeçalho de autenticação, padrão "Authorization"
 *   NFE_API_AUTH_PREFIX prefixo antes da chave, padrão "Bearer " (use "" para nenhum)
 *   NFE_API_TIMEOUT_MS  tempo máximo em ms, padrão 15000
 * URL inválida lança erro (falha rápida na inicialização).
 */
export function createNfeConsulta(
  env: Partial<Record<string, string | undefined>> = process.env,
  fetchImpl?: typeof fetch,
): NfeConsultaPort {
  const url = env.NFE_API_URL?.trim();
  const chave = env.NFE_API_KEY?.trim();
  if (!url || !chave) return new NotConfiguredNfeConsulta();
  try {
    new URL(url);
  } catch {
    throw new Error("NFE_API_URL inválida: informe uma URL absoluta (ex.: https://provedor.exemplo).");
  }
  const timeout = env.NFE_API_TIMEOUT_MS ? Number(env.NFE_API_TIMEOUT_MS) : undefined;
  if (timeout !== undefined && (!Number.isInteger(timeout) || timeout <= 0)) {
    throw new Error("NFE_API_TIMEOUT_MS inválido: informe um inteiro positivo em milissegundos.");
  }
  return new GenericRestNfeConsulta({
    baseUrl: url,
    apiKey: chave,
    ...(env.NFE_API_PATH ? { caminho: env.NFE_API_PATH } : {}),
    ...(env.NFE_API_AUTH_HEADER ? { cabecalhoAuth: env.NFE_API_AUTH_HEADER } : {}),
    ...(env.NFE_API_AUTH_PREFIX !== undefined ? { prefixoAuth: env.NFE_API_AUTH_PREFIX } : {}),
    ...(timeout !== undefined ? { timeoutMs: timeout } : {}),
    ...(fetchImpl ? { fetchImpl } : {}),
  });
}
