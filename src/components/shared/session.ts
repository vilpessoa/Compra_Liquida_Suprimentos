/** sessionStorage com try/catch (pode lançar em janelas privadas/bloqueios). Nada vai para localStorage. */
export function lerSessao<T>(chave: string): T | null {
  try {
    const bruto = window.sessionStorage.getItem(chave);
    return bruto ? (JSON.parse(bruto) as T) : null;
  } catch {
    return null;
  }
}

export function gravarSessao(chave: string, valor: unknown): boolean {
  try {
    window.sessionStorage.setItem(chave, JSON.stringify(valor));
    return true;
  } catch {
    return false;
  }
}

export function removerSessao(chave: string): void {
  try {
    window.sessionStorage.removeItem(chave);
  } catch {
    /* ignorado */
  }
}
