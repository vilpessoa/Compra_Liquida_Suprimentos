/** Cliente fino das rotas /api. Só `fetch`: nenhum motor nem dado oficial é importado no cliente. */

export interface DetalheErro {
  campo: string;
  mensagem: string;
}

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly codigo: string | undefined,
    mensagem: string,
    readonly campo?: string,
    readonly detalhes?: DetalheErro[],
  ) {
    super(mensagem);
    this.name = "ApiError";
  }
}

async function interpretar<T>(r: Response): Promise<T> {
  let corpo: unknown = null;
  try {
    corpo = await r.json();
  } catch {
    /* corpo não-JSON */
  }
  if (!r.ok) {
    const e = (corpo as { erro?: unknown } | null)?.erro;
    if (typeof e === "string") throw new ApiError(r.status, undefined, e);
    if (e && typeof e === "object") {
      const o = e as { codigo?: string; mensagem?: string; campo?: string; detalhes?: DetalheErro[] };
      throw new ApiError(r.status, o.codigo, o.mensagem ?? `Falha HTTP ${r.status}.`, o.campo, o.detalhes);
    }
    throw new ApiError(r.status, undefined, `Falha HTTP ${r.status}.`);
  }
  return corpo as T;
}

export async function apiGet<T>(url: string, signal?: AbortSignal): Promise<T> {
  return interpretar<T>(await fetch(url, { signal, cache: "no-store" }));
}

export async function apiPostJson<T>(url: string, corpo: unknown, signal?: AbortSignal): Promise<T> {
  return interpretar<T>(
    await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo), signal }),
  );
}

export async function apiPostForm<T>(url: string, form: FormData, signal?: AbortSignal): Promise<T> {
  return interpretar<T>(await fetch(url, { method: "POST", body: form, signal }));
}

export function mensagemDeErro(e: unknown): string {
  if (e instanceof ApiError) return e.message;
  if (e instanceof Error) return e.message;
  return "Falha inesperada.";
}
