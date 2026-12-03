"use client";

import { useEffect, useState } from "react";
import { apiGet } from "./api";
import type { HealthResponse } from "./api-types";

export type EstadoHealth = { estado: "carregando" } | { estado: "ok"; dados: HealthResponse } | { estado: "erro"; mensagem: string };

export function useHealth(): EstadoHealth {
  const [s, setS] = useState<EstadoHealth>({ estado: "carregando" });
  useEffect(() => {
    const ac = new AbortController();
    apiGet<HealthResponse>("/api/health", ac.signal)
      .then((dados) => setS({ estado: "ok", dados }))
      .catch((e: unknown) => {
        if (ac.signal.aborted) return;
        setS({ estado: "erro", mensagem: e instanceof Error ? e.message : "indisponível" });
      });
    return () => ac.abort();
  }, []);
  return s;
}
