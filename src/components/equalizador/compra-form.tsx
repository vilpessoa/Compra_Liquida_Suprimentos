"use client";

import { useEffect, useState } from "react";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { apiGet, mensagemDeErro } from "@/components/shared/api";
import type { MunicipiosResponse, Uf } from "@/components/shared/api-types";
import { AliquotasNominaisFields, AvisoBaseSemAliquotasPos2026, type ErrosAliquotas } from "@/components/shared/aliquotas-nominais";
import { Field } from "@/components/shared/field";
import { NativeSelect } from "@/components/shared/native-select";
import { Painel } from "@/components/shared/tone";
import { chavesAliquotasVisiveis, exigeAliquotasInformadas, type CompraForm, type EqualizadorForm, type Erros, type RegimeForm } from "./estado";

export function CompraFormBloco({
  form,
  ufs,
  erroUfs,
  erros,
  errosAliquotas,
  onChange,
}: {
  form: EqualizadorForm;
  ufs: Uf[];
  erroUfs: string | null;
  erros: Erros;
  errosAliquotas: ErrosAliquotas;
  onChange: (fn: (c: CompraForm) => CompraForm) => void;
}) {
  const c = form.compra;
  const [municipios, setMunicipios] = useState<MunicipiosResponse["municipios"]>([]);
  const [carregandoMun, setCarregandoMun] = useState(false);
  const [erroMun, setErroMun] = useState<string | null>(null);

  useEffect(() => {
    if (!/^[A-Z]{2}$/.test(c.uf)) {
      setMunicipios([]);
      return;
    }
    const ac = new AbortController();
    setCarregandoMun(true);
    setErroMun(null);
    apiGet<MunicipiosResponse>(`/api/referencia/municipios?uf=${c.uf}`, ac.signal)
      .then((r) => setMunicipios(r.municipios))
      .catch((e: unknown) => {
        if (!ac.signal.aborted) {
          setMunicipios([]);
          setErroMun(mensagemDeErro(e));
        }
      })
      .finally(() => {
        if (!ac.signal.aborted) setCarregandoMun(false);
      });
    return () => ac.abort();
  }, [c.uf]);

  const exige = exigeAliquotasInformadas(c.data);
  const ano = /^\d{4}/.test(c.data) ? Number(c.data.slice(0, 4)) : null;
  const chaves = chavesAliquotasVisiveis(form);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base font-semibold text-navy">Dados da compra</CardTitle>
        <CardDescription>O destino da operação (município do comprador) define o local de incidência do IBS.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-5">
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Field id="compra-data" label="Data do fato gerador" required error={erros["compra.data"]} hint="Sem valor padrão: informe a data da operação.">
            <Input
              id="compra-data"
              type="date"
              value={c.data}
              aria-invalid={erros["compra.data"] ? true : undefined}
              onChange={(e) => onChange((x) => ({ ...x, data: e.target.value }))}
            />
          </Field>
          <Field id="compra-regime" label="Regime do comprador" required error={erros["compra.regime"]}>
            <NativeSelect id="compra-regime" value={c.regime} aria-invalid={erros["compra.regime"] ? true : undefined} onChange={(e) => onChange((x) => ({ ...x, regime: e.target.value as RegimeForm }))}>
              <option value="">Selecione…</option>
              <option value="REGULAR">Regime regular de CBS/IBS</option>
              <option value="SIMPLES_NACIONAL">Simples Nacional</option>
            </NativeSelect>
          </Field>
          <Field id="compra-uf" label="UF do comprador (destino)" required error={erros["compra.uf"] ?? erroUfs}>
            <NativeSelect
              id="compra-uf"
              value={c.uf}
              aria-invalid={erros["compra.uf"] ? true : undefined}
              onChange={(e) => onChange((x) => ({ ...x, uf: e.target.value, municipio: "" }))}
            >
              <option value="">Selecione…</option>
              {ufs.map((u) => (
                <option key={u.sigla} value={u.sigla}>
                  {u.sigla} — {u.nome}
                </option>
              ))}
            </NativeSelect>
          </Field>
          <Field id="compra-mun" label="Município do comprador (destino)" required error={erros["compra.municipio"] ?? erroMun}>
            <NativeSelect
              id="compra-mun"
              value={c.municipio}
              disabled={!c.uf || carregandoMun}
              aria-invalid={erros["compra.municipio"] ? true : undefined}
              onChange={(e) => onChange((x) => ({ ...x, municipio: e.target.value }))}
            >
              <option value="">{!c.uf ? "Escolha a UF primeiro" : carregandoMun ? "Carregando municípios…" : "Selecione…"}</option>
              {municipios.map((m) => (
                <option key={m.codigoIbge} value={String(m.codigoIbge)}>
                  {m.nome}
                </option>
              ))}
            </NativeSelect>
          </Field>
        </div>

        <div className="rounded-lg border border-border bg-muted/40 p-3">
          <label className="flex cursor-pointer items-start gap-3 text-sm">
            <input
              id="compra-uso"
              type="checkbox"
              className="mt-0.5 size-4 shrink-0 accent-[var(--primary)]"
              checked={c.usoConsumoPessoal}
              onChange={(e) => onChange((x) => ({ ...x, usoConsumoPessoal: e.target.checked }))}
            />
            <span>
              <span className="font-medium">Declaro que esta é uma aquisição para uso ou consumo pessoal.</span>
              <span className="mt-0.5 block text-xs text-muted-foreground">
                Desmarcado por padrão. Quando marcada, a aquisição não gera crédito de CBS/IBS e o Custo Líquido Real é igual ao total desembolsado.
              </span>
            </span>
          </label>
        </div>

        {exige ? (
          <section className="space-y-3" aria-labelledby="aliq-titulo" data-testid="bloco-aliquotas">
            <h3 id="aliq-titulo" className="text-sm font-semibold text-navy">
              Alíquotas nominais (informadas pelo usuário)
            </h3>
            <AvisoBaseSemAliquotasPos2026 />
            <AliquotasNominaisFields
              idBase="aliq"
              valor={c.aliquotas}
              onChange={(a) => onChange((x) => ({ ...x, aliquotas: a }))}
              chaves={chaves}
              obrigatorias={["cbs", "ibsUf", "ibsMun"]}
              erros={errosAliquotas}
            />
          </section>
        ) : ano === 2026 ? (
          <Painel tone="info" titulo="Fato gerador em 2026: alíquotas da base oficial">
            <p>O cálculo usa somente as alíquotas de referência da base oficial da Receita Federal. Alíquotas nominais informadas pelo usuário não são aceitas em 2026.</p>
          </Painel>
        ) : null}
      </CardContent>
    </Card>
  );
}
