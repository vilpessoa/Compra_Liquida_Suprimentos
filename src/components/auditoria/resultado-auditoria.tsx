"use client";

import { Ban, CheckCircle2, OctagonAlert, ShieldAlert } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Chip, Painel, type Tone } from "@/components/shared/tone";
import { dataBr, mascaraCnpj, mascaraChave, moeda, moedaComSinal, pontosPercentuais } from "@/components/shared/format";
import type { ItemAuditoria, ResultadoAuditoria } from "@/lib/procurement/auditoria";
import { cn } from "@/lib/utils";

export const SELO_ARITMETICA = "verificação aritmética apenas";
const TEXTO_ARITMETICA = "verificação aritmética apenas — alíquota não verificável contra base oficial";
const ZERO = /^-?0+(\.0+)?$/;
const naoZero = (v: string | null | undefined) => v !== null && v !== undefined && !ZERO.test(v.trim());

const BANNER: Record<ResultadoAuditoria["statusGeral"], { tone: Tone; titulo: string; Icone: typeof CheckCircle2; classe: string }> = {
  CONFORME: { tone: "ok", titulo: "CONFORME", Icone: CheckCircle2, classe: "border-success-border bg-success-soft text-success" },
  DIVERGENTE: { tone: "danger", titulo: "DIVERGÊNCIA TRIBUTÁRIA DETECTADA", Icone: OctagonAlert, classe: "border-danger-border bg-danger-soft text-danger" },
  NAO_VERIFICAVEL: { tone: "warn", titulo: "NÃO VERIFICÁVEL", Icone: ShieldAlert, classe: "border-warning-border bg-warning-soft text-warning" },
};

export function ChipStatusItem({ s }: { s: ItemAuditoria["status"] }) {
  if (s === "CONFORME") return <Chip tone="ok">CONFORME</Chip>;
  if (s === "DIVERGENTE") return <Chip tone="danger">DIVERGENTE</Chip>;
  return (
    <Chip tone="warn">
      <Ban className="size-3" aria-hidden /> NÃO VERIFICÁVEL
    </Chip>
  );
}

function ChipModo({ it }: { it: ItemAuditoria }) {
  if (it.modo === "VERIFICACAO_ARITMETICA")
    return (
      <Chip tone="warn" title={TEXTO_ARITMETICA} data-testid="selo-aritmetica">
        {SELO_ARITMETICA}
      </Chip>
    );
  if (it.modo === "ALIQUOTA_INFORMADA_PELO_USUARIO") return <Chip tone="info" className="max-w-full whitespace-normal">Alíquota informada pelo usuário</Chip>;
  if (it.modo === "COMPARACAO_PLENA") return <Chip tone="neutral">comparação plena com a base oficial</Chip>;
  return null;
}

const TRIBUTOS = [
  ["cbs", "CBS"],
  ["ibsUf", "IBS UF"],
  ["ibsMun", "IBS Município"],
  ["is", "Imposto Seletivo (IS)"],
] as const;

function ItemCard({ it }: { it: ItemAuditoria }) {
  const bordas = it.status === "DIVERGENTE" ? "border-danger-border" : it.status === "NAO_VERIFICAVEL" ? "border-warning-border" : "border-border";
  return (
    <div className={cn("space-y-3 rounded-lg border bg-card p-3", bordas)} data-testid={`auditoria-item-${it.numero}`} data-status={it.status}>
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="text-sm font-semibold">Item {it.numero}</h4>
        <ChipStatusItem s={it.status} />
        <ChipModo it={it} />
      </div>
      {it.entrada ? (
        <p className="num text-xs text-muted-foreground">
          NCM {it.entrada.ncm ?? "—"} · CST {it.entrada.cst ?? "—"} · cClassTrib {it.entrada.cClassTrib ?? "—"} · base (vBC) {moeda(it.entrada.vBC)}
          {it.estadoMotor ? ` · estado do motor: ${it.estadoMotor}` : ""}
        </p>
      ) : null}
      {it.origemAliquotas ? <p className="text-xs [overflow-wrap:anywhere]">Origem das alíquotas: {it.origemAliquotas}</p> : null}
      {it.motivo ? (
        <Painel tone="warn" titulo={`NÃO VERIFICÁVEL — ${it.motivo.codigo}`}>
          <p>{it.motivo.mensagem}</p>
          {it.motivo.acao ? <p className="font-medium">Ação: {it.motivo.acao}</p> : null}
        </Painel>
      ) : null}
      {it.tributos ? (
        <Table className="stack-table">
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead scope="col">Tributo</TableHead>
              <TableHead scope="col" className="text-right">Valor no XML</TableHead>
              <TableHead scope="col" className="text-right">Recalculado (oficial)</TableHead>
              <TableHead scope="col" className="text-right">Δ R$</TableHead>
              <TableHead scope="col" className="text-right">Δ p.p. alíquota nominal</TableHead>
              <TableHead scope="col" className="text-right">Δ p.p. alíquota efetiva</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {TRIBUTOS.filter(([k]) => k !== "is" || it.tributos![k].xml !== null || it.tributos![k].oficial !== null).map(([k, nome]) => {
              const t = it.tributos![k];
              const dv = naoZero(t.deltaValor);
              return (
                <TableRow key={k}>
                  <TableHead scope="row" className="whitespace-normal">{nome}</TableHead>
                  <TableCell data-label="Valor no XML" className="num text-right">{moeda(t.xml)}</TableCell>
                  <TableCell data-label="Recalculado (oficial)" className="num text-right">{moeda(t.oficial)}</TableCell>
                  <TableCell data-label="Δ R$" className={cn("num text-right", dv && "font-semibold text-danger")}>{moedaComSinal(t.deltaValor)}</TableCell>
                  <TableCell data-label="Δ p.p. nominal" className={cn("num text-right", naoZero(t.deltaAliquotaNominalPP) && "font-semibold text-danger")}>{pontosPercentuais(t.deltaAliquotaNominalPP)}</TableCell>
                  <TableCell data-label="Δ p.p. efetiva" className={cn("num text-right", naoZero(t.deltaAliquotaEfetivaPP) && "font-semibold text-danger")}>{pontosPercentuais(t.deltaAliquotaEfetivaPP)}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      ) : null}
      {it.divergencias.length > 0 ? (
        <details className="rounded-md border border-border" open={it.status === "DIVERGENTE"}>
          <summary className="cursor-pointer px-2 py-1.5 text-sm font-medium">Campos divergentes ({it.divergencias.length})</summary>
          <ul className="space-y-1 border-t border-border p-2 text-xs">
            {it.divergencias.map((d) => (
              <li key={d.campo} className="num whitespace-normal [overflow-wrap:anywhere]">
                <strong>{d.campo}</strong>: XML {d.xml ?? "ausente"} × oficial {d.oficial ?? "ausente"}
                {d.delta !== null ? ` (Δ ${d.delta})` : ""}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      {Object.values(it.memoriaCalculo).some(Boolean) ? (
        <details className="rounded-md border border-border">
          <summary className="cursor-pointer px-2 py-1.5 text-sm font-medium">Memória de cálculo oficial</summary>
          <div className="space-y-2 border-t border-border p-2">
            {Object.entries(it.memoriaCalculo).filter(([, v]) => v).map(([k, v]) => (
              <div key={k}>
                <p className="text-xs font-medium uppercase">{k}</p>
                <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded-md bg-muted p-2 text-xs [overflow-wrap:anywhere]">{v}</pre>
              </div>
            ))}
          </div>
        </details>
      ) : null}
    </div>
  );
}

export function ResultadoAuditoriaView({ r }: { r: ResultadoAuditoria }) {
  const b = BANNER[r.statusGeral];
  const todosAritmeticos = r.itens.length > 0 && r.itens.every((i) => i.modo === "VERIFICACAO_ARITMETICA" || i.status === "NAO_VERIFICAVEL") && r.itens.some((i) => i.modo === "VERIFICACAO_ARITMETICA");
  const d = r.documento;
  return (
    <section className="space-y-4" aria-labelledby="aud-resultado" data-testid="auditoria-resultado">
      <h2 id="aud-resultado" className="sr-only">
        Resultado da auditoria
      </h2>
      <div role="status" className={cn("flex gap-3 rounded-lg border-2 p-4", b.classe)} data-testid="auditoria-banner" data-status={r.statusGeral}>
        <b.Icone className="mt-0.5 size-7 shrink-0" aria-hidden />
        <div className="min-w-0 space-y-1">
          <p className="text-xl font-bold leading-tight">{b.titulo}</p>
          <p className="text-sm text-foreground [overflow-wrap:anywhere]">{r.motivoStatusGeral}</p>
          {todosAritmeticos ? <Chip tone="warn" title={TEXTO_ARITMETICA}>{SELO_ARITMETICA}</Chip> : null}
        </div>
      </div>

      <Card size="sm">
        <CardHeader>
          <CardTitle className="text-sm font-semibold">Documento</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-2 lg:grid-cols-3">
            <Info t="Modelo" v={d?.mod ? `NF-e/NFC-e mod. ${d.mod}` : "—"} />
            <Info t="Emissão" v={d?.dhEmi ?? "—"} />
            <Info t="Emitente (CNPJ)" v={d?.emitenteCnpj ? mascaraCnpj(d.emitenteCnpj) : "—"} />
            <Info t="CRT do emitente" v={d?.emitenteCrt ?? "—"} />
            <Info t="Destinatário (UF)" v={d?.destinatarioUf ?? "—"} />
            <Info t="Fato gerador considerado" v={r.fatoGerador.data ? `${dataBr(r.fatoGerador.data)} (${r.fatoGerador.campo})` : "—"} />
            <div className="sm:col-span-2 lg:col-span-3">
              <dt className="text-xs text-muted-foreground">Chave de acesso</dt>
              <dd className="num break-all font-medium">
                {r.chave.chave ? mascaraChave(r.chave.chave) : "não consta do XML"}{" "}
                {r.chave.presente ? (
                  r.chave.dvValido ? (
                    <Chip tone="ok">DV válido</Chip>
                  ) : (
                    <Chip tone="danger">DV inválido (informado {r.chave.dvInformado}, calculado {r.chave.dvCalculado})</Chip>
                  )
                ) : null}
              </dd>
            </div>
            <div className="sm:col-span-2 lg:col-span-3">
              <dt className="text-xs text-muted-foreground">Município de incidência do IBS</dt>
              <dd>{r.incidencia ? `${r.incidencia.municipio ?? "não determinado"}${r.incidencia.campo ? ` (${r.incidencia.campo})` : ""} — ${r.incidencia.explicacao}` : "—"}</dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      {r.achados.length > 0 ? (
        <div className="space-y-2" data-testid="auditoria-achados">
          {r.achados.map((a, i) => (
            <Painel key={i} tone={/INVALID|DIVERG/i.test(a.codigo) ? "danger" : "warn"} titulo={`Achado: ${a.codigo}`}>
              <p>{a.mensagem}</p>
            </Painel>
          ))}
        </div>
      ) : null}

      {!r.xsd.valido ? (
        <Painel tone="danger" titulo={`XML fora do leiaute oficial (XSD ${r.xsd.schema}) — ${r.xsd.erros.length} erro(s)`}>
          <ul className="max-h-60 list-disc space-y-0.5 overflow-auto pl-4 text-xs">
            {r.xsd.erros.map((e, i) => (
              <li key={i} className="[overflow-wrap:anywhere]">{e}</li>
            ))}
          </ul>
        </Painel>
      ) : (
        <p className="text-xs text-muted-foreground">
          <Chip tone="ok">XSD válido</Chip> <span className="ml-1">{r.xsd.schema}</span>
        </p>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base font-semibold text-navy">Itens ({r.itens.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3">
          {r.itens.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum item foi auditado.</p> : null}
          {r.itens.map((it) => (
            <ItemCard key={it.numero} it={it} />
          ))}
        </CardContent>
      </Card>

      {r.totais.divergencias.length > 0 ? (
        <Painel tone="danger" titulo="Divergências nos totais do documento">
          <ul className="space-y-1 text-xs">
            {r.totais.divergencias.map((d) => (
              <li key={d.campo} className="num [overflow-wrap:anywhere]">
                <strong>{d.campo}</strong>: XML {d.xml ?? "ausente"} × oficial {d.oficial ?? "ausente"}
                {d.delta !== null ? ` (Δ ${d.delta})` : ""}
              </li>
            ))}
          </ul>
        </Painel>
      ) : null}

      <p className="text-xs text-muted-foreground">
        Proveniência: adapter {r.proveniencia.adapter} · versão da base {r.proveniencia.versaoBase ?? "não retornada pelo motor nesta resposta"} · versão do motor {r.proveniencia.versaoMotor ?? "não retornada pelo motor nesta resposta"}.
      </p>
    </section>
  );
}

function Info({ t, v }: { t: string; v: string }) {
  return (
    <div>
      <dt className="text-xs text-muted-foreground">{t}</dt>
      <dd className="font-medium [overflow-wrap:anywhere]">{v}</dd>
    </div>
  );
}
