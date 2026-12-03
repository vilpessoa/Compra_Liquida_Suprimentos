"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Calculator, FileText, Loader2, Plus } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import type { DecisaoComprador } from "@/lib/procurement/tipos";
import { ApiError, apiGet, apiPostJson, mensagemDeErro } from "@/components/shared/api";
import type { UfsResponse, Uf } from "@/components/shared/api-types";
import type { ErrosAliquotas } from "@/components/shared/aliquotas-nominais";
import { dataHoraBr } from "@/components/shared/format";
import { Etapa, Progresso } from "@/components/shared/etapa";
import { rolarPara } from "@/components/shared/motion";
import { PageTitle } from "@/components/shared/page-title";
import { Recolhivel } from "@/components/shared/recolhivel";
import { gravarSessao, lerSessao } from "@/components/shared/session";
import { Painel } from "@/components/shared/tone";
import { cn } from "@/lib/utils";
import { CompraFormBloco } from "./compra-form";
import { RegraClassificacaoForm } from "./analise-form";
import { AnaliseFornecedor } from "./analise-fornecedor";
import type { ErroDecisao } from "./decisao-comprador";
import {
  CHAVE_SESSAO,
  MAX_PROPOSTAS,
  assinaturaForm,
  caminhoParaChave,
  formInicial,
  itemVazio,
  normalizarForm,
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
import { DetalheItens, RankingCard, ResumoCompra, StatusProposta, TabelaComparativa, temPendencia } from "./resultado";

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
  const [decidindo, setDecidindo] = useState<number | null>(null);
  const [errosDecisao, setErrosDecisao] = useState<Record<number, ErroDecisao | null>>({});
  const areaResultado = useRef<HTMLDivElement>(null);

  // Restaura a sessão (sessionStorage) depois da hidratação.
  useEffect(() => {
    const s = lerSessao<SessaoEqualizador>(CHAVE_SESSAO);
    if (s?.form && Array.isArray(s.form.propostas) && s.form.propostas.length > 0) {
      const f = normalizarForm(s.form);
      setForm(f);
      setResultado(s.resultado ?? null);
      setInstantaneo(s.resultado ? assinaturaForm(f) : null);
    }
    setHidratado(true);
  }, []);

  const ultimo = useRef<SessaoEqualizador | null>(null);
  useEffect(() => {
    if (!hidratado) return;
    ultimo.current = { form, resultado };
    const t = setTimeout(() => {
      gravarSessao(CHAVE_SESSAO, ultimo.current);
      ultimo.current = null;
    }, 250);
    return () => clearTimeout(t);
  }, [form, resultado, hidratado]);

  // Ao sair da página (ex.: abrir o Parecer logo após um cálculo ou decisão), grava o que ainda estava pendente no debounce.
  useEffect(
    () => () => {
      if (ultimo.current) gravarSessao(CHAVE_SESSAO, ultimo.current);
    },
    [],
  );

  useEffect(() => {
    const ac = new AbortController();
    apiGet<UfsResponse>("/api/referencia/ufs", ac.signal)
      .then((r) => setUfs(r.ufs))
      .catch((e: unknown) => {
        if (!ac.signal.aborted) setErroUfs(`Não foi possível carregar as UFs: ${mensagemDeErro(e)}`);
      });
    return () => ac.abort();
  }, []);

  const desatualizado = useMemo(() => resultado !== null && instantaneo !== null && instantaneo !== assinaturaForm(form), [resultado, instantaneo, form]);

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
      requestAnimationFrame(() => rolarPara(document.querySelector('[role="alert"][id$="-erro"]'), "center"));
      return;
    }
    setCalculando(true);
    try {
      const resposta = await apiPostJson<NonNullable<SessaoEqualizador["resultado"]>["resposta"]>("/api/equalizar", v.entrada);
      setResultado({ entrada: v.entrada, resposta, emitidoEm: new Date().toISOString() });
      setInstantaneo(assinaturaForm(form));
      requestAnimationFrame(() => rolarPara(areaResultado.current, "start"));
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

  /** Registra (ou remove) a decisão do comprador e reenvia o MESMO cálculo exibido, agora com decisaoComprador/justificativaDecisao. */
  async function decidir(indice: number, decisao: "" | DecisaoComprador, justificativa: string) {
    if (!resultado) return;
    setErrosDecisao((m) => ({ ...m, [indice]: null }));
    setDecidindo(indice);
    const entrada = {
      ...resultado.entrada,
      propostas: resultado.entrada.propostas.map((p, k) => {
        if (k !== indice) return p;
        const { decisaoComprador: _d, justificativaDecisao: _j, ...resto } = p;
        void _d;
        void _j;
        return decisao === "" ? resto : { ...resto, decisaoComprador: decisao, ...(justificativa.trim() !== "" ? { justificativaDecisao: justificativa.trim() } : {}) };
      }),
    };
    try {
      const resposta = await apiPostJson<NonNullable<SessaoEqualizador["resultado"]>["resposta"]>("/api/equalizar", entrada);
      setResultado({ entrada, resposta, emitidoEm: new Date().toISOString() });
      setForm((f) =>
        f.propostas.length !== entrada.propostas.length
          ? f
          : { ...f, propostas: f.propostas.map((p, k) => (k === indice ? { ...p, analise: { ...p.analise, decisao, justificativa } } : p)) },
      );
    } catch (e) {
      if (e instanceof ApiError) {
        const naJustificativa = e.codigo === "JUSTIFICATIVA_DECISAO_OBRIGATORIA" || /justificativaDecisao/.test(e.campo ?? "") || (e.detalhes ?? []).some((d) => /justificativaDecisao/.test(d.campo));
        const msg = e.detalhes?.find((d) => /justificativaDecisao/.test(d.campo))?.mensagem ?? e.message;
        setErrosDecisao((m) => ({ ...m, [indice]: naJustificativa ? { justificativa: `${e.codigo ? `${e.codigo}: ` : ""}${msg}` } : { geral: `${e.codigo ? `${e.codigo}: ` : ""}${e.message}` } }));
      } else setErrosDecisao((m) => ({ ...m, [indice]: { geral: mensagemDeErro(e) } }));
    } finally {
      setDecidindo(null);
    }
  }

  /** Preenche (editável) o preço renegociado do híbrido de cada item; não calcula nada: o recálculo é do motor oficial. */
  function preencherPrecos(indice: number, precos: string[]) {
    alterarForm((f) => {
      const alvo = f.propostas[indice];
      if (!alvo || alvo.itens.length !== precos.length) return f;
      const map: Record<string, string> = {};
      alvo.itens.forEach((it, k) => (map[it.key] = precos[k].replace(".", ",")));
      return { ...f, propostas: f.propostas.map((p, k) => (k === indice ? { ...p, analise: { ...p.analise, simularHibrido: true, precosHibrido: map } } : p)) };
    });
  }

  const n = form.propostas.length;
  const c = form.compra;
  const compraCompleta = c.data !== "" && c.regime !== "" && c.uf !== "" && c.municipio !== "";
  const etapa = resultado && !desatualizado ? 3 : compraCompleta ? 2 : 1;
  const comPendencia = resultado ? resultado.resposta.propostas.filter(temPendencia) : [];

  return (
    <div>
      <PageTitle titulo="Equalizador de propostas">
        Compare até 3 propostas pelo custo líquido real: valor da operação mais CBS/IBS/IS, menos o crédito recuperável. Os valores vêm do motor oficial da Receita Federal; o
        portal não calcula tributos nem preenche nada por você.
      </PageTitle>

      <Progresso
        etapas={[
          { id: "etapa-compra", rotulo: "Dados da compra" },
          { id: "etapa-propostas", rotulo: "Propostas" },
          { id: "etapa-resultado", rotulo: "Resultado" },
        ]}
        atual={etapa}
      />

      <div className="space-y-14 md:space-y-20">
        <Etapa n={1} id="etapa-compra" titulo="Dados da compra" descricao="Quando, quem compra e para onde vai: o destino define o local de incidência do IBS." atual={etapa === 1}>
          <CompraFormBloco form={form} ufs={ufs} erroUfs={erroUfs} erros={erros} errosAliquotas={errosAliquotas} onChange={(fn) => alterarForm((f) => ({ ...f, compra: fn(f.compra) }))} />
        </Etapa>

        <Etapa
          n={2}
          id="etapa-propostas"
          titulo="Propostas"
          descricao="Informe fornecedor, regime e itens de cada proposta. Itens equivalentes (mesmo NCM/NBS, quantidade e unidade) são o que torna a comparação possível."
          atual={etapa === 2}
          acao={<ImportarProposta data={form.compra.data} numPropostas={n} ufs={ufs} onAplicar={aplicarImportacao} />}
        >
          <div className={cn("grid items-start gap-5", COLUNAS[n])}>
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

          <RegraClassificacaoForm regra={form.regra} erros={erros} onChange={(fn) => alterarForm((f) => ({ ...f, regra: fn(f.regra) }))} />

          <div className="space-y-3 border-t border-border pt-6">
            {erroGeral ? (
              <Painel tone="danger" role="alert" titulo="Não foi possível calcular">
                <p data-testid="erro-geral">{erroGeral}</p>
              </Painel>
            ) : null}
            <Button type="button" size="lg" className="w-full sm:w-auto sm:min-w-72" onClick={calcular} disabled={calculando} data-testid="calcular">
              {calculando ? <Loader2 className="animate-spin" aria-hidden /> : <Calculator aria-hidden />}
              {calculando ? "Calculando…" : "Calcular e equalizar propostas"}
            </Button>
          </div>
        </Etapa>

        {resultado ? (
          <Etapa
            n={3}
            id="etapa-resultado"
            titulo="Resultado"
            atual={etapa === 3}
            acao={
              <Link href="/equalizador/parecer" className={cn(buttonVariants({ variant: "outline" }))} data-press data-testid="exportar-parecer">
                <FileText aria-hidden /> Exportar Parecer de Cotação
              </Link>
            }
          >
            <div ref={areaResultado} className="scroll-mt-6 space-y-8" data-testid="resultado">
              {desatualizado ? (
                <Painel tone="warn" role="status" titulo="Resultado desatualizado">
                  <p>Os dados da tela foram alterados depois deste cálculo. Calcule novamente antes de usar o resultado ou o parecer.</p>
                </Painel>
              ) : null}
              <RankingCard ranking={resultado.resposta.ranking} propostas={resultado.resposta.propostas} />
              <TabelaComparativa propostas={resultado.resposta.propostas} ranking={resultado.resposta.ranking} />
              {comPendencia.length > 0 ? (
                <section aria-labelledby="atencao-titulo" className="space-y-3">
                  <h3 id="atencao-titulo">Pontos de atenção</h3>
                  <div className="grid gap-4 lg:grid-cols-2 xl:grid-cols-3">
                    {comPendencia.map((p) => (
                      <StatusProposta key={p.indice} p={p} />
                    ))}
                  </div>
                </section>
              ) : null}
              <div className="space-y-0 border-b border-border">
                <Recolhivel titulo="Análise de fornecedores" resumo="Crédito por regime, Simples híbrido, impacto anual, situação fiscal e decisão do comprador" testId="analise-fornecedores">
                  <div className="space-y-8">
                    {resultado.resposta.propostas.map((p) => (
                      <AnaliseFornecedor
                        key={p.indice}
                        p={p}
                        unitarios={resultado.entrada.propostas[p.indice]?.itens.map((it) => it.valorOperacao)}
                        onPreencherPrecos={(precos) => preencherPrecos(p.indice, precos)}
                        onDecidir={(d, j) => decidir(p.indice, d, j)}
                        enviando={decidindo === p.indice}
                        erro={errosDecisao[p.indice] ?? null}
                      />
                    ))}
                  </div>
                </Recolhivel>
                <Recolhivel titulo="Ver cálculo por item" resumo="Memória de cálculo oficial, flags de crédito e fundamentação legal" testId="detalhe-itens">
                  <div className="space-y-6">
                    {resultado.resposta.propostas.map((p) => (
                      <DetalheItens key={p.indice} proposta={p} />
                    ))}
                  </div>
                </Recolhivel>
                <Recolhivel titulo="Dados da compra desta simulação" resumo={`Emitido em ${dataHoraBr(resultado.emitidoEm)}`}>
                  <ResumoCompra
                    dataFatoGerador={resultado.resposta.dataFatoGerador}
                    regime={resultado.resposta.compradorRegime}
                    uf={resultado.resposta.compradorUf}
                    municipio={resultado.resposta.compradorMunicipioNome}
                    uso={resultado.resposta.finalidadeUsoConsumoPessoal}
                  />
                </Recolhivel>
              </div>
            </div>
          </Etapa>
        ) : null}
      </div>
    </div>
  );
}
