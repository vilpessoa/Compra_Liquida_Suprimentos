import { describe, expect, it } from "vitest";
import { classificar, MOTIVO_REGRA_NAO_CONFIGURADA, normalizarRegra } from "./classificacao";
import { equalizar } from "./equalizador";
import type {
  Criticidade, DiferencaCustoLiquidoVsMelhor, MetricasImpacto, PropostaEqualizador, RegraClassificacao, SimulacaoHibrida,
} from "./tipos";
import { deps, entrada2027, regular, simples } from "./teste-fixtures";

// ───────── blocos sintéticos (a função é pura; os cenários integrados estão mais abaixo) ─────────
const dcl = (o: Partial<DiferencaCustoLiquidoVsMelhor> = {}): DiferencaCustoLiquidoVsMelhor => ({
  status: "OK", melhor: { indice: 1, fornecedor: "M", custoLiquido: "100.00" }, custoLiquidoProposta: "102.00", diferenca: "2.00", percentual: "2.0000",
  projecaoAnual: null, ...o,
});
const dclNaoAvaliado = (motivo: string) => dcl({ status: "NAO_AVALIADO", motivo, melhor: null, custoLiquidoProposta: null, diferenca: null, percentual: null });
const imp = (o: Partial<MetricasImpacto> = {}, d: DiferencaCustoLiquidoVsMelhor = dcl()): MetricasImpacto => ({
  status: "OK", criticidade: null, creditoRecuperavelCotacao: "1.00", diferencaCreditoRegime: "2.00", diferencaCustoLiquidoVsMelhor: d, volumeAnualEstimado: null,
  fatorProjecao: null, projecaoAnual: null, ...o,
});
const proj = (diferencaAnual: string): DiferencaCustoLiquidoVsMelhor["projecaoAnual"] => ({ rotulo: "projeção linear a partir desta cotação", diferencaAnual });
const hib = (o: Partial<SimulacaoHibrida> = {}): SimulacaoHibrida =>
  ({ status: "OK", indeterminacoes: [], ganhoCredito: "1.00", deltaCustoLiquido: "-1.00", ...o }) as unknown as SimulacaoHibrida;
const prop = (o: Partial<PropostaEqualizador> = {}): PropostaEqualizador =>
  ({ fornecedor: "S", uf: "MG", regime: "SIMPLES_NACIONAL", itens: [], ...o }) as unknown as PropostaEqualizador;

const run = (a: { p?: Partial<PropostaEqualizador>; d?: DiferencaCustoLiquidoVsMelhor; h?: SimulacaoHibrida | null; i?: Partial<MetricasImpacto>; r?: RegraClassificacao }) =>
  classificar({ proposta: prop(a.p), indice: 0, hibrido: a.h ?? null, impacto: imp(a.i, a.d), regra: a.r });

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
    expect(() => normalizarRegra({ limiteDiferencaCustoLiquidoPercentual: "abc" })).toThrow();
  });

  it("campo antigo limiteDiferencaCustoLiquidoPercentual => ErroEntrada REGRA_CAMPO_DESCONTINUADO (sem conversão silenciosa)", () => {
    const antiga = { limiteDiferencaCustoLiquidoPercentual: "1" } as unknown as RegraClassificacao;
    expect(() => normalizarRegra(antiga)).toThrowError(/descontinuado.*limiteDiferencaCustoLiquidoPercentual/);
    expect(() => normalizarRegra(antiga)).toThrowError(expect.objectContaining({ codigo: "REGRA_CAMPO_DESCONTINUADO", campo: "regraClassificacao.limiteDiferencaCustoLiquidoPercentual" }));
    expect(() => run({ r: antiga })).toThrow();
  });

  it("APOIAR: Simples + híbrido OK + Δ custo líquido < 0 (precede NEGOCIAR)", () => {
    const x = run({ h: hib({ ganhoCredito: "6.94", deltaCustoLiquido: "-0.94" }), p: { simularHibrido: true }, r: { limiteDiferencaCustoLiquidoPercentual: "1" } });
    expect(x.classificacao!.sugerida).toBe("APOIAR");
    expect(x.classificacao!.justificativa.join("\n")).toMatch(/APOIAR: atendido — no preço simulado o híbrido reduz o custo líquido do comprador \(Δ R\$ -0\.94; ganho de crédito R\$ 6\.94\)/);
    expect(x.classificacao!.justificativa.join("\n")).toMatch(/NEGOCIAR \(diferença de custo líquido vs\. melhor proposta % ≥ 1%\): 2\.0000% .* ≥ 1% — atendido/);
    expect(x.classificacao!.regraAplicada).toEqual({ limiteDiferencaCustoLiquidoPercentual: "1", limiteImpactoAnual: null, criticidadesQueExigemNegociacao: [] });
    expect(x.classificacao!.substituirRequerConfirmacao).toBe(true);
  });

  it("ganho de crédito com Δ custo líquido ≥ 0 NÃO apoia (ganho isolado não justifica APOIAR)", () => {
    const x = run({ h: hib({ ganhoCredito: "11.00", deltaCustoLiquido: "11.15" }), p: { simularHibrido: true }, r: { limiteDiferencaCustoLiquidoPercentual: "50" } });
    expect(x.classificacao!.sugerida).toBe("MONITORAR");
    expect(x.classificacao!.justificativa[0]).toMatch(/APOIAR: não atendido — no preço simulado o híbrido não reduz o custo líquido \(Δ \+R\$ 11\.15/);
    expect(run({ h: hib({ deltaCustoLiquido: "0.00" }), p: { simularHibrido: true }, r: { limiteDiferencaCustoLiquidoPercentual: "50" } }).classificacao!.sugerida).toBe("MONITORAR");
  });

  it("NEGOCIAR por diferença de custo líquido %: ≥ limite (inclusive igualdade)", () => {
    expect(run({ r: { limiteDiferencaCustoLiquidoPercentual: "2" } }).classificacao!.sugerida).toBe("NEGOCIAR");
    expect(run({ r: { limiteDiferencaCustoLiquidoPercentual: "2.0001" } }).classificacao!.sugerida).toBe("MONITORAR");
  });

  it("a melhor proposta (diferença 0) não é NEGOCIAR por custo", () => {
    const melhor = dcl({ custoLiquidoProposta: "100.00", diferenca: "0.00", percentual: "0.0000" });
    const x = run({ d: melhor, r: { limiteDiferencaCustoLiquidoPercentual: "1", criticidadesQueExigemNegociacao: ["ALTA"] }, p: { criticidade: "ALTA" } });
    expect(x.classificacao!.sugerida).toBe("MONITORAR");
    expect(x.classificacao!.justificativa.join("\n")).toMatch(/0\.0000% .* < 1% — não atendido/);
    expect(x.classificacao!.justificativa.join("\n")).toMatch(/diferença de custo líquido vs\. melhor = R\$ 0\.00 — não atendido/);
  });

  it("a diferença de crédito por regime é informativa: não altera a classificação nem aparece como critério", () => {
    const a = run({ i: { diferencaCreditoRegime: "999.00" }, r: { limiteDiferencaCustoLiquidoPercentual: "5" } });
    const b = run({ i: { diferencaCreditoRegime: "0.00" }, r: { limiteDiferencaCustoLiquidoPercentual: "5" } });
    expect(a.classificacao!.sugerida).toBe("MONITORAR");
    expect(a.classificacao).toEqual(b.classificacao);
    expect(a.classificacao!.justificativa.join("\n")).not.toMatch(/crédito por regime/);
  });

  it("NEGOCIAR por impacto anual projetado (≥ limite); abaixo => MONITORAR", () => {
    const d = dcl({ projecaoAnual: proj("500.00") });
    const p = { volumeAnualEstimado: "1000" };
    expect(run({ d, p, r: { limiteImpactoAnual: "500" } }).classificacao!.sugerida).toBe("NEGOCIAR");
    expect(run({ d, p, r: { limiteImpactoAnual: "500.01" } }).classificacao!.sugerida).toBe("MONITORAR");
    expect(run({ d, p, r: { limiteImpactoAnual: "500" } }).classificacao!.justificativa[1]).toMatch(/R\$ 500\.00 ≥ R\$ 500.*projeção linear/);
  });

  it("NEGOCIAR por criticidade na lista com diferença de custo líquido > 0; fora da lista ou diferença 0 não dispara", () => {
    const r: RegraClassificacao = { criticidadesQueExigemNegociacao: ["ALTA"] };
    expect(run({ p: { criticidade: "ALTA" }, r }).classificacao!.sugerida).toBe("NEGOCIAR");
    const baixa = run({ p: { criticidade: "BAIXA" }, r });
    expect(baixa.classificacao!.sugerida).toBe("MONITORAR");
    expect(baixa.classificacao!.justificativa[1]).toMatch(/BAIXA não está na lista/);
    const zero = run({ p: { criticidade: "ALTA" }, d: dcl({ custoLiquidoProposta: "100.00", diferenca: "0.00", percentual: "0.0000" }), r });
    expect(zero.classificacao!.sugerida).toBe("MONITORAR");
    expect(zero.classificacao!.justificativa[1]).toMatch(/diferença de custo líquido vs\. melhor = R\$ 0\.00 — não atendido/);
  });

  it("MONITORAR quando todos os critérios avaliados ficam abaixo; critério sem entrada opcional é 'não avaliado: <motivo>'", () => {
    const x = run({ r: { limiteDiferencaCustoLiquidoPercentual: "5", limiteImpactoAnual: "1000", criticidadesQueExigemNegociacao: ["ALTA"] } });
    expect(x.classificacao!.sugerida).toBe("MONITORAR");
    const j = x.classificacao!.justificativa.join("\n");
    expect(j).toMatch(/2\.0000% .* < 5% — não atendido/);
    expect(j).toMatch(/não avaliado: volume anual estimado não informado/);
    expect(j).toMatch(/não avaliado: criticidade não informada/);
  });

  it("nenhum critério avaliável (só faltam entradas opcionais) => sem sugestão com motivo", () => {
    const x = run({ r: { limiteImpactoAnual: "1000" } });
    expect(x.classificacao!.sugerida).toBeNull();
    expect(x.classificacao!.motivoSemSugestao).toMatch(/Nenhum critério configurado pôde ser avaliado/);
  });

  it("sem ranking comparável: critérios de custo 'não avaliado: <motivo do ranking>' e sem sugestão (nunca MONITORAR por omissão)", () => {
    const d = dclNaoAvaliado("Sem ranking comparável: Apenas uma proposta com status OK.");
    const x = run({ d, p: { criticidade: "ALTA", volumeAnualEstimado: "1000" }, r: { limiteDiferencaCustoLiquidoPercentual: "1", limiteImpactoAnual: "10", criticidadesQueExigemNegociacao: ["ALTA"] } });
    expect(x.classificacao!.sugerida).toBeNull();
    expect(x.classificacao!.motivoSemSugestao).toMatch(/Nenhum critério configurado pôde ser avaliado/);
    const j = x.classificacao!.justificativa;
    expect(j.filter((l) => /não avaliado: .*Sem ranking comparável/.test(l))).toHaveLength(3);
  });

  it("percentual sem base (melhor com custo líquido 0): critério % não avaliado, demais seguem avaliáveis", () => {
    const d = dcl({ percentual: null, motivoPercentual: "Custo líquido da melhor proposta igual a zero: não há base para o percentual." });
    const x = run({ d, p: { criticidade: "ALTA" }, r: { limiteDiferencaCustoLiquidoPercentual: "1", criticidadesQueExigemNegociacao: ["ALTA"] } });
    expect(x.classificacao!.sugerida).toBe("NEGOCIAR");
    expect(x.classificacao!.justificativa[1]).toMatch(/não avaliado: Custo líquido da melhor proposta igual a zero/);
  });

  it("critério atendido vale mesmo que outro não seja avaliável", () => {
    const x = run({ d: dcl({ percentual: "9.0000" }), r: { limiteDiferencaCustoLiquidoPercentual: "5", limiteImpactoAnual: "10" } });
    expect(x.classificacao!.sugerida).toBe("NEGOCIAR");
  });

  it("híbrido solicitado e INDETERMINADO: APOIAR não pode ser descartado => sem sugestão", () => {
    const x = run({ p: { simularHibrido: true }, h: hib({ status: "INDETERMINADO", ganhoCredito: "INDETERMINADO", deltaCustoLiquido: "INDETERMINADO", indeterminacoes: [{ codigo: "X", mensagem: "híbrido indisponível" }] }), r: { limiteDiferencaCustoLiquidoPercentual: "1" } });
    expect(x.classificacao!.sugerida).toBeNull();
    expect(x.classificacao!.motivoSemSugestao).toMatch(/Simples híbrido.*INDETERMINADO/);
  });

  it("fornecedor do regime regular: os critérios de custo líquido também se aplicam (APOIAR não)", () => {
    const x = run({ p: { regime: "REGULAR", criticidade: "ALTA" }, r: { limiteDiferencaCustoLiquidoPercentual: "1", criticidadesQueExigemNegociacao: ["ALTA"] } });
    expect(x.classificacao!.sugerida).toBe("NEGOCIAR");
    expect(x.classificacao!.justificativa[0]).toMatch(/APOIAR: não se aplica \(fornecedor do regime regular/);
  });
});

describe("classificacao: decisão do comprador (SUBSTITUIR nunca é sugerido)", () => {
  const r: RegraClassificacao = { limiteDiferencaCustoLiquidoPercentual: "1" };

  it("SUBSTITUIR nunca aparece como sugestão, em nenhum ramo", () => {
    const todos = [
      run({ r }), run({ r: { limiteDiferencaCustoLiquidoPercentual: "99" } }), run({ h: hib(), p: { simularHibrido: true }, r }),
      run({ d: dclNaoAvaliado("sem ranking"), r }),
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
  it("regra presente: Simples (melhor, diferença 0) não é NEGOCIAR; o regular mais caro é; ranking e valores originais intactos", async () => {
    const r = await equalizar(
      entrada2027([simples("9", { simularHibrido: true, volumeAnualEstimado: "9000", criticidade: "ALTA" }), regular("A", "10", { volumeAnualEstimado: "10000", criticidade: "ALTA" })], {
        regraClassificacao: { limiteDiferencaCustoLiquidoPercentual: "5", limiteImpactoAnual: "500", criticidadesQueExigemNegociacao: ["ALTA"] },
      }),
      deps,
    );
    const [s0, r0] = r.propostas;
    expect(r.ranking).toMatchObject({ disponivel: true, melhores: [0] });
    // Simples: crédito por regime seria 6,94 (informativo), mas o custo líquido é o MENOR => diferença 0 => não NEGOCIAR
    expect(s0.impacto!.diferencaCustoLiquidoVsMelhor).toMatchObject({ status: "OK", diferenca: "0.00", percentual: "0.0000", projecaoAnual: { diferencaAnual: "0.00" } });
    expect(s0.classificacao!.sugerida).toBe("MONITORAR");
    expect(s0.classificacao!.justificativa[0]).toMatch(/APOIAR: não atendido.*Δ \+R\$ 1\.06/);
    expect(s0.classificacao!.justificativa).toHaveLength(4);
    expect(s0.classificacao!.justificativa[1]).toMatch(/0\.0000% .* < 5% — não atendido/);
    expect(s0.comparacaoRegime).toMatchObject({ diferencaCredito: "6.94" });
    // Regular: custo líquido 100,00 vs. 88,94 => +11,06 (12,4353%) ; projeção 11,06 × 10000 ÷ 100,00 = 1106,00
    expect(r0.impacto!.diferencaCustoLiquidoVsMelhor).toMatchObject({ diferenca: "11.06", percentual: "12.4353", projecaoAnual: { diferencaAnual: "1106.00" } });
    expect(r0.classificacao!.sugerida).toBe("NEGOCIAR");
    expect(r0.classificacao!.justificativa.join("\n")).toMatch(/12\.4353% .* ≥ 5% — atendido/);
    expect(r0.classificacao!.justificativa.join("\n")).toContain("R$ 1106.00 ≥ R$ 500");
    expect(s0.classificacaoMotivo).toBeUndefined();
  });

  it("sem ranking comparável (uma só proposta): critérios de custo 'não avaliado' com o motivo do ranking e sem sugestão", async () => {
    const r = await equalizar(entrada2027([regular("A", "10")], { regraClassificacao: { limiteDiferencaCustoLiquidoPercentual: "5" } }), deps);
    const p = r.propostas[0];
    expect(p.impacto!.diferencaCustoLiquidoVsMelhor).toMatchObject({ status: "NAO_AVALIADO", diferenca: null, percentual: null });
    expect(p.impacto!.diferencaCustoLiquidoVsMelhor.motivo).toContain("Apenas uma proposta com status OK");
    expect(p.classificacao!.sugerida).toBeNull();
    expect(p.classificacao!.justificativa[1]).toMatch(/não avaliado: Sem ranking comparável: Apenas uma proposta/);
  });

  it("caso do relatório (2027): regular 950,00 e Simples 950,00 (custo líquido 938,85) — Simples é a melhor e NÃO sai Negociar; a regular sai", async () => {
    const regra = { limiteDiferencaCustoLiquidoPercentual: "1" };
    const r = await equalizar(entrada2027([simples("95"), regular("A", "95")], { regraClassificacao: regra }), deps);
    const [s0, r0] = r.propostas;
    expect(s0.valores!.custoLiquido).toBe("938.85");
    expect(r0.valores!.custoLiquido).toBe("950.00");
    expect(r.ranking).toMatchObject({ disponivel: true, melhores: [0] });
    expect(s0.impacto!.diferencaCustoLiquidoVsMelhor).toMatchObject({ diferenca: "0.00", percentual: "0.0000" });
    expect(s0.classificacao!.sugerida).not.toBe("NEGOCIAR");
    expect(s0.classificacao!.sugerida).toBe("MONITORAR");
    // 11,15 ÷ 938,85 × 100 = 1,18762…% (4 casas: 1,1876%)
    expect(r0.impacto!.diferencaCustoLiquidoVsMelhor).toMatchObject({ diferenca: "11.15", percentual: "1.1876", melhor: { indice: 0, custoLiquido: "938.85" } });
    expect(r0.classificacao!.sugerida).toBe("NEGOCIAR");
    expect(r0.classificacao!.justificativa.join("\n")).toMatch(/1\.1876% .* ≥ 1% — atendido/);
  });

  it("sem regra: classificacao null + classificacaoMotivo", async () => {
    const r = await equalizar(entrada2027([simples()]), deps);
    expect(r.propostas[0].classificacao).toBeNull();
    expect(r.propostas[0].classificacaoMotivo).toBe("regra não configurada");
  });

  it("SUBSTITUIR só entra por decisão com justificativa: 422 sem ela, ecoado com ela", async () => {
    const base = { regraClassificacao: { limiteDiferencaCustoLiquidoPercentual: "5" } };
    await expect(equalizar(entrada2027([simples("11", { decisaoComprador: "SUBSTITUIR" }), regular("A", "10")], base), deps)).rejects.toMatchObject({
      codigo: "JUSTIFICATIVA_DECISAO_OBRIGATORIA", campo: "propostas[0].justificativaDecisao",
    });
    const r = await equalizar(entrada2027([simples("11", { decisaoComprador: "SUBSTITUIR", justificativaDecisao: "Fornecedor sem regularidade fiscal" }), regular("A", "10")], base), deps);
    expect(r.propostas[0].classificacao!.sugerida).toBe("NEGOCIAR");
    expect(r.propostas[0].classificacao!.decisaoComprador).toBe("SUBSTITUIR");
    expect(r.propostas[0].decisaoComprador).toMatchObject({ decisao: "SUBSTITUIR", sugeridaNoMomento: "NEGOCIAR" });
  });
});

describe("classificacao: APOIAR depende do custo líquido (caso Simples 950,00, 2027)", () => {
  const regra = { limiteDiferencaCustoLiquidoPercentual: "50" };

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
