/** Rola até o elemento respeitando prefers-reduced-motion. */
export function rolarPara(el: Element | null | undefined, bloco: ScrollLogicalPosition = "start"): void {
  if (!el) return;
  let reduzido = false;
  try {
    reduzido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    reduzido = false;
  }
  el.scrollIntoView({ behavior: reduzido ? "auto" : "smooth", block: bloco });
}
