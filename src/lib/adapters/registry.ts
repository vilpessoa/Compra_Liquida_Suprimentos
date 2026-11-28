/**
 * Registro central de adapters. A troca de qualquer integração (ex.: motor local -> motor oficial RFB hospedado
 * internamente) é feita SOMENTE por variáveis de ambiente (ver docs/API_MAP.md). `getAdapters()` é o ponto único usado
 * pelas API Routes, pela UI (via rotas) e pelos docs. Os adapters são criados uma vez por configuração de ambiente
 * (o validador de XSD, por exemplo, mantém os XSDs em cache) e recriados se as variáveis mudarem.
 *
 * Variáveis: TAX_ENGINE/RTC_API_URL, SIMPLES_ENGINE/RTC_SIMPLES_API_URL, REFERENCE_DATA, NFE_API_URL/NFE_API_KEY,
 * LLM_PROVIDER/LLM_API_KEY/LLM_MODEL/LLM_BASE_URL.
 */
import type { NfeConsultaPort } from "@/lib/ports/nfe-consulta";
import type { ReferenceDataPort } from "@/lib/ports/reference-data";
import type { SimplesEnginePort } from "@/lib/ports/simples-engine";
import type { TaxEnginePort } from "@/lib/ports/tax-engine";
import type { XmlValidatorPort } from "@/lib/ports/xml-validator";
import { createNfeConsulta } from "./nfe-consulta";
import { createReferenceData } from "./reference-data";
import { createSimplesEngine } from "./simples-engine";
import { createTaxEngine } from "./tax-engine";
import { XsdXmlValidator } from "./xml-validator/xsd-validator";
import { createQuoteExtractor, type QuoteExtractorSelection } from "@/lib/quote";

export { envChoice } from "./env";

export interface Adapters {
  taxEngine: TaxEnginePort;
  simplesEngine: SimplesEnginePort;
  referenceData: ReferenceDataPort;
  xmlValidator: XmlValidatorPort;
  nfeConsulta: NfeConsultaPort;
  quoteExtractor: QuoteExtractorSelection;
}

const VARS = [
  "TAX_ENGINE", "RTC_API_URL", "SIMPLES_ENGINE", "RTC_SIMPLES_API_URL", "REFERENCE_DATA",
  "NFE_API_URL", "NFE_API_KEY", "LLM_PROVIDER", "LLM_API_KEY", "LLM_MODEL", "LLM_BASE_URL",
] as const;

let cache: { sig: string; adapters: Adapters } | null = null;

export function getAdapters(): Adapters {
  const sig = VARS.map((v) => `${v}=${process.env[v] ?? ""}`).join("\n");
  if (cache && cache.sig === sig) return cache.adapters;
  const adapters: Adapters = {
    taxEngine: createTaxEngine(),
    simplesEngine: createSimplesEngine(),
    referenceData: createReferenceData(),
    xmlValidator: new XsdXmlValidator(),
    nfeConsulta: createNfeConsulta(),
    quoteExtractor: createQuoteExtractor(),
  };
  cache = { sig, adapters };
  return adapters;
}

/** Só para testes. */
export function resetAdapters(): void {
  cache = null;
}
