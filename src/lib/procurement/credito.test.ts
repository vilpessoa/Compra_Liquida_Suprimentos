import { describe, expect, it } from "vitest";
import { creditoDoTributo, motivoSemCredito, MSG_COMPRADOR_SIMPLES, MSG_USO_CONSUMO } from "./credito";

const flags = (cbs: boolean, ibs: boolean) => ({
  apropriacaoCreditoAdquirenteCbs: cbs,
  apropriacaoCreditoAdquirenteIbs: ibs,
  creditoPresumidoAdquirente: false,
  creditoPresumidoFornecedor: false,
  creditoOperacaoAntecedente: "Manutenção",
});
const reg = { compradorRegime: "REGULAR" as const, usoConsumoPessoal: false };
const base = { ctx: reg, valorTributo: "12.34", diferido: false, suspenso: false };

describe("regra de crédito recuperável", () => {
  it("comprador REGULAR, flag=1: crédito = valor do tributo do grupo de saída", () => {
    expect(creditoDoTributo({ ...base, tributo: "CBS", flags: flags(true, false) })).toMatchObject({ valor: "12.34", condicionado: false });
    expect(creditoDoTributo({ ...base, tributo: "IBS", flags: flags(false, true) })).toMatchObject({ valor: "12.34" });
  });

  it("flag≠1 => 0, citando a flag oficial; CBS e IBS decididos separadamente", () => {
    const c = creditoDoTributo({ ...base, tributo: "CBS", flags: flags(false, true) });
    expect(c.valor).toBe("0.00");
    expect(c.motivo).toContain("CLTR_IN_APROPRIACAO_CREDITOS_ADQUIRENTES_CBS");
    expect(creditoDoTributo({ ...base, tributo: "IBS", flags: flags(false, true) }).valor).toBe("12.34");
  });

  it("comprador do Simples Nacional => 0 com a regra citada, mesmo com flag=1", () => {
    const c = creditoDoTributo({ ...base, ctx: { compradorRegime: "SIMPLES_NACIONAL", usoConsumoPessoal: false }, tributo: "CBS", flags: flags(true, true) });
    expect(c).toEqual({ valor: "0.00", condicionado: false, motivo: MSG_COMPRADOR_SIMPLES });
  });

  it("uso/consumo pessoal declarado => 0", () => {
    const c = creditoDoTributo({ ...base, ctx: { compradorRegime: "REGULAR", usoConsumoPessoal: true }, tributo: "IBS", flags: flags(true, true) });
    expect(c).toEqual({ valor: "0.00", condicionado: false, motivo: MSG_USO_CONSUMO });
    expect(motivoSemCredito({ compradorRegime: "REGULAR", usoConsumoPessoal: false })).toBeNull();
  });

  it("diferimento => crédito condicionado (valor devido, após diferimento)", () => {
    const c = creditoDoTributo({ ...base, tributo: "CBS", flags: flags(true, true), diferido: true });
    expect(c).toMatchObject({ valor: "12.34", condicionado: true });
    expect(c.motivo).toMatch(/condicionado/);
  });

  it("suspensão (tributação regular) => crédito 0; sem grupo no motor => 0", () => {
    expect(creditoDoTributo({ ...base, tributo: "CBS", flags: flags(true, true), suspenso: true }).valor).toBe("0.00");
    expect(creditoDoTributo({ ...base, tributo: "CBS", flags: flags(true, true), valorTributo: null }).valor).toBe("0.00");
  });
});
