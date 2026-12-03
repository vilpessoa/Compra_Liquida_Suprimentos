"use client";

import { useHealth } from "@/components/shared/use-health";

const REPOS = [
  { nome: "calculadora-rtc-regime-regular", url: "https://github.com/ReceitaFederal/calculadora-rtc-regime-regular" },
  { nome: "calculadora-rtc-simples-nacional", url: "https://github.com/ReceitaFederal/calculadora-rtc-simples-nacional" },
  { nome: "calculadora-rtc-gerador-danfse", url: "https://github.com/ReceitaFederal/calculadora-rtc-gerador-danfse" },
];

export function SiteFooter() {
  const h = useHealth();
  let base: string;
  let motores: string | null = null;
  if (h.estado === "carregando") base = "consultando versão da base e do motor…";
  else if (h.estado === "erro") base = `versão da base/motor indisponível (GET /api/health falhou: ${h.mensagem})`;
  else {
    const p = h.dados.proveniencia;
    base = `base oficial ${p.fonte} @ ${p.versao}`;
    motores = `fonte de dados: ${h.dados.adapters.dadosReferencia} · motor regime regular: ${h.dados.adapters.motorRegimeRegular} · motor Simples Nacional: ${h.dados.adapters.motorSimples}`;
  }
  return (
    <footer className="no-print mt-16 border-t border-border text-xs leading-relaxed text-muted-foreground print:hidden">
      <div className="mx-auto w-full max-w-[1200px] px-4 py-4 md:px-8">
        <p>
          Simulação e apoio à decisão: não substitui a apuração fiscal. Nenhum dado é armazenado pelo portal.{" "}
          <span data-testid="versao-base" className="[overflow-wrap:anywhere]">
            Versão: {base}
          </span>
        </p>
        <details className="group">
          <summary className="inline-flex min-h-11 cursor-pointer items-center font-medium text-primary underline-offset-4 hover:underline [&::-webkit-details-marker]:hidden">
            Sobre os dados
          </summary>
          <div className="max-w-3xl space-y-2 pb-3">
            <p>
              Arquivos e textos enviados são processados e descartados; a sessão do navegador guarda apenas o estado da tela, até fechar a aba. Os cálculos seguem os
              repositórios públicos da Receita Federal, sob Licença MIT:{" "}
              {REPOS.map((r, i) => (
                <span key={r.nome}>
                  <a href={r.url} target="_blank" rel="noopener noreferrer" className="font-medium text-primary underline underline-offset-2">
                    {r.nome}
                  </a>
                  {i < REPOS.length - 1 ? ", " : "."}
                </span>
              ))}
            </p>
            {motores ? <p className="[overflow-wrap:anywhere]">{motores}</p> : null}
          </div>
        </details>
      </div>
    </footer>
  );
}
