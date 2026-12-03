"use client";

import { useRef, useState } from "react";
import { KeyRound, Loader2, RefreshCw, SearchCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { ApiError, apiPostForm, apiPostJson, mensagemDeErro } from "@/components/shared/api";
import type { ConsultaNfeResponse } from "@/components/shared/api-types";
import {
  ALIQUOTAS_VAZIAS,
  AliquotasNominaisFields,
  AvisoBaseSemAliquotasPos2026,
  aliquotasParaApi,
  validarAliquotas,
  type AliquotasForm,
  type ErrosAliquotas,
} from "@/components/shared/aliquotas-nominais";
import { Field } from "@/components/shared/field";
import { FileDropzone } from "@/components/shared/file-dropzone";
import { mascaraChave, soDigitos } from "@/components/shared/format";
import { rolarPara } from "@/components/shared/motion";
import { PageTitle } from "@/components/shared/page-title";
import { Recolhivel } from "@/components/shared/recolhivel";
import { Chip, Painel } from "@/components/shared/tone";
import type { ResultadoAuditoria } from "@/lib/procurement/auditoria";
import { ResultadoAuditoriaView } from "./resultado-auditoria";

const CHAVES_ALIQ = ["cbs", "ibsUf", "ibsMun", "isAdValorem", "isAdRem"] as const;

export function AuditoriaPage() {
  const [aba, setAba] = useState("arquivo");
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [xmlColado, setXmlColado] = useState("");
  const [chave, setChave] = useState("");
  const [informar, setInformar] = useState(false);
  const [aliq, setAliq] = useState<AliquotasForm>(structuredClone(ALIQUOTAS_VAZIAS));
  const [errosAliq, setErrosAliq] = useState<ErrosAliquotas>({});
  const [auditando, setAuditando] = useState(false);
  const [consultando, setConsultando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [erroChave, setErroChave] = useState<string | null>(null);
  const [consulta, setConsulta] = useState<ConsultaNfeResponse | null>(null);
  const [resultado, setResultado] = useState<ResultadoAuditoria | null>(null);
  const areaResultado = useRef<HTMLDivElement>(null);

  function aliquotasValidas(): Record<string, { valor: string; citacao: string }> | null | "erro" {
    if (!informar) return null;
    const e = validarAliquotas(aliq, ["cbs", "ibsUf", "ibsMun"], ["isAdValorem", "isAdRem"]);
    setErrosAliq(e);
    if (Object.keys(e).length > 0) return "erro";
    return aliquotasParaApi(aliq, [...CHAVES_ALIQ]);
  }

  function mostrarErro(e: unknown) {
    if (e instanceof ApiError) {
      const det = e.detalhes?.map((d) => `${d.campo}: ${d.mensagem}`).join(" · ");
      setErro(`${e.codigo ? `${e.codigo}: ` : ""}${e.message}${det ? ` (${det})` : ""}`);
    } else setErro(mensagemDeErro(e));
  }

  async function executar(origem: { arquivo?: File; xml?: string }) {
    setErro(null);
    const a = aliquotasValidas();
    if (a === "erro") {
      setErro("Corrija as alíquotas nominais informadas antes de auditar.");
      return;
    }
    setAuditando(true);
    try {
      let r: ResultadoAuditoria;
      if (origem.arquivo) {
        const fd = new FormData();
        fd.append("file", origem.arquivo);
        if (a) fd.append("aliquotas", JSON.stringify(a));
        r = await apiPostForm<ResultadoAuditoria>("/api/auditar-nfe", fd);
      } else {
        r = await apiPostJson<ResultadoAuditoria>("/api/auditar-nfe", { xml: origem.xml ?? "", ...(a ? { aliquotasNominaisInformadas: a } : {}) });
      }
      setResultado(r);
      requestAnimationFrame(() => rolarPara(areaResultado.current, "start"));
      // Nota de 2027 em diante: a conferência plena exige as alíquotas nominais — oferece o campo sem exigir nada antes.
      if ((r.fatoGerador.data ?? "") >= "2027-01-01") setInformar(true);
    } catch (e) {
      setResultado(null);
      mostrarErro(e);
    } finally {
      setAuditando(false);
    }
  }

  async function auditar() {
    if (aba === "arquivo") {
      if (!arquivo) return setErro("Selecione o arquivo XML da NF-e.");
      return executar({ arquivo });
    }
    if (aba === "colar") {
      if (!xmlColado.trim()) return setErro("Cole o XML da NF-e.");
      return executar({ xml: xmlColado });
    }
  }

  /** Soltar (ou escolher) o arquivo já inicia a auditoria: sem botão extra. */
  function aoReceberArquivo(f: File) {
    setArquivo(f);
    void executar({ arquivo: f });
  }

  async function consultar() {
    setErroChave(null);
    setConsulta(null);
    const d = soDigitos(chave);
    if (d.length !== 44) {
      setErroChave(`A chave de acesso deve ter 44 dígitos (informados: ${d.length}).`);
      return;
    }
    setConsultando(true);
    try {
      const r = await apiPostJson<ConsultaNfeResponse>("/api/consultar-nfe", { chave: d });
      setConsulta(r);
      if (r.configurado && r.status === "OK" && r.xml) {
        setXmlColado(r.xml);
        await executar({ xml: r.xml });
      }
    } catch (e) {
      setErroChave(e instanceof ApiError ? `${e.codigo ? `${e.codigo}: ` : ""}${e.message}` : mensagemDeErro(e));
    } finally {
      setConsultando(false);
    }
  }

  const mostrarAuditar = aba === "colar" || (aba === "arquivo" && arquivo !== null);

  return (
    <div className="space-y-10">
      <PageTitle titulo="Auditoria de NF-e">
        Solte o XML de uma NF-e: o portal confere, item a item, os valores de CBS/IBS/IS declarados contra o recálculo do motor oficial. A NF-e não é armazenada.
      </PageTitle>

      <section aria-label="Documento a auditar" className="space-y-5">
        <Tabs value={aba} onValueChange={(v) => setAba(String(v))}>
          <TabsList className="w-full justify-start">
            <TabsTrigger value="arquivo">Arquivo XML</TabsTrigger>
            <TabsTrigger value="colar">Colar XML</TabsTrigger>
            <TabsTrigger value="chave">Chave de acesso</TabsTrigger>
          </TabsList>
          <TabsContent value="arquivo" className="pt-5">
            <FileDropzone
              accept=".xml,application/xml,text/xml"
              titulo="Solte o XML da NF-e aqui"
              descricao="ou clique para escolher o arquivo · .xml, até 5 MB · a auditoria começa ao soltar"
              arquivo={arquivo?.name}
              disabled={auditando}
              onFile={aoReceberArquivo}
              className="min-h-56"
            />
          </TabsContent>
          <TabsContent value="colar" className="pt-5">
            <Field id="aud-xml" label="XML da NF-e">
              <Textarea id="aud-xml" rows={8} className="font-mono text-xs" spellCheck={false} value={xmlColado} onChange={(e) => setXmlColado(e.target.value)} />
            </Field>
          </TabsContent>
          <TabsContent value="chave" className="space-y-4 pt-5">
            <Field id="aud-chave" label="Chave de acesso (44 dígitos)" hint="A chave é validada (tamanho e dígito verificador). A consulta do XML por chave depende de integração externa configurada no servidor." error={erroChave}>
              <Input
                id="aud-chave"
                inputMode="numeric"
                autoComplete="off"
                placeholder="0000 0000 0000 0000 0000 0000 0000 0000 0000 0000 0000"
                className="num"
                value={chave}
                aria-invalid={erroChave ? true : undefined}
                onChange={(e) => setChave(mascaraChave(e.target.value))}
              />
            </Field>
            <Button type="button" onClick={consultar} disabled={consultando || auditando}>
              {consultando ? <Loader2 className="animate-spin" aria-hidden /> : <KeyRound aria-hidden />}
              {consultando ? "Consultando…" : "Consultar NF-e pela chave"}
            </Button>
            {consulta && !consulta.configurado ? (
              <Painel tone="warn" role="status" titulo="Consulta por chave não configurada neste ambiente">
                <p data-testid="consulta-nao-configurada">
                  As variáveis <code>NFE_API_URL</code> e <code>NFE_API_KEY</code> não estão configuradas. {consulta.mensagem}
                </p>
                <p>
                  A chave <span className="num font-medium">{mascaraChave(consulta.chave)}</span> é válida (44 dígitos e dígito verificador conferido).
                </p>
              </Painel>
            ) : null}
            {consulta?.configurado && consulta.status === "INDETERMINADO" ? (
              <Painel tone="warn" role="status" titulo={`INDETERMINADO — consulta por chave (${consulta.codigo})`}>
                <p>{consulta.mensagem}</p>
                {consulta.acao ? <p className="font-medium">Ação: {consulta.acao}</p> : null}
              </Painel>
            ) : null}
            {consulta?.configurado && consulta.status === "OK" ? (
              <p className="text-sm">
                <Chip tone="ok">Chave válida</Chip> XML obtido pela consulta e auditado abaixo.
              </p>
            ) : null}
          </TabsContent>
        </Tabs>

        {auditando ? (
          <p role="status" className="flex items-center gap-2 text-sm font-medium" data-testid="auditoria-progresso">
            <Loader2 className="size-4 animate-spin text-primary" aria-hidden /> Auditando{arquivo && aba === "arquivo" ? ` ${arquivo.name}` : ""}…
          </p>
        ) : null}

        {mostrarAuditar ? (
          <Button
            type="button"
            size={aba === "colar" ? "lg" : "default"}
            variant={aba === "colar" ? "default" : "outline"}
            onClick={auditar}
            disabled={auditando}
            data-testid="auditar"
          >
            {auditando ? <Loader2 className="animate-spin" aria-hidden /> : aba === "colar" ? <SearchCheck aria-hidden /> : <RefreshCw aria-hidden />}
            {auditando ? "Auditando…" : aba === "colar" ? "Auditar NF-e" : "Auditar novamente"}
          </Button>
        ) : null}

        {erro ? (
          <Painel tone="danger" role="alert" titulo="Não foi possível auditar">
            <p data-testid="auditoria-erro">{erro}</p>
          </Painel>
        ) : null}

        <Recolhivel
          titulo="Informar alíquotas nominais"
          resumo="Só para NF-e com emissão em 2027 ou depois; em 2026 as alíquotas vêm da base oficial"
          abrirSe={informar}
          testId="auditoria-aliquotas"
        >
          <label className="flex min-h-11 cursor-pointer items-start gap-3 text-sm">
            <input type="checkbox" className="mt-0.5 size-[18px] shrink-0 accent-[var(--primary)]" checked={informar} onChange={(e) => setInformar(e.target.checked)} />
            <span>
              <span className="font-medium">Usar alíquotas nominais informadas por mim</span>
              <span className="block text-xs text-muted-foreground">
                Sem esta opção, notas de 2027+ são conferidas apenas aritmeticamente, com as alíquotas do próprio XML. Depois de preencher, use “Auditar novamente”.
              </span>
            </span>
          </label>
          {informar ? (
            <div className="space-y-3">
              <AvisoBaseSemAliquotasPos2026 />
              <AliquotasNominaisFields idBase="aud-aliq" valor={aliq} onChange={setAliq} chaves={[...CHAVES_ALIQ]} obrigatorias={["cbs", "ibsUf", "ibsMun"]} erros={errosAliq} />
            </div>
          ) : null}
        </Recolhivel>
      </section>

      <div ref={areaResultado} className="scroll-mt-6">
        {resultado ? <ResultadoAuditoriaView r={resultado} /> : null}
      </div>
    </div>
  );
}
