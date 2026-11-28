import { describe, expect, it } from "vitest";
import { createReferenceData } from "@/lib/adapters/reference-data";
import { createSimplesEngine } from "@/lib/adapters/simples-engine";
import { createTaxEngine } from "@/lib/adapters/tax-engine";
import { equalizar, type DepsEqualizador } from "./equalizador";
import { ErroEntrada, type EntradaEqualizador, type ItemProposta, type PropostaEqualizador } from "./tipos";

const deps: DepsEqualizador = { taxEngine: createTaxEngine(), simplesEngine: createSimplesEngine(), referenceData: createReferenceData() };

const NCM = "76071120";
const item = (valor: string, extra: Partial<ItemProposta> = {}): ItemProposta => ({
  ncm: NCM, cst: "000", cClassTrib: "000001", descricao: "Folha de alumínio", quantidade: "10", unidade: "KG", valorOperacao: valor, ...extra,
});
const regular = (nome: string, valor: string, extra: Partial<ItemProposta> = {}): PropostaEqualizador => ({ fornecedor: nome, uf: "SP", regime: "REGULAR", itens: [item(valor, extra)] });
const entrada = (propostas: PropostaEqualizador[], extra: Partial<EntradaEqualizador> = {}): EntradaEqualizador => ({
  dataFatoGerador: "2026-06-15", compradorRegime: "REGULAR", compradorUf: "SP", compradorMunicipioIbge: 3550308,
  finalidadeUsoConsumoPessoal: false, propostas, ...extra,
});
const nominais = {
  cbs: { valor: "8.8", citacao: "Ato fictício de teste art. 1" },
  ibsUf: { valor: "0.05", citacao: "Ato fictício de teste art. 2" },
  ibsMun: { valor: "0.05", citacao: "Ato fictício de teste art. 3" },
};
const efetivas = { cbs: "1.1612", ibs: "0.0129", referencia: "PGDAS-D 10/2026 (teste)" };

describe("equalizar: 2026, alíquotas da base oficial", () => {
  it("regular x regular: tributos do motor, crédito integral, custo líquido = valor da operação, ranking", async () => {
    const r = await equalizar(entrada([regular("A", "10"), regular("B", "9.9")]), deps);
    const [a, b] = r.propostas;
    expect(a.status).toBe("OK");
    // CBS 0,9% e IBS UF 0,1% (ALIQUOTA_REFERENCIA 2026) sobre 100,00
    expect(a.valores).toMatchObject({
      valorOperacao: "100.00", cbs: "0.90", ibsUf: "0.10", ibsMun: "0.00", ibsTotal: "0.10", is: "0.00",
      totalDesembolsado: "101.00", creditoRecuperavel: { cbs: "0.90", ibsUf: "0.10", ibsMun: "0.00", total: "1.00", is: "0.00" },
      custoLiquido: "100.00", tributosSomadosAoPreco: true,
    });
    expect(b.valores).toMatchObject({ valorOperacao: "99.00", cbs: "0.89", totalDesembolsado: "99.99", custoLiquido: "99.00" });
    expect(a.proveniencia).toMatchObject({ adapter: "local-rtc", versaoBase: "V0073", origemAliquotas: "base oficial RFB" });
    expect(a.itens[0].estadoMotor).toBe("CALCULADO");
    expect(a.itens[0].memoriaCalculo.cbs).toContain("R$ 100,00");
    expect(a.itens[0].fundamentacaoLegal[0].textoCurto).toBe("LC 214/2025");
    expect(r.ranking).toMatchObject({ disponivel: true, melhores: [1], savingMelhorVsPior: "1.00" });
    expect(r.compradorMunicipioNome).toBe("São Paulo");
  });

  it("valor unitário com mais de 2 casas na base: arredonda HALF_EVEN uma vez e expõe o arredondamento", async () => {
    const r = await equalizar(entrada([{ ...regular("A", "0.125"), itens: [item("0.125", { quantidade: "1" })] }]), deps);
    expect(r.propostas[0].itens[0].arredondamentoValorOperacao).toEqual({ exato: "0.125", aplicado: "0.12" });
    expect(r.propostas[0].itens[0].valorOperacao).toBe("0.12");
  });

  it("comprador do Simples: crédito 0 e custo líquido = desembolso", async () => {
    const r = await equalizar(entrada([regular("A", "10")], { compradorRegime: "SIMPLES_NACIONAL" }), deps);
    const v = r.propostas[0].valores!;
    expect(v.creditoRecuperavel.total).toBe("0.00");
    expect(v.custoLiquido).toBe(v.totalDesembolsado);
    expect(r.propostas[0].itens[0].creditos!.cbs.motivo).toMatch(/Simples Nacional/);
  });

  it("uso/consumo pessoal declarado: crédito 0", async () => {
    const r = await equalizar(entrada([regular("A", "10")], { finalidadeUsoConsumoPessoal: true }), deps);
    expect(r.propostas[0].valores!.creditoRecuperavel.total).toBe("0.00");
    expect(r.propostas[0].itens[0].creditos!.ibsUf.motivo).toMatch(/uso\/consumo pessoal/);
  });

  it("crédito presumido do adquirente sem percentual na base => COM_RESSALVA, fora do ranking", async () => {
    // 515001 (CST 515): flag CLTR_IN_CREDITO_PRESUMIDO_ADQUIRENTE = 1; NCM de insumo agropecuário vinculado
    const it515 = (v: string) => ({ ncm: "31010000", cst: "515", cClassTrib: "515001", descricao: "Adubo", quantidade: "1", unidade: "KG", valorOperacao: v });
    const r = await equalizar(
      entrada([
        { fornecedor: "A", uf: "SP", regime: "REGULAR", itens: [it515("1000")] },
        { fornecedor: "B", uf: "SP", regime: "REGULAR", itens: [it515("900")] },
      ]),
      deps,
    );
    for (const p of r.propostas) {
      expect(p.status).toBe("COM_RESSALVA");
      expect(p.ressalvas[0]).toContain("crédito presumido previsto em lei — valor não determinável pela base oficial");
    }
    expect(r.ranking).toMatchObject({ disponivel: false, codigo: "MENOS_DE_DUAS_PROPOSTAS_COMPARAVEIS" });
    // diferimento: valor diferido exposto (tributo diferido fora do desembolso e do crédito)
    expect(r.propostas[0].itens[0].diferimento).not.toBeNull();
    expect(r.propostas[0].avisos.join(" ")).toMatch(/diferimento/);
  });

  it("cClassTrib que exige grupo de tributação regular: motor recusa sem o grupo => INDETERMINADO com o código do motor", async () => {
    const r = await equalizar(entrada([regular("A", "10", { cst: "200", cClassTrib: "200022" })]), deps);
    expect(r.propostas[0].status).toBe("INDETERMINADO");
    expect(r.propostas[0].valores).toBeNull();
    expect(r.propostas[0].indeterminacoes[0].mensagem).toContain("REG-009");
  });

  it("Imposto Seletivo nunca gera crédito (2027, alíquotas informadas) e soma ao desembolso", async () => {
    const isItem: ItemProposta = {
      ncm: "87032100", cst: "000", cClassTrib: "000001", descricao: "Veículo", quantidade: "1", unidade: "UN", valorOperacao: "1000",
      impostoSeletivo: { cst: "000", cClassTribIS: "000001", baseCalculo: "1000.00" },
    };
    const r = await equalizar(
      entrada([{ fornecedor: "A", uf: "SP", regime: "REGULAR", itens: [isItem] }], {
        dataFatoGerador: "2027-03-10",
        aliquotasNominaisInformadas: { ...nominais, isAdValorem: { valor: "10", citacao: "Ato fictício IS art. 4" } },
      }),
      deps,
    );
    const p = r.propostas[0];
    expect(p.status).toBe("OK");
    expect(p.valores).toMatchObject({ is: "100.00", creditoRecuperavel: { is: "0.00" } });
    // desembolso = 1000 + CBS + IBS + IS; crédito só de CBS/IBS
    expect(p.valores!.totalDesembolsado).toBe("1197.90");
    expect(p.valores!.custoLiquido).toBe("1100.00");
  });
});

describe("equalizar: 2027 em diante (ADR-005)", () => {
  it("regular sem alíquotas nominais => INDETERMINADO ALIQUOTA_NOMINAL_NAO_INFORMADA, sem valores", async () => {
    const r = await equalizar(entrada([regular("A", "10")], { dataFatoGerador: "2027-03-10" }), deps);
    expect(r.propostas[0].status).toBe("INDETERMINADO");
    expect(r.propostas[0].indeterminacoes[0].codigo).toBe("ALIQUOTA_NOMINAL_NAO_INFORMADA");
    expect(r.propostas[0].valores).toBeNull();
    expect(r.ranking.disponivel).toBe(false);
  });

  it("com alíquotas nominais + citação: calcula e registra a origem 'informada pelo usuário'", async () => {
    const r = await equalizar(entrada([regular("A", "10")], { dataFatoGerador: "2027-03-10", aliquotasNominaisInformadas: nominais }), deps);
    const p = r.propostas[0];
    expect(p.status).toBe("OK");
    expect(p.valores).toMatchObject({ cbs: "8.80", ibsUf: "0.05", ibsMun: "0.05", custoLiquido: "100.00" });
    expect(p.proveniencia.origemAliquotas).toBe(
      "informada pelo usuário: CBS: Ato fictício de teste art. 1; IBS UF: Ato fictício de teste art. 2; IBS Mun: Ato fictício de teste art. 3",
    );
    expect(p.itens[0].estadoMotor).toBe("CALCULO_SIMULADO");
  });

  it("alíquota sem citação é erro de entrada; em 2026 informar alíquota nominal é erro de entrada", async () => {
    const semCit = { ...nominais, cbs: { valor: "8.8", citacao: "" } };
    await expect(equalizar(entrada([regular("A", "10")], { dataFatoGerador: "2027-03-10", aliquotasNominaisInformadas: semCit }), deps)).rejects.toMatchObject({ codigo: "CITACAO_OBRIGATORIA" });
    await expect(equalizar(entrada([regular("A", "10")], { aliquotasNominaisInformadas: nominais }), deps)).rejects.toMatchObject({ codigo: "ALIQUOTAS_NOMINAIS_NAO_ADMITIDAS_2026" });
  });
});

describe("equalizar: fornecedor do Simples Nacional", () => {
  const simples = (extra: Partial<PropostaEqualizador> = {}, itemExtra: Partial<ItemProposta> = {}): PropostaEqualizador => ({
    fornecedor: "S", uf: "MG", regime: "SIMPLES_NACIONAL", itens: [item("9", { cAtivSN: "01", ...itemExtra })], ...extra,
  });

  it("sem alíquotas efetivas => INDETERMINADO CREDITO_NAO_DETERMINAVEL, ação 'solicitar ao fornecedor', fora do ranking", async () => {
    const r = await equalizar(entrada([regular("A", "10"), simples(), regular("B", "9.5")]), deps);
    const s = r.propostas[1];
    expect(s.status).toBe("INDETERMINADO");
    expect(s.indeterminacoes[0]).toMatchObject({ codigo: "CREDITO_NAO_DETERMINAVEL" });
    expect(s.indeterminacoes[0].acao).toMatch(/Solicitar ao fornecedor/);
    expect(r.ranking.disponivel && r.ranking.excluidas.map((e) => e.indice)).toEqual([1]);
  });

  it("2027 com alíquotas efetivas declaradas: CBS/IBS do motor Simples, não somados ao preço; crédito pelas flags", async () => {
    const r = await equalizar(
      entrada([simples({ aliquotasEfetivasSimples: efetivas })], { dataFatoGerador: "2027-06-15" }),
      deps,
    );
    const p = r.propostas[0];
    expect(p.status).toBe("OK");
    expect(p.valores).toMatchObject({
      valorOperacao: "90.00", cbs: "1.05", ibsUf: null, ibsMun: null, ibsTotal: "0.01",
      tributosSomadosAoPreco: false, totalDesembolsado: "90.00",
      creditoRecuperavel: { cbs: "1.05", ibsTotal: "0.01", total: "1.06" }, custoLiquido: "88.94",
    });
    expect(p.proveniencia.origemAliquotas).toContain("PGDAS-D 10/2026 (teste)");
    expect(p.itens[0].estadoMotor).toBe("CALCULADO");
  });

  it("sem cAtivSN o motor do Simples não calcula => INDETERMINADO com ação; em 2026 o motor do Simples recusa a data", async () => {
    const sem = await equalizar(
      entrada([simples({ aliquotasEfetivasSimples: efetivas }, { cAtivSN: undefined })], { dataFatoGerador: "2027-06-15" }),
      deps,
    );
    expect(sem.propostas[0].indeterminacoes[0].codigo).toBe("SIMPLES_CATIVSN_AUSENTE");
    expect(sem.propostas[0].indeterminacoes[0].acao).toMatch(/cAtivSN/);
    const em2026 = await equalizar(entrada([simples({ aliquotasEfetivasSimples: efetivas })]), deps);
    expect(em2026.propostas[0].status).toBe("INDETERMINADO");
    expect(em2026.propostas[0].indeterminacoes[0].codigo).toBe("MOTOR_SIMPLES_REJEITOU_OPERACAO");
  });

  it("Imposto Seletivo em fornecedor do Simples => INDETERMINADO", async () => {
    const r = await equalizar(
      entrada(
        [simples({ aliquotasEfetivasSimples: efetivas }, { impostoSeletivo: { cst: "000", cClassTribIS: "000001", baseCalculo: "90.00" } })],
        { dataFatoGerador: "2027-06-15" },
      ),
      deps,
    );
    expect(r.propostas[0].indeterminacoes[0].codigo).toBe("IS_FORNECEDOR_SIMPLES_NAO_DETERMINAVEL");
  });
});

describe("equalizar: validação da entrada e itens", () => {
  it("município inexistente / fora da UF / data inválida / NCM e NBS juntos", async () => {
    await expect(equalizar(entrada([regular("A", "1")], { compradorMunicipioIbge: 1 }), deps)).rejects.toMatchObject({ codigo: "MUNICIPIO_NAO_ENCONTRADO" });
    await expect(equalizar(entrada([regular("A", "1")], { compradorUf: "RJ" }), deps)).rejects.toMatchObject({ codigo: "MUNICIPIO_FORA_DA_UF" });
    await expect(equalizar(entrada([regular("A", "1")], { dataFatoGerador: "2026-02-30" }), deps)).rejects.toBeInstanceOf(ErroEntrada);
    await expect(equalizar(entrada([{ ...regular("A", "1"), itens: [item("1", { nbs: "101010100" })] }]), deps)).rejects.toMatchObject({ codigo: "NCM_NBS_EXCLUSIVOS" });
    await expect(equalizar(entrada([]), deps)).rejects.toMatchObject({ codigo: "PROPOSTAS_INVALIDAS" });
  });

  it("CST que não é o da cClassTrib => INDETERMINADO (nada presumido)", async () => {
    const r = await equalizar(entrada([regular("A", "10", { cst: "200" })]), deps);
    expect(r.propostas[0].indeterminacoes[0].codigo).toBe("CST_INCOMPATIVEL_COM_CCLASSTRIB");
  });

  it("itens diferentes entre propostas OK => sem ranking com motivo", async () => {
    const r = await equalizar(entrada([regular("A", "10"), { ...regular("B", "10"), itens: [item("10", { quantidade: "11" })] }]), deps);
    expect(r.ranking).toMatchObject({ disponivel: false, codigo: "CONJUNTOS_DE_ITENS_DIFERENTES" });
  });

  it("empate de custo líquido é explícito", async () => {
    const r = await equalizar(entrada([regular("A", "10"), regular("B", "10")]), deps);
    expect(r.ranking).toMatchObject({ disponivel: true, empateNoPrimeiro: true, melhores: [0, 1], savingMelhorVsPior: "0.00" });
  });
});
