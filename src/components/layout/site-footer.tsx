"use client";

import { Info } from "lucide-react";
import { useHealth } from "@/components/shared/use-health";

const REPOS = [
  { nome: "calculadora-rtc-regime-regular", url: "https://github.com/ReceitaFederal/calculadora-rtc-regime-regular" },
  { nome: "calculadora-rtc-simples-nacional", url: "https://github.com/ReceitaFederal/calculadora-rtc-simples-nacional" },
  { nome: "calculadora-rtc-gerador-danfse", url: "https://github.com/ReceitaFederal/calculadora-rtc-gerador-danfse" },
];

export function SiteFooter() {
  const h = useHealth();
  let versao: string;
  if (h.estado === "carregando") versao = "consultando versão da base e do motor…";
  else if (h.estado === "erro") versao = `versão da base/motor indisponível (GET /api/health falhou: ${h.mensagem})`;
  else {
    const p = h.dados.proveniencia;
    versao = `base oficial ${p.fonte} @ ${p.versao} · fonte de dados: ${h.dados.adapters.dadosReferencia} · motor regime regular: ${h.dados.adapters.motorRegimeRegular} · motor Simples Nacional: ${h.dados.adapters.motorSimples}`;
  }
  return (
    <footer className="mt-10 border-t border-border bg-card text-sm text-muted-foreground">
      <div className="mx-auto grid w-full max-w-[1400px] gap-3 px-4 py-5 md:px-6">
        <p className="flex items-start gap-2 text-foreground">
          <Info className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
          <span>
            Simulação e apoio à decisão: não substitui a apuração fiscal nem a consulta ao documento oficial. Nenhum dado é armazenado pelo portal —
            arquivos e textos enviados são processados e descartados (a sessão do navegador guarda apenas o estado da tela, até fechar a aba).
          </span>
        </p>
        <p>
          Os cálculos seguem os repositórios públicos da Receita Federal, sob Licença MIT:{" "}
          {REPOS.map((r, i) => (
            <span key={r.nome}>
              <a href={r.url} target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline underline-offset-2">
                {r.nome}
              </a>
              {i < REPOS.length - 1 ? ", " : "."}
            </span>
          ))}
        </p>
        <p data-testid="versao-base" className="[overflow-wrap:anywhere]">
          Versão: {versao}
        </p>
      </div>
    </footer>
  );
}
