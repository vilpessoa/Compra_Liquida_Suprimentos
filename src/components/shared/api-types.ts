import type { Proveniencia } from "@/lib/ports/common";
import type { ClassificacaoTributaria, Municipio, NcmNbs, Uf } from "@/lib/ports/reference-data";
import type { PropostaExtraida } from "@/lib/ports/quote-extractor";

export type { ClassificacaoTributaria, Municipio, NcmNbs, Uf, PropostaExtraida, Proveniencia };

export interface HealthResponse {
  status: string;
  adapters: {
    motorRegimeRegular: string;
    motorSimples: string;
    dadosReferencia: string;
    validadorXml: string;
    consultaNfe: { id: string; configurado: boolean };
    extratorPropostas: { id: string; tipo: string };
  };
  proveniencia: Proveniencia;
}

export interface UfsResponse {
  ufs: Uf[];
  proveniencia: Proveniencia;
}
export interface MunicipiosResponse {
  uf: string;
  municipios: Municipio[];
  proveniencia: Proveniencia;
}
export interface NcmNbsResponse {
  itens: NcmNbs[];
  data: string;
  proveniencia: Proveniencia;
}
export type ClassificacoesResponse =
  | { status: "OK"; codigo: string; tipo: "NCM" | "NBS"; data: string; classificacoes: ClassificacaoTributaria[]; proveniencia: Proveniencia }
  | { status: "INDETERMINADO"; codigo: string; mensagem: string; acao?: string };

export interface ParseQuoteResponse {
  adapter: { id: string; tipo: "ia" | "heuristica"; rotulo: "IA" | "Heurística local" };
  proposta: PropostaExtraida;
  textoExtraido: string;
}

export interface ConsultaNfeResponse {
  configurado: boolean;
  chave: string;
  mensagem?: string;
  status?: "OK" | "INDETERMINADO";
  xml?: string;
  codigo?: string;
  acao?: string;
}

export type CampoExtraidoUI = { valor: string | null; trecho: string | null };
