"use client";

import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/shared/field";
import { Recolhivel } from "@/components/shared/recolhivel";
import { Painel } from "@/components/shared/tone";
import { ClassificacaoSelect } from "./classificacao-select";
import { NcmCombobox } from "./ncm-combobox";
import type { Erros, ItemForm, RegimeForm } from "./estado";
import type { ClassificacaoTributaria } from "@/components/shared/api-types";

export function ItemEditor({
  idBase,
  numero,
  item,
  erros,
  prefixoErro,
  data,
  regimeFornecedor,
  podeRemover,
  onChange,
  onRemover,
  bloqueado,
  onBloqueio,
}: {
  idBase: string;
  numero: number;
  item: ItemForm;
  erros: Erros;
  prefixoErro: string;
  data: string;
  regimeFornecedor: RegimeForm;
  podeRemover: boolean;
  onChange: (fn: (i: ItemForm) => ItemForm) => void;
  onRemover: () => void;
  bloqueado: boolean;
  onBloqueio: (b: boolean) => void;
}) {
  const e = (campo: string) => erros[`${prefixoErro}.${campo}`] ?? null;
  const set = <K extends keyof ItemForm>(k: K, v: ItemForm[K]) => onChange((i) => ({ ...i, [k]: v }));

  function escolheuClassificacao(c: ClassificacaoTributaria | null) {
    onChange((i) => ({
      ...i,
      cClassTrib: c?.cClassTrib ?? "",
      cst: c?.cst ?? "",
      exigeTribRegular: c?.exigeGrupoTributacaoRegular ?? false,
    }));
  }

  const erroIs = Object.keys(erros).some((k) => k.startsWith(`${prefixoErro}.is.`));

  return (
    <fieldset className="min-w-0 space-y-4 border-t border-border pt-4" data-testid={`item-${idBase}`}>
      <legend className="float-left mb-3 w-full text-sm font-semibold">Item {numero}</legend>
      <div className="clear-both space-y-4">
        <Field id={`${idBase}-ncm`} label="NCM ou NBS (busca na base oficial)" required error={e("ncmNbs")}>
          <NcmCombobox id={`${idBase}-ncm`} data={data} valor={item.ncmNbs} invalido={!!e("ncmNbs")} onChange={(v) => onChange((i) => ({ ...i, ncmNbs: v, cClassTrib: "", cst: "", exigeTribRegular: false }))} />
        </Field>

        <Field id={`${idBase}-cclass`} label="Classificação tributária (cClassTrib) — somente opções oficiais" required error={e("cClassTrib")}>
          <ClassificacaoSelect
            id={`${idBase}-cclass`}
            codigo={item.ncmNbs?.codigo ?? null}
            data={data}
            valor={item.cClassTrib}
            invalido={!!e("cClassTrib")}
            onChange={escolheuClassificacao}
            onBloqueio={onBloqueio}
          />
        </Field>

        {bloqueado ? null : (
          <>
            <Field id={`${idBase}-desc`} label="Descrição do item" required error={e("descricao")}>
              <Input id={`${idBase}-desc`} autoComplete="off" value={item.descricao} aria-invalid={e("descricao") ? true : undefined} onChange={(ev) => set("descricao", ev.target.value)} />
            </Field>
            <div className="grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-[1fr_1fr_1.4fr]">
              <Field id={`${idBase}-qtd`} label="Quantidade" required error={e("quantidade")}>
                <Input id={`${idBase}-qtd`} inputMode="decimal" autoComplete="off" value={item.quantidade} aria-invalid={e("quantidade") ? true : undefined} onChange={(ev) => set("quantidade", ev.target.value)} />
              </Field>
              <Field id={`${idBase}-un`} label="Unidade" required error={e("unidade")}>
                <Input id={`${idBase}-un`} autoComplete="off" placeholder="UN, CX, KG" value={item.unidade} aria-invalid={e("unidade") ? true : undefined} onChange={(ev) => set("unidade", ev.target.value)} />
              </Field>
              <Field
                id={`${idBase}-vu`}
                label="Valor unitário (sem CBS/IBS)"
                required
                hint="O portal não faz gross-up. Decimal com vírgula ou ponto."
                error={e("valorUnitario")}
                className="col-span-2 sm:col-span-1"
              >
                <Input id={`${idBase}-vu`} inputMode="decimal" autoComplete="off" className="num" value={item.valorUnitario} aria-invalid={e("valorUnitario") ? true : undefined} onChange={(ev) => set("valorUnitario", ev.target.value)} />
              </Field>
            </div>

            {item.exigeTribRegular ? (
              <div className="space-y-3 rounded-sm border border-warning-border border-l-[3px] border-l-warning bg-warning-soft p-3">
                <p className="text-xs font-medium">Esta classificação exige o grupo de tributação regular (tributo que seria devido sem o tratamento).</p>
                <div className="grid grid-cols-2 gap-4">
                  <Field id={`${idBase}-trcst`} label="CST (tributação regular)" required error={e("tribRegular.cst")}>
                    <Input id={`${idBase}-trcst`} inputMode="numeric" maxLength={3} value={item.tribRegular.cst} onChange={(ev) => set("tribRegular", { ...item.tribRegular, cst: ev.target.value })} />
                  </Field>
                  <Field id={`${idBase}-trcc`} label="cClassTrib (tributação regular)" required error={e("tribRegular.cClassTrib")}>
                    <Input id={`${idBase}-trcc`} inputMode="numeric" maxLength={6} value={item.tribRegular.cClassTrib} onChange={(ev) => set("tribRegular", { ...item.tribRegular, cClassTrib: ev.target.value })} />
                  </Field>
                </div>
              </div>
            ) : null}

            {regimeFornecedor === "SIMPLES_NACIONAL" ? (
              <Field
                id={`${idBase}-ativ`}
                label="Código de atividade do Simples Nacional (cAtivSN)"
                hint="Exigido pelo motor do Simples Nacional. Peça ao fornecedor; sem ele a proposta pode voltar INDETERMINADA."
                error={e("cAtivSN")}
              >
                <Input id={`${idBase}-ativ`} autoComplete="off" value={item.cAtivSN} onChange={(ev) => set("cAtivSN", ev.target.value)} />
              </Field>
            ) : null}

            <Recolhivel titulo="Imposto Seletivo (IS) neste item" resumo={item.temIS ? "IS informado" : "Opcional"} abrirSe={erroIs || item.temIS} className="border-t-0">
              <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                <input type="checkbox" className="size-[18px] accent-[var(--primary)]" checked={item.temIS} onChange={(ev) => set("temIS", ev.target.checked)} />
                Este item tem Imposto Seletivo (IS)
              </label>
              {item.temIS ? (
                <div className="space-y-4">
                  {regimeFornecedor === "SIMPLES_NACIONAL" ? (
                    <Painel tone="warn" titulo="IS em fornecedor do Simples Nacional">
                      <p>O motor oficial do Simples não calcula IS: o item voltará INDETERMINADO.</p>
                    </Painel>
                  ) : null}
                  <div className="grid grid-cols-2 gap-4">
                    <Field id={`${idBase}-iscst`} label="CST do IS" required error={e("is.cst")}>
                      <Input id={`${idBase}-iscst`} inputMode="numeric" maxLength={3} value={item.is.cst} onChange={(ev) => set("is", { ...item.is, cst: ev.target.value })} />
                    </Field>
                    <Field id={`${idBase}-iscc`} label="cClassTrib do IS" required error={e("is.cClassTribIS")}>
                      <Input id={`${idBase}-iscc`} inputMode="numeric" maxLength={6} value={item.is.cClassTribIS} onChange={(ev) => set("is", { ...item.is, cClassTribIS: ev.target.value })} />
                    </Field>
                  </div>
                  <Field id={`${idBase}-isbc`} label="Base de cálculo do IS" required hint="Informada por você (13v2)." error={e("is.baseCalculo")}>
                    <Input id={`${idBase}-isbc`} inputMode="decimal" value={item.is.baseCalculo} onChange={(ev) => set("is", { ...item.is, baseCalculo: ev.target.value })} />
                  </Field>
                  <div className="grid grid-cols-2 gap-4">
                    <Field id={`${idBase}-isq`} label="Quantidade (IS ad rem)" error={e("is.quantidade")}>
                      <Input id={`${idBase}-isq`} inputMode="decimal" value={item.is.quantidade} onChange={(ev) => set("is", { ...item.is, quantidade: ev.target.value })} />
                    </Field>
                    <Field id={`${idBase}-isu`} label="Unidade do IS" error={e("is.unidade")}>
                      <Input id={`${idBase}-isu`} value={item.is.unidade} onChange={(ev) => set("is", { ...item.is, unidade: ev.target.value })} />
                    </Field>
                  </div>
                  <Field id={`${idBase}-isi`} label="IS informado pelo fornecedor (opcional)" error={e("is.impostoInformado")}>
                    <Input id={`${idBase}-isi`} inputMode="decimal" value={item.is.impostoInformado} onChange={(ev) => set("is", { ...item.is, impostoInformado: ev.target.value })} />
                  </Field>
                </div>
              ) : null}
            </Recolhivel>
          </>
        )}
        {podeRemover ? (
          <div className="flex justify-end">
            <Button type="button" variant="ghost" size="sm" onClick={onRemover} aria-label={`Remover item ${numero}`}>
              <Trash2 aria-hidden /> Remover item {numero}
            </Button>
          </div>
        ) : null}
      </div>
    </fieldset>
  );
}
