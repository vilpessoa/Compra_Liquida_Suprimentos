"use client";

import { useState } from "react";
import { Copy, Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/shared/field";
import { mascaraCnpj } from "@/components/shared/format";
import { NativeSelect } from "@/components/shared/native-select";
import { Painel } from "@/components/shared/tone";
import type { Uf } from "@/components/shared/api-types";
import { itemPreenchido, itemVazio, type Erros, type ItemForm, type PropostaForm, type RegimeForm } from "./estado";
import { AnaliseFornecedorForm } from "./analise-form";
import { ItemEditor } from "./item-editor";

export function PropostaCard({
  indice,
  proposta,
  ufs,
  erros,
  data,
  podeRemover,
  podeReplicar,
  onChange,
  onRemover,
  onReplicarDaPrimeira,
}: {
  indice: number;
  proposta: PropostaForm;
  ufs: Uf[];
  erros: Erros;
  data: string;
  podeRemover: boolean;
  podeReplicar: boolean;
  onChange: (fn: (p: PropostaForm) => PropostaForm) => void;
  onRemover: () => void;
  onReplicarDaPrimeira: () => void;
}) {
  const id = `p${indice}`;
  const e = (campo: string) => erros[`${id}.${campo}`] ?? null;
  const set = <K extends keyof PropostaForm>(k: K, v: PropostaForm[K]) => onChange((p) => ({ ...p, [k]: v }));
  const [bloqueios, setBloqueios] = useState<Record<string, boolean>>({});
  const [confirmando, setConfirmando] = useState(false);
  const simples = proposta.regime === "SIMPLES_NACIONAL";

  function atualizarItem(ii: number, fn: (i: ItemForm) => ItemForm) {
    onChange((p) => ({ ...p, itens: p.itens.map((x, k) => (k === ii ? fn(x) : x)) }));
  }

  return (
    <Card className="min-w-0" data-testid={`proposta-${indice + 1}`}>
      <CardHeader className="flex-row items-center justify-between gap-2">
        <CardTitle className="text-base font-semibold text-navy">Proposta {indice + 1}</CardTitle>
        {podeRemover ? (
          <Button type="button" variant="ghost" size="sm" onClick={onRemover} aria-label={`Remover proposta ${indice + 1}`}>
            <Trash2 aria-hidden /> Remover
          </Button>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-4">
        <Field id={`${id}-forn`} label="Fornecedor" required error={e("fornecedor")}>
          <Input id={`${id}-forn`} autoComplete="off" value={proposta.fornecedor} aria-invalid={e("fornecedor") ? true : undefined} onChange={(ev) => set("fornecedor", ev.target.value)} />
        </Field>
        <Field id={`${id}-cnpj`} label="CNPJ do fornecedor (opcional)" error={e("cnpj")}>
          <Input id={`${id}-cnpj`} inputMode="numeric" autoComplete="off" placeholder="00.000.000/0000-00" value={proposta.cnpj} aria-invalid={e("cnpj") ? true : undefined} onChange={(ev) => set("cnpj", mascaraCnpj(ev.target.value))} />
        </Field>
        <div className="grid grid-cols-[6.5rem_1fr] gap-3">
          <Field id={`${id}-uf`} label="UF" required error={e("uf")}>
            <NativeSelect id={`${id}-uf`} value={proposta.uf} aria-invalid={e("uf") ? true : undefined} onChange={(ev) => set("uf", ev.target.value)}>
              <option value="">—</option>
              {ufs.map((u) => (
                <option key={u.sigla} value={u.sigla}>
                  {u.sigla}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field id={`${id}-reg`} label="Regime do fornecedor" required error={e("regime")}>
            <NativeSelect id={`${id}-reg`} value={proposta.regime} aria-invalid={e("regime") ? true : undefined} onChange={(ev) => set("regime", ev.target.value as RegimeForm)}>
              <option value="">Selecione…</option>
              <option value="REGULAR">Regime regular de CBS/IBS</option>
              <option value="SIMPLES_NACIONAL">Simples Nacional</option>
            </NativeSelect>
          </Field>
        </div>

        {simples ? (
          <fieldset className="space-y-3 rounded-lg border border-warning-border bg-warning-soft/60 p-3">
            <legend className="px-1 text-sm font-semibold">Alíquotas efetivas declaradas pelo fornecedor</legend>
            <p className="text-xs leading-snug">
              Obrigatórias para a proposta entrar no ranking (ADR-005). Sem elas o crédito é “não determinável — solicitar ao fornecedor” e a proposta fica
              INDETERMINADA, fora do ranking.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Field id={`${id}-efcbs`} label="CBS efetiva (%)" error={e("ef.cbs")}>
                <Input id={`${id}-efcbs`} inputMode="decimal" value={proposta.ef.cbs} aria-invalid={e("ef.cbs") ? true : undefined} onChange={(ev) => set("ef", { ...proposta.ef, cbs: ev.target.value })} />
              </Field>
              <Field id={`${id}-efibs`} label="IBS efetivo (%)" error={e("ef.ibs")}>
                <Input id={`${id}-efibs`} inputMode="decimal" value={proposta.ef.ibs} aria-invalid={e("ef.ibs") ? true : undefined} onChange={(ev) => set("ef", { ...proposta.ef, ibs: ev.target.value })} />
              </Field>
            </div>
            <Field id={`${id}-efref`} label="Referência da declaração" hint="Ex.: PGDAS-D do mês, número do recibo ou documento do fornecedor." error={e("ef.referencia")}>
              <Input id={`${id}-efref`} autoComplete="off" value={proposta.ef.referencia} aria-invalid={e("ef.referencia") ? true : undefined} onChange={(ev) => set("ef", { ...proposta.ef, referencia: ev.target.value })} />
            </Field>
          </fieldset>
        ) : null}

        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">Itens</h3>
            {podeReplicar ? (
              confirmando ? (
                <span className="flex flex-wrap items-center gap-2 text-xs" role="group" aria-label="Confirmar substituição dos itens">
                  Substituir os itens desta proposta?
                  <Button type="button" size="sm" onClick={() => { onReplicarDaPrimeira(); setConfirmando(false); }}>
                    Substituir
                  </Button>
                  <Button type="button" size="sm" variant="outline" onClick={() => setConfirmando(false)}>
                    Cancelar
                  </Button>
                </span>
              ) : (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => (proposta.itens.some(itemPreenchido) ? setConfirmando(true) : onReplicarDaPrimeira())}
                >
                  <Copy aria-hidden /> Copiar itens da proposta 1
                </Button>
              )
            ) : null}
          </div>
          {podeReplicar ? (
            <p className="text-xs text-muted-foreground">Copia NCM/NBS, descrição, quantidade e unidade (nunca o preço) para garantir comparabilidade.</p>
          ) : null}
          {proposta.itens.map((it, ii) => (
            <ItemEditor
              key={it.key}
              idBase={`${id}-i${ii}`}
              numero={ii + 1}
              item={it}
              erros={erros}
              prefixoErro={`${id}.i${ii}`}
              data={data}
              regimeFornecedor={proposta.regime}
              podeRemover={proposta.itens.length > 1}
              onChange={(fn) => atualizarItem(ii, fn)}
              onRemover={() => onChange((p) => ({ ...p, itens: p.itens.filter((_, k) => k !== ii) }))}
              bloqueado={!!bloqueios[it.key]}
              onBloqueio={(b) => setBloqueios((m) => (m[it.key] === b ? m : { ...m, [it.key]: b }))}
            />
          ))}
          {proposta.itens.some((it) => bloqueios[it.key]) ? (
            <Painel tone="warn" titulo="Há item bloqueado nesta proposta">
              <p>Itens INDETERMINADOS na base oficial não podem ser calculados: troque o NCM/NBS ou remova o item.</p>
            </Painel>
          ) : null}
          <Button type="button" variant="outline" size="sm" onClick={() => onChange((p) => ({ ...p, itens: [...p.itens, itemVazio()] }))}>
            <Plus aria-hidden /> Adicionar item
          </Button>
        </div>

        <AnaliseFornecedorForm id={id} proposta={proposta} erros={erros} prefixoErro={id} onChange={(fn) => onChange((p) => ({ ...p, analise: fn(p.analise) }))} />
      </CardContent>
    </Card>
  );
}
