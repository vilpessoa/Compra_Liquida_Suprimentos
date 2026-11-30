import { describe, expect, it } from "vitest";
import { equalizar } from "./equalizador";
import { calcularImpacto, ROTULO_PROJECAO_LINEAR } from "./impacto";
import type { ComparacaoRegime, PropostaEqualizador, ResultadoProposta } from "./tipos";
import { deps, entrada2026, entrada2027, regular, simples } from "./teste-fixtures";

describe("impacto: métricas e projeção linear", () => {
  it("sem volume: métricas da cotação e projeções null (nada presumido)", async () => {
    const r = await equalizar(entrada2027([simples("9", { criticidade: "ALTA" })]), deps);
    const i = r.propostas[0].impacto!;
    expect(i).toMatchObject({
      status: "OK", criticidade: "ALTA", creditoRecuperavelCotacao: "1.06", diferencaCreditoRegime: "6.94",
      volumeAnualEstimado: null, fatorProjecao: null, projecaoAnual: null,
    });
  });

  it("com volume: fator = volume ÷ valor da cotação e projeção = métrica × fator, rotulada como linear", async () => {
    const r = await equalizar(entrada2027([simples("9", { volumeAnualEstimado: "9000" })]), deps);
    const i = r.propostas[0].impacto!;
    // valor da cotação = 90,00 => fator 100; 1,06 × 100 = 106,00 ; 6,94 × 100 = 694,00
    expect(i.volumeAnualEstimado).toBe("9000");
    expect(i.fatorProjecao).toBe("100.00000000");
    expect(i.projecaoAnual).toEqual({ rotulo: "projeção linear a partir desta cotação", creditoRecuperavelAnual: "106.00", diferencaCreditoRegimeAnual: "694.00" });
    expect(i.projecaoAnual!.rotulo).toBe(ROTULO_PROJECAO_LINEAR);
  });

  it("projeção usa a razão exata (arredondamento único, HALF_EVEN)", async () => {
    const r = await equalizar(entrada2027([simples("9", { volumeAnualEstimado: "1000" })]), deps);
    const i = r.propostas[0].impacto!;
    expect(i.fatorProjecao).toBe("11.11111111");
    expect(i.projecaoAnual!.diferencaCreditoRegimeAnual).toBe("77.11"); // 6,94 × 1000 ÷ 90 = 77,1111…
    expect(i.projecaoAnual!.creditoRecuperavelAnual).toBe("11.78"); // 1,06 × 1000 ÷ 90 = 11,7777…
  });

  it("fornecedor regular: diferença de regime nula por definição, crédito da cotação projetável", async () => {
    const r = await equalizar(entrada2027([regular("A", "10", { volumeAnualEstimado: "1000" })]), deps);
    const i = r.propostas[0].impacto!;
    expect(i.diferencaCreditoRegime).toBe("0.00"); // nula por definição
    expect(i.projecaoAnual).toMatchObject({ diferencaCreditoRegimeAnual: "0.00" });
    expect(i.creditoRecuperavelCotacao).toBe("8.90"); // 100,00 × (8,8% + 0,05% + 0,05%)
    expect(i.projecaoAnual!.creditoRecuperavelAnual).toBe("89.00");
  });

  it("2026, Simples indeterminado: métricas do Simples INDETERMINADO; projeção também (não assume zero)", async () => {
    const r = await equalizar(entrada2026([simples("9", { volumeAnualEstimado: "9000" })]), deps);
    const i = r.propostas[0].impacto!;
    expect(i.status).toBe("INDETERMINADO");
    expect(i.motivo).toMatch(/Nenhuma métrica base/);
    expect(i.creditoRecuperavelCotacao).toBe("INDETERMINADO");
    expect(i.diferencaCreditoRegime).toBe("INDETERMINADO");
    expect(i.projecaoAnual).toMatchObject({ creditoRecuperavelAnual: "INDETERMINADO", diferencaCreditoRegimeAnual: "INDETERMINADO" });
  });

  it("valor da operação zero: fator e projeções INDETERMINADO com motivo (sem divisão por zero)", () => {
    const proposta = { fornecedor: "S", uf: "MG", regime: "SIMPLES_NACIONAL", volumeAnualEstimado: "100", itens: [] } as unknown as PropostaEqualizador;
    const resultado = {
      valores: { creditoRecuperavel: { total: "0.00" } },
      itens: [{ valorOperacao: "0.00" }],
    } as unknown as ResultadoProposta;
    const comparacao = { diferencaCredito: "0.00" } as unknown as ComparacaoRegime;
    const i = calcularImpacto({ proposta, resultado, comparacao, ranking: { disponivel: false, codigo: "X", motivo: "teste" } });
    expect(i.fatorProjecao).toBe("INDETERMINADO");
    expect(i.projecaoAnual).toMatchObject({ creditoRecuperavelAnual: "INDETERMINADO", diferencaCreditoRegimeAnual: "INDETERMINADO" });
    expect(i.motivo).toMatch(/igual a zero/);
  });

  it("volume inválido (zero/negativo) => 422 VOLUME_ANUAL_INVALIDO", async () => {
    await expect(equalizar(entrada2027([simples("9", { volumeAnualEstimado: "0" })]), deps)).rejects.toMatchObject({ codigo: "VOLUME_ANUAL_INVALIDO" });
    await expect(equalizar(entrada2027([simples("9", { volumeAnualEstimado: "-5" })]), deps)).rejects.toMatchObject({ codigo: "VOLUME_ANUAL_INVALIDO" });
  });
});

describe("impacto: diferença de custo líquido vs. melhor proposta", () => {
  it("Simples 90,00 (custo líquido 88,94) × regular 100,00 (100,00): melhor tem 0; a outra +11,06 (12,4353%) e projeção linear", async () => {
    const r = await equalizar(entrada2027([simples("9", { volumeAnualEstimado: "9000" }), regular("A", "10", { volumeAnualEstimado: "1000" })]), deps);
    expect(r.propostas[0].impacto!.diferencaCustoLiquidoVsMelhor).toEqual({
      status: "OK", melhor: { indice: 0, fornecedor: "S", custoLiquido: "88.94" }, custoLiquidoProposta: "88.94", diferenca: "0.00", percentual: "0.0000",
      projecaoAnual: { rotulo: "projeção linear a partir desta cotação", diferencaAnual: "0.00" },
    });
    // 11,06 × 1000 ÷ 100,00 = 110,60
    expect(r.propostas[1].impacto!.diferencaCustoLiquidoVsMelhor).toEqual({
      status: "OK", melhor: { indice: 0, fornecedor: "S", custoLiquido: "88.94" }, custoLiquidoProposta: "100.00", diferenca: "11.06", percentual: "12.4353",
      projecaoAnual: { rotulo: ROTULO_PROJECAO_LINEAR, diferencaAnual: "110.60" },
    });
  });

  it("sem volume: sem projeção; a diferença de crédito por regime segue informada", async () => {
    const r = await equalizar(entrada2027([simples("9"), regular("A", "10")]), deps);
    expect(r.propostas[1].impacto!.diferencaCustoLiquidoVsMelhor.projecaoAnual).toBeNull();
    expect(r.propostas[0].impacto!.diferencaCreditoRegime).toBe("6.94");
  });

  it("sem ranking comparável: não avaliado com o motivo do ranking", async () => {
    const r = await equalizar(entrada2027([simples("9")]), deps);
    expect(r.propostas[0].impacto!.diferencaCustoLiquidoVsMelhor).toMatchObject({
      status: "NAO_AVALIADO", melhor: null, diferenca: null, percentual: null, projecaoAnual: null, motivo: expect.stringContaining("Sem ranking comparável: Apenas uma proposta"),
    });
  });

  it("proposta fora do ranking (indeterminada, 2026): não avaliado", async () => {
    const r = await equalizar(entrada2026([simples("9"), regular("A", "10")]), deps);
    expect(r.propostas[0].impacto!.diferencaCustoLiquidoVsMelhor.status).toBe("NAO_AVALIADO");
  });
});
