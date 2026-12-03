"use client";

import { useMemo, useState } from "react";
import { Loader2, Sparkles, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { apiGet, apiPostForm, apiPostJson, mensagemDeErro } from "@/components/shared/api";
import type { NcmNbsResponse, ParseQuoteResponse, CampoExtraidoUI, Uf } from "@/components/shared/api-types";
import { FileDropzone } from "@/components/shared/file-dropzone";
import { mascaraCnpj, normalizarDecimal, soDigitos } from "@/components/shared/format";
import { NativeSelect } from "@/components/shared/native-select";
import { Field } from "@/components/shared/field";
import { Chip, Painel } from "@/components/shared/tone";
import type { NcmNbsEscolhido, RegimeForm } from "./estado";

export interface DadosImportados {
  fornecedor?: string;
  cnpj?: string;
  uf?: string;
  regime?: RegimeForm;
  itens: Array<Partial<{ descricao: string; quantidade: string; unidade: string; valorUnitario: string; ncmNbs: NcmNbsEscolhido }>>;
}

interface LinhaCampo {
  id: string;
  rotulo: string;
  campo: CampoExtraidoUI;
  alerta?: string;
}

const EXTENSOES = ".pdf,.xlsx,.xls,.csv,.docx";

export function ImportarProposta({
  data,
  numPropostas,
  ufs,
  onAplicar,
}: {
  data: string;
  numPropostas: number;
  ufs: Uf[];
  onAplicar: (indice: number, dados: DadosImportados) => void;
}) {
  const [texto, setTexto] = useState("");
  const [arquivo, setArquivo] = useState<File | null>(null);
  const [aba, setAba] = useState<string>("texto");
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [resp, setResp] = useState<ParseQuoteResponse | null>(null);
  const [marcados, setMarcados] = useState<Set<string>>(new Set());
  const [destino, setDestino] = useState(0);
  const [aplicando, setAplicando] = useState(false);
  const [aberto, setAberto] = useState(false);

  const linhas = useMemo<LinhaCampo[]>(() => {
    if (!resp) return [];
    const p = resp.proposta;
    const out: LinhaCampo[] = [
      { id: "fornecedor", rotulo: "Fornecedor", campo: p.fornecedor },
      { id: "cnpj", rotulo: "CNPJ", campo: p.cnpj },
      { id: "uf", rotulo: "UF do fornecedor", campo: p.uf },
      { id: "regime", rotulo: "Regime tributário do fornecedor", campo: p.regimeTributario },
    ];
    p.itens.forEach((it, i) => {
      out.push(
        { id: `i${i}.descricao`, rotulo: `Item ${i + 1} — descrição`, campo: it.descricao },
        { id: `i${i}.ncm`, rotulo: `Item ${i + 1} — NCM`, campo: it.ncm, alerta: "Será conferido na base oficial na data informada." },
        { id: `i${i}.nbs`, rotulo: `Item ${i + 1} — NBS`, campo: it.nbs, alerta: "Será conferido na base oficial na data informada." },
        { id: `i${i}.quantidade`, rotulo: `Item ${i + 1} — quantidade`, campo: it.quantidade },
        { id: `i${i}.unidade`, rotulo: `Item ${i + 1} — unidade`, campo: it.unidade },
        {
          id: `i${i}.valorUnitario`,
          rotulo: `Item ${i + 1} — valor unitário`,
          campo: it.valorUnitario,
          alerta: "Confirme que o valor está SEM CBS/IBS antes de aplicar.",
        },
      );
    });
    return out;
  }, [resp]);

  async function extrair() {
    setErro(null);
    setResp(null);
    setMarcados(new Set());
    setCarregando(true);
    try {
      let r: ParseQuoteResponse;
      if (aba === "arquivo") {
        if (!arquivo) throw new Error("Selecione um arquivo (.pdf, .xlsx, .xls, .csv ou .docx).");
        const fd = new FormData();
        fd.append("file", arquivo);
        r = await apiPostForm<ParseQuoteResponse>("/api/parse-quote", fd);
      } else {
        if (!texto.trim()) throw new Error("Cole o texto da proposta ou e-mail.");
        r = await apiPostJson<ParseQuoteResponse>("/api/parse-quote", { texto });
      }
      setResp(r);
    } catch (e) {
      setErro(mensagemDeErro(e));
    } finally {
      setCarregando(false);
    }
  }

  function alternar(id: string, v: boolean) {
    setMarcados((m) => {
      const n = new Set(m);
      if (v) n.add(id);
      else n.delete(id);
      return n;
    });
  }

  const encontradas = linhas.filter((l) => l.campo.valor !== null && l.campo.valor !== "");

  async function aplicar() {
    if (!resp) return;
    setAplicando(true);
    try {
      const sel = (id: string) => marcados.has(id);
      const val = (id: string) => linhas.find((l) => l.id === id)?.campo.valor ?? null;
      const dados: DadosImportados = { itens: [] };
      const avisos: string[] = [];
      if (sel("fornecedor") && val("fornecedor")) dados.fornecedor = String(val("fornecedor"));
      if (sel("cnpj") && val("cnpj")) dados.cnpj = mascaraCnpj(String(val("cnpj")));
      if (sel("uf") && val("uf")) {
        const uf = String(val("uf")).trim().toUpperCase();
        if (ufs.some((u) => u.sigla === uf)) dados.uf = uf;
        else avisos.push(`UF “${uf}” não consta da tabela oficial: não aplicada.`);
      }
      if (sel("regime") && val("regime")) dados.regime = val("regime") as RegimeForm;
      for (let i = 0; i < resp.proposta.itens.length; i++) {
        const it: DadosImportados["itens"][number] = {};
        if (sel(`i${i}.descricao`) && val(`i${i}.descricao`)) it.descricao = String(val(`i${i}.descricao`));
        if (sel(`i${i}.unidade`) && val(`i${i}.unidade`)) it.unidade = String(val(`i${i}.unidade`));
        for (const campo of ["quantidade", "valorUnitario"] as const) {
          if (sel(`i${i}.${campo}`) && val(`i${i}.${campo}`)) {
            const bruto = String(val(`i${i}.${campo}`));
            it[campo] = normalizarDecimal(bruto) ?? bruto;
          }
        }
        for (const tipo of ["ncm", "nbs"] as const) {
          if (sel(`i${i}.${tipo}`) && val(`i${i}.${tipo}`)) {
            const cod = soDigitos(String(val(`i${i}.${tipo}`)));
            if (!data) {
              avisos.push(`Informe a data do fato gerador para conferir o ${tipo.toUpperCase()} ${cod} na base oficial.`);
              continue;
            }
            try {
              const r = await apiGet<NcmNbsResponse>(`/api/referencia/ncm-nbs?q=${cod}&data=${data}&limite=20`);
              const achado = r.itens.find((x) => x.codigo === cod && x.completo);
              if (achado) it.ncmNbs = { codigo: achado.codigo, descricao: achado.descricao, tipo: achado.tipo };
              else avisos.push(`${tipo.toUpperCase()} ${cod} não consta como código completo vigente na data informada: escolha-o pela busca.`);
            } catch (e) {
              avisos.push(`Falha ao conferir ${tipo.toUpperCase()} ${cod}: ${mensagemDeErro(e)}`);
            }
          }
        }
        dados.itens.push(it);
      }
      onAplicar(destino, dados);
      toast.success(`Campos confirmados aplicados na proposta ${destino + 1}.`);
      for (const a of avisos) toast.warning(a);
    } finally {
      setAplicando(false);
    }
  }

  return (
    <>
      <Button type="button" variant="ghost" onClick={() => setAberto(true)} data-testid="importar-abrir">
        <Upload aria-hidden /> Importar de arquivo ou e-mail
      </Button>
      <Dialog open={aberto} onOpenChange={setAberto}>
        <DialogContent className="sm:max-w-2xl" data-testid="importar-proposta">
          <DialogHeader>
            <DialogTitle>Importar proposta</DialogTitle>
            <DialogDescription>
              Cole o texto de um e-mail/proposta ou envie um arquivo. Nada é preenchido sozinho: você confirma cada campo antes de aplicar. Campos não encontrados ficam
              vazios.
            </DialogDescription>
          </DialogHeader>
          <div className="min-w-0 space-y-4">
        <Tabs value={aba} onValueChange={(v) => setAba(String(v))}>
          <TabsList className="w-full justify-start">
            <TabsTrigger value="texto">Colar texto/e-mail</TabsTrigger>
            <TabsTrigger value="arquivo">Upload de arquivo</TabsTrigger>
          </TabsList>
          <TabsContent value="texto" className="pt-3">
            <Field id="imp-texto" label="Texto da proposta">
              <Textarea id="imp-texto" rows={5} value={texto} onChange={(e) => setTexto(e.target.value)} />
            </Field>
          </TabsContent>
          <TabsContent value="arquivo" className="pt-3">
            <FileDropzone
              accept={EXTENSOES}
              titulo="Selecionar arquivo ou arraste aqui"
              descricao="PDF, XLSX, XLS, CSV ou DOCX (até 5 MB)"
              arquivo={arquivo?.name}
              onFile={setArquivo}
            />
          </TabsContent>
        </Tabs>
        <Button type="button" onClick={extrair} disabled={carregando}>
          {carregando ? <Loader2 className="animate-spin" aria-hidden /> : <Sparkles aria-hidden />}
          {carregando ? "Extraindo…" : "Extrair dados da proposta"}
        </Button>
        {erro ? (
          <Painel tone="danger" role="alert" titulo="Não foi possível extrair">
            <p>{erro}</p>
          </Painel>
        ) : null}

        {resp ? (
          <div className="space-y-4" data-testid="importar-resultado">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-medium">Extraído por:</span>
              <Chip tone={resp.adapter.tipo === "ia" ? "info" : "neutral"} title={`adapter: ${resp.adapter.id}`}>
                {resp.adapter.rotulo}
              </Chip>
              <span className="text-xs text-muted-foreground">Revise: o extrator nunca infere valores; cada campo traz o trecho de origem.</span>
            </div>
            {resp.proposta.avisos.length > 0 ? (
              <Painel tone="warn" titulo="Avisos do extrator">
                <ul className="list-disc space-y-0.5 pl-4">
                  {resp.proposta.avisos.map((a, i) => (
                    <li key={i}>{a}</li>
                  ))}
                </ul>
              </Painel>
            ) : null}

            {encontradas.length === 0 ? (
              <Painel tone="warn" titulo="Nenhum campo foi encontrado no texto">
                <p>Preencha a proposta manualmente.</p>
              </Painel>
            ) : (
              <>
                <div className="flex flex-wrap items-end gap-3">
                  <Field id="imp-destino" label="Aplicar na proposta" className="w-40">
                    <NativeSelect id="imp-destino" value={destino} onChange={(e) => setDestino(Number(e.target.value))}>
                      {Array.from({ length: numPropostas }, (_, i) => (
                        <option key={i} value={i}>
                          Proposta {i + 1}
                        </option>
                      ))}
                    </NativeSelect>
                  </Field>
                  <Button type="button" variant="outline" onClick={() => setMarcados(new Set(encontradas.map((l) => l.id)))}>
                    Confirmar todos os campos encontrados
                  </Button>
                  <Button type="button" variant="ghost" onClick={() => setMarcados(new Set())}>
                    Limpar confirmações
                  </Button>
                </div>
                <ul className="divide-y divide-border rounded-sm border border-border" aria-label="Campos extraídos">
                  {linhas.map((l) => {
                    const vazio = l.campo.valor === null || l.campo.valor === "";
                    const cid = `imp-${l.id}`;
                    return (
                      <li key={l.id} className="flex gap-3 px-3 py-2.5 text-sm">
                        <input
                          id={cid}
                          type="checkbox"
                          className="mt-1 size-[18px] shrink-0 accent-[var(--primary)]"
                          disabled={vazio}
                          checked={marcados.has(l.id)}
                          onChange={(e) => alternar(l.id, e.target.checked)}
                        />
                        <label htmlFor={cid} className="min-w-0 flex-1 cursor-pointer">
                          <span className="block text-xs font-medium text-muted-foreground">{l.rotulo}</span>
                          {vazio ? (
                            <span className="text-muted-foreground">não encontrado — ficará vazio</span>
                          ) : (
                            <>
                              <span className="block font-semibold [overflow-wrap:anywhere]">{String(l.campo.valor)}</span>
                              {l.campo.trecho ? (
                                <span className="mt-0.5 block text-xs text-muted-foreground [overflow-wrap:anywhere]">Trecho de origem: “{l.campo.trecho}”</span>
                              ) : null}
                              {l.alerta ? <span className="mt-0.5 block text-xs font-medium text-warning">{l.alerta}</span> : null}
                            </>
                          )}
                        </label>
                      </li>
                    );
                  })}
                </ul>
                <Button type="button" onClick={aplicar} disabled={marcados.size === 0 || aplicando}>
                  {aplicando ? <Loader2 className="animate-spin" aria-hidden /> : null}
                  Aplicar {marcados.size} campo(s) confirmado(s) na proposta {destino + 1}
                </Button>
              </>
            )}
          </div>
        ) : null}
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
