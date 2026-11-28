"use client";

import { useId, useRef, useState } from "react";
import { FileUp } from "lucide-react";
import { cn } from "@/lib/utils";

/** Área de arrastar-e-soltar com <input type=file> real (acessível por teclado). */
export function FileDropzone({
  accept,
  onFile,
  disabled,
  titulo,
  descricao,
  arquivo,
}: {
  accept: string;
  onFile: (f: File) => void;
  disabled?: boolean;
  titulo: string;
  descricao: string;
  arquivo?: string | null;
}) {
  const id = useId();
  const ref = useRef<HTMLInputElement>(null);
  const [sobre, setSobre] = useState(false);
  const aceitas = accept.split(",").map((s) => s.trim().toLowerCase());

  function receber(f: File | undefined) {
    if (!f) return;
    onFile(f);
    if (ref.current) ref.current.value = "";
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setSobre(true);
      }}
      onDragLeave={() => setSobre(false)}
      onDrop={(e) => {
        e.preventDefault();
        setSobre(false);
        if (disabled) return;
        const f = e.dataTransfer.files?.[0];
        if (f && aceitas.some((ext) => f.name.toLowerCase().endsWith(ext))) receber(f);
        else if (f) receber(f); // a validação do formato é feita pelo chamador/servidor com mensagem própria
      }}
      className={cn(
        "flex flex-col items-center gap-2 rounded-lg border-2 border-dashed border-input bg-muted/40 p-5 text-center transition-colors",
        sobre && "border-ring bg-accent",
        disabled && "opacity-60",
      )}
    >
      <FileUp className="size-6 text-muted-foreground" aria-hidden />
      <label htmlFor={id} className="cursor-pointer text-sm font-semibold text-primary underline-offset-4 hover:underline focus-within:underline">
        {titulo}
      </label>
      <input
        ref={ref}
        id={id}
        type="file"
        accept={accept}
        disabled={disabled}
        onChange={(e) => receber(e.target.files?.[0])}
        className="sr-only"
      />
      <p className="text-xs text-muted-foreground">{descricao}</p>
      {arquivo ? <p className="max-w-full truncate text-sm font-medium [overflow-wrap:anywhere]">Arquivo: {arquivo}</p> : null}
    </div>
  );
}
