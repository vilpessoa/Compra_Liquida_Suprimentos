import { describe, expect, it } from "vitest";
import { classificar, MOTIVO_REGRA_NAO_CONFIGURADA, normalizarRegra } from "./classificacao";
import { equalizar } from "./equalizador";
import type {
  ComparacaoRegime, Criticidade, MetricasImpacto, PropostaEqualizador, RegraClassificacao, SimulacaoHibrida,
} from "./tipos";
import { deps, entrada2027, regular, simples } from "./teste-fixtures";

// ───────── blocos sintéticos (a função é pura; os cenários integrados estão mais abaixo) ─────────
const cmp = (o: Partial<ComparacaoRegime> = {}): ComparacaoRegime => ({
  status: "OK", rotulo: "Diferença de crédito por regime", descricao: "", creditoObtido: "1.00", creditoRegimeRegular: "3.00",
  diferencaCredito: "2.00", diferencaPercentualSobreValor: "2.0000", valorOperacaoBase: "100.00", observacao: "teste", origemAliquotasRegimeRegular: "teste", ...o,
});
const imp = (o: Partial<MetricasImpacto> = {}): MetricasImpacto => ({
  status: "OK", criticidade: null, creditoRecuperavelCotacao: "1.00", diferencaCreditoRegime: "2.00", volumeAnualEstimado: null,
  fatorProjecao: null, projecaoAnual: null, ...o,
});
const proj = (diferencaAnual: string | null): MetricasImpacto["projecaoAnual"] => ({
  rotulo: "projeção linear a partir desta cotação", creditoRecuperavelAnual: "10.00", diferencaCreditoRegimeAnual: diferencaAnual,
});
const hib = (o: Partial<SimulacaoHibrida> = {}): SimulacaoHibrida =>
  ({ status: "OK", indeterminacoes: [], ganhoCredito: "1.00", deltaCustoLiquido: "-1.00", ...o }) as unknown as SimulacaoHibrida;
const prop = (o: Partial<PropostaEqualizador> = {}): PropostaEqualizador =>
  ({ fornecedor: "S", uf: "MG", regime: "SIMPLES_NACIONAL", itens: [], ...o }) as unknown as PropostaEqualizador;

const run = (a: { p?: Partial<PropostaEqualizador>; c?: ComparacaoRegime | null; h?: SimulacaoHibrida | null; i?: MetricasImpacto; r?: RegraClassificacao }) =>
  classificar({ proposta: prop(a.p), indice: 0, comparacao: a.c === undefined ? cmp() : a.c, hibrido: a.h ?? null, impacto: a.i ?? imp(), regra: a.r });

describe("classificacao: regra configurável", () => {
  it("regra ausente, vazia ou sem nenhum critério => null com motivo 'regra não configurada'", () => {
    for (const r of [undefined, {}, { criticidadesQueExigemNegociacao: [] as Criticidade[] }]) {
      const x = run({ r });
      expect(x.classificacao).toBeNull();
      expect(x.motivo).toBe(MOTIVO_REGRA_NAO_CONFIGURADA);
      expect(x.motivo).toBe("regra não configurada");
    }
  });

  it("limites inválidos => ErroEntrada REGRA_CLASSIFICACAO_INVALIDA", () => {
    expect(() => normalizarRegra({ limiteImpactoAnual: "-1" })).toThrowError(/não negativo/);
    expect(() => normalizarRegra({ limiteDiferencaCreditoPercentual: "abc" })).toThrow();
  });

  it("APOIAR: Simples + híbrido OK + Δ custo líquido < 0 (precede NEGOCIAR)", () => {
    const x = run({ h: hib({ ganhoCredito: "6.94", deltaCustoLiquido: "-0.94" }), p: { simularHibrido: true }, r: { limiteDiferencaCreditoPercentual: "1" } });
    expect(x.classificacao!.sugerida).toBe("APOIAR");
    expect(x.classificacao!.justificativa.join("\n")).toMatch(/APOIAR: atendido — no preço simulado o híbrido reduz o custo líquido do comprador \(Δ R\$ -0\.94; ganho de crédito R\$ 6\.94\)/);
    expect(x.classificacao!.justificativa.join("\n")).toMatch(/NEGOCIAR \(diferença de crédito % ≥ limite\): 2\.0000% .* ≥ 1% — atendido/);
    expect(x.classificacao!.regraAplicada).toEqual({ limiteDiferencaCreditoPercentual: "1", limiteImpactoAnual: null, criticidadesQueExigemNegociacao: [] });
    expect(x.classificacao!.substituirRequerConfirmacao).toBe(true);
  });

  it("ganho de crédito com Δ custo líquido ≥ 0 NÃO apoia (ganho isolado não justifica APOIAR)", () => {
    const x = run({ h: hib({ ganhoCredito: "11.00", deltaCustoLiquido: "11.15" }), p: { simularHibrido: true }, r: { limiteDiferencaCreditoPercentual: "50" } });
    expect(x.classificacao!.sugerida).toBe("MONITORAR");
    expect(x.classificacao!.justificativa[0]).toMatch(/APOIAR: não atendido — no preço simulado o híbrido não reduz o custo líquido \(Δ \+R\$ 11\.15/);
    expect(run({ h: hib({ deltaCustoLiquido: "0.00" }), p: { simularHibrido: true }, r: { limiteDiferencaCreditoPercentual: "50" } }).classificacao!.sugerida).toBe("MONITORAR");
  });

  it("NEGOCIAR por diferença de crédito %: ≥ limite (inclusive igualdade)", () => {
    expect(run({ r: { limiteDiferencaCreditoPercentual: "2" } }).classificacao!.sugerida).toBe("NEGOCIAR");
    expect(run({ r: { limiteDiferencaCreditoPercentual: "2.0001" } }).classificacao!.sugerida).toBe("MONITORAR");
  });

  it("NEGOCIAR por impacto anual projetado (≥ limite); abaixo => MONITORAR", () => {
    const i = imp({ projecaoAnual: proj("500.00") });
    expect(run({ i, r: { limiteImpactoAnual: "500" } }).classificacao!.sugerida).toBe("NEGOCIAR");
    expect(run({ i, r: { limiteImpactoAnual: "500.01" } }).classificacao!.sugerida).toBe("MONITORAR");
    expect(run({ i, r: { limiteImpactoAnual: "500" } }).classificacao!.justificativa[1]).toMatch(/R\$ 500\.00 ≥ R\$ 500.*projeção linear/);
  });

  it("NEGOCIAR por criticidade na lista com diferença > 0; criticidade fora da lista ou diferença 0 não dispara", () => {
    const r: RegraClassificacao = { criticidadesQueExigemNegociacao: ["ALTA"] };
    expect(run({ p: { criticidade: "ALTA" }, r }).classificacao!.sugerida).toBe("NEGOCIAR");
    const baixa = run({ p: { criticidade: "BAIXA" }, r });
    expect(baixa.classificacao!.sugerida).toBe("MONITORAR");
    expect(baixa.classificacao!.justificativa[1]).toMatch(/BAIXA não está na lista/);
    const zero = run({ p: { criticidade: "ALTA" }, c: cmp({ diferencaCredito: "0.00", diferencaPercentualSobreValor: "0.0000" }), r });
    expect(zero.classificacao!.sugerida).toBe("MONITORAR");
    expect(zero.classificacao!.justificativa[1]).toMatch(/diferença de crédito = R\$ 0\.00 — não atendido/);
  });

  it("MONITORAR quando todos os critérios avaliados ficam abaixo; critério sem entrada opcional é listado como não avaliado", () => {
    const x = run({ r: { limiteDiferencaCreditoPercentual: "5", limiteImpactoAnual: "1000", criticidadesQueExigemNegociacao: ["ALTA"] } });
    expect(x.classificacao!.sugerida).toBe("MONITORAR");
    const j = x.classificacao!.justificativa.join("\n");
    expect(j).toMatch(/2\.0000% .* < 5% — não atendido/);
    expect(j).toMatch(/não avaliado \(volume anual estimado não informado\)/);
    expect(j).toMatch(/não avaliado \(criticidade não informada\)/);
  });

  it("nenhum critério avaliável (só faltam entradas opcionais) => sem sugestão com motivo", () => {
    const x = run({ r: { limiteImpactoAnual: "1000" } });
    expect(x.classificacao!.sugerida).toBeNull();
    expect(x.classificacao!.motivoSemSugestao).toMatch(/Nenhum critério configurado pôde ser avaliado/);
  });

  it("métrica INDETERMINADA e nenhum critério atendido => sem sugestão com motivo (nunca MONITORAR por omissão)", () => {
    const x = run({ c: cmp({ status: "INDETERMINADO", diferencaCredito: "INDETERMINADO", diferencaPercentualSobreValor: "INDETERMINADO", motivo: "Lado Simples: 2026" }), r: { limiteDiferencaCreditoPercentual: "1" } });
    expect(x.classificacao!.sugerida).toBeNull();
    expect(x.classificacao!.motivoSemSugestao).toMatch(/INDETERMINADA/);
    expect(x.classificacao!.justificativa[1]).toMatch(/INDETERMINADO — Lado Simples: 2026/);
  });

  it("critério atendido com valor determinado vale mesmo que outro critério seja INDETERMINADO", () => {
    const x = run({ c: cmp({ diferencaPercentualSobreValor: "9.0000" }), i: imp({ projecaoAnual: proj("INDETERMINADO") }), r: { limiteDiferencaCreditoPercentual: "5", limiteImpactoAnual: "10" } });
    expect(x.classificacao!.sugerida).toBe("NEGOCIAR");
  });

  it("híbrido solicitado e INDETERMINADO: APOIAR não pode ser descartado => sem sugestão", () => {
    const x = run({ p: { simularHibrido: true }, h: hib({ status: "INDETERMINADO", ganhoCredito: "INDETERMINADO", deltaCustoLiquido: "INDETERMINADO", indeterminacoes: [{ codigo: "X", mensagem: "híbrido indisponível" }] }), r: { limiteDiferencaCreditoPercentual: "1" } });
    expect(x.classificacao!.sugerida).toBeNull();
    expect(x.classificacao!.motivoSemSugestao).toMatch(/Simples híbrido.*INDETERMINADO/);
  });

  it("fornecedor do regime regular: critérios de diferença de crédito não se aplicam => sem sugestão com motivo", () => {
    const x = run({ p: { regime: "REGULAR", criticidade: "ALTA" }, c: null, r: { limiteDiferencaCreditoPercentual: "1", criticidadesQueExigemNegociacao: ["ALTA"] } });
    expect(x.classificacao!.sugerida).toBeNull();
    expect(x.classificacao!.justificativa.join("\n")).toMatch(/não se aplica \(fornecedor do regime regular\)/);
  });
});

describe("classificacao: decisão do comprador (SUBSTITUIR nunca é sugerido)", () => {
  const r: RegraClassificacao = { limiteDiferencaCreditoPercentual: "1" };

  it("SUBSTITUIR nunca aparece como sugestão, em nenhum ramo", () => {
    const todos = [
      run({ r }), run({ r: { limiteDiferencaCreditoPercentual: "99" } }), run({ h: hib(), p: { simularHibrido: true }, r }),
      run({ c: cmp({ diferencaPercentualSobreValor: "INDETERMINADO" }), r }),
    ];
    for (const x of todos) expect(x.classificacao!.sugerida).not.toBe("SUBSTITUIR");
  });

  it("SUBSTITUIR exige justificativa (mesmo com regra e mesmo sem regra)", () => {
    expect(() => run({ p: { decisaoComprador: "SUBSTITUIR" }, r })).toThrowError(/justificativaDecisao/);
    expect(() => run({ p: { decisaoComprador: "SUBSTITUIR", justificativaDecisao: "  " }, r })).toThrow();
    expect(() => run({ p: { decisaoComprador: "SUBSTITUIR", justificativaDecisao: "ok" }, r })).toThrow();
    const x = run({ p: { decisaoComprador: "SUBSTITUIR", justificativaDecisao: "Sem alternativa viável: fornecedor não regulariza situação" }, r });
    expect(x.classificacao!.sugerida).toBe("NEGOCIAR");
    expect(x.classificacao!.decisaoComprador).toBe("SUBSTITUIR");
    expect(x.classificacao!.justificativaDecisao).toMatch(/Sem alternativa viável/);
    expect(x.decisao).toEqual({ decisao: "SUBSTITUIR", justificativaDecisao: expect.stringContaining("Sem alternativa"), sugeridaNoMomento: "NEGOCIAR" });
  });

  it("decisão igual à sugestão não exige justificativa; diferente exige", () => {
    const ok = run({ p: { decisaoComprador: "NEGOCIAR" }, r });
    expect(ok.classificacao!.decisaoComprador).toBe("NEGOCIAR");
    expect(ok.classificacao!.justificativaDecisao).toBeUndefined();
    expect(() => run({ p: { decisaoComprador: "MONITORAR" }, r })).toThrowError(/difere da sugestão \(NEGOCIAR\)/);
    const com = run({ p: { decisaoComprador: "MONITORAR", justificativaDecisao: "Contrato encerra em 30 dias" }, r });
    expect(com.decisao).toMatchObject({ decisao: "MONITORAR", sugeridaNoMomento: "NEGOCIAR" });
  });

  it("sem sugestão (regra ausente ou métrica indeterminada) toda decisão exige justificativa; sem regra, classificacao segue null", () => {
    expect(() => run({ p: { decisaoComprador: "MONITORAR" } })).toThrow();
    const x = run({ p: { decisaoComprador: "MONITORAR", justificativaDecisao: "Decisão manual do comprador" } });
    expect(x.classificacao).toBeNull();
    expect(x.motivo).toBe("regra não configurada");
    expect(x.decisao).toMatchObject({ decisao: "MONITORAR", sugeridaNoMomento: null });
  });
});

describe("classificacao: integrada ao Equalizador (2027)", () => {
  it("regra presente: justificativa com valores e limites; ranking e valores originais intactos", async () => {
    const r = await equalizar(
      entrada2027([simples("9", { simularHibrido: true, volumeAnualEstimado: "9000", criticidade: "ALTA" }), regular("A", "10")], {
        regraClassificacao: { limiteDiferencaCreditoPercentual: "5", limiteImpactoAnual: "500", criticidadesQueExigemNegociacao: ["ALTA"] },
      }),
      deps,
    );
    const c = r.propostas[0].classificacao!;
    // mesmo preço: Δ custo líquido +1,06 (pior) => não apoia; diferença 7,7111% ≥ 5% => NEGOCIAR
    expect(c.sugerida).toBe("NEGOCIAR");
    expect(c.justificativa[0]).toMatch(/APOIAR: não atendido.*Δ \+R\$ 1\.06/);
    expect(c.justificativa).toHaveLength(4);
    expect(c.justificativa[1]).toContain("7.7111%");
    expect(c.justificativa[2]).toContain("R$ 694.00");
    expect(r.propostas[1].classificacao!.sugerida).toBe("MONITORAR"); // fornecedor regular: diferença nula por definição
    expect(r.propostas[1].classificacao!.justificativa[1]).toMatch(/0\.0000% .* < 5% — não atendido/);
    expect(r.propostas[0].classificacaoMotivo).toBeUndefined();
  });

  it("sem regra: classificacao null + classificacaoMotivo", async () => {
    const r = await equalizar(entrada2027([simples()]), deps);
    expect(r.propostas[0].classificacao).toBeNull();
    expect(r.propostas[0].classificacaoMotivo).toBe("regra não configurada");
  });

  it("SUBSTITUIR só entra por decisão com justificativa: 422 sem ela, ecoado com ela", async () => {
    const base = { regraClassificacao: { limiteDiferencaCreditoPercentual: "5" } };
    await expect(equalizar(entrada2027([simples("9", { decisaoComprador: "SUBSTITUIR" })], base), deps)).rejects.toMatchObject({
      codigo: "JUSTIFICATIVA_DECISAO_OBRIGATORIA", campo: "propostas[0].justificativaDecisao",
    });
    const r = await equalizar(entrada2027([simples("9", { decisaoComprador: "SUBSTITUIR", justificativaDecisao: "Fornecedor sem regularidade fiscal" })], base), deps);
    expect(r.propostas[0].classificacao!.sugerida).toBe("NEGOCIAR");
    expect(r.propostas[0].classificacao!.decisaoComprador).toBe("SUBSTITUIR");
    expect(r.propostas[0].decisaoComprador).toMatchObject({ decisao: "SUBSTITUIR", sugeridaNoMomento: "NEGOCIAR" });
  });
});

describe("classificacao: APOIAR depende do custo líquido (caso Simples 950,00, 2027)", () => {
  const regra = { limiteDiferencaCreditoPercentual: "50" };

  it("mesmo preço: crédito 11,15 → 84,56 mas custo líquido 938,85 → 950,00 (Δ +11,15): NÃO APOIAR", async () => {
    const r = await equalizar(entrada2027([simples("95", { simularHibrido: true })], { regraClassificacao: regra }), deps);
    const p = r.propostas[0];
    expect(p.valores).toMatchObject({ valorOperacao: "950.00", custoLiquido: "938.85", creditoRecuperavel: { total: "11.15" } });
    const h = p.simulacaoHibrida!;
    expect(h).toMatchObject({ creditoRecuperavel: "84.56", custoLiquido: "950.00", ganhoCredito: "73.41", deltaCustoLiquido: "11.15" });
    expect(p.classificacao!.sugerida).not.toBe("APOIAR");
    expect(p.classificacao!.sugerida).toBe("MONITORAR");
    expect(p.classificacao!.justificativa[0]).toMatch(/não atendido — no preço simulado o híbrido não reduz o custo líquido \(Δ \+R\$ 11\.15/);
  });

  it("preço renegociado que torna Δ < 0 => APOIAR", async () => {
    // valor unitário 90 (total 900,00 < equilíbrio 938,85)
    const r = await equalizar(entrada2027([simples("95", { simularHibrido: true, precoRenegociadoHibrido: ["90"] })], { regraClassificacao: regra }), deps);
    const h = r.propostas[0].simulacaoHibrida!;
    expect(h.valorOperacao).toBe("900.00");
    expect(h.custoLiquido).toBe("900.00");
    expect(h.deltaCustoLiquido).toBe("-38.85");
    expect(r.propostas[0].classificacao!.sugerida).toBe("APOIAR");
    expect(r.propostas[0].classificacao!.justificativa[0]).toMatch(/atendido — no preço simulado o híbrido reduz o custo líquido/);
  });
});
