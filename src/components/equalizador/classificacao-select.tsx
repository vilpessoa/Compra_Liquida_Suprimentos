"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { apiGet, mensagemDeErro } from "@/components/shared/api";
import type { ClassificacaoTributaria, ClassificacoesResponse } from "@/components/shared/api-types";
import { NativeSelect } from "@/components/shared/native-select";
import { Recolhivel } from "@/components/shared/recolhivel";
import { Chip, Painel } from "@/components/shared/tone";
import { percentual } from "@/components/shared/format";

type Estado =
  | { s: "ocioso" }
  | { s: "carregando" }
  | { s: "ok"; opcoes: ClassificacaoTributaria[] }
  | { s: "indeterminado"; codigo: string; mensagem: string; acao?: string }
  | { s: "erro"; mensagem: string };

/**
 * cClassTrib oficiais vinculadas ao NCM/NBS na data (/api/referencia/classificacoes).
 * Pré-seleciona somente se houver exatamente uma opção. INDETERMINADO bloqueia o item.
 */
export function ClassificacaoSelect({
  id,
  codigo,
  data,
  valor,
  onChange,
  onBloqueio,
  invalido,
}: {
  id: string;
  codigo: string | null;
  data: string;
  valor: string;
  onChange: (c: ClassificacaoTributaria | null) => void;
  onBloqueio: (b: boolean) => void;
  invalido?: boolean;
}) {
  const [est, setEst] = useState<Estado>({ s: "ocioso" });

  useEffect(() => {
    if (!codigo || !data) {
      setEst({ s: "ocioso" });
      onBloqueio(false);
      return;
    }
    const ac = new AbortController();
    setEst({ s: "carregando" });
    apiGet<ClassificacoesResponse>(`/api/referencia/classificacoes?codigo=${encodeURIComponent(codigo)}&data=${data}`, ac.signal)
      .then((r) => {
        if (r.status === "INDETERMINADO") {
          setEst({ s: "indeterminado", codigo: r.codigo, mensagem: r.mensagem, acao: r.acao });
          onBloqueio(true);
          onChange(null);
          return;
        }
        setEst({ s: "ok", opcoes: r.classificacoes });
        onBloqueio(false);
        if (valor && !r.classificacoes.some((c) => c.cClassTrib === valor)) onChange(null);
        else if (!valor && r.classificacoes.length === 1) onChange(r.classificacoes[0]);
        else if (valor) {
          const c = r.classificacoes.find((x) => x.cClassTrib === valor);
          if (c) onChange(c); // reidrata flags (ex.: exigência de tributação regular)
        }
      })
      .catch((e: unknown) => {
        if (ac.signal.aborted) return;
        setEst({ s: "erro", mensagem: mensagemDeErro(e) });
        onBloqueio(true);
        onChange(null);
      });
    return () => ac.abort();
    // `valor`, onChange e onBloqueio são deliberadamente omitidos: a consulta depende apenas de código e data.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [codigo, data]);

  if (!codigo) {
    return <p className="text-xs text-muted-foreground">Escolha o NCM/NBS para listar as classificações tributárias oficiais.</p>;
  }
  if (est.s === "carregando" || est.s === "ocioso") {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="size-4 animate-spin" aria-hidden /> Consultando classificações oficiais…
      </p>
    );
  }
  if (est.s === "indeterminado") {
    return (
      <Painel tone="warn" role="alert" titulo={`INDETERMINADO — item bloqueado (${est.codigo})`}>
        <p>{est.mensagem}</p>
        {est.acao ? <p className="font-medium">Ação: {est.acao}</p> : null}
      </Painel>
    );
  }
  if (est.s === "erro") {
    return (
      <Painel tone="danger" role="alert" titulo="Não foi possível consultar as classificações">
        <p>{est.mensagem}</p>
      </Painel>
    );
  }
  const sel = est.opcoes.find((o) => o.cClassTrib === valor);
  return (
    <div className="space-y-2">
      <NativeSelect
        id={id}
        value={valor}
        aria-invalid={invalido ? true : undefined}
        onChange={(e) => onChange(est.opcoes.find((o) => o.cClassTrib === e.target.value) ?? null)}
      >
        <option value="">Selecione a cClassTrib…</option>
        {est.opcoes.map((o) => (
          <option key={o.cClassTrib} value={o.cClassTrib}>
            {o.cClassTrib} · CST {o.cst} · {o.descricao}
          </option>
        ))}
      </NativeSelect>
      {est.opcoes.length === 1 ? <p className="text-xs text-muted-foreground">Única opção oficial para este NCM/NBS na data: selecionada automaticamente.</p> : null}
      {sel ? (
        <Recolhivel titulo="Ver detalhes da classificação" resumo={`CST ${sel.cst} · cClassTrib ${sel.cClassTrib}`} className="border-t-0">
          <DetalheClassificacao c={sel} />
        </Recolhivel>
      ) : null}
    </div>
  );
}

export function DetalheClassificacao({ c }: { c: ClassificacaoTributaria }) {
  const f = c.flagsCredito;
  const reducoes = [
    ["CBS", c.percentuaisReducao.cbs],
    ["IBS UF", c.percentuaisReducao.ibsUf],
    ["IBS Mun", c.percentuaisReducao.ibsMun],
  ] as const;
  return (
    <div className="space-y-1.5 rounded-sm border border-border bg-muted/50 p-3 text-xs leading-snug" data-testid="detalhe-classificacao">
      <p className="[overflow-wrap:anywhere]">
        <span className="font-semibold">CST {c.cst}</span> · cClassTrib {c.cClassTrib} — {c.descricao}
      </p>
      <p>
        Tipo de alíquota: <strong>{c.tipoAliquota ?? "não informado"}</strong>
      </p>
      <p>
        Reduções vigentes:{" "}
        {reducoes.map(([n, v]) => (
          <span key={n} className="mr-2 whitespace-nowrap">
            {n} {v === null ? "sem registro" : percentual(v)}
          </span>
        ))}
      </p>
      <div className="flex flex-wrap gap-1">
        <Chip tone={f.apropriacaoCreditoAdquirenteCbs ? "ok" : "neutral"}>Crédito CBS {f.apropriacaoCreditoAdquirenteCbs ? "sim" : "não"}</Chip>
        <Chip tone={f.apropriacaoCreditoAdquirenteIbs ? "ok" : "neutral"}>Crédito IBS {f.apropriacaoCreditoAdquirenteIbs ? "sim" : "não"}</Chip>
        {f.creditoPresumidoAdquirente ? <Chip tone="warn">Crédito presumido do adquirente</Chip> : null}
        {f.creditoPresumidoFornecedor ? <Chip tone="info">Crédito presumido do fornecedor</Chip> : null}
        {f.creditoOperacaoAntecedente ? <Chip tone="info">Operação antecedente: {f.creditoOperacaoAntecedente}</Chip> : null}
        {c.exigeGrupoTributacaoRegular ? <Chip tone="warn">Exige grupo de tributação regular</Chip> : null}
        {!c.calculoImplementado ? <Chip tone="warn">Cálculo não implementado no motor oficial</Chip> : null}
      </div>
    </div>
  );
}
