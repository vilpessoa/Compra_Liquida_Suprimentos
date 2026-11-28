import type { ReactNode } from "react";

export function PageTitle({ titulo, children }: { titulo: string; children?: ReactNode }) {
  return (
    <div className="mb-5 space-y-1">
      <h1 className="text-2xl font-semibold tracking-tight text-navy">{titulo}</h1>
      {children ? <p className="max-w-4xl text-sm text-muted-foreground">{children}</p> : null}
    </div>
  );
}
