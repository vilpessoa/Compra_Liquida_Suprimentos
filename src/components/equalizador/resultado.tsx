"use client";

import { useState } from "react";
import { AlertTriangle, Ban, Trophy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Chip, Painel } from "@/components/shared/tone";
import { dataBr, moeda, numero, textoOficial } from "@/components/shared/format";
import { SugestaoTexto, ValorMoeda, ValorPontos, ROTULO_CLASSE } from "./analise-comum";
import type { ItemResultado, MotivoIndeterminado, Ranking, ResultadoProposta } from "@/lib/procurement/tipos";

const ZERO = /^0+(\.0+)?$/;
export const ehZero = (v: string | null | undefined): boolean => v === null || v === undefined || ZERO.test(v.trim());

export const rotuloRegime = (r: string): string => (r === "SIMPLES_NACIONAL" ? "Simples Nacional" : "Regime regular de CBS/IBS");

/** Citação do ato legal quando as alíquotas foram informadas pelo usuário (origemAliquotas = "informada pelo usuário: <citação>"). */
export function citacaoInformada(origem: string): string | null {
  const m = /^informada pelo usuário:\s*(.*)$/i.exec(origem);
  return m ? m[1] : null;
}

// ───────────────────────── Ranking ─────────────────────────

export function RankingCard({ ranking, propostas }: { ranking: Ranking; propostas: ResultadoProposta[] }) {
  if (!ranking.disponivel) {
    return (
      <section className="rounded-sm border border-warning-border border-l-4 border-l-warning bg-warning-soft px-5 py-5 md:px-7 md:py-6" data-testid="ranking-indisponivel" role="status">
        <p className="flex items-center gap-2 text-xs font-medium tracking-[0.02em] text-warning">
          <Ban className="size-4" aria-hidden /> Sem melhor opção
        </p>
        <p className="mt-1 font-heading text-[1.75rem] leading-tight tracking-[-0.015em] text-navy md:text-[2.25rem]">Não há “melhor opção” a indicar</p>
        <p className="mt-2 max-w-2xl text-base font-medium [overflow-wrap:anywhere]">{ranking.motivo}</p>
        <p className="mt-2 text-xs text-muted-foreground">
          O portal só indica a Melhor Opção Financeira quando há ao menos duas propostas plenamente comparáveis (status OK). Código: {ranking.codigo}
        </p>
      </section>
    );
  }
  const nomes = ranking.melhores.map((i) => `#${i + 1} ${propostas[i]?.fornecedor ?? ""}`);
  const melhor = ranking.posicoes[0];
  return (
    <section className="rounded-sm border border-success-border border-l-4 border-l-success bg-success-soft px-5 py-5 md:px-7 md:py-6" data-testid="ranking-disponivel">
      <p className="flex items-center gap-2 text-xs font-medium tracking-[0.02em] text-success">
        <Trophy className="size-4" aria-hidden /> Melhor opção financeira · menor custo líquido
      </p>
      <p className="mt-1 font-heading text-[1.875rem] leading-tight tracking-[-0.02em] text-navy [overflow-wrap:anywhere] md:text-[2.5rem]">
        {ranking.empateNoPrimeiro ? `Empate: ${nomes.join(" e ")}` : nomes[0]}
      </p>
      <dl className="mt-5 grid gap-x-10 gap-y-4 sm:grid-cols-2">
        <div>
          <dt className="text-xs font-medium text-muted-foreground">Custo líquido efetivo</dt>
          <dd className="num-display text-[2rem] leading-tight md:text-[2.5rem]">{moeda(melhor.custoLiquido)}</dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-muted-foreground">Saving tributário · melhor × pior proposta comparável</dt>
          <dd className="num-display text-[2rem] leading-tight text-success md:text-[2.5rem]">{moeda(ranking.savingMelhorVsPior)}</dd>
        </div>
      </dl>
      <ol className="mt-5 space-y-1 border-t border-success-border pt-3 text-sm" aria-label="Classificação das propostas">
        {ranking.posicoes.map((p) => (
          <li key={p.indice} className="flex flex-wrap items-baseline gap-x-2">
            <span className="num w-6 font-semibold">{p.posicao}º</span>
            <span className="[overflow-wrap:anywhere]">
              #{p.indice + 1} {p.fornecedor}
            </span>
            <span className="num">· {moeda(p.custoLiquido)}</span>
            {p.empate ? <Chip tone="info">empate</Chip> : null}
          </li>
        ))}
      </ol>
      {ranking.excluidas.length > 0 ? (
        <div className="mt-4 rounded-sm border border-warning-border border-l-[3px] border-l-warning bg-warning-soft px-3 py-2 text-xs">
          <p className="font-semibold text-warning">Propostas fora do ranking</p>
          <ul className="list-disc pl-4">
            {ranking.excluidas.map((e) => (
              <li key={e.indice}>
                #{e.indice + 1} {propostas[e.indice]?.fornecedor}: {e.motivo}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <p className="mt-3 text-xs text-muted-foreground">Comparação entre propostas com status OK e exatamente o mesmo conjunto de itens (NCM/NBS, quantidade e unidade).</p>
    </section>
  );
}

// ───────────────────────── Tabela comparativa ─────────────────────────

function Celula({ p, valor, nota }: { p: ResultadoProposta; valor: string | null | undefined; nota?: string }) {
  if (!p.valores) return <span className="font-semibold text-warning">Indeterminado</span>;
  return (
    <span className="num">
      {valor === null || valor === undefined ? <span className="text-xs text-muted-foreground">não discriminado</span> : moeda(valor)}
      {nota ? <span className="block text-[11px] font-normal text-muted-foreground">{nota}</span> : null}
    </span>
  );
}

export function TabelaComparativa({ propostas, ranking, completa }: { propostas: ResultadoProposta[]; ranking: Ranking; completa?: boolean }) {
  const [todas, setTodas] = useState(false);
  const mostrarTudo = completa || todas;
  const melhores = ranking.disponivel ? ranking.melhores : [];
  const saving = (i: number): string => {
    if (!ranking.disponivel) return "sem ranking";
    const pos = ranking.posicoes.find((x) => x.indice === i);
    return pos ? moeda(pos.savingVsPior) : "fora do ranking";
  };
  const naoSomado = (p: ResultadoProposta) => (p.valores && !p.valores.tributosSomadosAoPreco ? "recolhido pelo fornecedor (não somado ao preço)" : undefined);

  type Linha = { rotulo: string; forte?: boolean; essencial?: boolean; soCompacta?: boolean; cel: (p: ResultadoProposta, i: number) => React.ReactNode };
  const linhas: Linha[] = [
    { rotulo: "Valor da operação (sem CBS/IBS)", essencial: true, cel: (p) => <Celula p={p} valor={p.valores?.valorOperacao} /> },
    {
      rotulo: "Tributos (CBS · IBS · IS)",
      essencial: true,
      soCompacta: true,
      cel: (p) =>
        !p.valores ? (
          <span className="font-semibold text-warning">Indeterminado</span>
        ) : (
          <span className="num flex flex-col items-end text-[0.8125rem] leading-snug">
            <span>CBS {moeda(p.valores.cbs)}</span>
            <span>IBS {moeda(p.valores.ibsTotal)}</span>
            <span>IS {moeda(p.valores.is)}</span>
            {naoSomado(p) ? <span className="font-sans text-[11px] font-normal text-muted-foreground">{naoSomado(p)}</span> : null}
          </span>
        ),
    },
    { rotulo: "CBS", cel: (p) => <Celula p={p} valor={p.valores?.cbs} nota={naoSomado(p)} /> },
    { rotulo: "IBS UF", cel: (p) => <Celula p={p} valor={p.valores?.ibsUf} nota={p.valores && p.valores.ibsUf === null ? `IBS total ${moeda(p.valores.ibsTotal)}` : undefined} /> },
    { rotulo: "IBS Município", cel: (p) => <Celula p={p} valor={p.valores?.ibsMun} /> },
    { rotulo: "Imposto Seletivo (IS)", cel: (p) => <Celula p={p} valor={p.valores?.is} /> },
    { rotulo: "Total desembolsado", forte: true, cel: (p) => <Celula p={p} valor={p.valores?.totalDesembolsado} /> },
    {
      rotulo: "Crédito Recuperável",
      essencial: true,
      cel: (p) => (
        <Celula
          p={p}
          valor={p.valores?.creditoRecuperavel.total}
          nota={p.valores && !ehZero(p.valores.creditoCondicionado) ? `inclui ${moeda(p.valores.creditoCondicionado)} condicionado` : undefined}
        />
      ),
    },
    { rotulo: "Custo Líquido Efetivo", forte: true, essencial: true, cel: (p) => <Celula p={p} valor={p.valores?.custoLiquido} /> },
    {
      rotulo: "Diferença de custo líquido vs. melhor proposta",
      cel: (p) => {
        const d = p.impacto?.diferencaCustoLiquidoVsMelhor;
        if (!d) return <span className="text-xs text-muted-foreground">não disponível</span>;
        if (d.status !== "OK") return <span className="block text-right text-xs text-muted-foreground [overflow-wrap:anywhere]" data-testid={`dif-custo-${p.indice + 1}`}>não avaliado: {d.motivo}</span>;
        return (
          <span className="num flex min-w-0 flex-col items-end text-right" data-testid={`dif-custo-${p.indice + 1}`}>
            <ValorMoeda v={d.diferenca} sinal />
            <span className="block text-right text-[11px] font-normal text-muted-foreground">
              {d.percentual === null ? `% não avaliado: ${d.motivoPercentual}` : <><ValorPontos v={d.percentual} /> sobre a melhor</>}
            </span>
            {d.projecaoAnual ? (
              <span className="block text-right text-[11px] font-normal text-muted-foreground">
                anual: <ValorMoeda v={d.projecaoAnual.diferencaAnual} sinal /> ({d.projecaoAnual.rotulo})
              </span>
            ) : null}
          </span>
        );
      },
    },
    {
      rotulo: "Diferença de crédito por regime — informativa, não é critério",
      cel: (p) => {
        const c = p.comparacaoRegime;
        if (c === undefined) return <span className="text-xs text-muted-foreground">não disponível</span>;
        if (c === null) return <span className="text-xs text-muted-foreground">não se aplica</span>;
        return (
          <span className="num flex min-w-0 flex-col items-end text-right" data-testid={`dif-regime-${p.indice + 1}`}>
            <ValorMoeda v={c.diferencaCredito} sinal />
            <span className="block text-right text-[11px] font-normal text-muted-foreground">
              <ValorPontos v={c.diferencaPercentualSobreValor} /> do valor
            </span>
            {c.status === "OK" && c.diferencaCredito === "0.00" ? <span className="block text-right text-[11px] font-normal text-muted-foreground">nula por definição (regime regular)</span> : null}
          </span>
        );
      },
    },
    {
      rotulo: "Classificação / decisão",
      cel: (p) => (
        <span className="flex flex-col items-end gap-1" data-testid={`classif-${p.indice + 1}`}>
          <SugestaoTexto p={p} />
          {p.decisaoComprador ? (
            <span className="text-xs font-semibold">
              Decisão: {ROTULO_CLASSE[p.decisaoComprador.decisao]}
            </span>
          ) : (
            <span className="text-[11px] font-normal text-muted-foreground">sem decisão registrada</span>
          )}
        </span>
      ),
    },
    { rotulo: "Saving Tributário (vs. pior comparável)", cel: (p, i) => (p.valores ? <span className="num">{saving(i)}</span> : <span className="font-semibold text-warning">Indeterminado</span>) },
  ];
  const visiveis = linhas.filter((l) => (mostrarTudo ? !l.soCompacta : l.essencial));
  const extras = linhas.filter((l) => !l.essencial && !l.soCompacta).length;

  return (
    <div className="space-y-3">
      <Table className="stack-table" data-testid="tabela-comparativa">
        <TableHeader>
          <TableRow className="border-b-2 border-foreground/70 hover:bg-transparent">
            <TableHead scope="col" className="w-[16rem] text-xs font-medium text-muted-foreground">
              Comparativo de custo líquido real
            </TableHead>
            {propostas.map((p) => (
              <TableHead key={p.indice} scope="col" className="min-w-[10rem] py-2 text-right align-top">
                <span className="block whitespace-normal [overflow-wrap:anywhere]">
                  #{p.indice + 1} {p.fornecedor}
                </span>
                <span className="mt-1 flex flex-wrap justify-end gap-1">
                  <StatusChip status={p.status} />
                  {melhores.includes(p.indice) ? (
                    <Chip tone="ok">
                      <Trophy className="size-3" aria-hidden /> Melhor opção
                    </Chip>
                  ) : null}
                </span>
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {linhas.map((l) => {
            const visivel = visiveis.includes(l);
            return (
              <TableRow key={l.rotulo} hidden={!visivel} className={l.forte ? "border-t border-foreground/40 bg-muted/60 font-semibold hover:bg-muted/60" : "hover:bg-transparent"}>
                <TableHead scope="row" className="whitespace-normal py-3 font-normal text-muted-foreground">
                  <span className={l.forte ? "font-semibold text-foreground" : undefined}>{l.rotulo}</span>
                </TableHead>
                {propostas.map((p, i) => (
                  <TableCell key={p.indice} data-label={`#${p.indice + 1} ${p.fornecedor}`} className="py-3 text-right">
                    {l.cel(p, i)}
                  </TableCell>
                ))}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      {!completa && extras > 0 ? (
        <Button type="button" variant="ghost" size="sm" aria-expanded={todas} onClick={() => setTodas((v) => !v)} data-testid="tabela-alternar">
          {todas ? "Mostrar só o essencial" : `Mostrar todas as linhas (+${extras})`}
        </Button>
      ) : null}
      {propostas.some((p) => p.valores && !p.valores.tributosSomadosAoPreco) ? (
        <p className="text-xs text-muted-foreground">
          Fornecedor do Simples Nacional: CBS e IBS são recolhidos por ele no DAS e não se somam ao preço; o valor é informativo e serve ao cálculo do crédito. Valores
          exatamente como devolvidos pelo motor oficial; o portal não recalcula nada.
        </p>
      ) : (
        <p className="text-xs text-muted-foreground">Valores exatamente como devolvidos pelo motor oficial; o portal não recalcula nada.</p>
      )}
    </div>
  );
}

export function StatusChip({ status }: { status: ResultadoProposta["status"] }) {
  if (status === "OK") return <Chip tone="ok">OK</Chip>;
  if (status === "INDETERMINADO")
    return (
      <Chip tone="warn">
        <Ban className="size-3" aria-hidden /> INDETERMINADO
      </Chip>
    );
  return (
    <Chip tone="warn">
      <AlertTriangle className="size-3" aria-hidden /> COM RESSALVA
    </Chip>
  );
}

// ───────────────────────── Status por proposta ─────────────────────────

function ListaMotivos({ motivos }: { motivos: MotivoIndeterminado[] }) {
  return (
    <ul className="space-y-2">
      {motivos.map((m, i) => (
        <li key={i} className="rounded-sm border border-warning-border bg-card/70 p-2.5">
          <p className="flex flex-wrap items-center gap-2">
            <Chip tone="warn">{m.codigo}</Chip>
            {m.item ? <span className="text-xs text-muted-foreground">item {m.item}</span> : null}
          </p>
          <p className="mt-1 [overflow-wrap:anywhere]">{m.mensagem}</p>
          {m.acao ? <p className="mt-1 font-medium">Ação: {m.acao}</p> : null}
        </li>
      ))}
    </ul>
  );
}

export function StatusProposta({ p }: { p: ResultadoProposta }) {
  const cit = citacaoInformada(p.proveniencia.origemAliquotas);
  const condicionado = p.valores && !ehZero(p.valores.creditoCondicionado);
  return (
    <article className="min-w-0 space-y-3 border-t border-border pt-3 text-sm" data-testid={`status-proposta-${p.indice + 1}`} data-status={p.status}>
      <h4 className="flex flex-wrap items-center gap-2 text-sm font-semibold">
        <span className="[overflow-wrap:anywhere]">
          #{p.indice + 1} {p.fornecedor}
        </span>
        <StatusChip status={p.status} />
        <span className="text-xs font-normal text-muted-foreground">
          {rotuloRegime(p.regime)} · {p.uf}
        </span>
      </h4>
      <div className="space-y-2">
        {p.status === "OK" && p.ressalvas.length === 0 && p.indeterminacoes.length === 0 ? (
          <p className="text-muted-foreground">Cálculo concluído sem pendências.</p>
        ) : null}
        {p.indeterminacoes.length > 0 ? (
          <Painel tone="warn" titulo="INDETERMINADO — esta proposta não tem custo líquido determinável e não entra no ranking">
            <ListaMotivos motivos={p.indeterminacoes} />
          </Painel>
        ) : null}
        {p.ressalvas.length > 0 ? (
          <Painel tone="warn" titulo="COM RESSALVA">
            <ul className="list-disc space-y-1 pl-4">
              {p.ressalvas.map((r, i) => (
                <li key={i} className="[overflow-wrap:anywhere]">
                  {r}
                </li>
              ))}
            </ul>
          </Painel>
        ) : null}
        {p.avisos.length > 0 ? (
          <Painel tone="info" titulo="Avisos">
            <ul className="list-disc space-y-1 pl-4">
              {p.avisos.map((r, i) => (
                <li key={i} className="[overflow-wrap:anywhere]">
                  {r}
                </li>
              ))}
            </ul>
          </Painel>
        ) : null}
        <div className="flex flex-wrap gap-1.5">
          {condicionado ? <Chip tone="warn">crédito condicionado: {moeda(p.valores!.creditoCondicionado)}</Chip> : null}
          {cit !== null ? <Chip tone="info" className="max-w-full whitespace-normal">Alíquota informada pelo usuário: {cit}</Chip> : null}
        </div>
      </div>
    </article>
  );
}

/** Há algo a dizer além de "sem pendências"? (usado para mostrar só o que exige atenção na tela do Equalizador) */
export const temPendencia = (p: ResultadoProposta): boolean =>
  p.status !== "OK" || p.ressalvas.length > 0 || p.indeterminacoes.length > 0 || p.avisos.length > 0 || (!!p.valores && !ehZero(p.valores.creditoCondicionado)) || citacaoInformada(p.proveniencia.origemAliquotas) !== null;

// ───────────────────────── Detalhe por item ─────────────────────────

function Bloco({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="space-y-1">
      <h5 className="text-xs font-medium tracking-[0.02em] text-muted-foreground">{titulo}</h5>
      {children}
    </section>
  );
}

function DetalheItem({ it, aberto }: { it: ItemResultado; aberto?: boolean }) {
  const f = it.flagsCredito;
  const memorias = (Object.entries(it.memoriaCalculo) as Array<[string, string | undefined]>).filter(([, v]) => v);
  return (
    <details open={aberto} className="group rounded-sm border border-border bg-card avoid-break" data-testid={`detalhe-item-${it.numero}`}>
      <summary className="flex min-h-11 cursor-pointer flex-wrap items-baseline gap-x-3 gap-y-1 px-3 py-2.5 text-sm font-medium hover:text-primary">
        <span>Item {it.numero}</span>
        <span className="[overflow-wrap:anywhere]">{it.descricao}</span>
        <span className="num whitespace-normal text-xs text-muted-foreground">
          {it.ncm ? `NCM ${it.ncm}` : `NBS ${it.nbs}`} · {numero(it.quantidade)} {it.unidade} × {moeda(it.valorUnitario)} = {moeda(it.valorOperacao)}
        </span>
        {it.indeterminacoes.length > 0 ? <Chip tone="warn">INDETERMINADO</Chip> : null}
      </summary>
      <div className="grid gap-5 border-t border-border p-4 text-sm md:grid-cols-2">
        <Bloco titulo="Motor e classificação">
          <p>
            Estado do motor: <strong>{it.estadoMotor ?? "sem resposta"}</strong>
          </p>
          <p>
            CST {it.cst} · cClassTrib {it.cClassTrib}
          </p>
          {it.arredondamentoValorOperacao ? (
            <p className="rounded-md bg-warning-soft p-1.5 text-xs">
              Arredondamento da base (HALF_EVEN): valor exato {it.arredondamentoValorOperacao.exato} → aplicado {it.arredondamentoValorOperacao.aplicado}.
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">Base sem arredondamento (quantidade × valor unitário com até 2 casas).</p>
          )}
        </Bloco>

        <Bloco titulo="Tributos do item">
          {it.tributos ? (
            <dl className="num grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5">
              <dt>CBS</dt>
              <dd className="text-right">{moeda(it.tributos.cbs)}</dd>
              <dt>IBS UF</dt>
              <dd className="text-right">{it.tributos.ibsUf === null ? "não discriminado" : moeda(it.tributos.ibsUf)}</dd>
              <dt>IBS Município</dt>
              <dd className="text-right">{it.tributos.ibsMun === null ? "não discriminado" : moeda(it.tributos.ibsMun)}</dd>
              <dt>IBS total</dt>
              <dd className="text-right">{moeda(it.tributos.ibsTotal)}</dd>
              <dt>IS</dt>
              <dd className="text-right">{moeda(it.tributos.is)}</dd>
            </dl>
          ) : (
            <p className="font-medium text-warning">Sem tributos calculados (item indeterminado).</p>
          )}
          {it.diferimento ? (
            <p className="num mt-1 text-xs">
              Diferimento (vDif — cobrado em operação posterior, fora do desembolso e do crédito desta): CBS {moeda(it.diferimento.cbs)} · IBS UF {moeda(it.diferimento.ibsUf)} · IBS Mun{" "}
              {moeda(it.diferimento.ibsMun)}
            </p>
          ) : null}
        </Bloco>

        <Bloco titulo="Créditos">
          {it.creditos ? (
            <ul className="space-y-1">
              {(
                [
                  ["CBS", it.creditos.cbs],
                  ["IBS UF", it.creditos.ibsUf],
                  ["IBS Município", it.creditos.ibsMun],
                  ...(it.creditos.ibsTotalSimples ? ([["IBS total (Simples)", it.creditos.ibsTotalSimples]] as const) : []),
                ] as const
              ).map(([nome, c]) => (
                <li key={nome} className="text-xs">
                  <span className="num font-medium">
                    {nome}: {moeda(c.valor)}
                  </span>{" "}
                  {c.condicionado ? <Chip tone="warn">crédito condicionado</Chip> : null}
                  <span className="block text-muted-foreground [overflow-wrap:anywhere]">{c.motivo}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-muted-foreground">Sem créditos determinados.</p>
          )}
        </Bloco>

        <Bloco titulo="Flags oficiais de crédito">
          {f ? (
            <ul className="text-xs">
              <li>Apropriação de crédito do adquirente — CBS: {f.apropriacaoCreditoAdquirenteCbs ? "sim" : "não"}</li>
              <li>Apropriação de crédito do adquirente — IBS: {f.apropriacaoCreditoAdquirenteIbs ? "sim" : "não"}</li>
              <li>Crédito presumido do adquirente: {f.creditoPresumidoAdquirente ? "sim" : "não"}</li>
              <li>Crédito presumido do fornecedor: {f.creditoPresumidoFornecedor ? "sim" : "não"}</li>
              <li>Crédito da operação antecedente: {f.creditoOperacaoAntecedente ?? "não se aplica"}</li>
            </ul>
          ) : (
            <p className="text-muted-foreground">Flags não disponíveis.</p>
          )}
        </Bloco>

        <Bloco titulo="Memória de cálculo oficial (texto como veio do motor)">
          {memorias.length === 0 ? (
            <p className="text-muted-foreground">Sem memória de cálculo.</p>
          ) : (
            memorias.map(([k, v]) => (
              <div key={k}>
                <p className="text-xs font-medium uppercase">{k}</p>
                <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded-md bg-muted p-2 text-xs [overflow-wrap:anywhere]">{v}</pre>
              </div>
            ))
          )}
        </Bloco>

        <Bloco titulo="Fundamentação legal oficial">
          {it.fundamentacaoLegal.length === 0 ? (
            <p className="text-muted-foreground">Sem fundamentação cadastrada.</p>
          ) : (
            <ul className="space-y-1.5 text-xs">
              {it.fundamentacaoLegal.map((l, i) => (
                <li key={i} className="[overflow-wrap:anywhere]">
                  {l.textoCurto ? <strong>{textoOficial(l.textoCurto)}</strong> : null}
                  {l.texto ? <span className="block whitespace-pre-line">{textoOficial(l.texto)}</span> : null}
                  {l.referenciaNormativa ? <span className="block whitespace-pre-line text-muted-foreground">{textoOficial(l.referenciaNormativa)}</span> : null}
                </li>
              ))}
            </ul>
          )}
        </Bloco>

        {it.indeterminacoes.length > 0 ? (
          <div className="md:col-span-2">
            <Painel tone="warn" titulo="Indeterminações do item">
              <ListaMotivos motivos={it.indeterminacoes} />
            </Painel>
          </div>
        ) : null}
      </div>
    </details>
  );
}

export function DetalheItens({ proposta, aberto }: { proposta: ResultadoProposta; aberto?: boolean }) {
  return (
    <div className="space-y-2">
      <h4 className="text-sm font-semibold [overflow-wrap:anywhere]">
        #{proposta.indice + 1} {proposta.fornecedor} — itens
      </h4>
      {proposta.itens.map((it) => (
        <DetalheItem key={it.numero} it={it} aberto={aberto} />
      ))}
    </div>
  );
}

export function ResumoCompra({
  dataFatoGerador,
  regime,
  uf,
  municipio,
  uso,
}: {
  dataFatoGerador: string;
  regime: string;
  uf: string;
  municipio: string;
  uso: boolean;
}) {
  return (
    <dl className="grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2 lg:grid-cols-4">
      <div>
        <dt className="text-xs text-muted-foreground">Data do fato gerador</dt>
        <dd className="font-medium">{dataBr(dataFatoGerador)}</dd>
      </div>
      <div>
        <dt className="text-xs text-muted-foreground">Regime do comprador</dt>
        <dd className="font-medium">{rotuloRegime(regime)}</dd>
      </div>
      <div>
        <dt className="text-xs text-muted-foreground">Destino (incidência do IBS)</dt>
        <dd className="font-medium">
          {municipio} / {uf}
        </dd>
      </div>
      <div>
        <dt className="text-xs text-muted-foreground">Uso ou consumo pessoal</dt>
        <dd className="font-medium">{uso ? "Sim (sem crédito)" : "Não"}</dd>
      </div>
    </dl>
  );
}
