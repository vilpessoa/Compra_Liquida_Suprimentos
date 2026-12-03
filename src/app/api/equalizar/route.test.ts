import { describe, expect, it } from "vitest";
import { POST } from "./route";

const post = (corpo: unknown, headers: Record<string, string> = { "content-type": "application/json" }) =>
  POST(new Request("http://x/api/equalizar", { method: "POST", headers, body: typeof corpo === "string" ? corpo : JSON.stringify(corpo) }));

const item = (v: string) => ({ ncm: "76071120", cst: "000", cClassTrib: "000001", descricao: "Folha", quantidade: "10", unidade: "KG", valorOperacao: v });
const entrada = (extra: Record<string, unknown> = {}) => ({
  dataFatoGerador: "2026-06-15", compradorRegime: "REGULAR", compradorUf: "SP", compradorMunicipioIbge: 3550308, finalidadeUsoConsumoPessoal: false,
  propostas: [
    { fornecedor: "A", uf: "SP", regime: "REGULAR", itens: [item("10")] },
    { fornecedor: "B", uf: "MG", regime: "REGULAR", itens: [item(9.9 as unknown as string)] },
  ],
  ...extra,
});

describe("POST /api/equalizar", () => {
  it("200: resultado com ranking, valores e proveniência; no-store", async () => {
    const res = await post(entrada());
    expect(res.status).toBe(200);
    expect(res.headers.get("cache-control")).toBe("no-store");
    const j = await res.json();
    expect(j.propostas[0].valores.custoLiquido).toBe("100.00");
    expect(j.propostas[1].valores.custoLiquido).toBe("99.00");
    expect(j.ranking).toMatchObject({ disponivel: true, melhores: [1] });
    expect(j.proveniencia.adapter).toBe("snapshot");
  });

  it("400: campo desconhecido, regime inválido, mais de 3 propostas (zod)", async () => {
    const r1 = await post({ ...entrada(), campoQueNaoExiste: 1 });
    expect(r1.status).toBe(400);
    expect((await r1.json()).erro.codigo).toBe("ENTRADA_INVALIDA");
    const r2 = await post(entrada({ compradorRegime: "OUTRO" }));
    expect(r2.status).toBe(400);
    const p = entrada().propostas;
    const r3 = await post(entrada({ propostas: [...p, ...p] }));
    expect(r3.status).toBe(400);
    expect((await r3.json()).erro.detalhes[0].campo).toBe("propostas");
  });

  it("422: município inexistente (ErroEntrada) e alíquota nominal em 2026", async () => {
    const r = await post(entrada({ compradorMunicipioIbge: 1 }));
    expect(r.status).toBe(422);
    expect((await r.json()).erro).toMatchObject({ codigo: "MUNICIPIO_NAO_ENCONTRADO", campo: "compradorMunicipioIbge" });
    const r2 = await post(entrada({ aliquotasNominaisInformadas: { cbs: { valor: "1", citacao: "Ato fictício art. 1" } } }));
    expect(r2.status).toBe(422);
    expect((await r2.json()).erro.codigo).toBe("ALIQUOTAS_NOMINAIS_NAO_ADMITIDAS_2026");
  });

  it("2027 sem alíquotas: 200 com proposta INDETERMINADA e sem ranking", async () => {
    const j = await (await post(entrada({ dataFatoGerador: "2027-03-10" }))).json();
    expect(j.propostas.every((p: { status: string }) => p.status === "INDETERMINADO")).toBe(true);
    expect(j.ranking.disponivel).toBe(false);
  });

  it("415 sem JSON e 400 com JSON inválido", async () => {
    expect((await post("x", { "content-type": "text/plain" })).status).toBe(415);
    expect((await post("{", { "content-type": "application/json" })).status).toBe(400);
  });

  describe("Fase 2: análise de fornecedores", () => {
    const nominais = {
      cbs: { valor: "8.8", citacao: "Ato fictício de teste art. 1" },
      ibsUf: { valor: "0.05", citacao: "Ato fictício de teste art. 2" },
      ibsMun: { valor: "0.05", citacao: "Ato fictício de teste art. 3" },
    };
    const simples = (extra: Record<string, unknown> = {}) => ({
      fornecedor: "S", uf: "MG", regime: "SIMPLES_NACIONAL", aliquotasEfetivasSimples: { cbs: "1.1612", ibs: "0.0129", referencia: "PGDAS-D teste" },
      itens: [{ ...item("9"), cAtivSN: "01" }], ...extra,
    });
    const e2027 = (propostas: unknown[], extra: Record<string, unknown> = {}) =>
      entrada({ dataFatoGerador: "2027-06-15", aliquotasNominaisInformadas: nominais, propostas, ...extra });

    it("200: comparação de regime, híbrido, impacto, classificação, aviso e verificação ecoada", async () => {
      const res = await post(
        e2027(
          [
            simples({ simularHibrido: true, precoRenegociadoHibrido: [null], volumeAnualEstimado: "9000", criticidade: "ALTA", verificacaoFiscalComprador: { fonte: "CND (consulta manual)", data: "2027-06-01" } }),
            { fornecedor: "R", uf: "SP", regime: "REGULAR", itens: [item("8")] },
          ],
          { regraClassificacao: { limiteDiferencaCustoLiquidoPercentual: "5", criticidadesQueExigemNegociacao: ["ALTA"] } },
        ),
      );
      expect(res.status).toBe(200);
      const p = (await res.json()).propostas[0];
      expect(p.comparacaoRegime).toMatchObject({ status: "OK", creditoObtido: "1.06", creditoRegimeRegular: "8.00", diferencaCredito: "6.94" });
      expect(p.simulacaoHibrida).toMatchObject({ status: "OK", ganhoCredito: "6.94", impactoFornecedor: "NAO_DETERMINAVEL" });
      expect(p.impacto.projecaoAnual).toMatchObject({ rotulo: "projeção linear a partir desta cotação", diferencaCreditoRegimeAnual: "694.00" });
      // regular a 80,00 é a melhor; Simples 88,94 => +8,94 (11,175 -> 11.1750%); projeção 8,94 × 9000 ÷ 90 = 894,00
      expect(p.impacto.diferencaCustoLiquidoVsMelhor).toMatchObject({ status: "OK", diferenca: "8.94", percentual: "11.1750", projecaoAnual: { diferencaAnual: "894.00" } });
      expect(p.classificacao).toMatchObject({ sugerida: "NEGOCIAR", substituirRequerConfirmacao: true }); // mesmo preço: Δ custo líquido +1,06 não apoia
      expect(p.simulacaoHibrida.valorOperacaoEquilibrio).toBe("88.94");
      expect(p.comparacaoRegime.custoLiquidoRegimeRegularMesmoValor).toBe("90.00");
      expect(p.avisoSituacaoFiscal).toMatch(/situação fiscal não verificada/);
      expect(p.verificacaoFiscalComprador.rotulo).toBe("informado pelo comprador, não verificado pelo portal");
    });

    it("sem campos novos: classificacao null (regra não configurada) e retrocompatível", async () => {
      const j = await (await post(entrada())).json();
      expect(j.propostas[0].classificacao).toBeNull();
      expect(j.propostas[0].comparacaoRegime).toMatchObject({ status: "OK", diferencaCredito: "0.00" });
      expect(j.ranking).toMatchObject({ disponivel: true, melhores: [1] });
    });

    it("400: campo novo desconhecido (strict), criticidade/decisão inválidas", async () => {
      expect((await post(e2027([simples({ campoNovo: 1 })]))).status).toBe(400);
      expect((await post(e2027([simples({ criticidade: "MUITO" })]))).status).toBe(400);
      expect((await post(e2027([simples({ decisaoComprador: "DEMITIR" })]))).status).toBe(400);
      expect((await post(e2027([simples()], { regraClassificacao: { limiteInventado: "1" } }))).status).toBe(400);
    });

    it("422 REGRA_CAMPO_DESCONTINUADO: campo antigo limiteDiferencaCreditoPercentual (sem conversão silenciosa)", async () => {
      const res = await post(e2027([simples()], { regraClassificacao: { limiteDiferencaCreditoPercentual: "1" } }));
      expect(res.status).toBe(422);
      const erro = (await res.json()).erro;
      expect(erro).toMatchObject({ codigo: "REGRA_CAMPO_DESCONTINUADO", campo: "regraClassificacao.limiteDiferencaCreditoPercentual" });
      expect(erro.mensagem).toMatch(/limiteDiferencaCustoLiquidoPercentual/);
      // o campo novo é aceito
      expect((await post(e2027([simples()], { regraClassificacao: { limiteDiferencaCustoLiquidoPercentual: "1" } }))).status).toBe(200);
    });

    it("422: SUBSTITUIR sem justificativa, híbrido em fornecedor regular, volume inválido", async () => {
      const r1 = await post(e2027([simples({ decisaoComprador: "SUBSTITUIR" })]));
      expect(r1.status).toBe(422);
      expect((await r1.json()).erro).toMatchObject({ codigo: "JUSTIFICATIVA_DECISAO_OBRIGATORIA", campo: "propostas[0].justificativaDecisao" });
      const r2 = await post(e2027([{ fornecedor: "R", uf: "SP", regime: "REGULAR", itens: [item("10")], simularHibrido: true }]));
      expect(r2.status).toBe(422);
      expect((await r2.json()).erro.codigo).toBe("HIBRIDO_SOMENTE_SIMPLES");
      const r3 = await post(e2027([simples({ volumeAnualEstimado: "0" })]));
      expect((await r3.json()).erro.codigo).toBe("VOLUME_ANUAL_INVALIDO");
    });

    it("2026 com Simples: comparação e híbrido INDETERMINADO propagados (200)", async () => {
      const j = await (await post(entrada({ propostas: [simples({ simularHibrido: true })] }))).json();
      expect(j.propostas[0].comparacaoRegime).toMatchObject({ status: "INDETERMINADO", creditoObtido: "INDETERMINADO", diferencaCredito: "INDETERMINADO" });
      expect(j.propostas[0].simulacaoHibrida).toMatchObject({ status: "INDETERMINADO", ganhoCredito: "INDETERMINADO" });
    });
  });
});
