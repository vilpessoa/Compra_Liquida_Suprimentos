"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Calculator, FileText, Loader2, Plus } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { ApiError, apiGet, apiPostJson, mensagemDeErro } from "@/components/shared/api";
import type { UfsResponse, Uf } from "@/components/shared/api-types";
import type { ErrosAliquotas } from "@/components/shared/aliquotas-nominais";
import { dataHoraBr } from "@/components/shared/format";
import { PageTitle } from "@/components/shared/page-title";
import { gravarSessao, lerSessao } from "@/components/shared/session";
import { Painel } from "@/components/shared/tone";
import { cn } from "@/lib/utils";
import { CompraFormBloco } from "./compra-form";
import {
  CHAVE_SESSAO,
  MAX_PROPOSTAS,
  caminhoParaChave,
  formInicial,
  itemVazio,
  propostaVazia,
  validarForm,
  type EqualizadorForm,
  type Erros,
  type ItemForm,
  type PropostaForm,
  type SessaoEqualizador,
} from "./estado";
import { ImportarProposta, type DadosImportados } from "./importar-proposta";
import { PropostaCard } from "./proposta-card";
import { DetalheItens, RankingCard, ResumoCompra, StatusProposta, TabelaComparativa } from "./resultado";

const COLUNAS: Record<number, string> = { 1: "", 2: "lg:grid-cols-2", 3: "lg:grid-cols-2 xl:grid-cols-3" };

function aplicarNoItem(it: ItemForm, p: DadosImportados["itens"][number]): ItemForm {
  const novo = { ...it };
  if (p.descricao !== undefined) novo.descricao = p.descricao;
  if (p.quantidade !== undefined) novo.quantidade = p.quantidade;
  if (p.unidade !== undefined) novo.unidade = p.unidade;
  if (p.valorUnitario !== undefined) novo.valorUnitario = p.valorUnitario;
  if (p.ncmNbs) {
    novo.ncmNbs = p.ncmNbs;
    novo.cClassTrib = "";
    novo.cst = "";
    novo.exigeTribRegular = false;
  }
  return novo;
}

export function EqualizadorPage() {
  const [form, setForm] = useState<EqualizadorForm>(formInicial);
  const [hidratado, setHidratado] = useState(false);
  const [ufs, setUfs] = useState<Uf[]>([]);
  const [erroUfs, setErroUfs] = useState<string | null>(null);
  const [erros, setErros] = useState<Erros>({});
  const [errosAliquotas, setErrosAliquotas] = useState<ErrosAliquotas>({});
  const [erroGeral, setErroGeral] = useState<string | null>(null);
  const [calculando, setCalculando] = useState(false);
  const [resultado, setResultado] = useState<SessaoEqualizador["resultado"]>(null);
  const [instantaneo, setInstantaneo] = useState<string | null>(null);
  const areaResultado = useRef<HTMLDivElement>(null);

  // Restaura a sessão (sessionStorage) depois da hidratação.
  useEffect(() => {
    const s = lerSessao<SessaoEqualizador>(CHAVE_SESSAO);
    if (s?.form && Array.isArray(s.form.propostas) && s.form.propostas.length > 0) {
      setForm(s.form);
      setResultado(s.resultado ?? null);
      setInstantaneo(s.resultado ? JSON.stringify(s.form) : null);
    }
    setHidratado(true);
  }, []);

  useEffect(() => {
    if (!hidratado) return;
    const t = setTimeout(() => gravarSessao(CHAVE_SESSAO, { form, resultado } satisfies SessaoEqualizador), 250);
    return () => clearTimeout(t);
  }, [form, resultado, hidratado]);

  useEffect(() => {
    const ac = new AbortController();
    apiGet<UfsResponse>("/api/referencia/ufs", ac.signal)
      .then((r) => setUfs(r.ufs))
      .catch((e: unknown) => {
        if (!ac.signal.aborted) setErroUfs(`Não foi possível carregar as UFs: ${mensagemDeErro(e)}`);
      });
    return () => ac.abort();
  }, []);

  const desatualizado = useMemo(() => resultado !== null && instantaneo !== null && instantaneo !== JSON.stringify(form), [resultado, instantaneo, form]);

  const alterarForm = useCallback((fn: (f: EqualizadorForm) => EqualizadorForm) => setForm(fn), []);

  const atualizarProposta = (i: number, fn: (p: PropostaForm) => PropostaForm) =>
    alterarForm((f) => ({ ...f, propostas: f.propostas.map((p, k) => (k === i ? fn(p) : p)) }));

  function aplicarImportacao(indice: number, d: DadosImportados) {
    atualizarProposta(indice, (p) => {
      const n: PropostaForm = { ...p, itens: [...p.itens] };
      if (d.fornecedor !== undefined) n.fornecedor = d.fornecedor;
      if (d.cnpj !== undefined) n.cnpj = d.cnpj;
      if (d.uf !== undefined) n.uf = d.uf;
      if (d.regime !== undefined) n.regime = d.regime;
      d.itens.forEach((patch, k) => {
        if (Object.keys(patch).length === 0) return;
        while (n.itens.length <= k) n.itens.push(itemVazio());
        n.itens[k] = aplicarNoItem(n.itens[k], patch);
      });
      return n;
    });
  }

  function replicarDaPrimeira(destino: number) {
    alterarForm((f) => {
      const origem = f.propostas[0];
      const itens = origem.itens.map((it) => ({
        ...itemVazio(),
        ncmNbs: it.ncmNbs,
        descricao: it.descricao,
        quantidade: it.quantidade,
        unidade: it.unidade,
      }));
      return { ...f, propostas: f.propostas.map((p, k) => (k === destino ? { ...p, itens } : p)) };
    });
  }

  async function calcular() {
    setErroGeral(null);
    const v = validarForm(form);
    setErros(v.erros);
    setErrosAliquotas(v.errosAliquotas);
    if (!v.entrada) {
      const n = Object.keys(v.erros).length + Object.keys(v.errosAliquotas).length;
      setErroGeral(`Corrija ${n} campo(s) destacado(s) antes de calcular.`);
      requestAnimationFrame(() => document.querySelector('[role="alert"][id$="-erro"]')?.scrollIntoView({ block: "center", behavior: "smooth" }));
      return;
    }
    setCalculando(true);
    try {
      const resposta = await apiPostJson<NonNullable<SessaoEqualizador["resultado"]>["resposta"]>("/api/equalizar", v.entrada);
      setResultado({ entrada: v.entrada, resposta, emitidoEm: new Date().toISOString() });
      setInstantaneo(JSON.stringify(form));
      requestAnimationFrame(() => areaResultado.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
    } catch (e) {
      const novos: Erros = {};
      const aliq: ErrosAliquotas = {};
      const marcar = (campo: string, msg: string) => {
        const chave = caminhoParaChave(campo);
        if (!chave) return;
        if (chave.startsWith("aliq.")) (aliq as Record<string, string>)[chave.slice(5)] = msg;
        else novos[chave] = msg;
      };
      if (e instanceof ApiError) {
        if (e.detalhes) e.detalhes.forEach((d) => marcar(d.campo, d.mensagem));
        else if (e.campo) marcar(e.campo, e.message);
        setErroGeral(`${e.codigo ? `${e.codigo}: ` : ""}${e.message}${e.campo ? ` (campo: ${e.campo})` : ""}`);
      } else setErroGeral(mensagemDeErro(e));
      setErros(novos);
      setErrosAliquotas(aliq);
    } finally {
      setCalculando(false);
    }
  }

  const n = form.propostas.length;

  return (
    <div className="space-y-6">
      <PageTitle titulo="Equalizador de Propostas">
        Compare até 3 propostas pelo Custo Líquido Real: valor da operação mais CBS/IBS/IS, menos o Crédito Recuperável. Os valores vêm do motor oficial da Receita
        Federal; o portal não calcula tributos e não preenche nada por você.
      </PageTitle>

      <CompraFormBloco form={form} ufs={ufs} erroUfs={erroUfs} erros={erros} errosAliquotas={errosAliquotas} onChange={(fn) => alterarForm((f) => ({ ...f, compra: fn(f.compra) }))} />

      <ImportarProposta data={form.compra.data} numPropostas={n} ufs={ufs} onAplicar={aplicarImportacao} />

      <section aria-labelledby="propostas-titulo" className="space-y-3">
        <h2 id="propostas-titulo" className="text-lg font-semibold text-navy">
          Propostas
        </h2>
        <div className={cn("grid items-start gap-4", COLUNAS[n])}>
          {form.propostas.map((p, i) => (
            <PropostaCard
              key={p.key}
              indice={i}
              proposta={p}
              ufs={ufs}
              erros={erros}
              data={form.compra.data}
              podeRemover={n > 1}
              podeReplicar={i > 0}
              onChange={(fn) => atualizarProposta(i, fn)}
              onRemover={() => alterarForm((f) => ({ ...f, propostas: f.propostas.filter((_, k) => k !== i) }))}
              onReplicarDaPrimeira={() => replicarDaPrimeira(i)}
            />
          ))}
        </div>
        {n < MAX_PROPOSTAS ? (
          <Button type="button" variant="outline" onClick={() => alterarForm((f) => ({ ...f, propostas: [...f.propostas, propostaVazia()] }))}>
            <Plus aria-hidden /> Adicionar proposta ({n}/{MAX_PROPOSTAS})
          </Button>
        ) : null}
      </section>

      <div className="space-y-3">
        {erroGeral ? (
          <Painel tone="danger" role="alert" titulo="Não foi possível calcular">
            <p data-testid="erro-geral">{erroGeral}</p>
          </Painel>
        ) : null}
        <Button type="button" size="lg" className="h-10 px-4 text-base" onClick={calcular} disabled={calculando} data-testid="calcular">
          {calculando ? <Loader2 className="animate-spin" aria-hidden /> : <Calculator aria-hidden />}
          {calculando ? "Calculando…" : "Calcular e equalizar propostas"}
        </Button>
      </div>

      {resultado ? (
        <section ref={areaResultado} aria-labelledby="resultado-titulo" className="scroll-mt-4 space-y-4" data-testid="resultado">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="resultado-titulo" className="text-lg font-semibold text-navy">
              Resultado
            </h2>
            <Link href="/equalizador/parecer" className={cn(buttonVariants({ variant: "default" }), "h-9")} data-testid="exportar-parecer">
              <FileText aria-hidden /> Exportar Parecer de Cotação
            </Link>
          </div>
          {desatualizado ? (
            <Painel tone="warn" role="status" titulo="Resultado desatualizado">
              <p>Os dados da tela foram alterados depois deste cálculo. Calcule novamente antes de usar o resultado ou o parecer.</p>
            </Painel>
          ) : null}
          <Card size="sm">
            <CardHeader>
              <CardTitle className="text-sm font-semibold">Dados da compra</CardTitle>
            </CardHeader>
            <CardContent>
              <ResumoCompra
                dataFatoGerador={resultado.resposta.dataFatoGerador}
                regime={resultado.resposta.compradorRegime}
                uf={resultado.resposta.compradorUf}
                municipio={resultado.resposta.compradorMunicipioNome}
                uso={resultado.resposta.finalidadeUsoConsumoPessoal}
              />
              <p className="mt-2 text-xs text-muted-foreground">Emitido em {dataHoraBr(resultado.emitidoEm)}</p>
            </CardContent>
          </Card>
          <RankingCard ranking={resultado.resposta.ranking} propostas={resultado.resposta.propostas} />
          <TabelaComparativa propostas={resultado.resposta.propostas} ranking={resultado.resposta.ranking} />
          <div className="grid gap-3 lg:grid-cols-2 xl:grid-cols-3">
            {resultado.resposta.propostas.map((p) => (
              <StatusProposta key={p.indice} p={p} />
            ))}
          </div>
          <Card>
            <CardHeader>
              <CardTitle className="text-base font-semibold text-navy">Detalhe por item</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              {resultado.resposta.propostas.map((p) => (
                <DetalheItens key={p.indice} proposta={p} />
              ))}
            </CardContent>
          </Card>
        </section>
      ) : null}
    </div>
  );
}
