"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { ArrowLeft, Printer } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { dataBr, dataHoraBr, mascaraCnpj, moeda, numero, percentual } from "@/components/shared/format";
import { lerSessao } from "@/components/shared/session";
import { Painel } from "@/components/shared/tone";
import { cn } from "@/lib/utils";
import { AnaliseFornecedor, RegraEnviada } from "./analise-fornecedor";
import { ROTULO_CRITICIDADE } from "./analise-form";
import { CHAVE_SESSAO, type SessaoEqualizador } from "./estado";
import { citacaoInformada, DetalheItens, rotuloRegime, RankingCard, ResumoCompra, StatusProposta, TabelaComparativa } from "./resultado";

const ROTULO_ALIQ: Record<string, string> = { cbs: "CBS", ibsUf: "IBS UF", ibsMun: "IBS Município", isAdValorem: "IS ad valorem", isAdRem: "IS ad rem" };

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="border-b border-border pb-1 text-base font-semibold text-navy print:text-black">{titulo}</h2>
      {children}
    </section>
  );
}

export function ParecerCotacao() {
  const [sessao, setSessao] = useState<SessaoEqualizador | null | undefined>(undefined);

  useEffect(() => {
    setSessao(lerSessao<SessaoEqualizador>(CHAVE_SESSAO));
  }, []);

  if (sessao === undefined) return <p className="text-sm text-muted-foreground">Carregando parecer…</p>;
  const r = sessao?.resultado;
  if (!r) {
    return (
      <div className="space-y-4">
        <Painel tone="warn" role="status" titulo="Nenhum cálculo nesta sessão">
          <p>O Parecer de Cotação é gerado a partir do último cálculo do Equalizador, guardado apenas nesta aba do navegador. Calcule as propostas primeiro.</p>
        </Painel>
        <Link href="/equalizador" className={cn(buttonVariants({ variant: "outline" }))}>
          <ArrowLeft aria-hidden /> Voltar ao Equalizador
        </Link>
      </div>
    );
  }
  const { resposta, entrada, emitidoEm } = r;
  const aliq = entrada.aliquotasNominaisInformadas;

  return (
    <article className="print-sheet mx-auto max-w-[210mm] space-y-5 rounded-lg border border-border bg-card p-5 shadow-sm md:p-8" data-testid="parecer">
      <div className="no-print flex flex-wrap gap-2">
        <Button type="button" onClick={() => window.print()} data-testid="imprimir">
          <Printer aria-hidden /> Imprimir / salvar em PDF
        </Button>
        <Link href="/equalizador" className={cn(buttonVariants({ variant: "outline" }))}>
          <ArrowLeft aria-hidden /> Voltar ao Equalizador
        </Link>
      </div>

      <header className="space-y-1 border-b-2 border-navy pb-3 print:border-black">
        <p className="text-xs font-semibold tracking-wide text-muted-foreground">COMPRA LÍQUIDA — INTELIGÊNCIA TRIBUTÁRIA PARA SUPRIMENTOS</p>
        <h1 className="text-2xl font-semibold text-navy print:text-black">Parecer de Cotação</h1>
        <p className="text-sm">Emitido em {dataHoraBr(emitidoEm)}</p>
      </header>

      <Painel tone="warn" titulo="Simulação e apoio à decisão">
        <p>
          Este parecer é uma simulação baseada nos motores públicos da Receita Federal e nos dados informados pelo comprador. Não substitui a apuração fiscal, a escrituração
          nem a consulta aos documentos fiscais oficiais.
        </p>
      </Painel>

      <Secao titulo="1. Dados da compra">
        <ResumoCompra
          dataFatoGerador={resposta.dataFatoGerador}
          regime={resposta.compradorRegime}
          uf={resposta.compradorUf}
          municipio={resposta.compradorMunicipioNome}
          uso={resposta.finalidadeUsoConsumoPessoal}
        />
        {aliq && Object.keys(aliq).length > 0 ? (
          <div className="space-y-1 rounded-md border border-warning-border bg-warning-soft p-2 text-sm avoid-break">
            <p className="font-semibold">Alíquota informada pelo usuário (ADR-005) — a base oficial não contém alíquotas pós-2026</p>
            <ul className="list-disc pl-4">
              {Object.entries(aliq).map(([k, v]) => (
                <li key={k}>
                  {ROTULO_ALIQ[k] ?? k}: <span className="num font-medium">{k === "isAdRem" ? numero(v!.valor) : percentual(v!.valor)}</span> — ato legal: {v!.citacao}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </Secao>

      <Secao titulo="2. Propostas analisadas">
        <div className="space-y-2">
          {entrada.propostas.map((p, i) => (
            <div key={i} className="rounded-md border border-border p-2 text-sm avoid-break">
              <p className="font-semibold [overflow-wrap:anywhere]">
                #{i + 1} {p.fornecedor}
              </p>
              <p className="text-xs text-muted-foreground">
                {p.cnpj ? `CNPJ ${mascaraCnpj(p.cnpj)} · ` : ""}UF {p.uf} · {rotuloRegime(p.regime)} · {p.itens.length} item(ns)
              </p>
              {p.volumeAnualEstimado || p.criticidade || p.simularHibrido ? (
                <p className="text-xs">
                  {p.volumeAnualEstimado ? `Volume anual estimado: ${moeda(p.volumeAnualEstimado)} (base: valor da operação, sem CBS/IBS). ` : ""}
                  {p.criticidade ? `Criticidade: ${ROTULO_CRITICIDADE[p.criticidade]}. ` : ""}
                  {p.simularHibrido ? "Simulação de Simples híbrido solicitada." : ""}
                </p>
              ) : null}
              {p.aliquotasEfetivasSimples ? (
                <p className="text-xs">
                  Alíquotas efetivas declaradas pelo fornecedor: CBS {percentual(p.aliquotasEfetivasSimples.cbs)} · IBS {percentual(p.aliquotasEfetivasSimples.ibs)} — referência:{" "}
                  {p.aliquotasEfetivasSimples.referencia}
                </p>
              ) : null}
            </div>
          ))}
        </div>
      </Secao>

      <Secao titulo="3. Resultado: ranking ou motivo da ausência">
        <RankingCard ranking={resposta.ranking} propostas={resposta.propostas} />
      </Secao>

      <Secao titulo="4. Comparativo de Custo Líquido Real">
        <TabelaComparativa propostas={resposta.propostas} ranking={resposta.ranking} />
      </Secao>

      <Secao titulo="5. Status, ressalvas e indeterminações">
        <div className="space-y-2">
          {resposta.propostas.map((p) => (
            <StatusProposta key={p.indice} p={p} />
          ))}
        </div>
      </Secao>

      <Secao titulo="6. Análise de fornecedores">
        <div className="space-y-1 rounded-md border border-border p-2 avoid-break" data-testid="parecer-regra">
          <h3 className="text-sm font-semibold">Regra de classificação aplicada (política de compras)</h3>
          <RegraEnviada regra={entrada.regraClassificacao} />
          <p className="text-[11px] text-muted-foreground">Substituir nunca é sugerido automaticamente: só consta como decisão do comprador, com justificativa.</p>
        </div>
        <div className="space-y-3" data-testid="parecer-analise">
          {resposta.propostas.map((p) => (
            <AnaliseFornecedor key={p.indice} p={p} />
          ))}
        </div>
      </Secao>

      <Secao titulo="7. Detalhe por item">
        <div className="space-y-4">
          {resposta.propostas.map((p) => (
            <DetalheItens key={p.indice} proposta={p} aberto />
          ))}
        </div>
      </Secao>

      <Secao titulo="8. Proveniência dos dados e do cálculo">
        <ul className="space-y-1 text-xs">
          <li>
            Base de referência: {resposta.proveniencia.fonte} — commit/versão <span className="break-all font-medium">{resposta.proveniencia.versao}</span> — adapter {resposta.proveniencia.adapter}.
          </li>
          {resposta.propostas.map((p) => {
            const cit = citacaoInformada(p.proveniencia.origemAliquotas);
            return (
              <li key={p.indice} className="[overflow-wrap:anywhere]">
                #{p.indice + 1} {p.fornecedor}: adapter do motor <strong>{p.proveniencia.adapter}</strong>; versão da base {p.proveniencia.versaoBase ?? "não informada"}; versão do motor{" "}
                {p.proveniencia.versaoMotor ?? "não informada"}; origem das alíquotas: {cit !== null ? `Alíquota informada pelo usuário: ${cit}` : p.proveniencia.origemAliquotas}; fonte:{" "}
                {p.proveniencia.fonteReferencia}.
              </li>
            );
          })}
        </ul>
        <p className="text-xs text-muted-foreground">
          Cálculos conforme repositórios públicos da Receita Federal (calculadora-rtc-regime-regular e calculadora-rtc-simples-nacional), Licença MIT. Data do fato gerador:{" "}
          {dataBr(resposta.dataFatoGerador)}. Documento emitido em {dataHoraBr(emitidoEm)}. Nenhum dado foi armazenado pelo portal.
        </p>
      </Secao>
    </article>
  );
}
