import { describe, expect, it } from "vitest";
import snapshot from "@/data/rtc/simples-nacional.json";
import { equalizar } from "./equalizador";
import { enquadramentoHibridoOficial, MSG_IMPACTO_FORNECEDOR, ROTULO_PRECO_MESMO_VALOR } from "./simples-hibrido";
import { deps, entrada2026, entrada2027, regular, simples } from "./teste-fixtures";

type Linha = Record<string, unknown>;
const tab = snapshot as unknown as Record<string, { rows: Linha[] }>;

describe("simples-hibrido: enquadramento oficial lido do snapshot", () => {
  it("o regime que não calcula tributos é SOMENTE_RECEITA (RASN_ID 5) e as linhas de enquadramento vêm da tabela", () => {
    const e = enquadramentoHibridoOficial("2027-06-15")!;
    const rasn = tab.REGIME_APURACAO_SIMPLES_NACIONAL.rows.find((r) => r.RASN_IN_CALCULA_TRIBUTOS === 0)!;
    expect(e.regimeApuracao).toMatchObject({ id: rasn.RASN_ID, codigo: rasn.RASN_CD, descricao: rasn.RASN_DESCRICAO, calculaTributos: false });
    expect(e.regimeApuracao.codigo).toBe("SOMENTE_RECEITA");
    expect(e.regimeApuracao.id).toBe(5);
    const esperadas = tab.ENQUADRAMENTO_REGIME_SIMPLES_NACIONAL.rows.filter((r) => r.ERSN_RASN_ID === 5);
    expect(e.enquadramentos).toHaveLength(esperadas.length);
    // CRT 1/2 + tpRegimeIBSCBS 1; NFS-e opSimpNac 3/4 + regApIBSCBSSN 3 (verificado na tabela oficial).
    expect(e.enquadramentos.filter((x) => x.vocabulario === "CRT").every((x) => x.tpRegimeIBSCBS === 1 && (x.crt === 1 || x.crt === 2))).toBe(true);
    expect(e.enquadramentos.filter((x) => x.vocabulario === "NFSE").every((x) => x.regApIBSCBSSN === 3 && (x.opSimpNac === 3 || x.opSimpNac === 4))).toBe(true);
    expect(e.vigenteNaData).toBe(true);
    expect(e.inicioVigencia).toBe("2027-01-01");
    expect(e.referenciaJava).toContain("CodigoRegimeApuracaoSimplesEnum.java:28-32");
  });

  it("antes do início de vigência o enquadramento não vigora", () => {
    expect(enquadramentoHibridoOficial("2026-12-31")!.vigenteNaData).toBe(false);
  });
});

describe("simples-hibrido: cenário por proposta do Simples", () => {
  it("2027, mesmo preço: tributos destacados pelo regime regular, desembolso, crédito, custo líquido, ganho e Δ", async () => {
    const r = await equalizar(entrada2027([simples("9", { simularHibrido: true })]), deps);
    const h = r.propostas[0].simulacaoHibrida!;
    expect(h.status).toBe("OK");
    expect(h.rotuloPreco).toBe(ROTULO_PRECO_MESMO_VALOR);
    expect(h.rotuloPreco).toBe("mesmo valor da operação proposto — ajuste se o fornecedor renegociar");
    expect(h.precoRenegociadoInformado).toBe(false);
    expect(h.valorOperacao).toBe("90.00");
    expect(h.tributosDestacados).toEqual({ cbs: "7.92", ibsUf: "0.04", ibsMun: "0.04", ibsTotal: "0.08", is: "0.00", total: "8.00" });
    expect(h.totalDesembolsado).toBe("98.00");
    expect(h.creditoRecuperavel).toBe("8.00");
    expect(h.custoLiquido).toBe("90.00");
    expect(h.cenarioAtual).toEqual({ creditoRecuperavel: "1.06", custoLiquido: "88.94" });
    expect(h.ganhoCredito).toBe("6.94");
    expect(h.deltaCustoLiquido).toBe("1.06"); // 90,00 − 88,94: no mesmo preço o comprador paga CBS/IBS por fora
    expect(h.impactoFornecedor).toBe("NAO_DETERMINAVEL");
    expect(h.mensagemImpactoFornecedor).toBe(MSG_IMPACTO_FORNECEDOR);
    // equilíbrio = 88,94 × (90,00 ÷ 90,00)
    expect(h.valorOperacaoEquilibrio).toBe("88.94");
    expect(h.rotuloValorOperacaoEquilibrio).toBe("aproximação linear — confirme informando esse preço renegociado (o portal recalcula com o motor oficial)");
    expect(h.compradorSemCredito).toBeNull();
    expect(h.enquadramentoOficial?.regimeApuracao.codigo).toBe("SOMENTE_RECEITA");
    expect(h.avisoSituacaoFiscal).toMatch(/situação fiscal não verificada/);
  });

  it("preço renegociado por item: usa o valor unitário informado (null mantém o proposto)", async () => {
    const r = await equalizar(entrada2027([simples("9", { simularHibrido: true, precoRenegociadoHibrido: ["8"] })]), deps);
    const h = r.propostas[0].simulacaoHibrida!;
    expect(h.precoRenegociadoInformado).toBe(true);
    expect(h.rotuloPreco).not.toBe(ROTULO_PRECO_MESMO_VALOR);
    expect(h.valorOperacao).toBe("80.00");
    expect(h.tributosDestacados!.cbs).toBe("7.04"); // 8,8% de 80,00
    expect(h.cenarioAtual.custoLiquido).toBe("88.94"); // cenário atual segue com o preço proposto
    const mantido = await equalizar(entrada2027([simples("9", { simularHibrido: true, precoRenegociadoHibrido: [null] })]), deps);
    expect(mantido.propostas[0].simulacaoHibrida!.valorOperacao).toBe("90.00");
    expect(mantido.propostas[0].simulacaoHibrida!.rotuloPreco).toBe(ROTULO_PRECO_MESMO_VALOR);
  });

  it("comprador do Simples: informa que não toma crédito; ganho 0 e o híbrido só soma tributos ao desembolso", async () => {
    const r = await equalizar(entrada2027([simples("9", { simularHibrido: true })], { compradorRegime: "SIMPLES_NACIONAL" }), deps);
    const h = r.propostas[0].simulacaoHibrida!;
    expect(h.compradorSemCredito).toMatchObject({ codigo: "COMPRADOR_SIMPLES" });
    expect(h.compradorSemCredito!.mensagem).toMatch(/Simples Nacional/);
    expect(h.creditoRecuperavel).toBe("0.00");
    expect(h.ganhoCredito).toBe("0.00");
    expect(h.avisoSituacaoFiscal).toBeNull();
    expect(h.avisos.join(" ")).toMatch(/não gera crédito/);
  });

  it("uso/consumo pessoal: idem (sem crédito)", async () => {
    const r = await equalizar(entrada2027([simples("9", { simularHibrido: true })], { finalidadeUsoConsumoPessoal: true }), deps);
    expect(r.propostas[0].simulacaoHibrida!.compradorSemCredito).toMatchObject({ codigo: "USO_CONSUMO_PESSOAL" });
    expect(r.propostas[0].simulacaoHibrida!.ganhoCredito).toBe("0.00");
  });

  it("2026: INDETERMINADO (o enquadramento oficial só vigora a partir de 2027-01-01) e propaga ganho/Δ INDETERMINADO", async () => {
    const r = await equalizar(entrada2026([simples("9", { simularHibrido: true })]), deps);
    const h = r.propostas[0].simulacaoHibrida!;
    expect(h.status).toBe("INDETERMINADO");
    expect(h.indeterminacoes[0].codigo).toBe("REGIME_HIBRIDO_NAO_VIGENTE_NA_DATA");
    expect(h.indeterminacoes[0].mensagem).toContain("2027-01-01");
    expect(h.ganhoCredito).toBe("INDETERMINADO");
    expect(h.deltaCustoLiquido).toBe("INDETERMINADO");
    expect(h.tributosDestacados).toBeNull();
    expect(h.impactoFornecedor).toBe("NAO_DETERMINAVEL");
  });

  it("2027 sem alíquotas nominais: regime regular indeterminado => híbrido INDETERMINADO", async () => {
    const r = await equalizar(entrada2027([simples("9", { simularHibrido: true })], { aliquotasNominaisInformadas: undefined }), deps);
    expect(r.propostas[0].simulacaoHibrida).toMatchObject({ status: "INDETERMINADO", ganhoCredito: "INDETERMINADO" });
    expect(r.propostas[0].simulacaoHibrida!.indeterminacoes[0].codigo).toBe("HIBRIDO_REGIME_REGULAR_INDETERMINADO");
  });

  it("lado atual indeterminado (sem efetivas) mas híbrido calculável: valores do híbrido sim; ganho/Δ INDETERMINADO", async () => {
    const r = await equalizar(entrada2027([simples("9", { simularHibrido: true, aliquotasEfetivasSimples: undefined })]), deps);
    const h = r.propostas[0].simulacaoHibrida!;
    expect(h.status).toBe("OK");
    expect(h.creditoRecuperavel).toBe("8.00");
    expect(h.cenarioAtual).toEqual({ creditoRecuperavel: "INDETERMINADO", custoLiquido: "INDETERMINADO" });
    expect(h.ganhoCredito).toBe("INDETERMINADO");
    expect(h.deltaCustoLiquido).toBe("INDETERMINADO");
  });

  it("equilíbrio no caso 950,00: 938,85 × (950,00 ÷ 950,00) = 938,85; informar o equilíbrio como preço renegociado zera o Δ (confirmação pelo motor)", async () => {
    const r = await equalizar(entrada2027([simples("95", { simularHibrido: true })]), deps);
    expect(r.propostas[0].simulacaoHibrida!.valorOperacaoEquilibrio).toBe("938.85");
    // total 938,85 em 10 unidades => unitário 93.885 (o valor fiscal do item é arredondado em 2 casas: 938.85 ou 938.86 por HALF_EVEN)
    const c = await equalizar(entrada2027([simples("95", { simularHibrido: true, precoRenegociadoHibrido: ["93.885"] })]), deps);
    expect(Math.abs(Number(c.propostas[0].simulacaoHibrida!.deltaCustoLiquido))).toBeLessThanOrEqual(0.02);
  });

  it("equilíbrio INDETERMINADO quando algum termo é indeterminado (cenário atual sem efetivas) ou o híbrido é indeterminado", async () => {
    const a = await equalizar(entrada2027([simples("9", { simularHibrido: true, aliquotasEfetivasSimples: undefined })]), deps);
    expect(a.propostas[0].simulacaoHibrida!.valorOperacaoEquilibrio).toBe("INDETERMINADO");
    const b = await equalizar(entrada2026([simples("9", { simularHibrido: true })]), deps);
    expect(b.propostas[0].simulacaoHibrida!.valorOperacaoEquilibrio).toBe("INDETERMINADO");
  });

  it("não simulado => null; validações: só Simples, tamanho, valor, sem simulação", async () => {
    const r = await equalizar(entrada2027([simples()]), deps);
    expect(r.propostas[0].simulacaoHibrida).toBeNull();
    await expect(equalizar(entrada2027([regular("A", "10", { simularHibrido: true })]), deps)).rejects.toMatchObject({ codigo: "HIBRIDO_SOMENTE_SIMPLES" });
    await expect(equalizar(entrada2027([simples("9", { precoRenegociadoHibrido: ["8"] })]), deps)).rejects.toMatchObject({ codigo: "PRECO_RENEGOCIADO_SEM_SIMULACAO" });
    await expect(equalizar(entrada2027([simples("9", { simularHibrido: true, precoRenegociadoHibrido: ["8", "7"] })]), deps)).rejects.toMatchObject({ codigo: "PRECO_RENEGOCIADO_TAMANHO" });
    await expect(equalizar(entrada2027([simples("9", { simularHibrido: true, precoRenegociadoHibrido: ["-1"] })]), deps)).rejects.toMatchObject({ codigo: "PRECO_RENEGOCIADO_INVALIDO" });
  });
});
