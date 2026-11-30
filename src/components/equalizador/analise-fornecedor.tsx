import { useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Chip, Painel } from "@/components/shared/tone";
import { dataBr, moeda, numero, textoOficial } from "@/components/shared/format";
import {
  INDETERMINADO as INDET,
  type ComparacaoRegime,
  type DecisaoComprador,
  type DiferencaCustoLiquidoVsMelhor,
  type MetricasImpacto,
  type RegraClassificacao,
  type ResultadoProposta,
  type SimulacaoHibrida,
  type ValorOuIndeterminado,
} from "@/lib/procurement/tipos";
import { ChipClasse, ehIndeterminado, Indeterminado, precosPeloEquilibrio, ROTULO_CLASSE, ValorMoeda, ValorPontos } from "./analise-comum";
import { ROTULO_CRITICIDADE } from "./analise-form";
import { DecisaoCompradorControle, type ErroDecisao } from "./decisao-comprador";
import { rotuloRegime } from "./resultado";

function Bloco({ titulo, children, testId }: { titulo: string; children: ReactNode; testId?: string }) {
  return (
    <section className="min-w-0 space-y-2 rounded-lg border border-border bg-card p-3 avoid-break" data-testid={testId}>
      <h4 className="text-sm font-semibold text-navy print:text-black">{titulo}</h4>
      {children}
    </section>
  );
}

function Dl({ children }: { children: ReactNode }) {
  return <dl className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-4 gap-y-1 text-sm">{children}</dl>;
}
function Par({ rotulo, children, forte }: { rotulo: string; children: ReactNode; forte?: boolean }) {
  return (
    <>
      <dt className="text-muted-foreground">{rotulo}</dt>
      <dd className={`text-right ${forte ? "font-semibold" : ""}`}>{children}</dd>
    </>
  );
}

function MotivoAcao({ motivo, acao }: { motivo?: string; acao?: string }) {
  if (!motivo && !acao) return null;
  return (
    <Painel tone="warn" titulo="INDETERMINADO — não tratado como zero">
      {motivo ? <p>{motivo}</p> : null}
      {acao ? <p className="font-medium">Ação: {acao}</p> : null}
    </Painel>
  );
}

// ── 1. Crédito por regime ──
function CreditoPorRegime({ c }: { c: ComparacaoRegime | null | undefined }) {
  if (!c) {
    return (
      <Bloco titulo="Crédito por regime" testId="analise-credito-regime">
        <p className="text-sm text-muted-foreground">Não disponível para esta proposta.</p>
      </Bloco>
    );
  }
  return (
    <Bloco titulo="Crédito por regime" testId="analise-credito-regime">
      <p className="text-xs font-semibold text-muted-foreground" data-testid="rotulo-informativa">Diferença de crédito por regime — informativa, não é critério</p>
      <p className="text-xs text-muted-foreground">
        <strong>{c.rotulo}.</strong> {c.descricao}
      </p>
      <Dl>
        <Par rotulo="Crédito obtido (proposta como está)">
          <ValorMoeda v={c.creditoObtido} />
        </Par>
        <Par rotulo="Crédito se regime regular">
          <ValorMoeda v={c.creditoRegimeRegular} />
        </Par>
        <Par rotulo="Diferença (R$)" forte>
          <ValorMoeda v={c.diferencaCredito} sinal />
        </Par>
        <Par rotulo="Diferença (% do valor da operação)" forte>
          <ValorPontos v={c.diferencaPercentualSobreValor} />
        </Par>
        <Par rotulo="Base do percentual (valor da operação)">
          <span className="num">{moeda(c.valorOperacaoBase)}</span>
        </Par>
        {c.custoLiquidoAtual !== undefined ? (
          <Par rotulo="Custo líquido atual (proposta como está)">
            <span className="num" data-testid="custo-liquido-atual">{moeda(c.custoLiquidoAtual)}</span>
          </Par>
        ) : null}
        {c.custoLiquidoRegimeRegularMesmoValor !== undefined ? (
          <Par rotulo="Custo líquido se regime regular, mesmo valor da operação">
            <span className="num" data-testid="custo-liquido-regular">{moeda(c.custoLiquidoRegimeRegularMesmoValor)}</span>
          </Par>
        ) : null}
      </Dl>
      <Painel tone="info" titulo="Diferença de crédito não é economia">
        <p data-testid="observacao-regime">{c.observacao}</p>
      </Painel>
      {c.motivo && c.status === "OK" ? <p className="rounded-md bg-muted p-2 text-xs [overflow-wrap:anywhere]">{c.motivo}</p> : null}
      {c.status === "INDETERMINADO" ? <MotivoAcao motivo={c.motivo} acao={c.acao} /> : null}
      <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">Alíquotas do cálculo regular: {c.origemAliquotasRegimeRegular}</p>
    </Bloco>
  );
}

// ── 2. Simples híbrido ──
function Celula({ v }: { v: ValorOuIndeterminado | null | undefined }) {
  return <ValorMoeda v={v ?? INDET} nulo="—" />;
}

function SimplesHibrido({
  p,
  s,
  unitarios,
  onPreencherPrecos,
}: {
  p: ResultadoProposta;
  s: SimulacaoHibrida;
  unitarios?: string[];
  onPreencherPrecos?: (precos: string[]) => void;
}) {
  const [preenchido, setPreenchido] = useState(false);
  const ok = s.status === "OK";
  const v = p.valores;
  const hib = (x: string | null | undefined): ValorOuIndeterminado => (ok && x !== null && x !== undefined ? x : INDET);
  const linhas: Array<{ rotulo: string; atual: ReactNode; hibrido: ReactNode; forte?: boolean }> = [
    { rotulo: "Valor da operação", atual: <Celula v={v?.valorOperacao} />, hibrido: <Celula v={hib(s.valorOperacao)} /> },
    {
      rotulo: "Tributos destacados — CBS",
      atual: v ? <span className="num">{moeda(v.cbs)}<span className="block text-[11px] font-normal text-muted-foreground">recolhida no DAS</span></span> : <Indeterminado />,
      hibrido: <Celula v={hib(s.tributosDestacados?.cbs)} />,
    },
    {
      rotulo: "Tributos destacados — IBS total",
      atual: v ? <span className="num">{moeda(v.ibsTotal)}<span className="block text-[11px] font-normal text-muted-foreground">recolhido no DAS</span></span> : <Indeterminado />,
      hibrido: <Celula v={hib(s.tributosDestacados?.ibsTotal)} />,
    },
    {
      rotulo: "Tributos destacados — total por fora do preço",
      atual: <span className="text-xs font-normal text-muted-foreground">não destacados por fora (DAS)</span>,
      hibrido: <Celula v={hib(s.tributosDestacados?.total)} />,
    },
    { rotulo: "Desembolso", forte: true, atual: <Celula v={v?.totalDesembolsado} />, hibrido: <Celula v={hib(s.totalDesembolsado)} /> },
    { rotulo: "Crédito recuperável", atual: <Celula v={s.cenarioAtual.creditoRecuperavel} />, hibrido: <Celula v={hib(s.creditoRecuperavel)} /> },
    { rotulo: "Custo líquido", forte: true, atual: <Celula v={s.cenarioAtual.custoLiquido} />, hibrido: <Celula v={hib(s.custoLiquido)} /> },
  ];
  const delta = s.deltaCustoLiquido;
  const reduz = !ehIndeterminado(delta) && delta.trim().startsWith("-");
  const aumenta = !ehIndeterminado(delta) && !reduz && !/^0+(\.0+)?$/.test(delta.trim());
  const eq = s.valorOperacaoEquilibrio;
  const eqNumerico = !ehIndeterminado(eq) && /^\d+(\.\d+)?$/.test(eq.trim());
  const precos = eqNumerico && unitarios && p.valores ? precosPeloEquilibrio(unitarios, p.valores.valorOperacao, eq) : null;
  return (
    <Bloco titulo="Simples híbrido (IBS/CBS pelo regime regular)" testId="analise-hibrido">
      <p className="rounded-md bg-muted p-2 text-xs font-medium [overflow-wrap:anywhere]" data-testid="rotulo-preco-hibrido">
        {s.rotuloPreco}
      </p>
      {!ok ? (
        <Painel tone="warn" titulo="INDETERMINADO — cenário híbrido não determinável">
          <ul className="space-y-2">
            {s.indeterminacoes.map((m, i) => (
              <li key={i}>
                <Chip tone="warn">{m.codigo}</Chip>
                <p className="mt-1">{m.mensagem}</p>
                {m.acao ? <p className="font-medium">Ação: {m.acao}</p> : null}
              </li>
            ))}
          </ul>
        </Painel>
      ) : null}
      <Table className="stack-table" data-testid="tabela-hibrido">
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead scope="col">Linha</TableHead>
            <TableHead scope="col" className="text-right">
              Cenário atual (Simples)
            </TableHead>
            <TableHead scope="col" className="text-right">
              Simples híbrido
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {linhas.map((l) => (
            <TableRow key={l.rotulo} className={l.forte ? "bg-muted/50 font-semibold" : undefined}>
              <TableHead scope="row" className="whitespace-normal">
                {l.rotulo}
              </TableHead>
              <TableCell data-label="Cenário atual" className="text-right">
                {l.atual}
              </TableCell>
              <TableCell data-label="Híbrido" className="text-right">
                {l.hibrido}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      <div
        className={`rounded-lg border p-3 ${reduz ? "border-success-border bg-success-soft" : aumenta ? "border-danger-border bg-danger-soft" : "border-border bg-muted/40"}`}
        data-testid="delta-custo-liquido"
        data-sinal={reduz ? "reduz" : aumenta ? "aumenta" : "neutro"}
      >
        <p className="text-xs font-semibold text-muted-foreground">Δ custo líquido (híbrido − atual) — métrica principal</p>
        <p className={`num text-xl font-semibold ${reduz ? "text-success" : aumenta ? "text-danger" : ""}`}>
          <ValorMoeda v={delta} sinal />
        </p>
        {reduz ? <p className="text-xs font-medium text-success">O híbrido reduz o seu custo líquido neste preço.</p> : null}
        {aumenta ? <p className="text-xs font-medium text-danger">O híbrido aumenta o seu custo líquido neste preço.</p> : null}
        <p className="mt-2 text-xs text-muted-foreground">
          Ganho de crédito (híbrido − atual), métrica secundária: <span className="num font-semibold text-foreground"><ValorMoeda v={s.ganhoCredito} sinal /></span>. Ganho de crédito isolado não é economia.
        </p>
      </div>
      <div className="space-y-2 rounded-lg border border-warning-border bg-warning-soft p-3" data-testid="equilibrio-hibrido">
        {eqNumerico ? (
          <p className="text-sm font-semibold">
            O híbrido só reduz seu custo líquido se o valor da operação ficar abaixo de <span className="num">{moeda(eq)}</span>
          </p>
        ) : (
          <p className="text-sm font-semibold">
            Valor de equilíbrio: <Indeterminado />
          </p>
        )}
        <p className="text-xs [overflow-wrap:anywhere]" data-testid="rotulo-equilibrio">
          {s.rotuloValorOperacaoEquilibrio}
        </p>
        {onPreencherPrecos && precos ? (
          <div className="space-y-1">
            <Button
              type="button"
              size="sm"
              variant="outline"
              data-testid="usar-equilibrio"
              onClick={() => {
                onPreencherPrecos(precos);
                setPreenchido(true);
              }}
            >
              Usar como preço renegociado
            </Button>
            <p className="text-xs">
              Preenche, no formulário desta proposta, o preço unitário renegociado de cada item (proporcional ao valor proposto de cada item, truncado em 4 casas). São
              valores editáveis: ajuste para menos e clique em “Calcular e equalizar propostas”; o portal recalcula tudo com o motor oficial.
            </p>
            {preenchido ? (
              <p role="status" className="text-xs font-semibold" data-testid="equilibrio-preenchido">
                Preços preenchidos na seção “Análise do fornecedor” da proposta {p.indice + 1}. Revise e recalcule.
              </p>
            ) : null}
          </div>
        ) : null}
      </div>
      {s.compradorSemCredito ? (
        <Painel tone="info" titulo="Comprador sem direito a crédito">
          <p>{s.compradorSemCredito.mensagem}</p>
        </Painel>
      ) : null}
      <Painel tone="warn" titulo="Impacto no custo do fornecedor" >
        <p data-testid="mensagem-impacto-fornecedor">{s.mensagemImpactoFornecedor}</p>
      </Painel>
      {s.ressalvas.length > 0 || s.avisos.length > 0 ? (
        <ul className="list-disc space-y-1 pl-4 text-xs [overflow-wrap:anywhere]">
          {[...s.ressalvas, ...s.avisos].map((t, i) => (
            <li key={i}>{t}</li>
          ))}
        </ul>
      ) : null}
      {s.enquadramentoOficial ? (
        <p className="text-xs text-muted-foreground [overflow-wrap:anywhere]">
          Regime de apuração oficial: {s.enquadramentoOficial.regimeApuracao.codigo} — {s.enquadramentoOficial.regimeApuracao.descricao}
          {s.enquadramentoOficial.inicioVigencia ? `; vigência a partir de ${dataBr(s.enquadramentoOficial.inicioVigencia)}` : ""}
          {s.enquadramentoOficial.vigenteNaData ? "" : " (não vigente na data do fato gerador)"}. Fonte: {s.enquadramentoOficial.fonte}.
        </p>
      ) : null}
    </Bloco>
  );
}

// ── 3. Impacto ──
/** Diferença de custo líquido vs. a melhor proposta do ranking (base do gatilho de NEGOCIAR). Tudo vem calculado da API. */
function DiferencaCustoLiquido({ d }: { d: DiferencaCustoLiquidoVsMelhor | undefined }) {
  if (!d) return null;
  if (d.status !== "OK") {
    return (
      <div className="space-y-1 rounded-md bg-muted p-2" data-testid="dif-custo-liquido">
        <p className="text-xs font-semibold">Diferença de custo líquido vs. melhor proposta</p>
        <p className="text-xs [overflow-wrap:anywhere]">Não avaliado: {d.motivo}</p>
      </div>
    );
  }
  return (
    <div className="space-y-1 rounded-md bg-muted p-2" data-testid="dif-custo-liquido">
      <p className="text-xs font-semibold">Diferença de custo líquido vs. melhor proposta</p>
      <Dl>
        <Par rotulo="Melhor proposta do ranking">
          <span className="[overflow-wrap:anywhere]">{d.melhor ? `${d.melhor.fornecedor} (${moeda(d.melhor.custoLiquido)})` : "—"}</span>
        </Par>
        <Par rotulo="Diferença (R$)" forte>
          <ValorMoeda v={d.diferenca} sinal />
        </Par>
        <Par rotulo="Diferença (% sobre o custo líquido da melhor)" forte>
          {d.percentual === null ? <span className="text-xs text-muted-foreground">não avaliado: {d.motivoPercentual}</span> : <ValorPontos v={d.percentual} />}
        </Par>
        {d.projecaoAnual ? (
          <Par rotulo={`Diferença anual projetada (${d.projecaoAnual.rotulo})`}>
            <ValorMoeda v={d.projecaoAnual.diferencaAnual} sinal />
          </Par>
        ) : null}
      </Dl>
      {d.diferenca !== null && d.diferenca === "0.00" ? <p className="text-[11px] text-muted-foreground">É a melhor proposta do ranking (diferença 0).</p> : null}
    </div>
  );
}

function Impacto({ i }: { i: MetricasImpacto | undefined }) {
  if (!i) return null;
  return (
    <Bloco titulo="Impacto" testId="analise-impacto">
      {i.status === "INDETERMINADO" ? <MotivoAcao motivo={i.motivo} /> : null}
      <Dl>
        <Par rotulo="Crédito da cotação">
          <ValorMoeda v={i.creditoRecuperavelCotacao} />
        </Par>
        <Par rotulo="Diferença de crédito por regime — informativa, não é critério">
          <ValorMoeda v={i.diferencaCreditoRegime} sinal nulo="não se aplica (fornecedor do regime regular)" />
        </Par>
        <Par rotulo="Criticidade">{i.criticidade ? ROTULO_CRITICIDADE[i.criticidade] : <span className="text-xs text-muted-foreground">não informada</span>}</Par>
        <Par rotulo="Volume anual estimado">
          {i.volumeAnualEstimado ? <span className="num">{moeda(i.volumeAnualEstimado)}</span> : <span className="text-xs text-muted-foreground">não informado — sem projeção anual</span>}
        </Par>
      </Dl>
      <DiferencaCustoLiquido d={i.diferencaCustoLiquidoVsMelhor} />
      {i.projecaoAnual ? (
        <div className="space-y-1 rounded-md bg-muted p-2" data-testid="projecao-anual">
          <p className="text-xs font-semibold">{i.projecaoAnual.rotulo}</p>
          <Dl>
            <Par rotulo="Fator (volume anual ÷ valor da cotação)">{i.fatorProjecao === null || i.fatorProjecao === undefined ? "—" : ehIndeterminado(i.fatorProjecao) ? <Indeterminado /> : <span className="num">× {numero(i.fatorProjecao)}</span>}</Par>
            <Par rotulo="Crédito anual projetado">
              <ValorMoeda v={i.projecaoAnual.creditoRecuperavelAnual} />
            </Par>
            <Par rotulo="Diferença de crédito por regime anual projetada (informativa)">
              <ValorMoeda v={i.projecaoAnual.diferencaCreditoRegimeAnual} sinal nulo="não se aplica (fornecedor do regime regular)" />
            </Par>
          </Dl>
          <p className="text-[11px] text-muted-foreground">Não considera sazonalidade, mudança de preço, mix nem alíquotas de outros anos.</p>
        </div>
      ) : null}
    </Bloco>
  );
}

// ── 4. Aviso de situação fiscal ──
function SituacaoFiscal({ p }: { p: ResultadoProposta }) {
  const f = p.fundamentacaoCreditoCondicionado;
  const v = p.verificacaoFiscalComprador;
  if (!p.avisoSituacaoFiscal && !v) return null;
  return (
    <Bloco titulo="Situação fiscal do fornecedor" testId="analise-situacao-fiscal">
      {p.avisoSituacaoFiscal ? (
        <Painel tone="warn" titulo="Aviso de situação fiscal">
          <p data-testid="aviso-situacao-fiscal">{p.avisoSituacaoFiscal}</p>
          {f ? (
            <blockquote className="mt-1 space-y-1 border-l-2 border-warning-border pl-2 text-xs" data-testid="fundamentacao-credito">
              <p className="font-semibold">Fundamentação oficial (tabela FUNDAMENTACAO_LEGAL, id {f.id})</p>
              {f.textoCurto ? <p className="font-medium">{textoOficial(f.textoCurto)}</p> : null}
              <p className="whitespace-pre-line">{textoOficial(f.texto)}</p>
              {f.referenciaNormativa ? <p className="whitespace-pre-line text-muted-foreground">{textoOficial(f.referenciaNormativa)}</p> : null}
              <p className="text-muted-foreground">{f.observacao}</p>
            </blockquote>
          ) : (
            <p className="text-xs text-muted-foreground">Nenhuma fundamentação legal oficial citada para este aviso.</p>
          )}
        </Painel>
      ) : null}
      {v ? (
        <div className="space-y-1 rounded-md border border-border bg-muted/40 p-2 text-sm" data-testid="verificacao-comprador">
          <Chip tone="info" className="max-w-full whitespace-normal">
            {v.rotulo}
          </Chip>
          <p className="[overflow-wrap:anywhere]">
            Fonte: <strong>{v.fonte}</strong> · Data: <strong>{dataBr(v.data)}</strong>
          </p>
        </div>
      ) : null}
    </Bloco>
  );
}

// ── 5. Classificação ──
export function RegraAplicada({ r }: { r: NonNullable<ResultadoProposta["classificacao"]>["regraAplicada"] }) {
  return (
    <dl className="grid gap-x-4 gap-y-1 text-xs sm:grid-cols-3" data-testid="regra-aplicada">
      <div>
        <dt className="text-muted-foreground">Limite de diferença de custo líquido vs. melhor proposta</dt>
        <dd className="num font-medium">{r.limiteDiferencaCustoLiquidoPercentual === null ? "não definido" : `${numero(r.limiteDiferencaCustoLiquidoPercentual)}% sobre o custo líquido da melhor`}</dd>
      </div>
      <div>
        <dt className="text-muted-foreground">Limite de impacto anual</dt>
        <dd className="num font-medium">{r.limiteImpactoAnual === null ? "não definido" : moeda(r.limiteImpactoAnual)}</dd>
      </div>
      <div>
        <dt className="text-muted-foreground">Criticidades que exigem negociação</dt>
        <dd className="font-medium">{r.criticidadesQueExigemNegociacao.length === 0 ? "nenhuma" : r.criticidadesQueExigemNegociacao.map((c) => ROTULO_CRITICIDADE[c]).join(", ")}</dd>
      </div>
    </dl>
  );
}

function Classificacao({
  p,
  onDecidir,
  enviando,
  erro,
}: {
  p: ResultadoProposta;
  onDecidir?: (decisao: "" | DecisaoComprador, justificativa: string) => void;
  enviando?: boolean;
  erro?: ErroDecisao | null;
}) {
  const c = p.classificacao ?? null;
  const d = p.decisaoComprador ?? null;
  return (
    <Bloco titulo="Classificação" testId="analise-classificacao">
      {c ? (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {c.sugerida ? <ChipClasse classe={c.sugerida} prefixo="Sugerida:" data-testid="classe-sugerida" /> : <Chip tone="warn" data-testid="classe-sugerida">sem sugestão</Chip>}
          </div>
          {c.motivoSemSugestao ? <p className="text-sm font-medium [overflow-wrap:anywhere]">{c.motivoSemSugestao}</p> : null}
          <div>
            <p className="text-xs font-semibold">Justificativa da sugestão (cada critério, com valores e limites)</p>
            <ul className="mt-1 list-disc space-y-1 pl-4 text-xs [overflow-wrap:anywhere]" data-testid="justificativas">
              {c.justificativa.map((j, i) => (
                <li key={i}>{j}</li>
              ))}
            </ul>
          </div>
          <div>
            <p className="text-xs font-semibold">Regra aplicada</p>
            <RegraAplicada r={c.regraAplicada} />
          </div>
          <p className="text-[11px] text-muted-foreground">Ganho de crédito isolado não justifica apoiar: Apoiar exige que o híbrido reduza o custo líquido. Substituir nunca é sugerido automaticamente: só existe como decisão do comprador, com justificativa.</p>
        </>
      ) : (
        <div className="space-y-1">
          <Chip tone="neutral" data-testid="classe-sugerida">
            Regra de classificação não configurada
          </Chip>
          <p className="text-xs text-muted-foreground">{(p.classificacaoMotivo ?? "Sem regra, o portal não sugere classificação").replace(/\.$/, "")}. Você ainda pode registrar sua decisão manualmente.</p>
        </div>
      )}
      {onDecidir ? (
        <DecisaoCompradorControle p={p} enviando={!!enviando} erro={erro ?? null} onDecidir={onDecidir} />
      ) : (
        <div className="space-y-1 rounded-md border border-border bg-muted/30 p-2 text-sm" data-testid="decisao-estatica">
          <p className="text-xs font-semibold">Decisão do comprador</p>
          {d ? (
            <>
              <p>
                <ChipClasse classe={d.decisao} />
                <span className="ml-2 text-xs text-muted-foreground">{d.sugeridaNoMomento ? `sugestão no momento: ${ROTULO_CLASSE[d.sugeridaNoMomento]}` : "sem sugestão no momento"}</span>
              </p>
              <p className="[overflow-wrap:anywhere]">Justificativa: {d.justificativaDecisao ?? "não informada"}</p>
            </>
          ) : (
            <p className="text-muted-foreground">Nenhuma decisão registrada.</p>
          )}
        </div>
      )}
    </Bloco>
  );
}

/** Painel "Análise do fornecedor" de uma proposta. Com `onDecidir` o controle de decisão é editável; sem ele (parecer) é só leitura. */
export function AnaliseFornecedor({
  p,
  onDecidir,
  enviando,
  erro,
  unitarios,
  onPreencherPrecos,
}: {
  p: ResultadoProposta;
  unitarios?: string[];
  onPreencherPrecos?: (precos: string[]) => void;
  onDecidir?: (decisao: "" | DecisaoComprador, justificativa: string) => void;
  enviando?: boolean;
  erro?: ErroDecisao | null;
}) {
  return (
    <Card size="sm" data-testid={`analise-${p.indice + 1}`}>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2 text-sm font-semibold">
          <span className="[overflow-wrap:anywhere]">
            #{p.indice + 1} {p.fornecedor}
          </span>
          <span className="text-xs font-normal text-muted-foreground">
            {rotuloRegime(p.regime)} · {p.uf}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="grid items-start gap-3 lg:grid-cols-2">
          <CreditoPorRegime c={p.comparacaoRegime} />
          <Impacto i={p.impacto} />
          {p.simulacaoHibrida ? (
            <div className="lg:col-span-2">
              <SimplesHibrido p={p} s={p.simulacaoHibrida} unitarios={unitarios} onPreencherPrecos={onPreencherPrecos} />
            </div>
          ) : null}
          <SituacaoFiscal p={p} />
          <Classificacao p={p} onDecidir={onDecidir} enviando={enviando} erro={erro} />
        </div>
      </CardContent>
    </Card>
  );
}

/** Regra de classificação efetivamente enviada (para o parecer). */
export function RegraEnviada({ regra }: { regra: RegraClassificacao | undefined }) {
  const vazia = !regra || (regra.limiteDiferencaCustoLiquidoPercentual === undefined && regra.limiteImpactoAnual === undefined && (regra.criticidadesQueExigemNegociacao?.length ?? 0) === 0);
  if (vazia) return <p className="text-sm">Regra de classificação não configurada: nenhuma sugestão foi calculada (a decisão do comprador, quando registrada, consta abaixo).</p>;
  return (
    <RegraAplicada
      r={{
        limiteDiferencaCustoLiquidoPercentual: regra.limiteDiferencaCustoLiquidoPercentual ?? null,
        limiteImpactoAnual: regra.limiteImpactoAnual ?? null,
        criticidadesQueExigemNegociacao: regra.criticidadesQueExigemNegociacao ?? [],
      }}
    />
  );
}
