import { describe, expect, it } from "vitest";
import { equalizar } from "./equalizador";
import { deps, entrada2026, entrada2027, nominais, regular, simples } from "./teste-fixtures";

describe("regime-comparado: diferença de crédito por regime (fornecedor do Simples)", () => {
  it("2027: efetivas do Simples (1,1612% CBS / 0,0129% IBS) vs regime regular com alíquotas nominais informadas", async () => {
    const r = await equalizar(entrada2027([simples()]), deps);
    const c = r.propostas[0].comparacaoRegime!;
    // Simples (motor do Simples): CBS 1,05 + IBS 0,01 = 1,06 sobre 90,00.
    // Regime regular (TaxEnginePort) com CBS 8,8% / IBS UF 0,05% / IBS Mun 0,05% informados: 7,92 + 0,04 + 0,04 = 8,00.
    expect(c).toMatchObject({
      status: "OK", rotulo: "Diferença de crédito por regime",
      creditoObtido: "1.06", creditoRegimeRegular: "8.00", diferencaCredito: "6.94",
      diferencaPercentualSobreValor: "7.7111", valorOperacaoBase: "90.00",
    });
    expect(c.observacao).toBe("Diferença de crédito não é economia: o fornecedor do regime regular destaca CBS/IBS por fora do preço. Compare o custo líquido.");
    // os dois lados do custo líquido: atual (Simples, tributos embutidos) × regime regular com o mesmo valor (tributos por fora)
    expect(c.custoLiquidoAtual).toBe("88.94");
    expect(c.custoLiquidoRegimeRegularMesmoValor).toBe("90.00");
    expect(c.descricao).toMatch(/se este fornecedor apurasse IBS\/CBS no regime regular/);
    expect(c.origemAliquotasRegimeRegular).toContain("informada pelo usuário");
    expect(c.motivo).toBeUndefined();
    // O resultado original da proposta (e o ranking) não é alterado.
    expect(r.propostas[0].valores!.creditoRecuperavel.total).toBe("1.06");
  });

  it("fornecedor do regime regular OK: obtido = regular = crédito da própria proposta, diferença nula por definição", async () => {
    const r = await equalizar(entrada2027([regular("A", "10")]), deps);
    expect(r.propostas[0].comparacaoRegime).toMatchObject({
      status: "OK", creditoObtido: "8.90", creditoRegimeRegular: "8.90", diferencaCredito: "0.00", diferencaPercentualSobreValor: "0.0000",
      motivo: "fornecedor já apura IBS/CBS no regime regular — diferença por regime nula por definição",
    });
  });

  it("fornecedor regular INDETERMINADO (2027 sem alíquotas nominais) continua INDETERMINADO", async () => {
    const r = await equalizar(entrada2027([regular("A", "10")], { aliquotasNominaisInformadas: undefined }), deps);
    expect(r.propostas[0].comparacaoRegime).toMatchObject({ status: "INDETERMINADO", creditoObtido: "INDETERMINADO", diferencaCredito: "INDETERMINADO" });
  });

  it("2026: lado Simples INDETERMINADO (motor do Simples só vigora em 2027) => obtido e diferença INDETERMINADO, nunca zero", async () => {
    const r = await equalizar(entrada2026([simples()]), deps);
    expect(r.propostas[0].status).toBe("INDETERMINADO");
    const c = r.propostas[0].comparacaoRegime!;
    expect(c.status).toBe("INDETERMINADO");
    expect(c.creditoObtido).toBe("INDETERMINADO");
    expect(c.diferencaCredito).toBe("INDETERMINADO");
    expect(c.diferencaPercentualSobreValor).toBe("INDETERMINADO");
    // O lado regular (base oficial de 2026) é determinável: CBS 0,9% + IBS UF 0,1% sobre 90,00.
    expect(c.creditoRegimeRegular).toBe("0.90");
    expect(c.motivo).toMatch(/Lado Simples/);
    expect(c.origemAliquotasRegimeRegular).toBe("base oficial RFB");
  });

  it("sem alíquotas efetivas do Simples: obtido INDETERMINADO com ação; regular determinável", async () => {
    const r = await equalizar(entrada2027([simples("9", { aliquotasEfetivasSimples: undefined })]), deps);
    const c = r.propostas[0].comparacaoRegime!;
    expect(c).toMatchObject({ status: "INDETERMINADO", creditoObtido: "INDETERMINADO", creditoRegimeRegular: "8.00", diferencaCredito: "INDETERMINADO" });
    expect(c.acao).toMatch(/Solicitar ao fornecedor/);
  });

  it("2027 sem alíquotas nominais: lado regular INDETERMINADO => diferença INDETERMINADO (obtido segue determinado)", async () => {
    const r = await equalizar(entrada2027([simples()], { aliquotasNominaisInformadas: undefined }), deps);
    const c = r.propostas[0].comparacaoRegime!;
    expect(c).toMatchObject({ status: "INDETERMINADO", creditoObtido: "1.06", creditoRegimeRegular: "INDETERMINADO", diferencaCredito: "INDETERMINADO" });
    expect(c.motivo).toMatch(/Lado regime regular/);
    expect(c.origemAliquotasRegimeRegular).toMatch(/não determinada/);
  });

  it("comprador do Simples: sem crédito nos dois lados por regra (diferença 0, determinável sem motor)", async () => {
    const r = await equalizar(entrada2027([simples()], { compradorRegime: "SIMPLES_NACIONAL" }), deps);
    const c = r.propostas[0].comparacaoRegime!;
    expect(c).toMatchObject({ status: "OK", creditoObtido: "0.00", creditoRegimeRegular: "0.00", diferencaCredito: "0.00", diferencaPercentualSobreValor: "0.0000" });
    expect(c.motivo).toMatch(/Simples Nacional/);
  });

  it("uso/consumo pessoal: sem crédito nos dois lados, mesmo em 2026 com o lado Simples indeterminado", async () => {
    const r = await equalizar(entrada2026([simples()], { finalidadeUsoConsumoPessoal: true }), deps);
    expect(r.propostas[0].comparacaoRegime).toMatchObject({ status: "OK", creditoObtido: "0.00", diferencaCredito: "0.00" });
    expect(r.propostas[0].comparacaoRegime!.motivo).toMatch(/uso\/consumo pessoal/);
  });

  it("diferença negativa é preservada (regime regular com menos crédito que o Simples informado)", async () => {
    const baixas = { ...nominais, cbs: { valor: "0.5", citacao: "Ato fictício de teste art. 1" } };
    const r = await equalizar(entrada2027([simples()], { aliquotasNominaisInformadas: baixas }), deps);
    const c = r.propostas[0].comparacaoRegime!;
    expect(c.creditoRegimeRegular).toBe("0.53");
    expect(c.diferencaCredito).toBe("-0.53");
    expect(c.diferencaPercentualSobreValor).toBe("-0.5889");
  });
});
