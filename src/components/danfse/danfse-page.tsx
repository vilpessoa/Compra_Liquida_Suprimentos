"use client";

import { useEffect, useRef, useState } from "react";
import { Download, FileText, Loader2 } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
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

  async function gerar() {
    let xml: string;
    try {
      xml = aba === "arquivo" ? (arquivo ? await arquivo.text() : "") : xmlColado;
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

  return (
    <div className="space-y-6">
      <PageTitle titulo="DANFSe">
        Gera o DANFSe (PDF) da NFS-e com o gerador oficial da Receita Federal, executado no seu navegador. O XML não é enviado ao servidor.
      </PageTitle>

      <Card>
        <CardHeader>
          <CardTitle className="text-base font-semibold text-navy">XML da NFS-e</CardTitle>
          <CardDescription>Envie o arquivo ou cole o conteúdo do XML.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <Tabs value={aba} onValueChange={(v) => setAba(String(v))}>
            <TabsList>
              <TabsTrigger value="arquivo">Arquivo XML</TabsTrigger>
              <TabsTrigger value="colar">Colar XML</TabsTrigger>
            </TabsList>
            <TabsContent value="arquivo" className="pt-3">
              <FileDropzone accept=".xml,application/xml,text/xml" titulo="Selecionar XML ou arraste aqui" descricao="Arquivo .xml da NFS-e" arquivo={arquivo?.name} onFile={setArquivo} />
            </TabsContent>
            <TabsContent value="colar" className="pt-3">
              <Field id="danfse-xml" label="XML da NFS-e">
                <Textarea id="danfse-xml" rows={8} className="font-mono text-xs" spellCheck={false} value={xmlColado} onChange={(e) => setXmlColado(e.target.value)} />
              </Field>
            </TabsContent>
          </Tabs>

          <label className="flex cursor-pointer items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={canhoto} onChange={(e) => setCanhoto(e.target.checked)} />
            Incluir canhoto no DANFSe
          </label>

          <Button type="button" size="lg" className="h-10 px-4 text-base" onClick={gerar} disabled={ocupado} data-testid="gerar-danfse">
            {ocupado ? <Loader2 className="animate-spin" aria-hidden /> : <FileText aria-hidden />}
            Gerar DANFSe
          </Button>

          {fase.f === "baixando" ? (
            <div role="status" className="space-y-1.5 text-sm" data-testid="danfse-progresso">
              <p className="font-medium">Carregando gerador oficial (WASM, cerca de 28 MB — apenas na primeira vez)…</p>
              {fase.total > 0 ? (
                <>
                  <progress className="h-2 w-full" max={fase.total} value={fase.carregado} aria-label="Progresso do download do gerador oficial" />
                  <p className="num text-xs text-muted-foreground">
                    {(fase.carregado / MB).toFixed(1)} de {(fase.total / MB).toFixed(1)} MB
                  </p>
                </>
              ) : (
                <>
                  <progress className="h-2 w-full" aria-label="Download do gerador oficial em andamento" />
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
        </CardContent>
      </Card>

      {pdf ? (
        <Card data-testid="danfse-resultado">
          <CardHeader className="flex-row flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-base font-semibold text-navy">DANFSe gerado</CardTitle>
            <a href={pdf.url} download={pdf.nome} className={cn(buttonVariants({ variant: "default" }), "h-9")} data-testid="danfse-download">
              <Download aria-hidden /> Download {pdf.nome}
            </a>
          </CardHeader>
          <CardContent>
            <iframe src={pdf.url} title="Pré-visualização do DANFSe" className="h-[75vh] min-h-[28rem] w-full rounded-lg border border-border bg-muted" data-testid="danfse-iframe" />
            <p className="mt-2 text-xs text-muted-foreground">
              Se a pré-visualização não aparecer no seu navegador, use o botão de download. PDF de {(pdf.bytes / 1024).toFixed(0)} KB.
            </p>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
