"use client";

import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Destino pós-login: só caminhos internos (evita redirecionamento aberto). */
function destinoSeguro(): string {
  const p = new URLSearchParams(window.location.search).get("proximo");
  return p && p.startsWith("/") && !p.startsWith("//") && !p.startsWith("/\\") ? p : "/";
}

export default function AcessoPage() {
  const [token, setToken] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);

  async function entrar(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setEnviando(true);
    try {
      const r = await fetch("/api/acesso", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      });
      if (r.ok) {
        window.location.assign(destinoSeguro());
        return;
      }
      setErro(r.status === 401 ? "Token de acesso inválido." : "Não foi possível validar o acesso. Tente novamente.");
    } catch {
      setErro("Não foi possível validar o acesso. Verifique a conexão.");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <div className="mx-auto w-full max-w-md py-10">
      <Card>
        <CardHeader>
          <CardTitle>Acesso ao portal</CardTitle>
          <CardDescription>Informe o token de acesso fornecido pela sua equipe para continuar.</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={entrar} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="token-acesso">Token de acesso</Label>
              <Input
                id="token-acesso"
                name="token"
                type="password"
                autoComplete="off"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                aria-invalid={erro ? true : undefined}
                aria-describedby={erro ? "erro-acesso" : undefined}
              />
              {erro && (
                <p id="erro-acesso" role="alert" className="text-sm text-danger">
                  {erro}
                </p>
              )}
            </div>
            <Button type="submit" disabled={enviando || token.length === 0}>
              {enviando ? "Verificando..." : "Entrar"}
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
