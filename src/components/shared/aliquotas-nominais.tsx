"use client";

import { Input } from "@/components/ui/input";
import { Field } from "./field";
import { Painel } from "./tone";

export interface AliquotaForm {
  valor: string;
  citacao: string;
}
export interface AliquotasForm {
  cbs: AliquotaForm;
  ibsUf: AliquotaForm;
  ibsMun: AliquotaForm;
  isAdValorem: AliquotaForm;
  isAdRem: AliquotaForm;
}
export const ALIQUOTA_VAZIA: AliquotaForm = { valor: "", citacao: "" };
export const ALIQUOTAS_VAZIAS: AliquotasForm = {
  cbs: { ...ALIQUOTA_VAZIA },
  ibsUf: { ...ALIQUOTA_VAZIA },
  ibsMun: { ...ALIQUOTA_VAZIA },
  isAdValorem: { ...ALIQUOTA_VAZIA },
  isAdRem: { ...ALIQUOTA_VAZIA },
};

export type ChaveAliquota = keyof AliquotasForm;
export type ErrosAliquotas = Partial<Record<`${ChaveAliquota}.${"valor" | "citacao"}`, string>>;

const RE_ALIQ = /^\d{1,3}(\.\d{1,4})?$/;

/** Espelha validarAliquotasNominais (equalizador.ts): valor 0–100 (até 4 casas), citação ≥ 5 caracteres. */
export function validarAliquotas(a: AliquotasForm, obrigatorias: ChaveAliquota[], opcionaisSePreenchidas: ChaveAliquota[]): ErrosAliquotas {
  const erros: ErrosAliquotas = {};
  const todas = [...obrigatorias, ...opcionaisSePreenchidas];
  for (const k of todas) {
    const x = a[k];
    const vazio = x.valor.trim() === "" && x.citacao.trim() === "";
    if (vazio && !obrigatorias.includes(k)) continue;
    const v = x.valor.trim().replace(",", ".");
    if (v === "") erros[`${k}.valor`] = "Informe a alíquota (pontos percentuais).";
    else if (k !== "isAdRem") {
      if (!RE_ALIQ.test(v) || Number(v) > 100) erros[`${k}.valor`] = "Use 0 a 100, até 3 inteiros e 4 decimais.";
    } else if (!/^\d+(\.\d+)?$/.test(v)) erros[`${k}.valor`] = "Informe um número decimal não negativo.";
    if (x.citacao.trim().length < 5) erros[`${k}.citacao`] = "Cite o ato legal de origem (mínimo de 5 caracteres).";
  }
  return erros;
}

/** Converte o formulário na estrutura da API (apenas as alíquotas preenchidas). */
export function aliquotasParaApi(a: AliquotasForm, chaves: ChaveAliquota[]): Record<string, { valor: string; citacao: string }> {
  const out: Record<string, { valor: string; citacao: string }> = {};
  for (const k of chaves) {
    const x = a[k];
    if (x.valor.trim() === "" && x.citacao.trim() === "") continue;
    out[k] = { valor: x.valor.trim().replace(",", "."), citacao: x.citacao.trim() };
  }
  return out;
}

const ROTULOS: Record<ChaveAliquota, { titulo: string; unidade: string }> = {
  cbs: { titulo: "CBS", unidade: "% (pontos percentuais)" },
  ibsUf: { titulo: "IBS — UF", unidade: "% (pontos percentuais)" },
  ibsMun: { titulo: "IBS — Município", unidade: "% (pontos percentuais)" },
  isAdValorem: { titulo: "Imposto Seletivo — ad valorem", unidade: "% sobre a base" },
  isAdRem: { titulo: "Imposto Seletivo — ad rem", unidade: "R$ por unidade de medida do IS" },
};

export function AliquotasNominaisFields({
  idBase,
  valor,
  onChange,
  chaves,
  obrigatorias,
  erros,
}: {
  idBase: string;
  valor: AliquotasForm;
  onChange: (v: AliquotasForm) => void;
  chaves: ChaveAliquota[];
  obrigatorias: ChaveAliquota[];
  erros: ErrosAliquotas;
}) {
  return (
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      {chaves.map((k) => {
        const r = ROTULOS[k];
        const obrig = obrigatorias.includes(k);
        return (
          <fieldset key={k} className="min-w-0 space-y-3 rounded-sm border border-border bg-card p-4">
            <legend className="px-1 text-sm font-semibold">
              {r.titulo}
              {obrig ? null : <span className="ml-1 text-xs font-normal text-muted-foreground">(se aplicável)</span>}
            </legend>
            <Field id={`${idBase}-${k}-valor`} label={`Alíquota nominal de ${r.titulo}`} hint={r.unidade} required={obrig} error={erros[`${k}.valor`]}>
              <Input
                id={`${idBase}-${k}-valor`}
                inputMode="decimal"
                autoComplete="off"
                value={valor[k].valor}
                aria-invalid={erros[`${k}.valor`] ? true : undefined}
                aria-describedby={`${idBase}-${k}-valor-hint`}
                onChange={(e) => onChange({ ...valor, [k]: { ...valor[k], valor: e.target.value } })}
              />
            </Field>
            <Field id={`${idBase}-${k}-citacao`} label="Ato legal de origem" required={obrig || valor[k].valor.trim() !== ""} error={erros[`${k}.citacao`]}>
              <Input
                id={`${idBase}-${k}-citacao`}
                autoComplete="off"
                value={valor[k].citacao}
                aria-invalid={erros[`${k}.citacao`] ? true : undefined}
                onChange={(e) => onChange({ ...valor, [k]: { ...valor[k], citacao: e.target.value } })}
              />
            </Field>
          </fieldset>
        );
      })}
    </div>
  );
}

export function AvisoBaseSemAliquotasPos2026() {
  return (
    <Painel tone="warn" titulo="Alíquotas nominais informadas pelo usuário (ADR-005)">
      <p>
        A base oficial da Receita Federal contém alíquotas de referência apenas até 2026. Para fato gerador em 2027 ou depois, o cálculo fica
        bloqueado até que você informe as alíquotas nominais e cite o ato legal de origem. O portal nunca sugere nem preenche esses valores; o
        resultado e o parecer levam o selo “Alíquota informada pelo usuário” com a citação.
      </p>
    </Painel>
  );
}
