import { Dc, moeda } from "./decimal";
import type { EntradaEqualizador, PosicaoRanking, Ranking, ResultadoProposta } from "./tipos";

/**
 * "Melhor Opção Financeira": só entre propostas com status OK que tenham EXATAMENTE o mesmo conjunto de itens
 * (mesmo NCM/NBS, mesma quantidade e mesma unidade). Propostas INDETERMINADO ou COM_RESSALVA ficam de fora (com motivo).
 * Saving tributário = custo líquido da pior proposta comparável − custo líquido da proposta. Empates são explícitos
 * (mesma posição, `empate: true`).
 */
export function assinaturaItens(p: ResultadoProposta): string {
  return p.itens
    .map((i) => `${i.ncm ? `NCM:${i.ncm}` : `NBS:${i.nbs}`}|${new Dc(i.quantidade).toFixed()}|${i.unidade.trim().toUpperCase()}`)
    .sort()
    .join(";");
}

export function construirRanking(_entrada: EntradaEqualizador, propostas: ResultadoProposta[]): Ranking {
  const excluidas: Array<{ indice: number; motivo: string }> = [];
  const ok: ResultadoProposta[] = [];
  for (const p of propostas) {
    if (p.status === "OK") ok.push(p);
    else if (p.status === "INDETERMINADO") excluidas.push({ indice: p.indice, motivo: "proposta INDETERMINADA: não entra no ranking (ver indeterminacoes)" });
    else excluidas.push({ indice: p.indice, motivo: "proposta COM_RESSALVA: custo líquido não é plenamente determinável (ver ressalvas)" });
  }
  if (ok.length < 2) {
    return {
      disponivel: false,
      codigo: "MENOS_DE_DUAS_PROPOSTAS_COMPARAVEIS",
      motivo:
        ok.length === 0
          ? "Nenhuma proposta com status OK: não há ranking."
          : `Apenas uma proposta com status OK; é preciso ao menos duas para comparar.${excluidas.length ? " Excluídas: " + excluidas.map((e) => `#${e.indice + 1} (${e.motivo})`).join("; ") + "." : ""}`,
    };
  }
  const sigs = new Set(ok.map(assinaturaItens));
  if (sigs.size > 1) {
    return {
      disponivel: false,
      codigo: "CONJUNTOS_DE_ITENS_DIFERENTES",
      motivo:
        "As propostas com status OK não têm exatamente o mesmo conjunto de itens (NCM/NBS, quantidade e unidade): a comparação financeira não é válida.",
    };
  }
  const ordenadas = [...ok].sort((a, b) => new Dc(a.valores!.custoLiquido).cmp(b.valores!.custoLiquido) || a.indice - b.indice);
  const pior = new Dc(ordenadas[ordenadas.length - 1].valores!.custoLiquido);
  const posicoes: PosicaoRanking[] = [];
  let pos = 0;
  let anterior: Dc | null = null;
  ordenadas.forEach((p, i) => {
    const c = new Dc(p.valores!.custoLiquido);
    if (anterior === null || !c.eq(anterior)) pos = i + 1;
    anterior = c;
    posicoes.push({
      posicao: pos,
      indice: p.indice,
      fornecedor: p.fornecedor,
      custoLiquido: moeda(c),
      savingVsPior: moeda(pior.minus(c)),
      empate: false,
    });
  });
  for (const x of posicoes) x.empate = posicoes.filter((y) => y.posicao === x.posicao).length > 1;
  const melhores = posicoes.filter((x) => x.posicao === 1).map((x) => x.indice);
  return {
    disponivel: true,
    criterio: "MELHOR_OPCAO_FINANCEIRA",
    posicoes,
    melhores,
    empateNoPrimeiro: melhores.length > 1,
    savingMelhorVsPior: moeda(pior.minus(new Dc(posicoes[0].custoLiquido))),
    excluidas,
  };
}
