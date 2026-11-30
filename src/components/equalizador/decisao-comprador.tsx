"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Field } from "@/components/shared/field";
import { NativeSelect } from "@/components/shared/native-select";
import { Painel } from "@/components/shared/tone";
import type { DecisaoComprador, ResultadoProposta } from "@/lib/procurement/tipos";
import { ROTULO_CLASSE } from "./analise-comum";

export interface ErroDecisao {
  /** Mensagem exibida junto ao campo de justificativa. */
  justificativa?: string;
  /** Qualquer outro erro da API. */
  geral?: string;
}

const CLASSES: DecisaoComprador[] = ["NEGOCIAR", "APOIAR", "MONITORAR", "SUBSTITUIR"];

/**
 * Decisão do comprador (confirma ou troca a sugestão). Ao registrar, o cálculo é reenviado com decisaoComprador/justificativaDecisao;
 * a validação da justificativa é feita pela API e o erro 422 aparece no campo.
 */
export function DecisaoCompradorControle({
  p,
  enviando,
  erro,
  onDecidir,
}: {
  p: ResultadoProposta;
  enviando: boolean;
  erro: ErroDecisao | null;
  onDecidir: (decisao: "" | DecisaoComprador, justificativa: string) => void;
}) {
  const id = `dec${p.indice + 1}`;
  const [decisao, setDecisao] = useState<"" | DecisaoComprador>(p.decisaoComprador?.decisao ?? "");
  const [just, setJust] = useState(p.decisaoComprador?.justificativaDecisao ?? "");
  const registrada = p.decisaoComprador ?? null;

  return (
    <form
      className="space-y-3 rounded-md border border-border bg-muted/30 p-3"
      data-testid={`decisao-${p.indice + 1}`}
      onSubmit={(ev) => {
        ev.preventDefault();
        onDecidir(decisao, just);
      }}
    >
      <h5 className="text-sm font-semibold">Decisão do comprador</h5>
      <Field id={`${id}-sel`} label="Decisão" hint="Substituir é julgamento seu (“sem alternativa viável”): nunca é sugerido pelo portal.">
        <NativeSelect id={`${id}-sel`} value={decisao} onChange={(ev) => setDecisao(ev.target.value as "" | DecisaoComprador)}>
          <option value="">Sem decisão registrada</option>
          {CLASSES.map((c) => (
            <option key={c} value={c}>
              {ROTULO_CLASSE[c]}
            </option>
          ))}
        </NativeSelect>
      </Field>
      <Field
        id={`${id}-just`}
        label="Justificativa da decisão"
        hint="Obrigatória quando a decisão difere da sugestão, quando não há sugestão ou quando for Substituir (mínimo de 5 caracteres). A API valida."
        error={erro?.justificativa ?? null}
      >
        <Textarea id={`${id}-just`} value={just} aria-invalid={erro?.justificativa ? true : undefined} aria-describedby={`${id}-just-hint`} onChange={(ev) => setJust(ev.target.value)} />
      </Field>
      {erro?.geral ? (
        <Painel tone="danger" role="alert" titulo="Não foi possível registrar a decisão">
          <p>{erro.geral}</p>
        </Painel>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" size="sm" disabled={enviando} data-testid={`decisao-${p.indice + 1}-registrar`}>
          {enviando ? <Loader2 className="animate-spin" aria-hidden /> : null}
          {enviando ? "Recalculando…" : decisao === "" ? "Remover decisão" : "Registrar decisão"}
        </Button>
        {registrada ? (
          <p className="text-xs text-muted-foreground" data-testid={`decisao-${p.indice + 1}-registrada`}>
            Registrada: <strong>{ROTULO_CLASSE[registrada.decisao]}</strong>
            {registrada.sugeridaNoMomento ? ` (sugestão no momento: ${ROTULO_CLASSE[registrada.sugeridaNoMomento]})` : " (sem sugestão no momento)"}
          </p>
        ) : null}
      </div>
    </form>
  );
}
