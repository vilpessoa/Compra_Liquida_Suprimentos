/**
 * Aviso de situação fiscal do fornecedor (item 03 do plano, SEM integração).
 *
 * O portal NÃO verifica regularidade fiscal (CND, consulta ao Simples por CNPJ): isso depende de um provedor ainda não
 * definido (pendência `FornecedorSituacaoFiscalPort`, docs/INTERNALIZACAO.md). Por isso toda proposta com crédito > 0
 * leva o aviso fixo abaixo. A fundamentação legal só é citada se existir LITERALMENTE na tabela oficial
 * `FUNDAMENTACAO_LEGAL` (src/data/rtc/fundamentacoes-legais.json); o texto é lido do snapshot, nunca digitado aqui.
 */
import fundamentacoes from "@/data/rtc/fundamentacoes-legais.json";
import { Dc } from "./decimal";
import type { FundamentacaoCitada, VerificacaoFiscalComprador } from "./tipos";

export const AVISO_SITUACAO_FISCAL =
  "Crédito sujeito à quitação do IBS/CBS pelo fornecedor — situação fiscal não verificada por este portal.";
export const ROTULO_VERIFICACAO_COMPRADOR = "informado pelo comprador, não verificado pelo portal";

/** Trecho literal do dispositivo oficial que condiciona a apropriação do crédito à extinção do débito. */
const TRECHO_OFICIAL = "poderá apropriar créditos do IBS e da CBS quando ocorrer a extinção";

interface LinhaFundamentacao {
  FDLG_ID: number;
  FDLG_TEXTO: string | null;
  FDLG_TEXTO_CURTO: string | null;
  FDLG_REFERENCIA_NORMATIVA: string | null;
  FDLG_INICIO_VIGENCIA: string | null;
  FDLG_FIM_VIGENCIA: string | null;
}

/**
 * Procura na tabela oficial a fundamentação sobre apropriação de crédito condicionada à extinção do débito.
 * Prefere a linha classificada em "Da Não Cumulatividade". Devolve `null` (e o portal não cita artigo) se não existir.
 * Obs.: o dispositivo fala em "extinção ... dos débitos relativos às operações em que seja adquirente"; o portal o
 * reproduz sem interpretá-lo.
 */
export function fundamentacaoApropriacaoCredito(data: string): FundamentacaoCitada | null {
  const linhas = (fundamentacoes as unknown as { FUNDAMENTACAO_LEGAL: { rows: LinhaFundamentacao[] } }).FUNDAMENTACAO_LEGAL.rows;
  const candidatas = linhas.filter(
    (l) =>
      typeof l.FDLG_TEXTO === "string" &&
      l.FDLG_TEXTO.includes(TRECHO_OFICIAL) &&
      !!l.FDLG_INICIO_VIGENCIA &&
      l.FDLG_INICIO_VIGENCIA <= data &&
      data <= (l.FDLG_FIM_VIGENCIA ?? data),
  );
  if (candidatas.length === 0) return null;
  const escolhida = candidatas.find((l) => /N[ãa]o Cumulatividade/i.test(l.FDLG_REFERENCIA_NORMATIVA ?? "")) ?? candidatas[0];
  return {
    id: escolhida.FDLG_ID,
    textoCurto: escolhida.FDLG_TEXTO_CURTO?.trim() ?? null,
    texto: escolhida.FDLG_TEXTO!,
    referenciaNormativa: escolhida.FDLG_REFERENCIA_NORMATIVA,
    observacao:
      "Reprodução literal da tabela oficial FUNDAMENTACAO_LEGAL; o portal não interpreta o dispositivo nem verifica a regularidade do fornecedor.",
  };
}

/** Crédito > 0 ⇒ aviso. `creditoTotal` é o total recuperável (2 casas) ou null quando indeterminado. */
export function avisoSePossuiCredito(creditoTotal: string | null | undefined): string | null {
  return creditoTotal != null && new Dc(creditoTotal).gt(0) ? AVISO_SITUACAO_FISCAL : null;
}

export function ecoarVerificacao(v: VerificacaoFiscalComprador | undefined): (VerificacaoFiscalComprador & { rotulo: string }) | null {
  return v ? { fonte: v.fonte.trim(), data: v.data, rotulo: ROTULO_VERIFICACAO_COMPRADOR } : null;
}
