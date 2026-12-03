"use client";

import { useEffect, useRef, useState } from "react";
import { Download, FileText, Loader2, RefreshCw } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/shared/field";
import { FileDropzone } from "@/components/shared/file-dropzone";
import { PageTitle } from "@/components/shared/page-title";
import { Painel } from "@/components/shared/tone";
import { cn } from "@/lib/utils";

type Fase = { f: "ocioso" } | { f: "baixando"; carregado: number; total: number } | { f: "iniciando" } | { f: "gerando" } | { f: "ok" } | { f: "erro"; mensagem: string };

const MB = 1024 * 1024;

/** Baixa o .wasm com progresso; o renderer o reutiliza do cache HTTP (a rota /wasm é `immutable`). */
async function baixarWasm(onProgress: (carregado: number, total: number) => void): Promise<void> {
  const r = await fetch("/wasm/danfse.wasm");
  if (!r.ok) throw new Error(`Falha ao baixar o gerador oficial (HTTP ${r.status}).`);
  const total = Number(r.headers.get("content-length")) || 0;
  if (!r.body) {
    await r.arrayBuffer();
    return;
  }
  const leitor = r.body.getReader();
  let carregado = 0;
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    carregado += value.length;
    onProgress(carregado, total);
  }
}

function numeroDaNfse(xml: string): string {
  try {
    const doc = new DOMParser().parseFromString(xml, "application/xml");
    const n = doc.getElementsByTagNameNS("*", "nNFSe")[0]?.textContent?.trim();
    const limpo = (n ?? "").replace(/[^A-Za-z0-9_-]/g, "");
    return limpo || "documento";
  } catch {
    return "documento";
  }
}

export function DanfsePage() {
  const [aba, setAba] = useState("arquivo");
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [xmlColado, setXmlColado] = useState("");
  const [canhoto, setCanhoto] = useState(true);
  const [fase, setFase] = useState<Fase>({ f: "ocioso" });
  const [pdf, setPdf] = useState<{ url: string; nome: string; bytes: number } | null>(null);
  const wasmBaixado = useRef(false);
  const urlAtual = useRef<string | null>(null);

  useEffect(
    () => () => {
      if (urlAtual.current) URL.revokeObjectURL(urlAtual.current);
    },
    [],
  );

  async function gerar(recebido?: File) {
    let xml: string;
    try {
      const f = recebido ?? arquivo;
      xml = aba === "arquivo" ? (f ? await f.text() : "") : xmlColado;
    } catch {
      setFase({ f: "erro", mensagem: "Não foi possível ler o arquivo." });
      return;
    }
    if (!xml.trim()) {
      setFase({ f: "erro", mensagem: aba === "arquivo" ? "Selecione o arquivo XML da NFS-e." : "Cole o XML da NFS-e." });
      return;
    }
    try {
      if (!wasmBaixado.current) {
        setFase({ f: "baixando", carregado: 0, total: 0 });
        await baixarWasm((carregado, total) => setFase({ f: "baixando", carregado, total }));
        wasmBaixado.current = true;
      }
      setFase({ f: "iniciando" });
      const { createDanfseRenderer } = await import("@/lib/adapters/danfse");
      const renderer = createDanfseRenderer();
      setFase({ f: "gerando" });
      const bytes = await renderer.gerarPdf(xml, { canhoto });
      const blob = new Blob([new Uint8Array(bytes)], { type: "application/pdf" });
      if (urlAtual.current) URL.revokeObjectURL(urlAtual.current);
      const url = URL.createObjectURL(blob);
      urlAtual.current = url;
      setPdf({ url, nome: `danfse-${numeroDaNfse(xml)}.pdf`, bytes: blob.size });
      setFase({ f: "ok" });
    } catch (e) {
      setFase({ f: "erro", mensagem: e instanceof Error ? e.message : String(e) });
    }
  }

  const ocupado = fase.f === "baixando" || fase.f === "iniciando" || fase.f === "gerando";

  /** Soltar (ou escolher) o arquivo já inicia a geração: sem botão extra. */
  function aoReceberArquivo(f: File) {
    setArquivo(f);
    void gerar(f);
  }

  const mostrarGerar = aba === "colar" || (aba === "arquivo" && arquivo !== null);

  return (
    <div className="space-y-10">
      <PageTitle titulo="DANFSe">
        Solte o XML da NFS-e: o DANFSe (PDF) é gerado com o gerador oficial da Receita Federal, executado no seu navegador. O XML não é enviado ao servidor.
      </PageTitle>

      <section aria-label="XML da NFS-e" className="space-y-5">
        <Tabs value={aba} onValueChange={(v) => setAba(String(v))}>
          <TabsList className="w-full justify-start">
            <TabsTrigger value="arquivo">Arquivo XML</TabsTrigger>
            <TabsTrigger value="colar">Colar XML</TabsTrigger>
          </TabsList>
          <TabsContent value="arquivo" className="pt-5">
            <FileDropzone
              accept=".xml,application/xml,text/xml"
              titulo="Solte o XML da NFS-e aqui"
              descricao="ou clique para escolher o arquivo · .xml · o PDF é gerado ao soltar"
              arquivo={arquivo?.name}
              disabled={ocupado}
              onFile={aoReceberArquivo}
              className="min-h-56"
            />
          </TabsContent>
          <TabsContent value="colar" className="pt-5">
            <Field id="danfse-xml" label="XML da NFS-e">
              <Textarea id="danfse-xml" rows={8} className="font-mono text-xs" spellCheck={false} value={xmlColado} onChange={(e) => setXmlColado(e.target.value)} />
            </Field>
          </TabsContent>
        </Tabs>

        <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
          <input type="checkbox" className="size-[18px] accent-[var(--primary)]" checked={canhoto} onChange={(e) => setCanhoto(e.target.checked)} />
          Incluir canhoto no DANFSe
        </label>

        {mostrarGerar ? (
          <Button
            type="button"
            size={aba === "colar" ? "lg" : "default"}
            variant={aba === "colar" ? "default" : "outline"}
            onClick={() => void gerar()}
            disabled={ocupado}
            data-testid="gerar-danfse"
          >
            {ocupado ? <Loader2 className="animate-spin" aria-hidden /> : aba === "colar" ? <FileText aria-hidden /> : <RefreshCw aria-hidden />}
            {aba === "colar" ? "Gerar DANFSe" : "Gerar novamente"}
          </Button>
        ) : null}

        {fase.f === "baixando" ? (
          <div role="status" className="space-y-1.5 text-sm" data-testid="danfse-progresso">
            <p className="font-medium">Carregando gerador oficial (WASM, cerca de 28 MB — apenas na primeira vez)…</p>
            {fase.total > 0 ? (
              <>
                <progress className="h-1.5 w-full accent-[var(--primary)]" max={fase.total} value={fase.carregado} aria-label="Progresso do download do gerador oficial" />
                <p className="num text-xs text-muted-foreground">
                  {(fase.carregado / MB).toFixed(1)} de {(fase.total / MB).toFixed(1)} MB
                </p>
              </>
            ) : (
              <>
                <progress className="h-1.5 w-full accent-[var(--primary)]" aria-label="Download do gerador oficial em andamento" />
                <p className="num text-xs text-muted-foreground">{(fase.carregado / MB).toFixed(1)} MB baixados</p>
              </>
            )}
          </div>
        ) : null}
        {fase.f === "iniciando" ? (
          <p role="status" className="text-sm font-medium">
            Inicializando o gerador oficial…
          </p>
        ) : null}
        {fase.f === "gerando" ? (
          <p role="status" className="text-sm font-medium">
            Gerando o PDF…
          </p>
        ) : null}
        {fase.f === "erro" ? (
          <Painel tone="danger" role="alert" titulo="Não foi possível gerar o DANFSe">
            <p className="[overflow-wrap:anywhere]" data-testid="danfse-erro">
              {fase.mensagem}
            </p>
          </Painel>
        ) : null}
      </section>

      {pdf ? (
        <section className="space-y-4" data-testid="danfse-resultado" aria-labelledby="danfse-pronto">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <h2 id="danfse-pronto">DANFSe gerado</h2>
            <a href={pdf.url} download={pdf.nome} data-press className={cn(buttonVariants({ variant: "default", size: "lg" }), "max-w-full")} data-testid="danfse-download">
              <Download aria-hidden /> <span className="truncate">Baixar {pdf.nome}</span>
            </a>
          </div>
          <iframe src={pdf.url} title="Pré-visualização do DANFSe" className="h-[75vh] min-h-[28rem] w-full rounded-sm border border-border bg-muted" data-testid="danfse-iframe" />
          <p className="text-xs text-muted-foreground">
            Se a pré-visualização não aparecer no seu navegador, use o botão de download. PDF de {(pdf.bytes / 1024).toFixed(0)} KB.
          </p>
        </section>
      ) : null}
    </div>
  );
}
