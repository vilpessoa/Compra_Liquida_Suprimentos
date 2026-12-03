"use client";

import { useEffect, useId, useRef, useState } from "react";
import { Loader2, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { apiGet, mensagemDeErro } from "@/components/shared/api";
import type { NcmNbsResponse } from "@/components/shared/api-types";
import { Chip } from "@/components/shared/tone";
import type { NcmNbsEscolhido } from "./estado";

/** Combobox de busca em /api/referencia/ncm-nbs (códigos e descrições vigentes na data). Só códigos completos são selecionáveis. */
export function NcmCombobox({
  id,
  data,
  valor,
  onChange,
  invalido,
}: {
  id: string;
  data: string;
  valor: NcmNbsEscolhido | null;
  onChange: (v: NcmNbsEscolhido | null) => void;
  invalido?: boolean;
}) {
  const listId = useId();
  const [termo, setTermo] = useState("");
  const [aberto, setAberto] = useState(false);
  const [carregando, setCarregando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [opcoes, setOpcoes] = useState<NcmNbsEscolhido[]>([]);
  const [ativa, setAtiva] = useState(0);
  const [buscou, setBuscou] = useState(false);
  const raiz = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (valor || termo.trim().length < 2 || !data) {
      setOpcoes([]);
      setBuscou(false);
      return;
    }
    const ac = new AbortController();
    const t = setTimeout(() => {
      setCarregando(true);
      setErro(null);
      apiGet<NcmNbsResponse>(`/api/referencia/ncm-nbs?q=${encodeURIComponent(termo.trim())}&data=${data}&limite=50`, ac.signal)
        .then((r) => {
          setOpcoes(r.itens.filter((x) => x.completo).map((x) => ({ codigo: x.codigo, descricao: x.descricao, tipo: x.tipo })));
          setAtiva(0);
          setBuscou(true);
          setAberto(true);
        })
        .catch((e: unknown) => {
          if (!ac.signal.aborted) {
            setErro(mensagemDeErro(e));
            setOpcoes([]);
          }
        })
        .finally(() => {
          if (!ac.signal.aborted) setCarregando(false);
        });
    }, 300);
    return () => {
      clearTimeout(t);
      ac.abort();
    };
  }, [termo, data, valor]);

  useEffect(() => {
    function fora(e: MouseEvent) {
      if (raiz.current && !raiz.current.contains(e.target as Node)) setAberto(false);
    }
    document.addEventListener("mousedown", fora);
    return () => document.removeEventListener("mousedown", fora);
  }, []);

  function escolher(o: NcmNbsEscolhido) {
    onChange(o);
    setTermo("");
    setAberto(false);
  }

  if (valor) {
    return (
      <div className="flex min-w-0 items-start justify-between gap-2 rounded-md border border-input bg-card py-2 pl-3 pr-2" id={id} data-testid="ncm-escolhido">
        <div className="min-w-0 text-sm">
          <Chip tone="info">{valor.tipo}</Chip> <span className="num font-semibold">{valor.codigo}</span>
          <p className="mt-1 text-xs text-muted-foreground [overflow-wrap:anywhere]">{valor.descricao}</p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => onChange(null)} aria-label={`Trocar ${valor.tipo} ${valor.codigo}`}>
          <X aria-hidden /> Trocar
        </Button>
      </div>
    );
  }

  return (
    <div ref={raiz} className="relative">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
        <Input
          id={id}
          role="combobox"
          aria-expanded={aberto}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={aberto && opcoes[ativa] ? `${listId}-${ativa}` : undefined}
          aria-invalid={invalido ? true : undefined}
          autoComplete="off"
          disabled={!data}
          placeholder={data ? "Digite o código ou parte da descrição (mín. 2 caracteres)" : "Informe antes a data do fato gerador"}
          className="pl-9"
          value={termo}
          onChange={(e) => {
            setTermo(e.target.value);
            setAberto(true);
          }}
          onFocus={() => setAberto(true)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setAtiva((a) => Math.min(a + 1, opcoes.length - 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setAtiva((a) => Math.max(a - 1, 0));
            } else if (e.key === "Enter" && aberto && opcoes[ativa]) {
              e.preventDefault();
              escolher(opcoes[ativa]);
            } else if (e.key === "Escape") setAberto(false);
          }}
        />
        {carregando ? <Loader2 className="absolute top-1/2 right-2.5 size-4 -translate-y-1/2 animate-spin text-muted-foreground" aria-label="Buscando" /> : null}
      </div>
      {erro ? (
        <p role="alert" className="mt-1 text-xs font-medium text-danger">
          {erro}
        </p>
      ) : null}
      {aberto && !erro && buscou ? (
        <ul
          id={listId}
          role="listbox"
          aria-label="Resultados da busca de NCM/NBS"
          className="absolute z-30 mt-1 max-h-72 w-full overflow-auto rounded-md border border-border bg-popover p-1 shadow-[0_18px_40px_-18px_oklch(0.2_0.03_235/0.4)]"
        >
          {opcoes.length === 0 ? (
            <li role="presentation" className="px-2 py-2 text-sm text-muted-foreground">
              Nenhum NCM/NBS completo vigente em {data.split("-").reverse().join("/")} para “{termo.trim()}”.
            </li>
          ) : (
            opcoes.map((o, i) => (
              <li
                key={`${o.tipo}-${o.codigo}`}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === ativa}
                onMouseDown={(e) => {
                  e.preventDefault();
                  escolher(o);
                }}
                onMouseEnter={() => setAtiva(i)}
                className={`min-h-11 cursor-pointer rounded-sm px-2.5 py-2 text-sm ${i === ativa ? "bg-accent" : ""}`}
              >
                <span className="num font-semibold">{o.codigo}</span> <span className="text-xs text-muted-foreground">({o.tipo})</span>
                <span className="block text-xs text-muted-foreground [overflow-wrap:anywhere]">{o.descricao}</span>
              </li>
            ))
          )}
        </ul>
      ) : null}
    </div>
  );
}
