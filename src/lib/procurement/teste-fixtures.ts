/** Fixtures compartilhadas pelos testes da Fase 2 (WP10). Parâmetros de teste; nenhuma alíquota aqui é dado oficial. */
import { createReferenceData } from "@/lib/adapters/reference-data";
import { createSimplesEngine } from "@/lib/adapters/simples-engine";
import { createTaxEngine } from "@/lib/adapters/tax-engine";
import type { DepsEqualizador } from "./equalizador";
import type { EntradaEqualizador, ItemProposta, PropostaEqualizador } from "./tipos";

export const deps: DepsEqualizador = { taxEngine: createTaxEngine(), simplesEngine: createSimplesEngine(), referenceData: createReferenceData() };

export const item = (valor: string, extra: Partial<ItemProposta> = {}): ItemProposta => ({
  ncm: "76071120", cst: "000", cClassTrib: "000001", descricao: "Folha de alumínio", quantidade: "10", unidade: "KG", valorOperacao: valor, ...extra,
});

export const regular = (nome: string, valor: string, extra: Partial<PropostaEqualizador> = {}): PropostaEqualizador => ({
  fornecedor: nome, uf: "SP", regime: "REGULAR", itens: [item(valor)], ...extra,
});

/** Parâmetros de TESTE (ADR-005: o usuário informa; o portal nunca sugere). */
export const efetivas = { cbs: "1.1612", ibs: "0.0129", referencia: "PGDAS-D 10/2026 (teste)" };
export const nominais = {
  cbs: { valor: "8.8", citacao: "Ato fictício de teste art. 1" },
  ibsUf: { valor: "0.05", citacao: "Ato fictício de teste art. 2" },
  ibsMun: { valor: "0.05", citacao: "Ato fictício de teste art. 3" },
};

export const simples = (valor = "9", extra: Partial<PropostaEqualizador> = {}): PropostaEqualizador => ({
  fornecedor: "S", uf: "MG", regime: "SIMPLES_NACIONAL", aliquotasEfetivasSimples: efetivas, itens: [item(valor, { cAtivSN: "01" })], ...extra,
});

export const entrada2027 = (propostas: PropostaEqualizador[], extra: Partial<EntradaEqualizador> = {}): EntradaEqualizador => ({
  dataFatoGerador: "2027-06-15", compradorRegime: "REGULAR", compradorUf: "SP", compradorMunicipioIbge: 3550308,
  finalidadeUsoConsumoPessoal: false, aliquotasNominaisInformadas: nominais, propostas, ...extra,
});

export const entrada2026 = (propostas: PropostaEqualizador[], extra: Partial<EntradaEqualizador> = {}): EntradaEqualizador => ({
  dataFatoGerador: "2026-06-15", compradorRegime: "REGULAR", compradorUf: "SP", compradorMunicipioIbge: 3550308,
  finalidadeUsoConsumoPessoal: false, propostas, ...extra,
});
