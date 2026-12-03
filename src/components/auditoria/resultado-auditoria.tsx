"use client";

import { Ban, CheckCircle2, OctagonAlert, ShieldAlert } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Chip, Painel, type Tone } from "@/components/shared/tone";
import { Recolhivel } from "@/components/shared/recolhivel";
import { dataBr, dataHoraDocumento, mascaraCnpj, mascaraChave, moeda, moedaComSinal, pontosPercentuais } from "@/components/shared/format";
import type { ItemAuditoria, ResultadoAuditoria } from "@/lib/procurement/auditoria";
import { cn } from "@/lib/utils";

/** Títulos legíveis para os códigos técnicos devolvidos pela API (o código fica visível como apoio). */
const TITULOS: Record<string, string> = {
  ESTRUTURA_FORA_DO_LEIAUTE: "Arquivo fora da estrutura oficial",
  BASE_IBSCBS_DIFERE_DE_VPROD: "Base de cálculo diferente do valor do produto",
  CHAVE_ACESSO_DV_INVALIDO: "Chave de acesso com dígito verificador inválido",
  CHAVE_ACESSO_AUSENTE: "Chave de acesso ausente",
  CHAVE_ACESSO_TAMANHO_INVALIDO: "Chave de acesso com tamanho inválido",
  ALIQUOTA_NAO_VERIFICAVEL_CONTRA_BASE_OFICIAL: "Alíquota não verificável na base oficial",
  MOTOR_INDISPONIVEL: "Motor de cálculo indisponível",
  MOTOR_LOCAL_NAO_VALIDADO: "Caso não validado no motor local",
  MOTOR_REJEITOU_OPERACAO: "O motor oficial recusou o cálculo",
};
const titulo = (codigo: string) => TITULOS[codigo] ?? codigo;

export const SELO_ARITMETICA = "verificação aritmética apenas";
const TEXTO_ARITMETICA = "verificação aritmética apenas — alíquota não verificável contra base oficial";
const ZERO = /^-?0+(\.0+)?$/;
const naoZero = (v: string | null | undefined) => v !== null && v !== undefined && !ZERO.test(v.trim());

const BANNER: Record<ResultadoAuditoria["statusGeral"], { tone: Tone; titulo: string; Icone: typeof CheckCircle2; classe: string; cor: string }> = {
  CONFORME: { tone: "ok", titulo: "CONFORME", Icone: CheckCircle2, classe: "border-success-border border-l-success bg-success-soft", cor: "text-success" },
  DIVERGENTE: { tone: "danger", titulo: "DIVERGÊNCIA", Icone: OctagonAlert, classe: "border-danger-border border-l-danger bg-danger-soft", cor: "text-danger" },
  NAO_VERIFICAVEL: { tone: "warn", titulo: "NÃO VERIFICÁVEL", Icone: ShieldAlert, classe: "border-warning-border border-l-warning bg-warning-soft", cor: "text-warning" },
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

function ItemBloco({ it }: { it: ItemAuditoria }) {
  const bordas = it.status === "DIVERGENTE" ? "border-l-danger" : it.status === "NAO_VERIFICAVEL" ? "border-l-warning" : "border-l-success";
  const memoria = Object.entries(it.memoriaCalculo).filter(([, v]) => v);
  const comp = it.composicaoBase;
  const temDetalhe = !!it.entrada || !!it.origemAliquotas || it.divergencias.length > 0 || memoria.length > 0 || !!comp || (it.tributos !== null);
  return (
    <article className={cn("space-y-3 border-l-[3px] bg-card py-3 pl-4 pr-3", bordas)} data-testid={`auditoria-item-${it.numero}`} data-status={it.status}>
      <div className="flex flex-wrap items-center gap-2">
        <h4 className="text-sm font-semibold">Item {it.numero}</h4>
        <ChipStatusItem s={it.status} />
        <ChipModo it={it} />
        {it.entrada?.ncm ? <span className="num text-xs text-muted-foreground">NCM {it.entrada.ncm}</span> : null}
      </div>
      {it.motivo ? (
        <Painel tone="warn" titulo={`Não verificável — ${titulo(it.motivo.codigo)}`}>
          <p>{it.motivo.mensagem}</p>
          {it.motivo.acao ? <p className="font-medium">Ação: {it.motivo.acao}</p> : null}
        </Painel>
      ) : null}
      {it.tributos ? (
        <Table className="stack-table">
          <TableHeader>
            <TableRow className="border-b-foreground/40 hover:bg-transparent">
              <TableHead scope="col" className="h-9 text-xs font-medium text-muted-foreground">Tributo</TableHead>
              <TableHead scope="col" className="h-9 text-right text-xs font-medium text-muted-foreground">No XML</TableHead>
              <TableHead scope="col" className="h-9 text-right text-xs font-medium text-muted-foreground">Recalculado</TableHead>
              <TableHead scope="col" className="h-9 text-right text-xs font-medium text-muted-foreground">Diferença</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {TRIBUTOS.filter(([k]) => k !== "is" || it.tributos![k].xml !== null || it.tributos![k].oficial !== null).map(([k, nome]) => {
              const t = it.tributos![k];
              const dv = naoZero(t.deltaValor);
              return (
                <TableRow key={k} className="hover:bg-transparent">
                  <TableHead scope="row" className="h-10 whitespace-normal font-normal">{nome}</TableHead>
                  <TableCell data-label="No XML" className="num h-10 text-right">{moeda(t.xml)}</TableCell>
                  <TableCell data-label="Recalculado" className="num h-10 text-right">{moeda(t.oficial)}</TableCell>
                  <TableCell data-label="Diferença" className={cn("num h-10 text-right", dv && "font-semibold text-danger")}>{moedaComSinal(t.deltaValor)}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      ) : null}
      {temDetalhe ? (
        <Recolhivel titulo="Detalhes do item" resumo="Alíquotas, divergências por campo e memória de cálculo oficial" className="border-t-0">
          <div className="space-y-4 text-sm">
            {it.entrada ? (
              <p className="num text-xs text-muted-foreground">
                NCM {it.entrada.ncm ?? "—"} · CST {it.entrada.cst ?? "—"} · cClassTrib {it.entrada.cClassTrib ?? "—"} · base (vBC) {moeda(it.entrada.vBC)}
                {it.estadoMotor ? ` · estado do motor: ${it.estadoMotor}` : ""}
              </p>
            ) : null}
            {it.origemAliquotas ? <p className="text-xs [overflow-wrap:anywhere]">Origem das alíquotas: {it.origemAliquotas}</p> : null}
            {it.tributos ? (
              <Table className="stack-table">
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead scope="col" className="h-9 text-xs font-medium text-muted-foreground">Tributo</TableHead>
                    <TableHead scope="col" className="h-9 text-right text-xs font-medium text-muted-foreground">Δ p.p. alíquota nominal</TableHead>
                    <TableHead scope="col" className="h-9 text-right text-xs font-medium text-muted-foreground">Δ p.p. alíquota efetiva</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {TRIBUTOS.filter(([k]) => k !== "is" || it.tributos![k].xml !== null || it.tributos![k].oficial !== null).map(([k, nome]) => {
                    const t = it.tributos![k];
                    return (
                      <TableRow key={k} className="hover:bg-transparent">
                        <TableHead scope="row" className="h-9 whitespace-normal font-normal">{nome}</TableHead>
                        <TableCell data-label="Δ p.p. nominal" className={cn("num h-9 text-right", naoZero(t.deltaAliquotaNominalPP) && "font-semibold text-danger")}>{pontosPercentuais(t.deltaAliquotaNominalPP)}</TableCell>
                        <TableCell data-label="Δ p.p. efetiva" className={cn("num h-9 text-right", naoZero(t.deltaAliquotaEfetivaPP) && "font-semibold text-danger")}>{pontosPercentuais(t.deltaAliquotaEfetivaPP)}</TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            ) : null}
            {it.divergencias.length > 0 ? (
              <div>
                <p className="text-xs font-semibold">Campos divergentes ({it.divergencias.length})</p>
                <ul className="mt-1 space-y-1 text-xs">
                  {it.divergencias.map((d) => (
                    <li key={d.campo} className="num whitespace-normal [overflow-wrap:anywhere]">
                      <strong>{d.campo}</strong>: XML {d.xml ?? "ausente"} × oficial {d.oficial ?? "ausente"}
                      {d.delta !== null ? ` (Δ ${d.delta})` : ""}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {comp ? (
              <div data-testid="composicao-base" className="space-y-1 rounded-sm bg-muted p-3 text-xs">
                <p className="font-semibold">Composição da base (informativa — {comp.nota})</p>
                <dl className="num grid grid-cols-[auto_1fr] gap-x-4 gap-y-0.5">
                  {(
                    [
                      ["vProd", comp.vProd],
                      ["vICMS", comp.vICMS],
                      ["vPIS", comp.vPIS],
                      ["vCOFINS", comp.vCOFINS],
                      ["vBC (IBSCBS)", comp.vBC],
                      ["vBC − vProd", comp.diferencaVBCMenosVProd],
                    ] as const
                  ).map(([k, v]) => (
                    <div key={k} className="contents">
                      <dt className="font-sans text-muted-foreground">{k}</dt>
                      <dd className="text-right">{moeda(v)}</dd>
                    </div>
                  ))}
                </dl>
              </div>
            ) : null}
            {memoria.length > 0 ? (
              <div className="space-y-2">
                <p className="text-xs font-semibold">Memória de cálculo oficial</p>
                {memoria.map(([k, v]) => (
                  <div key={k}>
                    <p className="text-xs font-medium uppercase">{k}</p>
                    <pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded-sm bg-muted p-2 text-xs [overflow-wrap:anywhere]">{v}</pre>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        </Recolhivel>
      ) : null}
    </article>
  );
}

export function ResultadoAuditoriaView({ r }: { r: ResultadoAuditoria }) {
  const b = BANNER[r.statusGeral];
  const todosAritmeticos = r.itens.length > 0 && r.itens.every((i) => i.modo === "VERIFICACAO_ARITMETICA" || i.status === "NAO_VERIFICAVEL") && r.itens.some((i) => i.modo === "VERIFICACAO_ARITMETICA");
  const d = r.documento;
  const errosLeiaute = r.achados.flatMap((a) => a.erros ?? []);
  return (
    <section className="space-y-8" aria-labelledby="aud-resultado" data-testid="auditoria-resultado">
      <h2 id="aud-resultado" className="sr-only">
        Resultado da auditoria
      </h2>

      <div role="status" className={cn("rounded-sm border border-l-4 px-5 py-5 md:px-7 md:py-6", b.classe)} data-testid="auditoria-banner" data-status={r.statusGeral}>
        <div className="flex items-start gap-3 md:gap-4">
          <b.Icone className={cn("mt-1.5 size-7 shrink-0 md:size-9", b.cor)} aria-hidden />
          <div className="min-w-0 space-y-2">
            <p className={cn("font-heading text-[2.25rem] leading-none tracking-[-0.02em] md:text-[3.25rem]", b.cor)}>{b.titulo}</p>
            <p className="max-w-2xl text-base text-foreground [overflow-wrap:anywhere]">{r.motivoStatusGeral}</p>
            {todosAritmeticos ? <Chip tone="warn" title={TEXTO_ARITMETICA}>{SELO_ARITMETICA}</Chip> : null}
          </div>
        </div>
      </div>

      <div className="space-y-1 text-sm" data-testid="auditoria-documento">
        <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
          <span className="font-medium">{d?.mod ? `NF-e/NFC-e mod. ${d.mod}` : "Documento"}</span>
          <span className="text-muted-foreground">·</span>
          <span>Emitente <span className="num">{d?.emitenteCnpj ? mascaraCnpj(d.emitenteCnpj) : "—"}</span></span>
          <span className="text-muted-foreground">→</span>
          <span>Destinatário {d?.destinatarioUf ? `(${d.destinatarioUf})` : "—"}</span>
          <span className="text-muted-foreground">·</span>
          <span>Emissão {d?.dhEmi ? dataHoraDocumento(d.dhEmi) : "—"}</span>
        </p>
        <p className="num whitespace-normal break-all text-[0.8125rem] text-muted-foreground">
          {r.chave.chave ? mascaraChave(r.chave.chave) : <span className="font-sans">chave não consta do XML</span>}{" "}
          {r.chave.presente ? (
            r.chave.dvValido ? (
              <Chip tone="ok" className="font-sans">DV válido</Chip>
            ) : (
              <Chip tone="danger" className="font-sans">DV inválido (informado {r.chave.dvInformado}, calculado {r.chave.dvCalculado})</Chip>
            )
          ) : null}
        </p>
      </div>

      {r.achados.length > 0 ? (
        <div className="space-y-2" data-testid="auditoria-achados">
          {r.achados.map((a, i) => (
            <Painel key={i} tone={/INVALID|DIVERG/i.test(a.codigo) ? "danger" : "warn"} titulo={titulo(a.codigo)}>
              <p>{a.mensagem}</p>
              {a.erros && a.erros.length > 0 ? (
                <Recolhivel titulo={`Ver erros de leiaute (${a.erros.length})`} className="border-t-0">
                  <ul className="max-h-60 list-disc space-y-0.5 overflow-auto pl-4 text-xs">
                    {a.erros.map((e, k) => (
                      <li key={k} className="[overflow-wrap:anywhere]">{e}</li>
                    ))}
                  </ul>
                </Recolhivel>
              ) : null}
            </Painel>
          ))}
        </div>
      ) : null}

      <section aria-labelledby="aud-itens" className="space-y-3">
        <h3 id="aud-itens">Itens ({r.itens.length})</h3>
        {r.itens.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum item foi auditado.</p> : null}
        <div className="space-y-5">
          {r.itens.map((it) => (
            <ItemBloco key={it.numero} it={it} />
          ))}
        </div>
      </section>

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

      <div className="border-b border-border">
        <Recolhivel titulo="Detalhes técnicos" resumo="Fato gerador, incidência do IBS, leiaute e proveniência" testId="auditoria-detalhes">
          <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
            <Info t="CRT do emitente" v={d?.emitenteCrt ?? "—"} />
            <Info t="Fato gerador considerado" v={r.fatoGerador.data ? `${dataBr(r.fatoGerador.data)} (${r.fatoGerador.campo})` : "—"} />
            <Info t="Estrutura do XML (leiaute oficial)" v={r.estruturaValida ? "válida contra o XSD" : errosLeiaute.length > 0 ? `fora do leiaute (${errosLeiaute.length} erro(s))` : "fora do leiaute"} />
            <Info
              t="Município de incidência do IBS"
              v={r.incidencia ? `${r.incidencia.municipio ?? "não determinado"}${r.incidencia.campo ? ` (${r.incidencia.campo})` : ""} — ${r.incidencia.explicacao}` : "—"}
            />
          </dl>
          <p className="text-xs text-muted-foreground">
            Proveniência: adapter {r.proveniencia.adapter} · versão da base {r.proveniencia.versaoBase ?? "não retornada pelo motor nesta resposta"} · versão do motor{" "}
            {r.proveniencia.versaoMotor ?? "não retornada pelo motor nesta resposta"}.
          </p>
        </Recolhivel>
      </div>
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
