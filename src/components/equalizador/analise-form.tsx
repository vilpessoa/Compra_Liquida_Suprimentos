"use client";

import { Input } from "@/components/ui/input";
import { mascaraCnpj } from "@/components/shared/format";
import { Field } from "@/components/shared/field";
import { NativeSelect } from "@/components/shared/native-select";
import { Recolhivel } from "@/components/shared/recolhivel";
import { Painel } from "@/components/shared/tone";
import type { Criticidade } from "@/lib/procurement/tipos";
import type { AnaliseForm, Erros, PropostaForm, RegraForm } from "./estado";

export const ROTULO_CRITICIDADE: Record<Criticidade, string> = { ALTA: "Alta", MEDIA: "Média", BAIXA: "Baixa" };
const CRITICIDADES: Criticidade[] = ["ALTA", "MEDIA", "BAIXA"];

/** Seção recolhível "Análise do fornecedor" dentro de cada proposta (todos os campos opcionais e sem valor padrão). */
export function AnaliseFornecedorForm({
  id,
  proposta,
  erros,
  prefixoErro,
  onChange,
  onCnpj,
}: {
  id: string;
  proposta: PropostaForm;
  erros: Erros;
  prefixoErro: string;
  onChange: (fn: (a: AnaliseForm) => AnaliseForm) => void;
  onCnpj: (v: string) => void;
}) {
  const a = proposta.analise;
  const e = (campo: string) => erros[`${prefixoErro}.${campo}`] ?? null;
  const simples = proposta.regime === "SIMPLES_NACIONAL";
  const set = <K extends keyof AnaliseForm>(k: K, v: AnaliseForm[K]) => onChange((x) => ({ ...x, [k]: v }));
  const CAMPOS = ["volumeAnualEstimado", "criticidade", "simularHibrido", "precoRenegociadoHibrido", "cnpj"];
  const temErro = Object.keys(erros).some(
    (k) => k.startsWith(`${prefixoErro}.`) && (CAMPOS.includes(k.slice(prefixoErro.length + 1)) || k.includes(".verif.") || k.endsWith(".precoHibrido")),
  );
  const preenchidos = [proposta.cnpj.trim() !== "", a.volume.trim() !== "", a.criticidade !== "", a.simularHibrido, a.verifFonte.trim() !== ""].filter(Boolean).length;

  return (
    <Recolhivel
      titulo="Opções avançadas"
      resumo={preenchidos > 0 ? `${preenchidos} campo(s) opcional(is) preenchido(s)` : "CNPJ, volume anual, criticidade, Simples híbrido e verificação fiscal"}
      abrirSe={temErro}
      testId={`analise-form-${id}`}
    >
      <Field id={`${id}-cnpj`} label="CNPJ do fornecedor (opcional)" error={e("cnpj")}>
        <Input id={`${id}-cnpj`} inputMode="numeric" autoComplete="off" placeholder="00.000.000/0000-00" className="num" value={proposta.cnpj} aria-invalid={e("cnpj") ? true : undefined} onChange={(ev) => onCnpj(mascaraCnpj(ev.target.value))} />
      </Field>

      <Field
        id={`${id}-vol`}
        label="Volume anual estimado (R$)"
        hint="Opcional. Informe na mesma base do valor da operação desta cotação, sem CBS/IBS. Habilita a projeção anual linear a partir desta cotação; vazio = sem projeção."
        error={e("volumeAnualEstimado")}
      >
        <Input id={`${id}-vol`} inputMode="decimal" autoComplete="off" value={a.volume} aria-invalid={e("volumeAnualEstimado") ? true : undefined} aria-describedby={`${id}-vol-hint`} onChange={(ev) => set("volume", ev.target.value)} />
      </Field>

      <Field id={`${id}-crit`} label="Criticidade do fornecedor" hint="Opcional. Usada só se a regra de classificação listar criticidades que exigem negociação." error={e("criticidade")}>
        <NativeSelect id={`${id}-crit`} value={a.criticidade} aria-describedby={`${id}-crit-hint`} onChange={(ev) => set("criticidade", ev.target.value as AnaliseForm["criticidade"])}>
          <option value="">Não informada</option>
          {CRITICIDADES.map((c) => (
            <option key={c} value={c}>
              {ROTULO_CRITICIDADE[c]}
            </option>
          ))}
        </NativeSelect>
      </Field>

      {simples ? (
        <div className="space-y-3 rounded-sm border border-warning-border border-l-[3px] border-l-warning bg-warning-soft p-3">
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium">
            <input
              type="checkbox"
              className="size-[18px] shrink-0 accent-[var(--primary)]"
              checked={a.simularHibrido}
              aria-describedby={`${id}-hib-hint`}
              onChange={(ev) => set("simularHibrido", ev.target.checked)}
              data-testid={`${id}-simular-hibrido`}
            />
            <span>Simular Simples híbrido (IBS/CBS pelo regime regular)</span>
          </label>
          <p id={`${id}-hib-hint`} className="text-xs leading-snug">
            Simulação em que o fornecedor destaca CBS/IBS pelo regime regular, por fora do preço. O portal não estima preço nem o impacto no custo do fornecedor.
          </p>
          {e("simularHibrido") ? (
            <p role="alert" className="text-xs font-medium text-danger">
              {e("simularHibrido")}
            </p>
          ) : null}
          {a.simularHibrido ? (
            <div className="space-y-3">
              {e("precoRenegociadoHibrido") ? (
                <p role="alert" className="text-xs font-medium text-danger">
                  {e("precoRenegociadoHibrido")}
                </p>
              ) : null}
              {proposta.itens.map((it, ii) => (
                <Field
                  key={it.key}
                  id={`${id}-hp${ii}`}
                  label={`Preço unitário renegociado no híbrido — item ${ii + 1}${it.descricao.trim() ? ` (${it.descricao.trim()})` : ""}`}
                  hint="Valor unitário sem CBS/IBS. Vazio = mantém o preço proposto."
                  error={e(`i${ii}.precoHibrido`)}
                >
                  <Input
                    id={`${id}-hp${ii}`}
                    inputMode="decimal"
                    autoComplete="off"
                    value={a.precosHibrido[it.key] ?? ""}
                    aria-invalid={e(`i${ii}.precoHibrido`) ? true : undefined}
                    aria-describedby={`${id}-hp${ii}-hint`}
                    onChange={(ev) => onChange((x) => ({ ...x, precosHibrido: { ...x.precosHibrido, [it.key]: ev.target.value } }))}
                  />
                </Field>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}

      <fieldset className="space-y-3 rounded-sm border border-border p-4">
        <legend className="px-1 text-sm font-semibold">Verificação fiscal feita pelo comprador (opcional)</legend>
        <p className="text-xs leading-snug text-muted-foreground">
          Registro de uma consulta que você fez fora do portal (por exemplo, certidão ou consulta ao Simples). <strong>Não é verificada pelo portal</strong>: é apenas
          reproduzida no resultado e no parecer e não altera nenhum cálculo.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field id={`${id}-vf`} label="Fonte da verificação" error={e("verif.fonte")}>
            <Input id={`${id}-vf`} autoComplete="off" value={a.verifFonte} aria-invalid={e("verif.fonte") ? true : undefined} onChange={(ev) => set("verifFonte", ev.target.value)} />
          </Field>
          <Field id={`${id}-vd`} label="Data da verificação" error={e("verif.data")}>
            <Input id={`${id}-vd`} type="date" value={a.verifData} aria-invalid={e("verif.data") ? true : undefined} onChange={(ev) => set("verifData", ev.target.value)} />
          </Field>
        </div>
      </fieldset>
    </Recolhivel>
  );
}

/** Bloco global "Regra de classificação (política de compras)": vazio por padrão. */
export function RegraClassificacaoForm({ regra, erros, onChange }: { regra: RegraForm; erros: Erros; onChange: (fn: (r: RegraForm) => RegraForm) => void }) {
  const temErro = Object.keys(erros).some((k) => k.startsWith("regra."));
  const preenchida = regra.limiteDiferenca.trim() !== "" || regra.limiteImpacto.trim() !== "" || regra.criticidades.length > 0;
  return (
    <Recolhivel
      titulo="Regra de classificação (política de compras)"
      resumo={preenchida ? "Opção avançada · regra configurada" : "Opção avançada · sem regra, o portal não sugere classificação"}
      abrirSe={temErro}
      testId="regra-classificacao"
    >
      <p className="text-xs leading-snug text-muted-foreground">
        Os limites são da sua política de compras: o portal não embute nenhum. <strong>Sem regra (ou sem nenhum critério preenchido) não há sugestão</strong> de
        classificação; você ainda pode registrar sua decisão manualmente. <strong>Substituir nunca é sugerido automaticamente</strong>: só existe como decisão sua,
        com justificativa.
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field
          id="regra-pct"
          label="Limite de diferença de custo líquido vs. melhor proposta (%)"
          hint="Em pontos percentuais sobre o custo líquido da melhor proposta do ranking (ex.: 1,5 para 1,5%). Exige ranking comparável. Vazio = critério não usado."
          error={erros["regra.limiteDiferenca"]}
        >
          <Input id="regra-pct" inputMode="decimal" autoComplete="off" value={regra.limiteDiferenca} aria-invalid={erros["regra.limiteDiferenca"] ? true : undefined} aria-describedby="regra-pct-hint" onChange={(ev) => onChange((r) => ({ ...r, limiteDiferenca: ev.target.value }))} />
        </Field>
        <Field
          id="regra-imp"
          label="Limite de impacto anual (R$)"
          hint="Diferença de custo líquido vs. melhor proposta, projetada ao ano (exige o volume anual estimado da proposta e ranking comparável). Vazio = critério não usado."
          error={erros["regra.limiteImpacto"]}
        >
          <Input id="regra-imp" inputMode="decimal" autoComplete="off" value={regra.limiteImpacto} aria-invalid={erros["regra.limiteImpacto"] ? true : undefined} aria-describedby="regra-imp-hint" onChange={(ev) => onChange((r) => ({ ...r, limiteImpacto: ev.target.value }))} />
        </Field>
      </div>
      <fieldset className="space-y-1">
        <legend className="text-sm font-medium">Criticidades que exigem negociação</legend>
        <p className="text-xs text-muted-foreground">Fornecedor com uma destas criticidades e custo líquido acima da melhor proposta (diferença maior que zero) é sugerido para negociação.</p>
        <div className="flex flex-wrap gap-x-5 gap-y-1">
          {CRITICIDADES.map((c) => (
            <label key={c} className="flex min-h-11 cursor-pointer items-center gap-2.5 text-sm">
              <input
                type="checkbox"
                className="size-[18px] accent-[var(--primary)]"
                checked={regra.criticidades.includes(c)}
                onChange={(ev) => onChange((r) => ({ ...r, criticidades: ev.target.checked ? [...r.criticidades, c] : r.criticidades.filter((x) => x !== c) }))}
              />
              {ROTULO_CRITICIDADE[c]}
            </label>
          ))}
        </div>
      </fieldset>
      {erros["regra.geral"] || erros["regra.criticidades"] ? (
        <Painel tone="danger" role="alert">
          <p>{erros["regra.geral"] ?? erros["regra.criticidades"]}</p>
        </Painel>
      ) : null}
    </Recolhivel>
  );
}
