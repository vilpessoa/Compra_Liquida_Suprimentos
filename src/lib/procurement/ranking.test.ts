import { describe, expect, it } from "vitest";
import { assinaturaItens, construirRanking } from "./ranking";
import type { EntradaEqualizador, ItemResultado, ResultadoProposta, StatusProposta } from "./tipos";

const entrada = {} as EntradaEqualizador;
const item = (ncm: string, q = "10", u = "kg"): ItemResultado =>
  ({ numero: 1, ncm, quantidade: q, unidade: u }) as unknown as ItemResultado;
const prop = (i: number, custo: string | null, status: StatusProposta = "OK", itens = [item("11111111")]): ResultadoProposta =>
  ({
    indice: i,
    fornecedor: `F${i}`,
    status,
    itens,
    valores: custo === null ? null : { custoLiquido: custo },
  }) as unknown as ResultadoProposta;

describe("ranking Melhor Opção Financeira", () => {
  it("ordena por custo líquido e calcula saving contra a pior comparável", () => {
    const r = construirRanking(entrada, [prop(0, "100.00"), prop(1, "97.50"), prop(2, "99.00")]);
    expect(r.disponivel).toBe(true);
    if (!r.disponivel) return;
    expect(r.posicoes.map((p) => [p.posicao, p.indice, p.savingVsPior])).toEqual([
      [1, 1, "2.50"],
      [2, 2, "1.00"],
      [3, 0, "0.00"],
    ]);
    expect(r.melhores).toEqual([1]);
    expect(r.savingMelhorVsPior).toBe("2.50");
    expect(r.empateNoPrimeiro).toBe(false);
  });

  it("empates são explícitos (mesma posição, empate=true)", () => {
    const r = construirRanking(entrada, [prop(0, "50.00"), prop(1, "50.00"), prop(2, "60.00")]);
    if (!r.disponivel) throw new Error("esperava ranking");
    expect(r.posicoes.map((p) => [p.posicao, p.empate])).toEqual([[1, true], [1, true], [3, false]]);
    expect(r.melhores).toEqual([0, 1]);
    expect(r.empateNoPrimeiro).toBe(true);
  });

  it("conjuntos de itens diferentes (NCM, quantidade ou unidade) => sem ranking com motivo", () => {
    for (const outro of [item("22222222"), item("11111111", "11"), item("11111111", "10", "UN")]) {
      const r = construirRanking(entrada, [prop(0, "1.00"), prop(1, "2.00", "OK", [outro])]);
      expect(r).toMatchObject({ disponivel: false, codigo: "CONJUNTOS_DE_ITENS_DIFERENTES" });
    }
  });

  it("quantidade/unidade equivalentes na grafia (10 = 10.0; kg = KG) são o mesmo conjunto", () => {
    expect(assinaturaItens(prop(0, "1", "OK", [item("11111111", "10.0", "kg")]))).toBe(assinaturaItens(prop(1, "1", "OK", [item("11111111", "10", "KG")])));
  });

  it("INDETERMINADO e COM_RESSALVA ficam fora; menos de 2 OK => sem ranking", () => {
    const r = construirRanking(entrada, [prop(0, "1.00"), prop(1, null, "INDETERMINADO"), prop(2, "0.50", "COM_RESSALVA")]);
    expect(r).toMatchObject({ disponivel: false, codigo: "MENOS_DE_DUAS_PROPOSTAS_COMPARAVEIS" });
    const r2 = construirRanking(entrada, [prop(0, "1.00"), prop(1, "2.00"), prop(2, null, "INDETERMINADO")]);
    expect(r2.disponivel && r2.excluidas.map((e) => e.indice)).toEqual([2]);
  });
});
