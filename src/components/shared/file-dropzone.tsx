"use client";

import { useId, useRef, useState } from "react";
import { FileUp, FileCheck } from "lucide-react";
import { cn } from "@/lib/utils";

/** Área única de arrastar-e-soltar. O <input type=file> real cobre a área toda (clique, teclado e leitor de tela). */
export function FileDropzone({
  accept,
  onFile,
  disabled,
  titulo,
  descricao,
  arquivo,
  className,
}: {
  accept: string;
  onFile: (f: File) => void;
  disabled?: boolean;
  titulo: string;
  descricao: string;
  arquivo?: string | null;
  className?: string;
}) {
  const id = useId();
  const ref = useRef<HTMLInputElement>(null);
  const [sobre, setSobre] = useState(false);

  function receber(f: File | undefined) {
    if (!f) return;
    onFile(f);
    if (ref.current) ref.current.value = "";
  }

  return (
    <label
      htmlFor={id}
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setSobre(true);
      }}
      onDragLeave={() => setSobre(false)}
      onDrop={(e) => {
        e.preventDefault();
        setSobre(false);
        if (disabled) return;
        // A validação do formato é feita pelo chamador/servidor, com mensagem própria.
        receber(e.dataTransfer.files?.[0]);
      }}
      className={cn(
        "flex min-h-44 cursor-pointer flex-col items-center justify-center gap-2 rounded-md border border-dashed border-input bg-card px-5 py-8 text-center transition-[background-color,border-color,transform] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] hover:border-primary hover:bg-accent active:scale-[0.99] has-[:focus-visible]:border-primary has-[:focus-visible]:ring-3 has-[:focus-visible]:ring-ring/30",
        sobre && "border-primary bg-accent",
        disabled && "pointer-events-none opacity-60",
        className,
      )}
    >
      {arquivo ? <FileCheck className="size-7 text-primary" aria-hidden /> : <FileUp className="size-7 text-primary" aria-hidden />}
      <span className="font-heading text-2xl leading-tight tracking-[-0.01em] text-navy">{titulo}</span>
      <span className="text-sm text-muted-foreground">{descricao}</span>
      {arquivo ? <span className="max-w-full truncate rounded-sm bg-muted px-2 py-1 text-sm font-medium [overflow-wrap:anywhere]">Arquivo: {arquivo}</span> : null}
      <input ref={ref} id={id} type="file" accept={accept} disabled={disabled} onChange={(e) => receber(e.target.files?.[0])} className="sr-only" />
    </label>
  );
}
