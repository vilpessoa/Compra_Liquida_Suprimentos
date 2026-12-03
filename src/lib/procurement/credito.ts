/**
 * Regra de crédito recuperável (comprador) — implementada exatamente assim:
 *
 *  1. Comprador do Simples Nacional  -> crédito 0 (regra do produto: só o comprador do regime REGULAR apropria crédito).
 *  2. Declarado uso/consumo pessoal  -> crédito 0 (declaração do comprador; não há crédito).
 *  3. Imposto Seletivo               -> nunca gera crédito (não passa por esta função: crédito de IS é sempre "0.00").
 *  4. Caso contrário, por tributo, o crédito existe SOMENTE se a flag oficial da cClassTrib é 1:
 *       CBS      -> CLTR_IN_APROPRIACAO_CREDITOS_ADQUIRENTES_CBS
 *       IBS UF   -> CLTR_IN_APROPRIACAO_CREDITOS_ADQUIRENTES_IBS
 *       IBS Mun  -> CLTR_IN_APROPRIACAO_CREDITOS_ADQUIRENTES_IBS
 *     e o valor do crédito é o valor do tributo do grupo de saída correspondente do motor oficial:
 *       vCBS (gIBSCBS/gCBS), vIBSUF (gIBSCBS/gIBSUF), vIBSMun (gIBSCBS/gIBSMun).
 *
 * QUAL VALOR popula vCBS/vIBSUF/vIBSMun (Java oficial, calculadora-rtc-regime-regular @ f1eebd7):
 *   CalculoTributoService.getCbs/getIBSUF/getIBSMun (l. 366-399): `setVCBS(cbsOut.getTributoDevido())` etc.
 *   `tributoDevido` (CalculoCbsIbsService.java l. 430 e 479-482, 520): é o tributo DEVIDO = tributo calculado já com a
 *   alíquota efetiva (depois da redução de alíquota) MENOS o valor diferido (vDif) — `devido = calculado − vDif`, com piso
 *   em zero —; é ZERO quando o item tem tributação regular (suspensão/desoneração: o valor fica em gTribRegular.vTribReg*).
 *   Ou seja: vCBS etc. são DEPOIS de redução e DEPOIS de diferimento. Logo:
 *     - crédito = valor DEVIDO na operação (o que o adquirente efetivamente paga);
 *     - se o grupo tem diferimento (gDif com vDif > 0), a parcela diferida é cobrada depois: o crédito é marcado
 *       "condicionado" (a realização depende da cobrança posterior);
 *     - suspensão (gTribRegular): vCBS/vIBS = 0, logo crédito 0.
 *
 * Fornecedor do Simples: o motor Simples devolve vCBSSN/vIBSSN (devido) e vCBSPendSusp/vIBSPendSusp (pendente/suspenso).
 * Mesma regra de flags; o IBS não é discriminado em UF/Município. Pendente/suspenso nunca entra como crédito
 * (vira ressalva).
 */
import type { FlagsCreditoClassificacao } from "@/lib/ports/reference-data";
import type { CreditoTributo, RegimeTributario } from "./tipos";

export type TributoCredito = "CBS" | "IBS";

export interface ContextoCredito {
  compradorRegime: RegimeTributario;
  usoConsumoPessoal: boolean;
}

export interface MotivoSemCredito {
  codigo: "COMPRADOR_SIMPLES" | "USO_CONSUMO_PESSOAL";
  mensagem: string;
}

export const MSG_COMPRADOR_SIMPLES =
  "Comprador optante pelo Simples Nacional: crédito de IBS/CBS = 0 (regra do produto: apenas o comprador do regime REGULAR apropria crédito).";
export const MSG_USO_CONSUMO =
  "Aquisição declarada pelo comprador para uso/consumo pessoal: crédito = 0.";

export function motivoSemCredito(ctx: ContextoCredito): MotivoSemCredito | null {
  if (ctx.compradorRegime === "SIMPLES_NACIONAL") return { codigo: "COMPRADOR_SIMPLES", mensagem: MSG_COMPRADOR_SIMPLES };
  if (ctx.usoConsumoPessoal) return { codigo: "USO_CONSUMO_PESSOAL", mensagem: MSG_USO_CONSUMO };
  return null;
}

const FLAG_NOME: Record<TributoCredito, string> = {
  CBS: "CLTR_IN_APROPRIACAO_CREDITOS_ADQUIRENTES_CBS",
  IBS: "CLTR_IN_APROPRIACAO_CREDITOS_ADQUIRENTES_IBS",
};

export function creditoDoTributo(params: {
  ctx: ContextoCredito;
  tributo: TributoCredito;
  /** Valor do tributo devido (2 casas) ou null se o motor não devolveu o grupo. */
  valorTributo: string | null;
  flags: FlagsCreditoClassificacao;
  /** Há diferimento efetivo (vDif > 0) neste tributo. */
  diferido: boolean;
  /** Suspensão com tributação regular (valor devido zerado pelo motor). */
  suspenso: boolean;
}): CreditoTributo {
  const { ctx, tributo, valorTributo, flags, diferido, suspenso } = params;
  const sem = motivoSemCredito(ctx);
  if (sem) return { valor: "0.00", condicionado: false, motivo: sem.mensagem };
  if (valorTributo === null) {
    return { valor: "0.00", condicionado: false, motivo: `Sem grupo de ${tributo} no resultado do motor (CST sem IBS/CBS): nada devido, nada a creditar.` };
  }
  const apropria = tributo === "CBS" ? flags.apropriacaoCreditoAdquirenteCbs : flags.apropriacaoCreditoAdquirenteIbs;
  if (!apropria) {
    return {
      valor: "0.00",
      condicionado: false,
      motivo: `A cClassTrib não permite apropriação de crédito de ${tributo} pelo adquirente (${FLAG_NOME[tributo]} ≠ 1 na base oficial).`,
    };
  }
  if (suspenso) {
    return { valor: "0.00", condicionado: false, motivo: `Operação com suspensão (tributação regular): ${tributo} devido = 0, logo crédito = 0.` };
  }
  return {
    valor: valorTributo,
    condicionado: diferido,
    motivo: diferido
      ? `Crédito de ${tributo} = valor devido (após redução e diferimento); condicionado: há parcela diferida cobrada posteriormente (${FLAG_NOME[tributo]} = 1).`
      : `Crédito de ${tributo} = valor devido no motor oficial (${FLAG_NOME[tributo]} = 1).`,
  };
}

export const RESSALVA_CREDITO_PRESUMIDO =
  "crédito presumido previsto em lei — valor não determinável pela base oficial";
