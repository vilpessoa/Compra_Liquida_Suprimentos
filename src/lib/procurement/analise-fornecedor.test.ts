import { describe, expect, it } from "vitest";
import fundamentacoes from "@/data/rtc/fundamentacoes-legais.json";
import { equalizar } from "./equalizador";
import { AVISO_SITUACAO_FISCAL, fundamentacaoApropriacaoCredito, ROTULO_VERIFICACAO_COMPRADOR } from "./situacao-fiscal";
import { deps, entrada2026, entrada2027, regular, simples } from "./teste-fixtures";

describe("aviso de situação fiscal (sem integração)", () => {
  it("toda proposta com crédito > 0 leva o aviso e a fundamentação oficial literal (id da tabela)", async () => {
    const r = await equalizar(entrada2027([regular("A", "10"), simples()]), deps);
    for (const p of r.propostas) {
      expect(p.valores!.creditoRecuperavel.total).not.toBe("0.00");
      expect(p.avisoSituacaoFiscal).toBe("Crédito sujeito à quitação do IBS/CBS pelo fornecedor — situação fiscal não verificada por este portal.");
      expect(p.avisoSituacaoFiscal).toBe(AVISO_SITUACAO_FISCAL);
      const f = p.fundamentacaoCreditoCondicionado!;
      const linha = (fundamentacoes as unknown as { FUNDAMENTACAO_LEGAL: { rows: Array<{ FDLG_ID: number; FDLG_TEXTO: string }> } }).FUNDAMENTACAO_LEGAL.rows.find((l) => l.FDLG_ID === f.id)!;
      expect(f.texto).toBe(linha.FDLG_TEXTO); // texto literal do snapshot, não digitado
      expect(f.texto).toContain("poderá apropriar créditos do IBS e da CBS quando ocorrer a extinção");
      expect(f.observacao).toMatch(/não interpreta/);
    }
  });

  it("sem crédito (comprador do Simples) ou indeterminado: sem aviso e sem fundamentação", async () => {
    const semCredito = await equalizar(entrada2027([regular("A", "10")], { compradorRegime: "SIMPLES_NACIONAL" }), deps);
    expect(semCredito.propostas[0].avisoSituacaoFiscal).toBeNull();
    expect(semCredito.propostas[0].fundamentacaoCreditoCondicionado).toBeNull();
    const indet = await equalizar(entrada2026([simples()]), deps);
    expect(indet.propostas[0].avisoSituacaoFiscal).toBeNull();
  });

  it("fundamentação só é citada se existir na tabela oficial vigente na data", () => {
    expect(fundamentacaoApropriacaoCredito("2026-06-15")?.id).toBeTypeOf("number");
    expect(fundamentacaoApropriacaoCredito("2025-12-31")).toBeNull(); // antes da vigência da tabela: não cita
  });

  it("verificacaoFiscalComprador é apenas ecoada, rotulada, e não altera nenhum cálculo", async () => {
    const sem = await equalizar(entrada2027([regular("A", "10")]), deps);
    const com = await equalizar(entrada2027([regular("A", "10", { verificacaoFiscalComprador: { fonte: "CND federal (consulta manual)", data: "2027-06-01" } })]), deps);
    expect(com.propostas[0].verificacaoFiscalComprador).toEqual({ fonte: "CND federal (consulta manual)", data: "2027-06-01", rotulo: ROTULO_VERIFICACAO_COMPRADOR });
    expect(ROTULO_VERIFICACAO_COMPRADOR).toBe("informado pelo comprador, não verificado pelo portal");
    expect(com.propostas[0].valores).toEqual(sem.propostas[0].valores);
    expect(com.propostas[0].status).toBe(sem.propostas[0].status);
    expect(com.propostas[0].avisoSituacaoFiscal).toBe(AVISO_SITUACAO_FISCAL); // o aviso permanece
    expect(sem.propostas[0].verificacaoFiscalComprador).toBeNull();
  });

  it("data de verificação inválida => 422", async () => {
    await expect(
      equalizar(entrada2027([regular("A", "10", { verificacaoFiscalComprador: { fonte: "x", data: "2027-02-30" } })]), deps),
    ).rejects.toMatchObject({ codigo: "DATA_VERIFICACAO_INVALIDA" });
  });
});

describe("retrocompatibilidade e ranking", () => {
  it("entrada sem nenhum campo novo: status, valores e ranking idênticos aos de antes; blocos novos neutros", async () => {
    const r = await equalizar(entrada2026([regular("A", "10"), regular("B", "9.9")]), deps);
    expect(r.propostas[0].valores!.custoLiquido).toBe("100.00");
    expect(r.propostas[1].valores!.custoLiquido).toBe("99.00");
    expect(r.ranking).toMatchObject({ disponivel: true, melhores: [1], savingMelhorVsPior: "1.00" });
    for (const p of r.propostas) {
      expect(p.comparacaoRegime).toMatchObject({ status: "OK", diferencaCredito: "0.00", diferencaPercentualSobreValor: "0.0000" });
      expect(p.simulacaoHibrida).toBeNull();
      expect(p.classificacao).toBeNull();
      expect(p.decisaoComprador).toBeNull();
      expect(p.impacto).toMatchObject({ projecaoAnual: null, volumeAnualEstimado: null });
    }
  });

  it("campos de análise não mudam o ranking (mesma entrada com e sem híbrido/volume/regra)", async () => {
    const base = [regular("A", "10"), simples("9")];
    const a = await equalizar(entrada2027(base), deps);
    const b = await equalizar(
      entrada2027([regular("A", "10", { volumeAnualEstimado: "1000", criticidade: "ALTA" }), simples("9", { simularHibrido: true, volumeAnualEstimado: "1000" })], {
        regraClassificacao: { limiteDiferencaCustoLiquidoPercentual: "1" },
      }),
      deps,
    );
    expect(b.ranking).toEqual(a.ranking);
    expect(b.propostas.map((p) => p.valores)).toEqual(a.propostas.map((p) => p.valores));
  });
});
