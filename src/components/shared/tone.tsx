import type { ComponentProps, ReactNode } from "react";
import { AlertTriangle, CheckCircle2, Info, OctagonAlert } from "lucide-react";
import { cn } from "@/lib/utils";

export type Tone = "ok" | "danger" | "warn" | "info" | "neutral";

const CHIP: Record<Tone, string> = {
  ok: "bg-success-soft text-success border-success-border",
  danger: "bg-danger-soft text-danger border-danger-border",
  warn: "bg-warning-soft text-warning border-warning-border",
  info: "bg-accent text-accent-foreground border-border",
  neutral: "bg-muted text-muted-foreground border-border",
};

const PANEL: Record<Tone, string> = {
  ok: "bg-success-soft text-foreground border-success-border border-l-success",
  danger: "bg-danger-soft text-foreground border-danger-border border-l-danger",
  warn: "bg-warning-soft text-foreground border-warning-border border-l-warning",
  info: "bg-accent text-foreground border-border border-l-primary",
  neutral: "bg-muted text-foreground border-border border-l-muted-foreground",
};

const ICON_COLOR: Record<Tone, string> = {
  ok: "text-success",
  danger: "text-danger",
  warn: "text-warning",
  info: "text-primary",
  neutral: "text-muted-foreground",
};

export function Chip({ tone, children, className, ...rest }: { tone: Tone; children: ReactNode; className?: string } & Omit<ComponentProps<"span">, "children" | "className">) {
  return (
    <span
      {...rest}
      className={cn("inline-flex max-w-full items-center gap-1 whitespace-normal rounded-full border px-2 py-0.5 text-left text-xs font-semibold leading-5 tracking-[0.02em] [overflow-wrap:anywhere]", CHIP[tone], className)}
    >
      {children}
    </span>
  );
}

function IconeTom({ tone, className }: { tone: Tone; className?: string }) {
  const c = cn("size-[18px] shrink-0", ICON_COLOR[tone], className);
  if (tone === "ok") return <CheckCircle2 className={c} aria-hidden />;
  if (tone === "danger") return <OctagonAlert className={c} aria-hidden />;
  if (tone === "warn") return <AlertTriangle className={c} aria-hidden />;
  return <Info className={c} aria-hidden />;
}

/** Aviso em bloco, com ícone e cor semântica (a cor nunca é o único sinal: há ícone e texto). */
export function Painel({
  tone,
  titulo,
  children,
  className,
  role,
}: {
  tone: Tone;
  titulo?: ReactNode;
  children?: ReactNode;
  className?: string;
  role?: "alert" | "status";
}) {
  return (
    <div role={role} className={cn("flex gap-3 rounded-sm border border-l-[3px] px-3.5 py-3 text-sm leading-relaxed", PANEL[tone], className)}>
      <IconeTom tone={tone} className="mt-0.5" />
      <div className="min-w-0 flex-1 space-y-1">
        {titulo ? <div className="font-semibold leading-snug">{titulo}</div> : null}
        {children ? <div className="space-y-1 text-foreground/90 [overflow-wrap:anywhere]">{children}</div> : null}
      </div>
    </div>
  );
}

export { IconeTom };
