import { z } from "zod";

/** Decimal em texto ou número JSON (convertido para texto, sem notação científica garantida pelo validador de domínio). */
const decimal = z.union([z.string().trim().min(1), z.number()]).transform((v) => String(v));
const aliquotaInformada = z.object({ valor: decimal, citacao: z.string().trim().min(1) }).strict();

export const aliquotasNominaisSchema = z
  .object({
    cbs: aliquotaInformada.optional(),
    ibsUf: aliquotaInformada.optional(),
    ibsMun: aliquotaInformada.optional(),
    isAdValorem: aliquotaInformada.optional(),
    isAdRem: aliquotaInformada.optional(),
  })
  .strict();

const itemSchema = z
  .object({
    ncm: z.string().optional(),
    nbs: z.string().optional(),
    cst: z.string(),
    cClassTrib: z.string(),
    descricao: z.string().trim().min(1),
    quantidade: decimal,
    unidade: z.string().trim().min(1),
    valorOperacao: decimal,
    impostoSeletivo: z
      .object({
        cst: z.string(),
        cClassTribIS: z.string(),
        baseCalculo: decimal,
        quantidade: decimal.optional(),
        unidade: z.string().optional(),
        impostoInformado: decimal.optional(),
      })
      .strict()
      .optional(),
    tributacaoRegular: z.object({ cst: z.string(), cClassTrib: z.string() }).strict().optional(),
    cAtivSN: z.string().optional(),
  })
  .strict();

const propostaSchema = z
  .object({
    fornecedor: z.string().trim().min(1),
    cnpj: z.string().optional(),
    uf: z.string().length(2),
    regime: z.enum(["REGULAR", "SIMPLES_NACIONAL"]),
    aliquotasEfetivasSimples: z.object({ cbs: decimal, ibs: decimal, referencia: z.string().trim().min(1) }).strict().optional(),
    itens: z.array(itemSchema).min(1).max(990),
  })
  .strict();

export const entradaEqualizadorSchema = z
  .object({
    dataFatoGerador: z.string(),
    compradorRegime: z.enum(["REGULAR", "SIMPLES_NACIONAL"]),
    compradorUf: z.string().length(2),
    compradorMunicipioIbge: z.number().int(),
    finalidadeUsoConsumoPessoal: z.boolean(),
    aliquotasNominaisInformadas: aliquotasNominaisSchema.optional(),
    propostas: z.array(propostaSchema).min(1).max(3),
  })
  .strict();

export const entradaAuditoriaSchema = z
  .object({ xml: z.string().min(1), aliquotasNominaisInformadas: aliquotasNominaisSchema.optional() })
  .strict();
